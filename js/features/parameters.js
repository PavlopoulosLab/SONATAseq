'use strict';
// Lists every parameter that shapes the sound, and which of them the current listening mode uses.
// Shown whenever something plays, and written into session files.
const now = () => {
    const mode = val('mode'),
        bio = bioID(),
        arranged = mode === 'Arranged',
        codons = mode === 'Codons',
        letters = ['Arranged', 'Direct', 'Differences', 'Consensus', 'Imported SNVs'].includes(mode);
    return {
        mode, bio, arranged, codons, letters,
        plain: bio < 0,
        shaped: ROW_MODES.includes(mode) && shapes.some(Boolean),
        known: ROW_MODES.includes(mode) && known.some(Boolean),
        residues: codons || letters && kind === 'Protein' && mode !== 'Imported SNVs',
        rests: num('random') > 0,
        drums: arranged || codons || rows.some(r => r.sound === 'Drums')
    }
};
const always = () => true,
    unit = u => v => v + ' ' + u,
    percent = v => v + '%';
// Group, control, label, how to write the value, and when it matters.
const PARAMETERS = [
    ['Timing', 'tempo', 'Tempo', unit('BPM'), m => m.plain],
    ['Timing', 'bioSpeed', 'Columns per second', null, m => !m.plain],
    ['Timing', 'meter', 'Beats per bar', null, m => m.plain],
    ['Timing', 'step', 'One column lasts', null, m => m.plain],
    ['Timing', 'swing', 'Swing', percent, always],
    ['Timing', 'human', 'Timing variation', unit('ms'), always],
    ['Timing', 'phrase', 'Phrase', unit('bars'), always],
    ['Timing', 'breath', 'Rest at phrase end', unit('columns'), always],
    ['Timing', 'drop', 'Silent bar every', v => +v ? v + ' bars' : 'Never', always],
    ['Timing', 'random', 'Chance of rest', percent, always],
    ['Timing', 'mask', 'Play on', null, always],
    ['Timing', 'custom', 'Custom pattern', null, () => val('mask') === 'Custom pattern'],
    ['Timing', 'stops', 'Manual stops', v => v || 'None', always],
    ['Timing', 'seed', 'Variation number', null, m => m.arranged || m.rests || num('human') > 0],
    ['Timing', 'sustain', 'Note length', percent, m => m.plain],
    ['Notes', 'key', 'Home note', null, m => m.letters || m.codons],
    ['Notes', 'refTone', 'Reference tone', null, m => !m.arranged],
    ['Notes', 'codonUse', 'Codon usage', null, m => m.codons],
    ['Notes', 'scale', 'Pitch palette', null, m => m.letters || m.codons],
    ['Notes', 'mapBy', 'Order notes by', null, m => m.letters],
    ['Notes', 'bright', 'Brightness follows', null, m => m.residues],
    ['Notes', 'charge', 'Charged residues', null, m => m.residues],
    ['Notes', 'rough', 'Uncertain letters', null, m => (m.letters && m.mode !== 'Imported SNVs' || m.bio >= 0 && m.bio !== 3) && Object.keys(counts).some(x => SS.uncertain(x, kind))],
    ['Notes', 'shapeLoud', 'Loudness follows', null, m => m.shaped],
    ['Notes', 'shapeRough', 'Roughness follows', null, m => m.shaped],
    ['Notes', 'shapeFar', 'Full effect at', unit('Å'), m => m.shaped && [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2])],
    ['Notes', 'shapeFit', 'Structure positions', null, m => m.shaped && [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2])],
    ['Notes', 'domainLoud', 'Letters in domains', null, m => m.known],
    ['Notes', 'effectRough', 'Roughness from predictions', null, m => m.known && known[knownRow()].effects],
    ['Filters and effects', 'markAt', 'Bell rings at', null, () => known.some(Boolean)],
    ['Notes', 'frame', 'Codon reading frame', null, m => m.codons],
    ['Notes', 'frameStop', 'After a stop codon', null, m => m.codons],
    ['Notes', 'frameVoices', 'Instruments of the frames', null, m => m.codons],
    ['Notes', 'shapePitch', 'Pitch of structures', null, m => m.shaped],
    ['Notes', 'foldRhythm', 'Rhythm of the fold', null, m => m.known],
    ['Notes', 'consLoud', 'Loudness of columns', null, m => ROW_MODES.includes(m.mode) && rows.length > 1],
    ['Notes', 'oct', 'Overall pitch', unit('octaves'), m => m.plain],
    ['Notes', 'polarity', 'Pitch direction', null, m => !m.plain],
    ['Notes', 'stretch', 'Pitch spacing', percent, m => !m.plain],
    ['Notes', 'bioTone', 'Mapping tone', null, m => !m.plain && m.bio !== 2],
    ['Notes', 'groups', 'Letter groups', null, m => m.bio === 1 || m.bio === 2],
    ['Notes', 'gapRule', 'Gap rule', null, m => m.bio === 3],
    ['Band', 'beat', 'Rhythm', null, m => m.arranged],
    ['Band', 'prog', 'Chord journey', null, m => m.arranged],
    ['Band', 'form', 'Band entrance', null, m => m.arranged],
    ['Band', 'density', 'Row activity', percent, m => m.arranged],
    ['Band', 'back0', 'Chord level', null, m => m.arranged],
    ['Band', 'sound0', 'Chord sound', null, m => m.arranged],
    ['Band', 'back1', 'Bass level', null, m => m.arranged],
    ['Band', 'sound1', 'Bass sound', null, m => m.arranged],
    ['Band', 'back2', 'Drum level', null, m => m.arranged],
    ['Band', 'sound2', 'Drum sound', null, m => m.drums],
    ['Filters and effects', 'rare', 'Minimum abundance', percent, m => m.plain],
    ['Filters and effects', 'common', 'Maximum abundance', percent, m => m.plain],
    ['Filters and effects', 'site', 'Column selection', null, always],
    ['Filters and effects', 'lcMode', 'Low complexity', null, always],
    ['Filters and effects', 'win', 'Low complexity window', unit('residues'), () => val('lcMode') !== 'Highlight'],
    ['Filters and effects', 'threshold', 'Low complexity cutoff', unit('bits'), () => val('lcMode') !== 'Highlight'],
    ['Filters and effects', 'accent', 'SNV bell level', null, always],
    ['Filters and effects', 'fxReverb', 'Reverb', percent, always],
    ['Filters and effects', 'fxRoom', 'Reverb space', null, () => num('fxReverb') > 0],
    ['Filters and effects', 'fxEcho', 'Echo', percent, always],
    ['Filters and effects', 'fxEchoTime', 'Echo every', null, () => num('fxEcho') > 0],
    ['Filters and effects', 'fxRepeats', 'Echo repeats', percent, () => num('fxEcho') > 0],
    ['Filters and effects', 'fxChorus', 'Chorus', percent, always],
    ['Filters and effects', 'fxDrive', 'Warmth', percent, always],
    ['Filters and effects', 'fxBass', 'Bass', unit('dB'), always],
    ['Filters and effects', 'fxTreble', 'Treble', unit('dB'), always],
    ['Filters and effects', 'fadeIn', 'Fade in', unit('s'), always],
    ['Filters and effects', 'fadeOut', 'Fade out', unit('s'), always],
    ['Filters and effects', 'bypass', 'Audio filter', () => $('bypass').checked ? 'Off' : 'On', always],
    ['Filters and effects', 'lo', 'Lower limit', unit('Hz'), () => !$('bypass').checked],
    ['Filters and effects', 'hi', 'Upper limit', unit('Hz'), () => !$('bypass').checked],
    ['Filters and effects', 'volume', 'Volume', percent, always],
    // The band strips of the mixing desk, where they are not at rest.
    ...PLAYERS.flatMap((name, i) => ['high', 'low', 'echo', 'reverb', 'pan', 'mute', 'solo'].map(k => {
        const id = bandId(k, i), switched = ['mute', 'solo'].includes(k);
        return ['Band', id, name + ' ' + k, switched ? () => 'On' : v => stripText(k, +v), m => m.arranged && (switched ? $(id).checked : num(id) !== BAND_REST[id])]
    }))
].map(([group, id, label, write, uses]) => ({ group, id, label, write: write ?? (v => v), uses }));

