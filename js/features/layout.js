'use strict';
// The frame of the Studio: the menu, which is the same in both views, and the panel with the sections of one of its words.
$('tabs').replaceChildren(...MENU.map(([title, color, icon], k) => {
    const b = document.createElement('button');
    b.dataset.group = color;
    b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + icon + '"></path></svg>' + '<span>' + title + '</span>';
    b.setAttribute('aria-controls', 'panel');
    // A second press on the word that is open folds the panel away.
    b.onclick = () => {
        if (!folded && !roomForPanel() && k === menuOf(page)) return foldPanel(true);
        tab(sectionUnder(k), true)
    };
    return b
}));

let folded = false;
function markMenu() {
    Array.from($('tabs').children).forEach((b, k) => {
        const here = k === menuOf(page);
        here ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
        b.setAttribute('aria-expanded', String(here && !folded))
    })
}
// Without the panel the score and the letters have its room. Every visit starts with the panel open.
function foldPanel(on) {
    if (!on) enlarge(false);
    if (folded === on) return;
    folded = on;
    document.body.classList.toggle('folded', on);
    markMenu();
    redraw()
}
$('foldPanel').onclick = () => {
    foldPanel(true);
    $('tabs').children[menuOf(page)].focus()
};

// Brings the open section to the top of the panel. Nothing else on the page moves.
function reachPanel() {
    foldPanel(false);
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
    markMenu()
};
