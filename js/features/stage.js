'use strict';
// What the middle of the Studio shows, how wide the panel is, and the drawer with the piano. All of it is remembered in this browser.
const FRAME = 'ss-frame',
    STAGES = { showMoving: 'score', showSheet: 'sheet', showRows: 'rows' },
    kept = { music: 'score', piano: false, wide: false, slim: false };
try {
    const before = JSON.parse(stored('localStorage', FRAME));
    if (Object.values(STAGES).includes(before?.music)) kept.music = before.music;
    for (const k of ['piano', 'wide', 'slim']) kept[k] = before?.[k] === true
} catch {}
const keepFrame = () => storage('localStorage', s => s.setItem(FRAME, JSON.stringify(kept)));

// The letters stay in sight in all three. The score or the sheet music stands above them.
// Both show the tune and not the data, so only the musician has them. A scientist sees the alignment.
function showStage(what) {
    if (view === 'music') kept.music = what;
    else what = 'rows';
    // The moving score has no button that would lead back.
    if (document.body.dataset.show !== what) enlarge(false);
    sheetShown = what === 'sheet';
    document.body.dataset.show = what;
    for (const [id, name] of Object.entries(STAGES)) $(id).setAttribute('aria-pressed', String(name === what));
    $('notes').hidden = what === 'rows';
    $('score').hidden = what !== 'score';
    $('sheetView').hidden = what !== 'sheet';
    draw();
    drawScore()
}
for (const [id, what] of Object.entries(STAGES)) $(id).onclick = () => {
    showStage(what);
    keepFrame()
};
// On a phone there is room for the panel or the piano, not for both. Says whether the piano had to go.
function roomForPanel() {
    if (innerWidth > 860 || $('piano').hidden) return false;
    showPiano(false);
    return true
}
const setViewBeforeStage = setView;
setView = function(name, showPanel) {
    setViewBeforeStage(name, showPanel);
    showStage(kept.music);
    showPiano(kept.piano);
    $('lookOpen').setAttribute('aria-label', name === 'music' ? 'Zoom' : 'Zoom and colors')
};

$('lookOpen').onclick = () => {
    $('lookBox').hidden = !$('lookBox').hidden;
    $('lookOpen').setAttribute('aria-expanded', String(!$('lookBox').hidden))
};

// A canvas keeps the width it was drawn with, so everything in sight is drawn again.
function redraw() {
    window.onresize();
    drawScore();
    if (!$('p' + page).hidden) tab(page)
}
function widen(on) {
    kept.wide = on;
    document.body.classList.toggle('wide', on);
    $('widen').setAttribute('aria-pressed', String(on))
}
$('widen').onclick = () => {
    widen(!kept.wide);
    keepFrame();
    redraw()
};
widen(kept.wide);

// The menu with its words, or with the icons only.
function slim(on) {
    kept.slim = on;
    document.body.classList.toggle('slim', on);
    $('slim').setAttribute('aria-expanded', String(!on))
}
$('slim').onclick = () => {
    slim(!kept.slim);
    keepFrame();
    redraw()
};
slim(kept.slim);

function showPiano(on) {
    kept.piano = on;
    // Only the musician has a piano. It is found again as it was left.
    const shown = on && view === 'music';
    $('piano').hidden = !shown;
    document.body.classList.toggle('playing-along', shown);
    $('pianoOpen').setAttribute('aria-expanded', String(on));
    // The score fits itself to the room that is left.
    drawScore();
    // The piano is wider than a phone. It starts at middle C.
    if (shown) $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3
}
$('pianoOpen').onclick = () => {
    showPiano(!kept.piano);
    keepFrame()
};
showPiano(kept.piano);

// Lists the folds that were left open. They start closed.
const FOLDED = 'ss-folded';
for (const id of ['alongBox', 'freqBox', 'columnsBox']) {
    const open = () => (stored('localStorage', FOLDED) ?? '').split(' ').filter(Boolean);
    $(id).open = open().includes(id);
    $(id).ontoggle = () => {
        const rest = open().filter(x => x !== id);
        storage('localStorage', s => s.setItem(FOLDED, ($(id).open ? [...rest, id] : rest).join(' ')))
    }
}
