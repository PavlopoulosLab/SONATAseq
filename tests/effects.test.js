// Studio effects, fades, the click track, separate tracks, and the ideas taken from published work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, crc32 } from 'node:zlib';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const open = (url = '?lib=0&view=science&mode=Direct') => {
    const page = openStudio({ url }), made = [];
    page.made = made;
    page.give('made', made);
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    page.give('OfflineAudioContext', class extends FakeAudio { constructor(...a) { super(...a); made.push(this) } });
    return page
};
const kinds = c => c.nodes.map(n => n.kind);

test('without effects the sound path is the one it always was', () => {
    const { run, made } = open();
    run('routing(new AudioContext()); 1');
    assert.deepEqual(kinds(made[0]).sort(), ['Analyser', 'BiquadFilter', 'BiquadFilter', 'DynamicsCompressor', 'Gain', 'Gain', 'Gain'])
});

test('each effect joins the path, and all of it still reaches the speakers', () => {
    const { run, made } = open();
    run('routing(new AudioContext()); 1');
    for (const [id, kind] of [['fxReverb', 'Convolver'], ['fxDrive', 'WaveShaper'], ['fxChorus', 'Oscillator'], ['fxEcho', 'Delay'], ['fxBass', 'BiquadFilter'], ['fxTreble', 'BiquadFilter']]) {
        run(`ACTIONS.fx(0); $('${id}').value = 6; routing(new AudioContext()); 1`);
        const c = made.at(-1), plain = kinds(made[0]);
        assert.ok(kinds(c).filter(k => k === kind).length > plain.filter(k => k === kind).length, id);
        const reaches = (n, seen = new Set()) => n.kind === 'destination' || !seen.has(n) && !!seen.add(n) && n.to.some(x => !x.to || reaches(x, seen));
        for (const n of c.nodes.filter(n => n.to.some(x => x.to))) assert.ok(reaches(n), id + ' ' + n.kind)
    }
});

test('the echo keeps time with the music and dies away', () => {
    const { run, made } = open();
    run("$('tempo').value = 120; $('fxEcho').value = 50; $('fxEchoTime').value = 'Quarter note'; $('fxRepeats').value = 80; routing(new AudioContext()); 1");
    const delays = made.at(-1).nodes.filter(n => n.kind === 'Delay').map(n => n.delayTime.value);
    assert.ok(delays.includes(.5));
    assert.ok(run('soundTail()') > 4);
    assert.ok(made.at(-1).nodes.every(n => n.kind !== 'Gain' || n.gain.value <= 1), 'nothing feeds back louder than it went in')
});

test('effects at their strongest are held back by a limiter', () => {
    const { run, made } = open();
    run("routing(new AudioContext()); $('fxDrive').value = 100; routing(new AudioContext()); routing(new AudioContext(), false); 1");
    assert.deepEqual(made.map(c => kinds(c).filter(k => k === 'DynamicsCompressor').length), [1, 2, 0])
});

test('fades start at nothing, hold, and end at nothing', () => {
    const { run } = open(),
        steps = (...a) => run(`{ $('fadeIn').value = 2; $('fadeOut').value = 3; const c = new AudioContext(), o = { fade: c.createGain() }; fade(o, ${a.join()}); o.fade.gain.steps }`.replace(/^\{(.*)\}$/s, '(() => {$1})()').replace('; o.fade.gain.steps ', '; return o.fade.gain.steps ')),
        plain = steps(0, 10, 20, true);
    assert.deepEqual(plain, [['set', 0, 10], ['line', 1, 12], ['set', 1, 27], ['line', 0, 30]]);
    assert.deepEqual(steps(18, 10, 20, true), [['set', 2 / 3, 10], ['line', 0, 12]], 'a start inside the end fades from there');
    assert.deepEqual(steps(0, 10, 20, false).at(-1), ['line', 1, 12], 'a loop has no end')
});

test('fades that do not fit are shortened together', () => {
    const { run } = open(),
        s = run("(() => { $('fadeIn').value = 10; $('fadeOut').value = 10; const o = { fade: new AudioContext().createGain() }; fade(o, 0, 0, 10, true); return o.fade.gain.steps })()");
    assert.deepEqual(s, [['set', 0, 0], ['line', 1, 5], ['set', 1, 5], ['line', 0, 10]])
});

test('one press sets a room, and Direct listening starts without effects', () => {
    const { run, $ } = open('?lib=0');
    run('ACTIONS.fx(1); 1');
    assert.ok(+$('fxReverb').value > 0);
    run('preset(13); 1');
    assert.equal(+$('fxReverb').value, 0)
});

