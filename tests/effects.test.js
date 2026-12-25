// Studio effects, fades, the click track, separate tracks, and the ideas taken from published work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, crc32 } from 'node:zlib';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const open = (url = '?lib=0&view=science&mode=Direct') => {
    const page = openStudio({ url }), made = [];
    page.made = made;
    page.give('made', made);
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    page.give('OfflineAudioContext', class extends FakeAudio { constructor(...a) { super(...a); made.push(this) } });
    return page
};
const kinds = c => c.nodes.map(n => n.kind);

test('without effects the sound path is the one it always was', () => {
    const { run, made } = open();
    run('routing(new AudioContext()); 1');
    assert.deepEqual(kinds(made[0]).sort(), ['Analyser', 'BiquadFilter', 'BiquadFilter', 'Delay', 'DynamicsCompressor', 'Gain', 'Gain', 'Gain', 'Gain'])
});

test('each effect joins the path, and all of it still reaches the speakers', () => {
    const { run, made } = open();
    run('routing(new AudioContext()); 1');
    for (const [id, kind] of [['fxReverb', 'Convolver'], ['fxDrive', 'WaveShaper'], ['fxChorus', 'Oscillator'], ['fxEcho', 'Delay'], ['fxBass', 'BiquadFilter'], ['fxTreble', 'BiquadFilter']]) {
        run(`ACTIONS.fx(0); $('${id}').value = 6; routing(new AudioContext()); 1`);
        const c = made.at(-1), plain = kinds(made[0]);
        assert.ok(kinds(c).filter(k => k === kind).length > plain.filter(k => k === kind).length, id);
        const reaches = (n, seen = new Set()) => n.kind === 'destination' || !seen.has(n) && !!seen.add(n) && n.to.some(x => !x.to || reaches(x, seen));
        for (const n of c.nodes.filter(n => n.to.some(x => x.to))) assert.ok(reaches(n), id + ' ' + n.kind)
    }
});

test('the echo keeps time with the music and dies away', () => {
    const { run, made } = open();
    run("$('tempo').value = 120; $('fxEcho').value = 50; $('fxEchoTime').value = 'Quarter note'; $('fxRepeats').value = 80; routing(new AudioContext()); 1");
    const delays = made.at(-1).nodes.filter(n => n.kind === 'Delay').map(n => n.delayTime.value);
    assert.ok(delays.includes(.5));
    assert.ok(run('soundTail()') > 4);
    assert.ok(made.at(-1).nodes.every(n => n.kind !== 'Gain' || n.gain.value <= 1), 'nothing feeds back louder than it went in')
});

test('effects at their strongest are held back by a limiter', () => {
    const { run, made } = open();
    run("routing(new AudioContext()); $('fxDrive').value = 100; routing(new AudioContext()); routing(new AudioContext(), false); 1");
    assert.deepEqual(made.map(c => kinds(c).filter(k => k === 'DynamicsCompressor').length), [1, 2, 0])
});

test('fades start at nothing, hold, and end at nothing', () => {
    const { run } = open(),
        steps = (...a) => run(`{ $('fadeIn').value = 2; $('fadeOut').value = 3; const c = new AudioContext(), o = { fade: c.createGain() }; fade(o, ${a.join()}); o.fade.gain.steps }`.replace(/^\{(.*)\}$/s, '(() => {$1})()').replace('; o.fade.gain.steps ', '; return o.fade.gain.steps ')),
        plain = steps(0, 10, 20, true);
    assert.deepEqual(plain, [['set', 0, 10], ['line', 1, 12], ['set', 1, 27], ['line', 0, 30]]);
    assert.deepEqual(steps(18, 10, 20, true), [['set', 2 / 3, 10], ['line', 0, 12]], 'a start inside the end fades from there');
    assert.deepEqual(steps(0, 10, 20, false).at(-1), ['line', 1, 12], 'a loop has no end')
});

test('fades that do not fit are shortened together', () => {
    const { run } = open(),
        s = run("(() => { $('fadeIn').value = 10; $('fadeOut').value = 10; const o = { fade: new AudioContext().createGain() }; fade(o, 0, 0, 10, true); return o.fade.gain.steps })()");
    assert.deepEqual(s, [['set', 0, 0], ['line', 1, 5], ['set', 1, 5], ['line', 0, 10]])
});

test('one press sets a room, and Direct listening starts without effects', () => {
    const { run, $ } = open('?lib=0');
    run('ACTIONS.fx(1); 1');
    assert.ok(+$('fxReverb').value > 0);
    run('preset(13); 1');
    assert.equal(+$('fxReverb').value, 0)
});

