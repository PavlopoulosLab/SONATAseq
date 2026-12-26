'use strict';
// Undo and redo for everything that shapes the sound or the analysis.
const UNDO_LIMIT = 100,
    // Where the visitor is looking or listening, rather than what they made.
    NOT_UNDONE = ['volume', 'loop', 'click', 'countIn', 'takeSound', 'takeFit', 'takeGrid', 'zoom', 'jump', 'palette', 'shade', 'letters', 'rowOrder', 'logo', 'summary', 'overviewAs', 'shapeColor', 'shapeCamera', 'db', 'accession', 'symbol', 'target', 'molecule', 'listPair', 'figKind', 'figFormat', 'figDpi', 'trialSeed', 'bioRef', 'editPart', 'editFit'];
let past = [],
    future = [],
    present = null,
    undoTimer;

// Sequences are kept apart: they can be large, and steps that do not change them share one copy.
function snapshot() {
    const { raw, variantText, shapes, known, ...rest } = projectState();
    rest.settings = Object.fromEntries(Object.entries(rest.settings).filter(([id]) => !NOT_UNDONE.includes(id)));
    return { raw, variantText, shapes, known, source, text: JSON.stringify(rest) }
}
const same = (a, b) => a.text === b.text && a.raw === b.raw && a.variantText === b.variantText && a.shapes === b.shapes && a.known === b.known;

// What changed between two steps, in the words used on screen.
function changed(a, b) {
    if (a.raw !== b.raw) return 'Sequence';
    if (a.variantText !== b.variantText) return 'Variants';
    if (a.shapes !== b.shapes) return 'Structures';
    if (a.known !== b.known) return 'Annotations';
    const x = JSON.parse(a.text),
        y = JSON.parse(b.text),
        differs = k => JSON.stringify(x[k]) !== JSON.stringify(y[k]),
        ids = Object.keys(y.settings).filter(id => x.settings[id] !== y.settings[id]);
    if (differs('view')) return 'View';
    if (ids.includes('style')) return 'Style';
    if (ids.includes('mode')) return 'Listening mode';
    if (ids.some(id => id.startsWith('band'))) return 'Mixer';
    if (ids.length) return PARAMETERS.find(p => p.id === ids[0])?.label ?? 'Settings';
    return differs('A') || differs('B') ? 'Range' : differs('rows') ? 'Mixer' : differs('map') ? 'Note map' : differs('take') ? 'Your part' : differs('edits') ? 'Edited notes' : differs('marks') ? 'Bookmarks' : 'Settings'
}

function showUndo() {
    for (const [id, name, from, to] of [['undo', 'Undo', past.at(-1), present], ['redo', 'Redo', present, future.at(-1)]]) {
        $(id).disabled = !from || !to;
        $(id).title = from && to ? name + ': ' + changed(from, to) : name
    }
}

function remember() {
    clearTimeout(undoTimer);
    if (!rows.length) return;
    const state = snapshot();
    if (present && same(state, present)) return;
    if (present) {
        past.push(present);
        if (past.length > UNDO_LIMIT) past.shift();
        future = []
    }
    present = state;
    showUndo()
}

function startUndo() {
    past = [];
    future = [];
    present = snapshot();
    showUndo()
}

// Dragging a slider makes many small changes. They count as one step once it rests.
function rememberSoon() {
    clearTimeout(undoTimer);
    undoTimer = setTimeout(remember, 400)
}

function bringBack(state) {
    const wasPlaying = playing && !ringing,
        at = place(),
        draft = val('input') === raw ? null : val('input'),
        table = val('variants') === variantText ? null : val('variants');
    openProject({ ...JSON.parse(state.text), raw: state.raw, variantText: state.variantText, shapes: state.shapes, known: state.known });
    // Steps are told apart by these very lists, and opening a project makes new ones.
    ({ shapes, known, source } = state);
    if (draft !== null) $('input').value = draft;
    if (table !== null) $('variants').value = table;
    seek(clamp(at, A, B));
    if (wasPlaying) play().catch(e => tell(e.message))
}

function step(from, to, word) {
    // A recording ends first, so that what was played is a step of its own.
    if (recording) silence();
    keepTake();
    remember();
    if (!from().length || document.querySelector('dialog[open]')) return;
    const state = from().pop(),
        what = word === 'Undone' ? changed(state, present) : changed(present, state);
    to().push(present);
    bringBack(state);
    clearTimeout(undoTimer);
    // The page may write a value back in its own way, so the restored state is read again.
    present = snapshot();
    showUndo();
    tell(word + ': ' + what)
}
const undo = () => step(() => past, () => future, 'Undone'),
    redo = () => step(() => future, () => past, 'Redone');
$('undo').onclick = undo;
$('redo').onclick = redo;

const refreshAndRemember = refresh;
refresh = function() {
    refreshAndRemember();
    rememberSoon()
};
for (const type of ['click', 'change']) document.addEventListener(type, rememberSoon);

window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase(),
        t = e.target,
        typing = t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' && !['range', 'checkbox', 'button', 'file'].includes(t.type);
    if (!(e.metaKey || e.ctrlKey) || e.altKey || typing || document.querySelector('dialog[open]')) return;
    if (key === 'z') e.shiftKey ? redo() : undo();
    else if (key === 'y' && e.ctrlKey) redo();
    else return;
    e.preventDefault()
});
