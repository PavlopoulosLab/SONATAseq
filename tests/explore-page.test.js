import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';
import { Storage } from './helpers/dom.js';
import { FakeAudio } from './helpers/audio.js';

const open = (options = {}) => {
    const page = openStudio({ file: 'explore.html', ...options }),
        { $ } = page,
        said = () => $('say').textContent.trim(),
        value = () => $('position').getAttribute('aria-valuetext');
    return {
        ...page, said, value,
        key: (k, extra = {}) => {
            let stopped = false;
            $('position').dispatchEvent({ type: 'keydown', key: k, target: $('position'), preventDefault: () => stopped = true, ...extra });
            return stopped
        },
        move: column => {
            $('position').value = column;
            $('position').dispatchEvent({ type: 'input' })
        },
        paste: text => {
            $('input').value = text;
            $('openText').click()
        }
    }
};
const three = '>Human\nACDEFGHIKLMNP\n>Mouse\nACDEFGHVKLMNP\n>Chick\nACDEFAHAKLMNP';

test('the page opens on an example, already summarized and described', () => {
    const { $, value } = open();
    assert.match($('title').textContent, /Alpha globins/);
    assert.match($('summary').textContent, /3 protein sequences, 142 columns/);
    assert.equal(value(), 'Column 1. M in all 3.');
    assert.equal($('position').max, '142');
    assert.equal($('readout').textContent, 'Column 1. M in all 3.')
});

test('moving the slider changes its spoken value and nothing else is announced', () => {
    const { move, value, said, $ } = open();
    const before = said();
    move(5);
    assert.equal(value(), 'Column 5. P, G, A.');
    assert.equal(said(), before);
    $('detail').value = 'Full';
    $('detail').dispatchEvent({ type: 'change' });
    assert.match(value(), /Reference position 5\. Conservation 33%/)
});

test('page keys move ten columns and stop at the ends', () => {
    const { key, value } = open();
    assert.ok(key('PageDown'));
    assert.match(value(), /^Column 11\./);
    key('PageUp');
    key('PageUp');
    assert.match(value(), /^Column 1\./)
});

test('jumps announce the place, and say so at the last one instead of starting over', () => {
    const { paste, key, said, value } = open();
    paste(three);
    key('c');
    assert.match(value(), /^Column 9\./, 'the region that starts here is not the next one');
    assert.equal(said(), 'Conserved region 2 of 2. Columns 9 to 13, 5 columns. K L M N P.');
    key('c');
    assert.match(value(), /^Column 9\./);
    assert.equal(said(), 'No later conserved region. The last one starts at column 9.');
    key('C', { shiftKey: true });
    assert.match(said(), /^Conserved region 1 of 2\. Columns 1 to 5/);
    key('g');
    assert.equal(said(), 'No gaps in this alignment.')
});

test('the same message twice still changes the page, so it is spoken twice', () => {
    const { key, $ } = open();
    key('w');
    const first = $('say').textContent;
    key('w');
    assert.notEqual($('say').textContent, first);
    assert.equal($('say').textContent.trim(), first.trim())
});

test('where am I gives position, region and progress', () => {
    const { paste, key, said, move } = open();
    paste(three);
    move(10);
    key('w');
    assert.equal(said(), 'Column 10 of 13, 77% of the way. L in all 3. Inside conserved region 2 of 2, columns 9 to 13.')
});

test('every sequence can be read at one column', () => {
    const { paste, key, said, move } = open();
    paste(three);
    move(6);
    key('r');
    assert.equal(said(), 'Column 6. Human: G. Mouse: G. Chick: A, differs from the reference.')
});

test('browser shortcuts and ordinary slider keys are left alone', () => {
    const { key } = open();
    assert.equal(key('c', { metaKey: true }), false);
    assert.equal(key('ArrowRight'), false);
    assert.equal(key('Tab'), false)
});

test('saving after a jump keeps the whole region, saving after a step keeps the column', () => {
    const { paste, key, move, $, run } = open();
    paste(three);
    key('c');
    key('s');
    move(8);
    key('s');
    assert.deepEqual(run('findings.map(f => [f.what, f.from, f.to])'), [['Conserved region', 8, 12], ['Column', 7, 7]]);
    assert.match($('findings').textContent, /Conserved region, columns 9 to 13/);
    assert.ok($('noFindings').hidden)
});

test('a mark and a save make a range, in either direction', () => {
    const { paste, key, move, run, said } = open();
    paste(three);
    move(9);
    key('m');
    assert.equal(said(), 'Range starts at column 9. Move to the other end and press S.');
    move(4);
    key('s');
    assert.deepEqual(run('findings.map(f => [f.what, f.from, f.to])'), [['Range', 3, 8]])
});

test('saving moves to the note, and Enter goes back to the slider', () => {
    const { key, $ } = open();
    key('s');
    const note = $('note1');
    assert.equal(note.tagName, 'INPUT');
    assert.match($('findings').querySelector('label').textContent, /Note for finding 1, column 1/);
    note.value = 'Start codon';
    note.dispatchEvent({ type: 'input', target: note });
    let stopped = false;
    note.dispatchEvent({ type: 'keydown', key: 'Enter', target: note, preventDefault: () => stopped = true });
    assert.ok(stopped)
});

