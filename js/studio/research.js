'use strict';
// Property mappings, region finder and listening experiment.
const GESletters = 'FMILVCWATGSPYHQNEKDR',
    gesNotes = [50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 65, 66, 67, 71, 72, 73, 77],
    gesScores = [-3.7, -3.4, -3.1, -2.8, -2.6, -2, -1.9, -1.6, -1.2, -1, -.6, .2, .7, 3, 4.1, 4.8, 8.2, 8.8, 9.2, 12.3];
const bioModes = ['I · Hydrophobicity', 'II · Four groups', 'III · Group timbres', 'IV · Alignment entropy', 'V · Simultaneous rows'];
const explanations = ['Listen to the selected protein. More hydrophilic residues have higher pitches by default. Identical runs repeat the same pitch.', 'Groups of residues replace twenty pitches. In the published groups the most hydrophobic one has the highest pitch.', 'Pitch follows the GES hydrophobicity order. Instrument changes indicate residue groups. Guitar and acid synth approximate pluck and TB303.', 'One pitch per alignment column. Greater diversity raises the default pitch. Gaps contribute a separate symbol. A constant distribution gives middle C.', 'Each distinct standard amino acid sounds once. Its gain is proportional to the fraction of active rows carrying it, including gaps in the denominator. Identical residues reinforce one pitch.'];
const bioID = () => bioModes.indexOf(val('mode'));
$('mode').insertAdjacentHTML('beforeend', opts(bioModes));
Object.assign(voices, {
    Sine: 80,
    Saw: 81,
    Acid: 38
});
Object.assign(tones, {
    Sine: [.002, 6, 1],
    Saw: [.002, 5, ...Array.from({
        length: 18
    }, (_, i) => 1 / (i + 1))],
    Acid: [.006, .25, 1, .65, .38, .28, .13, .18]
});
let marks = [],
    regionsList = [],
    studyLog = [],
    researchRef = -1;