const valueOf = p => String(p.write(val(p.id)));
const unusedParameters = () => {
    const m = now();
    return PARAMETERS.filter(p => !p.uses(m) && !(p.id in BAND_REST))
};

function rowText(r) {
    return r.sound + (r.octave ? ', octave ' + (r.octave > 0 ? '+' : '') + r.octave : '') + (val('mode') === 'Arranged' ? ', ' + r.role : '') + ', level ' + r.level + ', pan ' + r.pan + Object.keys(TONE).filter(k => r[k]).map(k => ', ' + k + ' ' + stripText(k, r[k])).join('')
}

// { group: { label: value } } for everything the current sound depends on.
function usedParameters() {
    const m = now(),
        used = {
            Sequence: {
                Name: label,
                Alphabet: kind,
                Sequences: String(rows.length),
                Columns: A + 1 + ' to ' + (B + 1) + ' of ' + L,
                'Reference row': rows[num('ref')]?.name ?? ''
            },
            Listening: { Mode: m.mode, ...m.arranged ? { Style: val('style') } : {}, Notes: events().length.toLocaleString('en'), ...editedNotes() ? { 'Edited notes': editedNotes() } : {}, Length: (plan.length * timing().dt).toFixed(1) + ' s' }
        };
    for (const p of PARAMETERS)
        if (p.uses(m)) (used[p.group] ??= {})[p.label] = valueOf(p);
    if (m.letters) (used.Notes ??= {})['Note map'] = Object.entries(map).map(([x, n]) => x + ' ' + (n < 0 ? 'rest' : pitch(n))).join(', ');
    // Mappings I to IV play one line and leave the mixer out. Column modes use the first row that sounds.
    if (m.plain || m.bio === 4) {
        let heard = rows.filter(r => isHeard(r));
        if (['Consensus', 'Entropy', 'Imported SNVs'].includes(m.mode)) heard = heard.slice(0, 1);
        used.Instruments = Object.fromEntries(rows.map((r, i) => [i + 1 + ' ' + r.name, heard.includes(r) ? m.plain ? rowText(r) : 'Sounding' : 'Silent']))
    }
    return used
}

