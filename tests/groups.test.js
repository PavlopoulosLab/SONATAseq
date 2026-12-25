import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/groups.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;
const protein = "$('type').value = 'Protein'; load('>a\\nFILVWYACGMPKQSTDEHNR', 'All twenty')";

test('the default groups are the published ones, in text and in sound', () => {
    const { run } = openStudio();
    run(protein + '; chooseBio(1); 1');
    assert.deepEqual(run('plan.map(p => p.a[0].p)'), [...Array(6).fill(67), ...Array(5).fill(64), ...Array(4).fill(62), ...Array(5).fill(60)]);
    run('chooseBio(2); 1');
    assert.deepEqual(run('[...new Set(plan.map(p => p.a[0].sound))]'), ['Piano', 'Sine', 'Guitar', 'Acid'])
});

test('groups are read back as written, and anything malformed is refused', () => {
    const sounds = ['Piano', 'Clean guitar'],
        text = 'FIL 67 Piano; - 64 Piano; KR 60 Clean guitar';
    assert.equal(SS.writeGroups(SS.readGroups(text, sounds)), text);
    for (const bad of ['', 'FIL', 'FIL 67 Kazoo', 'FIL 200 Piano', 'FIL 67 Piano; FA 60 Piano', 'FX 67 Piano', 'FF 67 Piano', 'FIL 67.5 Piano', null, 7]) assert.equal(SS.readGroups(bad, sounds), null, String(bad))
});

test('a letter belongs to one group, so typing it moves it', () => {
    const groups = SS.readGroups('FIL 67 Piano; KR 60 Piano', ['Piano']);
    assert.deepEqual(SS.moveLetters(groups, 1, 'k f x1 k r').map(g => g.letters), ['IL', 'KFR']);
    assert.deepEqual(groups.map(g => g.letters), ['FIL', 'KR'], 'the original is untouched')
});

test('every ready-made set covers the twenty letters once, and spreads by water affinity', () => {
    const { run } = openStudio();
    for (const [name, sets] of Object.entries(SS.GROUP_SETS)) assert.equal([...sets.join('')].sort().join(''), 'ACDEFGHIKLMNPQRSTVWY', name);
    // The same rule gives the published pitches for the published groups.
    assert.deepEqual(run("SS.spreadGroups(SS.GROUP_SETS['Published, 4 groups'], x => gesScores[GESletters.indexOf(x)])"), [67, 64, 62, 60])
});

test('own groups change mappings II and III only, and survive undo, sessions and links', () => {
    const studio = openStudio(),
        { run, $ } = studio;
    run(protein + '; chooseBio(1); startUndo(); 1');
    const before = run('chooseBio(0), plan.map(p => p.a[0].p)');
    run('chooseBio(1); lab(); 1');
    $('groupSet').value = 'Dayhoff, 6 groups';
    $('groupSet').onchange();
    assert.equal(run('new Set(plan.map(p => p.a[0].p)).size'), 6);
    run("changeGroup(0, 'letters', 'ILMVA'); changeGroup(0, 'sound', 'Harp'); changeGroup(0, 'p', 72); 1");
    assert.equal(run("plan[cols.findIndex(c => c.ref === 'A')].a[0].p"), 72);
    run('chooseBio(2); 1');
    assert.equal(run("plan[cols.findIndex(c => c.ref === 'A')].a[0].sound"), 'Harp');
    assert.match(run("usedParameters().Notes['Letter groups']"), /ILMVA 72 Harp/);
    run('chooseBio(0); 1');
    assert.deepEqual(run('plan.map(p => p.a[0].p)'), before);
    const text = run("val('groups')"),
        saved = run('sessionText()'),
        other = openStudio();
    other.run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.equal(other.run("val('groups')"), text);
    assert.equal(openStudio({ url: '#s=' + run('SS.encodeSettings(collectState())') }).run("val('groups')"), text);
    $('paper').onclick();
    assert.equal(run("val('groups')"), SS.DEFAULT_GROUPS)
});

test('letters in no group are silent, and a damaged session falls back to the published groups', () => {
    const { run, $ } = openStudio();
    run(protein + "; chooseBio(1); changeGroup(3, 'letters', 'DE'); lab(); 1");
    assert.equal(run("plan[cols.findIndex(c => c.ref === 'R')].a.length"), 0);
    assert.match($('groupNote').textContent, /Silent: .*R/);
    run("$('groups').value = '<b>'; refresh(); 1");
    assert.equal(run("plan[0].a[0].p"), 67)
});
