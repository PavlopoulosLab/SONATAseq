import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { openStudio, read } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`);

test('one source is open at a time, and its button closes it again', () => {
    const { run, $ } = openStudio();
    const open = () => run("['library', 'importer'].filter(id => $(id).open)");
    assert.deepEqual(open(), []);
    $('browse').onclick();
    assert.deepEqual(open(), ['library']);
    $('open').onclick();
    assert.deepEqual(open(), ['importer']);
    assert.equal($('open').getAttribute('aria-expanded'), 'true');
    assert.equal($('browse').getAttribute('aria-expanded'), 'false');
    $('open').onclick();
    assert.deepEqual(open(), [])
});

test('an example leaves the library open, so that the next one is a press away', () => {
    const { run, $ } = openStudio();
    $('browse').onclick();
    run('(pick(1), 1)');
    assert.equal($('library').open, true);
    assert.equal($('browse').getAttribute('aria-expanded'), 'true')
});

test('Help on the live score shows it, whatever stood in its place', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    assert.equal($('notes').hidden, true);
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[19] }), $('manualGo').onclick(), 1)");
    assert.equal($('notes').hidden, false);
    assert.equal(run('view'), 'music', 'only the musician has the score')
});

test('range, search and what is shown are in labelled sets', () => {
    const { run } = openStudio();
    assert.deepEqual(run("document.querySelectorAll('#p17 [role=group]').map(g => g.getAttribute('aria-label'))"), ['Range', 'Jump', 'Find', 'Show']);
    for (const [set, ids] of Object.entries({ 0: ['from', 'to', 'region', 'entire'], 1: ['jump', 'prev', 'next'], 2: ['motif', 'find'], 3: ['letters'] }))
        for (const id of ids) assert.ok(run("document.querySelectorAll('#p17 [role=group]')[" + set + "].all().some(e => e.id === '" + id + "')"), id)
});

test('what few people need is folded away at first, and stays open for those who use it', () => {
    const page = openStudio(), { $ } = page;
    for (const id of ['alongBox', 'paletteBox', 'forecastBox', 'freqBox', 'columnsBox']) assert.equal($(id).open, false, id);
    $('alongBox').open = true;
    $('alongBox').ontoggle();
    const again = openStudio({ localStorage: page.localStorage }).$;
    assert.deepEqual(['alongBox', 'freqBox'].map(id => again(id).open), [true, false])
});

test('a menu word comes back to the section that was open in it', () => {
    const { run } = openStudio({ url: '?lib=0&view=science' }),
        open = title => run("(Array.from($('tabs').children).find(b => b.textContent === '" + title + "').click(), pages[page])");
    assert.equal(open('Analyze'), 'Statistics');
    run('(tab(9), 1)');
    assert.equal(open('Sound'), 'Style and tempo');
    assert.equal(open('Analyze'), 'Compare two sequences')
});

test('the menu word and the heading of the panel stay marked after a change of view', () => {
    const { run, $ } = openStudio(),
        marked = () => [run("Array.from($('tabs').querySelectorAll('[aria-current]')).map(e => e.textContent)"), $('paneTitle').textContent];
    run('(tab(3), 1)');
    assert.deepEqual(marked(), [['Sound'], 'Sound']);
    run("(setView('science'), 1)");
    assert.deepEqual(marked(), [['Sound'], 'Sound']);
    run('(tab(9), 1)');
    assert.deepEqual(marked(), [['Analyze'], 'Analyze'])
});

test('a change of view keeps the menu word, also when the open section belongs to one view only', () => {
    const { run } = openStudio({ url: '?lib=0&view=science&tab=9' });
    run("(setView('music'), 1)");
    assert.deepEqual([run("$('paneTitle').textContent"), run('pages[page]')], ['Analyze', 'Repeats and melody']);
    run("(setView('science'), 1)");
    assert.equal(run('pages[page]'), 'Repeats and melody')
});

test('a section that only one view has brings that view with it', () => {
    for (const [from, i, to] of [['music', 9, 'science'], ['science', 14, 'music'], ['science', 1, 'science']]) {
        const { run, $ } = openStudio({ url: '?lib=0&view=' + from });
        run(`(tab(${i}), 1)`);
        assert.equal(run('view'), to);
        assert.equal(run('page'), i);
        assert.equal(run(`partOf(${i}).hidden || $('p${i}').hidden`), false)
    }
});

test('both views open on the listening mode, and a link can still open any other panel', () => {
    for (const [url, shown] of [['', 'Style and tempo'], ['?lib=0&view=science', 'Style and tempo'], ['?lib=0&view=science&tab=9', 'Compare two sequences'], ['?tab=0', 'Key and harmony']]) {
        const { run } = openStudio({ url });
        assert.equal(run('pages[page]'), shown, url);
        assert.deepEqual(run("pages.filter((_, i) => $('p' + i) && !$('p' + i).hidden)"), [shown], url)
    }
});

test('quick start is two ways to compare, for the scientist view', () => {
    const { run } = openStudio();
    assert.deepEqual(run("$('easy').querySelectorAll('button').map(b => b.textContent)"), ['Compare rows', 'Hear differences']);
    assert.ok(run("$('easy').classList.contains('science-only')"))
});

test('every word of the menu has an icon and the color of its purpose', () => {
    const { run } = openStudio();
    for (const view of ['music', 'science']) {
        assert.deepEqual(run("(setView('" + view + "'), $('tabs').querySelectorAll('button').filter(b => !b.querySelector('svg') || !b.dataset.group).map(b => b.textContent))"), []);
    }
});

test('Help opens the panel and the fold that hold its topic', () => {
    const { run, $ } = openStudio();
    for (const [i, box] of [[27, 'forecastBox']]) {
        run("(tab(4), setView('music'), 1)");
        run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[" + i + "] }), $('manualGo').onclick(), 1)");
        assert.equal(run('pages[page]'), 'Find the best notes', box)
    }
    assert.equal($('forecastBox').open, true)
});

test('no text in the Studio is set smaller than 13 pixels, and running text is 15 or more', () => {
    const css = read('css/studio.css'),
        sizes = [...css.matchAll(/font(?:-size)?:[^;]*?\b(\d+)px/g)].map(m => +m[1]);
    assert.ok(Math.min(...sizes) >= 13, String(Math.min(...sizes)));
    assert.match(css, /^body \{[^}]*font-size: 16px/m);
    assert.match(css, /^small, \.hint, p, label \{[^}]*font-size: 15px/m)
});

const names = (run, id) => run("Array.from($('" + id + "').children).filter(e => !e.hidden).map(e => e.textContent)");

test('no panel is left without a tab, and none is in two', () => {
    // Number 7 was the Guide. It is kept so that the numbers in links and saved work stay the same.
    const { run } = openStudio(),
        all = run('pages.length - 1');
    for (const view of ['music', 'science']) assert.equal(run("new Set(VIEW_TABS." + view + ").size === VIEW_TABS." + view + ".length"), true, view);
    assert.equal(run('new Set([...VIEW_TABS.music, ...VIEW_TABS.science]).size'), all)
});

test('codon settings are beside the listening mode, only while it reads codons', () => {
    const { run, $ } = openStudio({ url: '?lib=2' });
    for (const id of ['frame', 'frameStop', 'frameVoices']) assert.ok(inside(run, 'listenSetup', id), id);
    assert.equal($('codonSettings').hidden, true);
    run("($('mode').value = 'Codons', $('mode').onchange(), 1)");
    assert.equal($('codonSettings').hidden, false);
    run("($('mode').value = 'Direct', $('mode').onchange(), 1)");
    assert.equal($('codonSettings').hidden, true)
});

test('the mixer and Rows you hear say that they are the same switches', () => {
    const { run, $ } = openStudio();
    assert.match(run("$('p1').textContent"), /Rows you hear/);
    assert.match(run("$('rowsBox').textContent"), /Mixer/);
    run("(document.querySelectorAll('#p1 [data-do]').find(b => b.dataset.do === 'rows').click(), 1)");
    assert.equal(run('pages[page]'), 'Rows you hear')
});

test('in Science a column of five letters is five notes, each on the instrument of its row', () => {
    const { run } = openStudio();
    run("(setView('science'), $('mode').value = 'Direct', $('mode').onchange(), $('type').value = 'Protein', load('>a\\nA\\n>b\\nR\\n>c\\nN\\n>d\\nD\\n>e\\nC', 'five'), rows.forEach((r, i) => r.sound = ['Piano', 'Violin', 'Flute', 'Harp', 'Bells'][i]), refresh(), 1)");
    const notes = run('events().map(e => [e.sound, e.p])');
    assert.deepEqual(notes.map(n => n[0]), ['Piano', 'Violin', 'Flute', 'Harp', 'Bells']);
    assert.equal(new Set(notes.map(n => n[1])).size, 5);
    run("(load(Array.from({ length: 64 }, (_, i) => '>r' + i + '\\nA').join('\\n'), 'most'), 1)");
    assert.equal(run('events().length'), 64)
});

test('no two elements share an id', () => {
    const { run } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)");
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [])
});

test('the file and help buttons sit in a menu that closes after use, but not after a tick in it', () => {
    const studio = openStudio(),
        { $ } = studio,
        inside = $('menu').querySelectorAll('[id]').map(e => e.id);
    for (const id of ['restore', 'project', 'share', 'helpLaunch']) assert.ok(inside.includes(id), id);
    for (const id of ['undo', 'redo']) assert.ok(!inside.includes(id), id);
    $('menuOpen').click();
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'true');
    assert.ok($('menu').classList.contains('open'));
    studio.run("document.dispatchEvent({ type: 'click', target: $('share') })");
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'false');
    $('menuOpen').click();
    studio.fire('keydown', { key: 'Escape', code: 'Escape', target: { tagName: 'BODY' }, preventDefault() {} });
    assert.ok(!$('menu').classList.contains('open'));
    $('menuOpen').click();
    studio.run("document.dispatchEvent({ type: 'click', target: $('keepWork') })");
    assert.ok($('menu').classList.contains('open'), 'its note is read there')
});

test('swiping the alignment moves along it, and stays inside the range', () => {
    const studio = openStudio();
    studio.run('(pick(0), seek(50), 1)');
    const swipe = (from, to, pointerType = 'touch') => {
        const g = studio.$('grid');
        g.dispatchEvent({ type: 'pointerdown', pointerType, clientX: from });
        g.dispatchEvent({ type: 'pointermove', pointerType, clientX: to });
        g.dispatchEvent({ type: 'pointerup', pointerType, clientX: to })
    };
    swipe(300, 300 - 22 * 5);
    assert.equal(studio.run('pos'), 55);
    swipe(100, 5000);
    assert.equal(studio.run('pos'), 0);
    swipe(300, 100, 'mouse');
    assert.equal(studio.run('pos'), 0)
});

test('the long column table is folded until it is opened, and stays as it was left', () => {
    const page = openStudio({ url: '?lib=0&view=science&tab=4' });
    assert.equal(page.$('columnsBox').open, false);
    assert.match(page.$('columns').textContent, /First 500 selected sites/, 'the table is still there');
    page.$('columnsBox').open = true;
    page.$('columnsBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('columnsBox').open, true)
});

test('counts that only a biologist reads are kept for the scientist view', () => {
    const { run } = openStudio({ url: '?lib=0' });
    const names = only => run(`[...$('stats').querySelectorAll('.stat')].filter(x => x.classList.contains('science-only') === ${only}).map(x => x.querySelector('small').textContent)`);
    assert.deepEqual(names(false), ['Sequences', 'Columns']);
    assert.deepEqual(names(true), ['Conserved', 'Variable', 'Missing', 'SNV sites'])
});

test('changing to the musician view leaves the other sources as they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    $('browse').onclick();
    run("(setView('music'), 1)");
    assert.equal($('library').open, true)
});

test('help on variants leads a musician to the scientist view, where they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    const topic = run("SS_DOCS.findIndex(t => t.target === 'p19')");
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => +b.dataset.id === " + topic + ") }), $('manualGo').onclick(), 1)");
    assert.equal(run('view'), 'science');
    assert.equal($('p19').hidden, false);
    assert.match(run('SS_DOCS[' + topic + '].html'), /BioMedical Scientist/)
});

test('the letter table is folded until it is opened, and stays as it was left', () => {
    const page = openStudio({ url: '?lib=0&view=science&tab=4' });
    assert.equal(page.$('freqBox').open, false);
    assert.match(page.$('freq').textContent, /Letter.*Share/, 'the table is still there');
    page.$('freqBox').open = true;
    page.$('freqBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('freqBox').open, true)
});

test('the reference row is chosen beside the rows you hear, in both views and in one place', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.ok(inside(run, 'p16', 'ref'));
    assert.equal(run("document.querySelectorAll('select').filter(e => e.id === 'ref').length"), 1);
    assert.match($('ref').parentElement.textContent, /^Reference row/);
    assert.ok(!$('ref').parentElement.classList.contains('science-only'));
    $('ref').value = '1';
    $('ref').onchange();
    assert.equal(run("usedParameters().Sequence['Reference row']"), run('rows[1].name'));
    assert.match($('p19').textContent, /Rows you hear/, 'the Variants panel says where it is')
});

test('every color and size that a style asks for is defined, or has a value of its own to fall back on', () => {
    const root = new URL('../', import.meta.url),
        text = f => readFileSync(new URL(f, root), 'utf8'),
        code = ['js/features', 'js/studio', 'js'].flatMap(d => readdirSync(new URL(d + '/', root)).filter(f => f.endsWith('.js')).map(f => text(d + '/' + f))).join('\n'),
        css = readdirSync(new URL('css/', root)).map(f => text('css/' + f)).join('\n'),
        // The structure viewer puts the names of its two together while it runs.
        known = new Set(['--shape-low', '--shape-high'].concat(Array.from((css + code).matchAll(/(--[a-z0-9-]+)['"]?\s*[:,]/g), m => m[1]))),
        asked = Array.from((css + code).matchAll(/var\((--[a-z0-9-]+)\)/g), m => m[1]);
    assert.ok(asked.length > 50);
    assert.deepEqual([...new Set(asked.filter(x => !known.has(x)))], [])
});
