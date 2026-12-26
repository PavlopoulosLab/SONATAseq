// The note editor: changes laid over the notes that the sequences give, in the musician view only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const EDITOR = 14;
const open = (url = '?lib=0&tab=14') => {
    const page = openStudio({ url });
    page.give('AudioContext', FakeAudio);
    return page
};
const row1 = run => run("events().filter(e => e.src === 'Row 1')");
const first = run => run("(chooseNote(editable()[0].tag), 1)") && run('chosenEvent()');

test('the editor has a panel under Sound, and the note timeline moved into it', () => {
    const { run } = open();
    assert.equal(run('pages[page]'), 'Note editor');
    assert.ok(run('VIEW_TABS.music').includes(EDITOR));
    assert.equal(run("document.querySelectorAll('[id]').filter(e => e.id === 'roll').length"), 1);
    assert.equal(run("!!$('roll').closest('#p14')"), true)
});

test('choosing a note says what it is', () => {
    const { run, $ } = open(), e = first(run);
    assert.equal(e.src, 'Row 1');
    assert.match($('editSaid').textContent, new RegExp(run(`pitch(${e.p})`).replace('#', '\\#') + '.*column ' + (e.i + 1)))
});

test('a note can go up and down, and nothing else changes', () => {
    const { run, $ } = open(), before = run('events()'), e = first(run);
    $('editFit').checked = false;
    run("(editNote('up'), 1)");
    const after = run('events()'), at = before.findIndex(x => x.src === 'Row 1');
    assert.equal(after[at].p, e.p + 1);
    assert.equal(after[at].hand, true);
    after[at] = before[at];
    assert.deepEqual(after, before);
    run("(editNote('down'), editNote('octaveUp'), 1)");
    assert.equal(run('chosenEvent().p'), e.p + 12)
});

test('with Keep to the key on, a step goes to the next note of the palette', () => {
    const { run, $ } = open();
    first(run);
    assert.equal($('editFit').checked, true);
    for (let i = 0; i < 9; i++) {
        run("(editNote('up'), 1)");
        assert.equal(run('fitKey(chosenEvent().p) === chosenEvent().p'), true)
    }
});

test('a drum goes to the next drum', () => {
    const { run, $ } = open();
    $('editPart').value = 'Kit';
    $('editPart').onchange();
    first(run);
    const list = run('SS.DRUM_NOTES.map(d => d[0])'), was = run('chosenEvent().p');
    run("(editNote('up'), 1)");
    assert.equal(run('chosenEvent().p'), list[list.indexOf(was) + 1])
});

test('a note can move to another column, last longer and sound louder', () => {
    const { run } = open(), e = first(run), dt = run('timing().dt');
    run("(editNote('later'), 1)");
    const moved = run('chosenEvent()');
    assert.equal(moved.i, e.i + 1);
    assert.ok(Math.abs(moved.at - e.at - (run(`plan[${e.i + 1}].t - plan[${e.i}].t`))) < 1e-9);
    assert.equal(run(`plan[${e.i + 1}].a.some(x => x === chosenEvent())`), true, 'it plays with its new column');
    assert.equal(run(`plan[${e.i}].a.filter(x => x.src === 'Row 1').length`), 0);
    run("(editNote('longer'), editNote('louder'), 1)");
    const now = run('chosenEvent()');
    assert.ok(Math.abs(now.l - e.l - dt / 2) < 1e-9);
    assert.ok(now.v > e.v);
    run("(editNote('earlier'), 1)");
    assert.equal(run('chosenEvent().i'), e.i)
});

test('a note never gets shorter than can be heard, nor leaves the range', () => {
    const { run } = open();
    first(run);
    run("(Array.from({ length: 40 }, () => editNote('shorter')), Array.from({ length: 5 }, () => editNote('earlier')), 1)");
    const e = run('chosenEvent()');
    assert.ok(e.l >= .025);
    assert.equal(e.i, 0)
});

test('a removed note stays in sight and can be put back', () => {
    const { run, $ } = open(), before = run('events()');
    first(run);
    run("(editNote('remove'), 1)");
    assert.equal(run('events().length'), before.length - 1);
    assert.equal(run('chosenGhost()'), true);
    assert.match($('editSaid').textContent, /removed/i);
    run("(editNote('remove'), 1)");
    assert.deepEqual(run('events()'), before)
});

