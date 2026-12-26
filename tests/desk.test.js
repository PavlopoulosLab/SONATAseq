// The mixing desk: one channel strip for each sequence, the chords, the bass and the drums, and a master.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const open = (url = '?lib=0', more = {}) => {
    const page = openStudio({ url, ...more }), made = [];
    page.made = made;
    page.give('made', made);
    page.give('AudioContext', class extends FakeAudio { constructor() { super(); made.push(this) } });
    page.give('OfflineAudioContext', class extends FakeAudio { constructor(...a) { super(...a); made.push(this) } });
    return page
};
const kinds = (c, k) => c.nodes.filter(n => n.kind === k).length;
const reaches = (n, target, seen = new Set()) => n === target || !seen.has(n) && !!seen.add(n) && (n.to ?? []).some(x => reaches(x, target, seen));
const setStrip = (page, i, k, value) => page.run(`(() => { const e = document.querySelectorAll('[data-edit]').find(e => e.dataset.edit === '${i} ${k}'); e.type === 'checkbox' ? e.checked = ${JSON.stringify(value)} : e.value = ${JSON.stringify(value)}; document.dispatchEvent({ type: 'change', target: e }); return 1 })()`);
const sources = page => [...new Set(page.run('events().map(e => e.src)'))].sort();

test('there is one strip for each sequence, three for the band and one master', () => {
    const { run } = open();
    assert.equal(run("$('mixer').querySelectorAll('.strip').length"), run('rows.length'));
    assert.equal(run("$('bandStrips').querySelectorAll('.strip').length"), 3);
    assert.equal(run("$('masterStrip').querySelectorAll('.strip').length"), 1);
    for (const k of ['sound', 'role', 'octave', 'high', 'low', 'echo', 'reverb', 'pan', 'level', 'mute', 'solo'])
        assert.equal(run(`document.querySelectorAll('[data-edit]').filter(e => e.dataset.edit === '0 ${k}').length`), 1, k)
});

test('every control of a strip has a name of its own for a screen reader', () => {
    const { run } = open(),
        names = run("$('p1').querySelectorAll('.strip input, .strip select').map(e => e.getAttribute('aria-label'))");
    assert.ok(names.length > 40 && names.every(Boolean));
    assert.equal(new Set(names).size, names.length);
    assert.ok(names.includes('Level, sequence 1') && names.includes('Reverb, chords'))
});

test('bass, treble and warmth of the whole mix are on the master strip and nowhere else', () => {
    const { run } = open();
    for (const id of ['fxBass', 'fxTreble', 'fxDrive']) {
        assert.equal(run(`document.querySelectorAll('[id]').filter(e => e.id === '${id}').length`), 1, id);
        assert.equal(run(`!!$('${id}').closest('#masterStrip')`), true, id)
    }
});

test('each note knows its strip, and notes outside the mixer have none', () => {
    const page = open(), { run } = page;
    assert.deepEqual(run("[...new Set(events().map(e => e.src + ' ' + e.ch))].sort()"), run("[...new Set(events().map(e => e.src))].sort()").map(s => s + ' ' + ({ Harmony: 'band0', Bass: 'band1', Kit: 'band2' }[s] ?? s.slice(4) - 1)));
    run("($('mode').value = 'Direct', $('refTone').selectedIndex = 1, refresh(), 1)");
    assert.equal(run("events().find(e => e.src === 'Reference').ch"), undefined)
});

test('a note goes through its own strip and on to the speakers', () => {
    const { run, made } = open();
    run("rows[1].low = 6; rows[1].reverb = 40; globalThis.o = routing(new AudioContext()); for (const e of events().slice(0, 60)) sound(o, e, e.at); 1");
    const c = made[0];
    run('globalThis.c = made[0]; 1');
    assert.equal(run('o.strips.size') > 3, true);
    assert.equal(run('[...o.strips.values()].every(s => s.in !== o.bus)'), true);
    assert.equal(kinds(c, 'Convolver'), 1, 'one room is shared');
    for (const n of c.nodes.filter(n => n.kind === 'StereoPanner')) assert.ok(reaches(n, c.destination))
});

test('a desk at rest adds no filter, echo or room to a recording', () => {
    const { run, made } = open();
    run('globalThis.o = routing(new OfflineAudioContext(2, 9, 44100)); 1');
    const before = ['BiquadFilter', 'Convolver', 'Delay', 'DynamicsCompressor'].map(k => kinds(made[0], k));
    run('for (const e of events().slice(0, 60)) sound(o, e, e.at); 1');
    assert.deepEqual(['BiquadFilter', 'Convolver', 'Delay', 'DynamicsCompressor'].map(k => kinds(made[0], k)), before)
});

