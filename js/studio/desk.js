'use strict';
// The mixing desk: a channel strip for each sequence and each band player, and a master strip.
// Strips of sequences keep their settings in `rows`. Strips of the band have form controls with ids.
const TONE = { high: [-12, 12], low: [-12, 12], echo: [0, 100], reverb: [0, 100] },
    PLAYERS = ['Chord', 'Bass', 'Drum'],
    STRIP_NAMES = { sound: 'Sound', role: 'Role', octave: 'Octave', high: 'High', low: 'Low', echo: 'Echo', reverb: 'Reverb', pan: 'Pan', level: 'Level', mute: 'Mute', solo: 'Solo' },
    KITS = ['Studio kit', 'Soft brushes', 'Electronic', 'Hand percussion'],
    // Where the band players stand unless they are moved.
    BAND_PAN = [-23, 0, 6],
    capital = s => s[0].toUpperCase() + s.slice(1),
    bandId = (k, i) => ({ level: 'back', sound: 'sound' }[k] ?? 'band' + capital(k)) + i,
    // What a style sets for the band, besides its level and sound.
    BAND_REST = Object.fromEntries(PLAYERS.flatMap((_, i) => [...Object.keys(TONE).map(k => [bandId(k, i), 0]), [bandId('pan', i), BAND_PAN[i]], [bandId('mute', i), false], [bandId('solo', i), false]]));

const signed = n => (n > 0 ? '+' : '') + n,
    stripText = (k, v) => k === 'pan' ? v ? (v < 0 ? 'L ' : 'R ') + Math.abs(v) : 'center' : k in TONE ? TONE[k][0] < 0 ? signed(v) + ' dB' : v + '%' : String(v);

