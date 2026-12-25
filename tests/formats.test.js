import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/formats.js';
import { openStudio, read } from './helpers/studio.js';

const { toFasta } = globalThis.SS;

test('FASTA and plain lines pass through untouched', () => {
    for (const text of ['>a\nACGT\n>b\nAC-T', 'ACGT\nACGA', 'CLUSTALKR\nCLUSTALKK', ''])
        assert.deepEqual(toFasta(text), { text, format: null })
});

test('Clustal blocks are joined by name, without counts or conservation marks', () => {
    const text = 'CLUSTAL W (1.83) multiple sequence alignment\r\n\r\n\r\nseq1   ACGT-A 5\r\nseq2   ACGTTA 6\r\n       ****.*\r\n\r\nseq1   GG 7\r\nseq2   G- 7\r\n       * \r\n';
    assert.deepEqual(toFasta(text), { text: '>seq1\nACGT-AGG\n>seq2\nACGTTAG-', format: 'Clustal' })
});

test('headers written by other aligners in Clustal layout are recognised', () => {
    for (const head of ['CLUSTALW', 'CLUSTAL 2.1 multiple sequence alignment', 'CLUSTAL O(1.2.4) multiple sequence alignment', 'MUSCLE (3.8) multiple sequence alignment', 'CLUSTAL format alignment by MAFFT (v7.505)'])
        assert.equal(toFasta(head + '\n\na  AC\nb  AG\n').format, 'Clustal', head)
});

test('Stockholm rows are read, annotation is skipped, and wrapped blocks are joined', () => {
    const text = '# STOCKHOLM 1.0\n#=GF ID Test\n\nA/1-4   AC.G\n#=GR A/1-4 SS HH.H\nB/1-4   ACTG\n#=GC SS_cons ....\n\nA/1-4   TT\nB/1-4   T-\n//\n';
    assert.deepEqual(toFasta(text), { text: '>A/1-4\nAC.GTT\n>B/1-4\nACTGT-', format: 'Stockholm' })
});

test('only the first alignment of a Stockholm collection is read, and that is reported', () => {
    const one = '# STOCKHOLM 1.0\nA AC\nB AG\n//\n';
    assert.deepEqual(toFasta(one + one.replaceAll('A ', 'C ')), { text: '>A\nAC\n>B\nAG', format: 'Stockholm', note: 'The file holds several alignments. Only the first was read.' })
});

test('a file that would shift columns is refused, never padded', () => {
    const clustal = 'CLUSTAL\n\n';
    assert.throws(() => toFasta(clustal + 'a AC\nb AG\n\na TT\n'), /b has 2 columns and a has 4/);
    assert.throws(() => toFasta(clustal + 'a AC\na AG\n'), /name a appears twice/);
    assert.throws(() => toFasta(clustal + 'a\n'), /line 3/i);
    assert.throws(() => toFasta(clustal), /no sequences/)
});

test('the sample Clustal and Stockholm files play exactly like the FASTA one', () => {
    const { run, $ } = openStudio(),
        load = name => {
            run(`load(${JSON.stringify(read('samples/alpha-globins.' + name))}, 'x')`);
            return run('rows.map(r => r.seq)')
        },
        fasta = load('fasta');
    assert.equal(fasta.length, 3);
    assert.deepEqual(load('aln'), fasta);
    assert.equal($('msg').textContent, 'Loaded 3 rows from Clustal format.');
    assert.deepEqual(load('sto'), fasta);
    assert.equal($('msg').textContent, 'Loaded 3 rows from Stockholm format.');
    assert.deepEqual(run('rows.map(r => r.name)'), read('samples/alpha-globins.fasta').match(/(?<=>)\S+/g))
});

test('pasted data is not given the alphabet of the example before it', () => {
    const { run, $ } = openStudio(),
        paste = text => {
            $('input').value = text;
            $('input').oninput();
            $('load').click();
            return run('kind')
        };
    assert.equal(run('kind'), 'DNA');
    assert.equal(paste('>a\nMVLSPADK'), 'Protein');
    assert.equal(paste('>a\nACGU'), 'RNA');
    $('type').value = 'Protein';
    $('type').onchange();
    assert.equal(paste('>a\nACGT'), 'Protein', 'an alphabet the visitor chose is kept');
    run('demo(0)');
    assert.equal(paste('>a\nACGT'), 'Protein', 'also after opening an example')
});
