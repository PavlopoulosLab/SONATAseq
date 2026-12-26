// There is one echo. Room echo, which older sessions and links still name, became part of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const open = (url = '?lib=0') => {
    const page = openStudio({ url }), made = [];
    page.made = made;
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    return page
};
const echo = run => run("[num('fxEcho'), val('fxEchoTime'), num('fxRepeats')]"),
    count = (c, k) => c.nodes.filter(n => n.kind === k).length;

test('the Studio has one echo for the whole mix', () => {
    const { run } = open();
    assert.equal(run("$('space')"), null);
    assert.equal(run("PARAMETERS.some(p => p.id === 'space')"), false);
    assert.doesNotMatch(run("$('p0').textContent"), /echo/i)
});

test('a style brings the echo it always had: one copy, a dotted eighth later', () => {
    const { run, made } = open();
    assert.deepEqual(echo(run), [16, 'Dotted eighth', 0]);
    run("($('tempo').value = 90, routing(new AudioContext()), 1)");
    const delays = made[0].nodes.filter(n => n.kind === 'Delay');
    assert.equal(delays.length, 1);
    assert.equal(delays[0].delayTime.value, .5);
    assert.equal(count(made[0], 'DynamicsCompressor'), 1, 'and no limiter, as before');
    run('(preset(1), 1)');
    assert.deepEqual(echo(run), [42, 'Dotted eighth', 0]);
    run('(preset(13), 1)');
    assert.equal(run("num('fxEcho')"), 0)
});

test('an echo that repeats or is strong is still held back', () => {
    const { run, made } = open();
    run("($('fxRepeats').value = 60, routing(new AudioContext()), $('fxRepeats').value = 0, $('fxEcho').value = 80, routing(new AudioContext()), 1)");
    assert.deepEqual(made.map(c => count(c, 'DynamicsCompressor')), [2, 2])
});

const older = (run, space, more = {}) => {
    const x = run('projectState()');
    Object.assign(x.settings, { space, fxEcho: 0, fxEchoTime: 'Quarter note', fxRepeats: 40 }, more);
    return x
};
test('an older session keeps its room echo', () => {
    const { run, give } = open(), load = x => (give('work', JSON.parse(JSON.stringify(x))), run('(openProject(work), 1)'));
    load(older(run, 37));
    assert.deepEqual(echo(run), [37, 'Dotted eighth', 0]);
    load(older(run, 0));
    assert.equal(run("num('fxEcho')"), 0);
    // From before there were effects at all.
    const old = older(run, 0);
    delete old.settings.fxEcho;
    load(old);
    assert.equal(run("num('fxEcho')"), 0)
});

test('where an older session had both, the echo that was set by hand stays', () => {
    const { run, give } = open();
    give('work', older(run, 16, { fxEcho: 45, fxEchoTime: 'Half note', fxRepeats: 60 }));
    run('(openProject(work), 1)');
    assert.deepEqual(echo(run), [45, 'Half note', 60])
});

test('the sound an older session kept for the other view is carried over too', () => {
    const { run, give } = open(), x = older(run, 16);
    x.sounds.science = { ...x.sounds.music, space: 30, fxEcho: 0 };
    delete x.sounds.science.fxEchoTime;
    delete x.sounds.science.fxRepeats;
    give('work', x);
    run("(openProject(work), setView('science'), 1)");
    assert.deepEqual(echo(run), [30, 'Dotted eighth', 0])
});

test('older links open with the echo they had', () => {
    const { run } = open(''),
        go = state => run(`(applyState(${JSON.stringify(state)}), 1)`),
        base = { v: 2, s: { t: 'lib', i: 0 }, view: 'music', style: run('styles[0][0]') };
    go({ ...base, c: {} });
    assert.deepEqual(echo(run), [16, 'Dotted eighth', 0]);
    go({ ...base, c: { space: 50 } });
    assert.deepEqual(echo(run), [50, 'Dotted eighth', 0]);
    go({ ...base, c: { fxEcho: 45 } });
    assert.deepEqual(echo(run), [45, 'Quarter note', 40], 'what the link left out was the setting of its time');
    go({ ...base, v: 1, c: { ...run('collectState().c'), space: 22, fxEcho: 0 } });
    assert.deepEqual(echo(run), [22, 'Dotted eighth', 0])
});

test('new links carry the echo as it is', () => {
    const { run } = open(), link = () => run("SS.decodeSettings(shareLink().split('#s=')[1])");
    assert.equal('fxEcho' in link().c, false, 'the echo of the style needs no words');
    run("($('fxEcho').value = 45, $('fxRepeats').value = 40, refresh(), 1)");
    const state = link();
    const other = open('');
    other.run(`(applyState(${JSON.stringify(state)}), 1)`);
    assert.deepEqual(echo(other.run), [45, 'Dotted eighth', 40])
});

test('each view keeps the time and the repeats of its own echo', () => {
    const { run } = open();
    run("(setView('science'), $('fxEcho').value = 50, $('fxEchoTime').value = 'Half note', $('fxRepeats').value = 70, refresh(), setView('music'), 1)");
    assert.deepEqual(echo(run), [16, 'Dotted eighth', 0]);
    run("(setView('science'), 1)");
    assert.deepEqual(echo(run), [50, 'Half note', 70])
});

test('listening tests play without any effect', () => {
    const { run, made } = open();
    run("($('fxReverb').value = 50, $('fxBass').value = 6, routing(new AudioContext(), true, true), 1)");
    assert.deepEqual(['Delay', 'Convolver', 'BiquadFilter', 'DynamicsCompressor'].map(k => count(made[0], k)), [0, 0, 2, 1])
});
