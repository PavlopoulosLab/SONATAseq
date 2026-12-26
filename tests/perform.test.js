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

test('a keyboard pulled out while a key is down lets go of its notes, and only of its own', async () => {
    const page = open(), { run, $ } = page,
        [keys, pad] = [{ name: 'Keys', id: '1' }, { name: 'Pad', id: '2' }],
        access = { inputs: new Map([['1', keys], ['2', pad]]), outputs: new Map() };
    page.give('navigator', { requestMIDIAccess: () => Promise.resolve(access) });
    $('takeFit').checked = false;
    $('midiIn').click();
    await page.settle();
    keys.onmidimessage({ data: [0x90, 60, 100] });
    keys.onmidimessage({ data: [0x90, 64, 100] });
    keys.onmidimessage({ data: [0x80, 64, 0] });
    pad.onmidimessage({ data: [0x90, 67, 100] });
    run('holdKey(72); 1');
    await page.settle();
    access.inputs.delete('1');
    access.onstatechange();
    assert.deepEqual(run('[...held.keys()]'), [67, 72])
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
    run('soundAwake = async () => true; 1');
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
    run('soundAwake = async () => true; 1');
    $('videoStart').click();
    for (let i = 0; i < 6; i++) await page.settle();
    assert.match(tried.at(-1), /webm/);
    assert.equal(run('playing'), true);
    run('stop(); 1');
    await page.settle();
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].type, 'video/webm')
});

test('a video starts only once the sound device is running, so that picture and sound stay together', async () => {
    for (const wakes of [true, false]) {
        const page = open('?lib=7&style=0'), { run, $ } = page, waiting = [];
        let started = null;
        page.give('MediaStream', class {});
        page.give('MediaRecorder', class {
            static isTypeSupported() { return true }
            start() { this.state = 'recording'; started = run('ctx.currentTime') }
            stop() { this.state = 'inactive' }
        });
        page.give('captureTest', () => ({ getVideoTracks: () => [] }));
        run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } $('videoBox').showModal(); 1");
        page.give('setTimeout', (f, ms) => ms === 20 && waiting.push(f));
        $('videoStart').click();
        const wait = async n => {
            for (let k = 0; k < n; k++) {
                await page.settle();
                waiting.splice(0).forEach(f => f())
            }
            await page.settle()
        };
        await wait(20);
        assert.equal(started, null, 'the clock stands still, so nothing is recorded yet');
        assert.equal(run('playing'), false);
        assert.equal($('videoStart').disabled, true, 'a second press starts no second video');
        if (wakes) {
            run('ctx.currentTime = .2; 1');
            await wait(3);
            assert.equal(started, .2);
            assert.equal(run('playing'), true)
        } else {
            for (let k = 0; k < 1200; k++) {
                await new Promise(r => setImmediate(r));
                waiting.splice(0).forEach(f => f())
            }
            await page.settle();
            assert.equal(started, null);
            assert.match($('videoStatus').textContent, /sound did not start/i)
        }
        assert.equal($('videoStart').disabled, false)
    }
});

