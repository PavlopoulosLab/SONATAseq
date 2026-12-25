// Playing along, recording a video and the guided tour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const open = (url = '?lib=0') => {
    const page = openStudio({ url }), made = [];
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    page.clock = t => made[0].currentTime = t;
    page.made = made;
    page.settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 1)) };
    return page
};

test('what is played during playback becomes notes of the piece', async () => {
    const page = open(), { run, $ } = page;
    const before = run('events().length');
    run("$('tempo').value = 120; refresh(); 1");
    $('takeRecord').click();
    await page.settle();
    assert.equal(run('playing'), true, 'recording starts the music');
    const t0 = run('start'), dt = run('timing().dt');
    page.clock(t0 + 4 * dt);
    run("$('takeFit').checked = false; holdKey(61, .8); 1");
    page.clock(t0 + 6 * dt);
    run('letKey(61); 1');
    run('stop(); 1');
    await page.settle();
    assert.equal(run('events().length'), before + 1);
    const mine = run("events().find(e => e.src === 'You')");
    assert.deepEqual([mine.p, mine.i], [61, 4]);
    assert.ok(Math.abs(mine.at - 4 * dt) < 1e-6 && Math.abs(mine.l - 2 * dt) < 1e-6);
    // Notes are kept by column, so they follow the tempo.
    run("$('tempo').value = 60; refresh(); 1");
    assert.ok(Math.abs(run("events().find(e => e.src === 'You').at") - 8 * dt) < 1e-6);
    assert.ok(run("SS.scorePlan(scoreData()).parts.some(p => p.name === 'You')"))
});

test('my part is saved, undone and deleted', async () => {
    const page = open(), { run, $ } = page;
    run('(take = [{ at: 2, length: 1.5, p: 64, v: .7, sound: "Flute" }], refresh(), remember(), 1)');
    const saved = run('sessionText()');
    $('takeClear').click();
    assert.equal(run("events().some(e => e.src === 'You')"), false);
    run('(openSession(' + JSON.stringify(saved) + '), 1)');
    assert.equal(run("events().find(e => e.src === 'You').sound"), 'Flute');
    const bad = JSON.parse(saved);
    bad.take = [{ at: 'x', length: 1, p: 64, v: 1, sound: 'Flute' }, { at: 1, length: 1, p: 64, v: 1, sound: '<b>' }, { at: 1, length: 1, p: 60, v: 1, sound: 'Piano' }];
    run('(openSession(' + JSON.stringify(JSON.stringify(bad)) + '), 1)');
    assert.equal(run('take.length'), 1)
});

test('Keep me in key moves a wrong note to the nearest one that fits', () => {
    const { run } = open();
    run("$('key').value = 'C'; $('scale').value = 'Major pentatonic'; 1");
    assert.equal(run('fitKey(61)') % 12 === 0 || run('fitKey(61)') % 12 === 2, true);
    assert.equal(run('fitKey(64)'), 64);
    assert.equal(run('fitKey(66)'), 67)
});

test('a MIDI keyboard plays with its own strength, and its pedal noise is ignored', async () => {
    const page = open(), { run, $ } = page;
    const input = { name: 'Keys', id: '1' };
    page.give('navigator', { requestMIDIAccess: () => Promise.resolve({ inputs: new Map([['1', input]]), outputs: new Map() }) });
    $('midiIn').click();
    await page.settle();
    assert.match($('takeStatus').textContent, /Keys/);
    run('globalThis.got = []; const was = holdKey; holdKey = (p, v) => got.push([p, v]); 1');
    input.onmidimessage({ data: [0x90, 60, 127] });
    input.onmidimessage({ data: [0x90, 60, 0] });
    input.onmidimessage({ data: [0xb0, 64, 127] });
    input.onmidimessage({ data: [0xf8] });
    assert.deepEqual(run('got'), [[60, 1]])
});