test('the count-in comes before the first note, once, and not after a change of settings', async () => {
    const { run, made, $ } = open('?lib=0&mode=Direct');
    run("$('countIn').value = '1 bar'; $('tempo').value = 120; refresh(); 1");
    await run2(run, 'play()');
    assert.ok(Math.abs(run('start') - (.06 + 2)) < 1e-6, 'four beats at 120');
    assert.equal(made[0].started.filter(s => s[0] === 'BufferSource').length, 4);
    await run2(run, 'refresh()');
    assert.ok(run('start') < 1);
    run('stop(); 1');
    assert.equal($('play').textContent.includes('Play'), true)
});
const run2 = async (run, code) => { run('void ' + code); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 1)) };

test('separate tracks hold every note once, one file per part', async () => {
    const { run, made, downloads, $ } = open('?lib=0&style=0');
    const parts = run("[...new Set(events().map(scorePart))].length"), notes = run('events().length');
    await run2(run, "$('stems').onclick()");
    for (let i = 0; i < 60 && !downloads.length; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(made.length, parts);
    assert.equal(made.reduce((n, c) => n + c.nodes.filter(x => x.kind === 'StereoPanner').length, 0), notes);
    assert.ok(made.every(c => !kinds(c).includes('DynamicsCompressor')), 'so that the tracks add up to the mix');
    assert.match($('progress').textContent, new RegExp(parts + ' tracks'))
});

test('the archive opens with standard tools', () => {
    const { run } = openStudio(),
        bytes = Uint8Array.from(run("[...SS.zip([{ name: 'α.txt', data: new Uint8Array([104, 105]) }, { name: 'b.txt', data: new Uint8Array([33]) }]).flatMap(p => [...p])]")),
        v = new DataView(bytes.buffer), end = bytes.length - 22;
    assert.equal(v.getUint32(end, true), 0x06054b50);
    assert.equal(v.getUint16(end + 10, true), 2);
    const dir = v.getUint32(end + 16, true);
    assert.equal(v.getUint32(dir, true), 0x02014b50);
    assert.equal(v.getUint32(dir + 16, true), crc32(Buffer.from('hi')));
    assert.equal(new TextDecoder().decode(bytes.slice(30, 30 + v.getUint16(26, true))), 'α.txt');
    assert.ok(inflateRawSync)
});

test('conserved columns can be louder', () => {
    const { run } = open(),
        v = i => run(`plan[${i}].a.find(e => e.src === 'Row 1').v`),
        same = run('cols.findIndex(c => c.conserved)'), other = run('cols.findIndex(c => c.variable && c.share < .7)');
    const before = v(same) / v(other);
    run("$('consLoud').value = 'Conservation'; refresh(); 1");
    assert.ok(v(same) / v(other) > before * 1.5)
});

test('a frame falls silent after a stop codon until the next start codon', () => {
    const page = openStudio();
    const played = how => page.run(`$('type').value = 'DNA'; load('>x\\nGCAGCATAAGCAGCAATGGCAGCA'); preset(13); setView('science'); $('mode').value = 'Codons'; $('frame').value = '1'; $('frameStop').value = '${how}'; refresh(); events().map(e => e.i + ' ' + e.src)`);
    assert.deepEqual(played('Keep playing').map(x => +x.split(' ')[0]), [0, 3, 6, 9, 12, 15, 18, 21]);
    assert.deepEqual(played('Silent until a start codon'), ['0 Codon A', '3 Codon A', '6 Stop codon', '15 Start codon', '15 Codon M', '18 Codon A', '21 Codon A']);
    const ten = page.run(`load('>x\\nTAA' + 'GCA'.repeat(12)); $('mode').value = 'Codons'; $('frame').value = '1'; $('frameStop').value = 'Silent for 10 codons'; refresh(); events().map(e => e.i)`);
    assert.deepEqual(ten, [0, 33, 36])
});

test('helices are quick, strands loud and loops long, where the fold is known', () => {
    const { run } = open('?lib=1&view=science&mode=Direct');
    run(`known = [{ accession: 'P68871', name: 'x', variants: [], effects: null, numbers: Array(147).fill(1), features: [{ lane: 'Fold', type: 'Helix', from: 4, to: 9, start: 5, text: '' }, { lane: 'Fold', type: 'Beta strand', from: 20, to: 24, start: 21, text: '' }] }]; refresh(); 1`);
    const at = i => run(`(e => [e.l, e.v])(plan[${i}].a.find(e => e.src === 'Row 1'))`),
        plain = at(5);
    run("$('foldRhythm').value = 'Helix, strand and loop'; refresh(); 1");
    const [helix, strand, loop] = [at(5), at(21), at(15)];
    assert.ok(helix[0] < strand[0] && strand[0] < loop[0]);
    assert.ok(strand[1] > helix[1] && strand[1] > loop[1]);
    assert.ok(helix[0] < plain[0])
});

// A page whose clock is moved by hand. `until` plays on and says when playback stopped, in seconds from the first note.
const timed = url => {
    const page = open(url), { run, made } = page;
    page.give('setInterval', f => (page.tick = f, 1));
    page.start = async () => {
        await run2(run, 'play()');
        page.from = run('start')
    };
    page.until = (limit, see = () => {}) => {
        const c = made[0];
        while (run('playing') && c.currentTime - page.from < limit) {
            c.currentTime += .028;
            page.tick();
            see(c.currentTime - page.from)
        }
        return c.currentTime - page.from
    };
    return page
};
const short = "$('from').value = 1; $('to').value = 12; range(); 1";

test('reverb and echo ring out after the last note, and a piece without effects ends as before', async () => {
    const page = timed(), { run } = page;
    run('ACTIONS.fx(0); ' + short);
    const seconds = run('plan.length * timing().dt');
    await page.start();
    assert.ok(Math.abs(page.until(99) - seconds - 1) < .06, 'one second without effects');
    for (const [preset, least] of [[2, 4.5], [3, 1]]) {
        run(`ACTIONS.fx(${preset}); 1`);
        await page.start();
        let last = 0;
        const ended = page.until(99, () => last = run('playing') ? run('soundingColumn()') : last);
        assert.ok(ended - seconds > least + .9, preset + ' stopped after ' + (ended - seconds));
        assert.ok(ended - seconds <= run('soundTail()'), 'and it does stop');
        assert.ok(last < run('plan.length'), 'the marker stays on the last column');
        assert.equal(run('pos'), 0)
    }
});

test('Stop ends the ringing at once, and a faded end has none', async () => {
    const page = timed(), { run } = page;
    run('ACTIONS.fx(2); ' + short);
    const seconds = run('plan.length * timing().dt');
    await page.start();
    page.until(seconds + 2);
    assert.deepEqual(run('[playing, pos === B]'), [true, true]);
    run('stop(); 1');
    assert.deepEqual(run('[playing, chain, pos]'), [false, null, 0]);
    run("$('fadeOut').value = 1; refresh(); 1");
    await page.start();
    assert.ok(Math.abs(page.until(99) - seconds - 1) < .06)
});

test('Loop goes round without a gap, and one that is switched on while the end rings starts from the first note', async () => {
    const page = timed(), { run, $ } = page;
    run("ACTIONS.fx(2); $('loop').checked = true; " + short);
    const seconds = run('plan.length * timing().dt');
    await page.start();
    page.until(seconds * 2.5);
    assert.ok(Math.abs(run('start') - page.from - 2 * seconds) < 1e-6);
    run("stop(); $('loop').checked = false; globalThis.heard = []; noteListeners.push(e => { heard.push(e.i) }); 1");
    await page.start();
    page.until(seconds + 2);
    run('heard = []; 1');
    $('loop').checked = true;
    page.until(seconds + 2.5);
    assert.equal(run('heard[0]'), run('events()[0].i'));
    run('stop(); 1')
});

test('a video goes on until the reverb has rung out', async () => {
    const page = timed(), { run, $, made } = page, stopped = [];
    page.give('MediaStream', class {});
    page.give('MediaRecorder', class {
        static isTypeSupported() { return true }
        start() { this.state = 'recording' }
        stop() { this.state = 'inactive'; stopped.push(made[0].currentTime) }
    });
    run(`{ const make = document.createElement.bind(document); document.createElement = t => { const e = make(t); if (t === 'canvas') e.captureStream = () => ({ getVideoTracks: () => [] }); return e } } ACTIONS.fx(2); ` + short);
    // Only the tick of the player is wanted, not the one that draws the pictures.
    page.give('setInterval', (f, ms) => (ms === 28 && (page.tick = f), 1));
    run('soundAwake = async () => true; 1');
    await run2(run, 'recordVideo(0)');
    assert.equal(run('playing'), true);
    page.from = run('start');
    page.until(99);
    assert.equal(stopped.length, 1);
    assert.ok(stopped[0] - page.from - run('plan.length * timing().dt') > 5.4)
});

test('an instrument that is unplugged leaves the music and the buttons working, and the page says so', async () => {
    const page = open(), { run, $ } = page,
        port = (id, name) => ({ id, name, sent: [], gone: false, send(bytes) { if (this.gone) throw Error('InvalidStateError'); this.sent.push(bytes) } }),
        [piano, synth] = [port('a', 'Stage piano'), port('b', 'Desk synth')],
        access = { outputs: new Map([['a', piano], ['b', synth]]) };
    page.give('access', access);
    run('navigator.requestMIDIAccess = async () => access; 1');
    await $('midiConnect').onclick();
    assert.match($('midiStatus').textContent, /Sending notes to Stage piano/);
    $('midiOnly').checked = true;
    await run2(run, 'play()');
    assert.ok(piano.sent.length);
    // The port fails before the browser has told the page.
    piano.gone = true;
    const inside = () => page.made[0].started.length, quiet = inside();
    run('playNote(events()[0], ctx.currentTime); 1');
    assert.ok(inside() > quiet, 'the note sounds here instead');
    assert.match($('midiStatus').textContent, /Stage piano is no longer connected/);
    run('stop(); 1');
    assert.equal(run('playing'), false);
    access.outputs.delete('a');
    access.onstatechange();
    assert.match($('midiStatus').textContent, /Stage piano is no longer connected/);
    assert.equal(synth.sent.length, 0, 'nothing is sent to another instrument unasked');
    // Plugged in again, it is chosen again. Then it goes away while it plays and Stop is the first to notice.
    piano.gone = false;
    access.outputs.set('a', piano);
    access.onstatechange();
    assert.match($('midiStatus').textContent, /Sending notes to Stage piano/);
    for (const end of ['stop()', 'silence()', 'refresh()']) {
        await run2(run, 'play()');
        piano.gone = true;
        run(end + '; 1');
        assert.equal(run('midiPort'), null, end);
        assert.match($('midiStatus').textContent, /no longer connected/);
        run('silence(); 1');
        assert.equal(run('playing'), false, end);
        piano.gone = false;
        access.onstatechange()
    }
    access.outputs.clear();
    piano.gone = true;
    access.onstatechange();
    assert.match($('midiStatus').textContent, /Stage piano is no longer connected/)
});

test('a listener that fails does not keep the player running', async () => {
    const { run } = open();
    run("console = { error() {} }; silenceListeners.unshift(() => { throw Error('x') }); globalThis.last = 0; silenceListeners.push(() => { last++ }); 1");
    await run2(run, 'play()');
    const before = run('last');
    run('stop(); 1');
    assert.deepEqual(run('[playing, last]'), [false, before + 1])
});

test('while the end rings, Pause ends the piece, a change of settings does not repeat its last note, and a click plays on from there', async () => {
    const page = timed(), { run } = page;
    run('ACTIONS.fx(2); globalThis.heard = []; noteListeners.push(e => { heard.push(e.i) }); ' + short);
    const seconds = run('plan.length * timing().dt'),
        ring = async () => {
            await page.start();
            page.until(seconds + 1.5);
            run('heard = []; 1')
        };
    await ring();
    run("$('play').onclick(); 1");
    assert.deepEqual(run('[playing, pos]'), [false, 0]);
    await page.start();
    assert.equal(run('heard[0]'), 0, 'Play starts from the first note');
    run('stop(); 1');
    await ring();
    await run2(run, 'refresh()');
    assert.deepEqual(run('[playing, pos, heard]'), [false, 0, []]);
    await ring();
    await run2(run, 'seek(5)');
    assert.deepEqual(run('[playing, pos, heard[0]]'), [true, 5, 5]);
    run('stop(); 1')
});

test('an instrument that comes back is noticed also when a MIDI keyboard was connected in between', async () => {
    const page = open(), { run, $ } = page,
        piano = { id: 'a', name: 'Stage piano', send() {} },
        access = { inputs: new Map(), outputs: new Map([['a', piano]]) };
    page.give('access', access);
    run('navigator.requestMIDIAccess = async () => access; 1');
    await $('midiConnect').onclick();
    await $('midiIn').onclick();
    access.outputs.clear();
    access.onstatechange();
    assert.match($('midiStatus').textContent, /no longer connected/);
    access.outputs.set('a', piano);
    access.onstatechange();
    assert.match($('midiStatus').textContent, /Sending notes to Stage piano/)
});

test('with Loop on every pass begins on time, and switching Loop off ends after the pass that has begun', async () => {
    const page = timed(), { run, $ } = page;
    run('ACTIONS.fx(0); ' + short + "; $('loop').checked = true; $('human').value = 0; $('swing').value = 0; $('click').checked = true; refresh(); 1");
    run('globalThis.log = []; globalThis.beats = []; playNote = (e, t) => { log.push([e.i, t]) }; { const s = sound; sound = (o, e, t) => { if (e.p === 37) beats.push(t); s(o, e, t) } } 1');
    await page.start();
    const seconds = run('plan.length * timing().dt'),
        head = run('events()[0]');
    page.until(seconds * 3.5, t => {
        // The marker does not run ahead of what is heard.
        const at = run('start') - page.from;
        assert.ok(t < 0 || t - at < seconds + 1e-6 && t - at > -1e-6, t + ' in a pass from ' + at)
    });
    const begun = run('log').filter(x => x[0] === head.i).map(x => x[1] - page.from - head.at),
        each = run('events()').filter(e => e.i === head.i).length;
    assert.equal(begun.length, 4 * each);
    begun.forEach((t, k) => assert.ok(Math.abs(t - Math.floor(k / each) * seconds) < 1e-6, k + ': ' + t));
    const beats = run('beats').map(t => t - page.from).sort((a, b) => a - b),
        gaps = beats.slice(1).map((t, k) => t - beats[k]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1e-6, 'the click track keeps its beat');
    // Switched off after the next pass was begun: that one is played to its end.
    page.until(seconds * 4 - .05);
    $('loop').checked = false;
    const end = page.until(99);
    assert.ok(Math.abs(end - seconds * 5 - 1) < .1, String(end));
    assert.equal(run('log.length'), 5 * run('events().length'), 'and nothing of a sixth')
});

test('a longer alignment does not make the page read its controls more often', () => {
    const reads = n => {
        const { run } = openStudio();
        return run(`$('type').value = 'DNA'; load(Array.from({ length: 4 }, (_, j) => '>r' + j + '\\n' + 'ACGT'.repeat(${n / 4})).join('\\n'), 'x'); $('mode').value = 'Direct'; refresh(); { let k = 0; const get = document.getElementById; document.getElementById = function(id) { k++; return get.call(document, id) }; prepare(); mappingShare(); delete document.getElementById; globalThis.k = k } k`)
    };
    const short = reads(100);
    assert.ok(reads(800) < short * 1.5 + 50, short + ' for 100 columns')
});

test('a plan that cannot be made leaves the controls readable', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run("{ const real = foldNote; foldNote = () => { throw Error('no') }; refresh(); foldNote = real } 1");
    $('tempo').value = 133;
    assert.equal(run("num('tempo')"), 133)
});

