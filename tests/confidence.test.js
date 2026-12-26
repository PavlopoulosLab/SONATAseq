// How sure the structure is: B-factors from an experiment, pLDDT from a prediction.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/structure.js';
import { openStudio } from './helpers/studio.js';

const { SS } = globalThis;
// Three residues, with the B-factor in its own column of the PDB line.
const atom = (n, aa, name, x, b) => ('ATOM  ' + String(n).padStart(5) + ' ' + name.padEnd(4) + ' ' + aa + ' A' + String(n).padStart(4) + '    ' +
        x.toFixed(3).padStart(8) + '   0.000   0.000  1.00' + b.toFixed(2).padStart(6) + '           ' + name[0]),
    PDB = [atom(1, 'ALA', 'N', 0, 11), atom(1, 'ALA', 'CA', 1.5, 12.5), atom(2, 'GLY', 'CA', 5, 44), atom(3, 'VAL', 'CA', 8.5, 96)].join('\n'),
    CIF = ['data_x', 'loop_', '_atom_site.group_PDB', '_atom_site.label_atom_id', '_atom_site.label_comp_id', '_atom_site.auth_asym_id',
        '_atom_site.auth_seq_id', '_atom_site.Cartn_x', '_atom_site.Cartn_y', '_atom_site.Cartn_z', '_atom_site.B_iso_or_equiv', '_atom_site.type_symbol',
        'ATOM CA ALA A 1 0 0 0 90.5 C', 'ATOM CA GLY A 2 3.8 0 0 70.0 C', 'ATOM CA VAL A 3 7.6 0 0 30.0 C', '#'].join('\n');

test('the B-factor of each alpha carbon is kept', () => {
    const [chain] = SS.readStructure(PDB);
    assert.deepEqual(chain.residues.map(r => r.b), [12.5, 44, 96]);
    assert.equal(chain.plddt, false)
});

test('a predicted model is recognised, so its values are read as confidence', () => {
    const [chain] = SS.readStructure(CIF.replace('data_x', 'data_AF\n_ma_qa_metric.name pLDDT'));
    assert.deepEqual(chain.residues.map(r => r.b), [90.5, 70, 30]);
    assert.equal(chain.plddt, true)
});

test('a file that only mentions AlphaFold keeps its B-factors, because pLDDT never passes 100', () => {
    // Experimental entries solved with the help of a predicted model name it in their own records.
    // A B-factor of 115 cannot be a percentage, so the word in the file does not make these values confidence.
    const solved = 'REMARK   4 PHASED WITH AN ALPHAFOLD MODEL\n' + PDB.replace(' 96.00', '115.00'),
        [chain] = SS.readStructure(solved);
    assert.equal(chain.plddt, false);
    assert.deepEqual(chain.residues.map(r => r.b), [12.5, 44, 115]);
    // The same marker over values that could all be pLDDT is believed, as long as the file names no experiment.
    const [low] = SS.readStructure(solved.replace('115.00', ' 81.00'));
    assert.equal(low.plddt, true)
});

test('an experimental method in the file means B-factors, even when AlphaFold is named and no value passes 100', () => {
    const model = '_pdbx_initial_refinement_model.source_name AlphaFold\n',
        cif = method => SS.readStructure(CIF.replace('data_x', 'data_x\n' + model + method + '\n#'))[0].plddt,
        pdb = method => SS.readStructure(method + '\nREMARK   4 PHASED WITH AN ALPHAFOLD MODEL\n' + PDB)[0].plddt;
    for (const method of ['EXPDTA    X-RAY DIFFRACTION', 'EXPDTA    X-RAY DIFFRACTION; NEUTRON DIFFRACTION', 'EXPDTA    SOLUTION NMR\r'])
        assert.equal(pdb(method), false, method);
    for (const method of ["_exptl.method 'X-RAY DIFFRACTION'", '_exptl.entry_id 1ABC\n_exptl.method   "ELECTRON MICROSCOPY"', '_exptl.method EPR',
        "_exptl.method\n'X-RAY DIFFRACTION'", '_exptl.method\n;X-RAY DIFFRACTION\n;', "_exptl.crystals_number 1\r\n_exptl.method 'X-RAY DIFFRACTION'\r",
        "loop_\n_exptl.entry_id\n_exptl.method\n1ABC 'X-RAY DIFFRACTION'\n1ABC 'NEUTRON DIFFRACTION'",
        "loop_\n_exptl.method\n_exptl.entry_id\n'SOLID-STATE NMR' 1ABC"])
        assert.equal(cif(method), false, method)
});