const proteinTip = 'Load a protein alignment for this mapping. Try Alpha globins.';
$('p8').innerHTML = card('Listen to molecular properties', '<p>Adapted from <a href="https://doi.org/10.1186/s12859-021-04362-7" target="_blank" rel="noopener">Martin, Meagher and Barker (2021)</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Choose an algorithm to switch to a clean pulse, with accompaniment, filters and scheduled rests disabled. Your mixer settings are preserved. I to III use the reference row. IV uses all rows. V follows mute and solo.</p><div class="row">' + button('globins', 'Load alpha globins') + button('testRepeat', 'Load repeat example') + button('testBlock', 'Load conserved blocks') + '</div><div class="choices" id="methods">' + bioModes.map((x, j) => '<button ' + act('method', j) + '>' + x + '<small>' + ['Single protein · 20 notes', 'Single protein · 4 notes', 'Single protein · 4 sounds', 'All alphabets · one pitch', 'Protein alignment · chords'][j] + '</small></button>').join('') + '</div><div class="fields"><label>Reference for I to III<select id="bioRef"></select></label>' + field('polarity', 'Pitch direction', ['Published', 'Inverted']) + field('stretch', 'Pitch spacing · %', [25, 200, 5], 100) + field('bioTone', 'Tone for I, II, IV, V', ['Published', 'Sine', 'Saw', 'Piano', 'Marimba', 'Flute']) + field('bioSpeed', 'Columns per second', [1, 10, .5], 5) + field('gapRule', 'IV · Gap rule', ['Count as symbol', 'Exclude gaps']) + '</div><div class="row">' + button('paper', 'Restore study settings') + button('pin', 'Bookmark column') + button('repeatPhrase', 'Replay last 8') + button('labCsv', 'Measurements CSV') + '</div><p id="methodInfo"></p><div id="labLive" class="mono"></div><canvas id="profile" style="cursor:crosshair"></canvas><p>Green shows reference GES score. Purple shows entropy including gaps. White ticks show entropy without gaps. Orange shows missing fraction. Each lane uses its own scale. Click to seek. Press B to bookmark the current column.</p><div id="pins" class="row"></div><details><summary>Mapping table and calculation details</summary><p>GES values and note assignments follow Table 1 of <a href="https://doi.org/10.1186/s12859-021-04362-7" target="_blank" rel="noopener">Martin et al., BMC Bioinformatics 22, 456 (2021)</a>, used under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Changes: Web Audio instruments in place of Sonic Pi, adjustable spacing, optional inversion, editable letter groups and the analysis tools. Nucleotune is independent of that study, and its authors have not endorsed it. The GES score is not a measured frequency.</p><p>IV uses floor(60 + 10 × z), with the sample standard deviation over the full alignment. Gaps, dots and stops are pooled as missing. With gaps excluded, empty columns are silent and excluded from normalization. Constant or single observations give MIDI 60. Playback is limited to MIDI 12 through 119. The paper covers the 20 standard letters. Here an uncertain letter plays the middle pitch of what it could be, as a rough tone. Set Uncertain letters to Ignore in Note map, or press Restore study settings, to keep it silent as in the paper. Research tones are independent of the editable musical note map.</p>' + '<div id="mapTable"></div></details>') +
    card('Letter groups', '<p>II plays one pitch for each group, and III one sound. Each amino acid belongs to one group, so typing a letter in a group moves it there. These groups replace the published ones in II and III until you restore them.</p><div class="row compact"><label>Start from <select id="groupSet">' + opts(['Choose a set', ...Object.keys(SS.GROUP_SETS)]) + '</select></label>' + button('groupSpread', 'Set pitches by water affinity') + button('groupAdd', 'Add a group') + '</div><div id="groupRows"></div><p id="groupNote" role="status"></p><p class="hint">Dayhoff and Murphy are published reduced alphabets. Charge is a simple split into neutral, positive and negative. Pitches and sounds for sets other than the published one are our choice.</p><input type="hidden" id="groups" value="' + SS.DEFAULT_GROUPS + '">') +
    card('Find regions to audition', fields(field('regionType', 'Search for', ['Exact tandem repeats', 'Conserved runs', 'Gap rich runs', 'Low complexity']), field('minSpan', 'Minimum span · columns', [2, 48], 8), field('fraction', 'Required share · %', [50, 100], 85), field('copies', 'Minimum repeat copies', [2, 8], 3)) + '<p>Repeats use exact adjacent copies of motifs 1 to 20 letters long in the ungapped reference. Conserved runs require a dominant letter in the specified fraction of all rows. Gap runs use the missing fraction. Low complexity uses the Statistics settings. Candidate runs are descriptive, without functional annotation or statistical significance.</p><div class="row">' + button('findRegions', 'Find & list') + button('regionsCsv', 'Regions CSV') + button('wholeLab', 'Reset range') + '</div><div id="regionResults" class="scroll"></div>') +
    card('Listening experiment', '<p>Try six randomized localization trials with synthetic proteins. Find which quarter contains the repeat or conserved block. Each task appears once per presentation condition. The trial screen hides the regular viewer. Sound uses the original pitch directions and a fixed rate of six columns per second. No personal data are collected. This is a pilot exercise, not evidence of accuracy.</p><div class="row compact"><label>Session seed<input id="trialSeed" type="number" min="1" value="47"></label>' + button('beginStudy', 'Start six trials') + button('trialCsv', 'Results CSV') + button('resetTrials', 'Clear results') + '</div><div id="trialResult"></div>');

function bioCompute() {
    if (kind !== 'Protein' && bioID() >= 0 && bioID() !== 3) $('mode').value = 'Direct';
    $('regionResults').innerHTML = '';
    let include = $('gapRule').selectedIndex === 0,
        values = [];
    for (let c of cols) {
        let a = Object.values(c.c);
        if (c.n < rows.length) a.push(rows.length - c.n);
        c.hGap = entropy(a);
        c.hStudy = include ? c.hGap : c.n ? c.h : null;
        if (c.hStudy !== null) values.push(c.hStudy)
    }
    let avg = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length),
        sd = Math.sqrt(values.reduce((s, v) => s + (v - avg) ** 2, 0) / Math.max(1, values.length - 1));
    for (let c of cols) c.z = c.hStudy == null ? null : sd < 1e-10 ? 0 : (c.hStudy - avg) / sd;
    if (researchRef !== num('ref') || val('bioRef') !== val('ref') || $('bioRef').innerHTML !== $('ref').innerHTML) {
        researchRef = num('ref');
        $('bioRef').innerHTML = $('ref').innerHTML;
        $('bioRef').value = val('ref')
    }
}

function mapped(p, center) {
    return clamp(Math.floor(center + (p - center) * num('stretch') / 100 * ($('polarity').selectedIndex ? -1 : 1)), 12, 119)
}