test('strips with effects are held back by the limiter, and the room rings out in files', () => {
    const { run, made } = open();
    run("$('fxEcho').value = 0; 1");
    const tail = run('soundTail()');
    run("$('bandReverb0').value = 50; $('fxRoom').value = 'Cathedral'; routing(new AudioContext()); 1");
    assert.equal(kinds(made[0], 'DynamicsCompressor'), 2);
    assert.ok(run('soundTail()') > tail + 4);
    run("$('bandReverb0').value = 0; rows[0].echo = 50; 1");
    assert.ok(run('soundTail()') > tail)
});

test('the band can be panned, muted and soloed like the rows', () => {
    const page = open(), { run, $ } = page;
    const was = run("events().find(e => e.src === 'Harmony').pan");
    assert.ok(Math.abs(was + .23) < 1e-9, 'where it always was');
    assert.ok(Math.abs(run("events().find(e => e.src === 'Kit').pan") - .06) < 1e-9);
    run("($('bandPan0').value = 40, refresh(), 1)");
    assert.equal(run("events().find(e => e.src === 'Harmony').pan"), .4);
    $('bandMute1').checked = true;
    run('(refresh(), 1)');
    assert.equal(sources(page).includes('Bass'), false);
    $('bandMute1').checked = false;
    $('bandSolo2').checked = true;
    run('(refresh(), 1)');
    assert.deepEqual(sources(page), ['Kit']);
    assert.deepEqual(run('heardRows()'), []);
    run('(rows[0].solo = true, refresh(), 1)');
    assert.deepEqual(sources(page), ['Kit', 'Row 1'])
});

test('a band solo counts only while the band plays', () => {
    const page = open(), { run, $ } = page;
    $('bandSolo0').checked = true;
    run("($('mode').value = 'Direct', refresh(), 1)");
    assert.deepEqual(run('heardRows()'), run('rows.map((_, i) => i)'));
    assert.ok(sources(page).includes('Row 1'))
});

test('Reset mute & solo and Rows you hear also let go of the band', () => {
    const { run, $ } = open();
    $('bandSolo0').checked = $('bandMute1').checked = true;
    $('unmute').onclick();
    assert.deepEqual([$('bandSolo0').checked, $('bandMute1').checked], [false, false]);
    $('bandSolo0').checked = true;
    $('hearAll').onclick();
    assert.equal(run('heardRows().length'), run('rows.length'))
});

test('one press clears the tone and effects of every strip and keeps the levels', () => {
    const page = open(), { run, $ } = page;
    setStrip(page, 0, 'high', 5);
    setStrip(page, 0, 'level', 33);
    $('bandEcho1').value = 20;
    $('flat').onclick();
    assert.deepEqual(run('[rows[0].high, rows[0].level]'), [0, 33]);
    assert.equal($('bandEcho1').value, '0')
});

test('while music plays, tone and effects change at once without starting it again', () => {
    const page = open(), { run } = page;
    run("(ctx = new AudioContext(), chain = routing(ctx), playing = true, events().slice(0, 40).forEach(e => sound(chain, e, 0)), globalThis.wasChain = chain, globalThis.starts = 0, play = async () => { starts++ }, 1)");
    setStrip(page, 0, 'low', -7);
    assert.deepEqual(run('[rows[0].low, chain === wasChain, starts, chain.strips.get(0).low.gain.value]'), [-7, true, 0, -7]);
    // The first effect needs the limiter, so the path is built once more.
    setStrip(page, 0, 'high', 4);
    assert.equal(run('starts'), 1)
});

test('a fader is heard while it is dragged', () => {
    const { run } = open();
    run("(rows[0].level = 80, refresh(), ctx = new AudioContext(), chain = routing(ctx), playing = true, events().slice(0, 40).forEach(e => sound(chain, e, 0)), 1)");
    run("(() => { const e = document.querySelectorAll('[data-edit]').find(e => e.dataset.edit === '0 level'); e.value = 40; dragStrip(e); return 1 })()");
    assert.equal(run('chain.strips.get(0).in.gain.value'), .5)
});

test('the meter reads silence as nothing and full scale as full', () => {
    const { run } = open();
    assert.deepEqual(run('[meterLevel(0), meterLevel(1), meterLevel(2)]'), [0, 1, 1]);
    const [soft, loud] = run('[meterLevel(.05), meterLevel(.5)]');
    assert.ok(soft > 0 && soft < loud && loud < 1)
});

test('sessions and links bring the strips back, and older ones open with a desk at rest', () => {
    const page = open(), { run, $ } = page;
    run("(rows[1].low = -4, rows[1].echo = 25, mixer(), $('bandPan1').value = 30, $('bandMute2').checked = true, refresh(), 1)");
    const session = run('projectState()'), link = run('shareLink()'), was = run('events()');
    const second = open();
    second.give('work', session);
    second.run('(openProject(work), 1)');
    assert.deepEqual(second.run('[rows[1].low, rows[1].echo]'), [-4, 25]);
    assert.deepEqual(second.run('events()'), was);
    const third = open('');
    third.run(`(applyState(SS.decodeSettings(${JSON.stringify(link.split('#s=')[1])})), 1)`);
    assert.deepEqual(third.run("[rows[1].low, rows[1].echo, $('bandPan1').value, $('bandMute2').checked]"), [-4, 25, '30', true]);
    // Before the desk.
    for (const r of session.rows) for (const k of ['low', 'high', 'echo', 'reverb']) delete r[k];
    for (const id of Object.keys(session.settings)) if (id.startsWith('band')) delete session.settings[id];
    $('bandMute0').checked = true;
    page.give('work', session);
    run('(openProject(work), 1)');
    assert.deepEqual(run("[rows[1].low, rows[1].echo, $('bandMute0').checked, +$('bandPan0').value]"), [0, 0, false, -23])
});

