'use strict';
// Reading an alignment, its column statistics and its variants. The Studio and the Explorer share this.
(() => {
    const SS = globalThis.SS ||= {};
    SS.isGap = x => '-.*'.includes(x);
    SS.entropy = a => {
        const n = a.reduce((s, x) => s + x, 0);
        return n ? -a.reduce((s, x) => s + x / n * Math.log2(x / n), 0) : 0
    };

    SS.readAlignment = (source, type = 'Auto') => {
        const { text, format, note } = SS.toFasta(source),
            rows = [],
            named = text.trim().startsWith('>');
        for (let line of text.trim().split(/\r?\n/)) {
            line = line.trim();
            if (!line || line.startsWith(';')) continue;
            if (line.startsWith('>')) {
                rows.push({ name: line.slice(1).trim().slice(0, 100) || 'Row ' + (rows.length + 1), seq: '' });
                continue
            }
            if (!named) rows.push({ name: 'Row ' + (rows.length + 1), seq: '' });
            const s = line.toUpperCase().replace(/\s/g, '');
            if (!rows.length || /[^A-Z.*-]/.test(s)) throw Error('Use FASTA or one sequence per line. Only letters, gaps and stops are supported.');
            rows.at(-1).seq += s
        }
        if (!rows.length || rows.some(x => !x.seq)) throw Error('Provide at least one sequence and fill every FASTA record.');
        if (rows.length > 64) throw Error('Choose up to 64 sequences. This input has ' + rows.length + '.');
        const length = Math.max(...rows.map(x => x.seq.length));
        if (length > 20000 || length * rows.length > 500000) throw Error('Limit is 20,000 columns and 500,000 cells. Choose a smaller region.');
        const padded = rows.some(x => x.seq.length !== length);
        rows.forEach(x => x.seq = x.seq.padEnd(length, '-'));
        const all = rows.map(x => x.seq).join(''),
            kind = type === 'Auto' ? (/[^ACGTUN.*-]/.test(all) ? 'Protein' : all.includes('U') ? 'RNA' : 'DNA') : type;
        const columns = Array.from({ length }, (_, index) => {
            const c = {};
            let n = 0;
            for (const r of rows) {
                const x = r.seq[index];
                if (SS.isGap(x)) continue;
                c[x] = (c[x] || 0) + 1;
                n++
            }
            const letters = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)),
                top = letters[0] || '-';
            return {
                index, c, n, top,
                share: n ? c[top] / n : 0,
                h: SS.entropy(Object.values(c)),
                variable: letters.length > 1,
                conserved: n === rows.length && letters.length === 1
            }
        });
        return { text, format, note, rows, length, kind, padded, columns }
    };

    // Numbers the reference letters from its first position. Gaps have no number. Clears earlier variants.
    SS.numberColumns = (columns, reference, first) => {
        let next = first;
        columns.forEach((c, i) => {
            c.v = [];
            c.ref = reference[i];
            c.coord = SS.isGap(c.ref) ? null : next++
        })
    };

    // Reads VCF or a table and puts each usable substitution on its column.
    // Whatever is skipped is counted under its reason.
    SS.placeVariants = (columns, kind, text, contig = '') => {
        const found = [],
            issues = {},
            skip = why => issues[why] = (issues[why] || 0) + 1,
            place = new Map(columns.filter(c => c.coord !== null).map(c => [c.coord, c.index])),
            lines = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('##')),
            split = l => l.trim().replace(/^#/, '').split(/[,\t ]+/).map(x => x.replace(/^"|"$/g, ''));
        let head = split(lines[0] || '').map(s => s.toUpperCase());
        const header = head.includes('POS'),
            vcf = lines[0]?.startsWith('#CHROM') || !header && head.length >= 5;
        if (header) lines.shift();
        else head = vcf ? ['CHROM', 'POS', 'ID', 'REF', 'ALT'] : head.length === 4 ? ['CHROM', 'POS', 'REF', 'ALT'] : ['POS', 'REF', 'ALT'];
        const records = lines.filter(x => !x.startsWith('#')).map(l => {
            const a = l.includes('\t') ? l.split('\t') : l.includes(',') ? l.split(',').map(a => a.trim().replace(/^"|"$/g, '')) : split(l),
                get = k => (a[head.indexOf(k)] || '').trim();
            return [get('CHROM'), +get('POS'), get('REF').toUpperCase(), get('ALT').toUpperCase(), get('ID')]
        });
        if (new Set(records.map(x => x[0])).size > 1 && !contig) skip('Select a contig first');
        else if (kind === 'Protein' && records.length) skip('Choose DNA or RNA');
        else for (const [chr, p, r, alt, id] of records) {
            if (contig && contig !== chr) {
                skip('other contig');
                continue
            }
            const i = place.get(p);
            if (i === undefined) {
                skip('outside reference');
                continue
            }
            for (const a of alt.split(',')) {
                if (!/^[ACGTU]$/.test(a) || !/^[ACGTU]$/.test(r) || a.replace('U', 'T') === r.replace('U', 'T')) skip('not SNV');
                else if (columns[i].ref.replace('U', 'T') !== r.replace('U', 'T')) skip('REF mismatch');
                else {
                    const x = { i, p, r, a, id, chr };
                    found.push(x);
                    columns[i].v.push(x)
                }
            }
        }
        return { found, issues }
    }
})();
