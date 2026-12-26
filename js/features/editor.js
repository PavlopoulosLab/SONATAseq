'use strict';
// The Note editor: a piano roll for one part at a time, and buttons and keys that do the same.
// It works in the musician view. In the scientist view the notes always follow the data.
const EDITOR = 14;
pages.push('Note editor');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 14">Note editor</button>');
tabButtons.push(Array.from($('tabs').children).at(-1));
$('panes').insertAdjacentHTML('beforeend', '<div id="p14" hidden></div>');
PANELS.push(['M3 4h14v12H3ZM5 7h4M8 10h5M11 13h4', 'See every note, and change the ones you want by hand.']);
tabButtons[EDITOR].insertAdjacentHTML('afterbegin', panelIcon(EDITOR));

const EDIT_STEPS = [
    [['prev', 'Previous note'], ['next', 'Next note'], ['hear', 'Hear it']],
    [['up', 'Higher'], ['down', 'Lower'], ['octaveUp', 'Octave up'], ['octaveDown', 'Octave down']],
    [['earlier', 'Earlier'], ['later', 'Later'], ['longer', 'Longer'], ['shorter', 'Shorter']],
    [['louder', 'Louder'], ['softer', 'Softer']],
    [['add', 'Add a note'], ['remove', 'Remove'], ['reset', 'Back to the sequence']]
];
$('p14').innerHTML = card('Note editor', '<p class="science-only">In this view the notes always follow the data, so they cannot be edited. Edits made as a musician are kept, and sound only there.</p><div class="music-only"><p>Click a note to choose it. Drag it up or down to change its pitch, sideways to move it, or drag its right end to make it longer. Double-click an empty place to add a note. Your sequence never changes, and every edit can be taken back.</p>' +
        '<div class="row compact"><label>Part <select id="editPart"></select></label><label><input type="checkbox" id="editFit" checked> Keep to the key</label><button id="editBack" aria-label="Earlier columns">◀</button><span id="editWhere"></span><button id="editOn" aria-label="Later columns">▶</button></div>' +
        '<canvas id="editor" tabindex="0" height="320" role="application" aria-label="Piano roll. Left and right choose a note, up and down change its pitch, with Shift by an octave. Shift with left and right moves it. Plus and minus change its length, Delete removes it, Enter plays it." aria-describedby="editSaid"></canvas>' +
        '<p id="editSaid" role="status"></p><div id="editTools">' + EDIT_STEPS.map(g => '<div class="row">' + g.map(([k, t]) => '<button data-step="' + k + '">' + t + '</button>').join('') + '</div>').join('') + '<div class="row">' + button('editReset', 'Restore all notes') + '</div></div>' +
        '<p class="hint">Edits go into WAV, MIDI, sheet music and saved sessions. A share link does not carry them. They belong to the listening mode you made them in.</p></div>') +
    card('All notes', '<p>The whole range at a glance. Pitch rises upward. Green marks sequence notes and violet marks accompaniment. Click to go there.</p><canvas id="roll" height="140"></canvas>');

let chosen = null,
    // The empty place that was clicked last, where Add a note puts it.
    spot = null,
    tags = new Map(),
    ghosts = [],
    dragged = null;

const PART_NAMES = { Harmony: 'Chords', Bass: 'Bass', Kit: 'Drums', You: 'Your part' },
    canEdit = () => view === 'music' && ROW_MODES.includes(val('mode')),
    editPart = () => val('editPart'),
    onDrums = () => partVoice(editPart())?.sound === 'Drums';

// How a part sounds now, or null when it is silent.
function partVoice(src) {
    const row = /^Row (\d+)$/.exec(src)?.[1];
    if (row) {
        const r = rows[row - 1];
        return r && isHeard(r) ? { sound: r.sound, v: r.level / 100 / crowd, pan: r.pan / 100, ch: row - 1 } : null
    }
    const j = ['Harmony', 'Bass', 'Kit'].indexOf(src);
    if (j < 0 || val('mode') !== 'Arranged' || val('form') === 'Rows only') return null;
    const alone = bandAlone(),
        silent = $('bandMute' + j).checked || !num('back' + j) || (alone ? !$('bandSolo' + j).checked : rows.some(r => r.solo));
    return silent ? null : { sound: j === 2 ? 'Drums' : val('sound' + j), v: num('back' + j) / 100 * [.4, .9, .8][j], pan: num('bandPan' + j) / 100, ch: 'band' + j }
}
const partList = () => [...rows.map((_, j) => 'Row ' + (j + 1)), 'Harmony', 'Bass', 'Kit'].filter(partVoice).concat(take.length ? ['You'] : []);

