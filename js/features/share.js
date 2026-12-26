'use strict';
// Share links carry settings and the id of a bundled example, never sequences, names or variants.
const SHARED = ['mode', 'tempo', 'key', 'scale', 'oct', 'prog', 'form', 'sustain', 'density', 'seed', 'beat', 'meter', 'step', 'swing', 'human', 'phrase', 'breath', 'drop', 'random', 'mask', 'custom', 'stops', 'back0', 'sound0', 'back1', 'sound1', 'back2', 'sound2', 'accent', 'bypass', 'lo', 'hi', 'rare', 'common', 'site', 'lcMode', 'win', 'threshold', 'ref', 'origin', 'zoom', 'loop', 'polarity', 'gapRule', 'bioTone', 'groups', 'stretch', 'bioSpeed', 'mapBy', 'refTone', 'codonUse', 'bright', 'charge', 'rough', 'shapeLoud', 'shapeRough', 'shapeFar', 'shapeFit', 'markAt', 'domainLoud', 'effectRough', 'foldRhythm', 'consLoud', 'fxBass', 'fxTreble', 'fxDrive', 'fxChorus', 'fxEcho', 'fxEchoTime', 'fxRepeats', 'fxReverb', 'fxRoom', 'fadeIn', 'fadeOut', 'frame', 'frameStop', 'frameVoices', 'shapePitch', 'palette', 'shade', 'letters', 'rowOrder', 'logo', 'summary', 'overviewAs', ...Object.keys(BAND_REST)];
const PATTERNS = {
    stops: /^[0-9, -]{0,1000}$/,
    custom: /^[x!.]{0,64}$/i,
    groups: /^[A-Za-z0-9 ;-]{1,800}$/
};
for (const id of ['stops', 'custom']) $(id).setAttribute('maxlength', id === 'stops' ? 1000 : 64);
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

// Tone and effects are left out while they are at rest, which keeps links short.
const rowMix = r => [r.sound, r.role, r.octave, r.level, r.pan, r.mute, r.solo, ...Object.keys(TONE).some(k => r[k]) ? Object.keys(TONE).map(k => r[k]) : []];

// Typed by hand, these two may hold what the player skips. A link carries only what it plays.
const TRAVEL = {
    custom: x => x.replace(/[^x!.]/gi, ''),
    stops: x => PATTERNS.stops.test(x) ? x : x.split(',').map(s => s.trim().split('-').map(Number)).filter(([a]) => a > 0).map(([a, b]) => [Math.ceil(a), Math.floor(b || a)]).filter(([a, b]) => b >= a).map(([a, b]) => b > a ? a + '-' + b : a).join(', ')
};

function collectState() {
    return {
        v: 1,
        s: source,
        view,
        tab: page,
        style: val('style'),
        c: Object.fromEntries(SHARED.filter(id => $(id)).map(id => [id, $(id).type === 'checkbox' ? $(id).checked : TRAVEL[id]?.(val(id)) ?? val(id)])),
        map,
        mix: rows.map(rowMix),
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
        const [sound, role, octave, level, pan, mute, solo, ...tone] = m;
        if (!Object.hasOwn(voices, sound) || !roles.includes(role)) return;
        if (![octave, level, pan].every(Number.isFinite)) return;
        Object.assign(rows[i], {
            sound,
            role,
            octave: clamp(Math.round(octave), -3, 3),
            level: clamp(level, 0, 100),
            pan: clamp(pan, -100, 100),
            mute: mute === true,
            solo: solo === true,
            ...safeTone(Object.fromEntries(Object.keys(TONE).map((k, j) => [k, tone[j]])))
        })
    })
}

const read = id => $(id).type === 'checkbox' ? $(id).checked : val(id);
// What the page starts with, before any style or visitor has changed it.
const FRESH = Object.fromEntries(SHARED.filter(id => $(id)).map(id => [id, read(id)]));
const styleSettings = i => Object.fromEntries(Object.entries({ ...FRESH, ...presetValues(i) }).filter(([id]) => SHARED.includes(id)));

