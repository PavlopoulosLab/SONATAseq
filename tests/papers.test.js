// Ideas taken from published sonification work, in the order an independent reading ranked them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 1)) };
const codons = (seq, frame, how) => {
    const { run } = openStudio();
    return run(`$('type').value = 'DNA'; load('>x\\n${seq}'); preset(13); setView('science'); $('mode').value = 'Codons'; $('frame').value = '${frame}'; $('frameStop').value = '${how}'; refresh(); events().map(e => [e.i, e.src, e.p, e.pan, e.sound])`)
};

test('the overview glides from 220 Hz for no agreement to about 1245 Hz for full agreement', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run, $ } = page, made = [];
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    $('glide').click();
    await settle();
    const steps = made[0].nodes.find(n => n.kind === 'Oscillator').frequency.steps.filter(s => s[0] === 'target');
    assert.equal(steps.length, run('L'), 'one step per column while they fit');
    const same = run('cols.findIndex(c => c.share === 1)'), other = run('cols.findIndex(c => c.share < .5)');
    assert.ok(Math.abs(steps[same][1] - 220 * 2 ** 2.5) < 1);
    assert.ok(steps[other][1] < steps[same][1]);
    assert.ok(Math.abs(steps.at(-1)[2] - steps[0][2] - 8) < .2, 'eight seconds');
    assert.equal(run('playing'), false);
    assert.match($('glide').textContent, /Stop/);
    $('glide').click();
    assert.match($('glide').textContent, /Preview/)
});

const preview = async url => {
    const page = openStudio({ url }), made = [];
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    const tones = () => made[0].nodes.filter(n => n.kind === 'Oscillator').map(n => n.frequency.steps.filter(s => s[0] === 'target').map(s => s[1]));
    page.$('glide').click();
    await settle();
    return { ...page, tones }
};

test('a row switched off during the preview leaves it at once, and the preview goes on', async () => {
    const { run, $, tones } = await preview('?lib=0&view=science&mode=Direct');
    run("{ const b = $('hearList').querySelectorAll('input')[2]; b.checked = false; b.onchange() } 1");
    await settle();
    assert.equal(tones().length, 2, 'a new tone takes over');
    assert.equal(run('!!gliding'), true);
    assert.match($('glide').textContent, /Stop/);
    // It carries on from where it was, on the two rows that are left.
    const [all, two] = tones(), from = run('L') - two.length,
        i = run('cols.findIndex((c, i) => i >= ' + from + ' && c.share < 1 && rows[0].seq[i] === rows[1].seq[i])');
    assert.ok(i >= 0 && all[i] < two[i - from]);
    assert.ok(Math.abs(two[i - from] - 220 * 2 ** 2.5) < 1, 'rows 1 and 2 agree there');
    run("(chooseRows([0]), 1)");
    await settle();
    assert.equal(run('!!gliding'), false, 'one row alone has nothing to compare');
    assert.equal($('glide').disabled, true);
    run("(chooseRows([0, 1, 2]), 1)");
    assert.equal($('glide').disabled, false)
});

test('another alignment ends the preview, and the conserved stretches still describe every row', async () => {
    const { run } = await preview('?lib=0&view=science&mode=Direct'),
        list = run('JSON.stringify(conservedRuns())');
    run('(chooseRows([0, 1]), 1)');
    assert.equal(run('JSON.stringify(conservedRuns())'), list);
    run('(pick(1), 1)');
    await settle();
    assert.equal(run('!!gliding'), false)
});

test('the page says that the preview is not the music', () => {
    const { $ } = openStudio({ url: '?lib=0&view=science' });
    assert.match($('glideNote').textContent, /preview, not the music/i);
    assert.match($('glideNote').textContent, /Play/)
});

test('the help and the hints call the preview by the name on its button', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' }),
        manual = readFileSync(new URL('../js/data/manual.js', import.meta.url), 'utf8');
    for (const text of [manual, $('soundNote').textContent]) {
        assert.doesNotMatch(text, /hear it all in 8|open overview and/i);
        assert.match(text, /press Preview|Preview plays/i)
    }
    assert.match($('glide').textContent, /^Preview/)
});

test('conserved stretches are listed, longest first, and each can be heard', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science&mode=Direct' }),
        list = run('conservedRuns()');
    assert.ok(list.length > 1);
    for (const [a, b] of list) assert.ok(run(`cols.slice(${a}, ${b} + 1).every(c => (c.c[c.top] || 0) / rows.length >= .9)`) && b - a >= 4);
    assert.deepEqual([...list].sort((x, y) => y[1] - y[0] - x[1] + x[0]).map(x => x[1] - x[0]), list.map(x => x[1] - x[0]));
    assert.equal($('glideList').querySelectorAll('[data-do]').length >= list.length, true)
});

