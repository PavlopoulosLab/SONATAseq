import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { openStudio, read } from './helpers/studio.js';

function core() {
    const context = {};
    vm.createContext(context);
    vm.runInContext(read('js/core/tune.js'), context);
    return code => JSON.parse(vm.runInContext('JSON.stringify(' + code + ')', context))
}

function themeFor(stored) {
    const root = { dataset: {} },
        clicks = [],
        bar = {},
        store = { ...stored };
    vm.runInNewContext(read('js/theme.js'), {
        document: { documentElement: root, querySelector: () => ({ setAttribute: (_, v) => bar.color = v }), dispatchEvent() {}, addEventListener: (type, f) => clicks.push(f) },
        localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
        CustomEvent: class {}
    });
    return { root, store, bar, toggle: () => clicks.forEach(f => f({ target: { closest: () => ({}) } })) }
}

test('the theme is dark until the visitor picks light, and the pick is kept', () => {
    const { root, store, toggle } = themeFor({});
    assert.equal(root.dataset.theme, 'dark');
    toggle();
    assert.equal(root.dataset.theme, 'light');
    assert.equal(themeFor(store).root.dataset.theme, 'light');
    toggle();
    assert.equal(root.dataset.theme, 'dark')
});

test('every page is dark before any script runs', () => {
    for (const page of ['index.html', 'studio.html', 'explore.html', 'help.html']) assert.match(read(page), /<html lang="en" data-theme="dark">/)
});

test("a phone's browser bar takes the page background of each theme", () => {
    const css = read('css/theme.css'),
        [light, dark] = [...css.matchAll(/--bg: (#\w+);/g)].map(m => m[1]),
        { bar, toggle } = themeFor({});
    assert.equal(bar.color, dark);
    toggle();
    assert.equal(bar.color, light)
});

test('a name becomes amino acids, and letters without one rest', () => {
    const run = core();
    const notes = run("SS.tune(SS.letters('José B.'), 'protein')");
    assert.deepEqual(notes.map(n => n.letter), ['J', 'O', 'S', 'E', 'B']);
    assert.deepEqual(notes.map(n => n.name), [null, null, 'serine', 'glutamic acid', null]);
    assert.deepEqual(notes.map(n => n.pitch === null), [true, true, false, false, true]);
    assert.equal(run("SS.letters('Γιώργος 123')"), '')
});

test('water-loving residues sound higher, and each base has its own pitch', () => {
    const run = core(),
        pitch = x => run(`SS.tune('${x}', 'protein')[0].pitch`);
    assert.ok(pitch('F') < pitch('G') && pitch('G') < pitch('R'));
    assert.equal(new Set(run("SS.tune('ACGT', 'dna')").map(n => n.pitch)).size, 4)
});

test('the front page plays the same sequences as the library', () => {
    const run = core(),
        { run: studio } = openStudio();
    for (const [key, i] of [['insulin', 7], ['hemoglobin', 1], ['mitochondrion', 2], ['glow', 10], ['silk', 12], ['telomere', 17], ['micro', 23]])
        assert.equal(run(`SS.SONGS.${key}.sequence`), studio(`(pick(${i}), rows[0].seq.replace(/-/g, ''))`), key)
});

test('every studio link on the front page opens what it names', () => {
    const page = read('index.html'),
        links = [...page.matchAll(/href="(studio\.html\?[^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
    assert.ok(links.filter(l => l.includes('style=')).length === 15);
    for (const link of links.filter(l => l.includes('style='))) {
        const { run } = openStudio({ url: link.replace('studio.html', '') }),
            i = Number(new URLSearchParams(link.split('?')[1]).get('style'));
        assert.equal(run("val('style')"), run(`styles[${i}][0]`));
        assert.ok(page.includes(run(`esc(styles[${i}][0])`)), link)
    }
});
