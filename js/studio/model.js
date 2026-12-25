'use strict';
// Alignment state, loading, variants, mixer and presets.
let rows = [],
    cols = [],
    L = 0,
    A = 0,
    B = 0,
    pos = 0,
    kind = '',
    total = 0,
    counts = {},
    map = {},
    hits = [],
    raw = '',
    label = '',
    variantText = '',
    seqSpec = [],
    manual = [],
    plan = [],
    timer, ctx, chain, playing = false,
    start = 0,
    last = 0,
    epoch = 0,
    anchor = null;
const rnd = (x) => {
    x = Math.imul(x ^ x >>> 16, 0x45d9f3b);
    x = Math.imul(x ^ x >>> 16, 0x45d9f3b);
    return ((x ^ x >>> 16) >>> 0) / 4294967296
};
const demos = [
    ['Island quartet', 'DNA', 'ACGTTGCAAGCTTGAC', 6, 4, 0],
    ['Variant walk', 'DNA', 'ACGT--GATCTAGCTA', 6, 5, 3],
    ['Triplet pulse', 'DNA', 'ACG', 32, 6, 6],
    ['Shuffled triplets', 'DNA', 'ACG', 32, 6, 6],
    ['Quiet repeats', 'Protein', 'GASGGASGGTPTQLVW', 6, 6, 1],
    ['Amino acid palette', 'Protein', 'ACDEFGHIKLMNPQRSTVWY', 6, 8, 2],
    ['Gap echoes', 'RNA', 'AUGCUUACGGAUCUAG', 6, 7, 5],
    ['Low complexity', 'DNA', 'GTCACGTAAAAAAAAAAAAAAAAAAGTCAGCT', 4, 6, 7],
    ['Polymer waltz', 'Protein', 'MGLKTAFENPQRSVYAHW', 6, 5, 5],
    ['Seven steps', 'RNA', 'AUGCCGU', 16, 4, 9],
    ['Conserved blocks', 'Protein', 'VLIAGKSTGDAWQFYP', 8, 9, 12],
    ['Long ensemble', 'DNA', 'ATCGGCTAATGCGTAA', 32, 12, 11],
    ['Sparse duet', 'RNA', 'UGCAACGU', 12, 2, 4],
    ['Every letter', 'Protein', 'ACDEFGHIKLMNPQRSTVWY', 8, 5, 10]
];
$('example').innerHTML = opts(demos.map(d => d[0] + ' · ' + d[1]));

function demo(i) {
    let [name, k, m, n, r, st] = demos[i], base = m.repeat(n).split(''), abc = k === 'Protein' ? 'ACDEFGHIKLMNPQRSTVWY' : k === 'DNA' ? 'ACGT' : 'ACGU';
    if (i === 3)
        for (let j = base.length - 1; j; j--) {
            let a = Math.floor(rnd(j * 997) * (j + 1));
            [base[a], base[j]] = [base[j], base[a]]
        }
    let src = Array.from({
        length: r
    }, (_, j) => '>' + (j ? 'Member ' + (j + 1) : 'Reference') + '\n' + base.map((c, h) => {
        if (!j || i === 10 && h % 32 < 16) return c;
        let u = rnd(19 + j * 797 + h * 63 + i * 75);
        return u < (i === 6 ? .26 : .045) ? '-' : u < .33 ? abc[Math.floor(rnd(j * 771 + h) * abc.length)] : c
    }).join('')).join('\n');
    $('type').value = k;
    load(src, name + ' · synthetic');
    preset(st);
    if (i === 1) {
        $('variants').value = 'CHROM,POS,REF,ALT\ndemo,2,C,T\ndemo,5,G,A\ndemo,8,C,T\ndemo,16,C,G';
        variants()
    }
}

const entropy = SS.entropy;

