'use strict';
// The Repeats & melody panel: what music analysis can say about a sequence.
pages.push('Repeats & melody');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 13">Repeats & melody</button>');
tabButtons.push(Array.from($('tabs').children).at(-1));
$('panes').insertAdjacentHTML('beforeend', '<div id="p13" hidden></div>');
PANELS.push(['M3 3h14v14H3ZM3 3l14 14M9 3l8 8M3 9l8 8', 'Find repeats and local rhythms, and compare the rows as melodies.']);
tabButtons[13].insertAdjacentHTML('afterbegin', panelIcon(13));
const SIMILAR_MOST = 3000,
    WARP_MOST = 1500,
    SHUFFLES = 20;
$('p13').innerHTML = card('Repeats', '<p>Every place is compared with every other place in the same sequence, as is done to find the chorus of a song. The long diagonal is the sequence against itself. Any other diagonal is a stretch that comes back.</p><div class="row compact"><label>Sequence <select id="melodyRow"></select></label></div><div id="repeatSplit"><canvas id="selfMap" role="img" aria-label="Self-similarity of the sequence"></canvas><div><div id="repeatTable" class="scroll"></div></div></div>') +
    card('Local rhythm', '<p>Repeats of 2 to 30 letters, and where they are. Coding DNA often shows a band at 3. The line below is spectral entropy: low where one rhythm stands out, high where none does.</p><canvas id="rhythmMap" height="190" role="img" aria-label="Strength of each repeat length along the sequence"></canvas><p id="rhythmBest"></p>') +
    card('Rows as melodies', '<p>Each row is read as a melody with the current note map, and compared with the reference row. Warping lets one melody linger while the other moves on, so gaps matter less than in the alignment.</p><div id="melodyTable" class="scroll"></div><div class="row">' + button('melodyCsv', 'Comparison CSV') + '</div>') +
    '<div id="wordsBox">' + card('Word signature', '<p>How often each word of three bases occurs. Two DNAs with similar words may be related, but this is a hint and not a test, above all for short sequences. DNA is counted on both strands.</p><canvas id="wordMap" height="120" role="img" aria-label="How often each three-base word occurs"></canvas><p id="wordNote"></p><div class="row"><button id="wordPlay">Hear the signature</button></div>') + '</div>' +
    card('How these are calculated', '<details><summary>Methods and limits</summary><p>Repeats: the share of equal letters in a window of 12 residues or 24 bases, along every diagonal (a self-similarity matrix, the same as a dot plot). A repeat is listed where at least 60% of residues or 80% of bases agree. No significance test is made.</p><p>Local rhythm: a Morlet wavelet on the letters, one letter at a time, without the effect of composition. Longer repeats are measured over longer stretches, so they are placed less exactly.</p><p>Melodies: dynamic time warping (Sakoe and Chiba, 1978) gives the average distance in semitones along the best path. Because any two melodies can be warped somewhat alike, each row is also compared with ' + SHUFFLES + ' shuffled copies of itself. If it is closer than all of them, the order of the letters matters and not only which letters there are. Shared notes is the likeness of the 12 note names used. All of this depends on the note map, so it is not a measure of evolution. Use the identity for that.</p><p>Word signature: overlapping words, on both strands for DNA and as written for RNA. The idea of playing it follows Medina Rodríguez and others (DNA Symphony, 2013). A small number of letters cannot represent a genome.</p></details>');

let melodyFor = '',
    melodyRows = [],
    foundRepeats = [];
const lettersOf = r => Array.from(r.seq).filter(x => !gap(x)).join(''),
    tuneOf = s => Array.from(s).map(x => map[x]).filter(p => p >= 0),
    columnOf = (r, k) => SS.letterNumbers(r.seq).indexOf(k);

// Shuffled the same way every time, so the table does not change by itself.
function shuffled(list, seed) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd(seed * 7919 + i * 31) * (i + 1));
        [a[i], a[j]] = [a[j], a[i]]
    }
    return a
}

