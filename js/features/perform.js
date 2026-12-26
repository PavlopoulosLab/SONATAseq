'use strict';
// Playing along: keys, a MIDI keyboard, and a part of your own that becomes notes of the piece.
$('takeSound').innerHTML = opts(['Same as the first row', ...instruments.slice(0, -1)]);
let recording = false;
const held = new Map();
let liveChain = null,
    liveTimer;

// Live keys share one sound path, which is dropped a while after the last one.
function liveOut() {
    liveChain ??= routing(ctx);
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
        if (held.size) return liveOut();
        liveChain?.vol.disconnect();
        liveChain = null
    }, 6000);
    return liveChain
}
const liveSound = () => val('takeSound') === 'Same as the first row' ? rows[0]?.sound === 'Drums' ? 'Piano' : rows[0]?.sound ?? 'Piano' : val('takeSound');

// The nearest note of the chosen key and palette. Of two that are equally near, the lower one.
function fitKey(p) {
    const allowed = new Set(scales[val('scale')].map(s => (s + names.indexOf(val('key'))) % 12));
    for (let d = 0; d < 12; d++)
        for (const q of [p - d, p + d])
            if (allowed.has((q % 12 + 12) % 12)) return q;
    return p
}

// Where the listener is in the piece, in columns. What is heard lags a little behind what is sent.
const columnNow = () => (ctx.currentTime - (ctx.outputLatency || 0) - start) / timing().dt;

async function holdKey(p, v = .8) {
    // The piano belongs to the musician view, and so does a MIDI keyboard.
    if (view !== 'music') return;
    if (held.has(p)) letKey(p);
    const note = $('takeFit').checked ? fitKey(p) : p,
        entry = { note, v, from: playing && ctx ? columnNow() : null };
    held.set(p, entry);
    await audio();
    // The key may be up again before the browser lets sound start.
    entry.gain = sound(liveOut(), { sound: liveSound(), p: note, l: 6, v, pan: 0 }, ctx.currentTime);
    entry.keep = recording && playing;
    light(note, 0, 250);
    if (!held.has(p)) quiet(entry)
}
function quiet({ gain }) {
    if (!gain) return;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setTargetAtTime(0, ctx.currentTime, .06)
}
function letKey(p) {
    const entry = held.get(p);
    if (!entry) return;
    held.delete(p);
    quiet(entry);
    if (recording && playing && entry.from !== null) keepNote(entry.note, entry.v, entry.from, columnNow() - entry.from)
}

/* the part */
// The click and the count-in help to play along.
const clicking = () => view === 'music' && $('click').checked;
let fresh = [],
    // Recorded notes on their way into the piece.
    ended = [];
function keepNote(p, v, from, length) {
    if (val('takeGrid') === 'On the beat grid') {
        from = Math.round(from);
        length = Math.max(1, Math.round(length))
    }
    // Pressed just before the first note means on it.
    if (from < 0 && from > -1) from = 0;
    if (from < 0 || from >= plan.length || fresh.length >= 5000) return;
    fresh.push({ at: A + from, length: Math.max(.1, Math.min(64, length)), p, v: Math.round(v * 100) / 100, sound: liveSound() });
    $('takeStatus').textContent = 'Recording. ' + fresh.length + (fresh.length === 1 ? ' note' : ' notes') + ' so far.'
}
function showTake() {
    $('takeRecord').setAttribute('aria-pressed', String(recording));
    $('takeRecord').textContent = recording ? '■ Stop recording' : '● Record what I play';
    $('takeClear').disabled = !take.length
}
$('takeRecord').onclick = () => {
    if (recording) return stop();
    if (playing) silence();
    recording = true;
    fresh = [];
    pos = A;
    showTake();
    $('takeStatus').textContent = 'Recording. Play the keys, or type A W S E D F T G Y H U J K. Press Stop when you are done.';
    play().catch(e => tell(e.message))
};
$('takeClear').onclick = () => {
    take = [];
    $('takeStatus').textContent = 'Your part was deleted. Undo brings it back.';
    refresh()
};
silenceListeners.push(() => {
    if (!recording || !playing) return;
    for (const p of [...held.keys()]) letKey(p);
    recording = false;
    ended = fresh;
    fresh = [];
    showTake();
    $('takeStatus').textContent = ended.length ? 'Your part is in the piece now. It plays with it, and goes into the score, WAV, MIDI and separate tracks.' : 'Nothing was played, so nothing was kept.';
    // Later, because a refresh may be what ended the recording.
    Promise.resolve().then(keepTake)
});
function keepTake() {
    if (!ended.length) return;
    take = [...take, ...ended].sort((a, b) => a.at - b.at);
    ended = [];
    refresh()
}
const refreshBeforeTake = refresh;
refresh = function() {
    // A change of settings starts the music again, so it ends a recording first.
    refreshBeforeTake();
    showTake()
};
const loadBeforeTake = load;
load = function(src, title) {
    const kept = take;
    take = [];
    try {
        loadBeforeTake(src, title)
    } catch (e) {
        take = kept;
        throw e
    }
    // Notes played over the old sequence do not belong in the new one.
    $('takeStatus').textContent = ended.length ? 'Another sequence was loaded, so the recording was not kept.' : '';
    ended = []
};