// The groups in use. Read once for each text, since every column asks.
let groupsRead = { text: null, groups: null };

function letterGroups() {
    const text = val('groups');
    if (groupsRead.text !== text) groupsRead = { text, groups: SS.readGroups(text, Object.keys(voices)) ?? SS.readGroups(SS.DEFAULT_GROUPS, Object.keys(voices)) };
    return groupsRead.groups
}
const ownGroups = () => SS.writeGroups(letterGroups()) !== SS.DEFAULT_GROUPS;

function setGroups(groups) {
    $('groups').value = SS.writeGroups(groups);
    refresh();
    showGroups()
}

function changeGroup(i, key, value) {
    const groups = letterGroups();
    setGroups(key === 'letters' ? SS.moveLetters(groups, i, value) : groups.map((g, k) => k === i ? { ...g, [key]: value } : g))
}
const gesOf = x => gesScores[GESletters.indexOf(x)],
    GROUP_SOUNDS = ['Piano', 'Sine', 'Guitar', 'Acid', 'Flute', 'Marimba', 'Violin', 'Clarinet', 'Harp', 'Brass'];

// Rows are rebuilt only when their number changes, so moving on with Tab keeps its place.
function showGroups() {
    const groups = letterGroups(),
        box = $('groupRows'),
        [low, high] = SS.GROUP_PITCHES;
    if (box.querySelectorAll('[data-group]').length !== groups.length) {
        box.innerHTML = groups.map((g, i) => '<div class="row compact" data-group="' + i + '"><label>Group ' + (i + 1) + ' <input class="groupLetters" data-tip="groupLetters" maxlength="20" spellcheck="false" autocomplete="off"></label><label>Pitch <select data-tip="groupPitch">' + Array.from({ length: high - low + 1 }, (_, k) => '<option value="' + (low + k) + '">' + pitch(low + k) + '</option>').join('') + '</select></label><label>Sound <select data-tip="groupSound">' + opts(Object.keys(voices).filter(x => x !== 'Drums')) + '</select></label><button data-tip="groupRemove" aria-label="Remove group ' + (i + 1) + '">×</button></div>').join('');
        box.querySelectorAll('[data-group]').forEach((row, i) => {
            const [letters, p, sound] = row.querySelectorAll('input,select');
            letters.onchange = () => changeGroup(i, 'letters', letters.value);
            p.onchange = () => changeGroup(i, 'p', +p.value);
            sound.onchange = () => changeGroup(i, 'sound', sound.value);
            row.querySelector('button').onclick = () => {
                setGroups(letterGroups().filter((_, k) => k !== i));
                $('groupAdd').focus()
            }
        })
    }
    box.querySelectorAll('[data-group]').forEach((row, i) => {
        const [letters, p, sound] = row.querySelectorAll('input,select');
        letters.value = groups[i].letters;
        p.value = String(groups[i].p);
        sound.value = groups[i].sound;
        row.querySelector('button').disabled = groups.length === 1
    });
    const silent = SS.ungrouped(groups),
        used = groups.filter(g => g.letters),
        shared = used.length - new Set(used.map(g => g.p)).size;
    $('groupAdd').disabled = groups.length >= 20;
    $('groupNote').textContent = (silent.length ? 'Silent: ' + silent.join(' ') + ', in no group. ' : 'Every amino acid is in a group. ') + (shared ? 'Some groups share a pitch, so II cannot tell them apart.' : '');
    $('mapTable').innerHTML = table(['Residue', 'GES', 'I, III, V', 'Group', 'II', 'III sound'], Array.from(GESletters, (x, j) => {
        const g = groups.find(g => g.letters.includes(x));
        return [x, gesScores[j], gesNotes[j], g?.letters ?? 'None', g?.p ?? '', g?.sound ?? '']
    }))
}
$('groupSet').onchange = () => {
    const sets = SS.GROUP_SETS[val('groupSet')];
    $('groupSet').selectedIndex = 0;
    if (!sets) return;
    const pitches = SS.spreadGroups(sets, gesOf);
    setGroups(sets.map((letters, i) => ({ letters, p: pitches[i], sound: GROUP_SOUNDS[i] })))
};
$('groupSpread').onclick = () => {
    const groups = letterGroups().filter(g => g.letters);
    if (!groups.length) return;
    const pitches = SS.spreadGroups(groups.map(g => g.letters), gesOf);
    setGroups(groups.map((g, i) => ({ ...g, p: pitches[i] })))
};
$('groupAdd').onclick = () => {
    setGroups([...letterGroups(), { letters: '', p: 60, sound: 'Piano' }]);
    Array.from($('groupRows').querySelectorAll('input')).at(-1).focus()
};

