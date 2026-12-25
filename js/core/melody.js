'use strict';
// Methods of music analysis applied to sequences. Sequences are given without gaps.
(() => {
    const SS = globalThis.SS ||= {};

    // Calls back with every window on every diagonal: the two places and the share of equal letters.
    function diagonals(seq, width, see) {
        const n = seq.length;
        for (let lag = 1; lag + width <= n; lag++) {
            let same = 0;
            for (let i = 0; i + lag < n; i++) {
                same += seq[i] === seq[i + lag];
                if (i >= width) same -= seq[i - width] === seq[i - width + lag];
                if (i >= width - 1) see(i - width + 1, lag, same / width)
            }
        }
    }

    // The self-similarity matrix, averaged over a window along each diagonal and shrunk to `size` cells a side.
    // Each cell keeps its best value, so a thin repeat does not disappear.
    SS.selfSimilarity = (seq, width, size) => {
        const n = seq.length;
        size = Math.min(size, n);
        const cells = new Float32Array(size * size),
            bin = i => Math.min(size - 1, Math.floor(i * size / n)),
            put = (a, b, v) => {
                const k = bin(a) * size + bin(b);
                if (v > cells[k]) cells[k] = v
            };
        for (let i = 0; i < n; i++) put(i, i, 1);
        diagonals(seq, width, (i, lag, share) => {
            const mid = i + (width >> 1);
            put(mid, mid + lag, share);
            put(mid + lag, mid, share)
        });
        return { size, cells: Array.from(cells) }
    };

    // Stretches that come back later: { from, to, again, same }, the longest first.
    // A stretch that lies inside a better one is left out.
    SS.repeats = (seq, width, least, most = 30) => {
        const runs = [];
        let run = null;
        const close = () => {
            if (!run) return;
            // Mismatches at the ends belong to the window, not to the repeat.
            let { from, to, lag } = run;
            while (from < to && seq[from] !== seq[from + lag]) from++;
            while (to > from && seq[to] !== seq[to + lag]) to--;
            let same = 0;
            for (let i = from; i <= to; i++) same += seq[i] === seq[i + lag];
            runs.push({ from, to, again: from + lag, same: same / (to - from + 1) });
            run = null
        };
        diagonals(seq, width, (i, lag, share) => {
            if (run && (run.lag !== lag || i > run.next)) close();
            if (share < least - 1e-9) return;
            run ??= { from: i, lag };
            run.to = i + width - 1;
            run.next = i + 1
        });
        close();
        const kept = [];
        for (const r of runs.sort((a, b) => (b.to - b.from) * b.same - (a.to - a.from) * a.same)) {
            const size = r.to - r.from + 1,
                shares = (a, b) => Math.max(0, Math.min(a + size, b.end) - Math.max(a, b.start)) / size;
            // The same letters shifted a little, or a piece of a repeat already listed.
            if (kept.some(k => shares(r.from, { start: k.from, end: k.to + 1 }) > .5 && shares(r.again, { start: k.again, end: k.again + k.to - k.from + 1 }) > .5)) continue;
            kept.push(r);
            if (kept.length >= most) break
        }
        return kept
    };

    // Dynamic time warping: the mean distance in semitones along the best path that lines two melodies up.
    // One melody may linger while the other moves on, as when a tune is played slower.
    SS.warp = (a, b) => {
        const m = b.length;
        let cost = new Float64Array(m + 1).fill(Infinity),
            steps = new Int32Array(m + 1);
        cost[0] = 0;
        for (let i = 1; i <= a.length; i++) {
            const c = new Float64Array(m + 1).fill(Infinity),
                s = new Int32Array(m + 1);
            for (let j = 1; j <= m; j++) {
                let from = cost[j - 1],
                    count = steps[j - 1];
                if (cost[j] < from) [from, count] = [cost[j], steps[j]];
                if (c[j - 1] < from) [from, count] = [c[j - 1], s[j - 1]];
                c[j] = from + Math.abs(a[i - 1] - b[j - 1]);
                s[j] = count + 1
            }
            [cost, steps] = [c, s]
        }
        return { distance: steps[m] ? cost[m] / steps[m] : null }
    };

    // The share of the notes that fall on each of the 12 note names, whatever the octave.
    SS.chroma = notes => {
        const out = Array(12).fill(0);
        for (const p of notes) out[p % 12] += 1 / notes.length;
        return out
    };
    // Cosine similarity: 1 for the same proportions, 0 for nothing in common.
    SS.likeness = (a, b) => {
        let ab = 0,
            aa = 0,
            bb = 0;
        a.forEach((x, i) => {
            ab += x * b[i];
            aa += x * x;
            bb += b[i] * b[i]
        });
        return aa && bb ? Math.round(ab / Math.sqrt(aa * bb) * 1e12) / 1e12 : 0
    };

    // How strongly each period is present around each place (a Morlet wavelet on the letters: longer periods are
    // measured over longer stretches), and the spectral entropy there from 0, one clear period, to 1, none.
    SS.localPeriods = (seq, periods, points = 400) => {
        const n = seq.length,
            step = Math.max(1, Math.ceil(n / points)),
            kinds = [...new Set(seq)],
            places = Array.from({ length: Math.ceil(n / step) }, (_, k) => k * step),
            power = periods.map(period => {
                const spread = 2.5 * period,
                    reach = Math.ceil(2.5 * spread),
                    shape = Array.from({ length: 2 * reach + 1 }, (_, k) => {
                        const t = k - reach,
                            g = Math.exp(-.5 * (t / spread) ** 2);
                        return [g, g * Math.cos(2 * Math.PI * t / period), g * Math.sin(2 * Math.PI * t / period)]
                    });
                return places.map(at => {
                    const sums = new Map(kinds.map(x => [x, [0, 0, 0]])),
                        all = [0, 0, 0];
                    for (let k = Math.max(0, reach - at); k <= 2 * reach && at + k - reach < n; k++) {
                        const s = sums.get(seq[at + k - reach]),
                            w = shape[k];
                        for (let q = 0; q < 3; q++) {
                            s[q] += w[q];
                            all[q] += w[q]
                        }
                    }
                    let total = 0;
                    // Without its average, a letter that is merely common does not count as a rhythm.
                    for (const [g, c, d] of sums.values()) {
                        const mean = g / all[0];
                        total += (c - mean * all[1]) ** 2 + (d - mean * all[2]) ** 2
                    }
                    return total / all[0] ** 2
                })
            }),
            entropy = places.map((_, i) => {
                const list = power.map(r => r[i]),
                    sum = list.reduce((a, b) => a + b, 0);
                return sum ? -list.reduce((h, v) => v ? h + v / sum * Math.log(v / sum) : h, 0) / Math.log(list.length) : 1
            });
        return { periods, step, power, entropy }
    };

    // How often each word of k bases occurs, in alphabetical order. The genomic signature of a sequence.
    // `both` adds the other strand, because which strand of a DNA was written down is an accident.
    SS.signature = (seq, k, both) => {
        const bases = 'ACGT',
            one = Array.from(seq).filter(x => !SS.isGap(x)).join('').replace(/U/g, 'T'),
            other = Array.from(one, x => ({ A: 'T', C: 'G', G: 'C', T: 'A' })[x] ?? 'N').reverse().join(''),
            clean = both ? one + 'N' + other : one,
            words = Array.from({ length: 4 ** k }, (_, n) => Array.from({ length: k }, (_, i) => bases[Math.floor(n / 4 ** (k - 1 - i)) % 4]).join('')),
            share = Array(words.length).fill(0);
        let total = 0;
        for (let i = 0; i + k <= clean.length; i++) {
            let n = 0;
            for (let j = 0; j < k && n >= 0; j++) {
                const b = bases.indexOf(clean[i + j]);
                n = b < 0 ? -1 : n * 4 + b
            }
            if (n < 0) continue;
            share[n]++;
            total++
        }
        return { words, share: share.map(x => total ? x / total : 0) }
    }
})();