test('a note can be added to a part, and it plays with the sound of that part', () => {
    const { run } = open(), count = row1(run).length;
    run("(addNote(5, 67), 1)");
    const e = run('chosenEvent()');
    assert.deepEqual([e.src, e.p, e.i, e.sound, e.ch, e.hand], ['Row 1', 67, 5, run('rows[0].sound'), 0, true]);
    assert.equal(row1(run).length, count + 1);
    run("(editNote('later'), editNote('octaveUp'), 1)");
    assert.deepEqual(run('[chosenEvent().i, chosenEvent().p]'), [6, 79]);
    run('(rows[0].mute = true, refresh(), 1)');
    assert.equal(row1(run).length, 0);
    run("(rows[0].mute = false, refresh(), chooseNote({ kind: 'added', index: 0 }), editNote('remove'), 1)");
    assert.equal(row1(run).length, count)
});

test('your recorded part can be edited too', () => {
    const { run, $ } = open();
    run("(take = safeTake([{ at: 3, length: 2, p: 72, v: .8, sound: 'Piano' }]), refresh(), 1)");
    $('editPart').value = 'You';
    $('editPart').onchange();
    first(run);
    run("(editNote('later'), editNote('octaveDown'), editNote('longer'), 1)");
    assert.deepEqual(run('take.map(n => [n.at, n.length, n.p])'), [[4, 2.5, 60]]);
    run("(editNote('remove'), 1)");
    assert.equal(run('take.length'), 0)
});

test('Back to the sequence undoes one note, Restore all notes every one', () => {
    const { run, $ } = open(), before = run('events()');
    first(run);
    run("(editNote('octaveUp'), editNote('later'), editNote('reset'), 1)");
    assert.deepEqual(run('events()'), before);
    run("(editNote('octaveUp'), addNote(9, 60), 1)");
    assert.equal($('editReset').disabled, false);
    $('editReset').onclick();
    assert.deepEqual(run('events()'), before);
    assert.equal($('editReset').disabled, true)
});

test('the scientist view plays the data and never an edit', () => {
    const { run } = open();
    first(run);
    run("(editNote('octaveUp'), addNote(9, 60), setView('science'), 1)");
    assert.equal(run('events().some(e => e.hand)'), false);
    assert.equal(run("editNote('up')"), false);
    run("(setView('music'), 1)");
    assert.equal(run('events().filter(e => e.hand).length'), 2)
});

test('edits belong to the listening mode they were made in', () => {
    const { run, $ } = open();
    first(run);
    run("(editNote('octaveUp'), 1)");
    run("($('mode').value = 'Direct', refresh(), 1)");
    assert.equal(run('events().some(e => e.hand)'), false);
    run("($('mode').value = 'Arranged', refresh(), 1)");
    assert.equal(run('events().filter(e => e.hand).length'), 1);
    run("($('mode').value = 'Consensus', refresh(), 1)");
    assert.equal($('editPart').disabled, true);
    assert.match($('editSaid').textContent, /Arranged/)
});

test('edits stay with their note when the tempo, the key or the style changes', () => {
    const { run } = open(), e = first(run);
    run("(editNote('octaveUp'), $('tempo').value = 133, refresh(), 1)");
    const now = run('events()').filter(x => x.hand);
    assert.deepEqual(now.map(x => [x.src, x.i, x.p]), [['Row 1', e.i, e.p + 12]])
});

test('another sequence starts without edits', () => {
    const { run } = open();
    first(run);
    run("(editNote('octaveUp'), addNote(4, 60), pick(1), 1)");
    assert.equal(run('edits.changed.length + edits.added.length'), 0)
});

test('undo, sessions and the summary know about edits', () => {
    const { run, $ } = open();
    run('(startUndo(), 1)');
    const before = run('events()');
    first(run);
    run("(editNote('octaveUp'), remember(), 1)");
    assert.match($('undo').title, /Edited notes/);
    run("(addNote(7, 64), remember(), 1)");
    const was = run('events()'), session = run('projectState()');
    assert.match(JSON.stringify(run('usedParameters()')), /"Edited notes":"1 changed, 1 added"/);
    const other = open('?lib=2');
    other.give('work', session);
    other.run('(openProject(work), 1)');
    assert.deepEqual(other.run('events()'), was);
    $('undo').onclick();
    $('undo').onclick();
    assert.deepEqual(run('events()'), before)
});

