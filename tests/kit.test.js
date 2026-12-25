import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/study.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;
const identity = (rows, [a, b]) => {
    let same = 0;
    for (let i = a; i <= b; i++) same += new Set(rows.map(r => r[i])).size === 1;
    return same / (b - a + 1)
};

test('the repeat task is a protein of 253 letters with one 8 letter motif four times in a row', () => {
    for (let seed = 1; seed <= 40; seed++) {
        const { rows: [s], targets: [[a, b]] } = SS.studyStimulus('Repeat', seed),
            motif = s.slice(a, a + 8);
        assert.equal(s.length, 253);
        assert.match(s, /^[ACDEFGHIKLMNPQRSTVWY]+$/);
        assert.equal(b - a + 1, 32);
        assert.equal(s.slice(a, b + 1), motif.repeat(4));
        assert.equal(s.match(/(.{8})\1{3}/g).length, 1);
        assert.notEqual(s[a - 1], motif[7], 'the edge is not blurred by chance');
        assert.notEqual(s[b + 1], motif[0])
    }
});

test('the domain task has five sequences with three conserved stretches under 50 letters', () => {
    for (let seed = 1; seed <= 40; seed++) {
        const { rows, targets } = SS.studyStimulus('Domains', seed);
        assert.equal(rows.length, 5);
        assert.equal(new Set(rows.map(r => r.length)).size, 1);
        assert.ok(rows.some(r => r.includes('-')));
        assert.equal(targets.length, 3);
        let end = -1;
        for (const t of targets) {
            assert.ok(t[1] - t[0] + 1 < 50 && t[0] > end + 15);
            assert.ok(identity(rows, t) > .25);
            assert.ok(identity(rows, [end + 1, t[0] - 1]) < .12);
            end = t[1]
        }
    }
    assert.deepEqual(SS.studyStimulus('Domains', 9), SS.studyStimulus('Domains', 9));
    assert.notDeepEqual(SS.studyStimulus('Domains', 9), SS.studyStimulus('Domains', 10))
});

test('the comparison design balances presentation, material and task order over 36 people', () => {
    const seen = new Map, bump = k => seen.set(k, (seen.get(k) ?? 0) + 1);
    for (let person = 1; person <= 36; person++) {
        const plan = SS.studyPlan('three', person);
        assert.equal(plan.length, 6);
        for (const task of ['Repeat', 'Domains']) assert.equal(new Set(plan.filter(t => t.task === task).map(t => t.stimulus)).size, 3, 'nobody meets the same material twice');
        plan.forEach((t, i) => {
            bump('place ' + Math.floor(i / 2) + t.presentation);
            bump('material ' + t.stimulus + t.presentation);
        });
        bump('first ' + plan[0].task)
    }
    for (const [k, n] of seen) assert.equal(n, k.startsWith('first') ? 18 : 24, k);
    assert.equal(new Set([1, 2, 3, 4, 5, 6].map(p => SS.studyPlan('three', p).map(t => t.presentation).join())).size, 6);
    assert.deepEqual(SS.studyPlan('paper', 5).map(t => [t.task, t.presentation]), [['Repeat', 'Sound and letters'], ['Domains', 'Sound and letters']]);
    assert.ok(SS.studyPlan('sound', 5).every(t => t.presentation === 'Sound only'))
});

test('answers count as found when they mostly match, and agreement is shared over joined columns', () => {
    const targets = [[10, 19], [40, 49]];
    assert.deepEqual(SS.scoreRegions(targets, [[10, 19], [40, 49]]), { found: 2, agreement: 1 });
    assert.deepEqual(SS.scoreRegions(targets, [[15, 24]]), { found: 1, agreement: 5 / 25 });
    assert.deepEqual(SS.scoreRegions(targets, [[0, 99]]), { found: 0, agreement: .2 }, 'marking everything finds nothing');
    assert.deepEqual(SS.scoreRegions(targets, []), { found: 0, agreement: 0 })
});

test('NASA TLX: fifteen pairs, weights that add to fifteen, and the published formula', () => {
    assert.equal(SS.TLX_PAIRS.length, 15);
    const ratings = { Mental: 80, Physical: 10, Temporal: 30, Performance: 40, Effort: 60, Frustration: 50 },
        choices = SS.TLX_PAIRS.map(([a, b]) => ratings[a] >= ratings[b] ? a : b),
        r = SS.tlx(ratings, choices);
    assert.deepEqual(r.weights, { Mental: 5, Physical: 0, Temporal: 1, Performance: 2, Effort: 4, Frustration: 3 });
    assert.equal(r.raw, 45);
    assert.equal(r.weighted, (5 * 80 + 30 + 2 * 40 + 4 * 60 + 3 * 50) / 15)
});

