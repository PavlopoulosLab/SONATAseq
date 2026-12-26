'use strict';
// The folded map: the whole alignment along a Hilbert curve, with a ring at the current column.
const mapPicture = document.createElement('canvas');
let mapDrawn = null;

const mapFolds = () => val('folds') === 'Automatic' ? SS.hilbertFolds(L) : num('folds');

// What a cell shows: a color, and how strongly from 0 to 1.
function mapCell(from, to) {
    const part = cols.slice(from, to),
        mean = f => part.reduce((s, c) => s + f(c), 0) / part.length;
    if (part.some(c => c.v.length)) return [pink, 1];
    if (val('mapColor') === 'Gaps') return [amber, mean(c => 1 - c.n / rows.length)];
    if (val('mapColor') === 'Conservation') return [teal, mean(c => c.share * c.n / rows.length) ** 2];
    const a = part[0].ref;
    return gap(a) ? [P.gap, 1] : [val('palette') === 'Letters' ? themed(a) : colorOf(a, from) ?? P.grid, 1]
}

function drawMapPicture(size, folds) {
    const side = 2 ** folds,
        cells = 4 ** folds,
        z = size / side;
    mapPicture.width = mapPicture.height = size;
    const g = mapPicture.getContext('2d');
    rect(g, P.bg, 0, 0, size, size);
    for (let step = 0; step < cells; step++) {
        const [x, y] = SS.hilbertCell(step, folds),
            from = SS.hilbertColumn(step, cells, L),
            [color, strength] = mapCell(from, Math.max(from + 1, Math.floor((step + 1) * L / cells)));
        g.globalAlpha = (.08 + .92 * strength) * (from < A || from > B ? .3 : 1);
        rect(g, color, x * z, y * z, z + .3, z + .3)
    }
    g.globalAlpha = 1;
    // The folds themselves, while there is room to see them.
    if (z >= 9) {
        g.strokeStyle = P.text;
        g.globalAlpha = .55;
        g.beginPath();
        for (let step = 0; step < cells; step++) {
            const [x, y] = SS.hilbertCell(step, folds);
            g.lineTo((x + .5) * z, (y + .5) * z)
        }
        g.stroke();
        g.globalAlpha = 1
    }
}

function drawMap() {
    if (!$('mapBox').open || !cols.length) return;
    const size = Math.min(460, $('map2').parentElement.clientWidth || 460),
        folds = mapFolds(),
        cells = 4 ** folds,
        z = size / 2 ** folds,
        sharp = Math.min(devicePixelRatio, 2),
        key = [size, folds, sharp, val('mapColor'), val('palette'), A, B, P.bg].join('|');
    // Every load and every change of reference, first position, contig or variants makes a new list of hits.
    if (mapDrawn?.hits !== hits || mapDrawn.key !== key) {
        drawMapPicture(Math.round(size * sharp), folds);
        mapDrawn = { hits, key };
        const each = [Math.floor(L / cells), Math.ceil(L / cells)],
            most = Math.ceil(cells / L),
            least = Math.floor(cells / L),
            range = (a, b, one) => (a === b ? a : a + ' to ' + b) + ' ' + (b === 1 ? one : one + 's');
        $('mapInfo').textContent = range(folds, folds, 'fold') + ', ' + cells.toLocaleString('en') + ' cells. ' + (cells < L ? 'Each cell covers ' + range(...each, 'column') : 'Each column fills ' + range(least, most, 'cell')) + '. Imported variants are pink.'
    }
    const canvas = $('map2');
    canvas.style.width = canvas.style.height = size + 'px';
    canvas.width = canvas.height = size * sharp;
    const g = canvas.getContext('2d'),
        middle = step => SS.hilbertCell(step, folds).map(v => (v + .5) * z),
        here = SS.hilbertStart(pos, cells, L);
    g.drawImage(mapPicture, 0, 0);
    g.scale(sharp, sharp);
    // The part shown in the alignment above: the rest is dimmed, and a line runs around it.
    const [start, end] = SS.hilbertSpan(first, viewEnd, cells, L);
    if (end - start < cells) {
        g.globalAlpha = .45;
        for (let step = 0; step < cells; step++)
            if (step < start || step >= end) {
                const [x, y] = SS.hilbertCell(step, folds);
                rect(g, P.bg, x * z, y * z, z + .3, z + .3)
            }
        g.globalAlpha = 1;
        g.lineCap = 'round';
        const edges = SS.hilbertOutline(start, end, folds);
        for (const [color, width] of [[P.bg, 5], [P.cursor, 2.5]]) {
            g.strokeStyle = color;
            g.lineWidth = width;
            g.beginPath();
            for (const [p, q] of edges) {
                g.moveTo(p[0] * z, p[1] * z);
                g.lineTo(q[0] * z, q[1] * z)
            }
            g.stroke()
        }
    }
    $('mapView').textContent = 'In view above: columns ' + (first + 1).toLocaleString('en') + ' to ' + viewEnd.toLocaleString('en') + ' of ' + L.toLocaleString('en') + (end - start < cells ? ', outlined on the map.' : ', the whole alignment.');
    // Where the curve starts and ends.
    g.font = '700 12px Arial';
    for (const [step, words] of [[0, 'Start 1'], [cells - 1, 'End ' + L]]) {
        const [cx, cy] = middle(step),
            wide = SS.textWidth(words, 13) + 12,
            left = clamp(cx - wide / 2, 2, size - wide - 2),
            top = clamp(cy - 9, 2, size - 20);
        rect(g, P.text, left, top, wide, 18);
        text(g, words, left + 6, top + 13, P.bg)
    }
    // The ring goes last, so the labels never cover it.
    const [x, y] = middle(here);
    for (const [color, width] of [[P.bg, 6], [P.cursor, 3]]) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.arc(x, y, Math.max(8, z * .7), 0, 7);
        g.stroke()
    }
}

// The map is under the letters, so this leads there from the live score.
$('mapShow').onclick = () => {
    $('mapBox').open = true;
    // Drawn first, so that the page knows how tall the map is.
    drawMap();
    $('mapBox').scrollIntoView({ block: 'start' })
};
for (const id of ['mapColor', 'folds']) $(id).addEventListener('change', drawMap);
$('map2').onclick = e => {
    const box = $('map2').getBoundingClientRect(),
        folds = mapFolds(),
        side = 2 ** folds,
        [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height].map(v => clamp(Math.floor(v * side), 0, side - 1)),
        i = SS.hilbertColumn(SS.hilbertStep(x, y, folds), 4 ** folds, L);
    if (i < A || i > B) return tell('That column is outside the selected range.');
    seek(i)
};
