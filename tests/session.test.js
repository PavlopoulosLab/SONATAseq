import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const change = (studio, id, value) => {
    studio.$(id).value = value;
    studio.$('panes').dispatchEvent({ type: 'change', target: studio.$(id) });
    studio.run('remember()')
};
const state = studio => studio.run("[label, rows, map, A, B, view, projectState().settings]");
const file = text => ({ files: [{ text: async () => text }], value: '' });
const open = async (studio, text) => {
    studio.page = file(text);
    await studio.$('restore').onchange.call(studio.page)
};

test('a session file is readable JSON and brings every parameter back in a fresh page', async () => {
    const first = openStudio();
    first.run("($('type').value = 'Protein', load('>mine\\nMKVLA\\n>other\\nMKILA', 'My data'), setView('science'), 1)");
    change(first, 'mapBy', 'Water affinity');
    change(first, 'tempo', 143);
    first.run("(rows[1].sound = 'Violin', map.K = 77, refresh(), 1)");
    first.$('project').click();
    const text = first.downloads.at(-1).text,
        saved = JSON.parse(text);
    assert.equal(saved.app, 'Nucleotune');
    assert.ok(text.includes('\n  "'));
    assert.equal(saved.summary.Timing.Tempo, '143 BPM');
    const second = openStudio();
    await open(second, text);
    assert.deepEqual(state(second), state(first));
    assert.deepEqual(second.run('events()'), first.run('events()'))
});

test('a project saved before these settings existed opens with the default mapping', async () => {
    const first = openStudio();
    first.run('(pick(0), 1)');
    const old = first.run('projectState()');
    for (const id of ['mapBy', 'bright', 'charge', 'frame']) delete old.settings[id];
    const second = openStudio();
    second.run('(pick(0), 1)');
    change(second, 'mapBy', 'Water affinity');
    change(second, 'bright', 'Residue size');
    await open(second, JSON.stringify(old));
    assert.deepEqual(second.run("[val('mapBy'), val('bright')]"), ['Alphabetical', 'Nothing']);
    assert.deepEqual(second.run('events()'), first.run('events()'))
});

test('a file that is not a session is refused and leaves everything as it was', async () => {
    const studio = openStudio();
    change(studio, 'tempo', 99);
    const before = state(studio),
        good = studio.run('projectState()');
    for (const text of ['not json', '{"version":1}', '[]', 'null', JSON.stringify({ ...good, raw: '>a\n1234' }), JSON.stringify({ ...good, raw: '>a\nAC\n>b\nAC\n>c\nAC\n>d\nAC\n>e\nAC\n>f\nAC\n>g\nAC\n>h\nAC' })]) {
        await open(studio, text);
        assert.match(studio.$('notice').textContent, /session/i, text.slice(0, 30));
        assert.deepEqual(state(studio), before)
    }
});

test('undo and redo walk through changes to settings, instruments, notes and sequences', () => {
    const studio = openStudio(),
        seen = [state(studio)];
    assert.equal(studio.$('undo').disabled, true);
    change(studio, 'tempo', 143);
    seen.push(state(studio));
    studio.run("(rows[0].sound = 'Violin', mixer(), refresh(), remember(), 1)");
    seen.push(state(studio));
    studio.run('(map.A = 80, renderMap(), refresh(), remember(), 1)');
    seen.push(state(studio));
    studio.run('(pick(0), remember(), 1)');
    seen.push(state(studio));
    studio.run("(setView('science'), remember(), 1)");
    seen.push(state(studio));
    for (let i = seen.length - 2; i >= 0; i--) {
        studio.$('undo').click();
        assert.deepEqual(state(studio), seen[i], 'undo to ' + i)
    }
    assert.equal(studio.$('undo').disabled, true);
    for (let i = 1; i < seen.length; i++) {
        studio.$('redo').click();
        assert.deepEqual(state(studio), seen[i], 'redo to ' + i)
    }
    assert.equal(studio.$('redo').disabled, true)
});

test('undo catches a change made a moment ago, names it, and a new change drops the redo steps', () => {
    const studio = openStudio(),
        before = studio.run("val('tempo')");
    studio.$('tempo').value = 200;
    studio.run('(refresh(), 1)');
    studio.$('undo').click();
    assert.equal(studio.run("val('tempo')"), before);
    assert.match(studio.$('notice').textContent, /Tempo/);
    assert.equal(studio.$('redo').disabled, false);
    change(studio, 'tempo', 120);
    assert.equal(studio.$('redo').disabled, true)
});

test('undo leaves the volume, the playing position and unloaded text alone', () => {
    const studio = openStudio();
    change(studio, 'tempo', 150);
    studio.$('volume').value = 31;
    studio.$('input').value = '>draft\nACG';
    studio.run('(seek(7), 1)');
    studio.$('undo').click();
    assert.deepEqual(studio.run("[val('volume'), pos, val('input')]"), ['31', 7, '>draft\nACG'])
});