// Runs at the end of every new plan and returns how many notes came or went.
afterPlan = () => {
    tags = new Map();
    ghosts = [];
    // Your part comes in the order it is kept.
    const mine = take.map((n, index) => ({ index, i: Math.floor(n.at) })).filter(({ i }) => i >= A && i <= B),
        seen = {};
    for (const { index, i } of mine) tags.set(plan[i - A].a.filter(e => e.src === 'You')[seen[i] = (seen[i] ?? -1) + 1], { kind: 'take', index });
    if (view !== 'music') return 0;
    const mode = val('mode'),
        { dt } = timing(),
        made = SS.editNotes(plan, A, dt, edits.changed.filter(c => c.mode === mode));
    for (const [e, tag] of made.tags) if (e.src !== 'You') tags.set(e, tag);
    ghosts = made.ghosts;
    let added = 0;
    edits.added.forEach((n, index) => {
        const voice = n.mode === mode && n.at >= A && n.at <= B && partVoice(n.src);
        if (!voice) return;
        const e = { sound: voice.sound, p: n.p, l: Math.max(.025, n.length * dt), v: voice.v * n.v, pan: voice.pan, src: n.src, at: plan[n.at - A].t, i: n.at, ch: voice.ch, hand: true };
        plan[n.at - A].a.push(e);
        tags.set(e, { kind: 'added', index });
        added++
    });
    return added - ghosts.length
};

// The tag of a note. Columns without edits need none until they are looked at.
function tagOf(e) {
    if (tags.has(e)) return tags.get(e);
    const tag = { kind: 'made', src: e.src, i: e.i, n: plan[e.i - A].a.filter(x => x.src === e.src && tags.get(x)?.kind !== 'added' && (tags.get(x)?.i ?? e.i) === e.i).indexOf(e) };
    tags.set(e, tag);
    return tag
}
// The notes of the chosen part from left to right, with the removed ones in their old place.
function editable(from = A, to = B) {
    if (!canEdit()) return [];
    const src = editPart(),
        gone = new Set(ghosts);
    return [...plan.slice(from - A, to - A + 1).flatMap(x => x.a), ...ghosts.filter(e => e.i >= from && e.i <= to)].filter(e => e.src === src).map(e => ({ e, tag: tagOf(e), ghost: gone.has(e) })).sort((a, b) => a.e.at - b.e.at || a.e.p - b.e.p)
}
const chosenNote = () => chosen && editable().find(x => SS.sameNote(x.tag, chosen)) || null,
    chosenEvent = () => chosenNote()?.e ?? null,
    chosenGhost = () => !!chosenNote()?.ghost;

function chooseNote(tag, go = true) {
    chosen = tag;
    spot = null;
    const src = tag.kind === 'take' ? 'You' : tag.kind === 'added' ? edits.added[tag.index]?.src : tag.src;
    if (partList().includes(src)) $('editPart').value = src;
    const e = chosenEvent();
    // The page of the editor is the one the player is on.
    if (go && e && !playing && pageOf(e.i) !== pageOf(pos)) seek(e.i);
    showEditor()
}

/* changes */
function nextPitch(p, by, drum) {
    if (drum) {
        const list = SS.DRUM_NOTES.map(d => d[0]);
        return list[clamp(list.reduce((best, d, j) => Math.abs(d - p) < Math.abs(list[best] - p) ? j : best, 0) + Math.sign(by), 0, list.length - 1)]
    }
    let q = p + by;
    if (Math.abs(by) === 1 && $('editFit').checked)
        while (q >= 12 && q <= 119 && fitKey(q) !== q) q += by;
    return q >= 12 && q <= 119 ? q : p
}
const putAt = (list, i, x) => x === null ? list.filter((_, j) => j !== i) : list.map((y, j) => j === i ? x : y);