/* typed keys: held as long as the key is down */
const OCTAVES = 2, // how far the letters move from middle C, down and up
    typedDown = new Map(); // the note each letter started, because the octave may change before it is up
let typedOctave = 0;
function moveOctave(by) {
    typedOctave = Math.max(-OCTAVES, Math.min(OCTAVES, typedOctave + by));
    const low = TYPED.KeyA + 12 * typedOctave;
    $('typedRange').textContent = pitch(low) + ' to ' + pitch(low + 12);
    $('octaveDown').disabled = typedOctave === -OCTAVES;
    $('octaveUp').disabled = typedOctave === OCTAVES
}
$('octaveDown').onclick = () => moveOctave(-1);
$('octaveUp').onclick = () => moveOctave(1);
window.addEventListener('keydown', e => {
    const step = { KeyZ: -1, KeyX: 1 }[e.code];
    if (!TYPED[e.code] && !step || view !== 'music' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (step) return moveOctave(step);
    const note = TYPED[e.code] + 12 * typedOctave;
    typedDown.set(e.code, note);
    holdKey(note)
});
window.addEventListener('keyup', e => {
    const note = typedDown.get(e.code);
    typedDown.delete(e.code);
    // Two letters can hold one note, when the octave changed between them.
    if (note && ![...typedDown.values()].includes(note)) letKey(note)
});
window.addEventListener('blur', () => {
    typedDown.clear();
    [...held.keys()].forEach(letKey)
});
// Clicking or tapping a key holds it too. A screen reader sends only the click.
// Every finger holds a key of its own.
const pressed = new Map();
function lift({ pointerId }) {
    if (pressed.has(pointerId)) letKey(pressed.get(pointerId));
    pressed.delete(pointerId)
}
$('keys').addEventListener('pointerdown', e => {
    const n = e.target.dataset?.note;
    if (!n) return;
    // The page may have missed the end of the last press, as when a menu opened over it.
    lift(e);
    pressed.set(e.pointerId, +n);
    holdKey(+n)
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, lift);

/* a MIDI keyboard */
// Which keyboard holds which key, because one that is pulled out never says that its keys are up.
const midiHeld = new Map();
function hearMidi({ data }, from) {
    const [status, p, strength] = data,
        kind = status & 0xf0;
    if (kind === 0x90 && strength) {
        midiHeld.set(p, from);
        holdKey(p, Math.max(.15, strength / 127))
    } else if (kind === 0x80 || kind === 0x90) {
        midiHeld.delete(p);
        letKey(p)
    }
}
function listMidiInputs() {
    const inputs = [...midiAccess.inputs.values()];
    for (const i of inputs) i.onmidimessage = e => hearMidi(e, i.id);
    for (const [p, from] of midiHeld)
        if (!inputs.some(i => i.id === from)) {
            midiHeld.delete(p);
            letKey(p)
        }
    $('takeStatus').textContent = inputs.length ? 'Listening to ' + inputs.map(i => i.name).join(', ') + '. Play a key to test it.' : 'No MIDI keyboard found. Plug one in and it will be picked up.'
}
$('midiIn').onclick = async () => {
    if (!navigator.requestMIDIAccess) return $('takeStatus').textContent = 'This browser has no Web MIDI support. Try Chrome, Edge or Firefox, or use the keys of your computer.';
    try {
        midiAccess ??= await navigator.requestMIDIAccess();
        midiAccess.onstatechange = () => {
            listMidiInputs();
            if (midiLost || !$('midiOut').hidden) listMidiPorts()
        };
        listMidiInputs()
    } catch {
        $('takeStatus').textContent = 'MIDI access was not allowed. Change the site permission and try again.'
    }
};