test('a video records the picture and the sound, and is saved when the music ends', async () => {
    const page = open('?lib=7&style=0'), { run, $, downloads } = page, seen = {};
    page.give('MediaStream', class { constructor(tracks) { seen.tracks = tracks } });
    page.give('MediaRecorder', class {
        static isTypeSupported(t) { return t.startsWith('video/webm') }
        constructor(stream, o) { seen.type = o.mimeType; this.state = 'inactive' }
        start() { this.state = 'recording' }
        stop() { this.state = 'inactive'; this.ondataavailable({ data: { size: 9 } }); this.onstop() }
    });
    run("$('loop').checked = true; $('videoShape').value = 'Tall, for phones'; 1");
    const make = run("typeof document.createElement('canvas').getContext") === 'function';
    assert.ok(make);
    page.give('captureTest', () => ({ getVideoTracks: () => ['picture'] }));
    run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } 1");
    $('videoStart').click();
    await page.settle();
    assert.equal(run('playing'), true);
    assert.equal(run('pos'), run('A'));
    assert.deepEqual([...seen.tracks], ['picture', 'sound']);
    run('stop(); 1');
    await page.settle();
    assert.equal(downloads.at(-1).type, 'video/webm');
    assert.equal(run("$('loop').checked"), true, 'Loop comes back as it was')
});

test('a format the browser promises but cannot make is replaced by the next one', async () => {
    const page = open('?lib=7&style=0'), { run, $, downloads } = page, tried = [];
    page.give('MediaStream', class {});
    page.give('MediaRecorder', class {
        static isTypeSupported() { return true }
        constructor(stream, o) { tried.push(o.mimeType); this.type = o.mimeType; this.state = 'inactive' }
        start() {
            this.state = 'recording';
            if (this.type.startsWith('video/mp4')) Promise.resolve().then(() => { this.state = 'inactive'; this.ondataavailable({ data: { size: 0 } }); this.onstop() })
        }
        stop() { this.state = 'inactive'; this.ondataavailable({ data: { size: 9 } }); this.onstop() }
    });
    page.give('captureTest', () => ({ getVideoTracks: () => [] }));
    run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } 1");
    $('videoStart').click();
    for (let i = 0; i < 6; i++) await page.settle();
    assert.match(tried.at(-1), /webm/);
    assert.equal(run('playing'), true);
    run('stop(); 1');
    await page.settle();
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].type, 'video/webm')
});

test('without a recorder the app says what to do instead', () => {
    const { $ } = open();
    $('videoStart').click();
    assert.match($('videoStatus').textContent, /cannot record|browser/i)
});

test('the tour walks through the sickle cell change and gives the work back', async () => {
    const page = open('?lib=9&style=5'), { run, $ } = page;
    const mine = run('raw');
    run('startTour(0); 1');
    assert.equal($('tour').hidden, false);
    const texts = [];
    for (let i = 0; i < 20 && !$('tour').hidden; i++) {
        texts.push($('tourText').textContent);
        if ($('tourNext').textContent === 'Finish') break;
        $('tourNext').click();
        await page.settle()
    }
    assert.ok(texts.length >= 5 && new Set(texts).size === texts.length);
    assert.match(texts.join(' '), /E7V/);
    assert.match(texts.join(' '), /0\.22/);
    assert.equal(run("rows[1].seq[6]"), 'V');
    assert.ok(run('known[0].variants.length') > 0, 'works without a connection');
    $('tourNext').click();
    assert.equal($('tour').hidden, true);
    assert.equal(run('raw'), mine);
    assert.equal(run('playing'), false)
});

test('the tour can be left at any step, and opens from a link', () => {
    const { run, $ } = open('?tour=1');
    assert.equal($('tour').hidden, false);
    $('tourNext').click();
    $('tourClose').click();
    assert.equal($('tour').hidden, true);
    assert.equal(run("document.body.dataset.view"), 'music')
});

test('a tour link works for someone who has earlier work open, but not after a refresh', () => {
    const first = openStudio({ url: '?lib=9' });
    first.run('saveWork(); 1');
    const again = openStudio({ url: '?tour=1', sessionStorage: first.sessionStorage });
    assert.equal(again.$('tour').hidden, false);
    again.$('tourClose').click();
    assert.equal(again.run('label'), first.run('label'));
    const refreshed = openStudio({ url: '?tour=1', sessionStorage: first.sessionStorage, navigation: 'reload' });
    assert.equal(refreshed.$('tour').hidden, true)
});