// What a letter could be, and the middle of the pitches those residues have.
const residuesOf = x => GESletters.includes(x) ? x : SS.uncertain(x, 'Protein').letters,
    middle = list => Math.round(list.reduce((s, p) => s + p, 0) / list.length),
    residuePitch = x => middle(Array.from(residuesOf(x), y => gesNotes[GESletters.indexOf(y)]));

function researchNotes(c, id, selected, add, du) {
    let tone = val('bioTone') === 'Published' ? (id < 3 ? 'Sine' : 'Saw') : val('bioTone'),
        len = du * .76;
    if (id === 3) {
        if (c.z !== null) add(tone, mapped(60 + 10 * c.z, 60), len, .82, 0, 'IV');
        return
    }
    if (kind !== 'Protein') return;
    if (id === 4) {
        let tally = {};
        for (let [r] of selected) {
            let x = r.seq[c.index];
            if (GESletters.includes(x) || roughness(x)) tally[x] = (tally[x] || 0) + 1
        }
        for (let [x, v] of Object.entries(tally)) add(tone, mapped(residuePitch(x), 63.5), len, .92 * v / selected.length, 0, 'V ' + x, undefined, roughness(x));
        return
    }
    const x = c.ref,
        rough = roughness(x);
    if (!GESletters.includes(x) && !rough) return;
    // The groups this letter may belong to. A known residue has one at most.
    const may = id ? Array.from(residuesOf(x)).map(y => letterGroups().find(g => g.letters.includes(y))).filter(Boolean) : [];
    if (id && !may.length) return;
    const sure = new Set(may).size === 1;
    add(id === 2 && sure ? may[0].sound : tone, mapped(id === 1 ? middle(may.map(g => g.p)) : residuePitch(x), 63.5), len, .82, 0, 'Reference ' + x, undefined, rough)
}

function chooseBio(id) {
    if (kind !== 'Protein' && id !== 3) {
        tell(proteinTip);
        return
    }
    if (view !== 'science') setView('science', false);
    putSound({ mode: bioModes[id], ...PLAIN });
    refresh()
}

function lab() {
    if (!$('regionResults').innerHTML) findRuns();
    let id = bioID();
    showGroups();
    Array.from($('methods').children).forEach((b, j) => b.classList.toggle('sel', id === j));
    $('methodInfo').textContent = id < 0 ? 'Select a mapping above. Current playback uses ' + val('mode') + '.' : (ownGroups() && (id === 1 || id === 2) ? 'Your own letter groups are in use, not the published ones. ' : '') + explanations[id] + ' Speed is set in columns per second. Only scheduled rests, column filters, marker bells and audio effects apply after selecting a mapping.';
    $('pins').innerHTML = marks.map((x, j) => '<button ' + act('seek', x) + '>Column ' + (x + 1) + '</button><button aria-label="Remove bookmark" ' + act('unmark', j) + '>×</button>').join('');
    labDraw()
}

function labDraw() {
    let [g, w] = surface('profile', 155), c = cols[pos], idx = GESletters.indexOf(c.ref);
    $('labLive').textContent = 'Column ' + (pos + 1) + ' · ' + c.ref + ' · GES ' + (kind === 'Protein' && idx >= 0 ? gesScores[idx] : 'NA') + ' · H with gaps ' + c.hGap.toFixed(3) + ' · H without ' + (c.n ? c.h.toFixed(3) : 'NA') + ' · ' + (plan[pos - A]?.a.map(e => pitch(e.p)).slice(0, 8).join(' ') || 'Rest');
    rect(g, P.bg, 0, 0, w, 155);
    for (let y of [46, 97, 148]) rect(g, P.grid, 0, y, w, 1);
    let n = B - A + 1,
        m = Math.min(Math.floor(w), n),
        max = Math.max(1, Math.log2(rows.length));
    for (let j = 0; j < m; j++) {
        let v = cols[A + Math.floor(j * n / m)],
            k = GESletters.indexOf(v.ref),
            x = j * w / m,
            dx = w / m + .25;
        if (k >= 0 && kind === 'Protein') rect(g, teal, x, 46, dx, -(gesScores[k] + 4) * 2.5);
        rect(g, purple, x, 97, dx, -43 * v.hGap / max);
        if (v.n) rect(g, P.cursor, x, 96 - 43 * v.h / max, dx, 1.5);
        rect(g, amber, x, 148, dx, -43 * (1 - v.n / rows.length))
    }
    for (let x of marks)
        if (x >= A && x <= B) rect(g, pink, (x - A + .5) * w / n, 0, 2, 155);
    rect(g, P.cursor, (pos - A + .5) * w / n, 0, 2, 155)
}

