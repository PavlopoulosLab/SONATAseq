// Protein structures: reading files, exposure, superposition and matching to rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/structure.js';

const { SS } = globalThis;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);

const NAMES = { A: 'ALA', G: 'GLY', S: 'SER', K: 'LYS', V: 'VAL', L: 'LEU', D: 'ASP', T: 'THR', P: 'PRO', N: 'ASN', H: 'HIS', F: 'PHE', E: 'GLU', M: 'MSE' };
const atom = ({ type = 'ATOM', name = 'CA', alt = ' ', aa = 'ALA', chain = 'A', n = 1, code = ' ', x = 0, y = 0, z = 0, b = 0, el = name[0] }) =>
    type.padEnd(6) + '    1 ' + (' ' + name).padEnd(4) + alt + aa.padStart(3) + ' ' + chain + String(n).padStart(4) + code + '   ' + [x, y, z].map(v => v.toFixed(3).padStart(8)).join('') + '  1.00' + b.toFixed(2).padStart(6) + '          ' + el.padStart(2);
// A chain along a loose helix, one alpha carbon per letter.
const spot = i => [5 * Math.cos(i * 1.7), 5 * Math.sin(i * 1.7), 1.5 * i];
const chainOf = (seq, chain = 'A', at = spot, first = 1) => Array.from(seq).map((aa, i) => {
    const [x, y, z] = at(i);
    return atom({ type: aa === 'M' ? 'HETATM' : 'ATOM', aa: NAMES[aa], chain, n: first + i, x, y, z })
}).join('\n');

test('a PDB file gives its chains, without water, hydrogens or second conformations', () => {
    const text = [
        atom({ n: 1, aa: 'GLY', x: 1 }), atom({ n: 1, aa: 'GLY', name: 'N', x: 2 }), atom({ n: 1, aa: 'GLY', name: 'H', x: 3 }),
        atom({ n: 2, aa: 'SER', alt: 'A', x: 4 }), atom({ n: 2, aa: 'SER', alt: 'B', x: 5 }),
        atom({ n: 2, code: 'A', aa: 'LYS', x: 6 }),
        atom({ n: 3, aa: 'MSE', type: 'HETATM', x: 7 }),
        atom({ n: 90, aa: 'HOH', type: 'HETATM', name: 'O', x: 8 }),
        atom({ n: 1, chain: 'B', aa: 'VAL', x: 9 }), 'END'
    ].join('\n');
    const chains = SS.readStructure(text);
    assert.deepEqual(chains.map(c => [c.id, c.seq]), [['A', 'GSKM'], ['B', 'V']]);
    assert.deepEqual(chains[0].residues[1].ca, [4, 0, 0]);
    assert.equal(chains[0].residues[0].atoms.length, 2)
});

test('an mmCIF file gives the same chains, with quoted names and columns in any order', () => {
    const text = `data_TEST
loop_
_atom_site.group_PDB
_atom_site.auth_asym_id
_atom_site.label_asym_id
_atom_site.auth_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.label_comp_id
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.type_symbol
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.B_iso_or_equiv
_atom_site.pdbx_PDB_model_num
ATOM A A 1 ? GLY N . N 0 0 0 10 1
ATOM A A 1 ? GLY CA . C 1 2 3 10 1
ATOM A A 2 ? SER "CA" A C 4 5 6 10 1
ATOM A A 2 ? SER CA B C 9 9 9 10 1
HETATM A C 3 ? HEM "O5'" . O 9 9 9 10 1
ATOM X B 7 ? LYS CA . C 7 8 9 10 1
#
loop_
_other.id
1
`;
    const chains = SS.readStructure(text);
    assert.deepEqual(chains.map(c => [c.id, c.seq]), [['A', 'GS'], ['X', 'K']]);
    assert.deepEqual(chains[0].residues.map(r => r.ca), [[1, 2, 3], [4, 5, 6]])
});

test('models that repeat a chain are read once, and models with other proteins are kept', () => {
    const model = (n, seq) => 'MODEL     ' + n + '\n' + chainOf(seq) + '\nENDMDL';
    assert.deepEqual(SS.readStructure([model(1, 'GSKAV'), model(2, 'GSKAV')].join('\n')).map(c => c.seq), ['GSKAV']);
    assert.deepEqual(SS.readStructure([model(1, 'GSKAV'), model(2, 'GSKLV')].join('\n')).map(c => [c.id, c.seq]), [['A', 'GSKAV'], ['A, model 2', 'GSKLV']])
});

test('text without protein coordinates is refused in plain words', () => {
    for (const text of ['', 'hello', '>seq\nACDE', atom({ aa: 'HOH', name: 'O', type: 'HETATM' })]) assert.throws(() => SS.readStructure(text), /No protein coordinates/)
});

