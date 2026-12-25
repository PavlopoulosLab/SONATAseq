import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`);

test('every way to choose a sequence is in the Sequence card', () => {
    const { run } = openStudio();
    for (const id of ['browse', 'open', 'variantsOpen', 'library', 'example', 'accession', 'homolog', 'importer', 'input', 'variantsBox', 'variants', 'ref'])
        assert.ok(inside(run, 'hero', id), id)
});

test('one source is open at a time, and its button closes it again', () => {
    const { run, $ } = openStudio();
    const open = () => run("['library', 'importer', 'variantsBox'].filter(id => $(id).open)");
    assert.deepEqual(open(), []);
    $('browse').onclick();
    assert.deepEqual(open(), ['library']);
    $('open').onclick();
    assert.deepEqual(open(), ['importer']);
    assert.equal($('open').getAttribute('aria-expanded'), 'true');
    assert.equal($('browse').getAttribute('aria-expanded'), 'false');
    $('open').onclick();
    assert.deepEqual(open(), [])
});

test('loading an example closes its source', () => {
    const { run, $ } = openStudio();
    $('browse').onclick();
    $('demo').onclick();
    assert.equal(run("$('library').open"), false);
    $('browse').onclick();
    run('(pick(1), 1)');
    assert.equal($('browse').getAttribute('aria-expanded'), 'false')
});

test('style, listening mode and the live score share the Listen card', () => {
    const { run } = openStudio();
    for (const id of ['style', 'mode', 'recommend', 'instruments', 'easy', 'stage', 'score', 'keys']) assert.ok(inside(run, 'listen', id), id)
});

test('panels are grouped by purpose, in the order the keyboard follows', () => {
    const { run } = openStudio(),
        groups = () => run("Array.from($('tabs').children).map(g => Array.from(g.children).map(e => e.textContent))");
    assert.deepEqual(groups(), [
        ['Shape the sound', 'Styles', 'Band mixer', 'Rhythm & stops', 'Sound & filters', 'Note map', 'Structures'],
        ['Save', 'Export'],
        ['Learn', 'Guide']
    ]);
    run("(setView('science'), 1)");
    assert.deepEqual(groups(), [
        ['Analyze', 'Statistics', 'Compare', 'Structures', 'Research lab'],
        ['Shape the sound', 'Band mixer', 'Sound & filters', 'Note map'],
        ['Save', 'Export'],
        ['Learn', 'Guide']
    ])
});

test('the selected panel stays marked after a change of view', () => {
    const { run } = openStudio(),
        marked = () => run("Array.from($('tabs').querySelectorAll('.sel')).map(e => e.textContent)");
    run('(tab(6), 1)');
    assert.deepEqual(marked(), ['Export']);
    run("(setView('science'), 1)");
    assert.deepEqual(marked(), ['Export']);
    run('(tab(9), 1)');
    assert.deepEqual(marked(), ['Compare'])
});

test('in Science a column of five letters is five notes, each on the instrument of its row', () => {
    const { run } = openStudio();
    run("(setView('science'), $('mode').value = 'Direct', $('mode').onchange(), $('type').value = 'Protein', load('>a\\nA\\n>b\\nR\\n>c\\nN\\n>d\\nD\\n>e\\nC', 'five'), rows.forEach((r, i) => r.sound = ['Piano', 'Violin', 'Flute', 'Harp', 'Bells'][i]), refresh(), 1)");
    const notes = run('events().map(e => [e.sound, e.p])');
    assert.deepEqual(notes.map(n => n[0]), ['Piano', 'Violin', 'Flute', 'Harp', 'Bells']);
    assert.equal(new Set(notes.map(n => n[1])).size, 5);
    run("(load(Array.from({ length: 64 }, (_, i) => '>r' + i + '\\nA').join('\\n'), 'most'), 1)");
    assert.equal(run('events().length'), 64)
});

test('no two elements share an id', () => {
    const { run } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)");
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [])
});

test('on small screens the file and help buttons sit in a menu that closes after use', () => {
    const studio = openStudio(),
        { $ } = studio,
        inside = $('menu').querySelectorAll('[id]').map(e => e.id);
    for (const id of ['restore', 'project', 'share', 'save', 'helpLaunch']) assert.ok(inside.includes(id), id);
    for (const id of ['undo', 'redo']) assert.ok(!inside.includes(id), id);
    $('menuOpen').click();
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'true');
    assert.ok($('menu').classList.contains('open'));
    studio.run("document.dispatchEvent({ type: 'click', target: $('save') })");
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'false');
    $('menuOpen').click();
    studio.fire('keydown', { key: 'Escape', code: 'Escape', target: { tagName: 'BODY' }, preventDefault() {} });
    assert.ok(!$('menu').classList.contains('open'))
});

test('swiping the alignment moves along it, and stays inside the range', () => {
    const studio = openStudio();
    studio.run('(pick(0), seek(50), 1)');
    const swipe = (from, to, pointerType = 'touch') => {
        const g = studio.$('grid');
        g.dispatchEvent({ type: 'pointerdown', pointerType, clientX: from });
        g.dispatchEvent({ type: 'pointermove', pointerType, clientX: to });
        g.dispatchEvent({ type: 'pointerup', pointerType, clientX: to })
    };
    swipe(300, 300 - 22 * 5);
    assert.equal(studio.run('pos'), 55);
    swipe(100, 5000);
    assert.equal(studio.run('pos'), 0);
    swipe(300, 100, 'mouse');
    assert.equal(studio.run('pos'), 0)
});
