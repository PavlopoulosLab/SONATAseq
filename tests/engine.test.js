// Runs the shipped studio.html. Expected values come from definitions, from the
// published mapping table, or from a snapshot of playback (tests/playback.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { openStudio } from './helpers/studio.js';

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const studioWith = (fasta, type = 'Auto') => {
    const studio = openStudio();
    studio.$('type').value = type;
    studio.run(`load(${JSON.stringify(fasta)}, 'Test')`);
    return studio
};

test('column statistics follow their definitions, with gaps left out of entropy', () => {
    const { run } = studioWith('>a\nAAC-\n>b\nAGG-\n>c\nAGT-\n>d\nA-TT');
    const cols = run('cols');
    assert.deepEqual(cols.map(c => c.n), [4, 3, 4, 1]);
    near(cols[0].h, 0);
    near(cols[1].h, Math.log2(3) - 2 / 3);
    near(cols[2].h, 1.5);
    assert.deepEqual(cols.map(c => c.share), [1, 2 / 3, 0.5, 1]);
    assert.deepEqual(cols.map(c => c.conserved), [true, false, false, false]);
    assert.deepEqual(cols.map(c => c.variable), [false, true, true, false])
});

test('the reference coordinate skips gaps and starts at the chosen position', () => {
    const { run, $ } = studioWith('>ref\nAC-GT\n>other\nACTGT');
    $('origin').value = 101;
    run('variants()');
    assert.deepEqual(run('cols.map(c => c.coord)'), [101, 102, null, 103, 104])
});

test('variants map through gaps, and a wrong REF or an indel is reported, not marked', () => {
    const { run, $ } = studioWith('>ref\nAC-GTACG\n>two\nACTGCACG', 'DNA');
    $('variants').value = 'POS,REF,ALT\n4,T,C\n5,G,T\n6,C,CA\n99,A,C';
    run('variants()');
    assert.deepEqual(run('hits.map(h => [h.i, h.p, h.r, h.a])'), [[4, 4, 'T', 'C']]);
    assert.match($('report').textContent, /REF mismatch \(1\)/);
    assert.match($('report').textContent, /not SNV \(1\)/);
    assert.match($('report').textContent, /outside reference \(1\)/)
});

test('a repeat of three gives a peak near period three, equal to a directly computed transform', () => {
    const studio = openStudio();
    studio.run('demo(2)');
    const [frequency, period, power] = studio.run('(fourier(), [...seqSpec].sort((a, b) => b[2] - a[2])[0])'),
        s = studio.run("rows[0].seq.replace(/[-.*]/g, '')");
    near(period, 3, 0.05);
    let direct = 0;
    for (const letter of new Set(s)) {
        const mean = s.split(letter).length - 1;
        let re = 0, im = 0;
        [...s].forEach((x, j) => {
            const v = (x === letter) - mean / s.length;
            re += v * Math.cos(2 * Math.PI * frequency * j);
            im += v * Math.sin(2 * Math.PI * frequency * j)
        });
        direct += (re * re + im * im) / s.length ** 2
    }
    near(power, direct, 1e-12)
});

test('hydrophobicity pitches match Table 1 of Martin, Meagher and Barker (2021)', () => {
    const published = { F: 50, M: 51, I: 52, L: 53, V: 54, C: 55, W: 56, A: 57, T: 58, G: 59, S: 60, P: 61, Y: 62, H: 65, Q: 66, N: 67, E: 71, K: 72, D: 73, R: 77 },
        letters = Object.keys(published).join(''),
        { run } = studioWith('>all\n' + letters, 'Protein');
    run('chooseBio(0)');
    assert.deepEqual(run('plan.map(p => p.a.map(e => e.p))'), Object.values(published).map(p => [p]))
});

test('alignment entropy plays floor(60 + 10z) with the sample standard deviation', () => {
    const { run } = studioWith('>a\nAAAA\n>b\nAACC\n>c\nAACG', 'DNA');
    run('chooseBio(3)');
    const h = [0, 0, Math.log2(3) - 2 / 3, Math.log2(3)],
        mean = h.reduce((a, b) => a + b) / 4,
        sd = Math.sqrt(h.reduce((s, x) => s + (x - mean) ** 2, 0) / 3);
    assert.deepEqual(run('plan.map(p => p.a[0].p)'), h.map(x => Math.floor(60 + 10 * (x - mean) / sd)))
});

