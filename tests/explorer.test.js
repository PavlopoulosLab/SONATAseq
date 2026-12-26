import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import '../js/core/formats.js';
import '../js/core/compare.js';
import '../js/core/tune.js';
import '../js/core/alignment.js';
import '../js/core/csv.js';
import '../js/core/explorer.js';

const SS = globalThis.SS;
const make = (text, options = {}) => {
    const al = SS.readAlignment(text);
    return SS.setReference(Object.assign(al, { title: 'Test' }), options.reference ?? 0, options.first ?? 1, options.variants ?? '')
};
// Columns:      1234567890
const small = `>Human
ACDEFGHIKL
>Mouse
ACDEFGHVKL
>Chick
ACDE-GHAKL`;

test('conservation is the share of all sequences, so a gap counts against it', () => {
    const al = make(small);
    assert.deepEqual(al.columns.map(c => +SS.conservation(al, c).toFixed(2)), [1, 1, 1, 1, .67, 1, 1, .33, 1, 1]);
    assert.equal(SS.conservation(make('>a\nA-\n>b\nA-'), { c: {}, top: '-' }), 0)
});

test('a conserved region is a long enough run at or above the chosen share', () => {
    const al = make(small),
        at = (share, min) => SS.conservedRegions(al, { share, min }).map(r => [r.from, r.to]);
    assert.deepEqual(at(1, 3), [[0, 3]]);
    assert.deepEqual(at(1, 2), [[0, 3], [5, 6], [8, 9]]);
    assert.deepEqual(at(.6, 3), [[0, 6]]);
    assert.deepEqual(at(1, 11), []);
    // Two of three is exactly the share it is written as, whatever the rounding.
    assert.deepEqual(SS.conservedRegions(make('>a\nAA\n>b\nAA\n>c\nCC\n>d\nAC\n>e\nAC'), { share: .8, min: 1 }).map(r => [r.from, r.to]), [[0, 0]])
});

test('one sequence has nothing to compare, so no region is called conserved', () => {
    const al = make('>only\nACDEFGHIKL');
    assert.deepEqual(SS.conservedRegions(al, { share: 1, min: 3 }), []);
    const text = SS.summary(al, { share: 1, min: 3 }).join(' ');
    assert.match(text, /One protein sequence, 10 columns/);
    assert.match(text, /nothing to compare/);
    assert.doesNotMatch(text, /same letter|conserved region/)
});

test('places to jump to: differences, gaps and variants', () => {
    const al = make('>a\nACG--TA\n>b\nACT--TA\n>c\nACGAATA', { variants: 'POS,REF,ALT\n2,C,T\n4,T,G' });
    assert.deepEqual(SS.places(al, 'difference').map(p => [p.from, p.to]), [[2, 2]]);
    assert.deepEqual(SS.places(al, 'gap').map(p => [p.from, p.to]), [[3, 4]]);
    assert.deepEqual(SS.places(al, 'variant').map(p => [p.from, p.to]), [[1, 1], [5, 5]])
});

test('the summary gives the shape, the gaps, the regions and the odd one out', () => {
    const lines = SS.summary(make(small), { share: 1, min: 3 });
    assert.deepEqual(lines, [
        '3 protein sequences, 10 columns.',
        '8 columns, 80%, have the same letter in every sequence.',
        'Gaps in 1 column.',
        '1 conserved region: columns 1 to 4.',
        'Least like the reference, Human: Chick, 89% identical.'
    ]);
    const none = SS.summary(make(small), { share: 1, min: 9 }).join(' ');
    assert.match(none, /No conserved region with these settings/)
});

test('when every sequence equals the reference, none is singled out', () => {
    assert.match(SS.summary(make('>a\nACDEF\n>b\nACDEF'), { share: 1, min: 3 }).join(' '), /Every sequence is identical to the reference, a\./)
});

test('a column is described briefly, row by row when there are few', () => {
    const al = make(small);
    assert.equal(SS.describe(al, 0), 'Column 1. A in all 3.');
    assert.equal(SS.describe(al, 7), 'Column 8. I, V, A.');
    assert.equal(SS.describe(al, 4), 'Column 5. F, F, gap.')
});

test('a deep column is described by counts, most common first', () => {
    const letters = [...'PPPPGGA-'],
        al = make(letters.map((x, i) => '>s' + i + '\nM' + x).join('\n'));
    assert.equal(SS.describe(al, 1), 'Column 2. P in 4 of 8, G in 2, A in 1, 1 gap.')
});

test('the full description adds the residue, the reference position and conservation', () => {
    const al = make('>r\nM--P\n>s\nMAAP', { first: 10 });
    assert.equal(SS.describe(al, 3, true), 'Column 4. P in all 2, proline. Reference position 11. Conservation 100%.');
    assert.equal(SS.describe(al, 1, true), 'Column 2. gap, A. Gap in the reference. Conservation 50%.')
});

