'use strict';
// What the Explorer says about an alignment: regions, summary, descriptions, findings and the report.
// Everything here is plain text made for listening and for braille, so no symbols stand in for words.
(() => {
    const SS = globalThis.SS ||= {};
    // Rounding must not turn nearly all into all, or a few into none.
    const pct = x => x < 1 && x >= .995 ? 'over 99%' : x > 0 && x < .005 ? 'under 1%' : Math.round(x * 100) + '%',
        count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many),
        span = (from, to) => from === to ? 'column ' + (from + 1) : 'columns ' + (from + 1) + ' to ' + (to + 1),
        capital = s => s[0].toUpperCase() + s.slice(1),
        variantText = v => v.r + ' to ' + v.a;
    SS.spanText = span;

    SS.setReference = (al, row, first, variants = '', contig = '') => {
        SS.numberColumns(al.columns, al.rows[row].seq, first);
        const { found, issues } = SS.placeVariants(al.columns, al.kind, variants, contig);
        return Object.assign(al, { reference: row, first, variants: found, issues })
    };

    // Share of all sequences with the most common letter. A gap is a sequence that does not agree.
    SS.conservation = (al, c) => (c.c[c.top] || 0) / al.rows.length;

    function runs(al, test) {
        const out = [];
        al.columns.forEach((c, i) => {
            if (!test(c)) return;
            if (out.at(-1)?.to === i - 1) out.at(-1).to = i;
            else out.push({ from: i, to: i })
        });
        return out
    }
    SS.conservedRegions = (al, { share, min }) => al.rows.length < 2 ? [] :
        runs(al, c => SS.conservation(al, c) >= share - 1e-9).filter(r => r.to - r.from + 1 >= min);
    SS.places = (al, kind) => kind === 'gap' ? runs(al, c => c.n < al.rows.length) :
        al.columns.filter(c => kind === 'variant' ? c.v.length : c.variable).map(c => ({ from: c.index, to: c.index }));

    SS.ruleText = (al, { share, min }) => (share === 1 ? 'All sequences agree' : 'At least ' + pct(share) + ' of the sequences agree') + ' in at least ' + count(min, 'column') + ' in a row.';

    // The stretch where sequences agree least. Of equal ones, the first.
    function leastConserved(al, width) {
        let sum = 0,
            best = Infinity,
            at = 0;
        const values = al.columns.map(c => SS.conservation(al, c));
        values.forEach((x, i) => {
            sum += x - (i >= width ? values[i - width] : 0);
            if (i >= width - 1 && sum < best - 1e-9) {
                best = sum;
                at = i - width + 1
            }
        });
        return { from: at, to: at + width - 1, mean: best / width }
    }

    SS.summary = (al, rule) => {
        const n = al.rows.length,
            molecule = al.kind === 'Protein' ? 'protein' : al.kind,
            lines = [(n === 1 ? 'One ' + molecule + ' sequence' : n + ' ' + molecule + ' sequences') + ', ' + count(al.length, 'column') + '.'];
        if (n === 1) lines.push('There is nothing to compare it with. Open an alignment of two or more sequences to explore conservation.');
        else {
            const same = al.columns.filter(c => c.conserved).length;
            lines.push(count(same, 'column') + ', ' + pct(same / al.length) + ', ' + (same === 1 ? 'has' : 'have') + ' the same letter in every sequence.')
        }
        const gaps = SS.places(al, 'gap'),
            gapped = al.columns.filter(c => c.n < n).length;
        lines.push(gapped ? 'Gaps in ' + count(gapped, 'column') + (gaps.length > 1 ? ', in ' + gaps.length + ' separate stretches' : '') + '.' : 'No gaps.');
        if (n > 1) {
            const regions = SS.conservedRegions(al, rule),
                longest = regions.reduce((a, r) => a && a.to - a.from >= r.to - r.from ? a : r, null);
            lines.push(!longest ? 'No conserved region with these settings. Try a lower share or a shorter length.' :
                regions.length === 1 ? '1 conserved region: ' + span(longest.from, longest.to) + '.' :
                regions.length + ' conserved regions. The longest is ' + span(longest.from, longest.to) + ', ' + count(longest.to - longest.from + 1, 'column') + '.');
            if (al.length >= 30) {
                const low = leastConserved(al, 10);
                if (low.mean < 1) lines.push('The least conserved 10 columns in a row are ' + (low.from + 1) + ' to ' + (low.to + 1) + '.')
            }
            const reference = al.rows[al.reference],
                others = al.rows.map((r, i) => ({ name: r.name, i, same: r.seq === reference.seq, identity: SS.comparePair(reference.seq, r.seq).identity }))
                .filter(r => r.i !== al.reference && r.identity !== null).sort((a, b) => a.identity - b.identity);
            if (others.length) lines.push(others[0].identity === 1 ? (others.length === n - 1 && others.every(r => r.same) ? 'Every' : 'Where both have a letter, every') + ' sequence is identical to the reference, ' + reference.name + '.' :
                (n === 2 ? others[0].name + ' is ' + pct(others[0].identity) + ' identical to the reference, ' + reference.name + '.' :
                    'Least like the reference, ' + reference.name + ': ' + others[0].name + ', ' + pct(others[0].identity) + ' identical.'))
        }
        if (al.variants.length) lines.push(count(al.variants.length, 'variant') + ' in ' + count(SS.places(al, 'variant').length, 'column') + '.');
        return lines
    };

    // Up to six sequences are read in order. More are counted, most common letter first.
    function letters(al, c) {
        const n = al.rows.length;
        if (c.conserved && n > 1) return c.top + ' in all ' + n;
        if (n <= 6) return al.rows.map(r => SS.isGap(r.seq[c.index]) ? 'gap' : r.seq[c.index]).join(', ');
        const list = Object.keys(c.c).sort((a, b) => c.c[b] - c.c[a] || a.localeCompare(b)).map((x, i) => x + ' in ' + c.c[x] + (i ? '' : ' of ' + n));
        if (c.n < n) list.push(count(n - c.n, 'gap'));
        return list.join(', ')
    }
    SS.describe = (al, i, full = false) => {
        const c = al.columns[i],
            name = full && Object.keys(c.c).length === 1 && c.n === al.rows.length && SS.residueName(c.top, al.kind),
            parts = ['Column ' + (i + 1), letters(al, c) + (name ? ', ' + name : '')];
        if (full) parts.push(c.coord === null ? 'Gap in the reference' : 'Reference position ' + c.coord, 'Conservation ' + pct(SS.conservation(al, c)));
        if (c.v.length) parts.push((c.v.length > 1 ? 'Variants ' : 'Variant ') + c.v.map(variantText).join(', '));
        return parts.join('. ') + '.'
    };
    // Letters are set apart so that speech spells them, and cut short where the ear would tire.
    SS.spell = (s, most = 12) => [...s.slice(0, most)].map(x => SS.isGap(x) ? 'gap' : x).join(' ') + (s.length > most ? ' and ' + (s.length - most) + ' more' : '');

    // A block of the alignment as text. Letters come first, so columns line up from the first braille cell.
    SS.textWindow = (al, i, width) => {
        const from = Math.floor(i / width) * width,
            to = Math.min(al.length, from + width) - 1,
            line = (s, name) => s.padEnd(width) + ' ' + name;
        return {
            from,
            to,
            lines: [...al.rows.map(r => line(r.seq.slice(from, to + 1), r.name)),
                line(al.columns.slice(from, to + 1).map(c => c.conserved ? '*' : '.').join(''), '* all agree')
            ]
        }
    };

    // The evidence is written down when the finding is made, so later changes to the settings do not alter it.
    SS.finding = (al, { from, to, what, rule = '' }) => {
        const cols = al.columns.slice(from, to + 1),
            numbered = cols.filter(c => c.coord !== null),
            identical = cols.filter(c => c.conserved).length,
            conservation = cols.reduce((s, c) => s + SS.conservation(al, c), 0) / cols.length,
            gapColumns = cols.filter(c => c.n < al.rows.length).length,
            variants = cols.flatMap(c => c.v.map(v => 'column ' + (c.index + 1) + ' ' + variantText(v))),
            one = from === to,
            evidence = [one ? letters(al, cols[0]) : identical + ' of ' + cols.length + ' columns have the same letter in every sequence',
                (one ? 'Conservation ' : 'Mean conservation ') + pct(conservation),
                gapColumns ? (one ? count(al.rows.length - cols[0].n, 'gap') : 'Gaps in ' + count(gapColumns, 'column')) : 'No gaps'
            ];
        if (variants.length) evidence.push('Variants: ' + variants.join(', '));
        return {
            what, from, to,
            refFrom: numbered[0]?.coord ?? null,
            refTo: numbered.at(-1)?.coord ?? null,
            letters: cols.map(c => c.ref).join(''),
            identical, conservation, gapColumns, variants, rule,
            note: '',
            evidence: evidence.join('. ') + '.'
        }
    };
    SS.placeText = f => f.what === 'Column' ? capital(span(f.from, f.to)) : f.what + ', ' + span(f.from, f.to);

    SS.report = (al, findings, rule, { made, hash }) => {
        const lines = ['Nucleotune findings', '', 'Alignment: ' + al.title, 'Made: ' + made, 'Reference: ' + al.rows[al.reference].name + ', first position ' + al.first];
        if (hash) lines.push('SHA-256 of the sequences: ' + hash);
        lines.push('', 'Summary', ...SS.summary(al, rule), 'Conserved region: ' + SS.ruleText(al, rule), '', 'Findings');
        if (!findings.length) lines.push('No findings saved.');
        findings.forEach((f, i) => {
            lines.push('', i + 1 + '. ' + SS.placeText(f),
                f.refFrom === null ? 'Reference positions: none, a gap in the reference' : f.refFrom === f.refTo ? 'Reference position: ' + f.refFrom : 'Reference positions: ' + f.refFrom + ' to ' + f.refTo,
                'Letters in the reference: ' + f.letters,
                'Evidence: ' + f.evidence);
            if (f.rule) lines.push('Rule: ' + f.rule);
            lines.push('Note: ' + (f.note || 'none'))
        });
        lines.push('', 'Sequences', ...al.rows.map((r, i) => i + 1 + '. ' + r.name), '', 'Method',
            'Conservation is the share of all sequences that have the most common letter in a column. Gaps count against it.',
            'Column numbers count every column of the alignment. Reference positions skip gaps in the reference.',
            'A finding records what was noticed. Confirm it with an established method.', '');
        return lines.join('\n')
    };

    SS.findingsCsv = findings => SS.csv([
        ['number', 'what', 'first_column', 'last_column', 'first_reference_position', 'last_reference_position', 'reference_letters', 'identical_columns', 'mean_conservation', 'columns_with_gaps', 'variants', 'rule', 'evidence', 'note'],
        ...findings.map((f, i) => [i + 1, f.what, f.from + 1, f.to + 1, f.refFrom, f.refTo, f.letters, f.identical, +f.conservation.toFixed(4), f.gapColumns, f.variants.join('; '), f.rule, f.evidence, f.note])
    ])
})();