// Applies { p, by, long, loud, off } to the chosen note, where `p` is the new pitch.
function applyEdit({ p, by = 0, long = 0, loud = 1, off }) {
    const e = chosenEvent(),
        { dt } = timing();
    if (!e) return false;
    const to = clamp(e.i + by, A, B);
    if (chosen.kind === 'made') {
        const mode = val('mode'),
            // A press past the loudest or softest counts only as far as it is heard.
            most = e.v * loud,
            heard = loud === 1 || most >= .01 && most <= 1.5 ? loud : clamp(most, .01, 1.5) / e.v,
            was = edits.changed.find(c => c.mode === mode && c.src === chosen.src && c.i === chosen.i && c.n === chosen.n) ?? {},
            change = { up: p === undefined ? was.up ?? 0 : p - (e.from ?? e.p), by: (was.by ?? 0) + to - e.i, long: Math.max((was.long ?? 0) + Math.max(long, (.025 - e.l) / dt), -64), loud: +((was.loud ?? 1) * heard).toFixed(9) };
        if (off !== undefined) change.off = off;
        if (!long) change.long = was.long ?? 0;
        edits = { ...edits, changed: SS.changeNote(edits.changed, mode, chosen, change) }
    } else {
        const list = chosen.kind === 'take' ? take : edits.added,
            n = list[chosen.index],
            next = off ? null : { ...n, p: p ?? n.p, at: clamp(n.at + to - e.i, A, B + .999), length: clamp(n.length + long, .1, 64), v: clamp(n.v * loud, .05, 1) },
            changed = putAt(list, chosen.index, next);
        chosen.kind === 'take' ? take = changed : edits = { ...edits, added: changed };
        if (off) chosen = null
    }
    refresh();
    return true
}

function editNote(what) {
    if (!canEdit()) return false;
    if (what === 'add') return addNote(spot?.i ?? pos, spot?.p ?? chosenEvent()?.p);
    if (what === 'prev' || what === 'next') {
        const list = editable(),
            at = chosen ? list.findIndex(x => SS.sameNote(x.tag, chosen)) : -1,
            near = list.findIndex(x => x.e.i >= pos),
            to = at >= 0 ? at + (what === 'next' ? 1 : -1) : near < 0 ? list.length - 1 : near;
        if (!list[to]) return false;
        chooseNote(list[to].tag);
        hearNote();
        return true
    }
    const e = chosenEvent();
    if (!e) return false;
    if (what === 'hear') return hearNote();
    const drum = e.sound === 'Drums';
    if (what === 'reset') {
        if (chosen.kind !== 'made') return applyEdit({ off: true });
        edits = { ...edits, changed: SS.changeNote(edits.changed, val('mode'), chosen, null) };
        refresh();
        return true
    }
    const done = applyEdit({
        up: () => ({ p: nextPitch(e.p, 1, drum) }),
        down: () => ({ p: nextPitch(e.p, -1, drum) }),
        octaveUp: () => ({ p: nextPitch(e.p, 12, drum) }),
        octaveDown: () => ({ p: nextPitch(e.p, -12, drum) }),
        earlier: () => ({ by: -1 }),
        later: () => ({ by: 1 }),
        longer: () => ({ long: .5 }),
        shorter: () => ({ long: -.5 }),
        louder: () => ({ loud: 1.25 }),
        softer: () => ({ loud: .8 }),
        remove: () => ({ off: !chosenGhost() })
    }[what]());
    if (!['remove', 'earlier', 'later'].includes(what)) hearNote();
    return done
}

function addNote(i, p) {
    const src = editPart(),
        voice = canEdit() && partVoice(src);
    if (!voice) {
        if (canEdit() && src === 'You') tell('Record more notes under Play along in the Listen tab, or add them to another part.');
        return false
    }
    if (edits.added.length >= 5000) return false;
    const drum = voice.sound === 'Drums';
    p ??= drum ? 38 : 60;
    p = drum ? nextPitch(p, 0, true) : $('editFit').checked ? fitKey(p) : p;
    edits = { ...edits, added: [...edits.added, { mode: val('mode'), src, at: clamp(i, A, B), length: 1, p: clamp(p, 12, 119), v: .8 }] };
    chosen = { kind: 'added', index: edits.added.length - 1 };
    spot = null;
    refresh();
    hearNote();
    return true
}

let editChain = null,
    editTimer;
// Plays the chosen note by itself, unless the music is on.
function hearNote() {
    const e = chosenEvent();
    if (!e || playing) return false;
    audio().then(() => {
        editChain?.vol.disconnect();
        editChain = routing(ctx);
        sound(editChain, { ...e, l: Math.min(e.l, 1.5) }, ctx.currentTime);
        clearTimeout(editTimer);
        editTimer = setTimeout(() => {
            editChain?.vol.disconnect();
            editChain = null
        }, 1000 * Math.min(e.l, 1.5) + 1500)
    }).catch(() => {});
    return true
}

