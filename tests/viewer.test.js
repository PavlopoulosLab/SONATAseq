// The alignment viewer: palettes, logo, row order, motif search and the BLAST hand-over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/formats.js';
import '../js/core/properties.js';
import '../js/core/alignment.js';
import '../js/core/figures.js';
import '../js/core/viewer.js';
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
    assert.deepEqual(SS.palettesFor('Protein'), ['Letters', 'Clustal X', 'Zappo', 'Taylor', 'Hydrophobicity', 'Helix propensity', 'Strand propensity', 'Turn propensity', 'BLOSUM62', 'Percent identity', 'Color-blind safe', 'None']);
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

test('the place line follows the cursor', () => {
    const page = openStudio();
    page.run("setView('science'); $('type').value = 'Protein'; load('>ref\\nMK--NGSAAN\\n>b\\nMKAANGTAAN', 'x'); refresh(); seek(4)");
    assert.equal(page.$('place').textContent, 'Column 5 of 10, 50% of the way. ref: N, position 3.');
    page.run('seek(2)');
    assert.equal(page.$('place').textContent, 'Column 3 of 10, 30% of the way. ref: gap.');
});

const kept = (...seqs) => SS.conservation(read(seqs, 'Protein').columns[0], seqs.length);

test('conservation counts the properties that a column keeps, as Livingstone and Barton did', () => {
    // The same letter everywhere is one more than all ten properties.
    assert.equal(kept('L', 'L', 'L').score, 11);
    // I and L share every property, so nothing changes.
    assert.equal(kept('I', 'L').score, 10);
    // V is also small.
    const v = kept('I', 'V');
    assert.equal(v.score, 9);
    assert.deepEqual(v.always, ['hydrophobic', 'aliphatic']);
    assert.ok(v.never.includes('proline') && !v.never.includes('small'));
    // K and E: polar and charged stay, hydrophobic, positive and negative do not.
    assert.equal(kept('K', 'E').score, 7);
    // A gap has every property, so only the three that A has remain.
    assert.deepEqual(kept('A', '-'), { score: 3, always: ['hydrophobic', 'small', 'tiny'], never: [] });
    assert.equal(kept('-', '-').score, 0)
});

test('helix, strand and turn palettes follow the Chou and Fasman values', () => {
    const light = c => [1, 3, 5].reduce((n, i) => n + parseInt(c.slice(i, i + 2), 16), 0),
        color = (name, x) => SS.PALETTES[name].color(x);
    for (const [name, order] of [['Helix propensity', 'EMAKTGP'], ['Strand propensity', 'VIYFKDE'], ['Turn propensity', 'NPDSKLI']]) {
        const all = Array.from(order, x => light(color(name, x)));
        assert.deepEqual(all, [...all].sort((a, b) => a - b), name + ': the higher the value, the stronger the color');
        assert.equal(color(name, '-'), null);
        assert.equal(color(name, 'X'), null)
    }
});

test('a palette can be shown only where enough rows share the letter', () => {
    const al = read(['LK', 'LK', 'LR', 'V-'], 'Protein'),
        shown = (how, x, i) => SS.shadeOf(how, x, al.columns[i], 4, 'Protein');
    assert.equal(shown('Everywhere', 'V', 0), 1);
    assert.equal(shown('In 50% of rows or more', 'L', 0), 1);
    assert.equal(shown('In 50% of rows or more', 'V', 0), 0);
    assert.equal(shown('In 50% of rows or more', 'K', 1), 1);
    assert.equal(shown('In 80% of rows or more', 'L', 0), 0);
    assert.equal(shown('In every row', 'L', 0), 0);
    assert.equal(SS.shadeOf('In every row', 'L', read(['L', 'L'], 'Protein').columns[0], 2, 'Protein'), 1);
    const strength = SS.shadeOf('Stronger where conserved', 'L', al.columns[0], 4, 'Protein');
    assert.equal(strength, kept('L', 'L', 'L', 'V').score / 11);
    // Nucleotides have no such properties, so the share of the commonest letter counts.
    assert.equal(SS.shadeOf('Stronger where conserved', 'A', read(['A', 'A', 'A', 'C'], 'DNA').columns[0], 4, 'DNA'), .75)
});

test('the Studio shades any palette, keeps the choice in links and never changes the sound', () => {
    const page = openStudio({ url: '?lib=0&view=science' }),
        before = page.run('events()'),
        spot = page.run('cols.findIndex(c => c.n === rows.length && c.share < .5)'),
        letter = page.run('rows[0].seq[' + spot + ']');
    change(page, 'palette', 'Zappo');
    const full = page.run('colorOf("' + letter + '", ' + spot + ')');
    change(page, 'shade', 'Stronger where conserved');
    const pale = page.run('colorOf("' + letter + '", ' + spot + ')');
    assert.match(pale, /^#[0-9a-f]{6}$/);
    assert.notEqual(pale, full);
    change(page, 'shade', 'In every row');
    assert.equal(page.run('colorOf("' + letter + '", ' + spot + ')'), null);
    // The palette of letters can be shaded too.
    change(page, 'palette', 'Letters');
    assert.equal(page.run('colorOf("' + letter + '", ' + spot + ')'), null);
    change(page, 'overviewAs', 'Whole alignment');
    assert.deepEqual(page.run('events()'), before);
    const again = openStudio({ url: '#s=' + page.run('SS.encodeSettings(collectState())') });
    assert.equal(again.$('shade').value, 'In every row');
    assert.equal(again.$('overviewAs').value, 'Whole alignment')
});

test('a saved figure names the shading that it shows', () => {
    const page = openStudio({ url: '?lib=0&view=science' });
    change(page, 'palette', 'Zappo');
    change(page, 'shade', 'In 80% of rows or more');
    page.$('figKind').value = 'alignment';
    assert.match(JSON.stringify(page.run('figure("alignment")')), /Colors: Zappo, in 80% of rows or more/)
});

test('the rows under the alignment are also there in words', () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>a\\nLKA\\n>b\\nLEA\\n>c\\nLK-', 'Three')");
    assert.equal(page.run('columnFacts(0)'), 'Conservation 11 of 11. L in 3 of 3 rows. No gaps.');
    assert.match(page.run('columnFacts(1)'), /^Conservation 7 of 11: always polar, charged; never .*proline.*\. K in 2 of 3 rows\. No gaps\.$/);
    assert.match(page.run('columnFacts(2)'), /A in 2 of 3 rows\. 1 gap\.$/);
    assert.deepEqual(page.run('summaryLanes().map(l => l.name)'), ['Conservation', 'Consensus', 'Occupancy']);
    page.run("$('type').value = 'DNA'; load('>a\\nAC\\n>b\\nAG', 'Two')");
    assert.deepEqual(page.run('summaryLanes().map(l => l.name)'), ['Consensus', 'Occupancy']);
    // Two letters share the lead in the second column.
    assert.equal(page.run('columnFacts(1)'), 'C and G in 1 of 2 rows each. No gaps.')
});