// Short links say only what differs from the style they name, so their QR codes stay easy to scan.
function shrink(state) {
    const i = Math.max(0, styles.findIndex(x => x[0] === state.style)),
        usual = styleSettings(i),
        { mix, map: notes, r, s, tab: at, ...rest } = state,
        c = Object.fromEntries(Object.entries(state.c).filter(([id, value]) => String(value) !== String(usual[id]))),
        same = (a, b) => JSON.stringify(a) === JSON.stringify(b),
        seats = rows.map((_, j) => rowMix(seat(i, j))),
        plain = notesFor(SS.NOTE_ORDERS[kind][state.c.mapBy], Object.keys(counts).sort());
    return {
        ...rest, v: 3, c,
        ...s ? { s } : {},
        ...at ? { tab: at } : {},
        ...same(mix, seats) ? {} : { mix },
        ...same(notes, plain) ? {} : { map: notes },
        ...r[0] === 0 && r[1] === L - 1 ? {} : { r }
    }
}

function applyState(state) {
    if ([2, 3].includes(state?.v) && state.c && typeof state.c === 'object') {
        const i = styles.findIndex(x => x[0] === state.style);
        if (i < 0) return false;
        const usual = styleSettings(i),
            // What a link of version 2 leaves out had another value then.
            before = { fxEcho: 0, fxEchoTime: 'Quarter note', fxRepeats: 40, space: usual.fxEcho };
        state = { tab: 0, ...state, c: { ...usual, ...state.v === 2 ? before : {}, ...state.c }, v: 1 }
    }
    if (state?.v !== 1 || !state.c) return false;
    state = { ...state, c: oneEcho(state.c) };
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
    const refused = Object.entries({ custom: 'Custom pattern', stops: 'Manual stops' }).filter(([id]) => state.c[id] !== undefined && !(typeof state.c[id] === 'string' && PATTERNS[id].test(state.c[id]))).map(x => x[1]);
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
    // A panel of the other view would switch the view.
    if (VIEW_TABS[view].includes(state.tab)) tab(state.tab);
    if (refused.length) tell('Part of this link could not be read and was left out: ' + refused.join(', ') + '.');
    return true
}

// Another page on the same site would keep its own address, so the link is built from this one.
const shareLink = () => location.origin + location.pathname + '#s=' + SS.encodeSettings(shrink(collectState()));
const QUIET = 4;

// Dark on white with a clear margin in either theme, as scanners expect.
function drawCode(canvas, code, scale) {
    const size = (code.length + 2 * QUIET) * scale;
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    rect(g, '#ffffff', 0, 0, size, size);
    code.forEach((row, y) => row.forEach((dark, x) => {
        if (dark) rect(g, '#000000', (x + QUIET) * scale, (y + QUIET) * scale, scale, scale)
    }))
}

$('share').onclick = () => {
    const url = shareLink(),
        code = SS.qr(url),
        // Beyond this a phone camera struggles with the code on a screen.
        readable = code && code.length <= 101;
    $('shareLink').value = url;
    $('shareCarries').textContent = source ? 'Anyone who opens this link gets this example with your settings.' : 'This link carries your settings only. Your sequences stay here, so the other person needs to load them. To pass on everything, use Save session.';
    $('shareLocal').hidden = /^https:/.test(location.origin) && !/\/\/(localhost|127\.)/.test(location.origin);
    $('qrBox').hidden = !readable;
    $('qrLong').hidden = !!readable;
    if (readable) drawCode($('qr'), code, 8);
    $('shareSend').hidden = !navigator.share;
    $('shareDone').textContent = '';
    $('shareBox').showModal()
};
$('shareCopy').onclick = async () => {
    try {
        await navigator.clipboard.writeText(val('shareLink'));
        $('shareDone').textContent = 'Link copied.'
    } catch {
        $('shareLink').select();
        $('shareDone').textContent = 'Press Ctrl C or Cmd C to copy the selected link.'
    }
};
$('shareSend').onclick = () => navigator.share({ title: 'Nucleotune', url: val('shareLink') }).catch(() => {});
$('qrSave').onclick = () => $('qr').toBlob(async blob => {
    SS.download('nucleotune-link-code.png', await blob.arrayBuffer(), 'image/png');
    $('shareDone').textContent = 'Code saved as a PNG image.'
});
$('shareClose').onclick = () => $('shareBox').close();
