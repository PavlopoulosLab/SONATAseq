'use strict';
// Helpers, scales, styles and the settings panels.
let readings = null;
const $ = id => document.getElementById(id),
    esc = s => String(s).replace(/[&<>"']/g, x => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    } [x])),
    clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
    pct = x => (x * 100).toFixed(1) + '%',
    hz = n => 440 * 2 ** ((n - 69) / 12),
    names = 'C C# D D# E F F# G G# A A# B'.split(' '),
    pitch = n => names[n % 12] + (Math.floor(n / 12) - 1),
    num = id => +val(id),
    // While `readings` is a map, each control is read once. A plan of many notes asks for the same few again and again.
    val = id => {
        if (!readings) return $(id).value;
        if (!readings.has(id)) readings.set(id, $(id).value);
        return readings.get(id)
    },
    // How the alignment looks in the musician view: the letters in their colors, in the order they came. The menus keep what a scientist chose.
    PLAIN_LOOK = { palette: 'Letters', shade: 'Everywhere', letters: 'All letters', rowOrder: 'As loaded', overviewAs: 'Whole alignment', logo: false, summary: false },
    look = id => view === 'music' ? PLAIN_LOOK[id] : typeof PLAIN_LOOK[id] === 'boolean' ? $(id).checked : val(id),
    opts = a => a.map(x => '<option>' + esc(x) + '</option>').join(''),
    gap = x => '-.*'.includes(x);
let toast;

// Buttons built from text name their action here instead of carrying code, so the page can forbid
// scripts inside markup. Only these actions work, followed by plain numbers or a letter.
const ACTIONS = {
    // The heading of a section: a second press folds it.
    tab: i => {
        if (i === page && !$('p' + i).hidden) {
            $('p' + i).hidden = true;
            return tabButtons[i].setAttribute('aria-expanded', 'false')
        }
        tab(i);
        reachPanel()
    },
    open: i => tab(i, true),
    seek: i => seek(i),
    show: i => {
        seek(i);
        $('aligncard').scrollIntoView({ block: 'nearest' })
    },
    pick: i => pick(i),
    preset: i => preset(i),
    band: i => band(i),
    beat: i => toggleBeat(i),
    hear: x => audition(x),
    method: i => chooseBio(i),
    listen: (a, b) => listenAt(a, b),
    unmark: i => {
        marks.splice(i, 1);
        lab()
    },
    answer: i => answerTrial(i),
    compareRows: () => {
        preset(13);
        $('same').click();
        resetCuts()
    },
    differences: () => {
        preset(14);
        resetCuts();
        hearIt()
    }
};
const act = (...words) => 'data-do="' + words.join(' ') + '"';
document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-do]');
    if (!b) return;
    const [name, ...rest] = b.dataset.do.split(' ');
    if (Object.hasOwn(ACTIONS, name)) ACTIONS[name](...rest.map(x => /^\d+$/.test(x) ? +x : x))
});
document.addEventListener('change', e => {
    const { edit: place, note } = e.target.dataset ?? {};
    if (place) {
        const [i, k] = place.split(' ');
        edit(+i, k, e.target)
    } else if (note) {
        map[note] = +e.target.value;
        refresh()
    }
});

function tell(s) {
    $('notice').textContent = s;
    clearTimeout(toast);
    toast = setTimeout(() => $('notice').textContent = '', 4700)
}
// The sections of the panel. Links and saved work name them by these numbers, so a number keeps its meaning for good:
// what was one panel once and has sections of its own now still opens at its old number.
const pages = ['Key and harmony', 'Mixer', 'Rhythm and rests', 'Effects', 'Statistics', 'Note map', 'Sound and video', 'Guide', 'Molecular properties', 'Compare two sequences',
    'Protein structures', 'Style and tempo', 'Protein annotations', 'Repeats and melody', 'Note editor', 'Open sequences', 'Rows you hear', 'Range and search', 'Conserved stretches and tree',
    'Variants', 'Find the best notes', 'From a tune to a sequence', 'Letter groups', 'Which notes sound', 'Find regions', 'Listening studies', 'Sheet music and MIDI', 'Figures', 'Tables and sequences', 'Findings from the Explorer'];
