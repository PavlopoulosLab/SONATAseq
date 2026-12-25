'use strict';
// Helpers, scales, styles and the settings panels.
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
    num = id => +$(id).value,
    val = id => $(id).value,
    opts = a => a.map(x => '<option>' + esc(x) + '</option>').join(''),
    gap = x => '-.*'.includes(x);
let toast;

// Buttons built from text name their action here instead of carrying code, so the page can forbid
// scripts inside markup. Only these actions work, followed by plain numbers or a letter.
const ACTIONS = {
    tab: i => {
        tab(i);
        reachPanel()
    },
    open: i => tab(i, true),
    seek: i => seek(i),
    show: i => {
        seek(i);
        $('overview').scrollIntoView({ block: 'center' })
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
const pages = ['Styles', 'Band mixer', 'Rhythm & stops', 'Effects & filters', 'Statistics', 'Note map', 'Export', 'Guide', 'Research lab'];
$('tabs').innerHTML = pages.map((t, i) => '<button ' + act('tab', i) + '>' + t + '</button>').join('');
const tabButtons = Array.from($('tabs').children);
$('panes').innerHTML = pages.map((t, i) => '<div id="p' + i + '" hidden></div>').join('');
let page = 0;

function tab(i, scroll = false) {
    page = i;
    pages.forEach((t, j) => {
        $('p' + j).hidden = j !== i;
        tabButtons[j].classList.toggle('sel', i === j)
    });
    if (i === 8) lab();
    if (i === 3) {
        spectrum();
        roll()
    }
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
const voices = {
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
$('style').innerHTML = opts(styles.map(x => x[0]));

function field(id, title, a, v, help = '') {
    return '<label><span>' + title + (Array.isArray(a) && typeof a[0] === 'number' ? '<output id="' + id + 'Out">' + v + '</output>' : '') + '</span>' + (typeof a[0] === 'number' ? '<input id="' + id + '" type="range" min="' + a[0] + '" max="' + a[1] + '" step="' + (a[2] || 1) + '" value="' + v + '">' : '<select id="' + id + '">' + opts(a) + '</select>') + (help ? '<small>' + help + '</small>' : '') + '</label>'
}
const fields = (...a) => '<div class="fields">' + a.join('') + '</div>',
    card = (title, body) => '<section class="card"><h2>' + title + '</h2>' + body + '</section>',
    button = (id, t) => '<button id="' + id + '">' + t + '</button>';
$('p0').innerHTML = card('What would you like to hear?', '<p>Pick a starting sound. Each choice sets the instruments, timing, harmony and mix. You can change any setting afterward.</p><div class="choices">' + styles.map((s, i) => '<button ' + act('preset', i) + '>' + s[0] + '<small>' + s[1] + ' · ' + s[2] + ' BPM</small></button>').join('') + '</div>') + card('Shape the music', fields(field('tempo', 'Speed · BPM', [40, 320], 80, 'Higher is faster.'), field('key', 'Home note', names), field('scale', 'Pitch palette', Object.keys(scales)), field('oct', 'Overall pitch · octaves', [-2, 2], 0), field('prog', 'Chord journey', ['Familiar pop', 'Reflective', 'Jazz turnaround', 'Simple return', 'Bossa cycle', 'Two chords', 'Twelve-bar blues', 'Drone', 'Resolve']), field('form', 'Band entrance', ['Build & resolve', 'Full ensemble', 'Trade phrases', 'Rows only']), field('sustain', 'Note length · %', [10, 180], 82, 'Short is crisp, long blends.'), field('space', 'Room echo · %', [0, 65], 18), field('density', 'Row activity · %', [0, 100], 82), field('seed', 'Variation number', [1, 999], 18, 'Same settings reproduce the same notes.')) + '<p id="musicHelp"></p>');
$('p1').innerHTML = card('Sequence mixer', '<p>Solo one or more rows to isolate them. In Arranged mode, roles decide when each sequence enters. Other modes use the mapped pitches directly. Lower the backing levels for a clearer comparison.</p><div class="row">' + button('unmute', 'Reset mute & solo') + button('same', 'All piano') + button('combo', 'Restore ensemble') + '<button ' + act('rows') + '>Rows you hear</button></div><p class="hint">Mute here and the boxes in Rows you hear, under the alignment, are the same switch.</p><div class="scroll" id="mixer"></div>') + card('Backing band', fields(...['Chord', 'Bass', 'Drum'].flatMap((t, i) => [field('back' + i, t + ' level', [0, 100], 55), field('sound' + i, t + ' sound', i === 2 ? ['Studio kit', 'Soft brushes', 'Electronic', 'Hand percussion'] : instruments.slice(0, -1))]), field('accent', 'SNV bell level', [0, 100], 0, 'An extra marker, separate from the row notes.')));
$('p2').innerHTML = card('Pulse & phrasing', fields(field('beat', 'Rhythm', Array.from(new Set(styles.map(x => x[1])))), field('meter', 'Beats per bar', ['4/4', '3/4', '6/8', '5/4', '7/8', '2/4', '9/8', '12/8']), field('step', 'One column lasts', ['Half note', 'Quarter note', 'Eighth note', 'Sixteenth note', 'Eighth triplet']), field('swing', 'Swing · %', [0, 65], 0, 'Delays alternate columns.'), field('human', 'Timing variation · ms', [0, 32], 5), field('phrase', 'Phrase · bars', [1, 16], 4), field('breath', 'Rest at phrase end · columns', [0, 8], 1), field('drop', 'Silent bar every', [0, 16], 0, 'Zero disables breaks.'), field('random', 'Chance of rest · %', [0, 90], 0), field('mask', 'Play on', ['Every column', 'Every other', 'Offbeats', 'First of three', '3 + 3 + 2', 'Custom pattern'])), '<p></p>') + card('Write your own stops', '<p>For a custom pattern use x to play, ! to accent and . to rest. The pattern repeats from the range start. Manual stops silence all new notes at absolute alignment columns. Echoes can ring out.</p><div class="fields"><label>Custom pattern<input id="custom" value="!x.x!xx."></label><label>Manual stops<input id="stops" placeholder="4, 8, 15-18"></label></div><div id="pattern" class="row"></div><p id="patternHint"></p>');
$('p3').innerHTML = card('Listen through a frequency window', '<p>Drag the two lines to remove low rumble or soften bright notes. The shaded areas are attenuated gradually. The waveform and spectrum show the filtered mix during playback.</p><div class="row">' + ['Full range', 'Bass', 'Midrange', 'Treble', 'Voice range'].map((s, i) => '<button ' + act('band', i) + '>' + s + '</button>').join('') + '<label><input id="bypass" type="checkbox" checked> Bypass audio filter</label></div><canvas id="spectrum" height="185"></canvas><div class="row compact"><label>Lower Hz<input id="lo" type="number" min="20" max="19999" value="65"></label><label>Upper Hz<input id="hi" type="number" min="21" max="20000" value="9000"></label><span id="peak" class="mono"></span></div><hr><h3>Waveform</h3><canvas id="wave" height="86"></canvas><h3>Spectrogram</h3><p>Time runs to the right. Higher frequencies are at the top. Brighter colors mean stronger sound.</p><canvas style="background:#09121e" id="gram" width="1000" height="160"></canvas><h3>Note timeline</h3><p>Pitch rises upward. Green marks sequence notes and violet marks accompaniment. Click to seek.</p><canvas id="roll" height="140"></canvas>') + card('Filter the sequence notes', fields(field('rare', 'Minimum abundance · %', [0, 100, .1], 0), field('common', 'Maximum abundance · %', [0, 100, .1], 100), field('lcMode', 'Low complexity', ['Highlight', 'Mute regions', 'Only regions', 'Soften regions']), field('site', 'Column selection', ['All', 'Variable', 'Conserved', 'With gaps', 'SNV']), field('consLoud', 'Loudness follows', ['Nothing', 'Conservation'], 0, 'The more rows agree, the louder. Helps you hear conserved stretches.')) + '<p>Abundance is calculated over all non-gap letters in the full alignment. These filters leave the original data intact. Use Direct mode to hear filtered residues without a band.</p>');
$('p4').innerHTML = card('Sequence periodicity', '<p>Selected range of the ungapped reference. This spectrum is independent of audio, pitch mapping and tempo.</p><canvas id="fft" height="180"></canvas><div id="peaks"></div><p>Summed power of centered binary letter indicators, divided by sequence length squared. Zero padded to the next power of two. DC omitted. The largest peaks may be harmonics or composition effects. No significance test is implied.</p>') + card('Low complexity along the reference', fields(field('win', 'Window · residues', [3, 101, 2], 15), field('threshold', 'Maximum entropy · bits', [0, 4.5, .05], 1.2)) + '<p>Orange marks centers of complete ungapped windows with Shannon entropy at or below your cutoff. This is a simple composition screen, not SEG or DUST. Column entropy instead measures diversity across rows.</p><div id="regions"></div>') + card('Letter abundance & mapped pitch', '<div id="freq"></div>') + card('Pairwise identity', '<p>Exact matches divided by columns containing a letter in both rows. Ambiguous symbols match literally. Full alignment.</p><div id="pairs" class="scroll"></div>') + card('Column measurements', '<p>Full alignment. Column entropy and consensus proportion exclude missing symbols. A fully conserved site has identical letters and no gaps. A variable site has at least two distinct letters.</p><div id="columns" class="scroll"></div>');
$('p5').innerHTML = card('Letter to note mapping', '<p>Direct mode plays these notes, plus octave offsets. Click a letter to hear its note, or change it. Changing key, palette, style or the choice below fills the map again.</p>' + fields(field('mapBy', 'Order notes by', Object.keys(SS.NOTE_ORDERS.Protein)), '<div id="proteinSound">' + field('bright', 'Brightness follows', ['Nothing', 'Residue size'], 0, 'Larger amino acids sound brighter. MIDI does not carry this.') + '</div>', '<div id="chargeSound">' + field('charge', 'Charged residues', ['Same as others', 'Louder'], 0, 'D, E, K and R.') + '</div>', '<div>' + field('rough', 'Uncertain letters', ['Rough tone', 'Ignore'], 0, 'X, B, Z and J in proteins. N, R, Y and the like in DNA and RNA.') + '<p class="hint" id="roughNote"></p></div>') + button('remap', 'Reset notes') + '<div id="forecastMap" class="forecast" role="group" aria-label="Sound forecast for this map"></div><div class="fields" id="map"></div>') + card('How well does this mapping fit?', '<div id="fit"></div>');
$('desc').insertAdjacentHTML('beforebegin', '<div class="fields" id="codonSettings" hidden>' + field('frame', 'Codon reading frame', ['1', '2', '3', 'All three']) + field('frameStop', 'After a stop codon', ['Keep playing', 'Silent until a start codon', 'Silent for 10 codons', 'Silent until the first start codon'], 0, 'With a silent choice, a snare marks every start codon and a cymbal every stop codon, in all frames. After Temple (2017).') + field('frameVoices', 'Instruments of the frames', ['The instrument of the row', 'Piano, guitar and organ'], 0, 'The second tells three frames apart, also on one loudspeaker.') + '</div>');
$('p6').innerHTML = card('Save a performance', '<p>WAV renders one pass through the selected range with the current filters and mix, up to 180 seconds. MIDI contains notes and timing with general instrument assignments, without audio effects. Players may sound different.</p><div class="row">' + button('wav', 'Render stereo WAV') + button('stems', 'Separate tracks (WAV)') + button('video', 'Record a video') + button('midi', 'Save MIDI') + button('pdfScore', 'Save sheet music (PDF)') + button('musicxml', 'Save sheet music (MusicXML)') + button('events', 'Note events CSV') + '</div><p id="progress"></p>') + card('Save a study', '<p>To keep everything, use Save session at the top: one JSON file with the alignment, variants, mixer, note map and all parameters. It contains your sequences, so keep sensitive data private. CSV coordinates are 1-based.</p><div class="row">' + button('colcsv', 'Column CSV') + button('fftCsv', 'Spectrum CSV') + button('fastasave', 'Aligned FASTA') + '</div>');
$('p7').innerHTML = card('Start with a question', '<p><b>Want a song?</b> Try Island sunset or First light. The first row carries the tune. Pitches move toward chord tones on strong beats. Other rows answer, sustain or pluck. The band is generated, not measured.</p><p><b>Want a faithful comparison?</b> Use Pulse study, then All piano. Turn off filters, random rests and echo. In Direct mode each letter triggers its assigned note. Identical rows can sound louder. Gaps, dots and stops never trigger row notes. Mute or solo tracks to separate them.</p><p><b>Looking for variation?</b> Use Differences to compare with the reference. Consensus plays the most common letters, breaking ties alphabetically. Entropy converts column diversity to pitch. Imported SNVs sounds only mapped alternate bases with the first instrument. It does not imply a genotype or a population frequency.</p><p><b>Timing</b> BPM counts quarter notes. The meter groups them into bars. Swing delays every second column. A phrase is a group of bars. Range playback restarts the phrase. Rest controls affect all modes. Except in Arranged mode, there is no generated accompaniment.</p><p><b>Frequency</b> The pitch map uses A4 = 440 Hz. The spectrum shows audio harmonics, while sequence periodicity counts cycles per residue. A high spectral peak cannot establish homology. Compare a repeat example with its shuffled control.</p><p><b>Limits</b> Up to 64 rows and 20,000 columns, with a maximum of 500,000 aligned cells. Solo or reduce activity for dense mixes. For large datasets, choose a representative subset before importing. Input must already be aligned for positional comparisons.</p>') + card('Related publications', [
    [34556048, 'Martin et al. · Protein alignment sonification and user evaluation'],
    [9183531, 'Tiwari et al. · Three-base periodicity in DNA'],
    [23720385, 'Sequence determinants of protein architecture'],
    [18812177, 'Protein repeats by recurrent correlation'],
    [12136088, 'MAFFT · FFT for multiple alignment'],
    [41981150, 'FAMSA2 · Large protein alignments'],
    [1438297, 'Henikoff & Henikoff · BLOSUM matrices'],
    [4566650, 'Zamyatnin · Protein volume in solution'],
    [9465037, 'SantaLucia · DNA nearest-neighbor energies']
].map(([id, t]) => '<p><a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/' + id + '/">' + t + ' · PMID ' + id + '</a></p>').join(''));