test('a predicted model is still read as confidence when its method is missing or theoretical', () => {
    // The records at the top of the files of the AlphaFold Database.
    const title = 'HEADER                                            01-JUN-22\nTITLE     ALPHAFOLD MONOMER V2.0 PREDICTION FOR HEMOGLOBIN SUBUNIT BETA (P68871)\n',
        head = "data_AF-P68871-F1\n#\n_entry.id AF-P68871-F1\n#\nloop_\n_ma_qa_metric.id\n_ma_qa_metric.mode\n_ma_qa_metric.name\n1 global pLDDT\n2 local pLDDT\n#";
    for (const method of ['', 'EXPDTA    THEORETICAL MODEL\n', 'EXPDTA\n']) assert.equal(SS.readStructure(title + method + PDB)[0].plddt, true, method);
    for (const method of ['', "\n_exptl.method 'THEORETICAL MODEL'\n#", '\n_exptl.method ?\n#', '\n_exptl.entry_id AF\n_exptl.method .\n#',
        "\nloop_\n_exptl.entry_id\n_exptl.method\nX-RAY 'THEORETICAL MODEL'\n#", '\n_exptl.method_details none\n#', '\n_exptl_crystal.id 1\n#'])
        assert.equal(SS.readStructure(CIF.replace('data_x', head + method))[0].plddt, true, method)
});

test('a chain fitted to a row carries its values letter by letter', () => {
    const fit = SS.fitChain(SS.readStructure(PDB)[0], 'A-GV');
    assert.deepEqual(fit.trust, [12.5, 44, 96]);
    assert.equal(fit.plddt, false)
});

test('a saved structure without the values still loads, and a wrong one is refused', () => {
    const fit = SS.fitChain(SS.readStructure(PDB)[0], 'AGV'),
        old = { ...fit };
    delete old.trust;
    delete old.plddt;
    assert.deepEqual(SS.safeShape(old, 3).trust, [null, null, null]);
    assert.deepEqual(SS.safeShape(fit, 3).trust, [12.5, 44, 96]);
    assert.equal(SS.safeShape({ ...fit, trust: ['x', 2, 3] }, 3), null)
});

const open = () => {
    const page = openStudio();
    page.run(`$('type').value = 'Protein'; load('>a\\nAGV'); shapes = [SS.fitChain(SS.readStructure(${JSON.stringify(PDB)})[0], 'AGV')]; $('mode').value = 'Direct'; refresh(); 1`);
    return page
};

test('uncertainty is offered beside exposure and distance', () => {
    const { run } = open();
    assert.ok(SHAPE_KINDS_HAS_UNCERTAINTY(run), 'the menus offer it');
    // A high B-factor means an uncertain place, so it counts as more.
    assert.deepEqual(run("[0, 1, 2].map(i => shapeValue('Uncertainty', 0, i))"), [12.5 / 60, 44 / 60, 1])
});
const SHAPE_KINDS_HAS_UNCERTAINTY = run => run("SHAPE_KINDS.includes('Uncertainty') && Array.from($('shapeRough').options, o => o.value).includes('Uncertainty')");

test('for a predicted model the scale turns round, because there a high value is a sure one', () => {
    const { run } = open();
    run("shapes = [{ ...shapes[0], plddt: true, trust: [90, 70, 30] }]; refresh(); 1");
    assert.deepEqual(run("[0, 1, 2].map(i => +shapeValue('Uncertainty', 0, i).toFixed(3))"), [.1, .3, .7])
});

test('the uncertain places sound rougher', () => {
    const { run } = open();
    run("$('shapeRough').value = 'Uncertainty'; refresh(); 1");
    const rough = run("events().filter(e => e.src === 'Row 1').map(e => e.rough)");
    assert.equal(rough.length, 3);
    assert.ok(rough[0] < rough[1] && rough[1] < rough[2], rough.join(' '))
});

test('a button hears it in one press', () => {
    const { run, $ } = open();
    $('hearTrust').onclick();
    assert.equal(run("val('shapeRough')"), 'Uncertainty')
});