function mark() {
    if (!marks.includes(pos)) marks.push(pos);
    marks.sort((a, b) => a - b);
    tell('Saved column ' + (pos + 1));
    if (page === 8) lab()
}

function listenAt(a, b) {
    silence();
    $('from').value = a + 1;
    $('to').value = b + 1;
    range();
    play()
}
$('pin').onclick = mark;
$('repeatPhrase').onclick = () => listenAt(Math.max(A, pos - 7), pos);
$('profile').onclick = e => seek(A + Math.floor(e.offsetX * (B - A + 1) / $('profile').clientWidth));
$('bioRef').onchange = () => {
    $('ref').value = val('bioRef');
    $('ref').onchange()
};
$('paper').onclick = () => {
    for (let k of ['polarity', 'gapRule', 'bioTone']) $(k).selectedIndex = 0;
    $('stretch').value = 100;
    $('groups').value = SS.DEFAULT_GROUPS;
    $('rough').value = 'Ignore';
    $('bioSpeed').value = 5;
    chooseBio(bioID() < 0 ? kind === 'Protein' ? 0 : 3 : bioID())
};
$('labCsv').onclick = () => csv('property-tracks', [...chdr, 'GES', 'GES_MIDI', 'H_including_missing', 'z_current_gap_rule', 'bookmark'], cols.map((c, i) => {
    let k = kind === 'Protein' ? GESletters.indexOf(c.ref) : -1;
    return [...colrow(c, i), gesScores[k], gesNotes[k], c.hGap, c.z, +marks.includes(i)]
}));

function findRuns() {
    let mode = $('regionType').selectedIndex,
        size = num('minSpan'),
        fraction = num('fraction') / 100,
        copies = num('copies'),
        out = [];
    if (mode === 0) {
        let s = '',
            index = [];
        cols.forEach((c, i) => {
            if (!gap(c.ref)) {
                s += c.ref;
                index.push(i)
            }
        });
        for (let i = 0; i < s.length; i++) {
            for (let k = 1; k <= 20 && i + k * copies <= s.length; k++) {
                if (i && s[i - 1] === s[i + k - 1]) continue;
                let end = i + k;
                while (end < s.length && s[end] === s[end - k]) end++;
                let count = Math.floor((end - i) / k);
                if (count >= copies && count * k >= size) {
                    out.push([index[i], index[i + k * count - 1], s.slice(i, i + k), count]);
                    break
                }
            }
        }
    } else {
        let start = -1;
        for (let i = 0; i <= L; i++) {
            let c = cols[i],
                ok = c && (mode === 1 ? (c.c[c.top] || 0) / rows.length >= fraction : mode === 2 ? (rows.length - c.n) / rows.length >= fraction : c.low);
            if (ok && start < 0) start = i;
            if (!ok && start >= 0) {
                if (i - start >= size) out.push([start, i - 1, '', '']);
                start = -1
            }
        }
    }
    regionsList = out;
    $('regionResults').innerHTML = '<p>' + out.length + ' runs · Showing up to 100</p>' + table(['Start', 'End', 'Motif', 'Copies', 'Listen'], out.slice(0, 100).map(([a, b, m, k]) => [a + 1, b + 1, m, k, '<button ' + act('listen', a, b) + '>Play range</button>']))
}
$('findRegions').onclick = findRuns;
$('wholeLab').onclick = () => $('entire').click();
$('regionsCsv').onclick = () => {
    findRuns();
    csv('regions', ['type', 'start', 'end', 'motif', 'copies'], regionsList.map(([a, b, m, k]) => [val('regionType'), a + 1, b + 1, m, k]))
};
$('globins').onclick = () => {
    pick(0);
    chooseBio(4);
    tab(8, true)
};
$('testRepeat').onclick = () => {
    let s = sampleTrial(7, 0, 1);
    $('type').value = 'Protein';
    load('>Repeat demonstration\n' + s[0], 'Tandem repeat · synthetic');
    chooseBio(0);
    $('regionType').selectedIndex = 0;
    findRuns()
};
$('testBlock').onclick = () => {
    let s = sampleTrial(22, 1, 2);
    $('type').value = 'Protein';
    load(s.map((x, i) => '>Member ' + (i + 1) + '\n' + x).join('\n'), 'Conserved block · synthetic');
    chooseBio(3);
    $('regionType').selectedIndex = 1;
    findRuns()
};

