'use strict';
// Share links carry settings and the id of a bundled example, never sequences, names or variants.
const SHARED = ['mode', 'tempo', 'key', 'scale', 'oct', 'prog', 'form', 'sustain', 'space', 'density', 'seed', 'beat', 'meter', 'step', 'swing', 'human', 'phrase', 'breath', 'drop', 'random', 'mask', 'custom', 'stops', 'back0', 'sound0', 'back1', 'sound1', 'back2', 'sound2', 'accent', 'bypass', 'lo', 'hi', 'rare', 'common', 'site', 'lcMode', 'win', 'threshold', 'ref', 'origin', 'zoom', 'loop', 'polarity', 'gapRule', 'bioTone', 'stretch', 'bioSpeed', 'mapBy', 'bright', 'charge', 'frame'];
const PATTERNS = {
    stops: /^[0-9, -]{0,200}$/,
    custom: /^[x!.]{0,64}$/i
};
// Which bundled example is loaded, or null for the visitor's own data.
let source = null;

const loadShared = load;
load = function(src, title) {
    loadShared(src, title);
    source = null
};
const loadDemo = demo;
demo = function(i) {
    loadDemo(i);
    source = { t: 'demo', i }
};
const loadShelf = pick;
pick = function(i) {
    loadShelf(i);
    source = { t: 'lib', i }
};
const loadPair = openPair;
openPair = function(h, mode, title) {
    loadPair(h, mode, title);
    if (ensCache[title] === h) source = { t: 'pair', k: title }
};

const within = (i, list) => Number.isInteger(i) && i >= 0 && i < list.length;
// Saved files can say which bundled example they came from. Anything else counts as the visitor's own data.
const safeSource = s => s?.t === 'demo' && within(s.i, demos) || s?.t === 'lib' && within(s.i, shelf) || s?.t === 'pair' && Object.hasOwn(ensCache, s.k) ? s : null;

function collectState() {
    return {
        v: 1,
        s: source,
        view,
        tab: page,
        style: val('style'),
        c: Object.fromEntries(SHARED.filter(id => $(id)).map(id => [id, $(id).type === 'checkbox' ? $(id).checked : val(id)])),
        map,
        mix: rows.map(r => [r.sound, r.role, r.octave, r.level, r.pan, r.mute, r.solo]),
        r: [A, B]
    }
}

function setControl(id, value) {
    const e = $(id);
    if (!e || value === undefined) return;
    if (e.type === 'checkbox') e.checked = value === true;
    else if (e.tagName === 'SELECT') {
        if (Array.from(e.options).some(o => o.value === value)) e.value = value
    } else if (PATTERNS[id]) {
        if (typeof value === 'string' && PATTERNS[id].test(value)) e.value = value
    } else if (value !== '' && Number.isFinite(+value)) {
        e.value = clamp(+value, e.min === '' ? -1e9 : +e.min, e.max === '' ? 1e9 : +e.max)
    }
}

function applyMix(mix) {
    if (!Array.isArray(mix) || mix.length !== rows.length) return;
    mix.forEach((m, i) => {
        if (!Array.isArray(m)) return;
        const [sound, role, octave, level, pan, mute, solo] = m;
        if (!Object.hasOwn(voices, sound) || !roles.includes(role)) return;
        if (![octave, level, pan].every(Number.isFinite)) return;
        Object.assign(rows[i], {
            sound,
            role,
            octave: clamp(Math.round(octave), -3, 3),
            level: clamp(level, 0, 100),
            pan: clamp(pan, -100, 100),
            mute: mute === true,
            solo: solo === true
        })
    })
}

function applyState(state) {
    if (state?.v !== 1 || !state.c) return false;
    setView(state.view === 'science' ? 'science' : 'music', false);
    const s = state.s;
    let loaded = false;
    if (s?.t === 'demo' && within(s.i, demos)) loaded = (demo(s.i), true);
    if (s?.t === 'lib' && within(s.i, shelf)) loaded = (pick(s.i), true);
    if (s?.t === 'pair' && Object.hasOwn(ensCache, s.k)) loaded = (openPair(ensCache[s.k], s.k.includes('DNA') ? 1 : s.k.includes('RNA') ? 2 : 0, s.k), true);
    const style = styles.findIndex(x => x[0] === state.style);
    if (style >= 0) preset(style);
    plainMapping();
    for (const id of ['key', 'scale', 'mapBy']) setControl(id, state.c[id]);
    remap();
    for (const id of SHARED) setControl(id, state.c[id]);
    const notes = SS.safeMap(state.map);
    if (notes) Object.assign(map, notes);
    renderMap();
    variants();
    if (loaded) {
        applyMix(state.mix);
        const [from, to] = Array.isArray(state.r) ? state.r : [];
        if (within(from, cols) && within(to, cols) && to >= from) {
            pos = A = from;
            B = to;
            $('from').value = from + 1;
            $('to').value = to + 1
        }
    }
    mixer();
    refresh();
    setView(view);
    if (within(state.tab, pages)) tab(state.tab);
    return true
}

$('share').onclick = async () => {
    const url = location.origin + location.pathname + '#s=' + SS.encodeSettings(collectState()),
        note = source ? 'Link copied. It reopens this example with your settings.' : 'Link copied. It carries your settings only, not your sequences.';
    try {
        await navigator.clipboard.writeText(url);
        tell(note)
    } catch {
        prompt('Copy this link', url)
    }
};
