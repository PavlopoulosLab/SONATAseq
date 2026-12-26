// The alignment viewer: palettes, logo, row order, motif search and the BLAST hand-over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/formats.js';
import '../js/core/properties.js';
import '../js/core/alignment.js';
import '../js/core/figures.js';
import '../js/core/viewer.js';
import '../js/core/hilbert.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    read = (rows, type) => SS.readAlignment(rows.map((s, i) => '>r' + i + '\n' + s).join('\n'), type),
    paint = (name, rows, i = 0, type = 'Protein') => {
        const al = read(rows, type);
        return al.rows.map(r => SS.PALETTES[name].color(r.seq[i], al.columns[i], rows.length, type))
    },
    legend = (name, label, kind = 'Protein') => SS.PALETTES[name].legend(kind).find(([l]) => l.startsWith(label))[1];

test('Clustal X colors depend on the column, as its published rules say', () => {
    const c = Object.fromEntries(['Hydrophobic', 'Positive', 'Negative', 'Polar', 'Cysteine', 'Glycine', 'Proline', 'Aromatic'].map(l => [l, legend('Clustal X', l)]));
    // Lysine is red only where more than 60% are K or R, or more than 85% are one of K, R, Q.
    assert.deepEqual(paint('Clustal X', ['K', 'R', 'K', 'A']), [c.Positive, c.Positive, c.Positive, null]);
    assert.deepEqual(paint('Clustal X', ['K', 'R', 'S', 'T', 'A']), [null, null, null, null, null]);
    assert.deepEqual(paint('Clustal X', ['L', 'I', 'V', 'S']), [c.Hydrophobic, c.Hydrophobic, c.Hydrophobic, c.Polar]);
    assert.deepEqual(paint('Clustal X', ['G', 'P', 'A', 'S']), [c.Glycine, c.Proline, null, null]);
    assert.deepEqual(paint('Clustal X', ['C', 'C']), [c.Cysteine, c.Cysteine]);
    assert.deepEqual(paint('Clustal X', ['C', 'L', 'L']), [c.Hydrophobic, c.Hydrophobic, c.Hydrophobic]);
    assert.deepEqual(paint('Clustal X', ['E', 'D', 'E', 'S']), [c.Negative, c.Negative, c.Negative, null]);
    assert.deepEqual(paint('Clustal X', ['H', 'L', 'L']), [c.Aromatic, c.Hydrophobic, c.Hydrophobic]);
    assert.deepEqual(paint('Clustal X', ['-', 'G']), [null, c.Glycine])
});

test('fixed palettes color every amino acid, and gaps never', () => {
    for (const name of ['Zappo', 'Taylor', 'Hydrophobicity', 'Color-blind safe'])
        for (const x of 'ACDEFGHIKLMNPQRSTVWY') assert.match(paint(name, [x])[0], /^#[0-9a-f]{6}$/, name + ' ' + x);
    for (const [name, p] of Object.entries(SS.PALETTES)) assert.equal(p.color('-', read(['-A'], 'Protein').columns[0], 1), null, name);
    assert.equal(paint('Zappo', ['K'])[0], paint('Zappo', ['H'])[0]);
    assert.equal(paint('Taylor', ['D'])[0], '#ff0000');
    assert.equal(paint('Hydrophobicity', ['I'])[0], '#ff0000');
    assert.equal(paint('Hydrophobicity', ['R'])[0], '#0000ff')
});

test('identity and BLOSUM62 palettes compare each letter with the most common one', () => {
    const [a, , , , other] = paint('Percent identity', ['L', 'L', 'L', 'L', 'V']);
    assert.equal(a, legend('Percent identity', 'Over 60%'));
    assert.equal(other, null);
    assert.equal(paint('Percent identity', ['L', 'L'])[0], legend('Percent identity', 'Over 80%'));
    // A gap counts against the share.
    assert.equal(paint('Percent identity', ['L', '-', '-'])[0], legend('Percent identity', '40%'));
    assert.deepEqual(paint('BLOSUM62', ['L', 'L', 'L', 'I', 'D']).slice(2), [legend('BLOSUM62', 'Same'), legend('BLOSUM62', 'Similar'), null])
});

test('palettes are offered only where they mean something', () => {
    assert.deepEqual(SS.palettesFor('Protein'), ['Letters', 'Clustal X', 'Zappo', 'Taylor', 'Hydrophobicity', 'BLOSUM62', 'Percent identity', 'Color-blind safe', 'None']);
    for (const kind of ['DNA', 'RNA']) assert.deepEqual(SS.palettesFor(kind), ['Letters', 'Purine or pyrimidine', 'Percent identity', 'Color-blind safe', 'None']);
    assert.equal(paint('Color-blind safe', ['T'], 0, 'DNA')[0], paint('Color-blind safe', ['U'], 0, 'RNA')[0]);
    assert.equal(paint('Purine or pyrimidine', ['A'], 0, 'DNA')[0], paint('Purine or pyrimidine', ['G'], 0, 'DNA')[0])
});

test('letters stay readable on every palette color', () => {
    const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0),
        ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
    for (const [name, p] of Object.entries(SS.PALETTES))
        for (const kind of p.kinds)
            for (const [label, c] of p.legend(kind)) assert.ok(ratio(c, SS.inkOn(c)) >= 4.5, name + ' ' + label + ' ' + ratio(c, SS.inkOn(c)).toFixed(1))
});