function sampleTrial(seed, task, quarter) {
    let rng = () => rnd(++seed * 3323),
        letter = () => GESletters[Math.floor(rng() * 20)],
        motif = Array.from({
            length: 4
        }, letter),
        base = Array.from({
            length: 16
        }, letter);
    return Array.from({
        length: task ? 5 : 1
    }, () => Array.from({
        length: 64
    }, (_, i) => Math.floor(i / 16) === quarter ? task ? base[i % 16] : motif[i % 4] : letter()).join(''))
}
document.body.insertAdjacentHTML('beforeend', '<dialog id="studyBox"><div class="row"><span class="badge" id="trialNum"></span><button class="push" id="endStudy">End session</button></div><h2 id="trialTitle"></h2><p id="trialPrompt"></p><div id="trialView"></div><div class="row" id="responses"></div><p id="trialStatus" aria-live="polite"></p><button id="trialNext" class="primary">Begin</button></dialog>');
let set = [],
    trialIndex = 0,
    trialBus = null,
    trialTime = 0,
    trialReplay = 0,
    trialSeed = 0,
    trialSample, trialInterval, trialSession = 0;

function endTrial() {
    clearInterval(trialInterval);
    if (trialBus) {
        trialBus.vol.disconnect();
        trialBus = null
    }
}

function results() {
    $('trialResult').innerHTML = studyLog.length ? table(['Presentation', 'Correct', 'Mean time'], ['Visual', 'Audio', 'Combined'].map(m => {
        let a = studyLog.filter(x => x[4] === m);
        return [m, a.filter(x => x[7]).length + ' / ' + a.length, a.length ? (a.reduce((s, x) => s + x[8], 0) / a.length).toFixed(2) + ' s' : 'NA']
    })) : '<p>No completed trials.</p>'
}

function trialIntro() {
    endTrial();
    trialReplay = 0;
    $('trialView').innerHTML = '';
    $('responses').innerHTML = '';
    $('trialStatus').textContent = '';
    $('trialNext').hidden = false;
    if (trialIndex >= 6) {
        $('studyBox').close();
        results();
        tell('Six trials completed. Export the results below.');
        return
    }
    let {
        task,
        mode
    } = set[trialIndex];
    $('trialNum').textContent = 'TRIAL ' + (trialIndex + 1) + ' / 6 · ' + mode;
    $('trialTitle').textContent = task ? 'Find the conserved block' : 'Find the repeated motif';
    $('trialPrompt').textContent = 'Choose A, B, C or D. ' + (task ? 'One quarter has five identical rows. With sound, that section has a constant low pitch.' : 'One quarter repeats a four-letter pattern four times. Listen for a recurring phrase or look for the repeated letters.') + ' The four quarters are shown in order. The clock starts when you begin. Numbers and letters A to D are keyboard shortcuts.';
    $('trialNext').textContent = 'Begin';
    $('trialNext').focus()
}

