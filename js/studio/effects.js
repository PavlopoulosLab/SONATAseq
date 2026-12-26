'use strict';
// Studio effects: tone, warmth, chorus, echo, reverb and fades. An effect at zero adds nothing to the sound path.
const ECHO_BEATS = { 'Eighth note': .5, 'Dotted eighth': .75, 'Quarter note': 1, 'Half note': 2 },
    ROOMS = { Room: .8, Hall: 2.2, Cathedral: 4.5 },
    FX = ['fxBass', 'fxTreble', 'fxDrive', 'fxChorus', 'fxEcho', 'fxReverb', 'fadeIn', 'fadeOut'],
    // Name, and what differs from no effects.
    FX_SETS = [
        ['No effects', {}],
        ['Concert hall', { fxReverb: 35, fxRoom: 'Hall', fxTreble: -1 }],
        ['Cathedral', { fxReverb: 60, fxRoom: 'Cathedral', fxTreble: -3 }],
        ['Dub echo', { fxEcho: 45, fxEchoTime: 'Dotted eighth', fxRepeats: 60, fxBass: 4 }],
        ['Dream', { fxChorus: 45, fxReverb: 45, fxRoom: 'Hall', fxEcho: 20, fxEchoTime: 'Quarter note', fxRepeats: 40 }],
        ['Warm tape', { fxDrive: 35, fxTreble: -5, fxBass: 3, fxChorus: 12 }]
    ];
$('p3').insertAdjacentHTML('afterbegin', card('Studio effects', '<p>Choose a ready-made sound, or set each effect yourself. You hear them live, and WAV files and videos carry them. MIDI and sheet music do not. Reverb and echo here are for the whole mix. In the Band mixer each part has its own, and the master strip has bass, treble and warmth.</p><div class="row">' + FX_SETS.map(([name], i) => '<button ' + act('fx', i) + '>' + name + '</button>').join('') + '</div>' +
    fields(field('fxReverb', 'Reverb · %', [0, 100], 0), field('fxRoom', 'Reverb space', Object.keys(ROOMS), 0), field('fxEcho', 'Echo · %', [0, 80], 0, 'Each style brings a little.'), field('fxEchoTime', 'Echo every', Object.keys(ECHO_BEATS), 0, 'Follows the tempo.'), field('fxRepeats', 'Echo repeats · %', [0, 80], 0, 'At 0 it sounds once. Higher goes on longer.'), field('fxChorus', 'Chorus · %', [0, 100], 0, 'Makes one instrument sound like several.'), field('fadeIn', 'Fade in · seconds', [0, 10, .5], 0), field('fadeOut', 'Fade out · seconds', [0, 10, .5], 0, 'Not while Loop is on.'))));
$('fxRoom').value = 'Hall';
$('fxEchoTime').value = 'Dotted eighth';
for (const id of [...FX, 'fxRoom', 'fxEchoTime', 'fxRepeats']) $(id).onchange = () => refresh();
ACTIONS.fx = i => {
    for (const id of FX) $(id).value = 0;
    for (const [id, value] of Object.entries(FX_SETS[i][1])) $(id).value = value;
    refresh()
};

// Settings from before there was one echo name a room echo, `space`: one copy, a dotted eighth later.
// Where an echo was set by hand as well, that one stays.
function oneEcho({ space, ...s }) {
    return space === undefined || +s.fxEcho > 0 || !(+space > 0) && s.fxEcho !== undefined ? s : { ...s, fxEcho: +space || 0, fxEchoTime: 'Dotted eighth', fxRepeats: 0 }
}

const spaces = new Map();
// The sound of a room: noise that dies away. Made the same way every time.
function roomSound(c, name) {
    const key = name + c.sampleRate;
    if (!spaces.has(key)) {
        const length = Math.round(c.sampleRate * ROOMS[name]),
            buffer = c.createBuffer(2, length, c.sampleRate);
        for (let k = 0; k < 2; k++) {
            const d = buffer.getChannelData(k);
            let soft = 0;
            for (let i = 0; i < length; i++) {
                // High notes fade sooner than low ones, as they do between real walls.
                const noise = 2 * rnd(i * 2 + k + 11) - 1,
                    keep = .25 + .55 * i / length;
                soft = soft * keep + noise * (1 - keep);
                d[i] = soft * Math.exp(-6.9 * i / length)
            }
        }
        spaces.set(key, buffer)
    }
    return spaces.get(key)
}
const echoSeconds = () => 60 / num('tempo') * ECHO_BEATS[val('fxEchoTime')];

