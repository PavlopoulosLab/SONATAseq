// Looking up a protein in the AlphaFold database: one accession gives the sequence and the model.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/structure.js';
import { openStudio } from './helpers/studio.js';

const { SS } = globalThis;
const RECORD = {
    uniprotAccession: 'P69905', uniprotDescription: 'Hemoglobin subunit alpha', gene: 'HBA1',
    organismScientificName: 'Homo sapiens', uniprotSequence: 'MVLSPADKTNVKAAW', cifUrl: 'https://alphafold.ebi.ac.uk/files/AF-P69905-F1-model_v6.cif'
};
const THREE = { A: 'ALA', D: 'ASP', K: 'LYS', L: 'LEU', M: 'MET', N: 'ASN', P: 'PRO', S: 'SER', T: 'THR', V: 'VAL', W: 'TRP' };
const CIF = ['data_AF', '_ma_qa_metric.name pLDDT', 'loop_', '_atom_site.group_PDB', '_atom_site.label_atom_id', '_atom_site.label_comp_id',
    '_atom_site.auth_asym_id', '_atom_site.auth_seq_id', '_atom_site.Cartn_x', '_atom_site.Cartn_y', '_atom_site.Cartn_z', '_atom_site.B_iso_or_equiv',
    '_atom_site.type_symbol', ...[...RECORD.uniprotSequence].map((x, k) => `ATOM CA ${THREE[x]} A ${k + 1} ${k * 3.8} 0 0 9${k % 10}.5 C`), '#'].join('\n');

// Stands in for the database, so no test reaches the network.
const lookUp = async (typed, { records = [RECORD], cif = CIF } = {}) => {
    const page = openStudio();
    page.give('URL', URL);
    page.run(`(globalThis.asked = [], request = async (url, type) => {
        asked.push(url);
        const reply = type === 'json' ? ${JSON.stringify(records)} : ${JSON.stringify(cif)};
        if (!reply) throw Error('not found');
        return reply
    }, $('db').value = 'AlphaFold DB · protein and model', $('accession').value = ${JSON.stringify(typed)}, 1)`);
    page.run("$('fetchBtn').click(); 1");
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    return page
};

test('a record becomes one FASTA entry named after its accession', () => {
    assert.equal(SS.modelFasta(RECORD), '>P69905 HBA1 Hemoglobin subunit alpha · Homo sapiens\nMVLSPADKTNVKAAW');
    assert.equal(SS.modelFasta({ ...RECORD, gene: 'A\n>B' }).split('\n').length, 2, 'a name cannot start another record');
    assert.throws(() => SS.modelFasta({ uniprotAccession: 'P69905' }), /no sequence/i)
});

test('one accession loads the sequence with its model', async () => {
    const { run } = await lookUp('p69905');
    assert.equal(run('rows.length'), 1);
    assert.equal(run('rows[0].seq'), RECORD.uniprotSequence);
    assert.equal(run('kind'), 'Protein');
    assert.equal(run('shapes[0].name'), 'AF-P69905.cif');
    assert.equal(run('shapes[0].plddt'), true);
    assert.match(run("$('remote').textContent"), /with its AlphaFold model/)
});

test('a model of another protein is not claimed', async () => {
    const { run } = await lookUp('P69905', { records: [{ ...RECORD, uniprotSequence: 'GGGGGHHHHHCCCCCFFFFF' }] });
    assert.match(run("$('remote').textContent"), /not its model/)
});

test('the record asked for is used when isoforms come with it', async () => {
    const { run } = await lookUp('P69905', { records: [{ ...RECORD, uniprotAccession: 'P69905-2', uniprotSequence: 'MVL' }, RECORD] });
    assert.equal(run('rows[0].seq'), RECORD.uniprotSequence)
});

test('the sequence stays when the model cannot be fetched, and the page says so', async () => {
    const { run } = await lookUp('P69905', { cif: '' });
    assert.equal(run('rows[0].seq'), RECORD.uniprotSequence);
    assert.equal(run('shapes.filter(Boolean).length'), 0);
    assert.match(run("$('remote').textContent"), /not its model \(not found\)/)
});

test('a gene name is refused before anything is sent', async () => {
    const { run } = await lookUp('HBA1');
    assert.equal(run('asked.length'), 0);
    assert.match(run("$('remote').textContent"), /UniProt accession/)
});

test('a model is only taken from the database itself', async () => {
    const { run } = await lookUp('P69905', { records: [{ ...RECORD, cifUrl: 'https://example.org/x.cif' }] });
    assert.equal(run('asked.length'), 1);
    assert.match(run("$('remote').textContent"), /unexpected address/);
    assert.equal(run('shapes.filter(Boolean).length'), 0)
});

const fetchText = async text => {
    const page = openStudio();
    page.give('AbortSignal', { timeout: () => undefined });
    page.give('reply', text);
    page.run(`globalThis.fetch = async () => { let sent = false; return { ok: true, body: { getReader: () => ({ read: async () => sent ? { done: true } : (sent = true, { done: false, value: new TextEncoder().encode(reply) }) }) } } }; $('db').selectedIndex = 0; $('accession').value = 'O53508'; $('fetchBtn').click(); 1`);
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    return page
};

test('a record whose name holds an arrow is loaded, and two records are still refused', async () => {
    const one = await fetchText('>sp|O53508|MPTA Alpha-(1->6)-mannopyranosyltransferase A\nMTTPSHAPAV\n');
    assert.equal(one.run('rows[0].seq'), 'MTTPSHAPAV');
    assert.match(one.$('remote').textContent, /Loaded O53508/);
    const two = await fetchText('>a\nMTTPS\n>b\nMTTPS\n');
    assert.match(two.$('remote').textContent, /Expected one FASTA record/)
});
