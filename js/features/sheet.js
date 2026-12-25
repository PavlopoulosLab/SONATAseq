'use strict';
// Written music: shows and saves what plays as a real score, and folds the live score and the piano away.
const BAND = ['Harmony', 'Bass', 'Kit', 'Marker', 'You'];
const scorePart = e => /^Row /.test(e.src) || BAND.includes(e.src) ? e.src : e.sound;

function scoreData() {
    const { ticks, n, d, dt } = timing(),
        parts = new Map(),
        minor = scales[val('scale')].includes(3) && !scales[val('scale')].includes(4);
    for (const e of events()) {
        const id = scorePart(e) + (e.sound === 'Drums' ? ' drums' : '');
        if (!parts.has(id)) {
            const row = /^Row (\d+)/.exec(e.src)?.[1];
            parts.set(id, { row: row ? +row : 1e3 + parts.size, name: row ? row + ' ' + rows[row - 1].name.replace(/^(?:sp|tr)\|[^|]*\|(\S+).*/, '$1') : BAND.includes(e.src) ? e.src : e.sound, instrument: e.sound, program: voices[e.sound], drums: e.sound === 'Drums', notes: [] })
        }
        const columns = e.l / dt;
        parts.get(id).notes.push({ at: e.i - A, length: Math.max(1, Math.round(columns)), p: e.p, short: e.sound !== 'Drums' && columns < .5 })
    }
    return {
        title: label,
        tempo: bioID() >= 0 ? 30 * num('bioSpeed') : num('tempo'),
        beats: n,
        unit: d,
        perBar: ticks,
        columns: plan.length,
        flats: (minor ? ['D', 'G', 'C', 'F', 'A#', 'D#'] : ['F', 'A#', 'D#', 'G#']).includes(val('key')),
        parts: [...parts.values()].sort((a, b) => a.row - b.row)
    }
}
const scoreText = () => SS.musicXml(scoreData());

// Why there is no score, or an empty text when there can be one.
function noScore() {
    const count = events().length;
    return !count ? 'Nothing sounds with these settings, so there is no score.' : count > 20000 ? 'Choose a range with fewer than 20,000 notes for a score.' : ''
}

function saveScore() {
    if (noScore()) return tell(noScore());
    SS.download('sonataseq-score.musicxml', scoreText(), 'application/vnd.recordare.musicxml+xml');
    tell('Score saved. Open it in MuseScore, Sibelius, Finale or Dorico.')
}
$('musicxml').onclick = saveScore;
// The live score leads to the buttons in Export.
$('scoreSave').onclick = () => {
    tab(6, true);
    $('pdfScore').focus({ preventScroll: true })
};

/* the engraved pages */
let engraved = null,
    shownPage = -1,
    lastColumn = -1,
    lastLine = '';
const engravedScore = () => engraved ??= SS.engrave(SS.scorePlan(scoreData()), { subtitle: (val('mode') === 'Arranged' ? val('style') : val('mode') + ' listening mode') + ', ' + val('key') + ' ' + val('scale').toLowerCase() });
const refreshBeforeSheet = refresh;
refresh = function() {
    engraved = null;
    shownPage = lastColumn = -1;
    refreshBeforeSheet()
};

// Ink, soft ink and paper of a dark page. The score itself stays as it is, so the PDF prints in black on white.
const SHEET_COLOR = 'ss-sheet-page',
    NIGHT = { '#04121f': '#e6efff', '#4a5d7c': '#a7b9d8', '#ffffff': '#0f1d33' },
    darkSheet = () => val('sheetColor') === 'Dark page' || val('sheetColor') === 'Same as the app' && document.documentElement.dataset.theme !== 'light',
    inked = svg => darkSheet() ? svg.replace(/(fill|stroke)="(#[0-9a-f]{6})"/gi, (all, what, color) => what + '="' + (NIGHT[color.toLowerCase()] ?? color) + '"') : svg;
{
    const kept = stored('localStorage', SHEET_COLOR);
    if (Array.from($('sheetColor').options).some(o => o.value === kept)) $('sheetColor').value = kept
}
const recolorSheet = () => {
    if (sheetShown && shownPage >= 0) turnTo(shownPage)
};
$('sheetColor').onchange = () => {
    storage('localStorage', s => s.setItem(SHEET_COLOR, val('sheetColor')));
    recolorSheet()
};
document.addEventListener('themechange', recolorSheet);

function turnTo(page) {
    const score = engravedScore();
    shownPage = clamp(page, 0, score.count - 1);
    $('sheetPage').src = 'data:image/svg+xml,' + encodeURIComponent(inked(SS.toSvg(score.page(shownPage))));
    $('sheetScroll').classList.toggle('night', darkSheet());
    $('sheetPage').alt = 'Sheet music of ' + label + ', page ' + (shownPage + 1) + ' of ' + score.count;
    $('pageNow').textContent = 'Page ' + (shownPage + 1) + ' of ' + score.count;
    $('pageBack').disabled = !shownPage;
    $('pageOn').disabled = shownPage === score.count - 1
}

