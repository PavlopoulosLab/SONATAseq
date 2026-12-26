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

const workNow = () => ({ at: location.search + location.hash, project: projectState(), tab: page, pos: place(), source });

function saveWork() {
    if (!rows.length) return;
    // While the page shows a tour, what is kept is the visitor's own work from before it, and what is
    // shown goes along for the Explorer.
    const now = workNow(),
        own = { ...touring ? { ...touring.work, at: now.at } : now, studyLog },
        shown = touring ? { shown: now.project } : {},
        keepLater = $('keepWork').checked = stored('localStorage', KEEP) !== null,
        write = x => {
            const text = JSON.stringify(x),
                here = keep('sessionStorage', text);
            // Written on its own, so that no older copy stays there. A refresh finds it when the tab has no room.
            return keepLater ? keep('localStorage', text) : here
        },
        // Without room for both, the work goes first.
        problem = write({ ...own, ...shown }) && write(own);
    if (!keepLater) for (const key of [WORK, 'ss-kit']) storage('localStorage', s => s.removeItem(key));
    $('autosaveNote').textContent = problem ? (problem.name === 'QuotaExceededError' ? 'This work is too large to keep automatically.' : 'This browser does not allow work to be kept.') + ' Use Save session before you leave.' : keepLater ? 'A copy of your sequences and settings stays on this computer until you untick this.' : 'Your work survives a refresh and is forgotten when you close the tab.'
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
    source = safeSource(work.source);
    if (Array.isArray(work.studyLog) && work.studyLog.every(isTrial)) {
        studyLog = work.studyLog;
        results()
    }
}

// Returns whether earlier work was brought back. A link to an example or shared
// settings goes first, unless this is a refresh of the page that link opened.
// 'refresh' when it came back after a refresh of the same address, 'other' when it was found at another.
let cameBack = null;
function restoreWork() {
    const text = stored('sessionStorage', WORK) ?? stored('localStorage', WORK);
    if (text === null) return false;
    try {
        const work = JSON.parse(text),
            query = new URLSearchParams(location.search),
            linked = ['demo', 'lib', 'pair', 'method', 'style'].some(k => query.has(k)) || location.hash.startsWith('#s='),
            sameVisit = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type) && work.at === location.search + location.hash;
        if (linked && !sameVisit) return false;
        openWork(work);
        cameBack = sameVisit ? 'refresh' : 'other';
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
