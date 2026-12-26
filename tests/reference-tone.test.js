// A steady reference note to judge pitch against, and the line saying how far the notes follow the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const FOUR = ['>a', 'ACDEFGHIKLMNPQRS', '>b', 'ACDWFGHIKLMNPQRS'].join('\n'),
    open = (extra = '') => {
        const page = openStudio();
        page.run(`$('type').value = 'Protein'; load(${JSON.stringify(FOUR)}); $('mode').value = 'Direct'; ${extra}; refresh(); 1`);
        return page
    },
    refs = run => run("events().filter(e => e.src === 'Reference').map(e => [e.i, e.p])");

test('no reference tone sounds until it is asked for', () => {
    const { run } = open();
    assert.equal(run("val('refTone')"), 'Nothing');
    assert.deepEqual(refs(run), [])
});

test('the reference tone is the home note of the key, every bar', () => {
    const { run } = open("$('key').value = 'D'; $('refTone').value = 'Every bar'");
    const heard = refs(run),
        ticks = run('timing().ticks');
    assert.ok(heard.length > 1, 'it comes back');
    assert.deepEqual(heard.map(x => x[0]), heard.map((_, k) => k * ticks));
    // One octave below the lowest letter note, so it stays under the sequence.
    assert.deepEqual([...new Set(heard.map(x => x[1]))], [36 + 2])
});

test('it can sound on every column, and adding it leaves the letters alone', () => {
    const page = open(),
        letters = () => page.run("events().filter(e => e.src.startsWith('Row')).map(e => [e.i, e.p])"),
        before = letters();
    page.run("$('refTone').value = 'Every column'; refresh(); 1");
    assert.deepEqual(letters(), before);
    assert.equal(refs(page.run).length, 16)
});

test('the arranged band plays its own bass, so no reference tone is added there', () => {
    const { run } = open("$('mode').value = 'Arranged'; $('refTone').value = 'Every bar'");
    assert.deepEqual(refs(run), [])
});

test('the reference tone is left out of the forecast and has its own part in the score', () => {
    const { run } = open("$('refTone').value = 'Every bar'");
    assert.equal(run("forecastNotes().some(n => n.part === 'Reference')"), false);
    assert.ok(run("scoreData().parts.some(p => p.name === 'Reference')"))
});

test('the line says how many letters sound and how many keep their mapped note', () => {
    const { run, $ } = open();
    const text = $('mapFollow').textContent;
    assert.match(text, /32 of 32/);
    assert.match(text, /100%/);
    assert.deepEqual(run('mappingShare()'), { heard: 32, of: 32, exact: 32, sameName: 32 })
});

test('Arranged moves notes, so the line reports how few keep the mapped note', () => {
    const { run, $ } = open("$('mode').value = 'Arranged'");
    const share = run('mappingShare()');
    assert.ok(share.heard > 0 && share.heard < share.of, JSON.stringify(share));
    assert.ok(share.exact < share.heard);
    assert.match($('mapFollow').textContent, /Arranged/)
});

test('a mode without letter notes says so instead of counting', () => {
    const { run, $ } = open("$('mode').value = 'Entropy'");
    assert.equal(run('mappingShare()'), null);
    assert.match($('mapFollow').textContent, /does not play the note map/)
});
