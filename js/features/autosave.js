'use strict';
// Work survives a refresh: it is kept in this tab and goes when the tab closes.
// Only if the visitor ticks the box is a copy left in the browser for later.
const WORK = 'ss-work',
    KEEP = 'ss-keep-work';
$('p6').children[1].insertAdjacentHTML('beforeend', '<label><input type="checkbox" id="keepWork"> Keep my work in this browser after I close the tab</label><p id="autosaveNote"></p>');

// Browsers may block storage outright, so every use goes through here.
function storage(kind, action) {
    try {
        return action(window[kind])
    } catch (e) {
        return e
    }
}
const stored = (kind, key) => {
    const text = storage(kind, s => s.getItem(key));
    return typeof text === 'string' ? text : null
};

$('keepWork').checked = stored('localStorage', KEEP) !== null;

function keep(kind, text) {
    const problem = storage(kind, s => void s.setItem(WORK, text));
    // A copy that could not be replaced is out of date, so it must not come back later.
    if (problem) storage(kind, s => s.removeItem(WORK));
    return problem
}

function saveWork() {
    if (!rows.length) return;
    const text = JSON.stringify({ at: location.search + location.hash, project: projectState(), tab: page, pos, source, studyLog }),
        keepLater = $('keepWork').checked = stored('localStorage', KEEP) !== null,
        problem = keep('sessionStorage', text) || keepLater && keep('localStorage', text);
    $('autosaveNote').textContent = problem ? (problem.name === 'QuotaExceededError' ? 'This work is too large to keep automatically.' : 'This browser does not allow work to be kept.') + ' Use Save project before you leave.' : keepLater ? 'A copy of your sequences and settings stays on this computer until you untick this.' : 'Your work survives a refresh and is forgotten when you close the tab.'
}

$('keepWork').onchange = () => {
    if ($('keepWork').checked) storage('localStorage', s => s.setItem(KEEP, '1'));
    else for (const key of [KEEP, WORK]) storage('localStorage', s => s.removeItem(key));
    saveWork()
};

const isTrial = t => Array.isArray(t) && t.length === 12 && t.every(x => ['string', 'number'].includes(typeof x));

function openWork(work) {
    openProject(work.project);
    if (within(work.tab, pages)) tab(work.tab);
    if (work.pos >= A && work.pos <= B) seek(work.pos);
    const s = work.source;
    source = s?.t === 'demo' && within(s.i, demos) || s?.t === 'lib' && within(s.i, shelf) || s?.t === 'pair' && Object.hasOwn(ensCache, s.k) ? s : null;
    if (Array.isArray(work.studyLog) && work.studyLog.every(isTrial)) {
        studyLog = work.studyLog;
        results()
    }
}

// Returns whether earlier work was brought back. A link to an example or shared
// settings goes first, unless this is a refresh of the page that link opened.
function restoreWork() {
    const text = stored('sessionStorage', WORK) ?? stored('localStorage', WORK);
    if (text === null) return false;
    try {
        const work = JSON.parse(text),
            query = new URLSearchParams(location.search),
            linked = ['demo', 'lib', 'pair', 'method'].some(k => query.has(k)) || location.hash.startsWith('#s='),
            sameVisit = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type) && work.at === location.search + location.hash;
        if (linked && !sameVisit) return false;
        openWork(work);
        if (!sameVisit && query.get('view') === 'science') setView('science');
        tell('Your work is back. Load an example to start over.');
        return true
    } catch {
        for (const kind of ['sessionStorage', 'localStorage']) storage(kind, s => s.removeItem(WORK));
        setView('music');
        demo(0);
        return false
    }
}

let saveTimer;
const refreshAndSave = refresh;
refresh = function() {
    refreshAndSave();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveWork, 800)
};
window.addEventListener('pagehide', saveWork);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveWork()
});