test('the logo shows information in bits, tallest letter on top', () => {
    const one = i => SS.logo(read(['AAA-', 'AAG-', 'ACC-', 'ACT-'], 'DNA').columns[i], 'DNA', 4);
    assert.deepEqual(one(0), [{ letter: 'A', bits: 2 }]);
    assert.deepEqual(one(1), [{ letter: 'C', bits: .5 }, { letter: 'A', bits: .5 }].sort((a, b) => a.letter < b.letter ? 1 : -1));
    assert.ok(one(2).every(x => x.bits === 0));
    assert.deepEqual(one(3), []);
    // Half the rows have a gap, so half the height.
    assert.deepEqual(SS.logo(read(['A', '-'], 'DNA').columns[0], 'DNA', 2), [{ letter: 'A', bits: 1 }]);
    assert.equal(SS.logoTop('Protein'), Math.log2(20))
});

test('rows can be ordered without changing the alignment', () => {
    const { rows } = SS.readAlignment('>c\nACGTAC\n>a\nACGTAA\n>b\nTCCTGA');
    assert.deepEqual(SS.orderRows(rows, 'As loaded', 0), [0, 1, 2]);
    assert.deepEqual(SS.orderRows(rows, 'Name', 0), [1, 2, 0]);
    assert.deepEqual(SS.orderRows(rows, 'Most like the reference', 2), [2, 1, 0]);
    assert.deepEqual(SS.orderRows(rows, 'Most like the reference', 0), [0, 1, 2])
});

test('motifs are found across gaps, with sets, exclusions and repeats', () => {
    const rows = read(['MN-GSAKNPT', 'AAAAAAAAAA'], 'Protein').rows,
        find = (p, kind = 'Protein', r = rows) => SS.findMotif(r, p, kind).map(h => [h.row, h.from, h.to]);
    assert.deepEqual(find('NGS'), [[0, 1, 4]]);
    // N-glycosylation, PROSITE PS00001: the second N is followed by P, so it does not count.
    assert.deepEqual(find('N-{P}-[ST]-{P}'), [[0, 1, 5]]);
    assert.deepEqual(find('nxs'), [[0, 1, 4]]);
    assert.deepEqual(find('A(9)').length, 2);
    assert.deepEqual(SS.findMotif(rows, 'NGS', 'Protein')[0].columns, [1, 3, 4]);
    const dna = read(['GAATTCRN', 'GGUUAACC'], 'DNA').rows;
    assert.deepEqual(find('GAATTC', 'DNA', dna), [[0, 0, 5]]);
    assert.deepEqual(find('GTTAAC', 'RNA', dna), [[1, 1, 6]]);
    assert.deepEqual(find('GRNTY', 'DNA', dna), [[0, 0, 4]]);
    for (const bad of ['N-[', '(', 'A(0)', 'A(999)', '<b>', 'A'.repeat(200), '']) assert.throws(() => SS.findMotif(rows, bad, 'Protein'), /motif/i, bad)
});

