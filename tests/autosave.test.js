import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { Storage } from './helpers/dom.js';

const work = "load('>mine\\nACGTAC\\n>other\\nACG-AC', 'My data'); $('tempo').value = 150; marks = [2]; refresh()";
const leave = studio => studio.fire('pagehide');
const reopen = (from, options = {}) => openStudio({ sessionStorage: from.sessionStorage, localStorage: from.localStorage, ...options });

test('a refresh brings the work back', () => {
    const first = openStudio();
    first.run(work);
    first.run("setView('science'); tab(8); seek(3)");
    leave(first);
    const second = reopen(first, { navigation: 'reload' });
    assert.deepEqual(second.run('rows.map(r => [r.name, r.seq])'), [['mine', 'ACGTAC'], ['other', 'ACG-AC']]);
    assert.deepEqual(second.run("[label, marks, pos, view, page, num('tempo')]"), ['My data', [2], 3, 'science', 8, 150]);
    assert.deepEqual(second.run('events()'), first.run('events()'));
    assert.match(second.$('notice').textContent, /back/i)
});

test('a refresh wins over the sample link in the address, but following the link does not', () => {
    const first = openStudio({ url: '?lib=0' });
    first.run(work);
    leave(first);
    assert.equal(reopen(first, { url: '?lib=0', navigation: 'reload' }).run('label'), 'My data');
    assert.match(reopen(first, { url: '?lib=0' }).run('label'), /^Alpha globins/);
    assert.match(reopen(first, { url: '?lib=1', navigation: 'reload' }).run('label'), /^Beta globins/)
});

test('nothing is kept after the tab closes unless the visitor asks', () => {
    const first = openStudio();
    first.run(work);
    leave(first);
    assert.equal(first.localStorage.map.size, 0);
    assert.notEqual(openStudio({ localStorage: first.localStorage }).run('label'), 'My data')
});

test('with the box ticked, a new tab picks the work up; unticking deletes the copy', () => {
    const first = openStudio();
    first.run(work);
    first.$('keepWork').checked = true;
    first.$('keepWork').onchange();
    leave(first);
    const later = openStudio({ localStorage: first.localStorage });
    assert.equal(later.run('label'), 'My data');
    assert.equal(later.$('keepWork').checked, true);
    later.$('keepWork').checked = false;
    later.$('keepWork').onchange();
    leave(later);
    assert.equal(first.localStorage.map.size, 0)
});

test('work too large to keep is reported and leaves no older copy to reappear', () => {
    const sessionStorage = new Storage(20000),
        first = openStudio({ sessionStorage });
    first.run(work);
    leave(first);
    assert.equal(sessionStorage.map.size, 1);
    first.run("load('>big\\n' + 'ACGT'.repeat(5000), 'Big')");
    leave(first);
    assert.equal(sessionStorage.map.size, 0);
    assert.match(first.$('autosaveNote').textContent, /too large/)
});

test('a damaged copy is dropped and the studio still opens', () => {
    for (const text of ['{', '{"project":{}}', 'null', '{"project":{"version":1,"rows":[],"map":{},"settings":{},"raw":""}}']) {
        const first = openStudio();
        leave(first);
        const [key] = first.sessionStorage.map.keys();
        first.sessionStorage.setItem(key, text);
        const second = reopen(first, { navigation: 'reload' });
        assert.ok(second.run('events().length') > 0, text);
        assert.match(second.run('label'), /Island quartet/)
    }
});

test('the studio works when the browser blocks storage', () => {
    const blocked = { getItem() { throw Error('denied') }, setItem() { throw Error('denied') }, removeItem() { throw Error('denied') } };
    const studio = openStudio({ sessionStorage: blocked, localStorage: blocked });
    leave(studio);
    assert.ok(studio.run('events().length') > 0)
});

test('listening experiment results survive a refresh', () => {
    const first = openStudio();
    first.run("studyLog = [[1, 47, 1, 'Repeat', 'Visual', 'A', 'A', 1, 2.5, 0, 9, 'ACD']]");
    leave(first);
    const second = reopen(first, { navigation: 'reload' });
    assert.deepEqual(second.run('studyLog'), first.run('studyLog'));
    assert.match(second.$('trialResult').textContent, /1 \/ 1/)
});

test('a share link made after a refresh still reopens the bundled example', () => {
    const first = openStudio();
    first.run('pick(1)');
    leave(first);
    assert.deepEqual(reopen(first, { navigation: 'reload' }).run('collectState().s'), { t: 'lib', i: 1 })
});

test('a project file never carries the choice to keep work on this computer', () => {
    const studio = openStudio();
    studio.$('project').click();
    assert.ok(!('keepWork' in JSON.parse(studio.downloads.at(-1).text).settings))
});
