'use strict';
// The frame of the Studio: the menu, which is the same in both views, and the panel with the sections of one of its words.
$('tabs').replaceChildren(...MENU.map(([title, color, icon], k) => {
    const b = document.createElement('button');
    b.dataset.group = color;
    b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + icon + '"></path></svg>' + title;
    b.onclick = () => {
        roomForPanel();
        ACTIONS.tab(sectionUnder(k))
    };
    return b
}));

// Brings the open section to the top of the panel. Nothing else on the page moves.
function reachPanel() {
    partOf(page).scrollIntoView({ block: 'start' })
}

const GUIDE = 7;
const showPlainTab = tab;
tab = function(i, scroll) {
    // Older links and saved work can still ask for the Guide, which is now part of Help.
    if (i === GUIDE) {
        i = LISTEN;
        $('helpLaunch').click()
    }
    showPlainTab(i, scroll);
    const at = menuOf(i);
    lastPanel[view][at] = i;
    $('paneTitle').textContent = MENU[at][0];
    $('panel').dataset.group = MENU[at][1];
    Array.from($('tabs').children).forEach((b, k) => k === at ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'))
};