test('the sequence for BLAST has no gaps, and DNA programs get T, not U', () => {
    assert.deepEqual(SS.blastQuery('AC-G.U*', 'RNA', 0, 6), 'ACGT');
    assert.deepEqual(SS.blastQuery('MK-LV*', 'Protein', 1, 4), 'KLV');
    assert.deepEqual(SS.blastPrograms('Protein').map(p => p[0]), ['blastp', 'tblastn']);
    assert.deepEqual(SS.blastPrograms('RNA').map(p => p[0]), ['blastn', 'blastx'])
});

test('a figure takes the colors of the viewer', () => {
    const al = read(['KG', 'RA'], 'Protein'),
        cols = al.columns.map(c => ({ share: c.share, h: c.h })),
        base = { rows: al.rows, reference: 0, from: 0, to: 1, cols },
        fig = SS.alignmentFigure({ ...base, palette: 'Taylor', color: (x, i) => SS.PALETTES.Taylor.color(x, al.columns[i], 2) });
    assert.ok(fig.items.some(i => i.fill === '#6600ff'));
    // Dark cells get white letters, bright ones dark letters.
    const inks = fig.items.filter(i => i.letters).map(i => i.letters + ' ' + i.fill);
    assert.ok(inks.includes('K #ffffff') && inks.some(x => /^G #0/.test(x)), String(inks));
    assert.ok(fig.items.some(i => /Taylor/.test(i.text)))
});

const change = (page, id, value) => {
    page.$(id).value = value;
    page.$(id).dispatchEvent({ type: 'change', target: page.$(id) })
};

test('the Studio offers palettes for the loaded kind and keeps the choice in sessions and links', async () => {
    const page = openStudio({ url: '?lib=0&view=science' }),
        names = () => page.run("Array.from($('palette').options).map(o => o.value)");
    assert.deepEqual(names(), SS.palettesFor('Protein'));
    change(page, 'palette', 'Clustal X');
    change(page, 'rowOrder', 'Name');
    assert.match(page.$('paletteKey').textContent, /Hydrophobic/);
    const session = page.run('sessionText()'),
        link = page.run('SS.encodeSettings(collectState())');
    const again = openStudio();
    again.run('openSession(' + JSON.stringify(session) + ')');
    assert.equal(again.$('palette').value, 'Clustal X');
    assert.equal(again.$('rowOrder').value, 'Name');
    assert.equal(openStudio({ url: '#s=' + link }).$('palette').value, 'Clustal X');
    page.run('demo(0)');
    assert.deepEqual(names(), SS.palettesFor(page.run('kind')));
    assert.ok(names().includes(page.$('palette').value))
});

test('viewing never changes what plays', () => {
    const page = openStudio({ url: '?lib=0&view=science' }),
        before = page.run('events()');
    change(page, 'palette', 'Zappo');
    change(page, 'rowOrder', 'Most like the reference');
    change(page, 'letters', 'Only differences');
    assert.deepEqual(page.run('events()'), before)
});

test('emptying the motif box clears the marks at once', () => {
    const page = openStudio({ url: '?lib=0&view=science' });
    page.$('motif').value = 'K-x-[HL]';
    page.$('find').click();
    assert.ok(page.run('motifHits.length') > 0);
    page.$('motif').value = '';
    page.$('motif').dispatchEvent({ type: 'input' });
    assert.equal(page.run('motifHits.length'), 0);
    assert.equal(page.$('motifInfo').textContent, '')
});

test('finding a motif counts matches and moves to them one by one', () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>a\\nMKNGSAANGS\\n>b\\nMKNGTAANPS', 'x'); refresh()");
    page.$('motif').value = 'N-{P}-[ST]';
    page.$('find').click();
    assert.equal(page.$('motifInfo').textContent, '3 matches in 2 sequences');
    assert.equal(page.run('pos'), 2);
    page.$('find').click();
    assert.equal(page.run('pos'), 7);
    page.$('motif').value = '[';
    page.$('find').click();
    assert.match(page.$('motifInfo').textContent, /motif/i);
    page.$('motif').value = '';
    page.$('find').click();
    assert.equal(page.$('motifInfo').textContent, '')
});

test('BLAST sends only the chosen sequence, only after a press, and never its name', () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>secret name\\nMK-NGS\\n>other\\nMKANGT', 'x'); refresh(); window.sent = []; sendForm = f => sent.push([f.attrs, f.children.map(i => [i.attrs.name, i.value])]); 1");
    page.$('blast').click();
    assert.equal(page.$('blastBox').open, true);
    assert.deepEqual(page.run('sent'), []);
    page.$('blastRow').value = '0';
    page.$('blastGo').click();
    const [[attrs, fields]] = page.run('sent');
    assert.equal(attrs.action, 'https://blast.ncbi.nlm.nih.gov/Blast.cgi');
    assert.equal(attrs.method, 'post');
    assert.equal(attrs.target, '_blank');
    assert.equal(attrs.rel, 'noopener noreferrer');
    assert.deepEqual(fields, [['PAGE_TYPE', 'BlastSearch'], ['PROGRAM', 'blastp'], ['QUERY', 'MKNGS']])
});

