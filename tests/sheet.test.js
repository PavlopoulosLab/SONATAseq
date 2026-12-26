// Written music: the MusicXML score, and the folding score and piano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/musicxml.js';
import '../js/core/figures.js';
import '../js/core/engrave.js';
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

const planOf = (notes, more = {}) => SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 8, perBar: 8, parts: [{ name: 'P', drums: false, notes }], ...more }),
    scale = n => Array.from({ length: n }, (_, i) => ({ at: i, length: 1, p: 60 + i % 13 }));

test('the engraved pages hold every bar, inside the paper', () => {
    const score = SS.engrave(planOf(scale(800), { columns: 800 }));
    assert.ok(score.count > 1);
    for (let k = 0; k < score.count; k++) {
        const { width, height, items } = score.page(k);
        for (const [x, y] of items.flatMap(i => i.shape ?? i.points ?? [[i.x, i.y]])) assert.ok(x >= 0 && x <= width && y >= 0 && y <= height && Number.isFinite(x + y), [k, x, y].join(' '))
    }
    const spots = Array.from({ length: 800 }, (_, c) => score.place(c));
    for (let c = 1; c < 800; c++) {
        const [a, b] = [spots[c - 1], spots[c]];
        assert.ok(b.page > a.page || b.page === a.page && (b.y > a.y || b.y === a.y && b.x > a.x), 'column ' + c + ' comes after the one before')
    }
    assert.equal(spots.at(-1).page, score.count - 1)
});

test('accidentals are written once in a bar and taken back with a natural', () => {
    const signs = pitches => {
        const count = SS.engrave(planOf(pitches.map((p, at) => ({ at, length: 1, p })))).page(0).items.length;
        return count
    };
    assert.equal(signs([61, 61, 61, 61]) - signs([60, 60, 60, 60]), 4, 'one sharp, four strokes');
    assert.equal(signs([61, 60, 60, 60]) - signs([61, 61, 61, 61]), 4 + 0, 'one natural more')
});

test('the score view shows pages that follow the position, and can be turned by hand', () => {
    const { run, $, localStorage } = openStudio({ url: '?lib=0' });
    assert.equal($('sheetView').hidden, true);
    $('showSheet').click();
    assert.equal($('showSheet').getAttribute('aria-pressed'), 'true');
    assert.equal($('sheetView').hidden, false);
    assert.ok($('sheetPage').src.startsWith('data:image/svg+xml,'));
    assert.match($('pageNow').textContent, /^Page 1 of \d+$/);
    $('pageOn').click();
    assert.match($('pageNow').textContent, /^Page 2/);
    run('(seek(L - 1), 1)');
    assert.match($('pageNow').textContent, /^Page (\d+) of \1$/);
    assert.equal($('sheetCursor').hidden, false);
    assert.equal(openStudio({ localStorage }).$('sheetView').hidden, false);
    $('showMoving').click();
    assert.equal($('sheetView').hidden, true)
});

test('the score is saved as a PDF page by page, with progress, and can be stopped', async () => {
    const { run, $, downloads } = openStudio({ url: '?lib=0' }),
        seen = [];
    run('(globalThis.waiting = [], setTimeout = f => (waiting.push(f), 0), 1)');
    const tick = async () => {
        for (let i = 0; i < 60; i++) {
            seen.push($('engravingBar').value + '/' + $('engravingBar').max);
            run('(waiting.splice(0).forEach(f => f()), 1)');
            await new Promise(setImmediate)
        }
    };
    $('pdfScore').click();
    assert.equal($('engraving').hidden, false);
    await tick();
    const pages = run('engravedScore().count');
    assert.ok(new Set(seen).size >= pages);
    assert.equal($('engraving').hidden, true);
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].type, 'application/pdf');
    $('pdfScore').click();
    $('engravingStop').click();
    await tick();
    assert.equal(downloads.length, 1)
});

test('a PDF of several pages has a correct cross-reference table', () => {
    const score = SS.engrave(planOf(scale(800), { columns: 800 })),
        pdf = Buffer.from(SS.pdfFile('T', Array.from({ length: score.count }, (_, k) => SS.pdfPage(score.page(k))))).toString('latin1');
    assert.equal(+/\/Count (\d+)/.exec(pdf)[1], score.count);
    const table = pdf.slice(+/startxref\n(\d+)/.exec(pdf)[1]);
    [...table.matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(pdf.slice(+m[1]).startsWith(i + 1 + ' 0 obj')))
});