/* drawing */
const EDIT_HEIGHT = 320,
    EDIT_TOP = 24,
    EDIT_LEFT = 74;
const editWidth = () => $('editor').clientWidth || 800,
    perPage = () => editWidth() < 520 ? 12 : 32,
    pageOf = i => Math.floor((i - A) / perPage());

// What the editor shows: columns from `from`, and one line for each pitch or drum, from high to low.
function editFrame() {
    if (dragged) return dragged.frame;
    const from = A + pageOf(pos) * perPage(),
        count = perPage(),
        shown = editable(from, from + count - 1);
    let lines;
    if (onDrums()) lines = SS.DRUM_NOTES.map(d => d[0]).reverse();
    else {
        const p = shown.map(x => x.e.p),
            middle = p.length ? (Math.min(...p) + Math.max(...p)) / 2 : 60,
            span = Math.max(24, p.length ? Math.max(...p) - Math.min(...p) + 7 : 0),
            top = clamp(Math.ceil(middle + span / 2), span - 1, 127);
        lines = Array.from({ length: span }, (_, k) => top - k)
    }
    return { from, count, lines, cell: (editWidth() - EDIT_LEFT) / count, line: (EDIT_HEIGHT - EDIT_TOP) / lines.length }
}
function noteBox(e, f = editFrame()) {
    const { dt } = timing();
    return { x: EDIT_LEFT + (e.i - f.from + (e.at - (plan[e.i - A]?.t ?? 0)) / dt) * f.cell, y: EDIT_TOP + f.lines.indexOf(e.p) * f.line, w: Math.max(6, e.l / dt * f.cell), h: f.line }
}
function placeAt(x, y, f = editFrame()) {
    const i = f.from + Math.floor((x - EDIT_LEFT) / f.cell),
        p = f.lines[Math.floor((y - EDIT_TOP) / f.line)],
        // A finger needs a little more room than a note has.
        near = editable(f.from, f.from + f.count - 1).filter(({ e }) => {
            const b = noteBox(e, f);
            return x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3
        }).sort((a, b) => Math.abs(noteBox(a.e, f).y + f.line / 2 - y) - Math.abs(noteBox(b.e, f).y + f.line / 2 - y))[0],
        inside = x >= EDIT_LEFT && i <= B && p !== undefined;
    return { i: inside ? i : null, p, tag: near?.tag ?? null, note: near?.e ?? null }
}

function drawEditor() {
    if (page !== EDITOR || !plan.length) return;
    roll();
    if (view !== 'music') return;
    const f = editFrame(),
        [g, w] = surface('editor', EDIT_HEIGHT),
        drum = onDrums(),
        { ticks } = timing(),
        src = editPart(),
        row = /^Row (\d+)$/.exec(src)?.[1];
    rect(g, P.bg, 0, 0, w, EDIT_HEIGHT);
    const inKey = new Set(scales[val('scale')].map(s => (s + names.indexOf(val('key'))) % 12));
    f.lines.forEach((p, k) => {
        const y = EDIT_TOP + k * f.line;
        // The lines of the key are lighter, so that a note outside it stands out.
        if (drum ? k % 2 : inKey.has(p % 12)) rect(g, P.grid, EDIT_LEFT, y, w, f.line - 1);
        // The highest line always has its name. One just under it would be written over that.
        if (drum || !k || p % 12 === 0 && k * f.line >= 12) text(g, drum ? SS.DRUM_NOTES.find(d => d[0] === p)[1] : pitch(p), 2, y + f.line / 2 + 4)
    });
    for (let c = 0; c <= f.count; c++) {
        const i = f.from + c, x = EDIT_LEFT + c * f.cell;
        rect(g, (i - A) % ticks === 0 ? P.text : P.grid, x, EDIT_TOP, 1, EDIT_HEIGHT);
        if (c < f.count && i <= B) text(g, row ? rows[row - 1].seq[i] : (i - A) % ticks === 0 ? i + 1 : '', x + f.cell / 2 - 4, 16)
    }
    const box = (e, color, alpha, hollow) => {
        if (e.i < f.from || e.i >= f.from + f.count || !f.lines.includes(e.p)) return;
        const b = noteBox(e, f);
        g.globalAlpha = alpha;
        if (hollow) {
            g.strokeStyle = color;
            g.lineWidth = 1.5;
            g.setLineDash([4, 3]);
            g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 3);
            g.setLineDash([])
        } else rect(g, color, b.x, b.y, b.w - 1, b.h - 1);
        g.globalAlpha = 1
    };
    if (!drum) for (const e of plan.slice(f.from - A, f.from - A + f.count).flatMap(x => x.a)) if (e.src !== src && e.sound !== 'Drums') box(e, P.text, .14);
    for (const { e, tag, ghost } of editable(f.from, f.from + f.count - 1)) {
        const mine = SS.sameNote(tag, chosen),
            now = mine && dragged?.preview ? { ...e, ...dragged.preview } : e;
        box(now, ghost ? P.text : e.hand ? amber : teal, ghost ? .8 : 1, ghost);
        if (mine) {
            const b = noteBox(now, f);
            if (now.i < f.from || now.i >= f.from + f.count || b.y < EDIT_TOP) continue;
            g.strokeStyle = P.text;
            g.lineWidth = 2;
            g.strokeRect(b.x - 2, b.y - 2, b.w + 3, b.h + 3)
        }
    }
    if (spot && spot.i >= f.from && spot.i < f.from + f.count && f.lines.includes(spot.p)) {
        g.strokeStyle = amber;
        g.lineWidth = 2;
        g.strokeRect(EDIT_LEFT + (spot.i - f.from) * f.cell + 1, EDIT_TOP + f.lines.indexOf(spot.p) * f.line + 1, f.cell - 2, f.line - 3)
    }
    if (pos >= f.from && pos < f.from + f.count) rect(g, P.cursor, EDIT_LEFT + (pos - f.from) * f.cell, EDIT_TOP, 2, EDIT_HEIGHT)
}

