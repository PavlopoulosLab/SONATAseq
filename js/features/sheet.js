'use strict';
// Written music: shows and saves what plays as a real score.
const BAND = ['Harmony', 'Bass', 'Kit', 'Marker', 'Reference', 'You'];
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
    SS.download('nucleotune-score.musicxml', scoreText(), 'application/vnd.recordare.musicxml+xml');
    tell('Score saved. Open it in MuseScore, Sibelius, Finale or Dorico.')
}
$('musicxml').onclick = saveScore;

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

// How large the page is, in percent of the width that fits.
const SHEET_SIZE = 'ss-sheet-size',
    SIZES = [50, 75, 100, 125, 150, 200, 300];
let sheetSize = SIZES.includes(+stored('localStorage', SHEET_SIZE)) ? +stored('localStorage', SHEET_SIZE) : 100;
function resizeSheet(percent) {
    const box = $('sheetScroll'),
        down = box.scrollTop / box.scrollHeight || 0;
    sheetSize = percent;
    $('sheetPaper').style.width = 'calc(clamp(640px, 100%, var(--fit, 1000px)) * ' + percent / 100 + ')';
    $('sheetSize').textContent = percent + '%';
    $('sheetSmaller').disabled = percent === SIZES[0];
    $('sheetLarger').disabled = percent === SIZES.at(-1);
    // The notes that sound now stay in sight, or the same part of a page turned by hand.
    if (!sheetShown || $('sheetCursor').hidden) return box.scrollTop = down * box.scrollHeight;
    const spot = engravedScore().place(soundingColumn());
    toLine(spot);
    alongLine(spot)
}
const toLine = spot => $('sheetScroll').scrollTop = spot.y / spot.pageHeight * $('sheetPaper').clientHeight - 24;
// A page wider than its box moves along with the notes.
function alongLine(spot) {
    const box = $('sheetScroll'),
        x = spot.x / spot.width * $('sheetPaper').clientWidth - box.scrollLeft;
    if (x < box.clientWidth * .1 || x > box.clientWidth * .85) box.scrollLeft += x - box.clientWidth * .25
}
for (const [id, step] of [['sheetSmaller', -1], ['sheetLarger', 1]]) $(id).onclick = () => {
    resizeSheet(SIZES[clamp(SIZES.indexOf(sheetSize) + step, 0, SIZES.length - 1)]);
    storage('localStorage', s => s.setItem(SHEET_SIZE, sheetSize))
};
resizeSheet(sheetSize);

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
    if (moved && line !== lastLine) toLine(spot);
    if (moved) {
        lastLine = line;
        alongLine(spot)
    }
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
        SS.download('nucleotune-score.pdf', SS.pdfFile(title, pages), 'application/pdf');
        tell('Score saved, ' + score.count + (score.count === 1 ? ' page.' : ' pages.'))
    } finally {
        engraving = false;
        $('engraving').hidden = true
    }
}
$('engravingStop').onclick = () => engraving = false;
$('pdfScore').onclick = savePdf;