test('Direct mode plays one mapped note per letter and nothing else', () => {
    const { run } = studioWith('>a\nAC-T\n>b\nACGT', 'DNA');
    run('preset(13)');
    const map = run('map');
    assert.deepEqual(run('plan.map(p => p.a.map(e => [e.src, e.p]))'), [
        [['Row 1', map.A], ['Row 2', map.A]],
        [['Row 1', map.C], ['Row 2', map.C]],
        [['Row 2', map.G]],
        [['Row 1', map.T], ['Row 2', map.T]]
    ])
});

test('Differences mode plays only substitutions against the reference', () => {
    const { run } = studioWith('>ref\nAC-T\n>b\nAGGT', 'DNA');
    run('preset(14)');
    assert.deepEqual(run('plan.map(p => p.a.map(e => e.src))'), [[], ['Row 2'], [], []])
});

test('picking a listening mode takes effect at once', () => {
    const { run, $ } = openStudio();
    $('mode').value = 'Direct';
    $('mode').onchange();
    assert.deepEqual(run("[...new Set(events().map(e => e.src.split(' ')[0]))]"), ['Row'])
});

test('the MIDI file is well formed and holds a note-on and note-off for each event', () => {
    const { run } = openStudio(),
        bytes = Buffer.from(run('Array.from(midiBytes())'));
    assert.equal(bytes.toString('latin1', 0, 4), 'MThd');
    let at = 14, tracks = 0, on = 0, off = 0;
    while (at < bytes.length) {
        assert.equal(bytes.toString('latin1', at, at + 4), 'MTrk');
        const end = at + 8 + bytes.readUInt32BE(at + 4);
        at += 8;
        while (at < end) {
            while (bytes[at++] & 0x80);
            const status = bytes[at++];
            if (status === 0xff) at += 2 + bytes[at + 1];
            else if (status >> 4 === 0xc) at += 1;
            else {
                if (status >> 4 === 9) on++;
                if (status >> 4 === 8) off++;
                at += 2
            }
        }
        assert.equal(at, end);
        tracks++
    }
    const events = run('events().length');
    assert.equal(bytes.readUInt16BE(10), tracks);
    assert.deepEqual([on, off], [events, events])
});

test('a project file brings back the same data, settings and notes', async () => {
    const studio = openStudio();
    studio.run("pick(1); $('tempo').value = 131; rows[1].mute = true; map.A = 71; marks = [3]; mixer(); $('from').value = 5; $('to').value = 60; range()");
    const before = studio.run('events()');
    studio.$('project').click();
    const file = { text: async () => studio.downloads.at(-1).text };
    const other = openStudio();
    await other.$('restore').onchange.call({ files: [file], value: '' });
    assert.deepEqual(other.run('events()'), before);
    assert.deepEqual(other.run('[marks, A, B, rows[1].mute]'), [[3], 4, 59, true])
});

test('oversized and malformed input is refused with a reason', () => {
    const { run } = openStudio(),
        refuse = (text, reason) => assert.throws(() => run(`load(${JSON.stringify(text)}, 'x')`), reason);
    refuse('>a\nAC1T', /Only letters/);
    refuse('>a\n>b\nACGT', /fill every FASTA record/);
    refuse(Array.from({ length: 65 }, (_, i) => `>${i}\nAC`).join('\n'), /up to 64 sequences. This input has 65/);
    refuse('>a\n' + 'A'.repeat(20001), /20,000 columns/)
});

// Any change to what the studio plays shows up here. After an intended change,
// delete tests/playback.json and run the tests once to record the new snapshot.
test('every example, style and research mapping plays the recorded notes', () => {
    const { run } = openStudio(),
        played = {},
        record = name => {
            const notes = run('events().map(e => [e.i, e.sound, e.p, e.src, ...[e.at, e.l, e.v, e.pan].map(x => +x.toFixed(6))])');
            played[name] = notes.length + ' ' + createHash('sha256').update(JSON.stringify(notes)).digest('hex').slice(0, 12)
        };
    run('demos.map(d => d[0])').forEach((name, i) => { run(`demo(${i})`); record('Example: ' + name) });
    run('styles.map(s => s[0])').forEach((name, i) => { run(`demo(0); preset(${i})`); record('Style: ' + name) });
    run('shelf.map(s => s[0])').forEach((name, i) => { run(`pick(${i})`); record('Library: ' + name) });
    run('pick(0)');
    run('bioModes').forEach((name, i) => { run(`chooseBio(${i})`); record('Mapping: ' + name) });
    const file = new URL('playback.json', import.meta.url);
    if (!existsSync(file)) writeFileSync(file, JSON.stringify(played, null, 2) + '\n');
    assert.deepEqual(played, JSON.parse(readFileSync(file, 'utf8')))
});
