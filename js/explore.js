'use strict';
// The Explorer: one alignment, one position, spoken by the visitor's own screen reader or braille display.
const $ = id => document.getElementById(id),
    val = id => $(id).value,
    WORK = 'ss-explore',
    SETTINGS = ['share', 'min', 'detail', 'polarity', 'refTones', 'seconds', 'width', 'volume', 'stepSound'],
    SENT = 'ss-from-explore',
    AGREED = 'ss-agreed';
let al, title = '', pos = 0,
    regions = [],
    target = null, // the region, gap or variant last jumped to, until the next step
    markAt = null,
    findings = [];

const rule = () => ({ share: +val('share'), min: +val('min') }),
    clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    full = () => val('detail') === 'Full';

function el(tag, text = '', attrs = {}) {
    const e = document.createElement(tag);
    e.textContent = text;
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e
}

// The same words twice in a row are not a change, and would stay silent.
function say(text) {
    $('say').textContent = $('say').textContent === text ? text + '\u00a0' : text
}

/* position */
const speak = () => SS.describe(al, pos, full()),
    here = () => speak().replace(/^Column \d+\. /, '');

function show() {
    $('position').value = pos + 1;
    $('position').setAttribute('aria-valuetext', speak());
    $('readout').textContent = speak();
    const width = +val('width'),
        view = SS.textWindow(al, pos, width),
        from = clamp(target ? target.from : pos, view.from, view.to),
        to = clamp(target ? target.to : pos, view.from, view.to);
    $('textRange').textContent = 'Columns ' + (view.from + 1) + ' to ' + (view.to + 1) + ' of ' + al.length;
    $('textView').textContent = view.lines.join('\n');
    $('textView').setAttribute('style', '--at:' + (from - view.from) + ';--wide:' + (to - from + 1));
    drawStrip()
}

function move(i, kept = null) {
    target = kept;
    pos = clamp(i, 0, al.length - 1);
    show();
    if ($('stepSound').checked) tone()
}
$('position').addEventListener('input', () => move(+val('position') - 1));

const KINDS = {
    column: ['column', 'columns', 'Column'],
    conserved: ['conserved region', 'conserved regions', 'Conserved region'],
    difference: ['difference', 'differences', 'Difference'],
    gap: ['gap', 'gaps', 'Gap'],
    variant: ['variant', 'variants', 'Variant'],
    finding: ['finding', 'findings', 'Finding']
};
const EMPTY = {
    conserved: 'No conserved region with these settings.',
    finding: 'No findings saved yet.',
    variant: 'No variants. Add them under Reference and variants.'
};
const placesOf = kind => kind === 'conserved' ? regions : kind === 'finding' ? [...findings].sort((a, b) => a.from - b.from) : SS.places(al, kind);

function announce(kind, p, i, n) {
    const head = KINDS[kind][2] + ' ' + (i + 1) + ' of ' + n,
        size = p.to - p.from + 1,
        range = SS.spanText(p.from, p.to);
    if (kind === 'conserved') return head + '. ' + range[0].toUpperCase() + range.slice(1) + ', ' + size + ' columns. ' + SS.spell(al.columns.slice(p.from, p.to + 1).map(c => c.top).join('')) + '.';
    if (kind === 'finding') return head + '. ' + SS.placeText(p) + '.' + (p.note ? ' ' + p.note : '');
    if (kind === 'gap') {
        const rows = al.rows.filter(r => SS.isGap(r.seq[p.from]));
        return head + ', ' + range + '. Starts in ' + (rows.length <= 3 ? rows.map(r => r.name).join(', ') : rows.length + ' of ' + al.rows.length + ' sequences') + '.'
    }
    return head + '. ' + speak()
}