// The menu: a word, the name of its color, its icon on a 20 by 20 grid, and its sections.
const MENU = [
        ['Sequences', 'open', 'M5 2c0 6 10 6 10 12 0 1.5-.5 3-1.5 4M15 2c0 6-10 6-10 12 0 1.5.5 3 1.5 4M7 5h6M7.5 13h5', [15, 29, 16, 17, 18, 19]],
        ['Sound', 'shape', 'M5 3v14M10 3v14M15 3v14M3 12h4M8 7h4M13 13h4', [11, 0, 2, 1, 3]],
        ['Notes', 'notes', 'M7 15a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0V5l10-2v10a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0', [20, 5, 14, 21, 22, 23]],
        ['Analyze', 'analyze', 'M4 17v-6M10 17V4M16 17V8M2 17h16', [4, 13, 9, 12, 10, 24, 8, 25]],
        ['Export', 'save', 'M10 3v10M6 9l4 4 4-4M4 17h12', [6, 26, 27, 28]]
    ],
    // Sections that only one of the two views has. The musician view leaves the biology out, and the scientist view what only shapes the music.
    MUSIC_ONLY = [0, 2, 3, 14, 21, 26],
    SCIENCE_ONLY = [4, 8, 9, 10, 12, 18, 19, 22, 23, 24, 25, 27, 28, 29];
// Every section is a heading that opens it, and its body, which has the number for an id.
const tabButtons = [];
$('panes').replaceChildren(...MENU.flatMap(m => m[3]).map(i => {
    const part = document.createElement('div'),
        head = document.createElement('h3'),
        name = tabButtons[i] = document.createElement('button'),
        body = $('p' + i) ?? document.createElement('div');
    part.className = 'part';
    name.dataset.do = 'tab ' + i;
    name.setAttribute('aria-controls', 'p' + i);
    name.textContent = pages[i];
    body.id = 'p' + i;
    head.append(name);
    part.append(head, body);
    return part
}));
const partOf = i => tabButtons[i].parentElement.parentElement;
const menuOf = i => MENU.findIndex(m => m[3].includes(i));
let page = 0;

// The panel holds the sections of one menu word, as far as the view has them.
function showParts() {
    tabButtons.forEach((_, j) => partOf(j).hidden = menuOf(j) !== menuOf(page) || !VIEW_TABS[view].includes(j))
}
function tab(i, scroll = false) {
    page = i;
    showParts();
    tabButtons.forEach((b, j) => {
        $('p' + j).hidden = j !== i;
        b.setAttribute('aria-expanded', String(i === j))
    });
    if (i === 8) lab();
    if (i === 3) spectrum();
    if (i === 4) analysis();
    if (scroll) reachPanel()
}
const scales = {
    'Major pentatonic': [0, 2, 4, 7, 9],
    'Minor pentatonic': [0, 3, 5, 7, 10],
    Major: [0, 2, 4, 5, 7, 9, 11],
    Minor: [0, 2, 3, 5, 7, 8, 10],
    Dorian: [0, 2, 3, 5, 7, 9, 10],
    Mixolydian: [0, 2, 4, 5, 7, 9, 10],
    Blues: [0, 3, 5, 6, 7, 10],
    'Harmonic minor': [0, 2, 3, 5, 7, 8, 11],
    Lydian: [0, 2, 4, 6, 7, 9, 11],
    Phrygian: [0, 1, 3, 5, 7, 8, 10],
    'Whole tone': [0, 2, 4, 6, 8, 10],
    Chromatic: Array.from({
        length: 12
    }, (_, i) => i)
};
// How often a reference tone sounds: the number of columns between two of them, or 0 for none.
const REF_EVERY = { Nothing: 0, 'Every bar': -1, 'Every 4 columns': 4, 'Every column': 1 },
    voices = {
        'Piano': 0,
        Rhodes: 4,
        Guitar: 24,
        'Clean guitar': 27,
        Harp: 46,
        Bass: 33,
        'Deep bass': 38,
        Violin: 40,
        Cello: 42,
        Flute: 73,
        Clarinet: 71,
        Brass: 61,
        Sax: 65,
        Marimba: 12,
        Xylophone: 13,
        Kalimba: 108,
        'Music box': 10,
        Bells: 14,
        Organ: 16,
        Choir: 52,
        Pad: 89,
        Synth: 80,
        'Steel pan': 114,
        Vibraphone: 11,
        Drums: 0
    },
    instruments = Object.keys(voices);
