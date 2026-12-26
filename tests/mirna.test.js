// microRNAs from the copy of miRBase that comes with the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../js/core/mirna.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    SMALL = `>hsa Homo sapiens
let-7a-5p 62 UGAGGUAGUAGGUUGUAUAGUU
let-7a-3p 4481 CUAUACAAUCUACUGUCUUUC
let-7b-5p 63 UGAGGUAGUAGGUUGUGUGGUU
miR-21-5p 76 UAGCUUAUCAGACUGAUGUUGA
miR-21-3p 4494 CAACACCAGUCGAUGGGCUGU
miR-210-3p 267 CUGUGCGUGUGACAGCGGCUGA
>mmu Mus musculus
miR-21a-5p 530 UAGCUUAUCAGACUGAUGUUGA
>aaa Some species
miR-21 9999 UAGCUUAUCAGACUGAUGUUGAA`,
    find = q => SS.findMirna(q, SMALL),
    names = q => find(q).found.map(x => x.name);

test('a microRNA is found by name, in any case, and by accession', () => {
    assert.deepEqual(names('hsa-miR-21-5p'), ['hsa-miR-21-5p']);
    assert.deepEqual(names('HSA-MIR-21-5P'), ['hsa-miR-21-5p']);
    assert.deepEqual(find('MIMAT0000076').found, [{ name: 'hsa-miR-21-5p', id: 'MIMAT0000076', seq: 'UAGCUUAUCAGACUGAUGUUGA', species: 'Homo sapiens' }]);
    assert.deepEqual(names('MIR21'), ['hsa-miR-21-5p', 'hsa-miR-21-3p'], 'a human gene name')
});

test('part of a name finds the family, and never a longer number', () => {
    assert.deepEqual(names('hsa-let-7'), ['hsa-let-7a-5p', 'hsa-let-7a-3p', 'hsa-let-7b-5p']);
    assert.deepEqual(names('hsa-let-7-5p'), ['hsa-let-7a-5p', 'hsa-let-7b-5p']);
    assert.deepEqual(names('hsa-miR-21'), ['hsa-miR-21-5p', 'hsa-miR-21-3p']);
    // Without a species: every species, the best known ones first.
    assert.deepEqual(names('miR-21-5p'), ['hsa-miR-21-5p', 'mmu-miR-21a-5p'])
});

test('a list keeps its order, without repeats, and says what is missing', () => {
    const r = find('hsa-miR-21-5p, hsa-let-7a-5p; hsa-miR-21-5p\nhsa-miR-9999');
    assert.deepEqual(r.found.map(x => x.name), ['hsa-miR-21-5p', 'hsa-let-7a-5p']);
    assert.deepEqual(r.missing, ['hsa-miR-9999']);
    assert.deepEqual(find('  ').found, []);
    assert.deepEqual(find('(.*)').found, [])
});

test('the bundled copy is complete and readable', () => {
    const text = readFileSync(new URL('../js/data/mirbase.js', import.meta.url), 'utf8'),
        was = SS.MIRBASE;
    (0, eval)(text);
    const all = SS.mirnas(SS.MIRBASE);
    assert.equal(all.length, 74463);
    assert.equal(new Set(all.map(x => x.name.split('-')[0])).size, 323);
    assert.ok(all.every(x => /^[ACGU]{15,60}$/.test(x.seq) && /^MIMAT\d{7}$/.test(x.id)));
    // Two letters longer than in release 22.
    assert.equal(SS.findMirna('hsa-miR-21-5p', SS.MIRBASE).found[0].seq, 'UAGCUUAUCAGACUGAUGUUGACU');
    SS.MIRBASE = was
});

const ask = async (page, text) => {
    page.run('SS.MIRBASE = ' + JSON.stringify(SMALL));
    page.$('db').value = 'miRBase · microRNA';
    page.$('accession').value = text;
    await page.$('fetchBtn').onclick()
};

test('one press leads to the lookup by name', () => {
    const page = openStudio();
    page.$('byId').onclick();
    assert.equal(page.$('library').open, true);
    assert.equal(page.$('browse').getAttribute('aria-expanded'), 'true');
    assert.ok(page.run("$('accession') === document.activeElement"))
});

test('the Studio loads a microRNA without asking the network', async () => {
    const page = openStudio();
    page.run('globalThis.fetch = () => { throw Error("no network") }; 1');
    await ask(page, 'hsa-miR-21-5p');
    assert.equal(page.run('kind'), 'RNA');
    assert.deepEqual(page.run('rows.map(r => r.name)'), ['hsa-miR-21-5p MIMAT0000076']);
    assert.match(page.$('dataLabel').innerHTML, /mirbase\.org\/mature\/MIMAT0000076/)
});

test('several microRNAs line up at the 5 prime end, where the seed is', async () => {
    const page = openStudio();
    await ask(page, 'hsa-let-7-5p');
    assert.equal(page.run('rows.length'), 2);
    assert.equal(page.run('cols.slice(0, 16).every(c => c.share === 1)'), true)
});

test('when both arms fit, the visitor chooses one', async () => {
    const page = openStudio(),
        before = page.run('label');
    await ask(page, 'hsa-let-7');
    assert.equal(page.run('label'), before, 'nothing is loaded yet');
    assert.match(page.$('remote').textContent, /5p arm \(2\).*3p arm \(1\)/);
    page.run("mirnaArm('3p')");
    assert.deepEqual(page.run('rows.map(r => r.name)'), ['hsa-let-7a-3p MIMAT0004481'])
});

test('an unknown microRNA is named and leaves the sequences alone', async () => {
    const page = openStudio(),
        before = page.run('label');
    await ask(page, 'hsa-miR-99999 <b>');
    assert.equal(page.run('label'), before);
    assert.match(page.$('remote').textContent, /No microRNA.*hsa-miR-99999/);
    assert.doesNotMatch(page.$('remote').innerHTML, /<b>/)
});
