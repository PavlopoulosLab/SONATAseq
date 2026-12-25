'use strict';
// Canvas drawings: alignment, piano roll, spectrum, statistics.
function surface(id, h) {
    let c = $(id),
        w = c.clientWidth || 800,
        d = Math.min(devicePixelRatio, 2);
    c.style.height = h + 'px';
    c.width = w * d;
    c.height = h * d;
    let g = c.getContext('2d');
    g.scale(d, d);
    g.font = '12px Arial, Helvetica, sans-serif';
    return [g, w]
}
// Canvas colours follow the theme; css/theme.css defines the --cv-* variables.
let teal, purple, amber, pink, P = {};

function paint() {
    const css = getComputedStyle(document.documentElement),
        v = n => css.getPropertyValue('--cv-' + n).trim();
    P = Object.fromEntries('bg grid text label cursor column shade gap gaptext celltext c mark'.split(' ').map(n => [n, v(n)]));
    teal = v('a');
    purple = v('g');
    amber = v('t');
    pink = v('snv')
}
paint();

function rect(g, color, x, y, w, h) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h)
}

function text(g, s, x, y, color = P.text) {
    g.fillStyle = color;
    g.fillText(s, x, y)
}
let first = 0,
    left = 0,
    cell = 22;

function draw() {
    if (!cols.length) return;
    let [o, w] = surface('overview', 53);
    for (let x = 0; x < w; x++) {
        let i = Math.floor(x * L / w),
            e = Math.max(i + 1, Math.floor((x + 1) * L / w)),
            c = cols[i],
            hi = c.h,
            low = c.low,
            snv = c.v.length;
        for (let y = i + 1; y < e; y++) {
            hi = Math.max(hi, cols[y].h);
            low ||= cols[y].low;
            snv ||= cols[y].v.length
        }
        rect(o, teal, x, 23 - c.share * 20, 1, c.share * 20);
        rect(o, purple, x, 26, 1, hi * 5);
        if (low) rect(o, amber, x, 48, 1, 4);
        if (snv) rect(o, pink, x, 0, 3, 47)
    }
    rect(o, P.shade, 0, 0, w * A / L, 53);
    rect(o, P.shade, w * (B + 1) / L, 0, w, 53);
    rect(o, P.cursor, w * (pos + .5) / L, 0, 2, 53);
    let [g, width] = surface('grid', 50 + rows.length * 25), z = cell = num('zoom');
    left = Math.min(145, width * .27);
    let count = Math.max(1, Math.floor((width - left) / z));
    first = clamp(pos - Math.floor(count * .33), 0, Math.max(0, L - count));
    rows.forEach((r, j) => text(g, (j === num('ref') ? '◆ ' : '') + r.name.slice(0, Math.floor(left / 7) - 3), 0, 40 + 25 * j, j === num('ref') ? teal : P.label));
    for (let i = first; i < Math.min(L, first + count); i++) {
        let c = cols[i],
            x = left + (i - first) * z;
        if (i === pos) rect(g, P.column, x, 0, z, 45 + 25 * rows.length);
        if (i === pos || (i + 1) % 5 === 0 && Math.abs(i - pos) > 2) text(g, i + 1, x, 14, i === pos ? P.cursor : undefined);
        if (c.low) rect(g, amber, x, 18, z, 3);
        if (c.v.length) text(g, '◆', x + 2, 22, pink);
        rows.forEach((r, j) => {
            let a = r.seq[i],
                y = 25 + 25 * j,
                color = gap(a) ? P.gap : ({
                    A: teal,
                    C: P.c,
                    T: amber,
                    U: amber,
                    G: purple
                })[a] || 'hsl(' + a.charCodeAt(0) * 47 % 360 + ' 59% 74%)';
            g.globalAlpha = i < A || i > B ? .25 : r.mute ? .36 : 1;
            rect(g, color, x + 1, y, z - 2, 21);
            text(g, a, x + z / 2 - 3.5, y + 15, gap(a) ? P.gaptext : P.celltext);
            if (!gap(a) && !gap(c.ref) && a !== c.ref) rect(g, P.mark, x + 2, y + 18, z - 4, 2);
            if (c.v.some(v => v.a.replace('U', 'T') === a.replace('U', 'T'))) rect(g, pink, x + 1, y, z - 2, 4);
            g.globalAlpha = 1
        })
    }
    $('seek').value = pos + 1;
    $('position').textContent = (pos + 1) + ' / ' + L;
    let c = cols[pos],
        cur = plan[pos - A];
    $('now').textContent = cur?.name || '';
    $('info').textContent = 'Ref ' + (c.coord ?? 'gap') + ' · ' + Object.entries(c.c).map(([k, v]) => k + '×' + v).join(' ') + ' · H ' + c.h.toFixed(2) + ' bits · ' + (c.low ? 'low complexity · ' : '') + c.v.map(x => x.r + '→' + x.a + ' · ').join('') + (cur?.a.filter(e => e.sound !== 'Drums').slice(0, 5).map(e => pitch(e.p) + ' ' + hz(e.p).toFixed(0) + ' Hz').join(' / ') || 'No pitched onset');
    if (page === 3) roll();
    if (page === 8) labDraw()
}