test('the tempo can be typed or chosen by name, and stays inside its limits', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        type = x => {
            $('tempo').value = x;
            $('tempo').onchange();
            return run("num('tempo')")
        };
    assert.equal(type('133'), 133);
    assert.equal($('pace').value, '');
    assert.equal(type('9999'), 320);
    assert.equal(type('1'), 40);
    assert.equal(type(''), 40);
    assert.equal($('tempo').value, '40');
    $('pace').value = '120';
    $('pace').onchange();
    assert.equal(run("num('tempo')"), 120);
    assert.equal($('tempo').value, '120');
    run("($('tempo').value = 90, refresh(), 1)");
    assert.equal($('pace').value, '90')
});

test('the sheet can be a dark or a light page, follows the app at first, and prints on white', async () => {
    const page = openStudio({ url: '?lib=7' }), { run, $, downloads } = page,
        picture = () => decodeURIComponent($('sheetPage').src.split(',').slice(1).join(',')),
        ground = () => /<rect width="100%" height="100%" fill="(#\w+)"/.exec(picture())[1].toLowerCase();
    run("document.documentElement.dataset.theme = 'dark'; 1");
    $('showSheet').click();
    assert.equal(ground(), '#0f1d33');
    assert.doesNotMatch(picture(), /="#(04121f|4a5d7c|ffffff)"/i, 'no dark ink on a dark page');
    $('sheetColor').value = 'Light page';
    $('sheetColor').onchange();
    assert.equal(ground(), '#ffffff');
    assert.match(picture(), /="#04121f"/);
    $('sheetColor').value = 'Same as the app';
    $('sheetColor').onchange();
    run("document.documentElement.dataset.theme = 'light'; document.dispatchEvent(new CustomEvent('themechange')); 1");
    assert.equal(ground(), '#ffffff');
    $('sheetColor').value = 'Dark page';
    $('sheetColor').onchange();
    assert.equal(ground(), '#0f1d33');
    assert.equal(openStudio({ url: '?lib=7', localStorage: page.localStorage }).$('sheetColor').value, 'Dark page', 'remembered');
    assert.doesNotMatch(run('sessionText()'), /sheetColor/);
    assert.deepEqual(run('engravedScore().page(0).items.map(i => i.fill).filter(Boolean)').filter(c => c === '#e6efff'), [], 'the PDF is made from the page as it was, in black ink')
});

test('every drum of the Note editor has its own place, name and head in sheet music', () => {
    const { run, $, downloads } = openStudio({ url: '?lib=0&tab=14' }),
        drums = run('SS.DRUM_NOTES');
    $('editPart').value = 'Kit';
    $('editPart').onchange();
    for (const i of [0, 1, 2]) $('bandMute' + i).checked = i < 2;
    run("($('hearNone').onclick(), $('editPart').value = 'Kit', 1)");
    const midi = () => run("[...midiBytes()].join()"),
        cues = [49, 52, 53];
    run('(' + JSON.stringify(cues) + '.forEach((p, i) => addNote(i + 1, p)), 1)');
    assert.deepEqual(run('events().filter(e => e.hand).map(e => e.p)'), cues);
    for (const p of cues) assert.ok(midi().includes('153,' + p + ','), 'MIDI drum ' + p);
    $('musicxml').click();
    const xml = downloads.at(-1).text,
        ids = [...xml.matchAll(/<score-instrument id="([^"]+)"><instrument-name>([^<]+)/g)].map(m => [m[1], m[2]]),
        notes = all(xml, 'note').filter(n => n.includes('<unpitched>')),
        of = p => notes.find(n => n.includes('-I' + p + '"/>'));
    for (const n of notes) assert.ok(ids.some(([id]) => id === /<instrument id="([^"]+)"/.exec(n)[1]), 'an instrument that is listed');
    assert.deepEqual(cues.map(p => ids.find(([id]) => id.endsWith('-I' + p))?.[1]), ['Crash cymbal', 'Chinese cymbal', 'Ride bell']);
    assert.deepEqual(cues.map(p => [one(of(p), 'display-step') + one(of(p), 'display-octave'), one(of(p), 'notehead')]), [['A5', 'x'], ['B5', 'x'], ['F5', 'x']]);
    for (const p of cues) assert.ok(xml.includes(`-I${p}"><midi-channel>10</midi-channel><midi-unpitched>${p + 1}<`));
    // No two drums share a place and a head, so that they can be told apart.
    const plan = SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: drums.length, perBar: 16, parts: [{ name: 'Kit', drums: true, notes: drums.map(([p], at) => ({ at, length: 1, p })) }] }),
        places = plan.parts[0].measures.flat().filter(m => m.chord).map(m => m.chord[0]);
    assert.deepEqual(places.map(n => n.p), drums.map(d => d[0]));
    assert.equal(new Set(places.filter(n => ![42, 46].includes(n.p)).map(n => n.drum[0] + n.drum[1] + n.drum[3])).size, drums.length - 2)
});