// The column that sounds now, with the part of it that has passed.
function soundingColumn() {
    if (!playing) return pos - A;
    const now = ctx.currentTime - start;
    let lo = 0,
        hi = plan.length - 1;
    while (lo < hi) {
        const mid = lo + hi + 1 >> 1;
        plan[mid].t <= now ? lo = mid : hi = mid - 1
    }
    return lo + clamp((now - plan[lo].t) / ((plan[lo + 1]?.t ?? plan[lo].t + timing().dt) - plan[lo].t), 0, .99)
}

// Moves the cursor, and turns the page when the music does. A page turned by hand stays until the music moves.
function followSheet() {
    const problem = noScore();
    $('sheetScroll').hidden = !!problem;
    if (problem) return $('pageNow').textContent = problem;
    const column = soundingColumn(),
        spot = engravedScore().place(column),
        moved = column !== lastColumn;
    if (shownPage < 0 || moved && spot.page !== shownPage) turnTo(spot.page);
    const cursor = $('sheetCursor');
    cursor.hidden = spot.page !== shownPage;
    Object.assign(cursor.style, { left: spot.x / spot.width * 100 + '%', top: spot.y / spot.pageHeight * 100 + '%', height: spot.height / spot.pageHeight * 100 + '%' });
    const line = spot.page + ' ' + spot.y;
    if (moved && line !== lastLine) $('sheetScroll').scrollTop = spot.y / spot.pageHeight * $('sheetPaper').clientHeight - 24;
    if (moved) lastLine = line;
    lastColumn = column
}
$('pageBack').onclick = () => {
    turnTo(shownPage - 1);
    followSheet()
};
$('pageOn').onclick = () => {
    turnTo(shownPage + 1);
    followSheet()
};

const SCORE_VIEW = 'ss-score';
function showSheet(on) {
    sheetShown = on;
    $('showMoving').setAttribute('aria-pressed', !on);
    $('showSheet').setAttribute('aria-pressed', on);
    $('score').hidden = on;
    $('sheetView').hidden = !on;
    $('scoreNote').textContent = on ? 'This is the full score of what you hear, with one staff for each sequence and band part. The line follows the music.' : 'These are the notes you hear, on a treble staff. The line after each note shows how long it lasts. Notes far above or below are drawn in a nearer octave. The Sheet music tab shows the full score, with bars, rests and true octaves.';
    drawScore()
}
for (const [id, on] of [['showMoving', false], ['showSheet', true]]) $(id).onclick = () => {
    storage('localStorage', s => s.setItem(SCORE_VIEW, on ? 'sheet' : 'moving'));
    showSheet(on)
};
showSheet(stored('localStorage', SCORE_VIEW) === 'sheet');
askFirst(stored('localStorage', ASK_FIRST) !== 'no');

/* the PDF, one page at a time so the progress shows and the page stays usable */
let engraving = false;
async function savePdf() {
    if (engraving) return;
    if (noScore()) return tell(noScore());
    const score = engravedScore(),
        title = label,
        pages = [];
    engraving = true;
    $('engravingBar').max = score.count;
    $('engraving').hidden = false;
    try {
        while (engraving && pages.length < score.count) {
            $('engravingText').textContent = 'Writing page ' + (pages.length + 1) + ' of ' + score.count;
            $('engravingBar').value = pages.length;
            await new Promise(next => setTimeout(next));
            pages.push(SS.pdfPage(score.page(pages.length)))
        }
        if (!engraving) return tell('Stopped. No file was saved.');
        SS.download('sonataseq-score.pdf', SS.pdfFile(title, pages), 'application/pdf');
        tell('Score saved, ' + score.count + (score.count === 1 ? ' page.' : ' pages.'))
    } finally {
        engraving = false;
        $('engraving').hidden = true
    }
}
$('engravingStop').onclick = () => engraving = false;
$('pdfScore').onclick = savePdf;

// Lists the folds that are not as they are at first: these four start open, the others closed.
const FOLDED = 'ss-folded';
for (const id of ['scoreBox', 'alongBox', 'pianoBox', 'rowsBox', 'moreBox', 'glideBox', 'treeBox', 'toolsBox']) {
    const folded = () => (stored('localStorage', FOLDED) ?? '').split(' ').filter(Boolean);
    const atFirst = ['scoreBox', 'alongBox', 'pianoBox', 'rowsBox'].includes(id);
    $(id).open = folded().includes(id) !== atFirst;
    $(id).ontoggle = () => {
        const rest = folded().filter(x => x !== id);
        storage('localStorage', s => s.setItem(FOLDED, ($(id).open === atFirst ? rest : [...rest, id]).join(' ')));
        if (!$(id).open) return;
        if (id === 'scoreBox') drawScore();
        // The folded map measures its own width, so it waits until it can be seen.
        if (id === 'moreBox' && cols.length) draw();
        if (id === 'pianoBox') $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3
    }
}