test('a session with broken edits opens with the sound ones only', () => {
    const { run, give } = open(), session = run('projectState()');
    session.edits = { changed: [{ mode: 'Arranged', src: 'Row 1', i: 0, n: 0, up: 1e9 }, { src: '<b>', i: 'x' }, null, { mode: 'Arranged', src: 'Row 1', i: 2, n: 0, up: 2 }], added: 'no' };
    give('work', session);
    run('(openProject(work), 1)');
    assert.deepEqual(run('edits.changed.map(c => [c.i, c.up])'), [[0, 107], [2, 2]]);
    assert.deepEqual(run('edits.added'), [])
});

test('files of notes say which ones were edited', () => {
    const page = open(), { run, $, downloads } = page;
    first(run);
    run("(editNote('octaveUp'), 1)");
    $('events').onclick();
    const lines = downloads.at(-1).text.trim().split(/\r?\n/);
    assert.match(lines[0], /edited/);
    assert.equal(lines.filter(l => /,"?yes"?$/.test(l)).length, 1)
});

test('the count of exact notes leaves edited ones out', () => {
    const { run } = open('?lib=0&tab=14');
    run("($('mode').value = 'Direct', refresh(), 1)");
    const was = run('mappingShare()');
    assert.equal(was.exact, was.heard);
    run("(chooseNote(editable()[0].tag), editNote('octaveUp'), addNote(3, 60), 1)");
    const now = run('mappingShare()');
    assert.deepEqual([now.heard, now.exact], [was.heard - 1, was.exact - 1])
});

test('the keys of the keyboard walk through the notes and change them', () => {
    const { run, $ } = open();
    first(run);
    const press = (key, more = {}) => run(`(() => { let stopped = 0; $('editor').onkeydown({ key: '${key}', preventDefault() { stopped++ }, stopPropagation() {}, ...${JSON.stringify(more)} }); return stopped })()`);
    const a = run('chosenEvent()');
    assert.equal(press('ArrowRight'), 1);
    assert.ok(run('chosenEvent().at') > a.at);
    press('ArrowLeft');
    assert.deepEqual(run('chosenEvent()'), a);
    press('ArrowUp', { shiftKey: true });
    assert.equal(run('chosenEvent().p'), a.p + 12);
    press('Delete');
    assert.equal(run('chosenGhost()'), true);
    assert.equal(press('Tab'), 0, 'Tab still leaves the editor')
});

test('a place on the grid is a column and a pitch, and a note is found where it is drawn', () => {
    const { run } = open(), e = first(run);
    const box = run('noteBox(chosenEvent())');
    assert.deepEqual(run(`(() => { const s = placeAt(${box.x + 2}, ${box.y + 2}); return [s.i, s.p, s.note.src] })()`), [e.i, e.p, 'Row 1'])
});

test('the menu of parts is left alone while the music moves on', () => {
    const { run, $ } = open();
    run("(globalThis.option = $('editPart').options[0], playing = true, pos = A + 40, draw(), 1)");
    assert.equal(run("$('editPart').options[0] === option"), true);
    assert.equal($('editWhere').textContent, 'Columns 33 to 64')
});

test('an added note is as loud as the notes of its part, however many sequences sound', () => {
    const { run, $ } = open(),
        ratio = mode => run(`(() => {
            edits = { changed: [], added: [] };
            $('mode').value = '${mode}';
            refresh();
            const made = events().find(e => e.src === 'Row 2');
            $('editPart').value = 'Row 2';
            addNote(made.i, 60);
            return events().find(e => e.src === 'Row 2' && e.hand).v / events().find(e => e.src === 'Row 2' && !e.hand).v
        })()`);
    $('type').value = 'DNA';
    run("(load(Array.from({ length: 32 }, (_, i) => '>s' + i + '\\n' + (i % 2 ? 'TTGACCAT' : 'ACGTACGT')).join('\\n'), 'Many'), 1)");
    for (const mode of ['Direct', 'Differences']) {
        assert.ok(Math.abs(ratio(mode) - .8) < 1e-9, mode + ' ' + ratio(mode));
        run('(chooseRows([1, 3, 5, 7, 9, 11, 13, 15]), 1)');
        assert.ok(Math.abs(ratio(mode) - .8) < 1e-9, mode + ' with 8 of the rows');
        run('(chooseRows(rows.map((_, j) => j)), 1)')
    }
    run("($('mode').value = 'Arranged', edits = { changed: [], added: [] }, refresh(), $('editPart').value = 'Row 2', addNote(0, 60), 1)");
    assert.ok(Math.abs(run("events().find(e => e.hand).v - rows[1].level / 100 * .8")) < 1e-9, 'Arranged stays as it was')
});