function load(src, title) {
    const read = SS.readAlignment(src, val('type'));
    src = read.text;
    stop();
    marks = [];
    $('regionResults').innerHTML = '';
    if (bioID() >= 0) $('mode').value = 'Direct';
    rows = read.rows;
    L = read.length;
    kind = read.kind;
    const pad = read.padded;
    raw = src;
    label = title;
    $('input').value = src;
    $('msg').textContent = pad ? 'Unequal lengths. Shorter rows padded at the right.' : 'Loaded ' + rows.length + ' rows' + (read.format ? ' from ' + read.format + ' format' : '') + '.' + (read.note ? ' ' + read.note : '');
    $('dataLabel').innerHTML = SS.sourceHtml(title + (pad ? ' · right padded' : ''));
    $('alphabet').textContent = kind;
    $('ref').innerHTML = rows.map((r, j) => '<option value="' + j + '">' + (j + 1) + ' · ' + esc(r.name) + '</option>').join('');
    $('origin').value = 1;
    $('contig').value = $('variants').value = $('stops').value = '';
    A = pos = 0;
    B = L - 1;
    anchor = null;
    $('seek').max = L;
    $('from').value = 1;
    $('to').value = L;
    cols = read.columns;
    counts = {};
    total = 0;
    for (const c of cols) {
        total += c.n;
        for (const x in c.c) counts[x] = (counts[x] || 0) + c.c[x]
    }
    variants();
    assign();
    remap();
    refresh()
}

function variants() {
    const first = Math.max(1, Math.floor(num('origin') || 1)),
        ref = rows[num('ref')].seq,
        idx = [];
    variantText = val('variants').trim();
    $('origin').value = first;
    SS.numberColumns(cols, rows[num('ref')].seq, first);
    cols.forEach((c, i) => {
        c.low = false;
        c.local = null;
        if (c.coord !== null) idx.push(i)
    });
    let w = num('win'),
        half = w >> 1,
        bag = {};
    for (let k = 0; k < idx.length; k++) {
        let x = ref[idx[k]];
        bag[x] = (bag[x] || 0) + 1;
        if (k >= w) {
            let y = ref[idx[k - w]];
            if (!--bag[y]) delete bag[y]
        }
        if (k >= w - 1) {
            let c = cols[idx[k - half]];
            c.local = entropy(Object.values(bag));
            c.low = c.local <= num('threshold')
        }
    }
    const { found, issues } = SS.placeVariants(cols, kind, variantText, val('contig').trim());
    hits = found;
    $('report').textContent = hits.length + ' mapped alternate alleles · ' + Object.entries(issues).map(([k, n]) => k + ' (' + n + ')').join(' · ');
    $('variantTable').innerHTML = hits.length ? table(['Contig', 'Position', 'REF', 'ALT', 'ID', 'Column', 'ALT in rows'], hits.slice(0, 500).map(x => [esc(x.chr), x.p, x.r, x.a, esc(x.id), jumpLink(x.i), rows.filter(r => r.seq[x.i].replace('U', 'T') === x.a.replace('U', 'T')).length])) : '';
    $('stats').innerHTML = [
        ['Sequences', rows.length],
        ['Columns', L],
        ['Conserved', cols.filter(c => c.conserved).length],
        ['Variable', cols.filter(c => c.variable).length],
        ['Missing', pct(1 - total / (L * rows.length))],
        ['SNV sites', cols.filter(c => c.v.length).length]
    ].map(([k, v]) => '<div class="stat"><strong>' + v + '</strong><small>' + k + '</small></div>').join('')
}

