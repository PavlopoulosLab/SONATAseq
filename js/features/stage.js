'use strict';
// What the middle of the Studio shows, how wide the panel is, and the drawer with the piano. All of it is remembered in this browser.
const FRAME = 'ss-frame',
    STAGES = { showMoving: 'score', showSheet: 'sheet', showRows: 'rows' },
    kept = { music: 'score', science: 'rows', piano: false, wide: false };
try {
    const before = JSON.parse(stored('localStorage', FRAME));
    for (const v of ['music', 'science']) if (Object.values(STAGES).includes(before?.[v])) kept[v] = before[v];
    for (const k of ['piano', 'wide']) kept[k] = before?.[k] === true
} catch {}
const keepFrame = () => storage('localStorage', s => s.setItem(FRAME, JSON.stringify(kept)));

// The letters stay in sight in all three. The score or the sheet music stands above them.
function showStage(what) {
    kept[view] = what;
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
// On a phone there is room for the panel or the piano, not for both.
function roomForPanel() {
    if (innerWidth <= 860 && kept.piano) showPiano(false)
}
const setViewBeforeStage = setView;
setView = function(name, showPanel) {
    setViewBeforeStage(name, showPanel);
    showStage(kept[name])
};

$('lookOpen').onclick = () => {
    $('lookBox').hidden = !$('lookBox').hidden;
    $('lookOpen').setAttribute('aria-expanded', String(!$('lookBox').hidden))
};

// A canvas keeps the width it was drawn with, so everything in sight is drawn again.
function redraw() {
    window.onresize();
    tab(page)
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

function showPiano(on) {
    kept.piano = on;
    $('piano').hidden = !on;
    document.body.classList.toggle('playing-along', on);
    $('pianoOpen').setAttribute('aria-expanded', String(on));
    // The score fits itself to the room that is left.
    drawScore();
    // The piano is wider than a phone. It starts at middle C.
    if (on) $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3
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
