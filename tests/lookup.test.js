// The databases under Look up by ID, and what each one is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const names = run => run("Array.from($('db').options).map(o => o.value)");

test('only databases that answer a browser are offered', () => {
    const { run } = openStudio();
    // RNAcentral sends no permission for other sites to read its records, so a lookup there could only fail.
    assert.deepEqual(names(run), ['UniProt · protein', 'ENA · nucleotide', 'NCBI · DNA', 'NCBI · RNA', 'AlphaFold DB · protein and model', 'miRBase · microRNA'])
});

test('each database suggests an identifier of its own', () => {
    const { run, $ } = openStudio(),
        hints = names(run).map(name => { run(`($('db').value = '${name}', $('db').onchange(), 1)`); return $('accession').placeholder });
    assert.deepEqual(hints, ['P69905', 'X56734', 'NC_012920.1', 'NM_000518.5', 'P69905', 'hsa-miR-21-5p'])
});

for (const [name, id, host, kind, letters] of [
    ['UniProt · protein', 'P69905', 'rest.uniprot.org', 'Protein', 'MVLSPADKTN'],
    ['ENA · nucleotide', 'X56734', 'www.ebi.ac.uk', 'DNA', 'ACGTTGCA'],
    ['NCBI · DNA', 'NC_012920.1', 'eutils.ncbi.nlm.nih.gov', 'DNA', 'ACGTTGCA'],
    ['NCBI · RNA', 'NM_000518.5', 'eutils.ncbi.nlm.nih.gov', 'RNA', 'ACGUUGCA']
]) test(name + ' is asked for the record and loads it as ' + kind, async () => {
    const { run, give } = openStudio(), asked = [];
    give('fetch', async url => {
        asked.push(url);
        let sent = false;
        const value = new TextEncoder().encode('>' + id + '\n' + letters.replaceAll('U', 'T'));
        return { ok: true, body: { getReader: () => ({ read: async () => sent ? { done: true } : (sent = true, { value, done: false }), cancel() {} }) } }
    });
    run(`($('db').value = '${name}', $('accession').value = '${id}', void $('fetchBtn').click(), 1)`);
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(new URL(asked[0]).hostname, host);
    assert.ok(asked[0].includes(id));
    assert.deepEqual(run('[kind, rows[0].seq, label]'), [kind, letters, name + ' · ' + id])
});