test('statistics are drawn again once after the window has its new size', () => {
    const page = openStudio({ url: '?lib=0&view=science' }), { run } = page, waiting = new Map;
    let id = 0;
    page.give('setTimeout', f => (waiting.set(++id, f), id));
    page.give('clearTimeout', k => waiting.delete(k));
    run('tab(4); globalThis.n = 0; { const real = analysis; analysis = () => { n++; real() } } 1');
    waiting.clear();
    for (let k = 0; k < 5; k++) run('window.onresize(); 1');
    assert.equal(run('n'), 0);
    waiting.forEach(f => f());
    assert.equal(run('n'), 1)
});

test('while the end rings, Undo does not start the last note again, and what is kept begins at the first', async () => {
    const page = timed(), { run, $ } = page;
    run('ACTIONS.fx(2); remember(); ' + short + "; remember(); $('tempo').value = 101; refresh(); remember(); 1");
    await page.start();
    page.until(run('plan.length * timing().dt') + 2);
    assert.deepEqual(run('[playing, ringing, pos]'), [true, true, 11]);
    assert.equal(run('workNow().pos'), 0);
    assert.equal(run('JSON.parse(sessionText()).pos'), 0);
    $('undo').onclick();
    await run2(run, '1');
    assert.deepEqual(run('[playing, pos]'), [false, 0])
});

test('clicks missed while the page was busy are left out, not played at once', async () => {
    const page = timed(), { run, made } = page;
    run("ACTIONS.fx(0); $('from').value = 1; $('to').value = 4; range(); $('loop').checked = true; $('click').checked = true; refresh(); globalThis.beats = []; { const s = sound; sound = (o, e, t) => { if (e.p === 37) beats.push(t); s(o, e, t) } } 1");
    await page.start();
    page.until(.5);
    run('beats = []; 1');
    made[0].currentTime += 10;
    page.tick();
    assert.ok(run('beats').filter(t => Math.abs(t - made[0].currentTime) < .001).length <= 1, JSON.stringify(run('beats')))
});
