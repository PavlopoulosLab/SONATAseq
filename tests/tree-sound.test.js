// The tree itself as music: every branch a note, read outwards from the root.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/tree.js';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const { SS } = globalThis;
// ((a:1,b:1):2,c:4) as the app builds it: children and lengths, leaves carry a row number.
const leaf = (row, length) => ({ row, length }),
    TREE = { children: [{ length: 2, children: [leaf(0, 1), leaf(1, 1)] }, leaf(2, 4)] };

test('every branch below the root becomes one note', () => {
    const { notes } = SS.treeMusic(TREE);
    assert.equal(notes.length, 4)
});

test('a note begins where its branch begins and lasts as long as the branch', () => {
    const { notes, span } = SS.treeMusic(TREE),
        at = Object.fromEntries(notes.map(n => [n.row ?? 'inner', [n.at, n.length]]));
    assert.deepEqual(at.inner, [0, 2], 'the inner branch starts at the root');
    assert.deepEqual(at[0], [2, 1], 'its children start where it ends');
    assert.deepEqual(at[2], [0, 4]);
    assert.equal(span, 4)
});

test('the further a branch is from the root, the higher it sounds', () => {
    const { notes } = SS.treeMusic(TREE),
        depth = Object.fromEntries(notes.map(n => [n.row ?? 'inner', n.depth]));
    assert.equal(depth.inner, 1);
    assert.equal(depth[0], 2);
    assert.equal(depth[2], 1)
});

test('a note knows how many sequences hang below it', () => {
    const { notes } = SS.treeMusic(TREE);
    assert.deepEqual(notes.map(n => n.leaves).sort(), [1, 1, 1, 2])
});

const open = () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("$('rowOrder').value = 'Tree'; refresh(); 1");
    return page
};

test('the Studio turns those notes into pitches, times and places', () => {
    const { run } = open();
    assert.ok(run('!!rowTree()'), 'the example has a tree');
    const list = run('treeNotes()'),
        seconds = run('TREE_SECONDS');
    assert.ok(list.length >= 4, 'one note per branch');
    assert.ok(list.every(n => n.at >= 0 && n.at < seconds && n.l > 0));
    assert.ok(list.every(n => n.p >= 36 && n.p <= 96 && n.pan >= -1 && n.pan <= 1));
    const depths = run('SS.treeMusic(rowTree()).notes.map(n => n.depth)'),
        pitches = list.map(n => n.p);
    assert.ok(pitches[depths.indexOf(Math.max(...depths))] > pitches[depths.indexOf(Math.min(...depths))])
});

test('the button is there and says what it does', () => {
    const { run, $ } = open();
    assert.ok($('treeHear'));
    assert.match(run("$('treeBox').textContent"), /branch/i)
});

test('without a tree there is nothing to hear', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("load('>a\\nACGT'); refresh(); 1");
    assert.deepEqual(page.run('treeNotes()'), []);
    assert.equal(page.$('treeHear').disabled, true)
});

test('Stop, Play and a second press end the tree that sounds', async () => {
    const page = open(), made = [], settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 1)) };
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    // Sources that still lead to the loudspeakers.
    const reaches = (n, seen = new Set) => n === made[0].destination || !seen.has(n) && (seen.add(n), (n?.to ?? []).some(x => reaches(x, seen))),
        sounding = () => made[0].nodes.filter(n => ['Oscillator', 'BufferSource'].includes(n.kind) && reaches(n)).length;
    page.$('treeHear').click();
    await settle();
    const one = sounding();
    assert.ok(one > 0);
    page.$('treeHear').click();
    await settle();
    assert.equal(sounding(), one, 'one tree at a time');
    page.run('stop(); 1');
    assert.equal(sounding(), 0);
    page.$('treeHear').click();
    await settle();
    const tree = made[0].nodes.filter(n => n.kind === 'Oscillator' && reaches(n));
    page.run('play(); 1');
    await settle();
    assert.equal(page.run('playing'), true);
    assert.equal(tree.filter(n => reaches(n)).length, 0, 'only the music')
});
