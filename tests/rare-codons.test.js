// Rare codons are held longer, the way a ribosome waits for a rare tRNA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// CTG is the commonest leucine codon in E. coli, CTA one of the rarest. Both are leucine, so both play one note.
const SEQ = '>a\nCTGCTGCTACTG',
    open = (extra = '') => {
        const page = openStudio();
        page.run(`$('type').value = 'DNA'; load(${JSON.stringify(SEQ)}); $('mode').value = 'Codons'; ${extra}; refresh(); 1`);
        return page
    },
    lengths = run => run("events().filter(e => e.src.startsWith('Codon')).map(e => +e.l.toFixed(4))");

test('without a table every codon is the same length', () => {
    const { run } = open();
    assert.equal(run("val('codonUse')"), 'Ignore');
    const l = lengths(run);
    assert.equal(l.length, 4);
    assert.equal(new Set(l).size, 1)
});

test('with a table the rare codon is held longer than the common one', () => {
    const { run } = open("$('codonUse').value = 'E. coli'");
    const l = lengths(run);
    assert.equal(l.length, 4);
    assert.ok(l[2] > l[0] * 1.5, l.join(' '));
    assert.equal(l[0], l[1]);
    assert.equal(l[0], l[3])
});

test('the table is one of four organisms and the notes themselves do not move', () => {
    const page = open(),
        notes = () => page.run("events().filter(e => e.src.startsWith('Codon')).map(e => e.p)"),
        before = notes();
    assert.deepEqual(page.run('Object.keys(CODON_USE)'), ['Human', 'Mouse', 'E. coli', 'Yeast']);
    page.run("$('codonUse').value = 'Yeast'; refresh(); 1");
    assert.deepEqual(notes(), before)
});

test('how often each codon is used is read from the table', () => {
    const { run } = open();
    assert.equal(run("CODON_USE['E. coli'].CTG"), 1);
    assert.ok(run("CODON_USE['E. coli'].CTA") < .1);
    assert.equal(run("Object.keys(CODON_USE['Human']).length"), 64)
});

test('the setting is listed with the others and travels in a link', () => {
    const { run } = open("$('codonUse').value = 'Human'");
    assert.ok(run("PARAMETERS.some(p => p.id === 'codonUse')"));
    assert.ok(run("SHARED.includes('codonUse')"));
    assert.match(JSON.stringify(run('usedParameters()')), /Codon usage/)
});
