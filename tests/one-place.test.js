// Every setting and every task of the Studio has one place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`),
    ids = run => run("document.querySelectorAll('[id]').map(e => e.id)");

test('Rows you hear is right under the letters, open, and outside the More fold', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        all = ids(run);
    assert.equal($('rowsBox').open, true);
    assert.ok(inside(run, 'aligncard', 'rowsBox') && !inside(run, 'moreBox', 'rowsBox'));
    assert.ok(all.indexOf('gridBox') < all.indexOf('rowsBox') && all.indexOf('rowsBox') < all.indexOf('glide'));
    assert.doesNotMatch(run("$('moreBox').querySelector('summary').textContent"), /rows you hear/i)
});

test('its heading counts the rows, also when it is folded away, and the fold is remembered', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    run('(toggleRow(0), 1)');
    assert.equal($('hearNow').textContent, '2 of 3');
    assert.equal(run("$('rowsBox').querySelector('summary').textContent"), 'Rows you hear 2 of 3');
    $('rowsBox').open = false;
    $('rowsBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('rowsBox').open, false)
});

test('the style is chosen in one menu, which says what each one is', () => {
    const { run, $ } = openStudio();
    assert.equal(run("document.querySelectorAll('[data-do]').filter(b => b.dataset.do.startsWith('preset ')).length"), 0);
    const texts = run("Array.from($('style').options, o => o.textContent)");
    assert.equal(texts.length, run('styles.length'));
    texts.forEach((t, i) => {
        const [name, , bpm] = run(`styles[${i}]`);
        assert.ok(t.startsWith(name) && t.includes(bpm + ' BPM'), t)
    });
    for (const word of ['calm', 'dance', 'jazz']) assert.ok(texts.some(t => t.toLowerCase().includes(word)), word);
    assert.deepEqual(run("Array.from($('style').options, o => o.value)"), run('styles.map(s => s[0])'), 'names in links and sessions stay');
    $('style').value = 'Night drive';
    $('style').onchange();
    assert.equal(run("val('beat')"), 'House')
});

test('the first panel under Sound is about key and harmony', () => {
    const { run } = openStudio({ url: '?tab=0' });
    assert.equal(run('pages[page]'), 'Key & harmony');
    for (const id of ['key', 'scale', 'oct', 'prog', 'form', 'sustain', 'space', 'density', 'seed']) assert.ok(inside(run, 'p0', id), id)
});

test('the tempo has one control, in Listen, for both views', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    assert.ok(inside(run, 'listenSetup', 'tempo') && inside(run, 'listenSetup', 'pace'));
    assert.equal(ids(run).includes('bpm'), false);
    assert.equal(run("(() => { for (let e = $('tempo'); e; e = e.parentElement) if (e.classList.contains('music-only')) return true; return false })()"), false);
    assert.equal($('tempo').type, 'number')
});

test('scores are saved in Export, and the live score leads there', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        all = ids(run);
    for (const id of ['sheetPdf', 'sheet', 'scoreMore', 'save']) assert.ok(!all.includes(id), id);
    assert.ok(inside(run, 'scoreBox', 'scoreSave'));
    $('scoreSave').click();
    assert.equal(run('pages[page]'), 'Export');
    for (const id of ['pdfScore', 'musicxml']) assert.ok(inside(run, 'p6', id), id)
});

test('MIDI in and MIDI out are side by side', () => {
    const { run } = openStudio();
    for (const id of ['midiIn', 'midiConnect', 'midiOut', 'midiOnly', 'midiStatus']) assert.ok(inside(run, 'alongBox', id), id)
});

test('palettes and orders are compared in a fold under Find the best notes, up to date while it is open', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        all = ids(run);
    assert.ok(!all.includes('comparePalettes') && !inside(run, 'forecastBox', 'paletteTable'));
    assert.ok(all.indexOf('schemes') < all.indexOf('paletteBox') && all.indexOf('paletteBox') < all.indexOf('forecastBox'));
    assert.equal($('paletteBox').open, false);
    run('(refresh(), 1)');
    assert.equal($('paletteTable').innerHTML, '', 'no work while it is closed');
    $('paletteBox').open = true;
    $('paletteBox').ontoggle();
    const inUse = () => run("$('paletteTable').querySelectorAll('tr').filter(r => r.textContent.includes('In use')).map(r => r.querySelector('td').textContent)[0]");
    assert.equal(inUse(), run("val('scale')"));
    run("($('scale').value = 'Whole tone', remap(), refresh(), 1)");
    assert.equal(inUse(), 'Whole tone')
});

test('Help has one door: the button at the top, with a small ? beside each part', () => {
    const { run } = openStudio();
    for (const view of ['music', 'science']) assert.ok(!run(`(setView('${view}'), Array.from($('tabs').children).map(b => b.textContent))`).includes('Guide'));
    const marks = run("document.querySelectorAll('.helpTopic').map(b => [b.textContent, b.getAttribute('aria-label')])");
    assert.ok(marks.length > 20);
    for (const [text, label] of marks) {
        assert.equal(text, '?');
        assert.match(label, /^Help for /)
    }
});

test('what the Guide said is a help topic, and an old link to it opens Help', () => {
    const { run, $ } = openStudio();
    const topic = run("SS_DOCS.find(t => t.title === 'Which mode answers which question')");
    for (const word of ['Want a song?', 'Want a faithful comparison?', 'Looking for variation?', '500,000 aligned cells']) assert.ok(topic.html.includes(word), word);
    assert.equal($('manual').open ?? false, false);
    const old = openStudio({ url: '?tab=7' });
    assert.equal(old.run('pages[page]'), 'Listen');
    assert.equal(old.$('manual').open, true)
});

test('every help topic leads to a place that exists', () => {
    const { run } = openStudio();
    assert.deepEqual(run("SS_DOCS.filter(t => !document.querySelector(t.selector)).map(t => t.title)"), []);
    assert.deepEqual(run("SS_DOCS.filter(t => t.tab === 7).map(t => t.title)"), [])
});

test('the folded map is one click away: its own fold in both views, with a button beside the live score', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page,
        all = ids(run);
    assert.ok(inside(run, 'aligncard', 'mapBox') && !inside(run, 'moreBox', 'mapBox'));
    assert.ok(all.indexOf('gridBox') < all.indexOf('mapBox') && all.indexOf('mapBox') < all.indexOf('moreBox'));
    assert.doesNotMatch(run("$('moreBox').querySelector('summary').textContent"), /folded map/i);
    assert.equal($('mapBox').open, false);
    assert.ok(inside(run, 'scoreBox', 'mapShow'));
    $('mapShow').onclick();
    assert.equal($('mapBox').open, true);
    assert.match($('mapView').textContent, /columns 1 to/, 'drawn at once, so that the page knows where to stop');
    $('mapBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('mapBox').open, true, 'the Studio remembers it')
});
