'use strict';
// CSV, FASTA, MIDI, WAV and session files.
const chdr = ['Column', 'Ref pos', 'Ref', 'Consensus', 'Share', 'Missing', 'H bits', 'Local H', 'Low', 'Variable', 'SNVs'],
    colrow = (c, i) => [i + 1, c.coord, c.ref, c.top, c.n ? c.share.toFixed(4) : '', rows.length - c.n, c.n ? c.h.toFixed(4) : '', c.local?.toFixed(4), +c.low, +c.variable, c.v.map(v => v.r + '>' + v.a).join('|')];

const download = SS.download;

function csv(file, header, array) {
    download(file + '.csv', SS.csv([header, ...array]), 'text/csv')
}
const events = () => plan.flatMap(x => x.a);
$('colcsv').onclick = () => csv('columns', chdr, cols.map(colrow));
$('fftCsv').onclick = () => {
    fourier();
    csv('sequence-spectrum', ['cycles_per_residue', 'period', 'power'], seqSpec)
};
$('fastasave').onclick = () => download('alignment.fasta', rows.map(r => '>' + r.name + '\n' + r.seq).join('\n'));
$('events').onclick = () => csv('note-events', ['column', 'onset_s', 'duration_s', 'source', 'instrument', 'MIDI', 'Hz', 'gain', 'pan', 'brightness', 'roughness', 'edited'], events().map(e => [e.i + 1, e.at, e.l, e.src, e.sound, e.p, e.sound === 'Drums' ? '' : hz(e.p), e.v, e.pan, e.bright?.toFixed(3), e.rough?.toFixed(2), e.hand ? 'yes' : '']));

function controls() {
    return Array.from(document.querySelectorAll('input[id]:not([type=file]),select[id]')).filter(e => !['seek', 'from', 'to', 'example', 'manualSearch', 'midiOut', 'midiOnly', 'cmpA', 'cmpB', 'keepWork', 'motif', 'shareLink', 'blastRow', 'askFirst', 'askFirst2', 'groupSet', 'shapeIds', 'shapeChain', 'gramFormat', 'gramDpi', 'gramColors', 'pace', 'blastPart', 'blastProgram', 'knownIds', 'knownOf', 'melodyRow', 'branch', 'videoShape', 'sheetColor'].includes(e.id) && !/^k(it|x)[A-Z]/.test(e.id))
}
const projectState = () => ({
    version: 1,
    view,
    sounds: { ...sounds, [view]: takeSound() },
    marks,
    raw,
    label,
    variantText,
    A,
    B,
    settings: Object.fromEntries(controls().map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value])),
    map,
    rows: rows.map(({
        seq,
        name,
        ...rest
    }) => rest),
    shapes,
    known,
    take,
    edits
});

// Everything needed to come back to this point. `summary` repeats the parameters in use for people to read.
const sessionText = () => JSON.stringify({
    app: 'Nucleotune',
    about: 'Open this file with Load session. The summary is for reading only. Loading uses the parts below it.',
    saved: new Date().toISOString(),
    summary: usedParameters(),
    ...projectState(),
    source,
    pos: place()
}, null, 2);
$('project').onclick = () => {
    const name = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    download('nucleotune-session' + (name ? '-' + name : '') + '.json', sessionText(), 'application/json');
    tell('Session saved. The file contains your sequences.')
};