test('the report and the table carry the note', async () => {
    const { key, $, run, downloads } = open();
    key('s');
    const note = $('note1');
    note.value = 'Start of the protein';
    note.dispatchEvent({ type: 'input', target: note });
    await $('saveReport').onclick();
    $('saveTable').click();
    assert.match(downloads[0].text, /1\. Column 1\n[\s\S]*Note: Start of the protein/);
    assert.match(downloads[1].text, /"Start of the protein"$/)
});

test('findings survive a refresh, with the alignment, the place and the settings', () => {
    const sessionStorage = new Storage(),
        first = open({ sessionStorage });
    first.paste(three);
    first.$('share').value = '0.7';
    first.$('share').dispatchEvent({ type: 'change' });
    first.move(7);
    first.key('s');
    first.fire('pagehide');
    const again = open({ sessionStorage });
    assert.equal(again.$('share').value, '0.7');
    assert.match(again.value(), /^Column 7\./);
    assert.equal(again.run('findings.length'), 1);
    assert.match(again.$('summary').textContent, /3 protein sequences, 13 columns/)
});

test('opening another alignment asks before it drops findings', () => {
    let asked = 0;
    const { key, paste, run } = open({ confirm: () => (asked++, false) });
    paste(three);
    assert.equal(asked, 0);
    key('s');
    paste('>a\nAAA\n>b\nAAA');
    assert.equal(asked, 1);
    assert.equal(run('findings.length'), 1);
    assert.equal(run('al.length'), 13)
});

test('a bad file is explained and changes nothing', () => {
    const { paste, said, run } = open();
    paste('>a\n12345');
    assert.match(said(), /Only letters, gaps and stops/);
    assert.equal(run('al.length'), 142)
});

test('an alignment comes over from the Studio with its reference and variants', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run('(demo(1), $("ref").value = "1", variants(), 1)');
    studio.fire('pagehide');
    const { run, $ } = open({ sessionStorage, url: '?from=studio' });
    assert.match($('title').textContent, /Variant walk/);
    assert.equal(run('al.reference'), 1);
    assert.equal(run('al.variants.length'), studio.run('hits.length'))
});

test('names from a file are shown as text, never as markup', () => {
    const { paste, $ } = open();
    paste('>a <img src=x>\nACDEF\n>b\nACDEF');
    assert.equal(document_images($), 0);
    assert.match($('textView').textContent, /a <img src=x>/)
});
const document_images = $ => ['reference', 'regions', 'findings', 'textView', 'summary'].reduce((n, id) => n + $(id).querySelectorAll('img').length, 0);

test('every control has a name, headings step by one, and ids are unique', () => {
    const { run } = open(),
        page = read('explore.html'),
        ids = [...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    const levels = [...page.matchAll(/<h(\d)/g)].map(m => +m[1]);
    levels.reduce((a, b) => (assert.ok(b - a <= 1), b));
    for (const [, tag, attrs] of page.matchAll(/<(input|select|textarea)([^>]*)>/g)) {
        const id = /id="([^"]+)"/.exec(attrs)?.[1];
        assert.ok(page.includes(`for="${id}"`) || new RegExp(`<label><input[^>]*id="${id}"`).test(page), tag + ' ' + id)
    }
    assert.ok(run('Object.keys(KEYS).length') > 8)
});

test('stopping the overview silences its reference tones and variant ticks too', () => {
    const { key, $, run, give, said } = open(),
        ctx = new FakeAudio(),
        voices = [];
    give('AudioContext', function() { return ctx });
    const make = ctx.createOscillator;
    ctx.createOscillator = () => {
        const o = make();
        o.start = at => voices.push({ o, at });
        return o
    };
    // A voice is heard when a way to the speakers passes no gain that was faded out for good.
    const reaches = n => n === ctx.destination || !(n.gain.steps.length === 1 && n.gain.steps[0][0] === 'target' && n.gain.steps[0][1] === 0) && n.to.some(reaches),
        due = () => voices.filter(v => v.at > ctx.currentTime && reaches(v.o)).length;
    $('seconds').value = '32';
    // The tone of the column where it stops is wanted, and is not counted here.
    $('stepSound').checked = false;
    run("al.columns[100].v = [{}]; 1");
    key('p');
    ctx.currentTime = 2;
    const ahead = due();
    assert.ok(ahead > 25, 'tones are still to come: ' + ahead);
    key('p');
    assert.match(said(), /^Stopped/);
    assert.equal(due(), 0, 'nothing of the stopped overview is left to hear');
    // A new overview is heard, and only that one.
    key('p');
    assert.ok(due() > ahead);
    const first = voices[0].o;
    first.onended();
    assert.equal($('play').textContent, 'Stop here', 'the end of the old one does not stop the new one')
});
