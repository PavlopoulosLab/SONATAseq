'use strict';
// The frame of the Studio: the Listen panel, an icon and a line about every panel, and tabs that bring their panel into view.
pages.push('Listen');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 11">Listen</button>');
tabButtons.push(Array.from($('tabs').children).at(-1));
$('panes').insertAdjacentHTML('beforeend', '<div id="p11" hidden></div>');
{
    const listen = $('listen');
    listen.remove();
    $('p11').append(listen)
}

// One entry per page: the lines of its icon on a 20 by 20 grid, and what the panel is for.
const PANELS = [
    ['M10 3a7 7 0 0 0 0 14c1.7 0 1.4-1.4.8-2.2-.6-1 0-2 1.2-2h2a3 3 0 0 0 3-3C17 6 14 3 10 3ZM6.5 9h.01M9 6.3h.01M13 7h.01', 'Choose the key and the chords, and how the notes and the band behave.'],
    ['M5 3v14M10 3v14M15 3v14M3 12h4M8 7h4M13 13h4', 'Balance the parts: instrument, level, tone, effects and place of each.'],
    ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 6v4l3 2', 'Set the beat, the bars and where the music rests.'],
    ['M2 10c1.3-6 3-6 4.3 0s3 6 4.3 0 3-6 4.3 0 2.4 4 3.1 2', 'See the sound, and choose which frequencies and letters you hear.'],
    ['M4 17v-6M10 17V4M16 17V8M2 17h16', 'Measure composition, conservation and repeats in the sequences.'],
    ['M7 15a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0V5l10-2v10a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0', 'Decide which note each letter plays, and see how well that fits.'],
    ['M10 3v10M6 9l4 4 4-4M4 17h12', 'Save sound, notation, tables and figures.'],
    ['M10 5C8 3.6 5 3.6 3 4v11c2-.4 5-.4 7 1 2-1.4 5-1.4 7-1V4c-2-.4-5-.4-7 1ZM10 5v11', 'Find help, limits and the papers behind the methods.'],
    ['M8 3h4M9 3v5l-5 8h12l-5-8V3M6.5 12h7', 'Hear molecular properties, find regions and run listening tests.'],
    ['M3 4h5v12H3ZM12 4h5v12h-5ZM8 8h4M8 12h4', 'Put two sequences side by side and hear where they differ.'],
    ['M5 2c0 6 10 6 10 12 0 1.5-.5 3-1.5 4M15 2c0 6-10 6-10 12 0 1.5.5 3 1.5 4M7 5h6M7.5 13h5', 'Walk along protein structures and hear their shape.'],
    ['M4 13v-3a6 6 0 0 1 12 0v3M4 12h2.5v5H4ZM13.5 12H16v5h-2.5Z', 'Choose how the sequences sound, then press Play.']
];
const panelIcon = i => '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + PANELS[i][0] + '"></path></svg>';
tabButtons.forEach((b, i) => b.insertAdjacentHTML('afterbegin', panelIcon(i)));

// Brings the start of the panel right under the tabs, unless it already shows in the upper half of the window.
function reachPanel() {
    const tabs = $('tabs'),
        under = (parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight,
        top = $('paneHead').getBoundingClientRect().top;
    if (top >= under - 4 && top < innerHeight / 2) return;
    scrollTo({ top: scrollY + top - under, behavior: stillness.matches ? 'auto' : 'smooth' })
}

const GUIDE = 7;
let pianoPlaced = false,
    sectionsOf = null;
const showPlainTab = tab;
tab = function(i, scroll) {
    // Older links and saved work can still ask for the Guide, which is now part of Help.
    if (i === GUIDE) {
        i = LISTEN;
        $('helpLaunch').click()
    }
    showPlainTab(i, scroll);
    const at = VIEW_GROUPS[view].findIndex(g => g[1].includes(i)),
        [title, list] = VIEW_GROUPS[view][at],
        main = Array.from($('tabs').children),
        mark = (b, on) => on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    lastPanel[view][title] = i;
    $('paneHead').dataset.group = $('panes').dataset.group = GROUP_LOOK[title][0];
    $('paneIcon').innerHTML = panelIcon(i);
    $('paneTitle').textContent = title;
    $('paneAbout').textContent = PANELS[i][1];
    main.forEach((b, j) => {
        b.classList.toggle('sel', j === at);
        mark(b, j === at)
    });
    tabButtons.forEach((b, j) => mark(b, j === i));
    // Filled only when the tab changes, so that a button keeps the keyboard focus after it is pressed.
    if (sectionsOf !== list) {
        sectionsOf = list;
        $('sections').replaceChildren(...list.map(j => tabButtons[j]));
        $('sections').hidden = list.length < 2;
        $('sections').setAttribute('aria-label', 'Panels in ' + title)
    }
    // Where the tabs do not all fit, the chosen one moves to the middle.
    const chosen = main[at].getBoundingClientRect(),
        row = $('tabs').getBoundingClientRect();
    $('tabs').scrollLeft += chosen.left + chosen.width / 2 - row.left - row.width / 2;
    if (i !== LISTEN || !cols.length) return;
    // The piano is wider than a phone. Start at middle C.
    if (!pianoPlaced) $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3;
    pianoPlaced = true
};

// The tabs stick between the header and the transport, so the page needs to know how tall those are.
function measureFrame() {
    const bar = document.querySelector('.topbar'),
        put = (name, px) => document.documentElement.style.setProperty(name, px + 'px');
    put('--top', getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0);
    put('--tabs', $('tabs').offsetHeight)
}
if (globalThis.ResizeObserver) {
    const watch = new ResizeObserver(measureFrame);
    watch.observe(document.querySelector('.topbar'));
    watch.observe($('tabs'))
}