function jump(kind, step) {
    if (kind === 'column') {
        const next = pos + step;
        if (next < 0 || next >= al.length) return say(step > 0 ? 'Last column.' : 'First column.');
        move(next);
        return say(speak())
    }
    const list = placesOf(kind),
        [one, many] = KINDS[kind];
    if (!list.length) return say(EMPTY[kind] ?? 'No ' + many + ' in this alignment.');
    const i = step > 0 ? list.findIndex(p => p.from > pos) : list.findLastIndex(p => p.from < pos);
    if (i < 0) return say(step > 0 ? 'No later ' + one + '. The last one starts at column ' + (list.at(-1).from + 1) + '.' : 'No earlier ' + one + '. The first one starts at column ' + (list[0].from + 1) + '.');
    goTo(kind, list[i], i, list.length)
}

function goTo(kind, p, i, n) {
    move(p.from, { from: p.from, to: p.to, what: kind === 'finding' ? p.what : KINDS[kind][2] });
    say(announce(kind, p, i, n))
}

function where() {
    const i = regions.findIndex(r => pos >= r.from && pos <= r.to);
    say('Column ' + (pos + 1) + ' of ' + al.length + ', ' + Math.round((pos + 1) / al.length * 100) + '% of the way. ' + here() +
        (i < 0 ? ' Not in a conserved region.' : ' Inside conserved region ' + (i + 1) + ' of ' + regions.length + ', ' + SS.spanText(regions[i].from, regions[i].to) + '.') +
        (markAt === null ? '' : ' Range starts at column ' + (markAt + 1) + '.'))
}

// Everyone when there are few. In a deep alignment, only those that differ.
function readRows() {
    const reference = al.rows[al.reference],
        letter = r => SS.isGap(r.seq[pos]) ? 'gap' : r.seq[pos],
        differ = al.rows.filter(r => letter(r) !== letter(reference)),
        start = 'Column ' + (pos + 1) + '. ';
    if (al.rows.length <= 12) return say(start + al.rows.map(r => r.name + ': ' + letter(r) + (differ.includes(r) ? ', differs from the reference' : '')).join('. ') + '.');
    say(start + 'Reference, ' + reference.name + ': ' + letter(reference) + '. ' + (differ.length ? differ.length + ' of ' + al.rows.length + ' differ. ' + differ.slice(0, 20).map(r => r.name + ': ' + letter(r)).join('. ') + (differ.length > 20 ? '. And ' + (differ.length - 20) + ' more' : '') : 'No sequence differs') + '.')
}

function mark() {
    markAt = pos;
    say('Range starts at column ' + (pos + 1) + '. Move to the other end and press S.')
}

function showKeys() {
    $('keys').open = true;
    $('keysTitle').focus()
}

const KEYS = {
    c: 'conserved', d: 'difference', g: 'gap', v: 'variant', f: 'finding',
    p: () => play(), t: hearScale, r: readRows, w: where, m: mark, s: () => save(), '?': showKeys
};
$('position').addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'PageDown' || e.key === 'PageUp') {
        e.preventDefault();
        return move(pos + (e.key === 'PageDown' ? 10 : -10))
    }
    const action = KEYS[e.key.toLowerCase()];
    if (!action) return;
    e.preventDefault();
    if (typeof action === 'string') jump(action, e.shiftKey ? -1 : 1);
    else action()
});
for (const b of document.querySelectorAll('[data-jump]')) b.onclick = () => jump(b.dataset.jump, +b.dataset.step);
$('readRows').onclick = readRows;
$('where').onclick = where;
$('mark').onclick = mark;

/* sound: pitch follows conservation, left to right follows the position */
let ctx, playing = null;
const pitchOf = x => 220 * 2 ** (2.5 * (val('polarity') === 'High' ? x : 1 - x)),
    side = i => al.length > 1 ? i / (al.length - 1) * 1.6 - .8 : 0,
    loud = () => (+val('volume') / 100) ** 2 * .5;

function voice(frequency, pan, at, type = 'triangle', to = ctx.destination) {
    const o = ctx.createOscillator(),
        g = ctx.createGain(),
        s = ctx.createStereoPanner();
    o.type = type;
    o.frequency.value = frequency;
    s.pan.value = pan;
    g.gain.value = 0;
    o.connect(g).connect(s).connect(to);
    o.start(at);
    return { o, g, s }
}

