// Music analysis of sequences: repeats, melodies, local periods and word signatures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const { run } = openStudio(),
    call = (name, ...a) => run(`SS.${name}(${a.map(x => JSON.stringify(x)).join(',')})`),
    MOTIF = 'MKTAYIAKQRQISFVKSHFSRQ',
    FILL = 'GWPLNDECHAVGTWMKPDYLNSCE';

test('a repeated stretch shows up once, with both places', () => {
    const found = call('repeats', MOTIF + FILL + MOTIF, 12, .8);
    assert.equal(found.length, 1);
    assert.deepEqual([found[0].from, found[0].to, found[0].again, found[0].same], [0, 21, 46, 1]);
    assert.deepEqual(call('repeats', FILL, 12, .8), [])
});

test('a copy with changes is still found, and its share is right', () => {
    const [r] = call('repeats', MOTIF + FILL + MOTIF.replace('QRQ', 'QAQ'), 12, .8);
    assert.equal(r.again, 46);
    assert.ok(Math.abs(r.same - 21 / 22) < 1e-9)
});

test('the picture of repeats has the main line and the repeat, on both sides', () => {
    const p = call('selfSimilarity', MOTIF + FILL + MOTIF, 12, 68);
    assert.equal(p.size, 68);
    assert.equal(p.cells[8 * 68 + 8], 1);
    assert.equal(p.cells[8 * 68 + 54], 1);
    assert.equal(p.cells[54 * 68 + 8], 1);
    assert.ok(p.cells[8 * 68 + 30] < .5)
});

test('warping lines up a melody with a slower copy of it, and not with another one', () => {
    const a = [60, 62, 64, 65, 67, 72, 60, 59],
        slow = a.flatMap(p => [p, p]);
    assert.equal(call('warp', a, slow).distance, 0);
    assert.equal(call('warp', a, a).distance, 0);
    assert.ok(call('warp', a, [48, 80, 50, 79, 49, 81, 47, 82]).distance > 5);
    // By hand: the pairs 1-1, 2-1 and 3-4 cost 0 + 1 + 1 over three steps.
    assert.ok(Math.abs(call('warp', [1, 2, 5], [1, 4]).distance - 2 / 3) < 1e-9)
});

test('pitch classes ignore the octave', () => {
    const c = call('chroma', [60, 72, 48, 67]);
    assert.deepEqual([c[0], c[7]], [.75, .25]);
    assert.equal(call('likeness', c, c), 1);
    assert.equal(call('likeness', [1, 0], [0, 1]), 0)
});

test('a local rhythm is found where it is', () => {
    const plain = 'ACGTTGCAAGCTCGATTACGGATCCATGCTTAGCGTACCTGA',
        p = call('localPeriods', plain + 'CAG'.repeat(20) + plain, [2, 3, 4, 5, 6, 7, 8]),
        best = i => p.periods[p.power.map(r => r[i]).reduce((b, v, k, a) => v > a[b] ? k : b, 0)],
        at = Math.floor((42 + 30) / p.step);
    assert.equal(best(at), 3);
    assert.ok(p.power[1][at] > 3 * p.power[1][Math.floor(10 / p.step)]);
    assert.ok(p.entropy[at] < p.entropy[Math.floor(10 / p.step)], 'a clear rhythm has low spectral entropy')
});

test('word counts read overlapping words and skip gaps and unknown letters', () => {
    const s = call('signature', 'AC-GUN', 2);
    assert.equal(s.words.length, 16);
    assert.deepEqual(s.words.filter((w, i) => s.share[i]).sort(), ['AC', 'CG', 'GT']);
    assert.ok(Math.abs(s.share.reduce((a, b) => a + b) - 1) < 1e-9)
});

test('the panel lists repeats and compares every row with the reference', () => {
    const page = openStudio({ url: '?lib=11&view=science' });
    page.run('tab(13); 1');
    assert.match(page.$('repeatTable').textContent, /76/, 'ubiquitin repeats every 76 letters');
    const pair = openStudio({ url: '?lib=0&view=science' });
    pair.run('tab(13); 1');
    assert.match(pair.$('melodyTable').textContent, /P01942/);
    assert.match(pair.$('melodyTable').textContent, /20 of 20/, 'globins are closer than shuffled copies')
});

const loaded = (type, a, b) => "$('type').value = '" + type + "'; load('>a\\n" + a + "\\n>b\\n" + b + "', 'Local alignment'); refresh(); 1";

test('the panel follows an edit that keeps the length', () => {
    const page = openStudio({ url: '?view=science' }),
        turned = Array.from(MOTIF).reverse().join('');
    page.run(loaded('Protein', MOTIF + FILL + MOTIF, MOTIF + FILL + MOTIF));
    page.run('tab(13); 1');
    assert.equal(page.run('foundRepeats.length'), 1);
    assert.match(page.$('melodyTable').textContent, /b100/);
    page.run(loaded('Protein', MOTIF + FILL + turned, MOTIF + FILL + MOTIF));
    assert.deepEqual(page.run('foundRepeats'), page.run('SS.repeats(rows[0].seq, 12, .6)'));
    assert.equal(page.run('foundRepeats.length'), 0);
    const [, other] = page.run('compareMelodies()');
    assert.ok(other.identity < 1);
    assert.ok(page.$('melodyTable').textContent.includes(page.run('pct(' + other.identity + ')')), page.$('melodyTable').textContent)
});