test('the drawn sheet shows a crash above the staff with a cross, not a snare', () => {
    const drawn = p => {
            const { items } = SS.engrave(SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 4, perBar: 4, parts: [{ name: 'Kit', drums: true, notes: [{ at: 0, length: 1, p }] }] })).page(0),
                // The two strokes of a cross are the only slanting lines.
                cross = items.filter(i => i.points?.length === 2 && i.points[0][0] !== i.points[1][0] && i.points[0][1] !== i.points[1][1]),
                staff = Math.min(...items.filter(i => i.points && i.points[0][1] === i.points[1][1] && i.points[1][0] - i.points[0][0] > 300).map(i => i.points[0][1]));
            return { strokes: cross.length, above: cross.length ? staff - (cross[0].points[0][1] + cross[0].points[1][1]) / 2 : null }
        },
        [snare, crash, china, bell] = [38, 49, 52, 53].map(drawn);
    assert.equal(snare.strokes, 0);
    assert.deepEqual([crash.strokes, china.strokes, bell.strokes], [2, 2, 2]);
    assert.ok(china.above > crash.above && crash.above > 0);
    assert.ok(Math.abs(bell.above) < 1e-9, 'on the top line')
});

test('the sheet music expands to the whole window, and Escape, another view or a menu word brings the rest back', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page, big = () => run("document.body.classList.contains('bigView')");
    $('showSheet').click();
    $('sheetWhole').click();
    assert.deepEqual([big(), $('sheetWhole').getAttribute('aria-pressed'), $('sheetWhole').textContent], [true, 'true', 'Back to normal']);
    page.fire('keydown', { key: 'Escape', target: $('sheetWhole'), preventDefault() {}, stopImmediatePropagation() {} });
    assert.deepEqual([big(), $('sheetWhole').getAttribute('aria-pressed'), $('sheetWhole').textContent], [false, 'false', 'Expand']);
    $('sheetWhole').click();
    $('showMoving').click();
    assert.equal(big(), false, 'the score has no button to leave it');
    $('showSheet').click();
    $('sheetWhole').click();
    run('(ACTIONS.open(1), 1)');
    assert.equal(big(), false, 'a button that leads to a section shows it')
});

test('the sheet music can be made larger and smaller, within limits, and is found as it was left', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    $('showSheet').click();
    $('pageOn').click();
    assert.equal($('sheetSize').textContent, '100%');
    $('sheetLarger').click();
    assert.equal($('sheetSize').textContent, '125%');
    assert.match($('pageNow').textContent, /^Page 2/, 'a page turned by hand stays');
    assert.equal(openStudio({ localStorage: page.localStorage }).$('sheetSize').textContent, '125%');
    for (let i = 0; i < 9; i++) $('sheetLarger').click();
    assert.deepEqual([$('sheetSize').textContent, $('sheetLarger').disabled], ['300%', true]);
    for (let i = 0; i < 9; i++) $('sheetSmaller').click();
    assert.deepEqual([$('sheetSize').textContent, $('sheetSmaller').disabled, $('sheetLarger').disabled], ['50%', true, false])
});
