'use strict';
// Music and Science views share one loaded sequence and one transport.
// A tab holds the panels that serve one purpose. The numbers are the panels, which links and saved sessions use too.
const LISTEN = 11;
const VIEW_GROUPS = {
    music: [['Listen', [LISTEN]], ['Sound', [0, 1, 14, 2, 3, 5]], ['Analyze', [13, 10]], ['Export', [6]]],
    science: [['Listen', [LISTEN]], ['Analyze', [4, 13, 9, 8]], ['Protein', [12, 10]], ['Sound', [1, 14, 3, 5]], ['Export', [6]]]
};
// The color of each tab in css/studio.css, and the panel that lends it an icon.
const GROUP_LOOK = { Listen: ['play', LISTEN], Analyze: ['analyze', 4], Protein: ['protein', 10], Sound: ['shape', 1], Export: ['save', 6] };
const VIEW_TABS = {
    music: VIEW_GROUPS.music.flatMap(g => g[1]),
    science: VIEW_GROUPS.science.flatMap(g => g[1])
};
const lastTab = {
    music: LISTEN,
    science: LISTEN
};
// The panel that was last open in each tab.
const lastPanel = { music: {}, science: {} };
let view = 'music';

// With these settings nothing but the listening mode decides what sounds, and when.
const PLAIN = {
    swing: 0,
    human: 0,
    random: 0,
    mask: 'Every column',
    stops: '',
    drop: 0,
    breath: 0,
    site: 'All',
    lcMode: 'Highlight',
    accent: 0,
    oct: 0,
    rare: 0,
    common: 100,
    bypass: true,
    fxBass: 0,
    fxTreble: 0,
    fxDrive: 0,
    fxChorus: 0,
    fxEcho: 0,
    fxReverb: 0,
    fadeIn: 0,
    fadeOut: 0
};
// Each view keeps its own listening mode and effects. Both start arranged.
let sounds = { music: null, science: null },
    musicMode = 'Arranged';

function putControl(e, value) {
    if (e.type === 'checkbox') e.checked = !!value;
    else if (e.tagName === 'SELECT') {
        if (Array.from(e.options).some(o => o.value === value)) e.value = value
    } else if (e.type === 'number') {
        if (value !== '' && Number.isFinite(+value)) e.value = clamp(+value, e.min === '' ? -1e9 : +e.min, e.max === '' ? 1e9 : +e.max)
    } else e.value = value
}

function putSound(sound) {
    for (const id of ['mode', ...Object.keys(PLAIN), 'fxEchoTime', 'fxRepeats'])
        if (sound[id] != null) putControl($(id), sound[id])
}

function takeSound() {
    return {
        ...Object.fromEntries(Object.keys(PLAIN).map(id => [id, id === 'bypass' ? $(id).checked : val(id)])),
        fxEchoTime: val('fxEchoTime'),
        fxRepeats: val('fxRepeats'),
        mode: view === 'music' ? musicMode : val('mode')
    }
}

function setView(name, showPanel = true) {
    const changed = view !== name;
    if (changed) {
        sounds[view] = takeSound();
        if (sounds[name]) putSound(sounds[name])
    }
    view = name;
    document.body.dataset.view = name;
    // Only the scientist view has the button that closes this panel.
    if (name === 'music' && $('variantsBox').open) openSource(null);
    for (const b of document.querySelectorAll('[data-view-button]')) b.setAttribute('aria-pressed', String(b.dataset.viewButton === name));
    $('tabs').replaceChildren(...VIEW_GROUPS[name].map(([title, list]) => {
        const [key, icon] = GROUP_LOOK[title],
            b = document.createElement('button');
        b.dataset.group = key;
        b.innerHTML = panelIcon(icon) + title;
        b.onclick = () => ACTIONS.tab(lastPanel[view][title] ?? list[0]);
        return b
    }));
    if (showPanel) tab(VIEW_TABS[name].includes(page) ? page : lastTab[name]);
    if (cols.length) changed ? refresh() : draw()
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
        spectrum()
    }
    if (page === 4) analysis();
    if (page === 8) lab()
});

// Loading an example or picking a style arranges a band, for both views.
const arrange = preset;
preset = function(i) {
    arrange(i);
    musicMode = val('mode');
    arrangedSound = null;
    if (view === 'science') sounds.music = { ...takeSound(), mode: musicMode }
};

// In Science, leaving Arranged also drops its rests, swing and timing variation, so that the data is heard as it is.
// Coming back to Arranged brings them back.
let arrangedSound = null,
    modeBefore = 'Arranged';
const chooseMode = $('mode').onchange;
$('mode').onchange = () => {
    const mode = val('mode');
    if (view === 'science' && bioID() < 0 && mode !== modeBefore) {
        if (modeBefore === 'Arranged') {
            arrangedSound = { ...takeSound(), mode: 'Arranged' };
            putSound(PLAIN)
        } else if (mode === 'Arranged') putSound(arrangedSound ?? { ...presetValues($('style').selectedIndex), bypass: true, mode })
    }
    chooseMode()
};
const loadRowsIntoView = load;
load = function(src, title) {
    loadRowsIntoView(src, title);
    if (view === 'music') sounds.science = null
};

const MODE_NOTES = {
    Arranged: 'Arranged: a generated band, shifted pitches and at most four sequences at once. Enjoy it, but do not read data from it. Choose Direct to hear every letter, or press Preview in 8 seconds under the alignment for a first impression.',
    Direct: 'Direct: all sequences sound together, each on the instrument you choose. Every letter plays its note from the Note map, in its own column. No band is added.',
    Consensus: 'Consensus: one note per column, for its most common letter.',
    Differences: 'Differences: only letters that differ from the reference row sound.',
    Entropy: 'Entropy: one note per column. The more mixed the letters, the higher the pitch. The overview and the Explorer do the opposite: there, high means that the rows agree.',
    'Imported SNVs': 'Imported SNVs: only the alternate bases you mapped sound.',
    Codons: 'Codons: each codon plays its amino acid, higher when it has more affinity for water, so silent mutations sound the same. Standard genetic code. A stop codon clicks. Choose the reading frame under Note map.',
    'Helix stability': 'Helix stability: each pair of neighbouring bases plays how strongly it holds the double helix together. Higher is stronger.'
};
$('desc').insertAdjacentHTML('afterend', '<p id="soundNote"></p>');
const refreshSound = refresh;
refresh = function() {
    if (view === 'music' && bioID() < 0) musicMode = val('mode');
    refreshSound();
    modeBefore = val('mode');
    const altered = Object.keys(PLAIN).some(id => id === 'bypass' ? !$(id).checked : val(id) !== String(PLAIN[id]));
    $('soundNote').textContent = (MODE_NOTES[val('mode')] ?? explanations[bioID()]) + (altered ? ' Rest, timing, filter or echo settings are on and change what you hear.' : '')
};

// What every Hear button does once its settings are in place.
function hearIt() {
    silence();
    pos = A;
    refresh();
    play().catch(e => tell(e.message))
}
