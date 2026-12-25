'use strict';
// Start the studio, then bring back earlier work or apply a sample link (?lib=0&style=3&view=science) or share link (#s=...).
tab(LISTEN);
demo(0);
setView('music');

function openSampleLink() {
    const q = new URLSearchParams(location.search),
        index = (name, list) => {
            const i = q.has(name) ? Number(q.get(name)) : -1;
            return within(i, list) ? i : null
        };
    let i;
    if ((i = index('demo', demos)) !== null) demo(i);
    if ((i = index('lib', shelf)) !== null) pick(i);
    if ((i = index('style', styles)) !== null) preset(i);
    const pair = q.get('pair');
    if (pair && Object.hasOwn(ensCache, pair)) openPair(ensCache[pair], pair.includes('DNA') ? 1 : pair.includes('RNA') ? 2 : 0, pair);
    if (q.get('view') === 'science') setView('science');
    const mode = q.get('mode');
    if (mode && Array.from($('mode').options).some(o => o.value === mode)) {
        $('mode').value = mode;
        $('mode').onchange()
    }
    if ((i = index('method', bioModes)) !== null) chooseBio(i);
    if ((i = index('tab', pages)) !== null) tab(i)
}

function openShareLink() {
    if (!location.hash.startsWith('#s=')) return;
    if (!applyState(SS.decodeSettings(location.hash.slice(3)))) tell('That share link is damaged, so the current settings are kept.')
}
if (!restoreWork()) {
    openSampleLink();
    openShareLink()
}
startUndo();
{
    const asked = Number(new URLSearchParams(location.search).get('tour') ?? 0);
    // Not after a refresh: the visitor has already moved on. Earlier work comes back when the tour ends.
    if (within(asked - 1, TOURS) && performance.getEntriesByType('navigation')[0]?.type !== 'reload') startTour(asked - 1)
}
window.addEventListener('hashchange', openShareLink);