function table(h, r) {
    return '<table><thead><tr>' + h.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + r.map(a => '<tr>' + a.map(x => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
}
const jumpLink = i => '<button ' + act('show', i) + '>' + (i + 1) + '</button>';
const roles = ['Lead', 'Answer', 'Pulse', 'Anchor', 'Sustain', 'Spark'];

function assign() {
    rows.forEach((r, i) => Object.assign(r, seat($('style').selectedIndex, i)));
    mixer()
}

// The instrument and place in the mix that a style gives a row.
function seat(style, i) {
    return {
        sound: styles[style][6].split('|')[i % 6],
        role: roles[i % 6],
        octave: 0,
        level: i === 0 ? 90 : i < 6 ? 54 : 34,
        pan: i === 0 ? 0 : (i % 2 ? -1 : 1) * (25 + i * 11 % 54),
        mute: false,
        solo: false
    }
}

function mixer() {
    $('mixer').innerHTML = table(['Sequence', 'Sound', 'Role', 'Octave', 'Level', 'Pan', 'Mute', 'Solo'], rows.map((r, i) => [SS.sourceHtml(r.name), ...['sound', 'role', 'octave', 'level', 'pan', 'mute', 'solo'].map((k, j) => {
        let a = ' aria-label="' + k + ' ' + (i + 1) + '" data-edit="' + i + ' ' + k + '"';
        return j < 3 ? '<select' + a + '>' + opts([instruments, roles, [-3, -2, -1, 0, 1, 2, 3]][j]).replace('>' + r[k] + '</option>', ' selected>' + r[k] + '</option>') + '</select>' : j < 5 ? '<input type="range" min="' + (j === 4 ? -100 : 0) + '" max="100" value="' + r[k] + '"' + a + '>' : '<input type="checkbox" ' + (r[k] ? 'checked' : '') + a + '>'
    })]))
}

// Whether the mixer lets a row through.
const isHeard = (r, _, all = rows) => !r.mute && r.level > 0 && (r.solo || !all.some(x => x.solo));

function edit(i, k, e) {
    rows[i][k] = e.type === 'checkbox' ? e.checked : ['level', 'pan', 'octave'].includes(k) ? +e.value : e.value;
    refresh()
}

function remap() {
    const orders = SS.NOTE_ORDERS[kind],
        chosen = val('mapBy');
    if ($('mapBy').options.length !== Object.keys(orders).length || !Array.from($('mapBy').options).every(o => o.value in orders)) {
        $('mapBy').innerHTML = opts(Object.keys(orders));
        $('mapBy').value = chosen in orders ? chosen : 'Alphabetical'
    }
    map = notesFor(orders[val('mapBy')], Object.keys(counts).sort());
    renderMap()
}

// Gives letters notes from the chosen key and palette, in the order given.
function notesFor(order, others = []) {
    const sc = scales[val('scale')],
        out = {};
    [...order, ...others.filter(x => !order.includes(x))].forEach((x, i) => {
        if (x !== '.') out[x] = 48 + names.indexOf(val('key')) + sc[i % sc.length] + 12 * Math.floor(i / sc.length)
    });
    return out
}

function renderMap() {
    $('map').innerHTML = Object.keys(map).map(x => '<div class="row compact" style="--letter:' + SS.letterColor(x) + ';--high:' + (map[x] < 0 ? 0 : Math.round(clamp((map[x] - 36) / 72, .04, 1) * 100)) + '%"><button ' + act('hear', x) + '>' + x + '</button><select aria-label="Note for ' + x + '" data-note="' + x + '">' + [-1, ...Array.from({
        length: 96
    }, (_, i) => i + 24)].map(n => '<option value="' + n + '" ' + (n === map[x] ? 'selected' : '') + '>' + (n < 0 ? 'Rest' : pitch(n)) + '</option>').join('') + '</select></div>').join('')
}

const progressions = ['1564', '1645', '2511', '1451', '1625', '1415', '111144115451', '1111', '1541'];

// The settings a style stands for.
function presetValues(i) {
    let [s, b, t, k, sc, pr, inst] = styles[i], anal = i >= 13;
    return {
        mode: anal ? i === 13 ? 'Direct' : 'Differences' : 'Arranged',
        tempo: t,
        key: k,
        scale: sc,
        beat: b,
        meter: i === 5 ? '3/4' : i === 8 ? '6/8' : i === 9 ? '7/8' : '4/4',
        step: i === 1 ? 'Quarter note' : 'Eighth note',
        oct: 0,
        form: anal ? 'Rows only' : i === 2 || i === 5 ? 'Trade phrases' : 'Build & resolve',
        swing: [2, 10].includes(i) ? 55 : i === 7 ? 30 : 0,
        human: anal ? 0 : 6,
        space: anal ? 0 : i === 1 ? 42 : 16,
        sustain: i === 1 ? 155 : anal ? 75 : 85,
        phrase: 4,
        breath: anal ? 0 : 1,
        drop: 0,
        random: 0,
        mask: 'Every column',
        density: anal ? 100 : 85,
        back0: 52,
        back1: 64,
        back2: [1, 12].includes(i) ? 0 : 54,
        sound0: inst.split('|')[2],
        sound1: inst.split('|')[3],
        sound2: i === 6 ? 'Electronic' : [2, 4, 7].includes(i) ? 'Soft brushes' : 'Studio kit',
        accent: 0,
        stops: '',
        ...anal ? Object.fromEntries(FX.map(id => [id, 0])) : {},
        prog: $('prog').options[Math.max(0, progressions.indexOf(pr))].value
    }
}

function preset(i) {
    $('style').selectedIndex = i;
    let v = presetValues(i);
    for (let k in v) $(k).value = v[k];
    $('desc').textContent = styles[i][7];
    $('p0').querySelectorAll('.choices button').forEach((x, j) => x.classList.toggle('sel', i === j));
    assign();
    remap();
    refresh()
}
