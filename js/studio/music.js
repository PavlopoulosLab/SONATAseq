'use strict';
// Turns the alignment into a timed plan of notes.
const patterns = ['x', 'x.', '.x', 'x..', '!..x..x.'];

function timing() {
    if (bioID() >= 0) return {
        dt: 1 / num('bioSpeed'),
        ticks: 8,
        n: 4,
        d: 4
    };
    let [n, d] = val('meter').split('/').map(Number), unit = [2, 1, .5, .25, 1 / 3][$('step').selectedIndex], ticks = Math.max(1, Math.round(n * 4 / d / unit));
    return {
        ticks,
        dt: 60 / num('tempo') * n * 4 / d / ticks,
        n,
        d
    }
}
const test = (c, t) => t === 'Variable' ? c.variable : t === 'Conserved' ? c.conserved : t === 'SNV' ? c.v.length : t === 'Motif' ? c.motif : t === 'Low complexity' ? c.low : t === 'Gaps' || t === 'With gaps' ? c.n < rows.length : true;

// Listening modes that read bases together, so they need DNA or RNA.
const BASE_MODES = ['Codons', 'Helix stability'];
// What an amino acid adds to its note besides pitch.
const brightness = x => val('bright') === 'Residue size' ? SS.size(x) : undefined,
    accent = x => val('charge') === 'Louder' && 'DEKR'.includes(x) ? 1.45 : 1;
// How rough an uncertain letter sounds, or undefined for a plain note.
const roughness = x => val('rough') === 'Rough tone' ? SS.uncertain(x, kind)?.depth : undefined;
// How much of its loudness a column keeps when conservation is heard. Gaps count against it.
const agreement = c => val('consLoud') === 'Conservation' && rows.length > 1 ? .12 + .88 * (c.share * c.n / rows.length) ** 2 : 1;
const drumFor = x => [36, 38, 42, 45, 46, 49, 37][x.charCodeAt(0) % 7];

const STOP_CUES = { TGA: 49, TAA: 52, TAG: 53 },
    FRAME_VOICES = ['Piano', 'Guitar', 'Organ'];
// A stop codon turns its reading frame off, and a start codon turns it on again (after Temple, 2017).
function muteFrames(units) {
    const how = val('frameStop');
    if (how === 'Keep playing') return units;
    let quiet = how === 'Silent until the first start codon' ? Infinity : 0;
    return units.map(u => {
        const starts = u.codon === 'ATG';
        if (starts && how !== 'Silent for 10 codons') quiet = 0;
        const silent = quiet > 0;
        if (quiet) quiet--;
        if (u.aa === '*' && !silent) quiet = how === 'Silent for 10 codons' ? 10 : Infinity;
        // The cues sound whether or not the frame does, as in the original.
        return { ...u, silent, cue: starts ? 40 : u.aa === '*' ? STOP_CUES[u.codon] ?? 49 : null }
    })
}

// One entry per codon or base step of a row, by the column where it starts.
function baseUnits(seq, mode) {
    const frames = mode === 'Codons' ? val('frame') === 'All three' ? [0, 1, 2] : [+val('frame') - 1] : null,
        units = frames ? frames.flatMap(f => muteFrames(SS.codons(seq, f)).map(u => ({ ...u, voice: val('frameVoices') === 'Piano, guitar and organ' ? FRAME_VOICES[f] : null, pan: frames.length > 1 ? [-.8, 0, .8][f] : null }))) : SS.helixSteps(seq, kind);
    return new Map(units.map(u => [u.i, u]))
}

// A rare codon is held up to three times as long as the commonest codon of the same amino acid.
const hold = (use, codon) => use && codon ? 1 + 2 * (1 - (use[codon.replace(/U/g, 'T')] ?? 1)) : 1;

// Outside Arranged every row sounds at once, so each is played softer the more of them are heard. Set with every new plan.
let crowd = 1;