function openProject(x) {
    if (x?.version !== 1 || !Array.isArray(x.rows) || !x.rows.every(r => instruments.includes(r.sound) && roles.includes(r.role) && ['octave', 'level', 'pan'].every(k => Number.isFinite(r[k]) && Math.abs(r[k]) <= 100)) || !SS.safeMap(x.map) || typeof x.raw !== 'string' || !x.settings) throw Error('Invalid project');
    const settings = oneEcho(x.settings);
    // Files saved before the two views had their own sound carry no view.
    let home = ['music', 'science'].includes(x.view) ? x.view : x.settings.mode === 'Arranged' ? 'music' : bioModes.includes(x.settings.mode) ? 'science' : view;
    setView(home, false);
    $('type').value = x.settings.type;
    plainMapping();
    load(x.raw, String(x.label).slice(0, 200));
    if (x.rows.length !== rows.length) throw Error('Invalid project');
    preset(styles.findIndex(s => s[0] === x.settings.style));
    controls().forEach(e => {
        if (settings[e.id] != null) putControl(e, settings[e.id])
    });
    let other = home === 'music' ? 'science' : 'music';
    if (x.sounds?.[other]) sounds[other] = oneEcho(x.sounds[other]);
    rows.forEach((r, i) => {
        const { sound, role, octave, level, pan, mute, solo } = x.rows[i];
        Object.assign(r, { sound, role, octave: clamp(Math.round(octave), -3, 3), level: clamp(level, 0, 100), pan, mute: mute === true, solo: solo === true, ...safeTone(x.rows[i]) })
    });
    shapes = Array.isArray(x.shapes) ? rows.map((r, i) => SS.safeShape(x.shapes[i], Array.from(r.seq).filter(a => !gap(a)).length)) : [];
    known = Array.isArray(x.known) ? rows.map((r, i) => SS.safeKnown(x.known[i], Array.from(r.seq).filter(a => !gap(a)).length)) : [];
    take = safeTake(x.take);
    edits = SS.safeEdits(x.edits, L, ROW_MODES);
    marks = (Array.isArray(x.marks) ? x.marks : []).filter(i => Number.isInteger(i) && i >= 0 && i < L);
    map = SS.safeMap(x.map);
    $('variants').value = x.variantText;
    variants();
    renderMap();
    mixer();
    $('from').value = x.A + 1;
    $('to').value = x.B + 1;
    range();
    setView(home)
}
// Loads a session and returns true, or leaves everything as it was.
function openSession(text) {
    let data;
    try {
        data = JSON.parse(text)
    } catch {
        return tell('That is not a session file. Choose a JSON file made with Save session.')
    }
    // A recording ends here, and what was played belongs to the work before.
    if (recording) silence();
    keepTake();
    remember();
    const before = present;
    try {
        openProject(data);
        source = safeSource(data.source);
        if (within(data.pos, cols)) seek(clamp(data.pos, A, B));
        remember();
        tell('Session loaded: ' + label);
        return true
    } catch {
        if (!same(snapshot(), before)) bringBack(before);
        clearTimeout(undoTimer);
        tell('That session could not be loaded, so nothing was changed.')
    }
}
$('restore').onchange = async function() {
    const file = this.files[0];
    if (file?.size > 2e7) tell('That file is larger than 20 MB, so it was not opened.');
    else if (file) openSession(await file.text());
    this.value = ''
};

function midiBytes() {
    let tracks = new Map(),
        ppq = 480,
        tempo = bioID() >= 0 ? 30 * num('bioSpeed') : num('tempo'),
        unit = ppq * tempo / 60,
        free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15],
        {
            n,
            d
        } = timing();

    function word(a, k) {
        return Array.from({
            length: k
        }, (_, j) => a >>> 8 * (k - 1 - j) & 255)
    }

    function variable(a) {
        let b = [a & 127];
        while (a >>= 7) b.unshift(128 | (a & 127));
        return b
    }

    function chunk(t, a) {
        return [...t.split('').map(c => c.charCodeAt(0)), ...word(a.length, 4), ...a]
    }
    for (let e of events()) {
        let key = e.sound;
        if (!tracks.has(key)) {
            let ch = key === 'Drums' ? 9 : free.shift();
            if (ch == null) throw Error('MIDI limit of 15 pitched sounds. Reduce the number of instruments.');
            tracks.set(key, {
                ch,
                notes: [
                    [0, [192 + ch, voices[key]]]
                ]
            })
        }
        let {
            ch,
            notes
        } = tracks.get(key);
        notes.push([Math.round(e.at * unit), [144 + ch, e.p, clamp(Math.round(e.v * 110), 1, 127)]], [Math.round((e.at + e.l) * unit), [128 + ch, e.p, 0]])
    }
    let tail = [0, 255, 47, 0],
        out = [...chunk('MThd', [0, 1, ...word(tracks.size + 1, 2), 1, 224]), ...chunk('MTrk', [0, 255, 81, 3, ...word(Math.round(60000000 / tempo), 3), 0, 255, 88, 4, n, Math.log2(d), 24, 8, ...tail])];
    for (let {
            notes
        }
        of tracks.values()) {
        notes.sort((a, b) => a[0] - b[0]);
        let l = 0,
            bytes = [];
        for (let [t, v] of notes) {
            bytes.push(...variable(t - l), ...v);
            l = t
        }
        out = out.concat(chunk('MTrk', bytes.concat(tail)))
    }
    return Uint8Array.from(out)
}
$('midi').onclick = () => {
    try {
        download('nucleotune.mid', midiBytes(), 'audio/midi')
    } catch (e) {
        tell(e.message)
    }
};

