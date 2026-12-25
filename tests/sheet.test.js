// Written music: the MusicXML score, and the folding score and piano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/musicxml.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    make = (notes, more = {}) => SS.musicXml({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 8, perBar: 8, parts: [{ name: 'P', program: 0, drums: false, notes }], ...more }),
    all = (xml, tag) => [...xml.matchAll(new RegExp('<' + tag + '(?: [^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'))].map(m => m[1]),
    one = (xml, tag) => all(xml, tag)[0];

test('notes get their written length, and rests fill every bar', () => {
    const xml = make([{ at: 0, length: 1, p: 60 }, { at: 2, length: 2, p: 61 }]),
        notes = all(xml, 'note');
    assert.equal(all(xml, 'measure').length, 1);
    assert.deepEqual(notes.map(n => (n.includes('<rest/>') ? 'rest' : one(n, 'step') + (one(n, 'alter') ?? '') + one(n, 'octave')) + ' ' + one(n, 'type')), ['C4 eighth', 'rest eighth', 'C14 quarter', 'rest half']);
    const divisions = +one(xml, 'divisions');
    assert.equal(notes.reduce((s, n) => s + +one(n, 'duration'), 0), 4 * divisions)
});

test('every bar of every part is exactly full, in any meter and step', () => {
    for (const [beats, unit, perBar] of [[4, 4, 8], [3, 4, 6], [6, 8, 6], [7, 8, 7], [5, 4, 10], [4, 4, 12], [4, 4, 4], [4, 4, 2], [7, 8, 4], [12, 8, 24]]) {
        const notes = Array.from({ length: 40 }, (_, i) => ({ at: i * 2 % 50, length: 1 + i % 5, p: 40 + i })),
            xml = make(notes, { beats, unit, perBar, columns: 50 });
        for (const bar of all(xml, 'measure')) {
            const sum = all(bar, 'note').filter(n => !n.includes('<chord/>')).reduce((s, n) => s + +one(n, 'duration'), 0);
            assert.equal(sum, beats * 4 / unit * +(one(xml, 'divisions')), [beats, unit, perBar].join('/'))
        }
        assert.ok(all(xml, 'note').every(n => one(n, 'type')))
    }
});

test('a note over a bar line is tied, and notes together are a chord', () => {
    const xml = make([{ at: 6, length: 4, p: 64 }, { at: 6, length: 4, p: 67 }], { columns: 16 }),
        [first, second] = all(xml, 'measure').map(m => all(m, 'note').filter(n => n.includes('<pitch>')));
    assert.ok(first[1].includes('<chord/>'));
    assert.ok(first.every(n => n.includes('<tie type="start"/>') && n.includes('<tied type="start"/>')));
    assert.ok(second.every(n => n.includes('<tie type="stop"/>')))
});

test('thirds of a beat are written as triplets', () => {
    const xml = make([{ at: 0, length: 1, p: 60 }, { at: 1, length: 1, p: 62 }, { at: 2, length: 1, p: 64 }], { perBar: 12, columns: 12 });
    assert.equal(all(xml, 'time-modification').filter(t => one(t, 'actual-notes') === '3').length, 3)
});

test('low parts read in the bass clef, drums on a percussion staff, and names are escaped', () => {
    const xml = make([], { title: 'A & <b>', parts: [{ name: '<i>"x"', program: 32, notes: [{ at: 0, length: 1, p: 40 }] }, { name: 'Kit', drums: true, notes: [{ at: 0, length: 1, p: 36 }, { at: 0, length: 1, p: 42 }] }] });
    assert.ok(xml.includes('A &amp; &lt;b&gt;') && xml.includes('&lt;i&gt;&quot;x&quot;'));
    assert.deepEqual(all(xml, 'sign'), ['F', 'percussion']);
    assert.equal(all(xml, 'unpitched').length, 2);
    assert.ok(xml.includes('<midi-channel>10</midi-channel>') && xml.includes('<midi-program>33</midi-program>'))
});

test('flats are used in flat keys', () => {
    assert.match(make([{ at: 0, length: 1, p: 70 }], { flats: true }), /<step>B<\/step>\s*<alter>-1<\/alter>/);
    assert.match(make([{ at: 0, length: 1, p: 70 }]), /<step>A<\/step>\s*<alter>1<\/alter>/)
});

test('the Studio writes every sounding pitch into the score, one part per row and band player', () => {
    for (const url of ['?lib=0', '?lib=0&view=science', '?demo=6&style=5', '?lib=0&method=4', '?pair=ACTB%20DNA']) {
        const page = openStudio({ url });
        page.run('plan.length > 200 && (B = 199, refresh())');
        page.$('musicxml').click();
        const xml = page.downloads.at(-1).text,
            written = all(xml, 'note').filter(n => n.includes('<pitch>') && !n.includes('<tie type="stop"/>')).length,
            sounding = page.run("new Set(events().filter(e => e.sound !== 'Drums').map(e => [scorePart(e), e.i, e.p].join())).size");
        assert.equal(written, sounding, url)
    }
});

test('the live score and the piano fold away on their own, and stay that way', () => {
    const first = openStudio();
    for (const id of ['scoreBox', 'pianoBox']) assert.equal(first.$(id).open, true);
    first.$('pianoBox').open = false;
    first.$('pianoBox').ontoggle();
    const again = openStudio({ localStorage: first.localStorage });
    assert.equal(again.$('pianoBox').open, false);
    assert.equal(again.$('scoreBox').open, true)
});
