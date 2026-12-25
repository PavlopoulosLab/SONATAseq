// Choosing which rows of an alignment are heard, and examples of a single sequence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const open = () => openStudio({ url: '?lib=0&view=science&mode=Direct' }),
    heard = "[...new Set(events().map(e => e.src))].sort()";

test('every row has a box, and clearing one takes that row out of the sound', () => {
    const { run, $ } = open();
    assert.equal(run("$('hearList').querySelectorAll('input').length"), 3);
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run("{ const b = $('hearList').querySelectorAll('input')[1]; b.checked = false; b.onchange() } 1");
    assert.deepEqual(run(heard), ['Row 1', 'Row 3']);
    assert.match($('hearNow').textContent, /2 of 3/)
});

test('all, none, invert and one alone', () => {
    const { run, $ } = open();
    $('hearNone').click();
    assert.deepEqual(run(heard), []);
    assert.match($('hearNow').textContent, /0 of 3/);
    $('hearAll').click();
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run('(chooseRows([1]), 1)');
    $('hearInvert').click();
    assert.deepEqual(run(heard), ['Row 1', 'Row 3'])
});

test('the boxes follow the mixer, and choosing rows ends a solo', () => {
    const { run } = open();
    const ticked = "$('hearList').querySelectorAll('input').map(b => b.checked)";
    run('(rows[2].solo = true, mixer(), refresh(), 1)');
    assert.deepEqual(run(ticked), [false, false, true]);
    run("{ const b = $('hearList').querySelectorAll('input')[0]; b.checked = true; b.onchange() } 1");
    assert.deepEqual(run(heard), ['Row 1', 'Row 3']);
    assert.equal(run('rows.some(r => r.solo)'), false)
});

test('the choice is undone with undo and kept in a session', () => {
    const { run } = open();
    run('(chooseRows([0, 2]), remember(), 1)');
    const saved = run('sessionText()');
    run("(undo(), 1)");
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run('(openSession(' + JSON.stringify(saved) + '), 1)');
    assert.deepEqual(run(heard), ['Row 1', 'Row 3'])
});

test('one sequence alone needs no boxes', () => {
    const { run, $ } = openStudio({ url: '?lib=7' });
    assert.equal(run('rows.length'), 1);
    assert.equal($('hearBox').hidden, true)
});

test('the library lists single sequences apart from alignments', () => {
    const { run } = openStudio(),
        listed = id => run("$('" + id + "').querySelectorAll('button').map(b => +b.dataset.do.split(' ')[1]).map(i => { pick(i); return rows.length })");
    const singles = listed('singles'),
        groups = listed('alignments');
    assert.ok(singles.length >= 29 && singles.every(n => n === 1));
    assert.ok(groups.length >= 4 && groups.every(n => n > 1));
    assert.equal(singles.length + groups.length, run('shelf.length'))
});
