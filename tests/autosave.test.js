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

// What another visit would find: a refresh of this tab, or a new tab when the work is kept.
const refreshed = (from, options) => reopen(from, { navigation: 'reload', ...options }),
    newTab = from => openStudio({ localStorage: from.localStorage }),
    mine = studio => studio.run("[label, raw, marks, pos, view, page, num('tempo')]"),
    tick = (studio, on) => {
        studio.$('keepWork').checked = on;
        studio.$('keepWork').onchange()
    };

test('a refresh during a tour brings the own work back, not the tour', () => {
    for (const kept of [false, true]) {
        const first = openStudio();
        first.run(work);
        first.run('tab(8); seek(3)');
        if (kept) tick(first, true);
        const before = mine(first);
        first.run('startTour(0)');
        first.$('tourNext').click();
        first.run('saveWork()');
        leave(first);
        const second = refreshed(first);
        assert.deepEqual(mine(second), before);
        assert.equal(second.$('tour').hidden, true);
        if (kept) assert.deepEqual(mine(newTab(first)), before);
        else assert.equal(first.localStorage.map.size, 0)
    }
});

test('ticking Keep my work during a tour keeps the own work, and unticking deletes it', () => {
    const first = openStudio();
    first.run(work);
    const before = mine(first);
    first.run('startTour(1)');
    tick(first, true);
    assert.deepEqual(mine(newTab(first)), before);
    tick(first, false);
    leave(first);
    assert.equal(first.localStorage.map.size, 0);
    assert.deepEqual(mine(refreshed(first)), before)
});

test('a second tour started from the first still keeps the own work', () => {
    const first = openStudio();
    first.run(work);
    const before = mine(first);
    first.run('startTour(0); startTour(1)');
    leave(first);
    assert.deepEqual(mine(refreshed(first)), before);
    first.$('tourClose').click();
    assert.deepEqual(mine(first), before)
});

test('a refresh of a tour opened by a link brings earlier work back', () => {
    const earlier = openStudio();
    earlier.run(work);
    leave(earlier);
    const first = reopen(earlier, { url: '?tour=1' });
    assert.equal(first.$('tour').hidden, false);
    leave(first);
    assert.deepEqual(mine(refreshed(first, { url: '?tour=1' })), mine(earlier))
});

test('after a tour the work is back and new changes are kept again', () => {
    const first = openStudio();
    first.run(work);
    const before = mine(first);
    first.run('startTour(0)');
    leave(first);
    first.$('tourClose').click();
    assert.deepEqual(mine(first), before);
    leave(first);
    assert.deepEqual(mine(refreshed(first)), before);
    first.run("$('tempo').value = 90; refresh()");
    leave(first);
    assert.equal(refreshed(first).run("num('tempo')"), 90)
});

test('data loaded while a tour is open is kept, not the work from before the tour', () => {
    const own = [
        ['pasted', "$('type').value = 'DNA'; load('>new\\nGGGGCCCCGG', 'My new data'); refresh(); 1"],
        ['a session', "openSession(JSON.stringify({ ...projectState(), label: 'My new data' })); load('>new\\nGGGGCCCCGG', 'My new data'); refresh(); 1"]
    ];
    for (const [name, code] of own) {
        const first = openStudio({ url: '?tour=2' });
        tick(first, true);
        first.$('tourNext').click();
        first.run(code);
        first.run('saveWork()');
        leave(first);
        assert.equal(refreshed(first, { url: '?tour=2' }).run('raw'), '>new\nGGGGCCCCGG', name + ', after a refresh');
        assert.equal(newTab(first).run('raw'), '>new\nGGGGCCCCGG', name + ', in a new tab')
    }
});

test('the Explorer opens what a tour shows, while the own work is still kept', () => {
    const first = openStudio();
    first.run(work);
    const before = mine(first);
    first.run('startTour(0)');
    leave(first);
    const explorer = openStudio({ file: 'explore.html', url: '?from=studio', sessionStorage: first.sessionStorage });
    assert.equal(explorer.run('al.text'), first.run('raw'));
    assert.deepEqual(mine(refreshed(first)), before)
});

const loadNew = "$('type').value = 'DNA'; load('>new\\nGGGGCCCCGG', 'New'); $('tempo').value = 91; refresh(); 1";

// What the visitor sees as theirs, whichever way it was brought in.
const look = page => page.run('[label, num("tempo"), view]'),
    session = "openSession(JSON.stringify({ ...projectState(), label: 'My insulin', settings: { ...projectState().settings, tempo: '77' } })); 1";

test('opening something of their own ends the tour, whichever way it is opened', () => {
    const ways = {
        load: [loadNew, 'New'],
        'a session with the sequence of the tour': [session, 'My insulin'],
        'the example of the tour': ["pick(shelf.findIndex(x => x[2] === 'P01308')); $('tempo').value = 140; refresh(); 1", null],
        'a demo': ['demo(3); 1', null]
    };
    for (const [name, [code, label]] of Object.entries(ways))
        for (const steps of [0, 3]) {
            const first = openStudio();
            first.run(work);
            first.run('startTour(1)');
            for (let k = 0; k < steps; k++) first.$('tourNext').click();
            first.run(code);
            assert.equal(first.$('tour').hidden, true, name);
            if (label) assert.equal(first.run('label'), label);
            // Changes made afterwards are kept as at any other time.
            first.run("rows[0].level = 33; marks = [1]; refresh(); 1");
            const seen = look(first);
            leave(first);
            const again = refreshed(first);
            assert.deepEqual(look(again), seen, name + ', after ' + steps + ' steps');
            assert.deepEqual(again.run('[rows[0].level, marks]'), [33, [1]], name)
        }
});