test('start and stop codons sound even while their frame is silent, each stop with its own cymbal', () => {
    const got = codons('GCATAAGCATAGTGAATGGCA', '1', 'Silent until a start codon');
    assert.deepEqual(got.filter(e => e[4] === 'Drums').map(e => [e[0], e[1], e[2], e[3]]), [[3, 'Stop codon', 52, 0], [9, 'Stop codon', 53, 0], [12, 'Stop codon', 49, 0], [15, 'Start codon', 40, 0]]);
    assert.deepEqual(got.filter(e => e[4] !== 'Drums').map(e => e[0]), [0, 15, 18])
});

test('a frame can wait for its first start codon', () => {
    const got = codons('GCAGCAATGGCATAAGCA', '1', 'Silent until the first start codon');
    assert.deepEqual(got.filter(e => e[4] !== 'Drums').map(e => e[0]), [6, 9])
});

test('three frames can have three instruments', () => {
    const { run } = openStudio(),
        sounds = run(`$('type').value = 'DNA'; load('>x\\nGCAGCAGCAGCA'); preset(13); setView('science'); $('mode').value = 'Codons'; $('frame').value = 'All three'; $('frameVoices').value = 'Piano, guitar and organ'; refresh(); events().slice(0, 3).map(e => e.sound)`);
    assert.deepEqual(sounds, ['Piano', 'Guitar', 'Organ'])
});

test('a frameshift changes the phrase for good, one changed base only for a moment', () => {
    const { run, $ } = openStudio(),
        phrase = n => run(`ACTIONS.lesson(${n}); plan.map(c => c.a.map(e => e.p).join())`),
        shift = phrase(0), point = phrase(1), same = (p, a, b) => p.slice(a, b).join('|') === p.slice(a - 6, b - 6).join('|');
    assert.equal(run('kind'), 'DNA');
    assert.equal($('frame').value, 'All three');
    assert.ok(same(shift, 12, 70) && same(shift, 100, 230), 'steady before and after');
    assert.notEqual(shift.slice(60, 66).join('|'), shift.slice(120, 126).join('|'));
    assert.equal(point.slice(60, 66).join('|'), point.slice(120, 126).join('|'));
    assert.notEqual(point.slice(72, 84).join('|'), point.slice(60, 72).join('|'));
    assert.ok(Math.abs(run('timing().dt') - 1 / 6) < .01, 'six bases a second')
});

test('the word signature of DNA is the same read from either strand', () => {
    const { run } = openStudio(),
        likeness = both => run(`(() => { const s = 'TTAGGG'.repeat(20), back = 'CCCTAA'.repeat(20); return SS.likeness(SS.signature(s, 3, ${both}).share, SS.signature(back, 3, ${both}).share) })()`);
    assert.equal(likeness(false), 0);
    assert.ok(likeness(true) > .999);
    run("$('type').value = 'DNA'; load('>a\\n" + 'TTAGGG'.repeat(20) + "\\n>b\\n" + 'CCCTAA'.repeat(20) + "'); 1");
    assert.ok(run('compareMelodies()[1].words') > .999);
    run("$('type').value = 'RNA'; load('>a\\n" + 'UUAGGG'.repeat(20) + "\\n>b\\n" + 'CCCUAA'.repeat(20) + "'); 1");
    assert.equal(run('compareMelodies()[1].words'), 0, 'messages have one strand')
});

test('exposure can be the pitch: buried low, surface high, always in key', () => {
    const { run } = openStudio({ url: '?lib=0&view=science&mode=Direct' });
    run("shapes = [{ name: 'x', chain: 'A', identity: 1, exposure: Array.from({ length: 141 }, (_, i) => i ? i / 140 : 0).concat(null), ca: Array(142).fill(null) }, null, null]; $('shapePitch').value = 'Exposure'; refresh(); 1");
    const at = (i, row) => run(`plan[${i}].a.find(e => e.src === 'Row ${row}')?.p`),
        first = Array.from({ length: 140 }, (_, i) => at(i, 1)).filter(p => p !== undefined);
    assert.equal(first[0], 36);
    assert.ok(first.at(-1) >= 93);
    assert.ok(first.every((p, i) => !i || p >= first[i - 1]));
    assert.ok(run("[...new Set(events().filter(e => e.src === 'Row 1').map(e => fitKey(e.p) === e.p))]").every(Boolean));
    assert.equal(at(5, 2), run("map[rows[1].seq[5]]"), 'rows without a structure keep their letters')
});

test('the fold keeps the proportions of the published table', () => {
    const { run } = openStudio(),
        f = run('FOLD_NOTES');
    assert.equal(f.Helix.length / f['Beta strand'].length, .5);
    assert.equal(f.Loop.length / f['Beta strand'].length, 2);
    assert.equal(f.Helix.level / f['Beta strand'].level, .5);
    assert.equal(f.Loop.level / f['Beta strand'].level, .25)
});

test('a click on a column during the preview ends it and stays there', async () => {
    const { run } = await preview('?lib=0&view=science&mode=Direct');
    run('seek(40); 1');
    assert.equal(run('!!gliding'), false);
    assert.equal(run('pos'), 40);
    run('stopGlide(); 1');
    assert.equal(run('pos'), 40)
});