function blip(frequency, pan, at, length, level, type, to) {
    const { o, g } = voice(frequency, pan, at, type, to);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + .008);
    g.gain.exponentialRampToValueAtTime(.0005, at + length);
    o.stop(at + length + .02)
}

function audio() {
    if (!globalThis.AudioContext) return false;
    ctx ??= new AudioContext();
    ctx.resume();
    return loud() > 0
}

// Something steady to judge the gliding pitch against: the pitch of a fully variable column, a half
// conserved one and a fully conserved one. Listeners place a pitch more accurately with a reference at hand.
const SCALE = [
        [0, 'fully variable'],
        [.5, 'half conserved'],
        [1, 'fully conserved']
    ],
    SCALE_STEP = .3,
    scaleTones = () => SCALE.map(([share, name], k) => ({ share, name, frequency: pitchOf(share), at: k * SCALE_STEP }));
// How long the overview waits for the scale to finish.
const overviewDelay = () => val('refTones') === 'Scale first, then a steady midpoint' ? SCALE.length * SCALE_STEP + .2 : 0;
// The reference tones of one overview: the scale before it, where it was asked for, then a midpoint every second.
function overviewTones(seconds) {
    if (val('refTones') === 'Off') return [];
    const before = overviewDelay() ? scaleTones().map(t => ({ ...t, at: t.at - overviewDelay() })) : [],
        mid = pitchOf(.5);
    return [...before, ...Array.from({ length: Math.max(1, Math.ceil(seconds)) }, (_, k) => ({ share: .5, name: 'half conserved', frequency: mid, at: k }))]
}

function hearScale() {
    const list = scaleTones();
    if (audio())
        for (const t of list) blip(t.frequency, 0, ctx.currentTime + .05 + t.at, .22, loud() * .6, 'sine');
    say('Scale: ' + list.map(t => t.name).join(', then ') + '.')
}
$('scale').onclick = hearScale;

function tone() {
    if (playing || !audio()) return;
    const c = al.columns[pos],
        at = ctx.currentTime + .01;
    blip(pitchOf(SS.conservation(al, c)), side(pos), at, .16, loud());
    if (c.v.length) blip(1100, side(pos), at + .1, .05, loud() * .5, 'square')
}

// The whole alignment as one gliding tone. Long ones are averaged, at most 25 steps a second.
function play() {
    if (playing) {
        const i = heard();
        stop();
        move(i);
        return say('Stopped. ' + speak())
    }
    if (!audio()) return say('Sound is off. Raise the volume in Sound and speech settings.');
    const seconds = +val('seconds'),
        steps = Math.min(al.length, seconds * 25),
        start = ctx.currentTime + .08 + overviewDelay(),
        // Everything in one overview passes through here, so that stopping it silences what is still to come.
        out = ctx.createGain(),
        v = voice(220, -.8, start, 'triangle', out);
    out.connect(ctx.destination);
    for (const t of overviewTones(seconds))
        if (t.at < seconds) blip(t.frequency, 0, start + t.at, t.at < 0 ? .22 : .07, loud() * (t.at < 0 ? .6 : .22), 'sine', out);
    for (let k = 0; k < steps; k++) {
        const from = Math.floor(k * al.length / steps),
            part = al.columns.slice(from, Math.floor((k + 1) * al.length / steps)),
            at = start + k * seconds / steps;
        v.o.frequency.setTargetAtTime(pitchOf(part.reduce((s, c) => s + SS.conservation(al, c), 0) / part.length), at, .008);
        if (part.some(c => c.v.length)) blip(1100, side(from), at, .05, loud() * .5, 'square', out)
    }
    v.s.pan.setValueAtTime(-.8, start);
    v.s.pan.linearRampToValueAtTime(.8, start + seconds);
    v.g.gain.setTargetAtTime(loud() * .7, start, .02);
    v.g.gain.setTargetAtTime(0, start + seconds - .05, .02);
    v.o.stop(start + seconds + .15);
    playing = { v, out, start, seconds };
    v.o.onended = () => {
        out.disconnect();
        if (playing?.v !== v) return;
        stop();
        say('End of the overview.')
    };
    $('play').textContent = 'Stop here';
    follow()
}
const heard = () => clamp(Math.floor((ctx.currentTime - playing.start) / playing.seconds * al.length), 0, al.length - 1);