test('Undo after that goes to the work from before the tour, not to the tour', () => {
    for (const code of [loadNew, session]) {
        const first = openStudio();
        first.run(work);
        first.run("remember(); startTour(1); 1");
        first.$('tourNext').click();
        first.run(code + '; remember(); 1');
        const seen = [];
        for (let k = 0; k < 3 && first.run('label') !== 'My data'; k++) {
            first.$('undo').onclick();
            seen.push(first.run('label'))
        }
        assert.equal(first.run('label'), 'My data', seen.join(', '));
        assert.ok(!seen.some(x => /insulin · /i.test(x)), seen.join(', '));
        leave(first);
        assert.equal(refreshed(first).run('label'), 'My data')
    }
});

test('Undo during a tour changes neither what is kept nor what the tour goes back to', () => {
    const first = openStudio();
    first.run(work);
    first.run('remember(); startTour(1); remember(); 1');
    first.$('tourNext').click();
    first.run('remember(); 1');
    first.$('undo').onclick();
    assert.equal(first.$('tour').hidden, false);
    leave(first);
    assert.equal(refreshed(first).run('label'), 'My data');
    first.$('tourClose').click();
    assert.equal(first.run('label'), 'My data')
});

test('something that cannot be opened leaves the tour as it is', () => {
    const first = openStudio();
    first.run(work);
    first.run('startTour(1)');
    const shown = first.run('label');
    first.run("openSession('{}'); openSession('nonsense'); applyState(null); try { load('') } catch {} 1");
    assert.deepEqual([first.run('label'), first.$('tour').hidden], [shown, false]);
    leave(first);
    assert.equal(refreshed(first).run('label'), 'My data')
});

test('a full tab storage does not leave an older copy in the browser', () => {
    const first = openStudio({ sessionStorage: new Storage(20000) });
    first.run(work);
    first.$('keepWork').checked = true;
    first.$('keepWork').onchange();
    first.run("load('>big\\n' + 'ACGT'.repeat(5000), 'Big'); refresh(); 1");
    leave(first);
    assert.equal(refreshed(first).run('label'), 'Big')
});

test('settings opened by a link during a tour do not cost the own work', () => {
    const first = openStudio();
    first.run(work);
    first.run("startTour(1); location.hash = '#s=x'; 1");
    leave(first);
    assert.equal(refreshed(first, { url: '#s=x' }).run('label'), 'My data')
});

test('when the work fits but not together with what a tour shows, the work is kept', () => {
    const probe = openStudio();
    probe.run(work);
    leave(probe);
    const size = probe.sessionStorage.getItem('ss-work').length,
        first = openStudio({ sessionStorage: new Storage(size + 1500) });
    first.run(work);
    first.run('startTour(0)');
    leave(first);
    assert.equal(refreshed(first).run('label'), 'My data')
});

test('a link with settings alone, opened during a tour, leaves the alphabet of the own work as it was', () => {
    for (const [type, letters] of [['RNA', 'AUGCUUACGGAUCUAG'], ['DNA', 'ATGCTTACGGATCTAG']])
        for (const tour of [0, 1]) {
            const first = openStudio();
            first.run(`$('type').value = '${type}'; load('>me\\n${letters}\\n>b\\n${letters}', 'Mine'); refresh(); remember(); startTour(${tour}); applyState({ v: 1, style: styles[4][0], c: { tempo: 99 }, view: 'music' }); 1`);
            assert.deepEqual(first.run('[label, kind, val("type"), num("tempo")]'), ['Mine', type, type, 99]);
            leave(first);
            assert.deepEqual(refreshed(first).run('[label, kind]'), ['Mine', type])
        }
});

test('what is opened from a panel during a tour is heard in the same view', () => {
    const first = openStudio();
    first.run(work);
    first.run("setView('music'); startTour(0); 1");
    for (let k = 0; k < 4; k++) first.$('tourNext').click();
    const at = first.run('[view, page]');
    assert.equal(at[0], 'science');
    first.run('hearVariant(0); 1');
    assert.equal(first.$('tour').hidden, true);
    assert.deepEqual(first.run('[view, page]'), at)
});

test('text typed but not loaded is still there after a tour', () => {
    const first = openStudio();
    first.run(work);
    first.$('input').value = '>typed\nACGTACGT';
    first.$('variants').value = 'POS,REF,ALT\n1,A,G';
    first.run('startTour(1)');
    first.$('tourClose').click();
    assert.equal(first.$('input').value, '>typed\nACGTACGT');
    assert.equal(first.$('variants').value, 'POS,REF,ALT\n1,A,G')
});

test('a part recorded in a tour is one Undo away after the tour', () => {
    const page = openStudio();
    page.run(work);
    page.run('startTour(1); 1');
    page.$('tourNext').click();
    page.run("take = [{ at: 0, length: 1, p: 60, v: 1, sound: 'Piano' }]; 1");
    page.$('tourClose').click();
    assert.deepEqual(page.run('take'), []);
    page.$('undo').onclick();
    assert.equal(page.run('take.length'), 1)
});