const partName = src => PART_NAMES[src] ?? src.replace('Row', 'Sequence') + ', ' + rows[src.slice(4) - 1].name;
function describeNote(x) {
    const { e, ghost } = x,
        long = Math.round(e.l / timing().dt * 10) / 10;
    return (e.sound === 'Drums' ? SS.DRUM_NOTES.find(d => d[0] === e.p)?.[1] ?? 'Drum' : pitch(e.p)) + ', column ' + (e.i + 1) + ', ' + long + (long === 1 ? ' column long' : ' columns long') + (ghost ? '. Removed' : chosen.kind === 'added' ? '. Added by you' : e.hand ? '. Edited' : '') + '.'
}

function showEditor() {
    const on = canEdit(),
        list = on ? partList() : [],
        was = editPart();
    $('editPart').innerHTML = list.map(s => '<option value="' + s + '">' + esc(partName(s)) + '</option>').join('');
    $('editPart').value = list.includes(was) ? was : list[0] ?? '';
    $('editPart').disabled = !list.length;
    const x = chosenNote();
    if (chosen && !x) chosen = null;
    $('editSaid').textContent = !on ? 'Notes can be edited when you listen in Arranged, Direct or Differences.' : !list.length ? 'No part sounds, so there is nothing to edit.' : x ? describeNote(x) : spot ? (onDrums() ? SS.DRUM_NOTES.find(d => d[0] === spot.p)[1] : pitch(spot.p)) + ', column ' + (spot.i + 1) + ', is empty. Press Add a note to put one there.' : 'No note is chosen.';
    for (const b of $('editTools').querySelectorAll('[data-step]')) {
        const k = b.dataset.step;
        b.disabled = !list.length || !['prev', 'next', 'add'].includes(k) && !x || k === 'reset' && !(x?.e.hand && chosen.kind === 'made') || !!x?.ghost && !['prev', 'next', 'add', 'remove', 'reset'].includes(k);
        if (k === 'remove') b.textContent = x?.ghost ? 'Put it back' : 'Remove'
    }
    $('editReset').disabled = !edits.changed.length && !edits.added.length;
    followEditor()
}
// Keeps up with the player. The menu and the buttons are left alone, since someone may be using them.
function followEditor() {
    if (canEdit() && plan.length) {
        const from = A + pageOf(pos) * perPage();
        $('editWhere').textContent = 'Columns ' + (from + 1) + ' to ' + Math.min(B + 1, from + perPage());
        $('editBack').disabled = from <= A;
        $('editOn').disabled = from + perPage() > B
    }
    drawEditor()
}