test('the Hilbert curve visits every cell once and only ever steps to a neighbor', () => {
    for (const folds of [1, 2, 3, 6]) {
        const n = 4 ** folds,
            cells = Array.from({ length: n }, (_, d) => SS.hilbertCell(d, folds));
        assert.equal(new Set(cells.map(String)).size, n);
        cells.forEach(([x, y], d) => {
            assert.ok(x >= 0 && y >= 0 && x < 2 ** folds && y < 2 ** folds);
            assert.equal(SS.hilbertStep(x, y, folds), d);
            if (d) assert.equal(Math.abs(x - cells[d - 1][0]) + Math.abs(y - cells[d - 1][1]), 1)
        })
    }
});

test('longer sequences fold more, until every column has a cell', () => {
    assert.deepEqual([1, 4, 5, 16, 142, 1125, 20000].map(SS.hilbertFolds), [1, 1, 2, 2, 4, 6, 8]);
    // The whole square is used, whatever the length, and each column owns at least one cell.
    for (const length of [3, 142, 1000]) {
        const n = 4 ** SS.hilbertFolds(length),
            columns = Array.from({ length: n }, (_, d) => SS.hilbertColumn(d, n, length));
        assert.equal(new Set(columns).size, length);
        assert.equal(columns[0], 0);
        assert.equal(columns.at(-1), length - 1);
        for (let i = 0; i < length; i++) assert.equal(columns[SS.hilbertStart(i, n, length)], i)
    }
    // With fewer folds, a cell stands for several columns.
    assert.equal(SS.hilbertColumn(1, 4, 1000), 250);
    assert.equal(SS.hilbertStart(999, 4, 1000), 3)
});

test('the place line and the map follow the cursor', () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>ref\\nMK--NGSAAN\\n>b\\nMKAANGTAAN', 'x'); refresh(); seek(4)");
    assert.equal(page.$('place').textContent, 'Column 5 of 10, 50% of the way. ref: N, position 3.');
    page.run('seek(2)');
    assert.equal(page.$('place').textContent, 'Column 3 of 10, 30% of the way. ref: gap.');
    page.$('mapBox').open = true;
    page.$('mapBox').ontoggle();
    assert.match(page.$('mapInfo').textContent, /2 folds.*16 cells/);
    change(page, 'folds', '1');
    assert.match(page.$('mapInfo').textContent, /1 fold.*4 cells.*2 to 3 columns/);
    // The top left cell of the drawing is the start.
    page.$('map2').onclick({ clientX: 1, clientY: 1, target: page.$('map2') });
    assert.equal(page.run('pos'), 0)
});