test('a moved drum stays a drum of the kit when the style changes', () => {
    const { run } = open(), drums = run('SS.DRUM_NOTES.map(d => d[0])');
    run("$('editPart').value = 'Kit'; refresh(); for (const { tag } of editable().slice(0, 40)) { chooseNote(tag); editNote('up') } 1");
    assert.ok(run('edits.changed.length') > 20);
    for (let i = 0; i < run('styles.length'); i++) {
        run(`preset(${i}); 1`);
        const odd = run("events().filter(e => e.sound === 'Drums' && e.hand).map(e => e.p)").filter(p => !drums.includes(p));
        assert.deepEqual(odd, [], run(`styles[${i}][0]`))
    }
});

test('Softer works at once after Louder has reached the limit', () => {
    const { run } = open(), v = () => run('chosenEvent().v');
    first(run);
    const start = v();
    run("for (let k = 0; k < 12; k++) editNote('louder'); 1");
    assert.equal(v(), 1.5);
    run("editNote('softer'); 1");
    assert.ok(Math.abs(v() - 1.2) < 1e-9, String(v()));
    run("for (let k = 0; k < 40; k++) editNote('softer'); 1");
    const least = v();
    run("editNote('louder'); 1");
    assert.ok(v() > least * 1.2, 'the same at the quiet end');
    assert.ok(start > least)
});

test('an edit taken back by hand leaves nothing behind', () => {
    const { run } = open('?lib=0&tab=14&mode=Direct');
    for (const level of [90, 1]) {
        run(`rows.forEach(r => r.level = ${level}); refresh(); 1`);
        for (const [there, back] of [['louder', 'softer'], ['softer', 'louder'], ['up', 'down'], ['later', 'earlier']]) {
            if (level === 1 && there !== 'up' && there !== 'later') continue;
            const left = run(`editable().slice(0, 25).map(x => x.tag).filter(tag => { edits = { changed: [], added: [] }; refresh(); chooseNote(tag); editNote('${there}'); editNote('${back}'); return edits.changed.length }).length`);
            assert.equal(left, 0, there + ' and ' + back + ' at level ' + level)
        }
    }
});

test('after a change of rhythm every press still moves a drum by one line', () => {
    const { run } = open(), drums = run('SS.DRUM_NOTES.map(d => d[0])');
    run("$('from').value = 1; $('to').value = 24; range(); $('beat').value = 'Reggae'; $('editPart').value = 'Kit'; refresh(); globalThis.kitTags = editable().map(x => x.tag); 1");
    let tried = 0;
    for (let k = 0; k < run('kitTags.length'); k++)
        for (const beat of ['Bossa', 'House', 'Swing'])
            for (const [press, way] of [['up', 1], ['down', -1]]) {
                run(`edits = { changed: [], added: [] }; $('beat').value = 'Reggae'; refresh(); chooseNote(kitTags[${k}]); editNote('up'); $('beat').value = '${beat}'; refresh(); 1`);
                const before = run('chosenEvent()?.p ?? null');
                if (before === null) continue;
                tried++;
                run(`editNote('${press}'); 1`);
                const want = drums[Math.max(0, Math.min(drums.length - 1, drums.indexOf(before) + way))];
                assert.equal(run('chosenEvent().p'), want, `${beat}, note ${k}, ${press} from ${before}`)
            }
    assert.ok(tried > 30, String(tried))
});

test('the names at the edge of the note editor do not cover each other', () => {
    const { run } = open('?lib=0&tab=14&mode=Direct');
    for (const key of ['C', 'C#', 'D', 'A#'])
        for (const to of [12, 40]) {
            const said = run(`$('key').value = '${key}'; $('to').value = ${to}; range(); refresh(); globalThis.said = []; { const was = text; text = (g, s, x, y, c) => { if (x === 2) said.push(y); was(g, s, x, y, c) }; drawEditor(); text = was } said`).sort((a, b) => a - b);
            assert.ok(said.length > 1);
            for (let k = 1; k < said.length; k++) assert.ok(said[k] - said[k - 1] >= 12, key + ' ' + said.join())
        }
});