function stripHtml(channel, title, plain, keys, at, value, choices = {}) {
    const name = k => ' aria-label="' + esc(STRIP_NAMES[k] + ', ' + plain) + '"',
        has = k => keys.includes(k),
        select = k => '<label class="pick"><span>' + STRIP_NAMES[k] + '</span><select' + name(k) + at(k) + '>' + choices[k].map(x => '<option' + (String(x) === String(value(k)) ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>',
        slide = (k, min, max) => '<input type="range" min="' + min + '" max="' + max + '" value="' + value(k) + '"' + name(k) + at(k) + '>',
        said = k => '<span class="said">' + stripText(k, value(k)) + '</span>',
        knob = (k, [min, max]) => '<label class="knob"><span>' + STRIP_NAMES[k] + said(k) + '</span>' + slide(k, min, max) + '</label>',
        push = k => '<label class="push-key ' + k + '"><input type="checkbox"' + (value(k) ? ' checked' : '') + name(k) + at(k) + '><span>' + STRIP_NAMES[k] + '</span></label>';
    // What is used most is always there. A narrow panel folds the rest behind More.
    return '<h5>' + title + '</h5>' + select('sound') +
        '<div class="fader"><label><span>Level' + said('level') + '</span>' + slide('level', 0, 100) + '</label><div class="vu" aria-hidden="true"><i></i></div></div><div class="pushes">' + push('mute') + push('solo') + '</div>' +
        '<button class="more" ' + act('more', channel) + ' aria-expanded="false" aria-label="' + esc('Tone and place, ' + plain) + '">More</button><div class="extra">' + knob('pan', [-100, 100]) + Object.keys(TONE).map(k => knob(k, TONE[k])).join('') + ['role', 'octave'].filter(has).map(select).join('') + '</div>'
}
const strip = (channel, name, inner) => '<div class="strip" role="group" aria-label="' + esc(name) + '" data-strip="' + channel + '">' + inner + '</div>';

$('p1').innerHTML = card('', '<p>Each part has a strip of its own. Solo a part to hear it alone. High and Low shape its tone, Echo and Reverb send some of it into a shared space. MIDI and sheet music do not carry tone or effects.</p><div class="row">' + button('unmute', 'Reset mute & solo') + button('flat', 'Clear tone & effects') + button('same', 'All piano') + button('combo', 'Restore ensemble') + '<button ' + act('rows') + '>Rows you hear</button></div>' +
    '<p class="hint" id="deskNote" role="status"></p><div class="desk"><section aria-label="Sequences"><div class="strips" id="mixer" tabindex="0" role="group" aria-label="Strips of the sequences"></div></section><section aria-label="Band and master"><div class="strips"><div id="bandStrips">' +
    PLAYERS.map((t, i) => strip('band' + i, ['Chords', 'Bass', 'Drums'][i], stripHtml('band' + i, ['Chords', 'Bass', 'Drums'][i], ['chords', 'bass', 'drums'][i], ['sound'], k => ' id="' + bandId(k, i) + '"', k => k === 'level' ? 55 : BAND_REST[bandId(k, i)], { sound: i === 2 ? KITS : instruments.slice(0, -1) }))).join('') + '</div><div id="masterStrip">' +
    strip('master', 'Master', '<h5>Master</h5><p class="hint">Volume is in the play bar.</p><div class="fader"><div class="vu" aria-hidden="true"><i></i></div></div>' + [['fxTreble', 'Treble', -12, 12], ['fxBass', 'Bass', -12, 12], ['fxDrive', 'Warmth', 0, 100]].map(([id, name, min, max]) => '<label class="knob"><span>' + name + '<span class="said" data-of="' + id + '"></span></span><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" value="0" aria-label="' + name + ', whole mix"></label>').join('') +
        '<button id="deskFx" class="music-only" ' + act('open', 3) + '>More effects</button>') +
    '</div></div></section></div>' + fields(field('accent', 'SNV bell level', [0, 100], 0, 'An extra marker, separate from the row notes.')));

function mixer() {
    $('mixer').innerHTML = rows.map((r, i) => strip(i, 'Sequence ' + (i + 1) + ', ' + r.name, stripHtml(i, SS.sourceHtml(r.name), 'sequence ' + (i + 1), ['sound', 'role', 'octave'], k => ' data-edit="' + i + ' ' + k + '"', k => r[k], { sound: instruments, role: roles, octave: [-3, -2, -1, 0, 1, 2, 3] }))).join('');
    showMore()
}
// The strips whose lesser controls are unfolded. The strips are written anew after every change, so it is kept here.
const unfolded = new Set();
function showMore() {
    for (const s of $('p1').querySelectorAll('[data-strip]')) {
        const on = unfolded.has(s.dataset.strip);
        s.classList.toggle('open', on);
        s.querySelector('.more')?.setAttribute('aria-expanded', String(on))
    }
}
ACTIONS.more = ch => {
    const at = String(ch);
    unfolded.has(at) ? unfolded.delete(at) : unfolded.add(at);
    showMore()
};

/* settings */
const channelOf = i => 'band' + i,
    channels = () => [...rows.keys(), ...PLAYERS.map((_, i) => channelOf(i))],
    onBand = ch => typeof ch === 'string' ? +ch.slice(4) : null,
    toneOf = (ch, k) => onBand(ch) === null ? rows[ch]?.[k] || 0 : num(bandId(k, onBand(ch))),
    levelOf = ch => onBand(ch) === null ? rows[ch]?.level ?? 0 : num('back' + onBand(ch)),
    sends = k => channels().some(ch => toneOf(ch, k)),
    // Whether strips add sound, so that the sum has to be held back.
    deskAdds = () => channels().some(ch => toneOf(ch, 'low') > 0 || toneOf(ch, 'high') > 0 || toneOf(ch, 'echo') || toneOf(ch, 'reverb')),
    // Whether only some of the band is heard. It matters only while there is a band.
    bandAlone = () => val('mode') === 'Arranged' && val('form') !== 'Rows only' && PLAYERS.some((_, i) => $('bandSolo' + i).checked);

function freeBand(mute) {
    PLAYERS.forEach((_, i) => {
        $('bandSolo' + i).checked = false;
        if (mute) $('bandMute' + i).checked = false
    })
}

// Tone from a file or a link, within bounds.
const safeTone = r => Object.fromEntries(Object.entries(TONE).map(([k, [min, max]]) => [k, Number.isFinite(r?.[k]) ? clamp(Math.round(r[k]), min, max) : 0]));

function edit(i, k, e) {
    rows[i][k] = e.type === 'checkbox' ? e.checked : ['level', 'pan', 'octave'].includes(k) || k in TONE ? +e.value : e.value;
    k in TONE ? toneChanged() : refresh()
}
// Tone and effects do not change the notes, so the music goes on.
let deskChanged = () => {};
function toneChanged() {
    if (!chain || !playing || chain.limited !== limited()) return refresh();
    for (const ch of chain.strips.keys()) tuneStrip(chain, ch);
    deskChanged()
}
// Which strip and setting a control belongs to.
function placeOf(e) {
    if (e.dataset?.edit) {
        const [i, k] = e.dataset.edit.split(' ');
        return [+i, k]
    }
    const [, k, i] = /^(band[A-Z][a-z]+|back)(\d)$/.exec(e.id ?? '') ?? [];
    return k ? [channelOf(i), k === 'back' ? 'level' : k.slice(4).toLowerCase()] : null
}
const isBandTone = id => /^band(High|Low|Echo|Reverb)\d$/.test(id);

// A slider on the way to its new place.
function dragStrip(e) {
    const said = e.closest('label')?.querySelector('.said'),
        [ch, k] = placeOf(e) ?? [];
    if (said) said.textContent = stripText(k ?? (e.id === 'fxDrive' ? 'echo' : 'low'), +e.value);
    if (ch === undefined || !playing || !chain?.strips.has(ch)) return;
    const s = chain.strips.get(ch);
    if (k === 'level' && s.level) s.in.gain.value = +e.value / s.level;
    if (!(k in TONE)) return;
    if (onBand(ch) === null) rows[ch][k] = +e.value;
    if (chain.limited === limited()) tuneStrip(chain, ch)
}
$('p1').addEventListener('input', e => {
    if (e.target.type === 'range') dragStrip(e.target)
});
$('p1').addEventListener('change', e => {
    if (isBandTone(e.target.id ?? '')) toneChanged()
});
$('flat').onclick = () => {
    for (const r of rows) for (const k in TONE) r[k] = 0;
    PLAYERS.forEach((_, i) => {
        for (const k in TONE) $(bandId(k, i)).value = 0
    });
    mixer();
    refresh()
};

// Brings what is written on the strips up to date, and dims the ones that are silent.
function showDesk() {
    PLAYERS.forEach((_, i) => {
        for (const k of [...Object.keys(TONE), 'pan', 'level']) $(bandId(k, i)).closest('label').querySelector('.said').textContent = stripText(k, num(bandId(k, i)))
    });
    for (const id of ['fxTreble', 'fxBass', 'fxDrive']) $(id).closest('label').querySelector('.said').textContent = stripText(id === 'fxDrive' ? 'echo' : 'low', num(id));
    const band = val('mode') === 'Arranged' && val('form') !== 'Rows only' && (bandAlone() || !rows.some(r => r.solo)),
        alone = bandAlone();
    for (const e of $('p1').querySelectorAll('[data-strip]')) {
        const at = e.dataset.strip,
            i = onBand(/^\d/.test(at) ? +at : at);
        if (at !== 'master') e.classList.toggle('silent', i === null ? !isHeard(rows[at]) : !band || $('bandMute' + i).checked || !num('back' + i) || alone && !$('bandSolo' + i).checked)
    }
    $('deskNote').textContent = bioID() >= 0 ? 'This listening mode plays a line of its own, outside the strips. The master strip still shapes it.' : val('mode') !== 'Arranged' ? 'Chords, bass and drums play in Arranged mode only.' : ''
}

/* sound */
// Echo and reverb are shared by all strips. Each is built when the first strip needs it.
function sendTo(o, kind) {
    o.sends ??= {};
    if (!o.sends[kind]) {
        const { c } = o, into = c.createGain();
        if (kind === 'echo') {
            const delay = c.createDelay(4),
                again = c.createGain();
            delay.delayTime.value = echoSeconds();
            again.gain.value = num('fxRepeats') / 100;
            into.connect(delay).connect(o.hp);
            delay.connect(again).connect(delay)
        } else {
            const room = c.createConvolver();
            room.buffer = roomSound(c, val('fxRoom'));
            into.connect(room).connect(o.hp)
        }
        o.sends[kind] = into
    }
    return o.sends[kind]
}

// The entrance to a strip, which is made when its first note comes. Notes without a strip go straight to the mix.
function stripIn(o, ch) {
    if (ch === undefined) return o.bus;
    if (!o.strips.has(ch)) {
        const { c } = o, live = c === ctx, s = { in: c.createGain(), level: levelOf(ch), sends: {} };
        let end = s.in;
        // Live strips always have their filters, so that they can be turned while the music plays. At 0 dB they do nothing.
        for (const [k, type, hz] of [['low', 'lowshelf', 220], ['high', 'highshelf', 3200]]) {
            if (!live && !toneOf(ch, k)) continue;
            s[k] = c.createBiquadFilter();
            s[k].type = type;
            s[k].frequency.value = hz;
            end = end.connect(s[k])
        }
        s.end = end;
        end.connect(o.bus);
        if (live) {
            s.an = c.createAnalyser();
            s.an.fftSize = 1024;
            end.connect(s.an)
        }
        o.strips.set(ch, s);
        tuneStrip(o, ch)
    }
    return o.strips.get(ch).in
}

function tuneStrip(o, ch) {
    const s = o.strips.get(ch);
    for (const k of ['low', 'high'])
        if (s[k]) s[k].gain.value = toneOf(ch, k);
    for (const k of ['echo', 'reverb']) {
        const amount = toneOf(ch, k) / 100;
        if (amount && !s.sends[k]) {
            s.sends[k] = o.c.createGain();
            s.end.connect(s.sends[k]).connect(sendTo(o, k))
        }
        if (s.sends[k]) s.sends[k].gain.value = amount
    }
}

/* meters */
const METER_DB = 48;
const meterLevel = peak => peak > 0 ? clamp(1 + 20 * Math.log10(peak) / METER_DB, 0, 1) : 0;
let meterWave = null;
const meterAt = new Map();
function setMeter(ch, now) {
    // It jumps up at once and sinks slowly, so that short notes can be seen.
    const at = Math.max(now, (meterAt.get(ch) ?? 0) - .035),
        bar = $('p1').querySelector('[data-strip="' + ch + '"] .vu i');
    meterAt.set(ch, at);
    if (bar) bar.style.transform = 'scaleX(' + at.toFixed(3) + ')'
}
function showMeters() {
    const read = an => {
        if (meterWave?.length !== an.fftSize) meterWave = new Float32Array(an.fftSize);
        an.getFloatTimeDomainData(meterWave);
        let peak = 0;
        for (const x of meterWave) if (Math.abs(x) > peak) peak = Math.abs(x);
        return meterLevel(peak)
    };
    for (const [ch, s] of chain.strips) if (s.an) setMeter(ch, read(s.an));
    setMeter('master', read(chain.an))
}
function restMeters() {
    for (const ch of meterAt.keys()) {
        meterAt.set(ch, 0);
        setMeter(ch, 0)
    }
}