function compareMelodies() {
    const ref = num('ref'),
        base = lettersOf(rows[ref]),
        tune = tuneOf(base);
    return rows.map((r, j) => {
        if (j === ref) return { j };
        const own = tuneOf(lettersOf(r)),
            fits = tune.length && own.length && tune.length <= WARP_MOST && own.length <= WARP_MOST,
            d = fits ? SS.warp(tune, own).distance : null;
        return {
            j,
            identity: SS.comparePair(rows[ref].seq, r.seq).identity,
            distance: d,
            // Fewer shuffles would be needed for a table of many rows, so long lists skip them.
            beats: fits && rows.length <= 12 && tune.length * own.length <= 2.5e5 ? Array.from({ length: SHUFFLES }, (_, k) => SS.warp(tune, shuffled(own, k + 1)).distance).filter(x => d < x).length : null,
            notes: tune.length && own.length ? SS.likeness(SS.chroma(tune), SS.chroma(own)) : null,
            words: kind === 'Protein' ? null : SS.likeness(SS.signature(base, 3, kind === 'DNA').share, SS.signature(lettersOf(r), 3, kind === 'DNA').share)
        }
    })
}

function drawSelf(seq) {
    const width = kind === 'Protein' ? 12 : 24,
        side = Math.min($('repeatSplit').clientWidth || 360, 360),
        [g] = surface('selfMap', side);
    if (seq.length < width * 2 || seq.length > SIMILAR_MOST) {
        foundRepeats = [];
        text(g, seq.length > SIMILAR_MOST ? 'Choose a sequence under ' + SIMILAR_MOST.toLocaleString('en') + ' letters.' : 'This sequence is too short.', 8, 24);
        return $('repeatTable').innerHTML = ''
    }
    const { size, cells } = SS.selfSimilarity(seq, width, Math.min(seq.length, side)),
        z = side / size,
        base = kind === 'Protein' ? .25 : .5;
    rect(g, P.gap, 0, 0, side, side);
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const v = (cells[y * size + x] - base) / (1 - base);
            if (v <= 0) continue;
            g.globalAlpha = Math.min(1, v * v * 1.4 + .08);
            rect(g, teal, x * z, y * z, z + .3, z + .3)
        }
    g.globalAlpha = 1;
    foundRepeats = SS.repeats(seq, width, kind === 'Protein' ? .6 : .8);
    const r = num('melodyRow'),
        place = (a, b) => a + 1 + ' to ' + (b + 1),
        hear = (a, b, name) => '<button ' + act('listen', columnOf(rows[r], a), columnOf(rows[r], b)) + ' aria-label="Hear letters ' + place(a, b) + '">' + name + '</button>';
    $('repeatTable').innerHTML = foundRepeats.length ? table(['Letters', 'Comes back at', 'Length', 'Apart', 'Equal', 'Hear'], foundRepeats.map(x => {
        const size = x.to - x.from;
        return [place(x.from, x.to), place(x.again, x.again + size), size + 1, x.again - x.from, pct(x.same), hear(x.from, x.to, 'First') + ' ' + hear(x.again, x.again + size, 'Again')]
    })) : '<p>No repeat found at this window and cutoff.</p>'
}

function drawRhythm(seq) {
    const periods = Array.from({ length: 29 }, (_, i) => i + 2),
        [g, w] = surface('rhythmMap', 190),
        x0 = 34,
        high = 140;
    if (seq.length < 12 || seq.length > 20000) return $('rhythmBest').textContent = 'Choose a sequence of 12 to 20,000 letters.';
    const p = SS.localPeriods(seq, periods, Math.min(300, Math.floor((w - x0) / 2))),
        n = p.entropy.length,
        cw = (w - x0) / n,
        rh = high / periods.length,
        top = Math.max(1e-9, ...p.power.flat());
    p.power.forEach((r, k) => {
        r.forEach((v, i) => {
            g.globalAlpha = Math.min(1, (v / top) ** .7 + .03);
            rect(g, purple, x0 + i * cw, k * rh, cw + .4, rh + .4)
        });
        g.globalAlpha = 1;
        if ([2, 3, 5, 10, 20, 30].includes(periods[k])) text(g, periods[k], 8, k * rh + 10, P.label)
    });
    p.entropy.forEach((v, i) => rect(g, amber, x0 + i * cw, 186 - v * 40, cw + .4, 2));
    let best = [0, 0];
    p.power.forEach((r, k) => r.forEach((v, i) => {
        if (v > p.power[best[0]][best[1]]) best = [k, i]
    }));
    const r = rows[num('melodyRow')];
    $('rhythmBest').innerHTML = 'Strongest: every ' + periods[best[0]] + ' letters, around letter ' + (best[1] * p.step + 1) + ' ' + jumpLink(columnOf(r, Math.min(seq.length - 1, best[1] * p.step))) + '.'
}