test('the count-in comes before the first note, once, and not after a change of settings', async () => {
    const { run, made, $ } = open();
    run("$('countIn').value = '1 bar'; $('tempo').value = 120; refresh(); 1");
    await run2(run, 'play()');
    assert.ok(Math.abs(run('start') - (.06 + 2)) < 1e-6, 'four beats at 120');
    assert.equal(made[0].started.filter(s => s[0] === 'BufferSource').length, 4);
    await run2(run, 'refresh()');
    assert.ok(run('start') < 1);
    run('stop(); 1');
    assert.equal($('play').textContent.includes('Play'), true)
});
const run2 = async (run, code) => { run('void ' + code); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 1)) };

test('separate tracks hold every note once, one file per part', async () => {
    const { run, made, downloads, $ } = open('?lib=0&style=0');
    const parts = run("[...new Set(events().map(scorePart))].length"), notes = run('events().length');
    await run2(run, "$('stems').onclick()");
    for (let i = 0; i < 60 && !downloads.length; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(made.length, parts);
    assert.equal(made.reduce((n, c) => n + c.nodes.filter(x => x.kind === 'StereoPanner').length, 0), notes);
    assert.ok(made.every(c => !kinds(c).includes('DynamicsCompressor')), 'so that the tracks add up to the mix');
    assert.match($('progress').textContent, new RegExp(parts + ' tracks'))
});

test('the archive opens with standard tools', () => {
    const { run } = openStudio(),
        bytes = Uint8Array.from(run("[...SS.zip([{ name: 'α.txt', data: new Uint8Array([104, 105]) }, { name: 'b.txt', data: new Uint8Array([33]) }]).flatMap(p => [...p])]")),
        v = new DataView(bytes.buffer), end = bytes.length - 22;
    assert.equal(v.getUint32(end, true), 0x06054b50);
    assert.equal(v.getUint16(end + 10, true), 2);
    const dir = v.getUint32(end + 16, true);
    assert.equal(v.getUint32(dir, true), 0x02014b50);
    assert.equal(v.getUint32(dir + 16, true), crc32(Buffer.from('hi')));
    assert.equal(new TextDecoder().decode(bytes.slice(30, 30 + v.getUint16(26, true))), 'α.txt');
    assert.ok(inflateRawSync)
});

test('conserved columns can be louder', () => {
    const { run } = open(),
        v = i => run(`plan[${i}].a.find(e => e.src === 'Row 1').v`),
        same = run('cols.findIndex(c => c.conserved)'), other = run('cols.findIndex(c => c.variable && c.share < .7)');
    const before = v(same) / v(other);
    run("$('consLoud').value = 'Conservation'; refresh(); 1");
    assert.ok(v(same) / v(other) > before * 1.5)
});

test('a frame falls silent after a stop codon until the next start codon', () => {
    const page = openStudio();
    const played = how => page.run(`$('type').value = 'DNA'; load('>x\\nGCAGCATAAGCAGCAATGGCAGCA'); preset(13); setView('science'); $('mode').value = 'Codons'; $('frame').value = '1'; $('frameStop').value = '${how}'; refresh(); events().map(e => e.i + ' ' + e.src)`);
    assert.deepEqual(played('Keep playing').map(x => +x.split(' ')[0]), [0, 3, 6, 9, 12, 15, 18, 21]);
    assert.deepEqual(played('Silent until a start codon'), ['0 Codon A', '3 Codon A', '6 Stop codon', '15 Start codon', '15 Codon M', '18 Codon A', '21 Codon A']);
    const ten = page.run(`load('>x\\nTAA' + 'GCA'.repeat(12)); $('mode').value = 'Codons'; $('frame').value = '1'; $('frameStop').value = 'Silent for 10 codons'; refresh(); events().map(e => e.i)`);
    assert.deepEqual(ten, [0, 33, 36])
});

test('helices are quick, strands loud and loops long, where the fold is known', () => {
    const { run } = open('?lib=1&view=science&mode=Direct');
    run(`known = [{ accession: 'P68871', name: 'x', variants: [], effects: null, numbers: Array(147).fill(1), features: [{ lane: 'Fold', type: 'Helix', from: 4, to: 9, start: 5, text: '' }, { lane: 'Fold', type: 'Beta strand', from: 20, to: 24, start: 21, text: '' }] }]; refresh(); 1`);
    const at = i => run(`(e => [e.l, e.v])(plan[${i}].a.find(e => e.src === 'Row 1'))`),
        plain = at(5);
    run("$('foldRhythm').value = 'Helix, strand and loop'; refresh(); 1");
    const [helix, strand, loop] = [at(5), at(21), at(15)];
    assert.ok(helix[0] < strand[0] && strand[0] < loop[0]);
    assert.ok(strand[1] > helix[1] && strand[1] > loop[1]);
    assert.ok(helix[0] < plain[0])
});
