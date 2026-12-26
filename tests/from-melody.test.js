// The other way round: a tune becomes a sequence, through the same note map.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/frommusic.js';
import { openStudio } from './helpers/studio.js';

const { SS } = globalThis;
const MAP = { A: 60, C: 62, G: 64, T: 65 };

test('a note name becomes its number, and anything else is skipped', () => {
    assert.deepEqual(SS.readNotes('C4 E4 G#4'), [60, 64, 68]);
    assert.deepEqual(SS.readNotes('c4, Db3 | Bb5'), [60, 49, 82]);
    assert.deepEqual(SS.readNotes('hello'), []);
    assert.deepEqual(SS.readNotes('C4 x E4'), [60, 64])
});

test('each note becomes the letter whose note is nearest, whatever the octave', () => {
    assert.equal(SS.lettersFromNotes([60, 62, 64, 65], MAP), 'ACGT');
    assert.equal(SS.lettersFromNotes([72, 48], MAP), 'AA', 'the octave does not matter');
    assert.equal(SS.lettersFromNotes([61], MAP), 'A', 'a note between two letters takes the nearer one')
});

test('a letter that rests is never produced, and an empty tune gives nothing', () => {
    assert.equal(SS.lettersFromNotes([60, 62], { A: 60, C: 62, G: -1 }), 'AC');
    assert.equal(SS.lettersFromNotes([], MAP), '');
    assert.equal(SS.lettersFromNotes([60], {}), '')
});

const open = () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>a\\nACDEFG'); refresh(); 1");
    return page
};

test('typing a tune gives a sequence in FASTA', () => {
    const { run, $ } = open();
    $('tuneNotes').value = 'C4 E4 G4 C5';
    $('tuneMake').onclick();
    const out = $('tuneOut').textContent;
    assert.match(out, /^>/m);
    assert.equal(run("$('tuneOut').textContent.split('\\n')[1].length"), 4)
});

test('the sequence it writes reads back as the same tune', () => {
    const { run, $ } = open();
    $('tuneNotes').value = 'C4 E4 G4';
    $('tuneMake').onclick();
    const letters = run("$('tuneOut').textContent.split('\\n')[1]"),
        back = run(`Array.from(${JSON.stringify(letters)}).map(x => map[x])`),
        asked = run("SS.readNotes('C4 E4 G4')");
    back.forEach((p, k) => assert.ok(Math.abs((p - asked[k]) % 12) <= 6, p + ' for ' + asked[k]))
});

test('it can be loaded as a sequence of its own', () => {
    const { run, $ } = open();
    $('tuneNotes').value = 'C4 E4 G4 C5 E5';
    $('tuneMake').onclick();
    const letters = run("$('tuneOut').textContent.split('\\n')[1]");
    $('tuneLoad').onclick();
    assert.equal(run('rows.length'), 1);
    assert.equal(run('rows[0].seq'), letters);
    assert.match(run('label'), /melody|tune/i)
});

test('nothing to work with is said, not thrown', () => {
    const { $ } = open();
    $('tuneNotes').value = 'nonsense';
    $('tuneMake').onclick();
    assert.match($('tuneOut').textContent, /No notes/i);
    assert.equal($('tuneLoad').disabled, true)
});

test('what was played in can be used instead of typing', () => {
    const { run, $ } = open();
    run("take = [{ at: 0, p: 60, l: .2, v: 1 }, { at: .5, p: 64, l: .2, v: 1 }]; showTune(); 1");
    $('tuneTake').onclick();
    assert.equal(run("SS.readNotes($('tuneNotes').value).length"), 2)
});

test('a tune made during a tour is still that tune once the tour has ended', () => {
    const { run, $ } = open();
    run("$('key').value = 'C'; $('scale').value = $('scale').options[0].value; $('scale').onchange?.(); refresh(); remember(); startTour(1); 1");
    $('tourNext').click();
    $('tuneNotes').value = 'C4 D4 E4 G4 A4 C5';
    $('tuneMake').onclick();
    $('tuneLoad').onclick();
    assert.equal($('tour').hidden, true);
    const off = run("(() => { const own = Object.values(map).filter(p => p >= 0), far = (p, q) => Math.abs(((p - q) % 12 + 18) % 12 - 6); return SS.readNotes('C4 D4 E4 G4 A4 C5').map((p, i) => far(p, map[rows[0].seq[i]]) - Math.min(...own.map(q => far(p, q)))) })()");
    assert.deepEqual(off, [0, 0, 0, 0, 0, 0]);
    assert.equal(run("$('tuneOut').textContent.split('\\n')[1]"), run('rows[0].seq'))
});

test('a tune made during a tour follows the own note map also when it is loaded after the tour', () => {
    for (const [type, letters] of [['RNA', 'ACGUUGCAAC'], ['Protein', 'ACDEFGHIKL']]) {
        const tune = 'C4 D4 E4 F#4 G4 A4 C5',
            start = () => {
                const page = openStudio();
                page.run(`$('type').value = '${type}'; load('>a\\n${letters}', 'Mine'); refresh(); remember(); 1`);
                page.$('tuneNotes').value = tune;
                return page
            },
            plain = start();
        plain.$('tuneMake').onclick();
        plain.$('tuneLoad').onclick();
        const toured = start();
        toured.run('startTour(0); 1');
        toured.$('tourNext').click();
        toured.$('tuneMake').onclick();
        toured.$('tourClose').click();
        assert.equal(toured.$('tuneOut').textContent, plain.$('tuneOut').textContent, type);
        toured.$('tuneLoad').onclick();
        assert.deepEqual(toured.run('[rows[0].seq, kind]'), plain.run('[rows[0].seq, kind]'))
    }
});

test('a tune made before a tour is loaded as it was shown', () => {
    const { run, $ } = open();
    $('tuneNotes').value = 'C4 D4 E4 G4';
    $('tuneMake').onclick();
    const shown = $('tuneOut').textContent;
    run('startTour(1); 1');
    $('tourNext').click();
    $('tourClose').click();
    assert.equal($('tuneOut').textContent, shown)
});

test('a tune made during a tour follows the sequence that was opened to end it', () => {
    const { run, $ } = openStudio();
    run("$('type').value = 'DNA'; load('>a\\nACGTTGCAAC', 'Mine'); refresh(); remember(); startTour(0); 1");
    $('tourNext').click();
    $('tuneNotes').value = 'C4 D4 E4 F#4 G4 A4 C5';
    $('tuneMake').onclick();
    run("$('type').value = 'Protein'; load('>n\\nMKLVWYACDE', 'New'); refresh(); 1");
    assert.equal($('tour').hidden, true);
    assert.equal(run('kind'), 'Protein');
    assert.equal(run('tuneLetters'), run("SS.lettersFromNotes(SS.readNotes('C4 D4 E4 F#4 G4 A4 C5'), map)"))
});