function drawWords(seq) {
    $('wordsBox').hidden = kind === 'Protein';
    if (kind === 'Protein') return;
    const s = SS.signature(seq, 3, kind === 'DNA'),
        [g, w] = surface('wordMap', 120),
        z = w / 64,
        top = Math.max(1e-9, ...s.share);
    s.share.forEach((v, i) => {
        rect(g, [teal, P.c, purple, amber][i >> 4], i * z, 96 - v / top * 90, Math.max(1, z - 1), v / top * 90);
        if (i % 16 === 0) text(g, 'A C G T'.split(' ')[i >> 4] + ' first', i * z, 114, P.label)
    });
    const best = s.share.map((v, i) => [v, s.words[i]]).sort((a, b) => b[0] - a[0]).slice(0, 5).filter(x => x[0]);
    $('wordNote').textContent = 'Most common: ' + best.map(([v, x]) => x + ' ' + pct(v)).join(', ') + '. Words run from AAA to TTT.'
}

// Up to two sequences at once, one in each ear: a common word sounds high and loud.
$('wordPlay').onclick = async () => {
    await audio();
    silence();
    const out = routing(ctx),
        chosen = num('melodyRow'),
        others = rows.length > 1 ? [chosen, chosen === num('ref') ? (chosen + 1) % rows.length : num('ref')] : [chosen];
    others.forEach((r, k) => {
        const { share } = SS.signature(lettersOf(rows[r]), 3, kind === 'DNA'),
            top = Math.max(...share);
        share.forEach((v, i) => {
            if (v) sound(out, { sound: k ? 'Marimba' : 'Piano', p: 48 + Math.round(v / top * 36), l: .13, v: .3 + .5 * v / top, pan: others.length > 1 ? k ? .7 : -.7 : 0 }, ctx.currentTime + .05 + i * .16)
        })
    });
    tell(others.length > 1 ? rows[others[0]].name.slice(0, 40) + ' is on the left, ' + rows[others[1]].name.slice(0, 40) + ' on the right.' : 'Playing 64 words.');
    // Play and Stop end it too.
    chain = out;
    setTimeout(() => {
        if (chain === out) silence()
    }, 12500)
};

function showMelody() {
    if (page !== 13 || !rows.length) return;
    if ($('melodyRow').options.length !== rows.length || melodyRows !== rows) {
        melodyRows = rows;
        $('melodyRow').replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' ' + r.name, j)));
        $('melodyRow').value = String(num('ref'))
    }
    const seq = lettersOf(rows[num('melodyRow')]),
        key = [raw.length, label, val('melodyRow'), val('ref'), JSON.stringify(map), document.documentElement.dataset.theme, $('p13').clientWidth].join('|');
    if (key === melodyFor) return;
    melodyFor = key;
    drawSelf(seq);
    drawRhythm(seq);
    drawWords(seq);
    const two = x => x === null || x === undefined ? 'NA' : x.toFixed(2);
    $('melodyTable').innerHTML = rows.length < 2 ? '<p>Load two or more sequences to compare them.</p>' : table(['Row', 'Identity', 'Melody distance, semitones', 'Closer than shuffled copies', 'Shared notes', ...kind === 'Protein' ? [] : ['Shared words']], compareMelodies().map(x => x.identity === undefined ? [esc(rows[x.j].name), 'Reference', '', '', '', ...kind === 'Protein' ? [] : ['']] : [esc(rows[x.j].name), x.identity === null ? 'NA' : pct(x.identity), two(x.distance), x.beats === null ? 'Not tested' : x.beats + ' of ' + SHUFFLES, two(x.notes), ...kind === 'Protein' ? [] : [two(x.words)]]))
}
$('melodyRow').onchange = showMelody;
$('melodyCsv').onclick = () => csv('melody-comparison', ['row', 'identity', 'warping_distance_semitones', 'closer_than_shuffled_of_' + SHUFFLES, 'shared_notes_cosine', 'shared_words_cosine'], compareMelodies().map(x => [rows[x.j].name, x.identity ?? '', x.distance?.toFixed(4) ?? '', x.beats ?? '', x.notes?.toFixed(4) ?? '', x.words?.toFixed(4) ?? '']));
const refreshBeforeMelody = refresh;
refresh = function() {
    refreshBeforeMelody();
    showMelody()
};
const tabBeforeMelody = tab;
tab = function(i, scroll) {
    tabBeforeMelody(i, scroll);
    if (i === 13) showMelody()
};