// A single soft echo, as most styles have, does not add enough to need it.
const limited = () => FX.slice(0, 6).some(id => num(id) && (id !== 'fxEcho' || num('fxRepeats') || num('fxEcho') > 65)) || deskAdds();
// Effects add to one another. This keeps the sum from distorting. Without effects it is not needed.
function limiter(c, from) {
    if (!limited()) return from;
    const l = c.createDynamicsCompressor();
    l.threshold.value = -9;
    l.knee.value = 0;
    l.ratio.value = 20;
    l.attack.value = .001;
    l.release.value = .12;
    // The browser makes a compressed sound louder by itself, here by 5.1 dB. This takes it back.
    const level = c.createGain();
    level.gain.value = 10 ** (-5.13 / 20);
    return from.connect(l).connect(level)
}

// Puts the chosen effects after `from` and returns the nodes that carry the result.
function effects(c, from) {
    const amount = id => num(id) / 100,
        outs = [];
    let end = from;
    const next = node => end = end.connect(node);
    if (num('fxBass')) {
        const f = c.createBiquadFilter();
        f.type = 'lowshelf';
        f.frequency.value = 220;
        f.gain.value = num('fxBass');
        next(f)
    }
    if (num('fxTreble')) {
        const f = c.createBiquadFilter();
        f.type = 'highshelf';
        f.frequency.value = 3200;
        f.gain.value = num('fxTreble');
        next(f)
    }
    if (num('fxDrive')) {
        const shape = c.createWaveShaper(),
            k = 1 + 7 * amount('fxDrive');
        // Notes of ordinary loudness stay as loud as they were. Louder ones are rounded off.
        shape.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(k * (i / 512 - 1)) / Math.tanh(k * .2) * .2);
        shape.oversample = '2x';
        next(shape)
    }
    outs.push(end);
    if (num('fxChorus')) {
        for (const [time, rate, side] of [[.017, .7, -.8], [.023, .9, .8]]) {
            const delay = c.createDelay(.1),
                wave = c.createOscillator(),
                depth = c.createGain(),
                level = c.createGain(),
                pan = c.createStereoPanner();
            delay.delayTime.value = time;
            wave.frequency.value = rate;
            depth.gain.value = .0035;
            level.gain.value = amount('fxChorus') * .6;
            pan.pan.value = side;
            wave.connect(depth).connect(delay.delayTime);
            wave.start(0);
            end.connect(delay).connect(level).connect(pan);
            outs.push(pan)
        }
    }
    if (num('fxEcho')) {
        const delay = c.createDelay(4),
            again = c.createGain(),
            level = c.createGain();
        delay.delayTime.value = echoSeconds();
        again.gain.value = amount('fxRepeats');
        level.gain.value = amount('fxEcho');
        end.connect(delay).connect(level);
        delay.connect(again).connect(delay);
        outs.push(level)
    }
    if (num('fxReverb')) {
        const room = c.createConvolver(),
            level = c.createGain();
        room.buffer = roomSound(c, val('fxRoom'));
        level.gain.value = amount('fxReverb');
        for (const o of [...outs]) o.connect(room);
        room.connect(level);
        outs.push(level)
    }
    return outs
}

// How long the sound rings on after the last note, in seconds.
function soundTail() {
    const repeats = num('fxRepeats') / 100;
    return 2 + (num('fxReverb') || sends('reverb') ? ROOMS[val('fxRoom')] : 0) + (num('fxEcho') || sends('echo') ? echoSeconds() * Math.min(12, 1 + (repeats ? Math.log(.01) / Math.log(repeats) : 0)) : 0)
}

// Fades a performance that lasts `duration` seconds. It begins at second `from`, when the clock says `at`.
function fade(o, from, at, duration, ends) {
    let into = num('fadeIn'),
        out = ends ? num('fadeOut') : 0;
    const g = o.fade.gain,
        fit = Math.min(1, duration / (into + out || 1));
    into *= fit;
    out *= fit;
    if (!into && !out) return;
    g.setValueAtTime(clamp(Math.min(into ? from / into : 1, out ? (duration - from) / out : 1), 0, 1), at);
    if (from < into) g.linearRampToValueAtTime(1, at + into - from);
    if (!out) return;
    if (from < duration - out) g.setValueAtTime(1, at + duration - out - from);
    g.linearRampToValueAtTime(0, at + duration - from)
}
