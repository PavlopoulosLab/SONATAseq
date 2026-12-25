// Protein structures in the Studio: loading, sound, sessions and the panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const NAMES = { A: 'ALA', G: 'GLY', S: 'SER', K: 'LYS', V: 'VAL', L: 'LEU', D: 'ASP', T: 'THR', P: 'PRO', N: 'ASN', H: 'HIS', F: 'PHE', E: 'GLU' };
// Alpha carbons along a helix. `push` moves single residues away from it.
const pdb = (seq, chain = 'A', push = {}) => Array.from(seq).map((aa, i) => 'ATOM      1  CA  ' + NAMES[aa] + ' ' + chain + String(i + 1).padStart(4) + '    ' + [5 * Math.cos(i * 1.7) + (push[i] ?? 0), 5 * Math.sin(i * 1.7), 1.5 * i].map(v => v.toFixed(3).padStart(8)).join('') + '  1.00 10.00           C').join('\n');
const ONE = 'GSKAVLDTPNHFEKLSAVGGKDLTPSANVLHEFKDSG',
    TWO = ONE.replace('LDT', 'LET').replace('ANV', 'AEV').replace('GKD', 'GSD').replace('PNH', 'PSH'),
    align = `$('type').value = 'Protein'; load('>one\\n${ONE}\\n>two\\n${TWO}\\n>three\\n${'ACDEFGHIKLMNPQRSTVWYACDEFGHIKLMNPQRST'}'); preset(13); setView('science');`,
    add = (list = [['one.pdb', pdb(ONE)], ['two.pdb', pdb(TWO, 'B', { 20: 9 })]]) => `addStructures(${JSON.stringify(list.map(([name, text]) => ({ name, text })))});`;
const open = (extra = '') => {
    const page = openStudio({ url: '?demo=1' });
    page.run(align + add() + extra + ';1');
    return page
};

test('structures go to the rows they belong to, whatever the order of the files', () => {
    const { run, $ } = openStudio();
    run(align + add([['two.pdb', pdb(TWO, 'B')], ['one.pdb', pdb(ONE)]]) + '1');
    assert.deepEqual(run('shapes.map(s => s && [s.name, s.chain])'), [['one.pdb', 'A'], ['two.pdb', 'B'], null]);
    assert.match($('shapeMsg').textContent, /2 of 3 rows/)
});

test('a file that fits no row changes nothing and says so', () => {
    const { run, $ } = open();
    const before = run('shapes');
    run(add([['odd.pdb', pdb('HHHHPPPPHHHHPPPPHHHHPPPP')]]) + '1');
    assert.deepEqual(run('shapes'), before);
    assert.match($('shapeMsg').textContent, /odd\.pdb/);
    run("addStructures([{ name: 'bad.pdb', text: 'nothing here' }]); 1");
    assert.match($('shapeMsg').textContent, /bad\.pdb.*No protein coordinates/)
});

test('a structure with no alignment can bring its own sequence', () => {
    const { run, $ } = openStudio();
    run(add([['one.pdb', pdb(ONE)]]) + '1');
    assert.equal($('shapeLoad').hidden, false);
    run("$('shapeLoad').click(); 1");
    assert.deepEqual(run('[rows.length, rows[0].seq, shapes[0].name, kind]'), [1, ONE, 'one.pdb', 'Protein'])
});

test('exposure and distance change nothing until they are chosen', () => {
    const page = openStudio();
    page.run(align + '1');
    const before = page.run('events()');
    page.run(add() + 'refresh(); 1');
    assert.deepEqual(page.run('events()'), before)
});

test('distance is heard as roughness, in full from the chosen limit', () => {
    const { run } = open("$('shapeRough').value = 'Distance from reference'; $('shapeFar').value = 5; refresh()");
    const at = i => run(`plan[${i}].a.map(e => [e.src, e.rough ?? 0])`);
    assert.deepEqual(at(20).find(x => x[0] === 'Row 2'), ['Row 2', 1]);
    assert.equal(at(20).find(x => x[0] === 'Row 1')[1], 0);
    assert.ok(at(3).find(x => x[0] === 'Row 2')[1] < .3);
    assert.equal(at(20).find(x => x[0] === 'Row 3')[1], 0, 'a row without a structure stays plain')
});