function stop() {
    if (!playing) return;
    const { v, out } = playing;
    playing = null;
    out.gain.setTargetAtTime(0, ctx.currentTime, .015);
    v.o.stop(ctx.currentTime + .1);
    $('play').textContent = 'Play overview';
    drawStrip()
}

function follow() {
    if (!playing) return;
    drawStrip(heard());
    requestAnimationFrame(follow)
}
$('play').onclick = play;

/* a picture of the same signal, for colleagues who look */
function drawStrip(at = pos) {
    const canvas = $('strip'),
        w = canvas.clientWidth || 800,
        h = 64,
        d = Math.min(devicePixelRatio, 2),
        css = getComputedStyle(document.documentElement),
        colour = n => css.getPropertyValue('--' + n).trim();
    canvas.width = w * d;
    canvas.height = h * d;
    const g = canvas.getContext('2d');
    g.scale(d, d);
    const bars = Math.min(w, al.length),
        each = w / bars;
    for (let k = 0; k < bars; k++) {
        const part = al.columns.slice(Math.floor(k * al.length / bars), Math.max(Math.floor((k + 1) * al.length / bars), Math.floor(k * al.length / bars) + 1)),
            x = part.reduce((s, c) => s + SS.conservation(al, c), 0) / part.length;
        g.fillStyle = part.some(c => c.v.length) ? colour('cv-snv') : colour('accent');
        g.fillRect(k * each, h - x * (h - 10), Math.max(each - (each > 3 ? 1 : 0), .5), x * (h - 10))
    }
    g.fillStyle = colour('text');
    g.fillRect(clamp((at + .5) / al.length * w - 1.5, 0, w - 3), 0, 3, h)
}
$('strip').onclick = e => {
    const r = $('strip').getBoundingClientRect();
    move(Math.floor((e.clientX - r.left) / r.width * al.length))
};

/* findings */
function save() {
    const range = markAt !== null && markAt !== pos ? { from: Math.min(markAt, pos), to: Math.max(markAt, pos), what: 'Range' } :
        target ?? { from: pos, to: pos, what: 'Column' };
    findings.push(SS.finding(al, { ...range, rule: range.what === 'Conserved region' ? SS.ruleText(al, rule()) : '' }));
    markAt = null;
    listFindings();
    keep();
    if (!roomLeft) say(NO_ROOM);
    $('note' + findings.length).focus()
}
$('saveFinding').onclick = save;

function listFindings() {
    $('noFindings').hidden = findings.length > 0;
    $('findings').replaceChildren(...findings.map((f, i) => {
        const n = i + 1,
            place = SS.placeText(f),
            li = el('li'),
            label = el('label', 'Note for finding ' + n + ', ' + place[0].toLowerCase() + place.slice(1) + '. Enter returns to the alignment.', { for: 'note' + n, class: 'vh' }),
            note = el('input', '', { id: 'note' + n, type: 'text', maxlength: '500', placeholder: 'Your note', autocomplete: 'off' }),
            go = el('button', 'Go to finding ' + n, { 'data-tip': 'goFinding' }),
            remove = el('button', 'Remove finding ' + n, { 'data-tip': 'removeFinding' }),
            buttons = el('p', '', { class: 'buttons' });
        note.value = f.note;
        note.addEventListener('input', () => {
            f.note = note.value.replace(/\s+/g, ' ').trim();
            keep()
        });
        note.addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== 'Escape' || e.isComposing) return;
            e.preventDefault();
            $('position').focus();
            sayKept('Finding ' + n + ' saved.')
        });
        go.onclick = () => {
            goTo('finding', f, i, findings.length);
            $('position').focus()
        };
        remove.onclick = () => {
            if (f.note && !confirm('Remove finding ' + n + ' and its note?')) return;
            findings.splice(i, 1);
            listFindings();
            keep();
            $('findingsTitle').focus();
            sayKept('Finding ' + n + ' removed. ' + findings.length + ' left.')
        };
        buttons.append(go, remove);
        li.append(el('h3', place), el('p', f.evidence + (f.rule ? ' ' + f.rule : '')), label, note, buttons);
        return li
    }))
}