const styles = [
    ['Island sunset', 'Reggae', 80, 'C', 'Major pentatonic', '1564', 'Steel pan|Clean guitar|Organ|Bass|Flute|Marimba', 'A relaxed offbeat guitar, warm bass and a drum accent on beat three.'],
    ['Quiet orbit', 'Ambient', 65, 'D', 'Minor pentatonic', '1645', 'Harp|Flute|Pad|Cello|Bells|Choir', 'Slow, spacious phrases. Good for hearing long conserved stretches.'],
    ['After hours', 'Swing', 104, 'F', 'Dorian', '2511', 'Rhodes|Sax|Vibraphone|Bass|Clarinet|Piano', 'A swinging trio with short answers from the saxophone.'],
    ['Glass garden', 'Minimal', 102, 'G', 'Major pentatonic', '1451', 'Marimba|Kalimba|Harp|Cello|Flute|Music box', 'Clear wooden attacks make repeated letters easy to follow.'],
    ['Café azul', 'Bossa', 114, 'D', 'Major', '1625', 'Guitar|Flute|Rhodes|Bass|Sax|Vibraphone', 'Soft syncopation over an alternating bass pattern.'],
    ['Northern lights', 'Waltz', 92, 'A', 'Minor', '1645', 'Piano|Violin|Harp|Cello|Flute|Choir', 'Three beats to a bar, with strings answering the piano.'],
    ['Night drive', 'House', 122, 'F#', 'Minor pentatonic', '1645', 'Synth|Bells|Pad|Deep bass|Rhodes|Clean guitar', 'Steady kick, pulsing bass and bright electronic replies.'],
    ['Dusty tape', 'Lo-fi', 76, 'E', 'Minor pentatonic', '1465', 'Rhodes|Vibraphone|Guitar|Bass|Flute|Kalimba', 'Soft drums, a loose beat and rounded electric piano.'],
    ['Six at sea', '6/8', 88, 'G', 'Mixolydian', '1541', 'Flute|Harp|Guitar|Cello|Violin|Bells', 'A rolling six with two main accents in each bar.'],
    ['Odd footsteps', '7/8', 106, 'D', 'Dorian', '1415', 'Clarinet|Marimba|Piano|Bass|Flute|Kalimba', 'A seven-step pattern grouped 2 + 2 + 3.'],
    ['Blue room', 'Blues', 96, 'A', 'Blues', '111144115451', 'Clean guitar|Organ|Piano|Bass|Sax|Brass', 'A twelve-bar blues progression with a loping shuffle.'],
    ['First light', 'Pop', 110, 'C', 'Major', '1564', 'Piano|Clean guitar|Pad|Bass|Bells|Violin', 'A familiar four-chord loop with a clear chorus.'],
    ['Chamber voices', 'Chamber', 84, 'E', 'Harmonic minor', '1451', 'Violin|Flute|Harp|Cello|Clarinet|Choir', 'A small acoustic group without a drum kit.'],
    ['Pulse study', 'Straight', 90, 'C', 'Chromatic', '1111', 'Piano|Marimba|Flute|Vibraphone|Guitar|Rhodes', 'Direct letter mapping with no backing band. Compare rows or isolate a sequence.'],
    ['Spot differences', 'Straight', 84, 'C', 'Major pentatonic', '1111', 'Marimba|Bells|Guitar|Flute|Piano|Rhodes', 'Only letters different from the selected reference trigger notes.']
];
// The menu says what each style is. Its value stays the name, which links and sessions carry.
const MOODS = { Ambient: 'calm ambient', House: 'dance, house', Swing: 'jazz, swing' };
$('style').innerHTML = styles.map(([name, genre, bpm]) => '<option value="' + esc(name) + '">' + esc(name + ' (' + (MOODS[genre] ?? genre.toLowerCase()) + ', ' + bpm + ' BPM)') + '</option>').join('');

function field(id, title, a, v, help = '') {
    return '<label><span>' + title + (Array.isArray(a) && typeof a[0] === 'number' ? '<output id="' + id + 'Out">' + v + '</output>' : '') + '</span>' + (typeof a[0] === 'number' ? '<input id="' + id + '" type="range" min="' + a[0] + '" max="' + a[1] + '" step="' + (a[2] || 1) + '" value="' + v + '">' : '<select id="' + id + '">' + opts(a) + '</select>') + (help ? '<small>' + help + '</small>' : '') + '</label>'
}
const fields = (...a) => '<div class="fields">' + a.join('') + '</div>',
    // A section of one card needs no second heading.
    card = (title, body) => '<section class="card">' + (title && '<h4>' + title + '</h4>') + body + '</section>',
    button = (id, t) => '<button id="' + id + '">' + t + '</button>';