function answerTrial(q) {
    if (!trialTime) return;
    let {
        task,
        mode,
        answer,
        seed
    } = set[trialIndex], sec = (performance.now() - trialTime) / 1000;
    trialTime = 0;
    endTrial();
    studyLog.push([trialSession, trialSeed, trialIndex + 1, task ? 'Conservation' : 'Repeat', mode, 'ABCD' [answer], 'ABCD' [q], +(q === answer), +sec.toFixed(3), trialReplay, seed, trialSample.join('|')]);
    trialIndex++;
    trialIntro()
}
async function showTrial(replay = false) {
    let {
        task,
        mode,
        answer,
        seed
    } = set[trialIndex];
    endTrial();
    let s = trialSample = sampleTrial(seed, task, answer);
    if (mode !== 'Visual') {
        await audio();
        if (!$('studyBox').open) return
    }
    $('trialView').innerHTML = s.map(r => '<div class="quarters">' + [0, 1, 2, 3].map(i => '<div>' + (mode === 'Audio' ? '••••' : r.slice(i * 16, i * 16 + 16)) + '</div>').join('') + '</div>').join('');
    $('responses').innerHTML = [0, 1, 2, 3].map(i => '<button ' + act('answer', i) + '>' + 'ABCD' [i] + '</button>').join('');
    $('trialNext').hidden = mode === 'Visual';
    $('trialNext').textContent = 'Replay';
    if (!replay) trialTime = performance.now();
    else trialReplay++;
    if (mode !== 'Visual') {
        let o = trialBus = routing(ctx, true, true);
        o.hp.frequency.value = 0;
        o.lp.frequency.value = ctx.sampleRate / 2;
        let t = ctx.currentTime + .09;
        let h = Array.from({
                length: 64
            }, (_, i) => {
                let a = {};
                for (let row of s) a[row[i]] = (a[row[i]] || 0) + 1;
                return entropy(Object.values(a))
            }),
            mu = h.reduce((a, b) => a + b) / 64,
            sd = Math.sqrt(h.reduce((a, b) => a + (b - mu) ** 2, 0) / 63);
        for (let i = 0; i < 64; i++) {
            let p = task ? Math.floor(60 + 10 * (h[i] - mu) / (sd || 1)) : gesNotes[GESletters.indexOf(s[0][i])];
            sound(o, {
                sound: task ? 'Saw' : 'Sine',
                p,
                l: .13,
                v: .8,
                pan: 0
            }, t + i / 6)
        }
        trialInterval = setInterval(() => {
            let q = Math.floor((ctx.currentTime - t) * 6 / 16);
            document.querySelectorAll('.quarters').forEach(row => Array.from(row.children).forEach((el, i) => el.classList.toggle('on', i === q)));
            $('trialStatus').textContent = q >= 4 ? 'Playback complete' : q < 0 ? '' : 'Playing ' + 'ABCD' [q];
            if (q >= 4) clearInterval(trialInterval)
        }, 45)
    }
}
$('trialNext').onclick = () => showTrial(!!trialTime);
$('studyBox').onkeydown = e => {
    e.stopPropagation();
    let q = 'abcd'.indexOf(e.key.toLowerCase());
    if (q < 0 && /^[1234]$/.test(e.key)) q = +e.key - 1;
    if (q >= 0 && !e.repeat) answerTrial(q)
};
$('beginStudy').onclick = () => {
    silence();
    if (num('volume') === 0) return tell('Raise the volume before starting.');
    trialSeed = Math.floor(num('trialSeed') || 47);
    trialSession = Date.now();
    trialIndex = 0;
    set = Array.from({
        length: 6
    }, (_, i) => ({
        task: i % 2,
        mode: ['Visual', 'Audio', 'Combined'][i >> 1],
        answer: Math.floor(4 * rnd(trialSeed * 37 + i * 123)),
        // One trial draws up to about 270 numbers from its seed on, so the seeds stand further apart.
        seed: trialSeed * 6007 + i * 1001,
        order: rnd(trialSeed * 781 + i * 7)
    })).sort((a, b) => a.order - b.order);
    $('studyBox').showModal();
    trialIntro()
};
$('endStudy').onclick = () => $('studyBox').close();
$('studyBox').onclose = () => {
    endTrial();
    trialTime = 0;
    results()
};
$('trialCsv').onclick = () => csv('listening-study', ['session', 'seed', 'trial', 'task', 'presentation', 'target', 'response', 'correct', 'seconds', 'replays', 'sample_seed', 'stimulus_rows'], studyLog);
$('resetTrials').onclick = () => {
    if (!studyLog.length || confirm('Clear all trial results in this tab?')) {
        studyLog = [];
        results()
    }
};
results();


$('mode').onchange = () => {
    let id = bioID();
    if (id < 0) return refresh();
    if (kind !== 'Protein' && id !== 3) {
        $('mode').value = 'Direct';
        refresh();
        tell(proteinTip);
        return
    }
    chooseBio(id);
    tab(8, true)
};