test('the keyboard undoes and redoes, but typing in a text box keeps its own undo', () => {
    const studio = openStudio(),
        press = (key, extra = {}, target = { tagName: 'BODY' }) => studio.fire('keydown', { key, code: '', metaKey: true, target, preventDefault() {}, ...extra }),
        before = studio.run("val('tempo')");
    change(studio, 'tempo', 150);
    press('z', {}, { tagName: 'TEXTAREA' });
    assert.equal(studio.run("val('tempo')"), '150');
    press('z');
    assert.equal(studio.run("val('tempo')"), before);
    press('Z', { shiftKey: true });
    assert.equal(studio.run("val('tempo')"), '150')
});

test('settings listed as unused in a mode really do not change what plays', () => {
    const studio = openStudio();
    const check = (load, modes) => {
        for (const mode of modes) {
            studio.run(`(${load}, putSound({ mode: ${JSON.stringify(mode)}, ...PLAIN }), refresh(), 1)`);
            const base = studio.run('events()'),
                ids = studio.run('unusedParameters().map(p => p.id)');
            assert.ok(base.length, mode);
            for (const id of ids) {
                studio.run(`(() => { const e = $('${id}'); window.old = e.value;
                    if (e.tagName === 'SELECT') e.selectedIndex = e.options.length - 1 - (e.selectedIndex === e.options.length - 1);
                    else e.value = +e.value === +e.max ? e.min : e.max || '9'; prepare() })()`);
                assert.deepEqual(studio.run('events()'), base, `${id} in ${mode}`);
                studio.run(`($('${id}').value = window.old, prepare(), 1)`)
            }
        }
    };
    const shared = ['Arranged', 'Direct', 'Differences', 'Consensus', 'Entropy'];
    check('pick(0)', [...shared, ...studio.run('bioModes')]);
    check("openPair(ensCache['ACTB DNA'], 1, 'x')", [...shared, 'Codons', 'Helix stability'])
});

test('playing shows the parameters in use, and later changes show there too', async () => {
    const studio = openStudio();
    assert.equal(studio.$('used').hidden, true);
    studio.run("(pick(0), setView('science'), $('mode').value = 'Direct', $('mode').onchange(), showUsed(), 1)");
    assert.equal(studio.$('used').hidden, false);
    const text = studio.$('usedBody').textContent;
    for (const word of ['Alpha globins', 'Direct', 'Steel pan', 'Tempo', 'Notes']) assert.ok(text.includes(word), word);
    change(studio, 'tempo', 177);
    assert.match(studio.$('usedBody').textContent, /177 BPM/)
});

test('several undos and redos in a row each name the change they take back', () => {
    const studio = openStudio(),
        said = () => studio.$('notice').textContent,
        names = ['Tempo', 'Note map', 'Annotations', 'Structures', 'Tempo'];
    change(studio, 'tempo', 143);
    studio.run('(map.A = 80, renderMap(), refresh(), remember(), 1)');
    studio.run("(known = rows.map(() => null), refresh(), remember(), 1)");
    studio.run('(shapes = rows.map(() => null), refresh(), remember(), 1)');
    change(studio, 'tempo', 120);
    for (let i = names.length - 1; i >= 0; i--) {
        assert.equal(studio.$('undo').title, 'Undo: ' + names[i]);
        studio.$('undo').click();
        assert.equal(said(), 'Undone: ' + names[i]);
        assert.equal(studio.$('redo').title, 'Redo: ' + names[i])
    }
    for (const name of names) {
        assert.equal(studio.$('redo').title, 'Redo: ' + name);
        studio.$('redo').click();
        assert.equal(said(), 'Redone: ' + name)
    }
});

test('choosing a part or Keep to the key in the Note editor is not an undo step', () => {
    const studio = openStudio(),
        look = (part, fit) => {
            studio.$('editPart').value = part;
            studio.$('editPart').onchange();
            studio.$('editFit').checked = fit
        };
    studio.run("(tab(14), editNote('next'), editNote('up'), remember(), 1)");
    const edited = studio.run('events()');
    studio.$('undo').click();
    look('Bass', false);
    studio.run('(remember(), 1)');
    assert.equal(studio.$('redo').disabled, false, 'looking at another part keeps Redo');
    studio.$('redo').click();
    assert.deepEqual(studio.run('events()'), edited);
    look('Harmony', true);
    studio.run("(editNote('next'), editNote('up'), remember(), 1)");
    assert.equal(studio.$('undo').title, 'Undo: Edited notes')
});

test('a session saved with the menus of the Note editor in it still loads', async () => {
    const first = openStudio();
    first.run("(tab(14), editNote('next'), editNote('up'), 1)");
    const old = first.run('projectState()');
    Object.assign(old.settings, { editPart: 'Bass', editFit: false });
    const second = openStudio();
    await open(second, JSON.stringify(old));
    assert.match(second.$('notice').textContent, /^Session loaded/);
    assert.deepEqual(second.run('events()'), first.run('events()'))
});

test('a session saved while the app was called SONATAseq still opens', () => {
    const { run, $ } = openStudio();
    run("load('>a\\nACGTACGT', 'Old work'); refresh(); 1");
    const old = run('JSON.stringify({ ...JSON.parse(sessionText()), app: "SONATAseq" })');
    run('demo(0); 1');
    run('openSession(' + JSON.stringify(old) + '); 1');
    assert.deepEqual(run('[label, raw]'), ['Old work', '>a\nACGTACGT'])
});
