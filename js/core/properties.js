'use strict';
// Molecular properties behind the note mappings, and a score for any mapping.
// Sources: BLOSUM62, Henikoff & Henikoff 1992. Residue volumes, Zamyatnin 1972 (via IMGT).
// DNA stacks, SantaLucia 1998 (unified). RNA stacks, Xia et al. 1998 (Turner 2004 table, NNDB).
(() => {
    const SS = globalThis.SS ||= {};
    const AMINO = 'ARNDCQEGHILKMFPSTWYV',
        BLOSUM = `4 -1 -2 -2 0 -1 -1 0 -2 -1 -1 -1 -1 -2 -1 1 0 -3 -2 0
-1 5 0 -2 -3 1 0 -2 0 -3 -2 2 -1 -3 -2 -1 -1 -3 -2 -3
-2 0 6 1 -3 0 0 0 1 -3 -3 0 -2 -3 -2 1 0 -4 -2 -3
-2 -2 1 6 -3 0 2 -1 -1 -3 -4 -1 -3 -3 -1 0 -1 -4 -3 -3
0 -3 -3 -3 9 -3 -4 -3 -3 -1 -1 -3 -1 -2 -3 -1 -1 -2 -2 -1
-1 1 0 0 -3 5 2 -2 0 -3 -2 1 0 -3 -1 0 -1 -2 -1 -2
-1 0 0 2 -4 2 5 -2 0 -3 -3 1 -2 -3 -1 0 -1 -3 -2 -2
0 -2 0 -1 -3 -2 -2 6 -2 -4 -4 -2 -3 -3 -2 0 -2 -2 -3 -3
-2 0 1 -1 -3 0 0 -2 8 -3 -3 -1 -2 -1 -2 -1 -2 -2 2 -3
-1 -3 -3 -3 -1 -3 -3 -4 -3 4 2 -3 1 0 -3 -2 -1 -3 -1 3
-1 -2 -3 -4 -1 -2 -3 -4 -3 2 4 -2 2 0 -3 -2 -1 -2 -1 1
-1 2 0 -1 -3 1 1 -2 -1 -3 -2 5 -1 -3 -1 0 -1 -3 -2 -2
-1 -1 -2 -3 -1 0 -2 -3 -2 1 2 -1 5 0 -2 -1 -1 -1 -1 1
-2 -3 -3 -3 -2 -3 -3 -3 -1 0 0 -3 0 6 -4 -2 -2 1 3 -1
-1 -2 -2 -1 -3 -1 -1 -2 -2 -3 -3 -1 -2 -4 7 -1 -1 -4 -3 -2
1 -1 1 0 -1 0 0 0 -1 -2 -2 0 -1 -2 -1 4 1 -3 -2 -2
0 -1 0 -1 -1 -1 -1 -2 -2 -1 -1 -1 -1 -2 -1 1 5 -2 -2 0
-3 -3 -4 -4 -2 -2 -3 -2 -2 -3 -2 -3 -1 1 -4 -3 -2 11 2 -3
-2 -2 -2 -3 -2 -1 -2 -3 2 -1 -1 -2 -1 3 -3 -2 -2 2 7 -1
0 -3 -3 -3 -1 -2 -2 -3 -3 3 1 -2 1 -1 -2 -2 0 -3 -1 4`.split('\n').map(line => line.split(' ').map(Number)),
        VOLUME = { A: 88.6, R: 173.4, N: 114.1, D: 111.1, C: 108.5, Q: 143.8, E: 138.4, G: 60.1, H: 153.2, I: 166.7, L: 166.7, K: 168.6, M: 162.9, F: 189.9, P: 112.7, S: 89, T: 116.1, W: 227.8, Y: 193.6, V: 140 },
        // kcal/mol at 37 °C in 1 M NaCl, written 5' to 3'. The other six steps are the same stacks read on the other strand.
        STACKS = {
            DNA: { AA: -1, AT: -.88, TA: -.58, CA: -1.45, GT: -1.44, CT: -1.28, GA: -1.3, CG: -2.17, GC: -2.24, GG: -1.84 },
            RNA: { AA: -.9, AT: -1.1, TA: -1.3, CA: -2.1, GT: -2.2, CT: -2.1, GA: -2.4, CG: -2.4, GC: -3.4, GG: -3.3 }
        },
        PAIR = { A: 'T', C: 'G', G: 'C', T: 'A' },
        CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
    SS.blosum62 = (a, b) => BLOSUM[AMINO.indexOf(a)][AMINO.indexOf(b)];
    SS.volume = x => VOLUME[x];
    // 0 for the smallest amino acid, 1 for the largest.
    SS.size = x => x in VOLUME ? (VOLUME[x] - VOLUME.G) / (VOLUME.W - VOLUME.G) : undefined;

    // Letters in the order they take notes from the palette. A dot leaves a note out.
    const nucleotides = t => ({ Alphabetical: 'ACG' + t, 'Purines and pyrimidines': 'AG..C' + t, 'Base pairing': 'A' + t + '..CG' });
    SS.NOTE_ORDERS = {
        Protein: {
            Alphabetical: AMINO,
            'Water affinity': 'FMILVCWATGSPYHQNEKDR',
            'Residue size': Array.from(AMINO).sort((a, b) => VOLUME[a] - VOLUME[b]).join('')
        },
        DNA: nucleotides('T'),
        RNA: nucleotides('U')
    };

    const isGap = x => '-.*'.includes(x),
        dna = x => x === 'U' ? 'T' : x;
    // Codons along one sequence, read through gaps: where each starts, its bases and its amino acid
    // in the standard code (* for stop, null when a base is not A, C, G or T/U).
    SS.codons = (seq, frame) => {
        const at = [],
            out = [];
        for (let i = 0; i < seq.length; i++) if (!isGap(seq[i])) at.push(i);
        for (let j = frame; j + 2 < at.length; j += 3) {
            const codon = dna(seq[at[j]]) + dna(seq[at[j + 1]]) + dna(seq[at[j + 2]]),
                n = Array.from(codon, x => 'TCAG'.indexOf(x));
            out.push({ i: at[j], codon, aa: n.includes(-1) ? null : CODE[16 * n[0] + 4 * n[1] + n[2]] })
        }
        return out
    };
    SS.stackEnergy = (step, type) => STACKS[type][step] ?? STACKS[type][(PAIR[step[1]] ?? '') + (PAIR[step[0]] ?? '')];
    // Each base with the next one, read through gaps. `strength` runs from 0, weakest, to 1, strongest.
    SS.helixSteps = (seq, type) => {
        const at = [],
            all = Object.values(STACKS[type]),
            weak = Math.max(...all),
            strong = Math.min(...all);
        for (let i = 0; i < seq.length; i++) if (!isGap(seq[i])) at.push(i);
        return at.slice(0, -1).map((i, j) => {
            const step = dna(seq[i]) + dna(seq[at[j + 1]]),
                energy = SS.stackEnergy(step, type);
            return { i, step, energy, strength: energy === undefined ? null : (energy - weak) / (strong - weak) }
        })
    };

    function ranks(values) {
        const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]),
            out = [];
        for (let i = 0; i < order.length;) {
            let j = i;
            while (j < order.length && Math.abs(order[j][0] - order[i][0]) < 1e-9) j++;
            for (let k = i; k < j; k++) out[order[k][1]] = (i + j - 1) / 2;
            i = j
        }
        return out
    }

    function correlation(a, b) {
        const mean = x => x.reduce((s, v) => s + v, 0) / x.length,
            ma = mean(a),
            mb = mean(b);
        let ab = 0, aa = 0, bb = 0;
        a.forEach((x, i) => {
            ab += (x - ma) * (b[i] - mb);
            aa += (x - ma) ** 2;
            bb += (b[i] - mb) ** 2
        });
        return aa && bb ? ab / Math.sqrt(aa * bb) : null
    }

    function spread(values) {
        const mean = values.reduce((s, v) => s + v, 0) / values.length,
            sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
        return sd ? values.map(v => (v - mean) / sd) : null
    }

    // Do amino acids that replace each other in evolution sound alike? Rank correlation between distance
    // in sound and BLOSUM62, with a Mantel test: the letters are shuffled over the same sounds.
    // `tracks` holds one list of values per audible quality, each given equal weight.
    SS.proteinFit = (map, { size = false, shuffles = 999 } = {}) => {
        const letters = Array.from(AMINO).filter(x => map[x] >= 0),
            tracks = [spread(letters.map(x => map[x])), size && spread(letters.map(x => VOLUME[x]))].filter(Boolean),
            n = letters.length;
        if (n < 4 || !tracks.length) return null;
        const pairs = letters.flatMap((_, i) => letters.slice(0, i).map((_, j) => [i, j])),
            target = ranks(pairs.map(([i, j]) => -SS.blosum62(letters[i], letters[j]))),
            distance = order => pairs.map(([i, j]) => Math.sqrt(tracks.reduce((s, t) => s + (t[order[i]] - t[order[j]]) ** 2, 0))),
            fitOf = order => correlation(ranks(distance(order)), target),
            order = letters.map((_, i) => i),
            fit = fitOf(order);
        if (fit === null) return null;
        let seed = 20251,
            asGood = 0;
        const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
        for (let k = 0; k < shuffles; k++) {
            for (let i = n - 1; i > 0; i--) {
                const j = Math.floor(random() * (i + 1));
                [order[i], order[j]] = [order[j], order[i]]
            }
            if (fitOf(order) >= fit - 1e-12) asGood++
        }
        const far = pairs.filter(([i, j]) => SS.blosum62(letters[i], letters[j]) >= 2)
            .map(([i, j]) => ({ pair: letters[j] + letters[i], step: Math.abs(map[letters[i]] - map[letters[j]]) }))
            .sort((a, b) => b.step - a.step);
        return { fit, p: shuffles ? (asGood + 1) / (shuffles + 1) : null, letters: n, far }
    };

    // Transitions are the more common mutations. In how many of the eight comparisons
    // does a transition sound like a smaller step than a transversion?
    SS.nucleotideFit = map => {
        const t = 'U' in map && !('T' in map) ? 'U' : 'T';
        if (!['A', 'C', 'G', t].every(x => map[x] >= 0)) return null;
        const step = (a, b) => Math.abs(map[a] - map[b]),
            small = [step('A', 'G'), step('C', t)],
            large = [step('A', 'C'), step('A', t), step('G', 'C'), step('G', t)],
            mean = a => a.reduce((s, x) => s + x, 0) / a.length;
        if (!Math.max(...small, ...large)) return null;
        return { right: small.flatMap(a => large.filter(b => a < b)).length, of: 8, transitions: mean(small), transversions: mean(large) }
    }
})();
