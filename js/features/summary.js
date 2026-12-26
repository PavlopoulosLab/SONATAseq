'use strict';
// Under the alignment: conservation, consensus and occupancy, column by column. Over it: the whole alignment as one picture.
// The idea of these rows comes from Jalview. Like the rest of the viewer, they change nothing that plays.
const LANE_BAR = 18,
    LANE_LETTER = 13;

// The most common letters of a column. More than one when they share the lead.
const leaders = c => {
    const most = Math.max(0, ...Object.values(c.c));
    return Object.keys(c.c).filter(x => c.c[x] === most).sort()
};

const LANES = {
    Conservation: {
        color: () => purple,
        height: c => SS.conservation(c, rows.length).score / 11,
        // As in Jalview: * for one letter in every row, + when every property is kept.
        sign: c => ({ 11: '*', 10: '+' })[SS.conservation(c, rows.length).score] ?? String(SS.conservation(c, rows.length).score)
    },
    Consensus: { color: () => teal, height: c => c.n ? Math.max(...Object.values(c.c)) / rows.length : 0, sign: c => leaders(c).length > 1 ? '+' : leaders(c)[0] ?? '' },
    Occupancy: { color: () => P.text, height: c => c.n / rows.length }
};
// Nucleotides do not have the properties that conservation counts.
const summaryLanes = () => Object.keys(LANES).filter(name => name !== 'Conservation' || kind === 'Protein').map(name => ({ name, ...LANES[name] }));

function drawSummary(end) {
    const shown = $('summary').checked;
    $('gridFoot').hidden = !shown;
    if (!shown) return;
    const signs = cell >= 12,
        lanes = summaryLanes(),
        tall = lane => LANE_BAR + 3 + (signs && lane.sign ? LANE_LETTER : 0),
        high = 5 + lanes.reduce((n, lane) => n + tall(lane), 0),
        [g] = surface('gridFoot', high);
    // They stay in sight only where at least three sequences still fit over them.
    $('gridFoot').classList.toggle('after', $('gridBox').clientHeight - $('gridHead').clientHeight - high < (cell < 12 ? 45 : 75));
    g.font = '12px Arial, Helvetica, sans-serif';
    let y = 5;
    rect(g, P.grid, 0, 0, 4000, 1);
    if (pos >= first && pos < end) rect(g, P.column, left + (pos - first) * cell, 1, cell, 200);
    for (const lane of lanes) {
        const base = y + LANE_BAR;
        text(g, lane.name, 0, base - 4, P.label);
        for (let i = first; i < end; i++) {
            const x = left + (i - first) * cell,
                h = lane.height(cols[i]) * LANE_BAR;
            g.globalAlpha = i < A || i > B ? .25 : 1;
            rect(g, lane.color(), signs ? x + 1 : x, base - h, signs ? cell - 2 : cell, h);
            if (signs && lane.sign) text(g, lane.sign(cols[i]), x + cell / 2 - 4, base + LANE_LETTER - 2, P.label)
        }
        g.globalAlpha = 1;
        y += tall(lane)
    }
}

// The same in words, for the pointer.
function columnFacts(i) {
    const c = cols[i],
        n = rows.length,
        gaps = n - c.n,
        lead = leaders(c),
        out = [];
    if (kind === 'Protein') {
        const { score, always, never } = SS.conservation(c, n),
            why = [always.length && 'always ' + always.join(', '), never.length && 'never ' + never.join(', ')].filter(Boolean);
        out.push('Conservation ' + score + ' of 11' + (score < 11 && why.length ? ': ' + why.join('; ') : ''))
    }
    if (c.n) out.push(lead.join(' and ') + ' in ' + c.c[lead[0]] + ' of ' + n + ' rows' + (lead.length > 1 ? ' each' : ''));
    out.push(gaps ? gaps + (gaps === 1 ? ' gap' : ' gaps') : 'No gaps');
    return out.join('. ') + '.'
}
$('gridFoot').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !rows.length) return;
    const x = e.clientX - $('gridFoot').getBoundingClientRect().left - left,
        i = first + Math.floor(x / cell);
    $('cellInfo').textContent = x < 0 || i >= L ? '' : 'Column ' + (i + 1) + '. ' + columnFacts(i)
});
$('gridFoot').addEventListener('pointerleave', () => $('cellInfo').textContent = '');

// One small picture of every row and column, kept until something about it changes, because the overview is redrawn at every step.
let picture = null;
function drawWhole(o, w) {
    const order = viewOrder(),
        wide = Math.min(L, Math.floor(w)),
        key = [val('palette'), val('shade'), P.bg, teal, wide, order.join()].join('|');
    if (picture?.cols !== cols || picture.key !== key) {
        const canvas = document.createElement('canvas');
        canvas.width = wide;
        canvas.height = rows.length;
        const g = canvas.getContext('2d');
        order.forEach((j, line) => {
            for (let x = 0; x < wide; x++) {
                const i = Math.floor(x * L / wide),
                    a = rows[j].seq[i];
                rect(g, gap(a) ? P.gap : colorOf(a, i) ?? P.bg, x, line, 1, 1)
            }
        });
        picture = { cols, key, canvas }
    }
    o.imageSmoothingEnabled = false;
    o.drawImage(picture.canvas, 0, 0, w, 47)
}