test('a variant is always mentioned', () => {
    const al = make('>r\nACGT\n>s\nACGT', { variants: 'POS,REF,ALT\n2,C,T' });
    assert.equal(SS.describe(al, 1), 'Column 2. C in all 2. Variant C to T.')
});

test('text window: whole blocks, letters first, and a line marking agreement', () => {
    const al = make(small);
    assert.deepEqual(SS.textWindow(al, 6, 5), {
        from: 5,
        to: 9,
        lines: ['GHIKL Human', 'GHVKL Mouse', 'GHAKL Chick', '**.** * all agree']
    });
    assert.equal(SS.textWindow(al, 9, 4).lines[0], 'KL   Human')
});

test('a finding keeps its evidence, for a range and for a single column', () => {
    const al = make(small, { first: 5 }),
        rule = 'All sequences agree in at least 3 columns in a row.',
        range = SS.finding(al, { from: 0, to: 3, what: 'Conserved region', rule });
    assert.deepEqual(range, {
        what: 'Conserved region', from: 0, to: 3, refFrom: 5, refTo: 8, letters: 'ACDE',
        identical: 4, conservation: 1, gapColumns: 0, variants: [], rule, note: '',
        evidence: '4 of 4 columns have the same letter in every sequence. Mean conservation 100%. No gaps.'
    });
    const one = SS.finding(al, { from: 7, to: 7, what: 'Column' });
    assert.equal(one.evidence, 'I, V, A. Conservation 33%. No gaps.');
    assert.equal(SS.placeText(range), 'Conserved region, columns 1 to 4');
    assert.equal(SS.placeText(one), 'Column 8')
});

test('a finding inside a gap of the reference has no reference position', () => {
    const f = SS.finding(make('>r\nM--P\n>s\nMAAP'), { from: 1, to: 2, what: 'Range' });
    assert.deepEqual([f.refFrom, f.refTo, f.letters, f.gapColumns], [null, null, '--', 2])
});

test('the text report can be read on its own and names the data and the rule', () => {
    const al = make(small),
        f = SS.finding(al, { from: 0, to: 3, what: 'Conserved region', rule: 'My rule.' });
    f.note = 'Check against the structure.';
    const hash = createHash('sha256').update('x').digest('hex'),
        text = SS.report(al, [f], { share: 1, min: 3 }, { made: '2026-12-25 14:00 UTC', hash });
    for (const part of ['Nucleotune findings', 'Alignment: Test', 'Made: 2026-12-25 14:00 UTC', '3 protein sequences, 10 columns.', 'Reference: Human', '1. Conserved region, columns 1 to 4', 'Reference positions: 1 to 4', 'Letters in the reference: ACDE', 'Rule: My rule.', 'Note: Check against the structure.', hash, 'Gaps count against it']) assert.ok(text.includes(part), part);
    assert.ok(text.split('\n').every(l => !/[—–\t]/.test(l)), 'plain characters only');
    assert.match(SS.report(al, [], { share: 1, min: 3 }, { made: 'now' }), /No findings saved/)
});

test('the table holds one row per finding, and a note cannot become a formula', () => {
    const al = make(small),
        f = SS.finding(al, { from: 4, to: 4, what: 'Column' });
    f.note = '=1+1, "x"';
    const [head, row, ...more] = SS.findingsCsv([f]).split('\r\n');
    assert.equal(more.length, 0);
    assert.equal(head.split(',').length, 14);
    assert.ok(row.startsWith('"1","Column","5","5","5","5","F","0","0.6667","1",'), row);
    assert.ok(row.endsWith(`"'=1+1, ""x"""`), row)
});

test('a share just below all is not called 100%, nor one just above none 0%', () => {
    const a = 'ACDEFGHIKL'.repeat(100),
        near = SS.summary(make('>ref\n' + a + '\n>other\n' + a.slice(0, 500) + 'W' + a.slice(501)), { share: 1, min: 3 }).join(' ');
    assert.doesNotMatch(near, /100%/);
    assert.match(near, /999 columns, over 99%, have the same letter/);
    assert.match(near, /other is over 99% identical/);
    const far = SS.summary(make('>ref\n' + 'A'.repeat(1000) + '\n>other\nA' + 'W'.repeat(999)), { share: 1, min: 3 }).join(' ');
    assert.match(far, /1 column, under 1%, has/)
});

test('sequences that agree only where both have a letter are not called identical', () => {
    const text = seqs => SS.summary(make(seqs), { share: 1, min: 3 }).join(' ');
    assert.match(text('>ref\nACDEFGHIKL\n>other\nACD-------'), /Where both have a letter, every sequence is identical to the reference, ref\./);
    assert.match(text('>ref\nACDEF-GHIK\n>other\nACDEF-GHIK'), /\. Every sequence is identical to the reference, ref\./)
});
