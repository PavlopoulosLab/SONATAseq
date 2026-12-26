'use strict';
// The alignment viewer: palettes, sequence logo, row order, motif search and the cell under the pointer.
// It changes what is shown, never what plays. The rows under the alignment and the overview of all of it are in summary.js.
let colors = [],
    colorsFor = null,
    order = [],
    orderFor = null,
    motifHits = [],
    motifCells = [],
    motifAsked = '',
    paletteKind = null,
    treeRoom = 0;
const LOGO = 58;

// What the palette says about a letter in a column. On the screen the Letters palette follows the theme.
function paletteColor(letter, i, printed) {
    const name = look('palette');
    return name === 'Letters' && !printed ? gap(letter) ? null : themed(letter) : SS.PALETTES[name].color(letter, cols[i], rows.length, kind)
}

// The same as it is shown: faded or left out where the shading says so. Kept, because drawing asks for thousands at a time.
function colorOf(letter, i, printed = false) {
    const paper = printed ? '#ffffff' : P.bg,
        shade = look('shade'),
        key = [look('palette'), kind, shade, paper].join();
    if (colorsFor?.cols !== cols || colorsFor.key !== key) {
        colors = [];
        colorsFor = { cols, key }
    }
    const seen = colors[i] ??= {};
    if (!(letter in seen)) {
        const color = paletteColor(letter, i, printed),
            strength = color ? SS.shadeOf(shade, letter, cols[i], rows.length, kind) : 0;
        seen[letter] = !strength ? null : strength === 1 ? color : SS.mix(color, strength, paper)
    }
    return seen[letter]
}

function viewOrder() {
    const key = look('rowOrder') + val('ref');
    if (orderFor?.rows !== rows || orderFor.key !== key) {
        order = treeShown() ? SS.treeLeaves(rowTree()) : SS.orderRows(rows, look('rowOrder'), num('ref'));
        orderFor = { rows, key }
    }
    return order
}

// Screen colors of the Letters palette follow the theme. Other palettes are the same in both themes.
const themed = a => ({ A: teal, C: P.c, T: amber, U: amber, G: purple })[a] || SS.letterColor(a);

function drawLogo(g, i, x, z, base) {
    const scale = (LOGO - 4) / SS.logoTop(kind);
    let y = base;
    // Smallest at the bottom, so the most common letter is on top.
    for (const { letter, bits } of SS.logo(cols[i], kind, rows.length).reverse()) {
        const h = bits * scale,
            color = paletteColor(letter, i) ?? P.text;
        if (h < .5) continue;
        if (z < 12 || h < 4) rect(g, color, x, y - h, Math.max(1, z - 1), h);
        else {
            g.save();
            g.font = 'bold 20px Arial, Helvetica, sans-serif';
            g.translate(x + 1, y);
            g.scale((z - 2) / g.measureText(letter).width, h / 14.4);
            text(g, letter, 0, 0, color);
            g.restore()
        }
        y -= h
    }
}

// Draws the rows around the cursor, and on the overview (o, w wide) a box around the part that is shown.
function drawGrid(o, w) {
    fillPalettes();
    const z = cell = num('zoom'),
        small = z < 12,
        step = small ? 15 : 25,
        tall = step - 4,
        logo = look('logo'),
        names = viewOrder(),
        reference = num('ref'),
        different = look('letters') === 'Only differences',
        science = view === 'science',
        plain = look('palette') === 'Letters' && look('shade') === 'Everywhere',
        [head, width] = surface('gridHead', 24 + (logo ? LOGO + 4 : 0)),
        audible = rows.map(isHeard),
        [g] = surface('grid', 1 + rows.length * step),
        base = 24 + LOGO;
    treeRoom = treeRoomFor(width);
    left = Math.min(158, width * .3) + treeRoom;
    drawTree(g, treeRoom, step);
    const count = Math.max(1, Math.floor((width - left) / z));
    first = clamp(pos - Math.floor(count * .33), 0, Math.max(0, L - count));
    const end = viewEnd = Math.min(L, first + count),
        gapEvery = [5, 10, 50, 100].find(n => n * z > 40) ?? 100;
    o.strokeStyle = P.cursor;
    o.lineWidth = 1;
    o.strokeRect(w * first / L + .5, .5, Math.max(3, w * (end - first) / L - 1), 52);
    if (logo) text(head, 'Logo, ' + SS.logoTop(kind).toFixed(1) + ' bits', 0, base - 4, P.label);
    names.forEach((j, line) => {
        g.globalAlpha = audible[j] ? 1 : .45;
        text(g, (j === reference ? '◆ ' : '') + rows[j].name.slice(0, Math.floor((left - treeRoom) / 7) - 3), treeRoom, step * line + (small ? 11 : 15), j === reference ? teal : P.label);
        g.globalAlpha = 1
    });
    for (let i = first; i < end; i++) {
        const c = cols[i],
            x = left + (i - first) * z;
        if (i === pos) {
            rect(head, P.column, x, 0, z, 90);
            rect(g, P.column, x, 0, z, step * rows.length)
        }
        if (i === pos || (i + 1) % gapEvery === 0 && Math.abs(i - pos) * z > 34) text(head, i + 1, x, 14, i === pos ? P.cursor : undefined);
        if (science && c.low) rect(head, amber, x, 18, z, 3);
        if (science && c.v.length) small ? rect(head, pink, x, 17, Math.max(2, z - 1), 6) : text(head, '◆', x + 2, 23, pink);
        if (logo) drawLogo(head, i, x, z, base);
        names.forEach((j, line) => {
            const r = rows[j],
                a = r.seq[i],
                y = 1 + step * line,
                same = different && j !== reference && a === c.ref && !gap(a),
                color = same ? null : gap(a) ? P.gap : colorOf(a, i);
            g.globalAlpha = i < A || i > B ? .25 : science && motifHits.length && !motifCells[j]?.has(i) ? .3 : !audible[j] ? .36 : 1;
            if (color) rect(g, color, small ? x : x + 1, y, small ? z : z - 2, tall);
            if (!small) text(g, same ? '·' : a, x + z / 2 - 4, y + 15, same || !color ? P.label : gap(a) ? P.gaptext : plain ? P.celltext : SS.inkOn(color));
            if (science && !small && !same && !gap(a) && !gap(c.ref) && a !== c.ref) rect(g, plain || !color ? P.mark : SS.inkOn(color), x + 2, y + 18, z - 4, 2);
            if (science && c.v.some(v => v.a.replace('U', 'T') === a.replace('U', 'T'))) rect(g, pink, x + (small ? 0 : 1), y, small ? z : z - 2, 4);
            g.globalAlpha = 1
        })
    }
    drawKnown();
    drawSummary(end);
    const here = cols[pos],
        name = rows[reference].name.slice(0, 40);
    $('place').textContent = 'Column ' + (pos + 1) + ' of ' + L + ', ' + Math.round((pos + 1) / L * 100) + '% of the way.' + (science ? ' ' + name + ': ' + (here.coord === null ? 'gap.' : here.ref + ', position ' + here.coord + '.') : '')
}