function prepare() {
    try {
        makePlan()
    } finally {
        readings = null
    }
}
function makePlan() {
    bioCompute();
    if (kind === 'Protein' && BASE_MODES.includes(val('mode'))) $('mode').value = 'Direct';
    for (const o of $('mode').options)
        if (BASE_MODES.includes(o.value)) o.disabled = kind === 'Protein';
    let studyID = bioID();
    let {
        ticks,
        dt,
        n,
        d
    } = timing(), beat = val('beat'), mode = val('mode'), arr = mode === 'Arranged', sc = scales[val('scale')], minor = sc.includes(3) && !sc.includes(4) || val('scale') === 'Blues', di = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11], root = 48 + names.indexOf(val('key')), prog = progressions[$('prog').selectedIndex], len = B - A + 1, solo = rows.some(x => x.solo), seed = num('seed'), pattern = patterns[$('mask').selectedIndex] || val('custom').replace(/[^x!.]/gi, '').toLowerCase() || 'x', phrase = ticks * num('phrase'), swing = num('swing') / 200, hum = num('human') / 1000, density = num('density') / 100, gate = num('sustain') / 100, oct = 12 * num('oct'), form = val('form'), threshold = num('random') / 100, breath = num('breath'), drop = num('drop'), site = val('site'), lc = val('lcMode'), rare = num('rare'), common = num('common'), alone = bandAlone(), back = [0, 1, 2].map(j => [val('sound' + j), $('bandMute' + j).checked || alone && !$('bandSolo' + j).checked ? 0 : num('back' + j) / 100, num('bandPan' + j) / 100]), bell = num('accent') / 100, refStep = REF_EVERY[val('refTone')], refEvery = refStep < 0 ? ticks : refStep, use = CODON_USE[val('codonUse')];
    manual = val('stops').split(',').map(s => s.trim().split('-').map(Number)).filter(a => a[0] > 0);
    plan = [];
    let ct = 0;

    function degree(x) {
        return root + di[x % 7] + 12 * Math.floor(x / 7)
    }
    const inShare = x => (counts[x] || 0) * 100 / Math.max(1, total) >= rare && (counts[x] || 0) * 100 / Math.max(1, total) <= common,
        allowed = x => !gap(x) && map[x] >= 0 && inShare(x);
    let selected = rows.map((r, j) => [r, j]).filter(([r]) => !r.mute && (!solo || r.solo) && r.level);
    crowd = arr ? 1 : Math.sqrt(Math.max(1, selected.length / 2));
    const baseMode = BASE_MODES.includes(mode),
        units = baseMode && selected.map(([r]) => baseUnits(r.seq, mode)),
        residueNotes = mode === 'Codons' && notesFor(SS.NOTE_ORDERS.Protein['Water affinity']);
    // No control changes until the notes are made.
    readings = new Map;
    for (let i = A; i <= B; i++) {
        let j = i - A,
            c = cols[i],
            b = Math.floor(j / ticks),
            s = j % ticks,
            phase = s / ticks,
            turn = Math.floor(j / phrase),
            ch = +prog[b % prog.length] - 1;
        if (form === 'Build & resolve' && b === Math.floor((len - 1) / ticks) && b > 1) ch = 0;
        let chord = [degree(ch), degree(ch + 2), degree(ch + 4)],
            name = names[chord[0] % 12] + (chord[1] - chord[0] === 3 ? 'm' : ''),
            t = (j + (j % 2 ? swing : 0)) * dt,
            du = dt * (1 + (j % 2 ? -swing : swing)),
            a = [],
            tag = pattern[j % pattern.length],
            rest = tag === '.' || j % phrase >= phrase - Math.min(phrase, breath) || drop && b % drop === drop - 1 || manual.some(([l, h]) => i + 1 >= l && i + 1 <= (h || l)) || rnd(i * 373 + seed) < threshold || !test(c, site) || lc === 'Mute regions' && c.low || lc === 'Only regions' && !c.low;
        plan.push({
            t,
            a,
            name: arr ? name : '',
            rest
        });
        if (rest) continue;

        // The strip of the mixing desk that the next notes belong to.
        let lane;
        function add(sound, p, l, v, pan, src, bright, rough) {
            if (!v || alone && typeof lane === 'number' && !rows[lane].solo) return;
            let at = Math.max(0, t + hum * (rnd(seed + ct * 121) - .5));
            a.push({
                sound,
                p: clamp(Math.round(p), 12, 119),
                l: Math.max(.025, l),
                v: v * (tag === '!' ? 1.18 : 1) * (c.low && lc === 'Soften regions' ? .3 : 1),
                pan,
                src,
                at,
                i,
                ...lane === undefined ? {} : { ch: lane },
                ...bright === undefined || sound === 'Drums' ? {} : { bright },
                ...rough === undefined || sound === 'Drums' ? {} : { rough }
            });
            ct++;
            if (ct > 510000) throw Error('Too many notes. Select a smaller range or reduce active tracks.')
        }
        // A steady note to judge the letters against. The arranged band has a bass of its own, so it needs none.
        if (refEvery && !arr && j % refEvery === 0) add('Organ', root - 12, Math.min(du * 2, dt * 2), .22, 0, 'Reference');
        if (bell && c.v.length) add('Bells', 88, .16, bell * .5, 0, 'Marker');
        for (const p of knownMarks(i)) add('Bells', p, .3, .4, 0, 'Marker');
        if (studyID >= 0) {
            researchNotes(c, studyID, selected, add, du);
            continue
        }
        if (baseMode) {
            selected.forEach(([r, k], j) => {
                lane = k;
                const u = units[j].get(i),
                    v = r.level / 100 / crowd,
                    shift = oct + 12 * r.octave,
                    pan = u?.pan ?? r.pan / 100;
                if (!u || !Array.from(u.codon ?? u.step).every(x => inShare(kind === 'RNA' && x === 'T' ? 'U' : x))) return;
                if (u.cue) add('Drums', u.cue, .13, v * .8, 0, u.aa === '*' ? 'Stop codon' : 'Start codon');
                if (u.silent || u.cue && u.aa === '*') return;
                if (mode === 'Helix stability') {
                    if (u.strength !== null) add(r.sound, r.sound === 'Drums' ? drumFor(u.step) : 48 + 24 * u.strength + shift, du * gate, v, pan, 'Step ' + u.step)
                } else if (u.aa === '*') add('Drums', 37, .13, v, pan, 'Stop codon');
                else if (u.aa) add(u.voice ?? r.sound, !u.voice && r.sound === 'Drums' ? drumFor(u.aa) : residueNotes[u.aa] + shift, 3 * du * gate * hold(use, u.codon), v * accent(u.aa), pan, 'Codon ' + u.aa, brightness(u.aa))
            });
            continue
        }
        if (['Consensus', 'Entropy', 'Imported SNVs'].includes(mode)) {
            let r = selected[0]?.[0];
            if (!r) continue;
            lane = selected[0][1];
            let list = mode === 'Imported SNVs' ? c.v.map(x => kind === 'RNA' ? x.a.replace('T', 'U') : x.a.replace('U', 'T')) : [c.top];
            for (let x of list)
                if (allowed(x)) add(r.sound, r.sound === 'Drums' ? [36, 38, 42, 45][x.charCodeAt(0) % 4] : (mode === 'Entropy' ? 60 + Math.round(c.h * 6) : map[x]) + oct + 12 * r.octave, du * gate, r.level / 100 * (kind === 'Protein' && mode === 'Consensus' ? accent(x) : 1), r.pan / 100, mode, kind === 'Protein' && mode === 'Consensus' ? brightness(x) : undefined, mode === 'Consensus' ? roughness(x) : undefined);
            continue
        }
        let main = 0;
        const fold = foldNote(i);
        for (let [r, k] of selected) {
            lane = k;
            let x = r.seq[i];
            if (!allowed(x) || mode === 'Differences' && (gap(c.ref) || x === c.ref)) continue;
            let p = map[x],
                l = du * gate,
                v = r.level / 100,
                role = r.role;
            if (arr) {
                let lead = role === 'Lead',
                    chance = rnd(seed + 333 * j + k * 713);
                if (form === 'Trade phrases' && turn % 2 && ['Lead', 'Answer'].includes(role)) {
                    lead = !lead;
                    role = lead ? 'Lead' : 'Answer'
                }
                if (!solo && form === 'Build & resolve' && b === 0 && k > 1) continue;
                if (!solo && main >= 4 || chance >= density * (lead ? 1 : .86)) continue;
                if (role === 'Answer' && phase < .5 || role === 'Anchor' && s % Math.max(1, Math.round(ticks / 2)) || role === 'Pulse' && s % 2 === 0 || role === 'Sustain' && s !== 0 || role === 'Spark' && s % 4 !== 3) continue;
                p = 60 + (p - 60 + 120) % 12;
                if (s === 0 || !lead || phase === .5) {
                    let candidates = chord.flatMap(y => [y - 12, y, y + 12, y + 24]);
                    p = candidates.reduce((x, y) => Math.abs(y - p) < Math.abs(x - p) ? y : x)
                }
                if (role === 'Anchor') {
                    p = chord[0] - 12;
                    l *= 1.6
                }
                if (role === 'Sustain') l *= Math.min(4, ticks);
                if (role === 'Spark') p += 12;
                if (role === 'Pulse') l *= .48;
                v *= lead ? 1 : .68;
                main++
            }
            const effect = knownRoughness(k, i);
            if (fold) {
                l *= fold.length;
                v *= fold.level
            }
            v /= crowd;
            const shaped = arr ? null : shapePitch(k, i);
            add(r.sound, r.sound === 'Drums' ? drumFor(x) : shaped ?? p + oct + 12 * r.octave, l, (kind === 'Protein' ? v * accent(x) : v) * shapeLoudness(k, i) * knownLoudness(i) * agreement(c), r.pan / 100, 'Row ' + (k + 1), kind === 'Protein' ? brightness(x) : undefined, effect === null ? shapeRoughness(k, i) : effect)
        }
        if (!arr || form === 'Rows only' || solo && !alone || !c.n) continue;
        let u = Math.floor(phase * 8),
            off = s % 2 === 1,
            reg = beat === 'Reggae',
            slow = ['Ambient', 'Chamber'].includes(beat),
            latin = beat === 'Bossa',
            jazz = ['Swing', 'Blues'].includes(beat),
            triple = ['Waltz', '6/8'].includes(beat),
            house = beat === 'House',
            light = form === 'Build & resolve' && b === 0;
        let hit = reg ? off : latin ? [0, 3, 6].includes(u) : jazz ? [1, 4, 7].includes(u) : triple ? s % 2 === 0 : slow ? s === 0 : house ? off : s % 4 === 0;
        lane = 'band0';
        if (hit)
            for (let y of chord) add(back[0][0], y + oct, slow ? dt * ticks * .88 : reg || house ? dt * .35 : dt * 1.35, back[0][1] * .4, back[0][2], 'Harmony');
        lane = 'band1';
        if (s === 0 || (!slow && (reg ? [3, 4, 7].includes(u) : latin ? [3, 4].includes(u) : jazz ? s % 2 === 0 : u === 4))) add(back[1][0], chord[(u === 4 || u === 3) ? 2 : 0] - 12 + oct, dt * (s === 0 ? 1.75 : .86), back[1][1] * .9, back[1][2], 'Bass');
        lane = 'band2';
        let drum = (p, v) => add('Drums', p, .13, v * back[2][1], back[2][2], 'Kit');
        if (!light || s === 0) {
            if (reg ? u === 4 : house ? !off : latin ? [0, 3, 4, 7].includes(u) : s === 0 || !triple && u === 4) drum(36, 1.15);
            if (reg ? u === 4 : triple ? s === 2 || s === 4 : latin ? [2, 5].includes(u) : [2, 6].includes(u)) drum(reg || latin ? 37 : 38, .77);
            if (!slow && (off || house || jazz || beat === 'Lo-fi')) drum(s === ticks - 1 && b % 2 ? 46 : 42, off ? .39 : .22);
            if (j % phrase === phrase - 2) drum(45, .69)
        }
    }
    readings = null;
    // Your own part, kept in columns of the alignment so that it follows the tempo.
    for (const n of view === 'music' ? take : []) {
        const i = Math.floor(n.at);
        if (i < A || i > B) continue;
        plan[i - A].a.push({ sound: n.sound, p: n.p, l: Math.max(.025, n.length * dt), v: n.v * .8, pan: 0, src: 'You', at: (n.at - A) * dt, i });
        ct++
    }
    ct += afterPlan();
    $('length').textContent = len + ' columns · ' + (len * dt).toFixed(1) + ' s · ' + ct.toLocaleString() + ' events';
    $('patternHint').textContent = ticks + ' columns per bar · ' + (dt * 1000).toFixed(0) + ' ms per column before swing. Column durations fit the chosen meter.';
    $('pattern').innerHTML = Array.from({
        length: Math.min(ticks, 32)
    }, (_, i) => '<button ' + act('beat', i) + ' class="' + (pattern[i % pattern.length] === '.' ? '' : 'sel') + '">' + (i + 1) + ' ' + pattern[i % pattern.length] + '</button>').join('');
    $('musicHelp').textContent = mode === 'Arranged' ? 'Chord order · ' + [...prog].map(z => {
        let y = +z - 1;
        return names[degree(y) % 12] + (degree(y + 2) - degree(y) === 3 ? 'm' : '')
    }).join('  →  ') + '. Click beat buttons under Rhythm and rests to insert rests.' : 'The band is off in this mode. Row notes follow the mapping rules in Help.';
}

// Notes changed or added in the Note editor (js/core/noteedits.js), and what puts them into a new plan. Replaced, never changed.
let edits = { changed: [], added: [] },
    afterPlan = () => 0;
// What the visitor played along: [{ at, length, p, v, sound }], in columns. Replaced, never changed.
let take = [];
const safeTake = list => (Array.isArray(list) ? list : []).filter(n => n && Number.isFinite(n.at) && n.at >= 0 && n.at < L && n.length > 0 && n.length <= 64 && Number.isInteger(n.p) && n.p >= 12 && n.p <= 119 && n.v > 0 && n.v <= 1 && n.sound !== 'Drums' && instruments.includes(n.sound)).slice(0, 5000).map(({ at, length, p, v, sound }) => ({ at, length, p, v, sound }));

function toggleBeat(i) {
    let pat = patterns[$('mask').selectedIndex] || val('custom') || 'x',
        a = Array.from({
            length: timing().ticks
        }, (_, j) => pat[j % pat.length]);
    a[i] = a[i] === '.' ? 'x' : '.';
    $('mask').value = 'Custom pattern';
    $('custom').value = a.join('');
    refresh()
}
