// Record identifiers become links to the databases they come from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/sources.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    links = text => SS.sourceLinks(text).filter(x => x.url).map(x => x.text + ' ' + new URL(x.url).host);

test('identifiers lead to their own database', () => {
    assert.deepEqual(links('Alpha globins · P69905 P01942 A0A024R161'), ['P69905 www.uniprot.org', 'P01942 www.uniprot.org', 'A0A024R161 www.uniprot.org']);
    assert.deepEqual(links('NC_012920.1 and NM_000518.5'), ['NC_012920.1 www.ncbi.nlm.nih.gov', 'NM_000518.5 www.ncbi.nlm.nih.gov']);
    assert.deepEqual(links('URS00002C9E9D, ENSMUSG00000029580'), ['URS00002C9E9D rnacentral.org', 'ENSMUSG00000029580 www.ensembl.org']);
    assert.deepEqual(links('sp|P01308|INS_HUMAN'), ['P01308 www.uniprot.org'])
});

test('ordinary words and samples stay plain, and no text is lost', () => {
    const text = 'Sample 12, B2 mutant, patient_P1, MY_P69905X <b>';
    assert.deepEqual(links(text), []);
    assert.equal(SS.sourceLinks('x P69905 y').map(p => p.text).join(''), 'x P69905 y')
});

test('the Studio links the loaded record, and a file name cannot inject markup', () => {
    const page = openStudio({ url: '?lib=0' }),
        found = page.$('dataLabel').querySelectorAll('a');
    assert.equal(found.length, 3);
    assert.ok(found.every(a => a.getAttribute('rel') === 'noopener noreferrer' && a.getAttribute('target') === '_blank'));
    page.run("(load('>a\\nACGT', '<img src=x> P69905'), 1)");
    assert.equal(page.$('dataLabel').querySelectorAll('img').length, 0);
    assert.equal(page.$('dataLabel').textContent, '<img src=x> P69905')
});

test('the Explorer links the records of the open alignment', () => {
    const page = openStudio({ file: 'explore.html' });
    page.$('openExample').click();
    assert.deepEqual(page.$('title').querySelectorAll('a').map(a => a.textContent), ['P69905', 'P01942', 'P01994'])
});
