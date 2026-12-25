// The path through a structure, and turning it to follow the music.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/walk.js';

const { SS } = globalThis;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);
const line = Array.from({ length: 6 }, (_, i) => [3.8 * i, 0, 0]);

test('the path goes through every alpha carbon and breaks where the chain does', () => {
    const [whole] = SS.chainPath(line, 4);
    assert.equal(whole.length, 21);
    line.forEach((p, i) => p.forEach((v, k) => near(whole[i * 4].p[k], v)));
    assert.equal(whole[8].at, 2);
    const holed = [...line];
    holed[2] = null;
    assert.deepEqual(SS.chainPath(holed, 4).map(x => [x[0].at, x.at(-1).at]), [[0, 1], [3, 5]]);
    // Letters next to each other in the row but far apart in space have something missing between them.
    assert.equal(SS.chainPath([[0, 0, 0], [3.8, 0, 0], [30, 0, 0], [33.8, 0, 0]], 4).length, 2)
});

test('the walker moves evenly between residues and waits at a break', () => {
    near(SS.alongChain(line, 1.5)[0], 5.7);
    near(SS.alongChain(line, 9)[0], 19);
    const holed = [...line];
    holed[2] = null;
    near(SS.alongChain(holed, 1.7)[0], 3.8);
    near(SS.alongChain(holed, 2.4)[0], 3.8);
    assert.equal(SS.alongChain([null, null], 0), null)
});

const times = (R, p) => R.map(r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]),
    IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
test('turning brings a point to the front, all at once or a little at a time', () => {
    for (const p of [[1, 2, 3], [0, 0, -5], [0, 0, 5], [-4, 0, 1]]) {
        const [x, y, z] = times(SS.turnTowards(IDENTITY, p, 1), p);
        near(x, 0, 1e-9);
        near(y, 0, 1e-9);
        near(z, Math.hypot(...p), 1e-9)
    }
    const part = times(SS.turnTowards(IDENTITY, [5, 0, 0], .5), [5, 0, 0]);
    near(part[2], 5 * Math.SQRT1_2, 1e-9)
});

test('turning by hand keeps the shape', () => {
    let R = IDENTITY;
    for (let i = 0; i < 500; i++) R = SS.turn(R, .1, -.07);
    near(Math.hypot(...times(R, [1, 2, 3])), Math.hypot(1, 2, 3), 1e-9)
});