const list = entries => '<dl>' + Object.entries(entries).map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>';

function renderUsed() {
    const idle = unusedParameters();
    $('usedNow').textContent = label + ', ' + val('mode');
    $('usedBody').innerHTML = Object.entries(usedParameters()).map(([group, entries]) => '<h3>' + group + '</h3>' + list(entries)).join('') +
        '<h3>Set, but not used in this mode</h3>' + list(Object.fromEntries(idle.map(p => [p.label, valueOf(p)])))
}

function showUsed() {
    $('used').hidden = false;
    renderUsed()
}
const playThenShow = play;
play = async function() {
    if (plan.length) showUsed();
    await playThenShow()
};
const auditionThenShow = audition;
audition = async function(x) {
    await auditionThenShow(x);
    if (map[x] < 0) return;
    $('used').hidden = false;
    $('usedNow').textContent = 'Single note';
    $('usedBody').innerHTML = list({ Letter: x, Pitch: pitch(map[x]) + ', ' + hz(map[x]).toFixed(1) + ' Hz', Instrument: 'Piano', Length: '0.45 s', 'Brightness follows': val('bright') })
};
deskChanged = () => {
    if (!$('used').hidden) renderUsed()
};
const refreshThenList = refresh;
refresh = function() {
    refreshThenList();
    if (!$('used').hidden) renderUsed()
};
// The panel sits in the bar at the bottom. The page keeps that much room free, so nothing is hidden behind it.
if (globalThis.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--bar', $('bar').offsetHeight + 'px')).observe($('bar'));
