'use strict';
// What the alignment viewer shows: letter colors, sequence logo, row order, motif matches and BLAST queries.
(() => {
    const SS = globalThis.SS ||= {},
        isGap = x => '-.*'.includes(x),
        PROTEIN = ['Protein'],
        BASES = ['DNA', 'RNA'],
        ALL = [...PROTEIN, ...BASES],
        top = c => c.n ? c.top : null,
        // Share of all rows, so gaps count against it.
        part = (c, letters, rows) => Array.from(letters).reduce((n, x) => n + (c.c[x] || 0), 0) / rows * 100;

    // One color per group of letters: [[label, color, letters]].
    const grouped = (kinds, note, groups) => {
        const of = Object.fromEntries(groups.flatMap(([, color, letters]) => Array.from(letters, x => [x, color])));
        return { kinds, note, legend: () => groups.map(([label, color]) => [label, color]), color: x => of[x] ?? null }
    };

    // Clustal X, as documented by Jalview. A letter is colored only if its column passes one of its rules:
    // [more than this %, letters counted together] or, for a list, any one of its letters alone.
    const BLUE = '#80a0f0', RED = '#f05a4b', MAGENTA = '#d07ad0', GREEN = '#4fd04f', PINK = '#f0a0a0', ORANGE = '#f0a058', YELLOW = '#d8d840', CYAN = '#3cc4c4',
        WATERY = [60, 'WLVIMAFCYHP'],
        KR = [60, 'KR'];
    const CLUSTAL = {
        ...Object.fromEntries(Array.from('AILMFWV', x => [x, [BLUE, WATERY]])),
        ...Object.fromEntries(Array.from('KR', x => [x, [RED, KR, [85, ['K', 'R', 'Q']]]])),
        E: [MAGENTA, KR, [50, 'QE'], [50, 'ED'], [85, ['E', 'Q', 'D']]],
        D: [MAGENTA, KR, [85, ['D', 'E', 'N']], [50, 'ED']],
        N: [GREEN, [50, 'N'], [85, ['N', 'D']]],
        Q: [GREEN, KR, [50, 'QE'], [85, ['Q', 'T', 'K', 'R']]],
        ...Object.fromEntries(Array.from('ST', x => [x, [GREEN, WATERY, [50, 'TS'], [85, ['S', 'T']]]])),
        G: [ORANGE, [0, 'G']],
        P: [YELLOW, [0, 'P']],
        ...Object.fromEntries(Array.from('HY', x => [x, [CYAN, WATERY, [85, Array.from('WYACPQFHILMV')]]]))
    };
    const passes = (c, rows) => ([least, letters]) => Array.isArray(letters) ? letters.some(x => part(c, x, rows) > least) : part(c, letters, rows) > least;

    function clustal(x, c, rows) {
        const ok = passes(c, rows);
        if (x === 'C') return ok([85, 'C']) ? PINK : ok(WATERY) ? BLUE : null;
        const [color, ...rules] = CLUSTAL[x] ?? [null];
        return rules.some(ok) ? color : null
    }

    // Taylor 1997: the amino acids around a color wheel.
    const TAYLOR = { A: '#ccff00', V: '#99ff00', I: '#66ff00', L: '#33ff00', M: '#00ff00', F: '#00ff66', Y: '#00ffcc', W: '#00ccff', H: '#0066ff', R: '#0000ff', K: '#6600ff', N: '#cc00ff', Q: '#ff00cc', E: '#ff0066', D: '#ff0000', S: '#ff3300', T: '#ff6600', G: '#ff9900', P: '#ffcc00', C: '#ffff00' };
    // Kyte and Doolittle 1982.
    const HYDROPATHY = { I: 4.5, V: 4.2, L: 3.8, F: 2.8, C: 2.5, M: 1.9, A: 1.8, G: -.4, T: -.7, S: -.8, W: -.9, Y: -1.3, P: -1.6, H: -3.2, E: -3.5, Q: -3.5, D: -3.5, N: -3.5, K: -3.9, R: -4.5 };
    const two = v => Math.round(v).toString(16).padStart(2, '0'),
        water = v => {
            const pale = two(255 * (1 - Math.abs(v) / 4.5));
            return v > 0 ? '#ff' + pale + pale : '#' + pale + pale + 'ff'
        };
    // Chou and Fasman 1978: how often each amino acid is found in helices, strands and turns (AAindex CHOP780201, CHOP780202 and CHOP780101).
    const often = values => Object.fromEntries(Array.from('ARNDCQEGHILKMFPSTWYV', (x, i) => [x, values[i]])),
        HELIX = often([1.42, .98, .67, 1.01, .7, 1.11, 1.51, .57, 1, 1.08, 1.21, 1.16, 1.45, 1.13, .57, .77, .83, 1.08, .69, 1.06]),
        STRAND = often([.83, .93, .89, .54, 1.19, 1.1, .37, .75, .87, 1.6, 1.3, .74, 1.05, 1.38, .55, .75, 1.19, 1.37, 1.47, 1.7]),
        TURN = often([.66, .95, 1.56, 1.46, 1.19, .98, .74, 1.56, .95, .47, .59, 1.01, .6, .6, 1.52, 1.43, .96, .96, 1.14, .5]);
    // One hue, from pale for the lowest value to full for the highest.
    function propensity(where, values, full) {
        const all = Object.values(values),
            low = Math.min(...all),
            high = Math.max(...all),
            at = share => SS.mix(full, .06 + .94 * share);
        return { kinds: PROTEIN, note: 'Chou and Fasman 1978.', legend: () => [['Often in ' + where, at(1)], ['Between', at(.5)], ['Rarely in ' + where, at(0)]], color: x => x in values ? at((values[x] - low) / (high - low)) : null }
    }

    // A color thinned toward the paper behind it. Strength 1 leaves it alone.
    SS.mix = (hex, strength, paper = '#ffffff') => {
        const back = /^#[0-9a-f]{6}$/i.test(paper) ? paper : '#ffffff',
            at = (h, i) => parseInt(h.slice(i, i + 2), 16);
        return '#' + [1, 3, 5].map(i => two(at(back, i) + (at(hex, i) - at(back, i)) * strength)).join('')
    };

    // The ten properties of Livingstone and Barton 1993, Figure 1b. A gap, X or any other sign has them all.
    const PROPERTIES = [['hydrophobic', 'ILVCAGMFYWHKT'], ['polar', 'YWHKREQDNSTBZ'], ['small', 'VCAGDNSTP'], ['proline', 'P'], ['tiny', 'AGS'], ['aliphatic', 'ILV'], ['aromatic', 'FYWH'], ['positive', 'HKR'], ['negative', 'ED'], ['charged', 'HKRED']],
        KNOWN = 'ILVCAGMFYWHKREQDNSTPBZ';
    // One point for each property that every row has or that no row has. The same letter in every row scores 11.
    SS.conservation = (c, rows) => {
        if (!c.n) return { score: 0, always: [], never: [] };
        const letters = Object.keys(c.c),
            has = (x, set) => set.includes(x) || !KNOWN.includes(x),
            always = PROPERTIES.filter(([, set]) => letters.every(x => has(x, set))).map(([name]) => name),
            never = c.n < rows ? [] : PROPERTIES.filter(([, set]) => !letters.some(x => has(x, set))).map(([name]) => name);
        return { score: letters.length === 1 && c.n === rows && KNOWN.includes(letters[0]) ? 11 : always.length + never.length, always, never }
    };

    // How strongly a letter's color is shown, from 0 to 1.
    SS.SHADES = ['Everywhere', 'Stronger where conserved', 'In 50% of rows or more', 'In 80% of rows or more', 'In every row'];
    SS.shadeOf = (how, x, c, rows, kind) => {
        const least = { [SS.SHADES[2]]: 50, [SS.SHADES[3]]: 80, [SS.SHADES[4]]: 100 }[how];
        if (least) return part(c, x, rows) >= least - 1e-9 ? 1 : 0;
        if (how !== SS.SHADES[1]) return 1;
        return kind === 'Protein' ? SS.conservation(c, rows).score / 11 : Math.max(0, ...Object.values(c.c)) / rows
    };

    // Okabe and Ito's set, chosen to stay apart in the common forms of color blindness.
    const SAFE = {
        Protein: [['Hydrophobic', '#e69f00', 'ILVAM'], ['Aromatic', '#f0e442', 'FWY'], ['Positive', '#56b4e9', 'KRH'], ['Negative', '#d55e00', 'DE'], ['Polar', '#009e73', 'STNQ'], ['Proline and glycine', '#cc79a7', 'PG'], ['Cysteine', '#0072b2', 'C']],
        Bases: [['A', '#009e73', 'A'], ['C', '#56b4e9', 'C'], ['G', '#e69f00', 'G'], ['T or U', '#cc79a7', 'TU']]
    };
    // Letters such as A, C, G and T belong to both kinds, so the column says which one it is.
    const safe = { Protein: grouped(PROTEIN, '', SAFE.Protein), Bases: grouped(BASES, '', SAFE.Bases) };

    const LEVELS = [[80, 'Over 80%', '#6f8fe8'], [60, 'Over 60%', '#9db4f2'], [40, 'Over 40%', '#c9d6fa'], [0, '40% or less', '#e6ecfb']];

    SS.PALETTES = {
        Letters: { kinds: ALL, note: 'One color per letter, the same everywhere.', legend: () => [], color: x => isGap(x) ? null : SS.letterColor(x) },
        'Clustal X': {
            kinds: PROTEIN,
            note: 'A letter is colored only where its column agrees on that property.',
            legend: () => [['Hydrophobic', BLUE], ['Positive', RED], ['Negative', MAGENTA], ['Polar', GREEN], ['Cysteine', PINK], ['Glycine', ORANGE], ['Proline', YELLOW], ['Aromatic, H and Y', CYAN]],
            color: clustal
        },
        Zappo: grouped(PROTEIN, 'By chemical character.', [['Aliphatic', '#ffafaf', 'ILVAM'], ['Aromatic', '#ffc800', 'FWY'], ['Positive', '#7a7aff', 'KRH'], ['Negative', '#ff4040', 'DE'], ['Polar', '#00e000', 'STNQ'], ['Proline and glycine', '#ff50ff', 'PG'], ['Cysteine', '#ffff00', 'C']]),
        Taylor: { kinds: PROTEIN, note: 'Taylor 1997. Similar amino acids have neighboring colors.', legend: () => Object.entries(TAYLOR), color: x => TAYLOR[x] ?? null },
        Hydrophobicity: { kinds: PROTEIN, note: 'Kyte and Doolittle 1982.', legend: () => [['Repels water', water(4.5)], ['Between', water(0)], ['Attracts water', water(-4.5)]], color: x => x in HYDROPATHY ? water(HYDROPATHY[x]) : null },
        'Helix propensity': propensity('helices', HELIX, '#d94fc4'),
        'Strand propensity': propensity('strands', STRAND, '#e8a200'),
        'Turn propensity': propensity('turns', TURN, '#1fa3a0'),
        BLOSUM62: {
            kinds: PROTEIN,
            note: 'Compared with the most common letter of the column.',
            legend: () => [['Same letter', '#7f97ea'], ['Similar, positive score', '#cdd8fa']],
            color: (x, c) => isGap(x) || !top(c) ? null : x === top(c) ? '#7f97ea' : SS.blosum62(x, top(c)) > 0 ? '#cdd8fa' : null
        },
        'Purine or pyrimidine': grouped(BASES, '', [['Purine: A, G', '#f6b26b', 'AG'], ['Pyrimidine: C, T, U', '#76c7c0', 'CTU']]),
        'Percent identity': {
            kinds: ALL,
            note: 'Colors the most common letter by its share of all sequences. Gaps count against it.',
            legend: () => LEVELS.map(([, label, color]) => [label, color]),
            color: (x, c, rows) => isGap(x) || x !== top(c) ? null : LEVELS.find(([least]) => part(c, x, rows) > least)[2]
        },
        'Color-blind safe': {
            kinds: ALL,
            note: 'Okabe and Ito colors.',
            legend: kind => safe[kind === 'Protein' ? 'Protein' : 'Bases'].legend(),
            color: (x, c, rows, kind) => safe[kind === 'Protein' ? 'Protein' : 'Bases'].color(x)
        },
        None: { kinds: ALL, note: '', legend: () => [], color: () => null }
    };
    SS.palettesFor = kind => Object.keys(SS.PALETTES).filter(name => SS.PALETTES[name].kinds.includes(kind));

    const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    // Dark or white letters, whichever is easier to read on the color.
    SS.inkOn = hex => 1.05 / (light(hex) + .05) > (light(hex) + .05) / .055 ? '#ffffff' : '#04101f';

    // Sequence logo: the height of a column is its information in bits, shared by how common each letter is.
    // Gaps make a column shorter. There is no correction for small samples.
    SS.logoTop = kind => Math.log2(kind === 'Protein' ? 20 : 4);
    SS.logo = (c, kind, rows) => {
        const height = Math.max(0, SS.logoTop(kind) - c.h) * c.n / rows;
        return Object.keys(c.c).map(letter => ({ letter, bits: c.c[letter] / c.n * height })).sort((a, b) => b.bits - a.bits || (a.letter < b.letter ? 1 : -1))
    };

    SS.orderRows = (rows, how, reference) => {
        const order = rows.map((_, i) => i);
        if (how === 'Name') return order.sort((a, b) => rows[a].name.localeCompare(rows[b].name, 'en', { numeric: true }));
        if (how !== 'Most like the reference') return order;
        const same = rows.map(r => SS.comparePair ? SS.comparePair(rows[reference].seq, r.seq).identity ?? -1 : identity(rows[reference].seq, r.seq));
        return order.sort((a, b) => (b === reference) - (a === reference) || same[b] - same[a])
    };

    function identity(a, b) {
        let same = 0,
            both = 0;
        for (let i = 0; i < a.length; i++)
            if (!isGap(a[i]) && !isGap(b[i])) {
                both++;
                same += a[i] === b[i]
            }
        return both ? same / both : -1
    }

    const AMBIGUOUS = SS.IUPAC = { R: 'AG', Y: 'CT', S: 'CG', W: 'AT', K: 'GT', M: 'AC', B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG' };
    // Reads a motif in PROSITE style: letters, x for any, [ST] for either, {P} for anything else, (3) to repeat.
    function readMotif(text, protein) {
        const wrong = () => Error('Write the motif as letters, for example NGS or N-{P}-[ST]. x means any letter.'),
            source = String(text).toUpperCase().replace(/[\s-]/g, ''),
            steps = [];
        for (let i = 0; i < source.length;) {
            const [all, set, not, letter, times] = /^(?:\[([A-Z]+)\]|\{([A-Z]+)\}|([A-Z]))(?:\((\d{1,2})\))?/.exec(source.slice(i)) ?? [];
            if (!all || times === '0' || times === '00') throw wrong();
            const plain = x => protein ? x : x.replaceAll('U', 'T'),
                any = protein ? letter === 'X' : letter === 'N' || letter === 'X',
                letters = plain(set ?? not ?? (protein ? letter : AMBIGUOUS[letter] ?? letter)),
                fits = any ? () => true : not ? x => !letters.includes(x) : x => letters.includes(x);
            for (let k = 0; k < +(times ?? 1); k++) steps.push(fits);
            i += all.length
        }
        if (!steps.length || steps.length > 100) throw wrong();
        return steps
    }
    // Every match in every row, gaps skipped: [{ row, from, to, columns }].
    SS.findMotif = (rows, text, kind) => {
        const protein = kind === 'Protein',
            steps = readMotif(text, protein),
            found = [];
        rows.forEach((r, row) => {
            const places = [];
            for (let i = 0; i < r.seq.length; i++) if (!isGap(r.seq[i])) places.push(i);
            const letters = places.map(i => !protein && r.seq[i] === 'U' ? 'T' : r.seq[i]);
            for (let s = 0; s + steps.length <= letters.length; s++)
                if (steps.every((fits, k) => fits(letters[s + k]))) {
                    const columns = places.slice(s, s + steps.length);
                    found.push({ row, from: columns[0], to: columns.at(-1), columns })
                }
        });
        return found
    };

    SS.blastPrograms = kind => kind === 'Protein' ? [['blastp', 'Proteins (blastp)'], ['tblastn', 'Translated DNA (tblastn)']] : [['blastn', 'DNA and RNA (blastn)'], ['blastx', 'Proteins, by translating yours (blastx)']];
    SS.blastQuery = (seq, kind, from, to) => {
        const letters = seq.slice(from, to + 1).replace(/[^A-Z]/g, '');
        return kind === 'Protein' ? letters : letters.replaceAll('U', 'T')
    }
})();
