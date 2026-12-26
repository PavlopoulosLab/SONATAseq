import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/viewer.js';
import '../js/core/uncertain.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;
const load = (kind, text) => `$('type').value = '${kind}'; load(${JSON.stringify(text)}, 'test'); 1`;
const rough = "plan.map(p => p.a.map(e => e.rough ?? 0))";

test('a letter is as uncertain as the number of residues it can stand for', () => {
    assert.equal(SS.uncertain('A', 'Protein'), null);
    assert.equal(SS.uncertain('-', 'Protein'), null);
    assert.equal(SS.uncertain('B', 'Protein').letters, 'DN');
    assert.equal(SS.uncertain('X', 'Protein').letters.length, 20);
    assert.equal(SS.uncertain('X', 'Protein').depth, 1);
    assert.equal(SS.uncertain('N', 'DNA').depth, 1);
    assert.equal(SS.uncertain('N', 'Protein'), null, 'N is asparagine in a protein');
    assert.equal(SS.uncertain('R', 'RNA').letters, 'AG');
    assert.equal(SS.uncertain('Y', 'RNA').letters, 'CU');
    const [two, three, four] = ['R', 'V', 'N'].map(x => SS.uncertain(x, 'DNA').depth);
    assert.ok(0 < two && two < three && three < four)
});

test('in Direct, only uncertain letters turn rough, and nothing else about any note changes', () => {
    const { run, $ } = openStudio();
    run(load('Protein', '>a\nMKXBAZ\n>b\nMKAAAA') + "; $('mode').value = 'Direct'; refresh(); 1");
    assert.deepEqual(run(rough).map(a => a.map(r => r > 0)), [[false, false], [false, false], [true, false], [true, false], [false, false], [true, false]]);
    const strip = "plan.map(p => p.a.map(({ rough, ...e }) => e))",
        before = run(strip);
    $('rough').value = 'Ignore';
    run('refresh(); 1');
    assert.deepEqual(run(rough).flat().filter(Boolean), []);
    assert.deepEqual(run(strip), before)
});

test('in the protein mappings an uncertain letter plays the middle of what it could be', () => {
    const { run, $ } = openStudio();
    run(load('Protein', '>a\nMBXK\n>b\nMDAK') + '; chooseBio(0); 1');
    assert.deepEqual(run('plan[1].a.map(e => e.p)'), [70], 'between D 73 and N 67');
    assert.ok(run(rough)[1][0] < run(rough)[2][0]);
    run('chooseBio(1); 1');
    assert.deepEqual(run('plan[1].a.map(e => e.p)'), [60], 'D and N share a group');
    run('chooseBio(2); 1');
    assert.equal(run('plan[1].a[0].sound'), 'Acid');
    assert.equal(run('plan[2].a[0].sound'), 'Sine', 'X could be in any group');
    run('chooseBio(4); 1');
    assert.deepEqual(run('plan[1].a.map(e => [e.p, !!e.rough])').sort(), [[70, true], [73, false]]);
    $('rough').value = 'Ignore';
    run('refresh(); 1');
    assert.deepEqual(run('plan[1].a.map(e => e.p)'), [73], 'silent as before')
});

test('uncertain bases are rough in DNA and RNA, and the panel counts them', () => {
    const { run, $ } = openStudio();
    run(load('RNA', '>a\nACGUNRACGU') + "; $('mode').value = 'Direct'; refresh(); 1");
    assert.deepEqual(run(rough).map(a => a[0] > 0), [false, false, false, false, true, true, false, false, false, false]);
    assert.match($('roughNote').textContent, /2 uncertain letters: N 1, R 1/);
    run('pick(0); 1');
    assert.match($('roughNote').textContent, /No uncertain letters/)
});

test('roughness is a 70 Hz tremor in the sound, and is written in the note table', () => {
    const { run, $, downloads } = openStudio();
    run(load('Protein', '>a\nMX') + "; $('mode').value = 'Direct'; refresh(); 1");
    const tremor = (code) => run(`(() => { const made = [], param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }),
        node = type => { const n = { type, gain: param(), pan: param(), frequency: param(), detune: param(), connect: x => x, setPeriodicWave() {}, start() {}, stop() {} }; made.push(n); return n },
        c = { currentTime: 0, sampleRate: 44100, createGain: () => node('gain'), createStereoPanner: () => node('pan'), createOscillator: () => node('osc'), createPeriodicWave: () => ({}) };
        sound({ c, bus: {}, cache: new Map, waves: new Map, strips: new Map }, ${code}, 0);
        return made.filter(n => n.type === 'osc').map(n => n.frequency.value) })()`);
    assert.equal(tremor('plan[0].a[0]').includes(70), false);
    assert.equal(tremor('plan[1].a[0]').includes(70), true);
    $('events').onclick();
    assert.match(downloads.at(-1).text.split('\r\n')[0], /"roughness","edited"$/);
    assert.match(downloads.at(-1).text.split('\r\n')[2], /"1.00","[^"]*"$/)
});