/* controls */
$('editPart').onchange = () => {
    chosen = spot = null;
    showEditor()
};
$('roll').onclick = columnClick('roll');
for (const [id, by] of [['editBack', -1], ['editOn', 1]]) $(id).onclick = () => seek(clamp(A + (pageOf(pos) + by) * perPage(), A, B));
$('editTools').onclick = e => {
    const k = e.target.closest?.('[data-step]')?.dataset.step;
    if (k) editNote(k)
};
$('editReset').onclick = () => {
    edits = { changed: [], added: [] };
    chosen = spot = null;
    refresh();
    tell('Every note is as the sequence gives it. Undo brings your edits back.')
};
$('editor').onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const what = {
        ArrowLeft: e.shiftKey ? 'earlier' : 'prev', ArrowRight: e.shiftKey ? 'later' : 'next',
        ArrowUp: e.shiftKey ? 'octaveUp' : 'up', ArrowDown: e.shiftKey ? 'octaveDown' : 'down',
        '+': 'longer', '=': 'longer', '-': 'shorter', Delete: 'remove', Backspace: 'remove', Enter: 'hear'
    }[e.key];
    if (!what) return;
    e.preventDefault();
    e.stopPropagation();
    editNote(what)
};
const pointAt = e => {
    const r = $('editor').getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top]
};
$('editor').onpointerdown = e => {
    if (!canEdit() || !plan.length || e.button > 0) return;
    const [x, y] = pointAt(e),
        frame = editFrame(),
        at = placeAt(x, y, frame);
    if (!at.tag) {
        chosen = null;
        spot = at.i === null ? null : { i: at.i, p: at.p };
        return showEditor()
    }
    chooseNote(at.tag, false);
    hearNote();
    if (chosenGhost()) return;
    const b = noteBox(at.note, frame);
    dragged = { frame, x, y, note: at.note, stretch: b.w > 14 && x > b.x + b.w - 7, preview: null };
    $('editor').setPointerCapture?.(e.pointerId)
};
$('editor').onpointermove = e => {
    if (!dragged) return;
    const [x, y] = pointAt(e),
        { frame: f, note } = dragged,
        by = (x - dragged.x) / f.cell,
        down = Math.round((y - dragged.y) / f.line);
    if (dragged.stretch) {
        const long = Math.round(by * 4) / 4;
        dragged.edit = { long };
        dragged.preview = { l: Math.max(.025, note.l + long * timing().dt) }
    } else {
        const k = clamp(f.lines.indexOf(note.p) + down, 0, f.lines.length - 1),
            p = !down ? note.p : note.sound !== 'Drums' && $('editFit').checked ? fitKey(f.lines[k]) : f.lines[k],
            to = clamp(note.i + Math.round(by), A, B);
        dragged.edit = { p, by: to - note.i };
        dragged.preview = { p, i: to, at: note.at + plan[to - A].t - plan[note.i - A].t }
    }
    drawEditor()
};
function dropNote(keep) {
    if (!dragged) return;
    const { edit, note } = dragged;
    dragged = null;
    if (keep && edit && (edit.long || edit.by || edit.p !== undefined && edit.p !== note.p)) {
        applyEdit(edit);
        hearNote()
    } else drawEditor()
}
$('editor').onpointerup = () => dropNote(true);
$('editor').onpointercancel = () => dropNote(false);
$('editor').ondblclick = e => {
    const at = placeAt(...pointAt(e));
    if (!at.tag && at.i !== null) addNote(at.i, at.p)
};

const refreshBeforeEditor = refresh;
refresh = function() {
    dragged = null;
    refreshBeforeEditor();
    showEditor()
};
const tabBeforeEditor = tab;
tab = function(i, scroll) {
    tabBeforeEditor(i, scroll);
    if (i === EDITOR) showEditor()
};
const loadBeforeEditor = load;
load = function(src, title) {
    const kept = edits;
    edits = { changed: [], added: [] };
    chosen = spot = null;
    try {
        loadBeforeEditor(src, title)
    } catch (e) {
        edits = kept;
        throw e
    }
};
// Notes changed by hand, in words, or nothing.
function editedNotes() {
    const mode = val('mode'),
        mine = edits.changed.filter(c => c.mode === mode),
        off = mine.filter(c => c.off).length,
        say = (n, word) => n ? [n + ' ' + word] : [];
    return view !== 'music' ? '' : [...say(mine.length - off, 'changed'), ...say(off, 'removed'), ...say(edits.added.filter(n => n.mode === mode).length, 'added')].join(', ')
}