function band(i) {
    let [l, h] = [
        [20, 20000],
        [25, 240],
        [240, 2400],
        [2400, 16000],
        [100, 3600]
    ][i];
    $('lo').value = l;
    $('hi').value = h;
    $('bypass').checked = i === 0;
    filter();
    spectrum()
}
let logX = f => Math.log10(f / 20) / 3;

function roll() {
    let [g, w] = surface('roll', 140);
    rect(g, P.bg, 0, 0, w, 140);
    for (let x = 24; x <= 96; x += 12) {
        rect(g, P.grid, 0, 122 - (x - 24) * 1.5, w, 1);
        text(g, pitch(x), 0, 120 - (x - 24) * 1.5)
    }
    let factor = (w - 29) / plan.length,
        dt = timing().dt;
    for (let p of plan)
        for (let e of p.a)
            if (e.sound !== 'Drums') rect(g, e.src.startsWith('Row') || !['Harmony', 'Bass', 'Marker'].includes(e.src) ? teal : purple, 29 + factor * e.at / dt, clamp(120 - (e.p - 24) * 1.5, 1, 136), Math.max(1, factor * e.l / dt), 3);
    rect(g, P.cursor, 29 + (pos - A) * factor, 0, 1.5, 140)
}
let frame = 0;

function spectrum() {
    if (page !== 3) return;
    let [g, w] = surface('spectrum', 185), [u, width] = surface('wave', 86), l = logX(num('lo')) * w, h = logX(num('hi')) * w;
    rect(g, P.bg, 0, 0, w, 185);
    rect(u, P.bg, 0, 0, width, 86);
    if (chain) {
        let a = chain.an,
            bins = new Uint8Array(a.frequencyBinCount),
            wave = new Uint8Array(a.fftSize);
        a.getByteFrequencyData(bins);
        a.getByteTimeDomainData(wave);
        let step = chain.c.sampleRate / a.fftSize;
        let max = 0;
        for (let j = 2; j < bins.length; j++) {
            let x = logX(j * step) * w;
            if (bins[j] > bins[max]) max = j;
            rect(g, teal, x, 156 - bins[j] * .5, Math.max(1, logX((j + 1) * step) * w - x), bins[j] * .5)
        }
        $('peak').textContent = bins[max] ? 'Strongest bin ≈ ' + Math.round(max * step) + ' Hz' : 'Silence';
        u.beginPath();
        u.strokeStyle = teal;
        for (let i = 0; i < width; i++) u.lineTo(i, 43 + (wave[Math.floor(i * 2048 / width)] - 128) * .32);
        u.stroke();
        if (!(frame++ % 3)) {
            let c = $('gram'),
                z = c.getContext('2d');
            z.drawImage(c, -3, 0);
            for (let i = 0; i < 160; i++) {
                let b = bins[Math.round(20 * 1000 ** (i / 160) / step)] || 0;
                rect(z, 'hsl(' + (255 - b * .36) + ' 75% ' + (6 + b * .28) + '%)', 997, 159 - i, 3, 1)
            }
            for (let f of [50, 200, 1000, 5000, 15000]) text(z, f + ' Hz', 2, 159 - 155 * logX(f), 'white')
        }
    }
    if (!$('bypass').checked) {
        rect(g, P.shade, 0, 0, l, 156);
        rect(g, P.shade, h, 0, w - h, 156)
    }
    for (let x of [l, h]) rect(g, amber, x - 1, 0, 3, 156);
    for (let f of [20, 100, 500, 2000, 10000]) text(g, f, logX(f) * w, 176);
    if (!chain) roll()
}