test('a lone atom shows its whole surface, and neighbors hide what they cover', () => {
    const r = 1.7 + 1.4,
        whole = 4 * Math.PI * r * r,
        one = [{ el: 'C', x: 0, y: 0, z: 0 }];
    near(SS.surfaceArea(one)[0], whole, 1e-6);
    // Two equal spheres at distance d each lose a cap of height r - d / 2.
    const d = 2,
        two = [...one, { el: 'C', x: d, y: 0, z: 0 }];
    near(SS.surfaceArea(two)[0], whole - 2 * Math.PI * r * (r - d / 2), whole * .02);
    near(SS.surfaceArea([...one, { el: 'O', x: 50, y: 0, z: 0 }])[0], whole, 1e-6)
});

test('exposure is a share of the largest surface the residue can have, from 0 to 1', () => {
    const [chain] = SS.readStructure(atom({ aa: 'GLY' }));
    near(SS.exposure(chain)[0], 1);
    const [buried] = SS.readStructure([atom({ aa: 'TRP' }), ...[[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 2], [0, 0, -2]].map(([x, y, z], i) => atom({ n: 2 + i, x, y, z }))].join('\n'));
    assert.ok(SS.exposure(buried)[0] < .1)
});

const turn = ([x, y, z]) => [-y + 10, x - 4, z + 7];
test('superposing undoes a turn and a shift', () => {
    const points = Array.from({ length: 12 }, (_, i) => spot(i)),
        { rmsd, move } = SS.superpose(points.map(turn), points);
    near(rmsd, 0, 1e-6);
    move(turn(points[5])).forEach((v, k) => near(v, points[5][k], 1e-6))
});

test('superposing never mirrors a structure', () => {
    const points = Array.from({ length: 12 }, (_, i) => spot(i));
    assert.ok(SS.superpose(points.map(([x, y, z]) => [-x, y, z]), points).rmsd > 1)
});

test('a chain finds its row, with a missing loop and a changed letter', () => {
    const row = 'GSKAVLDTPNHFEKLSAVGGKDLTPSANVLHEFKDSGTPLVANKEHS',
        seen = row.slice(2, 20) + row.slice(26, 40).replace('HEF', 'HAF'),
        hit = SS.matchChain(seen, row);
    assert.equal(hit.at.length, seen.length);
    assert.equal(hit.at[0], 2);
    assert.equal(hit.at[17], 19);
    assert.equal(hit.at[18], 26);
    assert.equal(hit.at.at(-1), 39);
    near(hit.identity, 31 / 32)
});

test('a chain does not match an unrelated or merely related row', () => {
    const row = 'GSKAVLDTPNHFEKLSAVGGKDLTPSANVLHEFKDSGTPLVANKEHS';
    assert.equal(SS.matchChain('PLNTDHEFAAGSVKLNTPDEHHKSFLAGVTNPD', row), null);
    // One letter in seven differs, as between human and mouse alpha globin.
    assert.equal(SS.matchChain(Array.from(row).map((x, i) => i % 7 === 3 ? 'W' : x).join(''), row), null)
});

const aligned = ['GSKAV--LDTPNHFEKLSAVGG', 'GSRAVKKLDTPNHFEKLS-VGG'];
const shape = (seq, at) => SS.fitChain(SS.readStructure(chainOf(seq, 'A', at))[0], seq);
test('distances are measured between aligned letters after superposition', () => {
    const [a, b] = aligned.map(s => s.replaceAll('-', '')),
        one = shape(a, spot),
        // The second protein has two more letters, so its later letters sit where their partners are.
        two = shape(b, i => turn(i < 5 ? spot(i) : i < 7 ? [30, 30, 30] : i < 18 ? spot(i - 2) : spot(i - 1))),
        { distance, rmsd, pairs } = SS.structureDistances(aligned, [one, two], 0);
    near(rmsd[1], 0, .002);
    assert.equal(pairs[1], 19);
    assert.equal(distance[1][5], null);
    assert.equal(distance[1][18], null);
    near(distance[1][0], 0, .002);
    assert.equal(distance[0][0], 0);
    const raw = SS.structureDistances(aligned, [one, two], 0, false);
    assert.ok(raw.rmsd[1] > 5)
});

test('rows without a structure, or with too few shared letters, get no distances', () => {
    const one = shape('GSKAVLDTPNHFEKLSAVGG', spot),
        none = SS.structureDistances(aligned, [one, null], 0);
    assert.equal(none.rmsd[1], null);
    assert.ok(none.distance[1].every(x => x === null));
    assert.ok(SS.structureDistances(aligned, [null, one], 0).distance[1].every(x => x === null))
});

test('saved structures are checked before use', () => {
    const good = shape('GSKAV', spot);
    good.name = 'x.pdb';
    assert.deepEqual(SS.safeShape(JSON.parse(JSON.stringify(good)), 5), good);
    for (const bad of [null, 5, {}, { ...good, exposure: [1] }, { ...good, exposure: [9, 0, 0, 0, 0] }, { ...good, ca: [[1, 2], 0, 0, 0, 0] }, { ...good, name: 5 }]) assert.equal(SS.safeShape(bad, 5), null);
    assert.equal(SS.safeShape(good, 6), null)
});