test('a session with a strip out of bounds is brought within them', () => {
    const { run, give } = open(), session = run('projectState()');
    Object.assign(session.rows[0], { low: 900, high: 'loud', echo: -5, reverb: 1e9 });
    give('work', session);
    run('(openProject(work), 1)');
    assert.deepEqual(run('[rows[0].low, rows[0].high, rows[0].echo, rows[0].reverb]'), [12, 0, 0, 100])
});

test('a link of a desk at rest stays as short as it was', () => {
    const { run } = open();
    run('(rows[0].level = 71, refresh(), 1)');
    assert.equal(run('collectState().mix[0].length'), 7)
});

test('undo takes a strip back', () => {
    const page = open(), { run, $ } = page;
    run('(startUndo(), 1)');
    setStrip(page, 0, 'reverb', 60);
    run('(remember(), 1)');
    assert.match($('undo').title, /Band mixer/);
    $('undo').onclick();
    assert.equal(run('rows[0].reverb'), 0)
});

test('Parameters in use lists what the strips do', () => {
    const page = open(), { run } = page;
    run("(rows[0].high = 3, rows[0].reverb = 20, $('bandEcho0').value = 15, $('bandSolo0').checked = false, refresh(), 1)");
    const used = JSON.stringify(run('usedParameters()'));
    assert.match(used, /high \+3 dB, reverb 20%/);
    assert.match(used, /"Chord echo":"15%"/)
});

test('the band plays on when every sequence is muted, and the desk, the editor and the exports agree', () => {
    const page = open(), { run, $ } = page,
        band = "events().filter(e => ['Harmony', 'Bass', 'Kit'].includes(e.src)).map(e => [e.src, e.i, e.p])",
        dimmed = "$('bandStrips').querySelectorAll('.strip').map(e => e.classList.contains('silent'))",
        was = run(band);
    $('hearNone').onclick();
    assert.deepEqual(sources(page), ['Bass', 'Harmony', 'Kit']);
    assert.deepEqual(run(band), was, 'the same chords, bass and drums as with the sequences');
    assert.deepEqual(run(dimmed), [false, false, false]);
    assert.equal($('forecastLine').textContent, 'Only the band plays');
    assert.match($('forecastPlay').textContent, /Only the band plays/);
    assert.deepEqual(run('partList()'), ['Harmony', 'Bass', 'Kit']);
    assert.deepEqual(run('scoreData().parts.map(p => p.name)').sort(), ['Bass', 'Harmony', 'Kit']);
    $('bandSolo2').checked = true;
    run('(refresh(), 1)');
    assert.deepEqual(sources(page), ['Kit']);
    assert.deepEqual(run(dimmed), [true, true, false]);
    assert.deepEqual(run('partList()'), ['Kit']);
    $('bandSolo2').checked = false;
    run("($('mode').value = 'Direct', refresh(), 1)");
    assert.deepEqual(sources(page), [], 'Direct has no band')
});

test('a single sequence can be muted to hear its band', () => {
    const page = open('?lib=7');
    setStrip(page, 0, 'mute', true);
    assert.deepEqual(sources(page), ['Bass', 'Harmony', 'Kit'])
});

test('with the sequences and the band muted the piece is silent, without errors', async () => {
    const page = open(), { run, $ } = page;
    for (const i of [0, 1, 2]) $('bandMute' + i).checked = true;
    $('hearNone').onclick();
    assert.deepEqual(run('events()'), []);
    assert.deepEqual(run('partList()'), []);
    assert.match($('forecastLine').textContent, /Nothing sounds/);
    run('void play()');
    await new Promise(setImmediate);
    assert.equal(run('playing'), true);
    run('(stop(), 1)');
    assert.equal(run('playing'), false)
});

test('without a tune to judge, the forecast says what does sound', () => {
    const page = open(), { run, $ } = page,
        line = () => $('forecastLine').textContent;
    run("rows.forEach(r => r.sound = 'Drums'); refresh(); 1");
    assert.match(line(), /^Only drums and the band play/);
    run("$('mode').value = 'Direct'; refresh(); 1");
    assert.match(line(), /^Only drums play/);
    run("rows.forEach(r => r.mute = true); $('refTone').value = [...$('refTone').options].at(-1).value; refresh(); 1");
    assert.ok(run('events().length') > 0);
    assert.match(line(), /^Only the reference tone plays/)
});
