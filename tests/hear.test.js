import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// Counts the times the Studio starts to play, and where from.
const listening = options => {
    const page = openStudio(options);
    page.run('(globalThis.starts = [], play = async () => { starts.push(pos) }, 1)');
    return { ...page, starts: () => page.run('starts.splice(0)') }
};
const pressed = (page, press) => {
    page.run('(seek(A + 3), 1)');
    page.starts();
    press();
    const heard = page.starts();
    assert.deepEqual(heard, [page.run('A')])
};

test('every Hear button for annotations plays from the start of the range', () => {
    const page = listening();
    page.run("($('type').value = 'Protein', load('>HBB_HUMAN P68871\\n' + TOUR_GLOBIN.entry.sequence.value, 'x'), addKnown([TOUR_GLOBIN]), 1)");
    for (const id of ['hearSites', 'hearHarm', 'hearFold']) pressed(page, () => page.$(id).click());
    page.starts();
    page.run('(ACTIONS.hearVariant(0), 1)');
    assert.equal(page.starts().length, 1)
});

test('Hear buttons for structures play', () => {
    const page = listening({ url: '?lib=0' });
    for (const id of ['hearExposure', 'hearDepth', 'hearDistance']) pressed(page, () => page.$(id).click())
});

test('hearing a branch plays, and does not jump back while music is on', () => {
    const page = listening({ url: '?lib=0' });
    for (const id of ['branchOnly', 'branchRest', 'branchSides']) pressed(page, () => page.$(id).click());
    page.run('(seek(5), playing = true, 1)');
    page.starts();
    page.$('branchOnly').click();
    assert.deepEqual(page.starts(), [5], 'goes on from the same column, once')
});

test('listening lessons and Hear differences play', () => {
    const page = listening({ url: '?lib=0&view=science' });
    pressed(page, () => page.run("(document.querySelectorAll('#easy button').find(b => b.textContent === 'Hear differences').click(), 1)"));
    page.run('(ACTIONS.lesson(0), 1)');
    assert.deepEqual(page.starts(), [0])
});

test('a tour step that is only to be read stays silent', () => {
    const page = listening();
    page.run('(startTour(0), touring.at = 4, 1)');
    page.starts();
    page.run('(showStep(), 1)');
    assert.deepEqual(page.starts(), [])
});