async function fingerprint() {
    if (!globalThis.crypto?.subtle) return null;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(al.rows.map(r => r.seq).join('\n')));
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}
const report = async () => SS.report(al, findings, rule(), { made: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', hash: await fingerprint() }),
    fileName = kind => 'nucleotune-findings-' + (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'alignment') + kind;
// A short mark of what is open here. The one both pages last had in common is kept, by this page when it takes
// something from the Studio and by the Studio when it takes something from here, so that a change can be told.
function digest(list) {
    let a = 7, b = 11;
    for (const x of JSON.stringify(list)) {
        a = Math.imul(a ^ x.codePointAt(0), 0x01000193);
        b = Math.imul(b ^ x.codePointAt(0), 0x5bd1e995) ^ b >>> 13
    }
    return (a >>> 0) + '-' + (b >>> 0)
}
// The letters, the alphabet they are read in, and what is set beside them.
const openMark = () => [digest([al.text]), al.kind, digest([al.reference, al.first, val('variants'), val('contig')])].join('/'),
    agreed = () => String(stored(AGREED)).split('/');
function forget(key) {
    try {
        sessionStorage.removeItem(key)
    } catch {}
}
function agree(parts = openMark()) {
    try {
        sessionStorage.setItem(AGREED, JSON.stringify(parts))
    } catch {}
}
// What is new here since both pages last agreed: what is set beside the letters, and the alphabet.
function news() {
    const [letters, kind, beside] = openMark().split('/'),
        was = agreed();
    return { changed: was[0] !== letters || was[2] !== beside, readAnew: was[0] !== letters || was[1] !== kind }
}
// The Studio reads this once, when it is opened from here.
function sendToStudio(event) {
    try {
        sessionStorage.setItem(SENT, JSON.stringify({ text: al.text, title, type: al.kind, reference: al.reference, first: al.first, variants: val('variants'), contig: val('contig'), pos, findings, mark: openMark(), ...news() }))
    } catch {
        // The Studio must not open an earlier one in its place.
        forget(SENT);
        event?.preventDefault?.();
        say('This browser did not allow the alignment to be passed on. It may be too large. Open its file in the Studio instead.')
    }
}
$('toStudio').onclick = sendToStudio;

$('saveReport').onclick = async () => {
    SS.download(fileName('.txt'), await report());
    say('Report saved with ' + findings.length + (findings.length === 1 ? ' finding.' : ' findings.'))
};
$('saveTable').onclick = () => {
    if (!findings.length) return say(EMPTY.finding);
    SS.download(fileName('.csv'), SS.findingsCsv(findings), 'text/csv');
    say('Table saved.')
};
$('copyReport').onclick = async () => {
    try {
        await navigator.clipboard.writeText(await report());
        say('Report copied.')
    } catch {
        say('This browser did not allow copying. Use Save report as text.')
    }
};

/* everything that depends on the alignment or on what counts as conserved */
function renew() {
    regions = SS.conservedRegions(al, rule());
    if (target?.what === 'Conserved region') target = null;
    $('summary').replaceChildren(...SS.summary(al, rule()).map(line => el('li', line)));
    $('regionsRule').textContent = regions.length ? SS.ruleText(al, rule()) + (regions.length > 200 ? ' The first 200 of ' + regions.length + ' are listed.' : '') : al.rows.length < 2 ? 'Needs two or more sequences.' : EMPTY.conserved + ' ' + SS.ruleText(al, rule());
    const head = el('thead'),
        names = el('tr'),
        body = el('tbody');
    names.append(...['Place', 'Length', 'Letters in the reference'].map(x => el('th', x, { scope: 'col' })));
    head.append(names);
    body.append(...regions.slice(0, 200).map((r, i) => {
        const row = el('tr'),
            cell = el('td'),
            go = el('button', 'Go to ' + SS.spanText(r.from, r.to), { 'data-tip': 'goRegion' });
        go.onclick = () => {
            goTo('conserved', r, i, regions.length);
            $('position').focus()
        };
        cell.append(go);
        row.append(cell, el('td', r.to - r.from + 1), el('td', al.columns.slice(r.from, r.to + 1).map(c => c.ref).join(''), { class: 'letters' }));
        return row
    }));
    $('regions').replaceChildren(...regions.length ? [head, body] : []);
    show()
}

/* opening */
function placeReference({ reference = 0, first = 1, variants = '', contig = '' }) {
    SS.setReference(al, clamp(Math.floor(reference) || 0, 0, al.rows.length - 1), Math.max(1, Math.floor(first) || 1), variants, contig);
    $('reference').value = al.reference;
    $('first').value = al.first;
    $('variants').value = variants;
    $('contig').value = contig
}

// Returns whether the alignment was opened. Findings belong to one alignment, so they go with it.
function open(data) {
    let next;
    try {
        next = SS.readAlignment(data.text, data.type)
    } catch (e) {
        say('Not opened. ' + e.message);
        return false
    }
    if (findings.length && !confirm('Opening another alignment removes ' + (findings.length === 1 ? 'the saved finding' : 'all ' + findings.length + ' findings') + '. Continue?')) return false;
    stop();
    al = Object.assign(next, { title: data.title });
    title = data.title;
    target = markAt = null;
    findings = data.findings ?? [];
    $('reference').replaceChildren(...al.rows.map((r, i) => el('option', i + 1 + '. ' + r.name, { value: i })));
    placeReference(data);
    $('position').max = al.length;
    // Records named in the sequences are linked beside the title, up to eight.
    const records = [...new Set(al.rows.flatMap(r => SS.sourceLinks(r.name).filter(x => x.url).map(x => x.text)))].filter(id => !title.includes(id)).slice(0, 8);
    $('title').innerHTML = SS.sourceHtml(title + (records.length ? ' · ' + records.join(' ') : ''));
    pos = clamp(data.pos ?? 0, 0, al.length - 1);
    listFindings();
    renew();
    keep();
    return true
}

function openAndSay(data) {
    if (!open(data)) return;
    // Nothing but the letters was chosen, so the Studio keeps what it has beside them. Letters that both pages
    // have had in common are another matter: opening them again starts over.
    const [letters, kind, beside] = openMark().split('/');
    if (!data.variants && agreed()[0] !== letters) agree([letters, data.name || data.type === 'Auto' ? kind : 'chosen', beside].join('/'));
    sayKept('Opened ' + title + '. ' + SS.summary(al, rule())[0] + (al.padded ? ' Rows of unequal length were filled with gaps at the end, so check that this is an alignment.' : '') + (al.note ? ' ' + al.note : ''))
}

const pairText = h => [h.source, h.target].map(x => '>' + x.species.replace('_', ' ') + '\n' + x.align_seq).join('\n'),
    EXAMPLES = [
        ...shelf.filter(x => families[x[2]]).map(([title, type, ids]) => ({ name: title + ', protein, 3 species', title, text: families[ids], type })),
        ...Object.keys(ensCache).map(k => ({ name: k + ', human and mouse', title: k, text: pairText(ensCache[k]), type: k.includes('DNA') ? 'DNA' : k.includes('RNA') ? 'RNA' : 'Protein' })),
        { name: 'Made-up DNA with gaps and variants', title: 'Variant walk, made-up data', file: 'samples/variant-walk', type: 'DNA' }
    ];
$('example').replaceChildren(...EXAMPLES.map((x, i) => el('option', x.name, { value: i })));
$('openExample').onclick = async () => {
    const x = EXAMPLES[+val('example')];
    try {
        const get = async end => {
            const r = await fetch(x.file + end);
            if (!r.ok) throw Error(r.status);
            return r.text()
        };
        openAndSay(x.file ? { ...x, text: await get('.fasta'), variants: await get('.csv') } : x)
    } catch {
        say('That example could not be loaded. Check your connection.')
    }
};
$('openText').onclick = () => openAndSay({ text: val('input'), title: 'Pasted alignment', type: val('type') });
$('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    if (file.size > 5e6) say('Not opened. The file is larger than 5 MB.');
    else openAndSay({ text: await file.text(), title: file.name, type: val('type') });
    $('file').value = ''
};
$('applyReference').onclick = () => {
    placeReference({ reference: +val('reference'), first: +val('first'), variants: val('variants').trim(), contig: val('contig').trim() });
    renew();
    keep();
    const skipped = Object.entries(al.issues).map(([why, n]) => why + ', ' + n);
    sayKept('Reference: ' + al.rows[al.reference].name + '. ' + (val('variants').trim() ? al.variants.length + ' variants placed.' + (skipped.length ? ' Skipped: ' + skipped.join('. ') + '.' : '') : ''))
};

for (const id of SETTINGS) $(id).addEventListener('change', () => {
    keep();
    if (id === 'share' || id === 'min') {
        renew();
        sayKept(SS.summary(al, rule()).find(l => /conserved region/i.test(l)) ?? '')
    } else show()
});

/* a refresh brings everything back; closing the tab forgets it */
const stored = key => {
    try {
        return JSON.parse(sessionStorage.getItem(key))
    } catch {
        return null
    }
};

let roomLeft = true;
const NO_ROOM = 'This browser has no room to keep your latest changes here. Save the report before you leave this page.',
    // For messages that follow a change, which would otherwise cover the warning.
    sayKept = text => say(roomLeft ? text : (text.trim() + ' ' + NO_ROOM).trim());
function keep() {
    try {
        sessionStorage.setItem(WORK, JSON.stringify({
            text: al.text, title, type: al.kind, reference: al.reference, first: al.first, variants: val('variants'), contig: val('contig'), pos, findings,
            settings: Object.fromEntries(SETTINGS.map(id => [id, id === 'stepSound' ? $(id).checked : val(id)]))
        }));
        roomLeft = true
    } catch {
        // Another alignment must not come back in place of this one. An older copy of the same one is better than none.
        if (stored(WORK)?.text !== al.text) forget(WORK);
        // Said once, and then with whatever else is said, so that typing a note does not repeat it at every letter.
        if (roomLeft) say(NO_ROOM);
        roomLeft = false
    }
}
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keep()
});

