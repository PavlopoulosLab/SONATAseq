'use strict';
// Finds the notes that score highest in the sound forecast, and recommends several schemes to choose from.
const TUNED_PALETTES = 6,
    TRIAL_NOTES = 1500,
    SLICE_MS = 30;
let searching = null,
    schemes = null;

// Letters choose the notes only in some listening modes.
const lettersPlay = () => now().plain && now().letters;
// Arranged moves notes to its chords, so there the pitch says nothing about how alike two amino acids are.
const fitCounts = () => kind === 'Protein' && val('mode') !== 'Arranged';
const rating = f => f ? f.slope : null;
// Palettes that are the same notes counted from another step, such as Dorian and Minor, sound alike.
// Major and minor ones stay apart, because their chords differ.
function family(name) {
    const sc = scales[name],
        turns = sc.map(from => sc.map(x => (x - from + 12) % 12).sort((a, b) => a - b).join());
    return turns.sort()[0] + (sc.includes(3) && !sc.includes(4) ? ' minor' : '')
}
const palettes = () => Array.from($('scale').options, o => o.value);
const letterOrder = name => notesFor(SS.NOTE_ORDERS[kind][name], Object.keys(counts).sort());

// Runs `f` with other notes, then puts everything back. `short` listens to the first part only, which is enough to compare.
function withNotes(short, f) {
    const before = { map, B, scale: val('scale') };
    if (short) B = Math.min(B, A + clamp(Math.ceil(TRIAL_NOTES / Math.max(1, heardRows().length)), 24, 300) - 1);
    try {
        return f((scale, m) => {
            $('scale').value = scale;
            map = m;
            prepare();
            return SS.forecast(forecastNotes())
        })
    } finally {
        ({ map, B } = before);
        $('scale').value = before.scale;
        prepare()
    }
}

// Every palette with every order of letters, then swaps between letters in the best palettes.
// `ask.rate` is set anew for each slice of work.
function* searchSchemes(ask) {
    const starts = [];
    for (const scale of palettes())
        for (const order of Object.keys(SS.NOTE_ORDERS[kind])) {
            $('scale').value = scale;
            const m = letterOrder(order),
                score = rating(ask.rate(scale, m));
            if (score !== null) starts.push({ scale, order, map: m, score });
            yield
        }
    starts.sort((a, b) => b.score - a.score);
    const found = [],
        // One scheme keeps the letters in the order of a property, so that its sound still has a meaning.
        plain = starts.find(s => s.order !== 'Alphabetical'),
        jobs = starts.filter((s, i) => starts.findIndex(x => family(x.scale) === family(s.scale)) === i).slice(0, TUNED_PALETTES);
    // For proteins, one more is judged by the sound and by how close similar amino acids stay, in equal parts.
    if (plain && fitCounts()) jobs.splice(1, 0, { ...plain, about: 'balance' });
    for (const s of jobs) {
        const fit = m => s.about ? SS.proteinFit(m, { shuffles: 0 })?.fit ?? 0 : 0,
            work = SS.tuneMap(s.map, m => {
                const x = rating(ask.rate(s.scale, m));
                return x === null ? null : x + fit(m)
            });
        for (let step = work.next(); ; step = work.next()) {
            // Stopped early, the palettes that are left keep the notes they have.
            if (step.done || ask.enough) {
                found.push({ ...s, map: step.value.map });
                break
            }
            yield
        }
        if (s.about) ask.balanced = true
    }
    return plain ? [...found, { ...plain, about: 'order' }] : found
}

const changedLetters = (m, scale, order) => {
    const before = val('scale');
    $('scale').value = scale;
    const plain = letterOrder(order);
    $('scale').value = before;
    return Object.keys(counts).filter(x => counts[x] && x in m && m[x] !== plain[x]).length
};
// Everything the scores depend on, apart from the notes themselves.
function schemeSetting() {
    const { settings, map: _, view, marks, ...rest } = JSON.parse(snapshot().text);
    for (const id of ['scale', 'mapBy', 'volume', 'tempo']) delete settings[id];
    return JSON.stringify([settings, rest])
}

