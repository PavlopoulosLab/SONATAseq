// Reference tones in the Explorer: something steady to judge the gliding pitch against.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const open = (options = {}) => {
    const page = openStudio({ file: 'explore.html', ...options });
    return { ...page, said: () => page.$('say').textContent.trim() }
};

test('the scale is three tones: fully variable, half, fully conserved', () => {
    const { run } = open(),
        tones = run('scaleTones()');
    assert.equal(tones.length, 3);
    assert.deepEqual(tones.map(t => t.share), [0, .5, 1]);
    assert.ok(tones[0].frequency < tones[1].frequency && tones[1].frequency < tones[2].frequency);
    // They are the same pitches the overview itself uses for those shares.
    assert.deepEqual(tones.map(t => t.frequency), run('[0, .5, 1].map(pitchOf)'))
});

test('when low means well conserved, the scale turns round with it', () => {
    const page = open();
    page.$('polarity').value = 'Low';
    page.$('polarity').dispatchEvent({ type: 'change' });
    const tones = page.run('scaleTones()');
    assert.ok(tones[0].frequency > tones[2].frequency)
});

test('a button and the T key play the scale and say what it is', () => {
    const { $, said, run } = open();
    assert.ok($('scale'));
    $('scale').onclick();
    assert.match(said(), /fully variable/i);
    assert.match(said(), /fully conserved/i);
    const stopped = run("(() => { let s = false; $('position').dispatchEvent({ type: 'keydown', key: 't', target: $('position'), preventDefault: () => s = true }); return s })()");
    assert.equal(stopped, true);
    assert.match(run("$('keys').textContent"), /scale/i)
});

test('a steady midpoint tone runs under the overview, once a second, and can be turned off', () => {
    const { $, run } = open();
    assert.equal(run("val('refTones')"), 'Steady midpoint');
    const mid = run('overviewTones(8)');
    assert.equal(mid.length, 8);
    assert.deepEqual(mid.map(t => +t.at.toFixed(3)), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.ok(mid.every(t => t.frequency === run('pitchOf(.5)')));
    $('refTones').value = 'Off';
    assert.deepEqual(run('overviewTones(8)'), [])
});

test('the scale can lead into the overview, and then the glide waits for it', () => {
    const { $, run } = open();
    assert.equal(run('overviewDelay()'), 0);
    $('refTones').value = 'Scale first, then a steady midpoint';
    assert.ok(run('overviewDelay()') > 0);
    const list = run('overviewTones(8)');
    assert.equal(list.filter(t => t.share !== .5).length, 2, 'the two ends come first');
    assert.ok(list.filter(t => t.share !== .5).every(t => t.at < 0))
});

test('the choice is remembered with the other settings', () => {
    const page = open();
    page.$('refTones').value = 'Off';
    page.$('refTones').dispatchEvent({ type: 'change' });
    assert.equal(open({ sessionStorage: page.sessionStorage }).$('refTones').value, 'Off')
});