test('the folded map says which part is in view, and outlines exactly those cells', () => {
    const page = openStudio({ url: '?pair=ACTB%20DNA&view=science' });
    page.$('mapBox').open = true;
    page.run('seek(600)');
    const [from, to] = page.run('[first, viewEnd]');
    assert.ok(from <= 600 && 600 < to && to - from < 200);
    assert.equal(page.$('mapView').textContent, 'In view above: columns ' + (from + 1) + ' to ' + to + ' of 1,125, outlined on the map.');
    const cells = SS.hilbertSpan(from, to, 4 ** 6, 1125);
    for (let step = 0; step < 4 ** 6; step++) {
        const column = SS.hilbertColumn(step, 4 ** 6, 1125);
        assert.equal(step >= cells[0] && step < cells[1], column >= from && column < to)
    }
});

test('the outline of a stretch of the curve closes on itself', () => {
    for (const [a, b, folds] of [[0, 1, 1], [0, 16, 2], [5, 40, 3], [100, 333, 5]]) {
        const degree = {};
        for (const [p, q] of SS.hilbertOutline(a, b, folds)) for (const end of [p, q]) degree[end] = (degree[end] ?? 0) + 1;
        assert.ok(Object.keys(degree).length >= 4 && Object.values(degree).every(n => n % 2 === 0))
    }
    assert.equal(SS.hilbertOutline(0, 16, 2).length, 16)
});

// The Studio with the folded map open, and what is painted on the map from then on: color, strength and cell.
const openMap = (type, text) => {
        const page = openStudio();
        // Every color of the stand-in page is the same, so the variants get one of their own.
        page.run("pink = 'pink'; painted = []; mapPicture.getContext = () => ({ fillRect(x, y) { painted.push([this.fillStyle, this.globalAlpha ?? 1, x, y]) }, beginPath() {}, lineTo() {}, stroke() {} }); loadText = (type, text) => { $('type').value = type; load(text, 'Local alignment') }; 1");
        page.run('loadText(' + JSON.stringify(type) + ', ' + JSON.stringify(text) + ')');
        page.$('mapBox').open = true;
        page.run('drawMap()');
        return page
    },
    // One cell for each of the 16 columns.
    pinkColumns = page => page.run('(() => { const at = {}; for (const [c, , x, y] of painted) at[x + " " + y] = c; const z = mapPicture.width / 4; return cols.map((_, i) => i).filter(i => { const [x, y] = SS.hilbertCell(i, 2); return at[x * z + " " + y * z] === pink }) })()'),
    SIXTEEN = 'ACGTACGTACGTACGT';

test('the folded map follows an edit that keeps the length', () => {
    const page = openMap('DNA', '>a\n' + SIXTEEN + '\n>b\n' + SIXTEEN);
    change(page, 'mapColor', 'Conservation');
    const strengths = () => page.run('painted.splice(0).slice(1).map(p => p[1])');
    assert.ok(strengths().every(s => s === 1));
    page.run('loadText("DNA", ' + JSON.stringify('>a\n' + SIXTEEN + '\n>b\nTTTTTTTTTTTTTTTT') + ')');
    const after = strengths();
    assert.equal(after.length, 16, 'the map is painted again');
    assert.equal(after.filter(s => s < 1).length, 12)
});

test('the folded map moves its variants with the first position and the contig', () => {
    const page = openMap('DNA', '>a\n' + SIXTEEN + '\n>b\n' + SIXTEEN),
        set = (id, value) => {
            page.$(id).value = value;
            page.$(id).onchange()
        };
    page.$('variants').value = 'CHROM,POS,REF,ALT\none,5,A,G\ntwo,6,C,T';
    page.$('contig').value = 'one';
    page.$('apply').click();
    assert.deepEqual(pinkColumns(page), [4]);
    set('origin', '5');
    assert.deepEqual(pinkColumns(page), [0]);
    set('contig', 'two');
    assert.deepEqual(pinkColumns(page), [1])
});

test('variants typed while the folded map is in use appear on it once they are applied', () => {
    const page = openMap('DNA', '>a\n' + SIXTEEN + '\n>b\n' + SIXTEEN);
    page.$('variants').value = 'POS,REF,ALT\n5,A,G';
    page.run('seek(3)');
    assert.deepEqual(pinkColumns(page), []);
    page.$('apply').click();
    assert.deepEqual(pinkColumns(page), [4])
});