function wavBytes(audio) {
    let n = audio.length,
        b = new ArrayBuffer(44 + n * 4),
        v = new DataView(b);

    function str(i, s) {
        for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j))
    }

    function w(i, x) {
        v.setUint32(i, x, true)
    }
    str(0, 'RIFF');
    w(4, 36 + n * 4);
    str(8, 'WAVEfmt ');
    w(16, 16);
    w(20, 131073);
    w(24, audio.sampleRate);
    w(28, audio.sampleRate * 4);
    w(32, 1048580);
    str(36, 'data');
    w(40, n * 4);
    for (let j = 0; j < 2; j++) {
        let d = audio.getChannelData(j);
        for (let i = 0; i < n; i++) v.setInt16(44 + 4 * i + 2 * j, clamp(d[i], -1, 1) * 32767, true)
    }
    return b
}
// The selected range as sound, with the mix, effects and audio filter, plus a tail in seconds.
// With `part`, only the notes it holds, as a track to mix elsewhere.
async function renderRange(tail = 0, part = null) {
    const duration = plan.length * timing().dt,
        ev = part ?? events();
    if (!ev.length) throw Error('Nothing sounds in this range.');
    if (duration > 180 || ev.length > 20000) throw Error('Choose a range under 180 seconds and 20,000 events.');
    const c = new OfflineAudioContext(2, Math.ceil(44100 * (duration + tail)), 44100),
        o = routing(c, !part);
    fade(o, 0, 0, duration, true);
    for (const e of ev) sound(o, e, e.at);
    return c.startRendering()
}
$('wav').onclick = async function() {
    this.disabled = true;
    silence();
    $('progress').textContent = 'Rendering locally…';
    try {
        download('nucleotune.wav', wavBytes(await renderRange(soundTail())), 'audio/wav');
        $('progress').textContent = 'Stereo WAV ready · 44.1 kHz · 16 bit'
    } catch (e) {
        $('progress').textContent = e.message
    } finally {
        this.disabled = false
    }
};

// One WAV per sequence and band player, all of the same length, so they line up in music software.
const STEM_SECONDS = 900;
$('stems').onclick = async function() {
    const parts = new Map();
    for (const e of events()) {
        const id = scorePart(e);
        parts.has(id) ? parts.get(id).push(e) : parts.set(id, [e])
    }
    const seconds = plan.length * timing().dt + soundTail();
    if (seconds * parts.size > STEM_SECONDS) return $('progress').textContent = 'That is ' + parts.size + ' tracks of ' + Math.round(seconds) + ' seconds, which is more than the browser can hold. Choose a shorter range or fewer rows.';
    this.disabled = true;
    silence();
    try {
        const files = [];
        for (const [id, list] of parts) {
            $('progress').textContent = 'Rendering track ' + (files.length + 1) + ' of ' + parts.size + '…';
            const row = /^Row (\d+)/.exec(id)?.[1],
                name = String(files.length + 1).padStart(2, '0') + ' ' + (row ? rows[row - 1].name + ' ' + rows[row - 1].sound : { Harmony: 'Chords', Kit: 'Drums', Marker: 'Bells', You: 'Your part' }[id] ?? id);
            files.push({ name: name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().slice(0, 80) + '.wav', data: new Uint8Array(wavBytes(await renderRange(soundTail(), list))) })
        }
        if (!files.length) throw Error('Nothing sounds in this range.');
        download('nucleotune-tracks.zip', new Blob(SS.zip(files), { type: 'application/zip' }), 'application/zip');
        $('progress').textContent = files.length + ' tracks saved in one ZIP file. They all start together.'
    } catch (e) {
        $('progress').textContent = e.message
    } finally {
        this.disabled = false
    }
};
