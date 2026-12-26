import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// Whether a control is there in a view: its section belongs to the view, and nothing around it is for the other one.
const has = (run, view, id) => run(`(() => {
    for (let e = $('${id}'); e; e = e.parentElement) {
        if (e.classList.contains('${view === 'music' ? 'science' : 'music'}-only')) return false;
        if (/^p\\d+$/.test(e.id ?? '') && !VIEW_TABS['${view}'].includes(+e.id.slice(1))) return false
    }
    return true })()`);

test('a musician gets a plain alignment, whatever a scientist chose for it', () => {
    const { run } = openStudio(),
        $ = id => run(`({ hidden: $('${id}').hidden })`);
    run("(setView('science'), $('type').value = 'Protein', load('>a\\nMKVLA\\n>b\\nMKVLG\\n>c\\nMRILG'), $('logo').checked = $('summary').checked = true, $('shade').value = 'In every row', $('rowOrder').value = 'Tree', $('letters').value = 'Only differences', $('palette').value = 'Clustal X', draw())");
    assert.equal($('gridFoot').hidden, false);
    assert.equal(run('treeShown()'), true);
    run("setView('music')");
    assert.equal($('gridFoot').hidden, true);
    assert.equal(run('treeShown()'), false);
    assert.deepEqual(run('viewOrder()'), run('rows.map((_, i) => i)'));
    assert.equal(run("colorOf('A', 0)"), run("themed('A')"));
    // The scientist finds it as it was.
    run("setView('science')");
    assert.equal(run('treeShown()'), true);
    assert.equal(run("$('palette').value"), 'Clustal X')
});

test('the controls of the alignment that need biology are for the scientist', () => {
    const { run } = openStudio();
    for (const id of ['palette', 'shade', 'rowOrder', 'overviewAs', 'logo', 'summary', 'trackKey', 'paletteKey', 'jump', 'motif', 'letters', 'blast', 'treeBox', 'shapeFiles', 'rare', 'consLoud', 'mapBy', 'bright', 'charge', 'rough', 'fit', 'figSave', 'colcsv', 'foundList']) {
        assert.equal(has(run, 'music', id), false, id);
        assert.equal(has(run, 'science', id), true, id)
    }
    for (const id of ['zoom', 'enlarge', 'from', 'to', 'hearList', 'map', 'findNotes', 'selfMap', 'wav', 'video']) for (const v of ['music', 'science']) assert.equal(has(run, v, id), true, v + ' ' + id)
});

test('sheet music, the moving score, the piano and the effects are for the musician', () => {
    const { run } = openStudio();
    for (const id of ['showMoving', 'showSheet', 'pianoOpen', 'fxReverb', 'pdfScore', 'midi', 'editor', 'deskFx']) {
        assert.equal(has(run, 'science', id), false, id);
        assert.equal(has(run, 'music', id), true, id)
    }
    run("(setView('music'), $('pianoOpen').click(), setView('science'))");
    assert.deepEqual(run("[$('piano').hidden, $('notes').hidden, document.body.dataset.show]"), [true, true, 'rows']);
    // The musician finds the piano open, as it was.
    run("setView('music')");
    assert.deepEqual(run("[$('piano').hidden, document.body.dataset.show]"), [false, 'score'])
});

test('what a musician played or switched on does not sound among the data of a scientist', () => {
    const { run } = openStudio();
    run("(pick(7), take = [{ at: 2, length: 1, p: 60, v: 1, sound: 'Piano' }], $('click').checked = true, refresh())");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 1);
    assert.equal(run('clicking()'), true);
    run("setView('science')");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 0);
    assert.equal(run('clicking()'), false);
    run('holdKey(60)');
    assert.equal(run('held.size'), 0);
    run("setView('music')");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 1)
});

test('a musician is offered the listening modes that need no biology', () => {
    const { run } = openStudio(),
        offered = () => run("Array.from($('mode').options).filter(o => !o.hidden).map(o => o.value)");
    run('pick(7)');
    assert.deepEqual(offered(), ['Arranged', 'Direct', 'Consensus', 'Differences']);
    run("setView('science')");
    assert.ok(offered().includes('Entropy') && offered().includes('Codons'));
    // A link or a session may bring one of the others. Then it is there, because it is what plays.
    run("(setView('music'), $('mode').value = 'Entropy', refresh())");
    assert.ok(offered().includes('Entropy'))
});

test('Help opens the piano for a scientist by going to the musician view', () => {
    const { run } = openStudio();
    run("(setView('science'), $('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => SS_DOCS[+b.dataset.id].target === 'piano') }), $('manualGo').onclick())");
    assert.equal(run('view'), 'music');
    assert.equal(run("$('piano').hidden"), false)
});
