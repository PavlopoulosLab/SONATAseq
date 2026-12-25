'use strict';
// Music and Science views share one loaded sequence and one transport.
const VIEW_TABS = {
    music: [0, 1, 2, 3, 5, 6, 7],
    science: [4, 8, 9, 3, 5, 6, 7]
};
const lastTab = {
    music: 0,
    science: 4
};
let view = 'music';

function setView(name, showPanel = true) {
    view = name;
    document.body.dataset.view = name;
    for (const b of document.querySelectorAll('[data-view-button]')) b.setAttribute('aria-pressed', String(b.dataset.viewButton === name));
    Array.from($('tabs').children).forEach((b, i) => {
        b.hidden = !VIEW_TABS[name].includes(i);
        b.style.order = VIEW_TABS[name].indexOf(i)
    });
    if (showPanel) tab(VIEW_TABS[name].includes(page) ? page : lastTab[name]);
    if (cols.length) draw()
}

// Opening a panel that belongs to the other view switches view first.
const showTab = tab;
tab = function(i, scroll) {
    if (!VIEW_TABS[view].includes(i)) setView(VIEW_TABS.music.includes(i) ? 'music' : 'science', false);
    lastTab[view] = i;
    showTab(i, scroll)
};

for (const b of document.querySelectorAll('[data-view-button]')) b.onclick = () => setView(b.dataset.viewButton);

document.addEventListener('themechange', () => {
    paint();
    if (!cols.length) return;
    draw();
    if (page === 3) {
        spectrum();
        roll()
    }
    if (page === 4) analysis();
    if (page === 8) lab()
});
