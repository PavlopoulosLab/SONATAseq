// The tree of the rows, and hearing one branch against another.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const pure = openStudio().run,
    FOUR = ['>a', 'ACDEFGHIKLMNPQRSTVWY', '>c', 'WWDEFGHIWWMNPQRWWVWY', '>b', 'ACDEFGHIKLMNPQRSTVWA', '>d', 'WWDEFGHIWWMNPQRWWVWA'].join('\n'),
    open = () => {
        const page = openStudio();
        page.run(`$('type').value = 'Protein'; load(${JSON.stringify(FOUR)}); preset(13); setView('science'); 1`);
        return page
    },
    heard = "[...new Set(events().map(e => e.src))].sort()";

test('neighbor joining finds the tree behind additive distances', () => {
    // ((a:2,b:3):4,(c:4,d:5)) with every distance the sum of its path.
    const t = pure("SS.neighborJoining([[0,5,10,11],[5,0,11,12],[10,11,0,9],[11,12,9,0]])"),
        sides = t.children.map(n => leaves(n).sort().join());
    assert.deepEqual(sides.sort(), ['0,1', '2,3']);
    const far = path(t);
    assert.ok(Math.abs(far['1,3'] - 12) < 1e-9 && Math.abs(far['0,1'] - 5) < 1e-9);
    // The root sits halfway along the longest path.
    assert.ok(Math.abs(Math.max(...depths(t)) - 6) < 1e-9)
});
const leaves = n => n.children ? n.children.flatMap(leaves) : [n.row],
    depths = (n, d = 0) => n.children ? n.children.flatMap(c => depths(c, d + c.length)) : [d],
    path = t => {
        const out = {},
            walk = n => n.children ? n.children.map(c => walk(c).map(([r, d]) => [r, d + c.length])).reduce((a, b) => {
                for (const [r, d] of a) for (const [s, e] of b) out[[r, s].sort().join()] = d + e;
                return [...a, ...b]
            }) : [[n.row, 0]];
        walk(t);
        return out
    };

test('identical rows and pairs of rows give a tree without errors', () => {
    assert.deepEqual(leaves(pure('SS.neighborJoining([[0,0,0],[0,0,0],[0,0,0]])')).sort(), [0, 1, 2]);
    assert.deepEqual(leaves(pure('SS.neighborJoining([[0,.4],[.4,0]])')).sort(), [0, 1])
});

test('the tree puts relatives next to each other in the alignment', () => {
    const { run } = open();
    run("$('rowOrder').value = 'Tree'; draw(); 1");
    const order = run('viewOrder()').map(j => 'acbd'[j]).join('');
    assert.match(order, /ab|ba/);
    assert.match(order, /cd|dc/);
    assert.ok(run('left') > 158, 'the names move over for the tree')
});

test('a branch can be heard alone, without, or against the rest', () => {
    const { run, $ } = open(),
        list = run("$('branch').options.map(o => o.textContent)"),
        ab = list.findIndex(t => /^2 rows: a, b/.test(t));
    assert.ok(ab >= 0, list.join('\n'));
    $('branch').value = String(ab);
    $('branchOnly').click();
    assert.deepEqual(run(heard), ['Row 1', 'Row 3']);
    $('branchRest').click();
    assert.deepEqual(run(heard), ['Row 2', 'Row 4']);
    $('branchSides').click();
    assert.deepEqual(run('rows.map(r => Math.sign(r.pan))'), [-1, 1, -1, 1]);
    $('branchBack').click();
    assert.deepEqual(run(heard).length, 4);
    assert.equal(run('rows[0].pan'), 0)
});

test('the tree is saved as Newick with safe names', () => {
    const { run, $, downloads } = open();
    run("rows[0].name = 'a (x), y'; 1");
    $('newick').click();
    assert.match(downloads.at(-1).text, /^\(.*'a \(x\), y':[\d.]+.*\);\n$/)
});

test('one sequence has no tree', () => {
    const { $ } = openStudio({ url: '?lib=7&view=science' });
    assert.equal($('treeBox').hidden, true)
});