function fourier() {
    let s = rows[num('ref')].seq.slice(A, B + 1).replace(/[-.*]/g, ''),
        n = s.length,
        N = 2 ** Math.ceil(Math.log2(Math.max(2, n))),
        P = new Float64Array(N / 2 + 1);
    for (let ch of new Set(s)) {
        let x = new Float64Array(N),
            y = new Float64Array(N),
            mu = s.split(ch).length - 1;
        for (let j = 0; j < n; j++) x[j] = +(s[j] === ch) - mu / n;
        for (let i = 1, j = 0; i < N; i++) {
            let bit = N >> 1;
            for (; j & bit; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j)[x[i], x[j]] = [x[j], x[i]]
        }
        for (let size = 2; size <= N; size *= 2)
            for (let k = 0; k < size / 2; k++) {
                let a = Math.cos(2 * Math.PI * k / size),
                    b = -Math.sin(2 * Math.PI * k / size);
                for (let j = k; j < N; j += size) {
                    let m = j + size / 2,
                        u = x[m] * a - y[m] * b,
                        v = x[m] * b + y[m] * a;
                    x[m] = x[j] - u;
                    y[m] = y[j] - v;
                    x[j] += u;
                    y[j] += v
                }
            }
        for (let i = 1; i <= N / 2; i++) P[i] += (x[i] ** 2 + y[i] ** 2) / (n * n)
    }
    seqSpec = Array.from(P, (p, i) => [i / N, N / i, p]).slice(1);
    return n
}

function analysis() {
    let n = fourier(),
        [g, w] = surface('fft', 180),
        max = Math.max(1e-12, ...seqSpec.map(x => x[2]));
    rect(g, P.bg, 0, 0, w, 180);
    for (let [f, period, p] of seqSpec) rect(g, teal, f * (w - 26) * 2, 148 - p / max * 134, Math.max(1, (w - 26) / seqSpec.length * .7), p / max * 134);
    for (let i = 0; i <= 5; i++) text(g, (i / 10).toFixed(1), i * (w - 26) / 5, 166);
    let peaks = seqSpec.filter((e, i, a) => e[2] > 1e-12 && e[2] > (a[i - 1]?.[2] || 0) && e[2] >= (a[i + 1]?.[2] || 0)).sort((a, b) => b[2] - a[2]).slice(0, 5);
    $('peaks').innerHTML = '<p>' + n + ' residues · Horizontal axis in cycles per residue · Relative bar height</p>' + (peaks.length ? table(['Cycles / residue', 'Period · residues', 'Power'], peaks.map(r => r.map(x => x.toPrecision(5)))) : 'No nonzero peak.');
    let regions = [];
    cols.forEach((c, i) => {
        if (!c.low) return;
        if (!i || !cols[i - 1].low) regions.push([i, i]);
        else regions.at(-1)[1] = i
    });
    $('regions').innerHTML = regions.length + ' highlighted runs · ' + regions.slice(0, 50).map(([a, b]) => '<button onclick="seek(' + a + ')">' + (a + 1) + '…' + (b + 1) + '</button>').join(' ');
    $('freq').innerHTML = table(['Letter', 'Count', 'Share', 'Distribution', 'Note', 'Hz'], Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, x]) => [k, x, pct(x / total), '<div class="meter"><div style="width:' + pct(x / total) + '"></div></div>', map[k] < 0 ? 'Rest' : pitch(map[k]), map[k] < 0 ? '' : hz(map[k]).toFixed(2)]));
    $('pairs').innerHTML = table(['Row', ...rows.map((r, j) => j + 1)], rows.map((r, j) => [(j + 1) + ' ' + esc(r.name), ...rows.map(t => {
        let m = 0,
            k = 0;
        for (let i = 0; i < L; i++)
            if (!gap(r.seq[i]) && !gap(t.seq[i])) {
                k++;
                m += r.seq[i] === t.seq[i]
            } return k ? pct(m / k) : 'NA'
    })]));
    $('columns').innerHTML = '<p>First 500 selected sites shown. Export the complete table under Export.</p>' + table(chdr, cols.slice(A, Math.min(B + 1, A + 500)).map((c, i) => [jumpLink(A + i), ...colrow(c, A + i).slice(1)]))
}