// Walks one participant through, the way a person would.
function walk({ run, $ }, answers = 'right') {
    const press = id => $(id).onclick();
    $('kxConsent').checked = true;
    $('kxSequences').value = 'Doctorate or beyond';
    $('kxMusic').value = 'None';
    press('kxNext');
    press('kxBegin');
    press('kxNone');
    press('kxNext');
    for (let guard = 0; guard < 20 && $('kxBegin'); guard++) {
        press('kxBegin');
        const targets = run('kit.stimulus.targets');
        if (answers === 'right') targets.forEach(([a, b], i) => {
            $('kxFrom' + i).value = a + 1;
            $('kxTo' + i).value = b + 1
        });
        press(answers === 'right' ? 'kxSubmit' : 'kxNone');
        if ($('kxHelped')) $('kxHelped').value = 'Yes';
        $('kxBest').value = '=clear, "easy"';
        press('kxNext');
        if ($('kxMental')) {
            for (const k of Object.keys(SS.TLX)) {
                $('kx' + k).value = 40;
                $('kx' + k).oninput()
            }
            SS.TLX_PAIRS.forEach(([a], i) => $('kxPair' + i).value = a);
            press('kxNext')
        }
    }
}

test('a participant goes from consent to thanks, and each task leaves one complete row', () => {
    const studio = openStudio(),
        { run, $, downloads } = studio;
    $('kitStart').onclick();
    assert.equal($('kitBox').open, true);
    $('kxNext').onclick();
    assert.match($('kxError').textContent, /agree/, 'no consent, no study');
    walk(studio);
    assert.match($('kitBox').textContent, /Thank you/);
    const log = run('kitLog');
    assert.equal(log.length, 2, 'the practice is not recorded');
    assert.deepEqual(log.map(r => [r.participant, r.task, r.regions_found, r.regions_total, r.agreement, r.sound_helped]), [[1, 'Repeat', 1, 1, 1, 'Yes'], [1, 'Domains', 3, 3, 1, 'Yes']]);
    assert.equal(log[0].tlx_weighted, '', 'workload only after the domain task, as in the paper');
    assert.equal(log[1].tlx_weighted, 40);
    assert.equal(log[1].weight_Mental + log[1].weight_Physical + log[1].weight_Temporal + log[1].weight_Performance + log[1].weight_Effort + log[1].weight_Frustration, 15);
    assert.equal(+$('kitPerson').value, 2, 'ready for the next person');
    $('kitCsv').onclick();
    const lines = downloads.at(-1).text.split('\r\n');
    assert.equal(lines.length, 3);
    assert.match(lines[1], /"'=clear, ""easy"""/, 'a comment cannot run as a formula');
    assert.match($('kitResult').textContent, /Sound and letters/)
});

test('the comparison asks about sound only when there was sound, and hides letters when there were none', () => {
    const studio = openStudio(),
        { run, $ } = studio;
    $('kitDesign').value = 'Compare three presentations';
    $('kitLoad').value = 'Never';
    $('kitStart').onclick();
    walk(studio, 'none');
    const log = run('kitLog');
    assert.equal(log.length, 6);
    for (const r of log) assert.equal(r.sound_helped, r.presentation === 'Letters only' ? '' : 'Yes');
    assert.ok(log.every(r => r.regions_found === 0 && r.answers === ''))
});

test('answers outside the sequence or back to front are refused with a reason', () => {
    const { run, $ } = openStudio();
    $('kitStart').onclick();
    $('kxConsent').checked = true;
    $('kxNext').onclick();
    $('kxBegin').onclick();
    for (const [a, b] of [[9, 2], [0, 5], [5, 9999], ['', 5]]) {
        $('kxFrom0').value = a;
        $('kxTo0').value = b;
        $('kxSubmit').onclick();
        assert.ok($('kxError').textContent.length > 10, a + ' to ' + b);
        assert.ok($('kxSubmit'), 'still on the task')
    }
});

test('results survive a refresh, damaged ones are dropped, and the setup stays the same', () => {
    const first = openStudio();
    first.run("$('kitSeed').value = 812; $('kitDesign').value = 'Sound only'; 1");
    first.$('kitStart').onclick();
    walk(first);
    const again = openStudio({ sessionStorage: first.sessionStorage, navigation: 'reload' });
    assert.deepEqual(again.run('kitLog'), first.run('kitLog'));
    assert.deepEqual(again.run("[val('kitSeed'), val('kitDesign'), val('kitPerson')]"), ['812', 'Sound only', '2']);
    assert.equal(again.run("isKitRow({ participant: 1, evil: 'x' })"), false)
});

test('the material can be saved with its answers', () => {
    const { $, downloads } = openStudio();
    $('kitDesign').value = 'Compare three presentations';
    $('kitMaterial').onclick();
    const heads = downloads.at(-1).text.split('\n').filter(l => l.startsWith('>'));
    assert.equal(heads.length, 3 + 3 * 5);
    assert.match(heads[0], /^>Repeat-1 seed \d+ target \d+-\d+$/)
});