async function findNotes() {
    if (searching) {
        searching.enough = true;
        return
    }
    if (!lettersPlay()) return;
    remember();
    const job = searching = { enough: false, trials: 0, raw },
        start = performance.now(),
        work = searchSchemes(job),
        old = { scale: val('scale'), order: val('mapBy'), map: { ...map } };
    showSchemes();
    let end;
    while (!end) {
        await new Promise(r => setTimeout(r));
        if (searching !== job) return;
        withNotes(true, forecast => {
            job.rate = (scale, m) => {
                job.trials++;
                return forecast(scale, m)
            };
            const until = performance.now() + SLICE_MS;
            while (!end && performance.now() < until) {
                const { value, done } = work.next();
                if (done) end = value
            }
        });
        $('schemesNow').textContent = job.trials.toLocaleString('en') + ' mappings tried'
    }
    const seen = new Set(),
        list = withNotes(false, forecast => {
            old.f = forecast(old.scale, old.map);
            return end.map(s => ({ ...s, f: forecast(s.scale, s.map) }))
        }).filter(s => {
            const id = JSON.stringify(Object.entries(s.map).sort());
            return s.f && !seen.has(id) && seen.add(id)
        });
    for (const s of list) {
        s.moved = changedLetters(s.map, s.scale, s.order);
        s.fit = fitCounts() ? SS.proteinFit(s.map, { shuffles: 0 })?.fit ?? null : null
    }
    // Schemes that score the same are ordered by how well they keep similar amino acids close.
    list.sort((a, b) => b.f.score - a.f.score || (b.fit ?? 0) - (a.fit ?? 0));
    searching = null;
    schemes = { raw, list, old, trials: job.trials, seconds: (performance.now() - start) / 1000, setting: schemeSetting() };
    if (list.length && (!old.f || list[0].f.score > old.f.score)) putScheme(list[0]);
    else showSchemes()
}

function putScheme(s) {
    putControl($('scale'), s.scale);
    putControl($('mapBy'), s.order);
    remap();
    map = { ...s.map };
    renderMap();
    refresh()
}
// Uses scheme i of the list and plays it, or goes back to the notes from before the search.
ACTIONS.scheme = i => {
    const s = i === 'before' ? schemes?.old : schemes?.list[i];
    if (!s) return;
    remember();
    putScheme(s);
    if (i !== 'before') hearIt()
};

function schemeRow(s, i) {
    const same = s.scale === val('scale') && Object.keys(s.map).every(x => s.map[x] === map[x]),
        cell = x => x === null ? '' : Math.round(x * 100),
        about = i === 'before' ? 'Your notes before' : s.about === 'balance' ? 'Balance of smooth sound and similar amino acids close' : s.moved ? 'Notes tuned to these sequences' : 'Letters in order of ' + s.order.toLowerCase();
    return ['<b>' + esc(s.scale) + '</b><br><small>' + esc(about) + '</small>', s.f ? '<b>' + s.f.score + '</b> ' + forecastWord(s.f.score) : 'Silent', cell(s.f?.levels.inKey ?? null), cell(s.f?.levels.harmony ?? null), cell(s.f?.levels.melody ?? null),
        ...fitCounts() ? [s.fit == null ? '' : (Math.round(s.fit * 100) / 100 + 0).toFixed(2)] : [],
        (same ? '<b>In use</b> ' : '') + '<button ' + act('scheme', i) + '>' + (i === 'before' ? 'Go back' : '▶︎ Hear it') + '</button>'
    ]
}

function showSchemes() {
    const button = $('findNotes'),
        off = !lettersPlay();
    button.disabled = off && !searching;
    button.textContent = searching ? '■ Stop and use the best so far' : 'Find the best notes';
    $('findHint').textContent = off ? 'Not in this listening mode: its notes do not come from the letters.' : 'Tries thousands of ways to give the letters notes, uses the one with the highest forecast and recommends others.';
    if (searching) {
        $('schemes').innerHTML = '<p id="schemesNow" class="hint">Starting</p>';
        return
    }
    if (!schemes) {
        $('schemes').innerHTML = '';
        return
    }
    const { list, old, trials, seconds, setting } = schemes,
        best = list[0]?.f.score,
        from = old.f?.score ?? 0;
    if (fitCounts()) old.fit ??= SS.proteinFit(old.map, { shuffles: 0 })?.fit ?? null;
    $('schemes').innerHTML = '<p role="status">' + trials.toLocaleString('en') + ' mappings tried in ' + Math.max(1, Math.round(seconds)) + ' s. ' +
        (best > from ? 'The forecast went <b>from ' + from + ' to ' + best + '</b>.' : 'Your notes already score as high as any of them, so they were kept.') +
        (schemeSetting() === setting ? '' : ' <b>Other settings have changed since, so these scores are out of date. Search again.</b>') + '</p>' +
        table(['Scheme', 'Forecast', 'In key', 'Harmony', 'Melody', ...fitCounts() ? ['Similar letters close'] : [], ''], [...list.map(schemeRow), schemeRow(old, 'before')]) +
        '<p class="hint">The forecast measures how smooth the notes are, not how beautiful. Every letter keeps a note of its own.' + (fitCounts() ? ' The last column shows how well similar amino acids stay close in pitch: 0 is chance and 1 is perfect. For reading data, prefer a high value there, such as the balanced scheme.' : '') + '</p>'
}
$('findNotes').onclick = () => findNotes().catch(e => {
    searching = null;
    showSchemes();
    tell(e.message)
});
const refreshBeforeSchemes = refresh;
refresh = function() {
    searching = null;
    refreshBeforeSchemes();
    if (schemes?.raw !== raw) schemes = null;
    showSchemes()
};