test('exposure is heard as loudness: a buried residue is quieter, never silent', () => {
    const { run } = open();
    run("shapes = shapes.map((s, j) => j ? s : { ...s, exposure: s.exposure.map((x, i) => i === 4 ? 0 : i === 5 ? 1 : i === 6 ? null : x) }); refresh(); 1");
    const loud = () => run("[4, 5, 6].map(i => plan[i].a.find(e => e.src === 'Row 1').v)"),
        plain = loud();
    run("$('shapeLoud').value = 'Exposure'; refresh(); 1");
    const now = loud();
    assert.ok(now[0] > 0 && now[0] < plain[0] * .2);
    assert.equal(now[1], plain[1]);
    assert.equal(now[2], plain[2], 'a residue missing from the structure is left as it was')
});

test('when roughness follows the structure, uncertain letters do not add their own', () => {
    const { run } = openStudio();
    run(`$('type').value = 'Protein'; load('>one\\n${ONE.replace('KAV', 'KXV')}'); preset(13); setView('science');` + add([['one.pdb', pdb(ONE)]]) + '1');
    assert.ok(run('plan[3].a[0].rough') > 0);
    run("$('shapeRough').value = 'Distance from reference'; refresh(); 1");
    assert.equal(run('plan[3].a[0].rough ?? 0'), 0)
});

test('choosing another reference measures the distances again', () => {
    const { run } = open();
    assert.equal(run('shapeData().distance[0][20]'), 0);
    run("$('ref').value = 1; $('ref').onchange(); 1");
    assert.ok(run('shapeData().distance[0][20]') > 5);
    assert.equal(run('shapeData().distance[1][20]'), 0);
    run("$('ref').value = 2; $('ref').onchange(); 1");
    assert.equal(run('shapeData().distance[0][20]'), null)
});

test('sessions and undo keep structures, new sequences drop them, and links never carry them', () => {
    const { run } = open("$('shapeLoud').value = 'Exposure'; refresh(); remember()");
    const kept = run('shapes'),
        text = run('sessionText()');
    assert.doesNotMatch(run('JSON.stringify(collectState())'), /one\.pdb/);
    run('pick(0); remember(); 1');
    assert.deepEqual(run('shapes.filter(Boolean)'), []);
    run('undo(); 1');
    assert.deepEqual(run('shapes'), kept);
    const other = openStudio();
    other.run('openSession(' + JSON.stringify(text) + ')');
    assert.deepEqual(other.run('shapes'), kept);
    assert.equal(other.run("val('shapeLoud')"), 'Exposure');
    const broken = JSON.parse(text);
    broken.shapes[0].ca[0] = ['<b>', 1, 2];
    other.run('openSession(' + JSON.stringify(JSON.stringify(broken)) + ')');
    assert.equal(other.run('shapes[0]'), null)
});

test('the panel names structures safely and lists what was measured', () => {
    const { run, $ } = openStudio();
    run(align + add([['<img src=x>.pdb', pdb(ONE)], ['two.pdb', pdb(TWO, 'B', { 20: 9 })]]) + 'tab(10);1');
    assert.equal(run("document.querySelectorAll('img').filter(i => i.attrs.src === 'x').length"), 0);
    assert.match($('shapeTable').textContent, /two\.pdb/);
    assert.match($('shapeTable').textContent, /21/);
    run('seek(20); 1');
    assert.match($('shapeNow').textContent, /Column 21/);
    assert.match($('shapeNow').textContent, /two/)
});

test('the ready-made ways to listen choose Direct mode and one mapping', () => {
    const { run } = open('tab(10)');
    run("$('hearDistance').click(); 1");
    assert.deepEqual(run("[val('mode'), val('shapeLoud'), val('shapeRough'), val('shapeColor')]"), ['Direct', 'Nothing', 'Distance from reference', 'Distance from reference']);
    run("$('hearExposure').click(); 1");
    assert.deepEqual(run("[val('mode'), val('shapeLoud'), val('shapeRough'), val('shapeColor')]"), ['Direct', 'Exposure', 'Nothing', 'Exposure']);
    assert.equal(run("usedParameters().Notes['Loudness follows']"), 'Exposure')
});

test('structure values can be saved as a table', () => {
    const { run, downloads } = open('tab(10)');
    run("$('shapeCsv').click(); 1");
    const lines = downloads.at(-1).text.split('\r\n');
    assert.match(lines[0], /exposure.*distance/);
    assert.equal(lines.filter(l => l.includes('two')).length, TWO.length)
});

test('codes are told apart before anything is requested', () => {
    const { run } = openStudio();
    assert.deepEqual(run("structureCodes('1a3n, 3HRW;P69905 1a3n')"), ['1A3N', '3HRW', 'P69905']);
    assert.throws(() => run("structureCodes('../etc')"));
    assert.throws(() => run("structureCodes('" + Array.from({ length: 13 }, (_, i) => '1AA' + 'ABCDEFGHIJKLM'[i]).join(' ') + "')"))
});
