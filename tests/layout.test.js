import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`);

test('every way to choose a sequence is in the Sequence card', () => {
    const { run } = openStudio();
    for (const id of ['browse', 'open', 'variantsOpen', 'library', 'example', 'accession', 'homolog', 'importer', 'input', 'variantsBox', 'variants'])
        assert.ok(inside(run, 'hero', id), id)
});

test('one source is open at a time, and its button closes it again', () => {
    const { run, $ } = openStudio();
    const open = () => run("['library', 'importer', 'variantsBox'].filter(id => $(id).open)");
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

test('loading an example closes its source', () => {
    const { run, $ } = openStudio();
    $('browse').onclick();
    $('demo').onclick();
    assert.equal(run("$('library').open"), false);
    $('browse').onclick();
    run('(pick(1), 1)');
    assert.equal($('browse').getAttribute('aria-expanded'), 'false')
});

test('style, listening mode and the piano share the Listen panel', () => {
    const { run } = openStudio();
    for (const id of ['style', 'mode', 'recommend', 'instruments', 'easy', 'stage', 'keys']) assert.ok(inside(run, 'listen', id), id)
});

test('the sequences come first, then the tabs, then one panel', () => {
    const { run } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)"),
        places = ['hero', 'aligncard', 'tabs', 'panes', 'listen'].map(id => ids.indexOf(id));
    assert.deepEqual(places, [...places].sort((a, b) => a - b));
    assert.ok(ids.indexOf('gridBox') < ids.indexOf('viewerTools'), 'letters before their settings')
});

test('a musician sees the notes before the letters, whichever panel is open', () => {
    const { run } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)"),
        places = ['hero', 'score', 'aligncard', 'tabs'].map(id => ids.indexOf(id));
    assert.deepEqual(places, [...places].sort((a, b) => a - b));
    assert.ok(!inside(run, 'panes', 'score'));
    for (const i of run('VIEW_TABS.music')) assert.ok(run("(tab(" + i + "), globalThis.drawn = 0, surface = (real => (id, h) => (drawn += id === 'score', real(id, h)))(surface), drawScore(), drawn)") > 0, 'panel ' + i);
    assert.equal(run("(setView('science'), globalThis.drawn = 0, drawScore(), drawn)"), 0, 'scientists start with the sequences')
});

test('Help on the live score shows it to a scientist too', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[19] }), $('manualGo').onclick(), 1)");
    assert.equal(run('view'), 'music')
});

test('both views open on Listen, and a link can still open any other panel', () => {
    for (const [url, shown] of [['', 'Listen'], ['?lib=0&view=science', 'Listen'], ['?lib=0&view=science&tab=9', 'Compare'], ['?tab=0', 'Key & harmony']]) {
        const { run } = openStudio({ url });
        assert.equal(run('pages[page]'), shown, url);
        assert.deepEqual(run("pages.filter((_, i) => !$('p' + i).hidden)"), [shown], url)
    }
});

test('a panel chosen by its tab comes into view', () => {
    const { run } = openStudio(),
        top = y => run("(globalThis.went = null, scrollTo = p => went = p.top, scrollY = 100, innerHeight = 800, $('tabs').offsetHeight = 60, $('paneHead').getBoundingClientRect = () => ({ top: " + y + " }), ACTIONS.tab(5), went)");
    assert.equal(run("(ACTIONS.tab(4), page)"), 4);
    assert.equal(top(300), null, 'already in view');
    assert.equal(top(1500), 1540, 'below the window: scrolls to it, under the tabs');
    assert.equal(top(-900), -860, 'scrolled past its start')
});

test('only the library itself takes the page back to the top', () => {
    const { run, $ } = openStudio();
    run('(globalThis.jumps = 0, scrollTo = () => jumps++, 1)');
    run('(getStructures = () => {}, tab(10), 1)');
    $('shapeExample').onclick();
    assert.equal(run('jumps'), 0);
    assert.equal(run('page'), 10);
    $('browse').onclick();
    run('(pick(1), 1)');
    assert.equal(run('jumps'), 1)
});

test('the alignment tools are in labelled sets', () => {
    const { run } = openStudio();
    assert.deepEqual(run("document.querySelectorAll('#viewerTools [role=group]').map(g => g.getAttribute('aria-label'))"), ['Find', 'Look', 'Range', 'Send to']);
    for (const [set, ids] of Object.entries({ 0: ['jump', 'prev', 'next', 'motif', 'find'], 1: ['palette', 'letters', 'rowOrder', 'logo'], 2: ['from', 'to', 'region', 'entire'], 3: ['toExplorer', 'blast'] }))
        for (const id of ids) assert.ok(run("document.querySelectorAll('#viewerTools [role=group]')[" + set + "].all().some(e => e.id === '" + id + "')"), id)
});

test('extra tools are folded away at first, and stay open for those who use them', () => {
    const page = openStudio(),
        { $, run } = page;
    for (const id of ['toolsBox', 'paletteBox', 'forecastBox', 'mapBox']) assert.equal($(id).open, false, id);
    for (const id of ['motif', 'palette', 'from', 'blast']) assert.ok(inside(run, 'toolsBox', id), id);
    for (const id of ['zoom', 'enlarge', 'grid']) assert.ok(!inside(run, 'toolsBox', id), id);
    $('toolsBox').open = true;
    $('toolsBox').ontoggle();
    $('pianoBox').open = false;
    $('pianoBox').ontoggle();
    const again = openStudio({ localStorage: page.localStorage }).$;
    assert.deepEqual(['toolsBox', 'treeBox', 'pianoBox', 'scoreBox'].map(id => again(id).open), [true, false, false, true])
});

test('quick start is two ways to compare, for the scientist view', () => {
    const { run } = openStudio();
    assert.deepEqual(run("$('easy').querySelectorAll('button').map(b => b.textContent)"), ['Compare rows', 'Hear differences']);
    assert.ok(run("$('easy').classList.contains('science-only')"))
});

test('every tab and every panel button has an icon, and a tab has the color of its purpose', () => {
    const { run } = openStudio();
    for (const view of ['music', 'science']) {
        assert.deepEqual(run("(setView('" + view + "'), $('tabs').querySelectorAll('button').filter(b => !b.querySelector('svg') || !b.dataset.group).map(b => b.textContent))"), []);
        assert.deepEqual(run("(tab(5), $('sections').querySelectorAll('button').filter(b => !b.querySelector('svg')).map(b => b.textContent))"), [])
    }
});

test('Help opens the panel and the fold that hold its topic', () => {
    const { run, $ } = openStudio();
    for (const [i, box] of [[19, 'notes'], [27, 'forecastBox']]) {
        run("(tab(4), setView('music'), 1)");
        run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[" + i + "] }), $('manualGo').onclick(), 1)");
        assert.equal(run('pages[page]'), 'Listen', box)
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

test('there are four tabs for a musician and five for a scientist', () => {
    const { run } = openStudio();
    assert.deepEqual(names(run, 'tabs'), ['Listen', 'Sound', 'Analyze', 'Export']);
    run("(setView('science'), 1)");
    assert.deepEqual(names(run, 'tabs'), ['Listen', 'Analyze', 'Protein', 'Sound', 'Export'])
});

test('a tab that holds several panels names them above the open one', () => {
    const { run, $ } = openStudio(),
        open = title => run("(Array.from($('tabs').children).find(b => b.textContent === '" + title + "').click(), 1)");
    assert.equal($('sections').hidden, true, 'Listen is a single panel');
    open('Sound');
    assert.equal($('sections').hidden, false);
    assert.deepEqual(names(run, 'sections'), ['Key & harmony', 'Band mixer', 'Note editor', 'Rhythm & stops', 'Effects & filters', 'Note map']);
    assert.equal($('paneTitle').textContent, 'Sound');
    run("(setView('science'), 1)");
    open('Analyze');
    assert.deepEqual(names(run, 'sections'), ['Statistics', 'Repeats & melody', 'Compare', 'Research lab']);
    open('Protein');
    assert.deepEqual(names(run, 'sections'), ['Annotations', 'Structures'])
});

test('no panel is left without a tab, and none is in two', () => {
    // Number 7 was the Guide. It is kept so that the numbers in links and saved work stay the same.
    const { run } = openStudio(),
        all = run('pages.length - 1');
    for (const view of ['music', 'science']) assert.equal(run("new Set(VIEW_TABS." + view + ").size === VIEW_TABS." + view + ".length"), true, view);
    assert.equal(run('new Set([...VIEW_TABS.music, ...VIEW_TABS.science]).size'), all)
});

test('a tab comes back to the panel that was open in it', () => {
    const { run } = openStudio({ url: '?lib=0&view=science' }),
        open = title => run("(Array.from($('tabs').children).find(b => b.textContent === '" + title + "').click(), pages[page])");
    assert.equal(open('Analyze'), 'Statistics');
    run('(tabButtons[9].onclick?.(), tab(9), 1)');
    assert.equal(open('Listen'), 'Listen');
    assert.equal(open('Analyze'), 'Compare')
});

test('the open tab and the open panel stay marked after a change of view', () => {
    const { run } = openStudio(),
        marked = id => run("Array.from($('" + id + "').querySelectorAll('[aria-current]')).map(e => e.textContent)");
    run('(tab(3), 1)');
    assert.deepEqual([marked('tabs'), marked('sections')], [['Sound'], ['Effects & filters']]);
    run("(setView('science'), 1)");
    assert.deepEqual([marked('tabs'), marked('sections')], [['Sound'], ['Effects & filters']]);
    run('(tab(9), 1)');
    assert.deepEqual([marked('tabs'), marked('sections')], [['Analyze'], ['Compare']])
});

test('the overview button is in sight, and the rest is under one fold', () => {
    const { run, $ } = openStudio();
    assert.equal($('moreBox').open, false);
    assert.ok(!inside(run, 'moreBox', 'glide'));
    for (const id of ['glideList', 'treeBox', 'toolsBox']) assert.ok(inside(run, 'moreBox', id), id)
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

test('Play along comes before the piano, in a fold of its own', () => {
    const { run, $ } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)");
    assert.ok(ids.indexOf('alongBox') < ids.indexOf('pianoBox'));
    assert.equal($('alongBox').open, true);
    for (const id of ['takeRecord', 'midiIn', 'click', 'countIn', 'takeStatus']) assert.ok(inside(run, 'alongBox', id) && !inside(run, 'pianoBox', id), id)
});

test('the mixer and Rows you hear say that they are the same switches', () => {
    const { run, $ } = openStudio();
    assert.match(run("$('p1').textContent"), /Rows you hear/);
    assert.match(run("$('rowsBox').textContent"), /Band mixer/);
    $('rowsBox').open = false;
    run("(document.querySelectorAll('#p1 [data-do]').find(b => b.dataset.do === 'rows').click(), 1)");
    assert.equal($('rowsBox').open, true)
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

test('on small screens the file and help buttons sit in a menu that closes after use', () => {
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
    assert.ok(!$('menu').classList.contains('open'))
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

test('Variants is offered in the scientist view only, and leaves no open panel behind', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    assert.ok($('variantsOpen').classList.contains('science-only'));
    $('variantsOpen').onclick();
    assert.equal($('variantsBox').open, true);
    run("(setView('music'), 1)");
    assert.equal($('variantsBox').open, false);
    assert.equal($('variantsOpen').getAttribute('aria-expanded'), 'false')
});

test('changing to the musician view leaves the other sources as they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    $('browse').onclick();
    run("(setView('music'), 1)");
    assert.equal($('library').open, true)
});

test('help on variants leads a musician to the scientist view, where the button is', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    const topic = run("SS_DOCS.findIndex(t => t.target === 'variantsBox')");
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => +b.dataset.id === " + topic + ") }), $('manualGo').onclick(), 1)");
    assert.equal(run('view'), 'science');
    assert.equal($('variantsBox').open, true);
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
    assert.ok(inside(run, 'hearTools', 'ref'));
    assert.equal(run("document.querySelectorAll('select').filter(e => e.id === 'ref').length"), 1);
    assert.match($('ref').parentElement.textContent, /^Reference row/);
    assert.ok(!$('ref').parentElement.classList.contains('science-only'));
    $('ref').value = '1';
    $('ref').onchange();
    assert.equal(run("usedParameters().Sequence['Reference row']"), run('rows[1].name'));
    assert.match($('variantsBox').textContent, /Rows you hear/, 'the Variants panel says where it is')
});
