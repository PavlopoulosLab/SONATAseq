// The sound forecast: in key, harmony and melody, calculated before anything plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/forecast.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    line = (pitches, part = 'a', more = {}) => pitches.map((p, i) => ({ at: i, l: 1, p, v: 1, part, ...more })),
    ODE = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62],
    random = n => { let s = 7; return Array.from({ length: n }, () => 48 + Math.floor((s = s * 16807 % 2147483647) / 2147483647 * 25)) };

test('fifths are more consonant than thirds, thirds than tritones, and semitones least, in any octave', () => {
    const [half, whole, third, tritone, fifth] = [1, 2, 4, 6, 7].map(d => SS.consonance(60, 60 + d));
    assert.ok(fifth > third && third > tritone && tritone > whole && whole > half);
    assert.equal(SS.consonance(60, 61), SS.consonance(72, 61));
    assert.equal(SS.consonance(48, 64), SS.consonance(60, 64))
});

test('a known tune over its chords scores high, and random notes score low', () => {
    const tune = SS.forecast([...line(ODE, 'tune'), ...line(ODE.map(p => p - 12), 'low'), ...line(ODE.map(() => 55), 'g')]),
        noise = SS.forecast([...line(random(300), 'a'), ...line(random(600).slice(300), 'b')]);
    assert.equal(tune.inKey, 1);
    assert.ok(tune.score >= 90, 'tune ' + tune.score);
    assert.ok(noise.score <= 10, 'noise ' + noise.score)
});

test('off notes are counted, and the letters that cause them are named', () => {
    const notes = line([60, 62, 64, 65, 67, 69, 71, 72, 60, 66]);
    notes.at(-1).letter = 'W';
    const f = SS.forecast(notes);
    assert.ok(Math.abs(f.inKey - .9) < 1e-9);
    assert.deepEqual(f.off, [{ letter: 'W', pitch: 6, share: .1 }])
});

test('notes that clash lower the harmony, and one voice alone has none', () => {
    const with_ = d => SS.forecast([...line(ODE, 'a'), ...line(ODE.map(p => p + d), 'b')]).levels.harmony;
    assert.equal(with_(1), 0);
    assert.ok(with_(4) > .3 && with_(7) === 1 && with_(12) === 1);
    assert.equal(SS.forecast([...line(ODE, 'a'), ...line(ODE.map(p => p + 1), 'b')]).clash, 1);
    assert.equal(SS.forecast(line(ODE)).harmony, null)
});

test('small moves make a melody, wide leaps break it', () => {
    assert.ok(SS.forecast(line(ODE)).melody > .95);
    assert.ok(SS.forecast(line([48, 72, 47, 71, 49, 73])).melody < .05);
    assert.equal(SS.forecast([]), null)
});

test('the Studio shows the forecast in both views and follows the note map', async () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science&mode=Direct' }),
        shown = () => +/>(\d+)</.exec($('forecast').innerHTML)[1],
        before = shown();
    assert.match($('forecast').textContent, /In key/);
    assert.doesNotMatch($('forecast').textContent, /from before/, 'loading is not a change');
    await null;
    run("($('scale').value = 'Chromatic', remap(), refresh(), 1)");
    assert.ok(shown() < before, before + ' then ' + shown());
    assert.match($('forecastMap').textContent, /down \d+/)
});

test('the forecast is one line until it is opened', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.equal($('forecastBox').tagName, 'DETAILS');
    assert.equal($('forecastBox').open, false);
    const score = />(\d+)</.exec($('forecast').innerHTML)[1];
    assert.match($('forecastLine').textContent, new RegExp('^' + score + ' (Smooth|Mostly smooth|Edgy|Rough).*In key \\d+.*Harmony \\d+.*Melody \\d+'));
    run("(rows.forEach(r => r.mute = true), $('back0').value = $('back1').value = $('back2').value = 0, refresh(), 1)");
    assert.equal(run("SS.forecast(forecastNotes()) === null"), $('forecastLine').textContent === 'Nothing sounds')
});

test('comparing palettes leaves the sound as it was', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run("(map.A = 61, refresh(), 1)");
    const before = run('[map, events(), A, B, val("scale"), val("mapBy")]');
    $('paletteBox').open = true;
    $('paletteBox').ontoggle();
    assert.deepEqual(run('[map, events(), A, B, val("scale"), val("mapBy")]'), before);
    assert.ok($('paletteTable').innerHTML.includes('Major pentatonic'));
    run("(usePalette('scale', 'Whole tone'), 1)");
    assert.equal(run("val('scale')"), 'Whole tone')
});

test('Play first shows the scores, plays on confirmation, and can be told not to ask', () => {
    const page = openStudio({ url: '?lib=0' }),
        { run, $ } = page;
    run('(globalThis.plays = 0, play = async () => { plays++; playing = true }, 1)');
    $('play').click();
    assert.equal($('playBox').open, true);
    assert.equal(run('plays'), 0);
    assert.match($('forecastPlay').textContent, /In key.*Harmony.*Melody/);
    assert.match($('playWhat').textContent, /^Alpha globins.*Island sunset, arranged, 53 seconds\.$/);
    $('playNot').click();
    assert.equal(run('plays'), 0);
    $('play').click();
    $('playNow').click();
    assert.equal($('playBox').open, false);
    assert.equal(run('plays'), 1);
    run('(playing = false, 1)');
    $('askFirst').checked = false;
    $('askFirst').onchange();
    $('play').click();
    assert.equal($('playBox').open, false);
    assert.equal(run('plays'), 2);
    assert.equal(openStudio({ localStorage: page.localStorage }).$('askFirst2').checked, false)
});

test('a long opening of the band alone does not hide the tune that follows', () => {
    const { run, $ } = openStudio();
    run("$('type').value = 'DNA'; load('>a\\n' + '-'.repeat(3000) + 'ACGT'.repeat(50) + '\\n>b\\n' + 'A'.repeat(3000) + 'ACGA'.repeat(50), 'x'); setView('music'); $('mode').value = 'Arranged'; rows[0].sound = 'Piano'; rows[1].sound = 'Drums'; refresh(); 1");
    assert.ok(run("events().some(e => e.src === 'Row 1' && e.sound === 'Piano')"));
    assert.doesNotMatch($('forecastLine').textContent, /^Only|Nothing/)
});