$('p0').innerHTML = card('', fields(field('key', 'Home note', names), field('scale', 'Pitch palette', Object.keys(scales)), field('oct', 'Overall pitch · octaves', [-2, 2], 0), field('prog', 'Chord journey', ['Familiar pop', 'Reflective', 'Jazz turnaround', 'Simple return', 'Bossa cycle', 'Two chords', 'Twelve-bar blues', 'Drone', 'Resolve']), field('form', 'Band entrance', ['Build & resolve', 'Full ensemble', 'Trade phrases', 'Rows only']), field('sustain', 'Note length · %', [10, 180], 82, 'Short is crisp, long blends.'), field('density', 'Row activity · %', [0, 100], 82), field('seed', 'Variation number', [1, 999], 18, 'Same settings reproduce the same notes.')) + '<p id="musicHelp"></p>');
$('p2').innerHTML = card('Pulse and phrasing', fields(field('beat', 'Rhythm', Array.from(new Set(styles.map(x => x[1])))), field('meter', 'Beats per bar', ['4/4', '3/4', '6/8', '5/4', '7/8', '2/4', '9/8', '12/8']), field('step', 'One column lasts', ['Half note', 'Quarter note', 'Eighth note', 'Sixteenth note', 'Eighth triplet']), field('swing', 'Swing · %', [0, 65], 0, 'Delays alternate columns.'), field('human', 'Timing variation · ms', [0, 32], 5), field('phrase', 'Phrase · bars', [1, 16], 4), field('breath', 'Rest at phrase end · columns', [0, 8], 1), field('drop', 'Silent bar every', [0, 16], 0, 'Zero disables breaks.'), field('random', 'Chance of rest · %', [0, 90], 0), field('mask', 'Play on', ['Every column', 'Every other', 'Offbeats', 'First of three', '3 + 3 + 2', 'Custom pattern'])), '<p></p>') + card('Write your own stops', '<p>For a custom pattern use x to play, ! to accent and . to rest. The pattern repeats from the range start. Manual stops silence all new notes at absolute alignment columns. Echoes can ring out.</p><div class="fields"><label>Custom pattern<input id="custom" value="!x.x!xx."></label><label>Manual stops<input id="stops" placeholder="4, 8, 15-18"></label></div><div id="pattern" class="row"></div><p id="patternHint"></p>');
$('p3').innerHTML = card('Listen through a frequency window', '<p>Drag the two lines to remove low rumble or soften bright notes. The shaded areas are attenuated gradually. The waveform and spectrum show the filtered mix during playback.</p><div class="row">' + ['Full range', 'Bass', 'Midrange', 'Treble', 'Voice range'].map((s, i) => '<button ' + act('band', i) + '>' + s + '</button>').join('') + '<label><input id="bypass" type="checkbox" checked> Bypass audio filter</label></div><canvas id="spectrum" height="185"></canvas><div class="row compact"><label>Lower Hz<input id="lo" type="number" min="20" max="19999" value="65"></label><label>Upper Hz<input id="hi" type="number" min="21" max="20000" value="9000"></label><span id="peak" class="mono"></span></div><h5>Waveform</h5><canvas id="wave" height="86"></canvas><h5>Spectrogram</h5><p>Time runs to the right. Higher frequencies are at the top. Brighter colors mean stronger sound.</p><canvas style="background:#09121e" id="gram" width="1000" height="160"></canvas>');
$('p23').innerHTML = card('', fields(field('rare', 'Minimum abundance · %', [0, 100, .1], 0), field('common', 'Maximum abundance · %', [0, 100, .1], 100), field('lcMode', 'Low complexity', ['Highlight', 'Mute regions', 'Only regions', 'Soften regions']), field('site', 'Column selection', ['All', 'Variable', 'Conserved', 'With gaps', 'SNV']), field('consLoud', 'Loudness follows', ['Nothing', 'Conservation'], 0, 'The more rows agree, the louder. Helps you hear conserved stretches.')) + '<p>Abundance is calculated over all non-gap letters in the full alignment. These filters leave the original data intact. Use Direct mode to hear filtered residues without a band.</p>');
$('p4').innerHTML = card('Sequence periodicity', '<p>Selected range of the ungapped reference. This spectrum is independent of audio, pitch mapping and tempo.</p><canvas id="fft" height="180"></canvas><div id="peaks"></div><p>Summed power of centered binary letter indicators, divided by sequence length squared. Zero padded to the next power of two. DC omitted. The largest peaks may be harmonics or composition effects. No significance test is implied.</p>') + card('Low complexity along the reference', fields(field('win', 'Window · residues', [3, 101, 2], 15), field('threshold', 'Maximum entropy · bits', [0, 4.5, .05], 1.2)) + '<p>Orange marks centers of complete ungapped windows with Shannon entropy at or below your cutoff. This is a simple composition screen, not SEG or DUST. Column entropy instead measures diversity across rows.</p><div id="regions"></div>') + card('Letter abundance & mapped pitch', '<p>How often each letter occurs in the full alignment, and the note it has in the map.</p><details id="freqBox" class="fold"><summary>Show the table, one line for each letter</summary><div id="freq"></div></details>') + card('Pairwise identity', '<p>Exact matches divided by columns containing a letter in both rows. Ambiguous symbols match literally. Full alignment.</p><div id="pairs" class="scroll"></div>') + card('Column measurements', '<p>Full alignment. Column entropy and consensus proportion exclude missing symbols. A fully conserved site has identical letters and no gaps. A variable site has at least two distinct letters.</p><details id="columnsBox" class="fold"><summary>Show the table, one line for each column</summary><div id="columns" class="scroll"></div></details>');
$('p5').innerHTML = card('Letter to note mapping', '<p>Direct mode plays these notes, plus octave offsets. Click a letter to hear its note, or change it. Changing key, palette<span class="science-only">, letter order</span> or style fills the map again.</p>' + fields(field('mapBy', 'Order notes by', Object.keys(SS.NOTE_ORDERS.Protein)), '<div id="proteinSound">' + field('bright', 'Brightness follows', ['Nothing', 'Residue size'], 0, 'Larger amino acids sound brighter. MIDI does not carry this.') + '</div>', '<div id="chargeSound">' + field('charge', 'Charged residues', ['Same as others', 'Louder'], 0, 'D, E, K and R.') + '</div>', '<div>' + field('rough', 'Uncertain letters', ['Rough tone', 'Ignore'], 0, 'X, B, Z and J in proteins. N, R, Y and the like in DNA and RNA.') + '<p class="hint" id="roughNote"></p></div>', field('refTone', 'Reference tone', Object.keys(REF_EVERY), 0, 'A steady low note on the home note of the key, every bar or oftener, to judge the letters against. Listeners place pitches more accurately when a reference is given. The arranged band leaves it out.')) + button('remap', 'Reset notes') + '<div id="forecastMap" class="forecast" role="group" aria-label="Sound forecast for this map"></div><div class="fields" id="map"></div>') + card('How well does this mapping fit?', '<div id="fit"></div>');
// How letters and mappings relate to biology is for the scientist.
for (const id of ['mapBy', 'bright', 'charge', 'rough']) $(id).closest('label').classList.add('science-only');
$('roughNote').classList.add('science-only');
$('fit').closest('section').classList.add('science-only');
$('desc').insertAdjacentHTML('beforebegin', '<div class="fields" id="codonSettings" hidden>' + field('frame', 'Codon reading frame', ['1', '2', '3', 'All three']) + field('codonUse', 'Codon usage', ['Ignore', ...Object.keys(CODON_USE)], 0, 'A codon that is rarely used for its amino acid is held longer, as translation waits for a rare transfer RNA. The note itself does not change.') + field('frameStop', 'After a stop codon', ['Keep playing', 'Silent until a start codon', 'Silent for 10 codons', 'Silent until the first start codon'], 0, 'With a silent choice, a snare marks every start codon and a cymbal every stop codon, in all frames. After Temple (2017).') + field('frameVoices', 'Instruments of the frames', ['The instrument of the row', 'Piano, guitar and organ'], 0, 'The second tells three frames apart, also on one loudspeaker.') + '</div>');
$('p6').innerHTML = card('', '<p>One pass through the selected range, with the current filters and mix, up to 180 seconds. A video plays the music once while it is recorded.</p><div class="row">' + button('wav', 'Render stereo WAV') + button('stems', 'Separate tracks (WAV)') + button('video', 'Record a video') + '</div><p id="progress"></p>');
$('p26').innerHTML = card('', '<p>The notes you hear, one staff or track for each sequence and band part. PDF prints as it is. MusicXML opens in notation programs. MIDI holds notes and timing with general instruments, without audio effects, and may sound different in other programs.</p><div class="row">' + button('pdfScore', 'Save sheet music (PDF)') + button('musicxml', 'Save sheet music (MusicXML)') + button('midi', 'Save MIDI') + '</div>');
$('p28').innerHTML = card('', '<p>Positions in these tables count from 1. To keep everything, use Save session in the Menu: one file with the alignment, variants, mixer, note map and all settings. It contains your sequences, so keep sensitive data private.</p><div class="row">' + button('colcsv', 'Column CSV') + button('fftCsv', 'Spectrum CSV') + button('events', 'Note events CSV') + button('fastasave', 'Aligned FASTA') + '</div>');
