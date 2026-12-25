// Share links and their QR codes, the way to the Explorer, and the parameters panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import '../js/core/share.js';
import '../js/core/qr.js';
import { openStudio, read } from './helpers/studio.js';

const SS = globalThis.SS,
    sound = page => page.run('[label, val("mode"), val("style"), map, rows, A, B, view, Object.fromEntries(SHARED.map(id => [id, $(id).type === "checkbox" ? $(id).checked : val(id)])), events().length]'),
    link = page => page.run('shareLink()'),
    openLink = (url, options) => openStudio({ ...options, url: url.slice(url.indexOf('#')) });

test('a link for an untouched example is short, and brings back exactly what was shared', () => {
    for (const url of ['?lib=0', '?demo=6', '?lib=0&style=7', '?lib=1&view=science', '?pair=ACTB%20DNA', '?lib=0&method=4']) {
        const first = openStudio({ url });
        assert.ok(link(first).length < 330, url + ' ' + link(first).length);
        assert.deepEqual(sound(openLink(link(first))), sound(first), url)
    }
});

test('every change travels, also into a page where other settings were changed', () => {
    const first = openStudio({ url: '?lib=0&view=science' });
    first.run("$('tempo').value = 131; $('mapBy').value = 'Water affinity'; remap(); map.K = 77; rows[1].sound = 'Violin'; rows[2].mute = true; $('palette').value = 'Zappo'; $('from').value = 5; $('to').value = 60; range(); 1");
    const second = openStudio({ url: '?demo=4' });
    second.run("$('swing').value = 80; $('human').value = 30; $('logo').checked = true; $('sound0').value = 'Harp'; refresh(); applyState(SS.decodeSettings(" + JSON.stringify(link(first).split('#s=')[1]) + "))");
    assert.deepEqual(sound(second), sound(first))
});

test('links made before they were shortened still open', () => {
    const first = openStudio({ url: '?lib=1&style=5' }),
        old = '#s=' + first.run('SS.encodeSettings(collectState())');
    assert.deepEqual(sound(openStudio({ url: old })), sound(first))
});

test('a link never carries sequences, names or variants', () => {
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>SECRETNAME\\nMKVLA', 'SECRETTITLE'); $('variants').value = 'SECRETVARIANT'; $('motif').value = 'SECRETMOTIF'; refresh(); 1");
    assert.doesNotMatch(page.run('JSON.stringify(SS.decodeSettings(shareLink().split("#s=")[1]))'), /SECRET|MKVLA/)
});

test('sharing opens a window with the link and its code, and says when the address is only local', () => {
    const page = openStudio({ url: '?lib=0' });
    page.$('share').click();
    assert.equal(page.$('shareBox').open, true);
    assert.equal(page.$('shareLink').value, link(page));
    assert.match(page.$('shareCarries').textContent, /example/);
    assert.match(page.$('shareLocal').textContent, /only on this computer/);
    assert.equal(page.$('shareLocal').hidden, false);
    assert.equal(page.$('qrBox').hidden, false)
});

test('QR codes have the standard shape at every size', () => {
    for (const n of [1, 17, 100, 500, 1200, 2300]) {
        const code = SS.qr('a'.repeat(n)),
            size = code.length;
        assert.equal((size - 17) % 4, 0);
        assert.ok(code.every(row => row.length === size && row.every(x => typeof x === 'boolean')));
        for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]])
            for (let i = 0; i < 7; i++) assert.ok(code[y][x + i] && code[y + 6][x + i] && code[y + i][x] && code[y + i][x + 6] && code[y + 3][x + 3]);
        for (let i = 8; i < size - 8; i++) assert.equal(code[6][i], i % 2 === 0);
        assert.equal(code[size - 8][8], true)
    }
    assert.equal(SS.qr('a'.repeat(3000)), null)
});

test('the Studio always shows a way to the Explorer', () => {
    const header = /<header[\s\S]*?<\/header>/.exec(read('studio.html'))[0];
    assert.match(header, /<a [^>]*href="explore\.html\?from=studio"[^>]*>Explorer<\/a>/)
});

test('the parameters panel starts folded and pushes the page up instead of covering it', () => {
    const page = openStudio();
    page.run('showUsed()');
    assert.equal(page.$('used').hidden, false);
    assert.equal(page.$('used').open, false);
    assert.doesNotMatch(/#used \{[^}]*\}/.exec(read('css/studio.css'))[0], /absolute|fixed/)
});