function showKey() {
    const name = val('palette'),
        palette = SS.PALETTES[name];
    $('paletteKey').replaceChildren(...palette.legend(kind).map(([label, color]) => {
        const item = document.createElement('span'),
            box = document.createElement('i');
        box.style.background = color;
        item.append(box, label + ' ');
        return item
    }), [palette.note, val('shade') === 'Everywhere' ? '' : 'Colors shown: ' + val('shade').toLowerCase() + '.'].filter(Boolean).join(' '))
}

// Each kind of sequence has its own palettes. A choice that suits both is kept.
function fillPalettes() {
    if (paletteKind === kind) return;
    paletteKind = kind;
    const names = SS.palettesFor(kind),
        chosen = val('palette');
    $('palette').innerHTML = opts(names);
    $('palette').value = names.includes(chosen) ? chosen : 'Letters';
    showKey()
}

function showMotif(hits) {
    motifHits = hits;
    motifCells = [];
    for (const c of cols) c.motif = false;
    for (const h of hits) {
        cols[h.from].motif = true;
        for (const i of h.columns)(motifCells[h.row] ??= new Set).add(i)
    }
}

// The first press goes to the next match from here, further presses to the ones after it.
$('find').onclick = () => {
    const asked = val('motif').trim(),
        repeat = asked === motifAsked && motifHits.length > 0;
    if (!repeat) {
        motifAsked = asked;
        $('motifInfo').textContent = '';
        try {
            showMotif(asked ? SS.findMotif(rows, asked, kind) : [])
        } catch (e) {
            showMotif([]);
            $('motifInfo').textContent = e.message;
            return draw()
        }
        if (!asked) return draw();
        const n = motifHits.length,
            where = new Set(motifHits.map(h => h.row)).size;
        $('motifInfo').textContent = n ? n + (n === 1 ? ' match' : ' matches') + ' in ' + where + (where === 1 ? ' sequence' : ' sequences') : 'No match'
    }
    const starts = [...new Set(motifHits.map(h => h.from))].filter(i => i >= A && i <= B).sort((a, b) => a - b);
    if (starts.length) seek(starts.find(i => repeat ? i > pos : i >= pos) ?? starts[0]);
    else draw()
};
$('motif').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('find').click()
});
$('motif').addEventListener('input', () => {
    if (!val('motif').trim() && motifAsked) $('find').click()
});

for (const id of ['palette', 'shade', 'letters', 'rowOrder', 'logo', 'summary', 'overviewAs']) $(id).addEventListener('change', () => {
    showKey();
    draw()
});

const loadBeforeViewer = load;
load = function(src, title) {
    loadBeforeViewer(src, title);
    showMotif([]);
    motifAsked = '';
    $('motifInfo').textContent = $('cellInfo').textContent = '';
    fillPalettes()
};
// Sessions, links and undo set the menus without a change event.
const refreshBeforeViewer = refresh;
refresh = function() {
    refreshBeforeViewer();
    showKey()
};

$('grid').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !rows.length) return;
    const box = $('grid').getBoundingClientRect(),
        i = first + Math.floor((e.clientX - box.left - left) / cell),
        r = rows[viewOrder()[Math.floor((e.clientY - box.top) / (cell < 12 ? 15 : 25))]];
    if (!r || e.clientX - box.left < left || i >= L) return $('cellInfo').textContent = '';
    const at = Array.from(r.seq.slice(0, i + 1)).filter(x => !gap(x)).length;
    $('cellInfo').textContent = 'Pointer: ' + r.name + ', column ' + (i + 1) + ', ' + (gap(r.seq[i]) ? 'gap' : r.seq[i] + ', letter ' + at)
});
$('grid').addEventListener('pointerleave', () => $('cellInfo').textContent = '');

// The alignment or the sheet music on the whole window. The bar with Play stays.
function enlarge(on) {
    if (on === document.body.classList.contains('bigView')) return;
    document.body.classList.toggle('bigView', on);
    for (const [id, word] of [['enlarge', 'Enlarge'], ['sheetWhole', 'Expand']]) {
        $(id).setAttribute('aria-pressed', String(on));
        $(id).textContent = on ? 'Back to normal' : word
    }
    draw();
    drawScore();
    resizeSheet(sheetSize)
}
$('enlarge').onclick = $('sheetWhole').onclick = () => enlarge(!document.body.classList.contains('bigView'));
window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('bigView') && !document.querySelector('dialog[open]')) enlarge(false)
});
