'use strict';
// Small screens and touch: the menu, swiping along the alignment, and the piano's starting place.
function showMenu(open) {
    $('menu').classList.toggle('open', open);
    $('menuOpen').setAttribute('aria-expanded', String(open))
}
$('menuOpen').onclick = () => showMenu(!$('menu').classList.contains('open'));
// Any click outside the menu button closes it, also a click on something in the menu.
document.addEventListener('click', e => {
    if (!e.target.closest?.('#menuOpen')) showMenu(false)
});
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') showMenu(false)
});

let swipe = null;
const swipeTo = x => {
    const target = clamp(swipe.pos - Math.round((x - swipe.x) / cell), A, B);
    if (target !== pos) seek(target)
};
$('grid').addEventListener('pointerdown', e => swipe = e.pointerType === 'mouse' ? null : { x: e.clientX, pos });
// While something plays, moving restarts the sound, so it waits for the finger to lift.
$('grid').addEventListener('pointermove', e => {
    if (swipe && !playing) swipeTo(e.clientX)
});
$('grid').addEventListener('pointerup', e => {
    if (swipe && Math.abs(e.clientX - swipe.x) > cell / 2) swipeTo(e.clientX);
    swipe = null
});
$('grid').addEventListener('pointercancel', () => swipe = null);

// The piano is wider than a phone. Start at middle C.
$('keysBox').scrollLeft = $('keysBox').scrollWidth / 3;