test('closing the window while the sound device wakes up records nothing', async () => {
    const page = open('?lib=7&style=0'), { run, $ } = page, waiting = [];
    let started = false;
    page.give('MediaStream', class {});
    page.give('MediaRecorder', class { static isTypeSupported() { return true } start() { started = true } });
    page.give('captureTest', () => ({ getVideoTracks: () => [] }));
    run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } $('loop').checked = true; $('videoBox').showModal(); 1");
    page.give('setTimeout', (f, ms) => ms === 20 && waiting.push(f));
    $('videoStart').click();
    await page.settle();
    $('videoClose').click();
    run('ctx.currentTime = .2; 1');
    for (let k = 0; k < 4; k++) { await page.settle(); waiting.splice(0).forEach(f => f()) }
    await page.settle();
    assert.equal(started, false);
    assert.equal(run('playing'), false);
    assert.equal($('loop').checked, true)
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

// Starts a recording and plays one note into it, from column 2 to 4. The music goes on.
const recordOne = async page => {
    page.run("$('takeFit').checked = false; 1");
    page.$('takeRecord').click();
    await page.settle();
    const t0 = page.run('start'), dt = page.run('timing().dt');
    page.clock(t0 + 2 * dt);
    page.run('holdKey(61); 1');
    await page.settle();
    page.clock(t0 + 4 * dt);
    page.run('letKey(61); 1')
};
const myNotes = page => page.run("[take.map(n => n.p), events().filter(e => e.src === 'You').length]");

test('loading another sequence while recording leaves the played notes out of it', async () => {
    for (const next of ["load('>new\\nACGTACGTACGT', 'New one')", 'pick(1)', 'pick(0)']) {
        const page = open();
        await recordOne(page);
        page.run('(' + next + ', 1)');
        await page.settle();
        assert.deepEqual(myNotes(page), [[], 0], next);
        assert.equal(page.run('recording'), false);
        assert.match(page.$('takeStatus').textContent, /not kept/)
    }
});

test('a file that cannot be read does not end a recording', async () => {
    const page = open();
    await recordOne(page);
    assert.equal(page.run("(() => { try { load('>a\\n1234', 'Bad') } catch { return 'refused' } })()"), 'refused');
    assert.equal(page.run('recording && playing'), true);
    page.run('stop(); 1');
    await page.settle();
    assert.deepEqual(myNotes(page), [[61], 1])
});

test('a session that cannot be loaded while recording leaves the played notes in the piece', async () => {
    const page = open();
    await recordOne(page);
    const bad = page.run("({ ...projectState(), raw: '>a\\nACGT' })");
    page.run('(openSession(' + JSON.stringify(JSON.stringify(bad)) + '), 1)');
    await page.settle();
    assert.match(page.$('notice').textContent, /could not be loaded/);
    assert.deepEqual(myNotes(page), [[61], 1])
});

test('Undo while recording takes back what was played, and Redo returns it', async () => {
    const page = open(), { $ } = page;
    page.run('(pick(1), remember(), 1)');
    const label = page.run('label');
    await recordOne(page);
    $('undo').click();
    await page.settle();
    assert.match($('notice').textContent, /Undone: Your part/);
    assert.deepEqual([page.run('label'), page.run('recording'), myNotes(page)], [label, false, [[], 0]]);
    $('redo').click();
    await page.settle();
    assert.deepEqual(myNotes(page), [[61], 1]);
    $('undo').click();
    $('undo').click();
    await page.settle();
    assert.notEqual(page.run('label'), label);
    assert.deepEqual(myNotes(page), [[], 0])
});

test('a tour started while recording gives the played notes back at the end', async () => {
    const page = open();
    await recordOne(page);
    page.run('startTour(0); 1');
    await page.settle();
    assert.deepEqual(myNotes(page), [[], 0]);
    page.$('tourClose').click();
    await page.settle();
    assert.deepEqual(myNotes(page), [[61], 1])
});

const finger = (page, type, pointerId, note) => {
    const event = { type, pointerId, target: note ? page.$('keys').children.find(k => k.dataset.note === String(note)) : page.document };
    type === 'pointerdown' ? page.$('keys').dispatchEvent(event) : page.fire(type, event)
};
const down = page => page.run('[...held.keys()]');

test('each finger on the piano releases its own key', async () => {
    const page = open();
    finger(page, 'pointerdown', 1, 60);
    finger(page, 'pointerdown', 2, 64);
    assert.deepEqual(down(page), [60, 64]);
    finger(page, 'pointerup', 1);
    assert.deepEqual(down(page), [64]);
    finger(page, 'pointerup', 2);
    assert.deepEqual(down(page), []);
    // Scrolling the piano cancels the touch. A finger that slid to another key still lifts the one it pressed.
    finger(page, 'pointerdown', 3, 60);
    finger(page, 'pointerdown', 4, 64);
    finger(page, 'pointercancel', 4);
    assert.deepEqual(down(page), [60]);
    finger(page, 'pointerup', 3, 67);
    assert.deepEqual(down(page), []);
    // A release the page never heard of, as after a menu, does not leave the key down.
    finger(page, 'pointerdown', 5, 60);
    finger(page, 'pointerdown', 5, 64);
    finger(page, 'pointerup', 5);
    assert.deepEqual(down(page), []);
    await page.settle()
});

test('two fingers record two notes of the length they were held', async () => {
    const page = open();
    page.run("$('takeFit').checked = false; $('takeGrid').value = 'On the beat grid'; 1");
    page.$('takeRecord').click();
    await page.settle();
    const t0 = page.run('start'), dt = page.run('timing().dt');
    page.clock(t0 + 2 * dt);
    finger(page, 'pointerdown', 1, 60);
    finger(page, 'pointerdown', 2, 64);
    page.clock(t0 + 5 * dt);
    finger(page, 'pointerup', 2);
    finger(page, 'pointerup', 1);
    page.clock(t0 + 12 * dt);
    page.run('stop(); 1');
    await page.settle();
    assert.deepEqual(page.run('take.map(n => [n.p, n.length]).sort()'), [[60, 3], [64, 3]])
});

test('lifting a finger leaves the keys of the computer keyboard alone', async () => {
    const page = open(), key = { code: 'KeyA', target: { tagName: 'BODY' }, preventDefault() {} };
    page.run("setView('music'); 1");
    finger(page, 'pointerdown', 1, 64);
    page.fire('keydown', { ...key, key: 'a' });
    finger(page, 'pointerup', 1);
    assert.deepEqual(down(page), [60]);
    page.fire('keyup', key);
    assert.deepEqual(down(page), []);
    await page.settle()
});

const typing = page => {
    const key = code => ({ code, key: code.slice(3).toLowerCase(), target: { tagName: 'BODY' }, preventDefault() {} });
    page.run("setView('music'); $('takeFit').checked = false; 1");
    return { press: (code, more) => page.fire('keydown', { ...key(code), ...more }), lift: code => page.fire('keyup', key(code)) }
};

test('the octave buttons move the letter keys, and stop at both ends', async () => {
    const page = open(), { $ } = page, { press, lift } = typing(page);
    const plays = () => { press('KeyA'); const p = down(page); lift('KeyA'); return p };
    assert.deepEqual(plays(), [60]);
    assert.equal($('typedRange').textContent, 'C4 to C5');
    $('octaveUp').click();
    assert.deepEqual(plays(), [72]);
    assert.equal($('typedRange').textContent, 'C5 to C6');
    $('octaveUp').click();
    assert.deepEqual(plays(), [84]);
    assert.equal($('octaveUp').disabled, true);
    for (let k = 0; k < 4; k++) $('octaveDown').click();
    assert.deepEqual(plays(), [36]);
    assert.equal($('typedRange').textContent, 'C2 to C3');
    assert.equal($('octaveDown').disabled, true);
    assert.equal($('octaveUp').disabled, false);
    await page.settle()
});

test('Z and X change the octave of the letter keys, but not while typing or together with Command', async () => {
    const page = open(), { $ } = page, { press } = typing(page), said = () => $('typedRange').textContent;
    press('KeyX');
    assert.equal(said(), 'C5 to C6');
    press('KeyZ');
    press('KeyZ');
    assert.equal(said(), 'C3 to C4');
    press('KeyZ', { metaKey: true });
    press('KeyX', { target: { tagName: 'INPUT' } });
    press('KeyX', { repeat: true });
    assert.equal(said(), 'C3 to C4');
    page.run("setView('science'); 1");
    press('KeyX');
    assert.equal(said(), 'C3 to C4')
});

test('a letter key that is down while the octave changes lets go of its own note', async () => {
    const page = open(), { press, lift } = typing(page);
    press('KeyA');
    press('KeyX');
    press('KeyS');
    assert.deepEqual(down(page), [60, 74]);
    lift('KeyA');
    assert.deepEqual(down(page), [74]);
    lift('KeyS');
    assert.deepEqual(down(page), []);
    // K of the lower octave is the A of this one. The note stays until both are up.
    press('KeyA');
    press('KeyZ');
    press('KeyK');
    assert.deepEqual(down(page), [72]);
    lift('KeyA');
    assert.deepEqual(down(page), [72]);
    lift('KeyK');
    assert.deepEqual(down(page), []);
    await page.settle()
});