function begin() {
    const query = new URLSearchParams(location.search),
        mine = stored(WORK),
        work = query.get('from') === 'studio' && stored('ss-work'),
        // During a tour the Studio shows something else than the work it keeps.
        studio = work && (work.shown ?? work.project);
    if (innerWidth < 600) $('width').value = '20';
    for (const id in mine?.settings) {
        if (id === 'stepSound') $(id).checked = mine.settings[id];
        else if (SETTINGS.includes(id)) $(id).value = mine.settings[id]
    }
    if (location.search) history.replaceState(null, '', location.pathname);
    // An example the visitor has set nothing on changes nothing in the Studio either.
    if (!mine?.text || !open(mine)) open(EXAMPLES[0]) && agree();
    if (studio) {
        const s = studio.settings,
            sent = { text: studio.raw, title: studio.label, type: s.type, reference: +s.ref, first: +s.origin, variants: studio.variantText, contig: s.contig };
        // Coming back with the same alignment keeps the findings made on it.
        if (open(mine?.text === sent.text ? { ...sent, findings: findings.splice(0), pos } : sent)) agree()
    } else if (EXAMPLES[query.get('lib')] && open(EXAMPLES[query.get('lib')])) agree();
    else if (query.get('from') === 'studio') sayKept('The Studio could not pass its alignment on. It may be too large. Open its file here instead.')
}
begin();
addEventListener('resize', () => drawStrip());
document.addEventListener('themechange', () => drawStrip());
