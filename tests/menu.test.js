// The frame of the Studio: one menu, the same in both views, what you look at in the middle, and one panel of sections.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`),
    menu = run => run("Array.from($('tabs').children).map(b => b.textContent)"),
    sections = run => run("Array.from($('panes').children).filter(e => !e.hidden && !e.classList.contains('none')).map(e => e.querySelector('button').textContent)"),
    open = run => run("pages.filter((_, i) => $('p' + i) && !$('p' + i).hidden)"),
    choose = (run, title) => run("(Array.from($('tabs').children).find(b => b.textContent === '" + title + "').click(), 1)");

const WHERE = {
    Sequences: { both: ['Open sequences', 'Rows you hear', 'Range and search', 'Conserved stretches and tree'], science: ['Variants'] },
    Analyze: { both: ['Repeats and melody', 'Protein structures'], science: ['Statistics', 'Compare two sequences', 'Protein annotations', 'Find regions', 'Molecular properties', 'Listening studies'] },
    Export: { both: ['Sound and video', 'Figures', 'Tables and sequences'], music: ['Sheet music and MIDI'] }
};

test('the menu has the same five words in the same order in both views', () => {
    const { run } = openStudio({ url: '?lib=0' }), five = ['Sequences', 'Sound', 'Notes', 'Analyze', 'Export'];
    assert.deepEqual(menu(run), five);
    run("(setView('science'), 1)");
    assert.deepEqual(menu(run), five)
});

test('each word lists its sections, with one of them open', () => {
    const { run } = openStudio({ url: '?lib=0' });
    for (const [word, { both, science = [], music = [] }] of Object.entries(WHERE)) {
        run("(setView('music'), 1)");
        choose(run, word);
        assert.deepEqual(sections(run).toSorted(), [...both, ...music].toSorted(), word);
        assert.equal(open(run).length, 1);
        run("(setView('science'), 1)");
        choose(run, word);
        assert.deepEqual(sections(run).toSorted(), [...both, ...science].toSorted(), word + ' for a scientist')
    }
    run("(setView('music'), 1)");
    choose(run, 'Sound');
    assert.deepEqual(sections(run), ['Style and tempo', 'Key and harmony', 'Rhythm and rests', 'Mixer', 'Effects']);
    choose(run, 'Notes');
    assert.deepEqual(sections(run), ['Find the best notes', 'Note map', 'Note editor', 'From a tune to a sequence', 'Which notes sound']);
    run("(setView('science'), 1)");
    choose(run, 'Sound');
    assert.deepEqual(sections(run), ['Listening mode and tempo', 'Mixer', 'Effects']);
    choose(run, 'Notes');
    assert.deepEqual(sections(run), ['Find the best notes', 'Note map', 'Letter groups', 'Which notes sound'])
});

test('a section heading says whether it is open, and opening one closes the other', () => {
    const { run } = openStudio({ url: '?lib=0' }),
        state = () => run("Array.from($('panes').children).filter(e => !e.hidden).map(e => e.querySelector('button').getAttribute('aria-expanded'))");
    assert.deepEqual(state(), ['true', 'false', 'false', 'false', 'false']);
    run("(tabButtons[1].click(), 1)");
    assert.deepEqual(state(), ['false', 'false', 'false', 'true', 'false']);
    assert.deepEqual(open(run), ['Mixer']);
    assert.equal(run("tabButtons[1].getAttribute('aria-controls')"), 'p1')
});

test('the page itself never moves when something is chosen, only the panel does', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run("(globalThis.moves = 0, scrollTo = () => moves++, 1)");
    for (const word of menu(run)) choose(run, word);
    run('(pick(1), 1)');
    assert.equal(run('moves'), 0)
});

test('the score and the letters are outside the panel, whichever section is open', () => {
    const { run } = openStudio({ url: '?lib=0' });
    for (const id of ['dataLabel', 'score', 'sheetView', 'grid', 'overview', 'place', 'zoom', 'palette', 'logo', 'enlarge']) assert.ok(inside(run, 'screen', id) && !inside(run, 'panel', id), id);
    for (const id of ['play', 'stop', 'glide', 'seek', 'volume', 'loop', 'pianoOpen', 'keys', 'takeRecord']) assert.ok(inside(run, 'bar', id), id)
});

test('a musician starts with the score and a scientist with the alignment, and each keeps what was chosen', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        shown = () => ['showMoving', 'showSheet', 'showRows'].find(id => $(id).getAttribute('aria-pressed') === 'true');
    assert.equal(shown(), 'showMoving');
    assert.equal($('notes').hidden, false);
    run("(setView('science'), 1)");
    assert.equal(shown(), 'showRows');
    assert.equal($('notes').hidden, true);
    $('showMoving').click();
    assert.equal($('notes').hidden, false);
    assert.ok(run("(globalThis.drawn = 0, surface = (real => (id, h) => (drawn += id === 'score', real(id, h)))(surface), drawScore(), drawn)") > 0, 'a scientist can see the score too');
    run("(setView('music'), 1)");
    $('showRows').click();
    run("(setView('science'), 1)");
    assert.equal(shown(), 'showMoving');
    run("(setView('music'), 1)");
    assert.equal(shown(), 'showRows')
});

test('the piano is a drawer above the play bar, closed at first and remembered', () => {
    const page = openStudio({ url: '?lib=0' }), { $ } = page;
    assert.equal($('piano').hidden, true);
    assert.equal($('pianoOpen').getAttribute('aria-expanded'), 'false');
    $('pianoOpen').click();
    assert.equal($('piano').hidden, false);
    assert.equal($('pianoOpen').getAttribute('aria-expanded'), 'true');
    assert.equal(openStudio({ localStorage: page.localStorage }).$('piano').hidden, false)
});

test('the preview says while it plays that it is not the music', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.equal($('glideNote').hidden, true);
    run('(gliding = {}, showGlide(), 1)');
    assert.equal($('glideNote').hidden, false);
    assert.match($('glideNote').textContent, /preview, not the music/i);
    run('(gliding = null, showGlide(), 1)');
    assert.equal($('glideNote').hidden, true)
});

test('every old panel number still opens the section with what was in it', () => {
    const held = { 0: 'key', 1: 'mixer', 2: 'beat', 3: 'spectrum', 4: 'fft', 5: 'map', 6: 'wav', 8: 'methods', 9: 'p9', 10: 'shapeGet', 11: 'mode', 12: 'p12', 13: 'selfMap', 14: 'editor' };
    for (const [i, id] of Object.entries(held)) {
        const { run } = openStudio({ url: '?lib=0&tab=' + i });
        assert.equal(run('page'), +i);
        assert.ok(inside(run, 'p' + i, id), id);
        assert.equal(run("$('p" + i + "').hidden"), false)
    }
});

test('what one old panel held now has sections of its own', () => {
    const { run } = openStudio();
    for (const [title, ids] of Object.entries({
        'Open sequences': ['browse', 'open', 'byId', 'tourOpen', 'blast', 'library', 'importer'], 'Rows you hear': ['hearList', 'ref'], 'Range and search': ['from', 'to', 'jump', 'motif', 'letters'],
        'Conserved stretches and tree': ['glideList', 'treeHear', 'branch'], Variants: ['variants', 'vcf', 'origin'], 'Findings from the Explorer': ['foundList'],
        'Find the best notes': ['findNotes', 'forecast', 'paletteTable'], 'From a tune to a sequence': ['tuneMake'], 'Letter groups': ['groupSet'], 'Which notes sound': ['rare', 'common', 'site', 'consLoud', 'lcMode'],
        'Find regions': ['findRegions'], 'Molecular properties': ['methods'], 'Listening studies': ['beginStudy', 'kitPerson'],
        'Sound and video': ['wav', 'stems', 'video'], 'Sheet music and MIDI': ['pdfScore', 'musicxml', 'midi'], Figures: ['figSave', 'gramSave'], 'Tables and sequences': ['colcsv', 'fftCsv', 'events', 'fastasave']
    })) for (const id of ids) assert.ok(inside(run, 'p' + run('pages.indexOf(' + JSON.stringify(title) + ')'), id), id + ' in ' + title)
});

test('findings from the Explorer have a section only while there are some', () => {
    const { run } = openStudio({ url: '?lib=0' });
    choose(run, 'Sequences');
    assert.ok(!sections(run).includes('Findings from the Explorer'));
    run("(sessionStorage.setItem('ss-from-explore', JSON.stringify({ text: raw, findings: [{ from: 3, note: 'Look here' }] })), refresh(), 1)");
    assert.ok(sections(run).includes('Findings from the Explorer'))
});

test('the panel can be made wider and back', () => {
    const { run, $ } = openStudio();
    $('widen').click();
    assert.equal($('widen').getAttribute('aria-pressed'), 'true');
    assert.equal(run("document.body.classList.contains('wide')"), true);
    $('widen').click();
    assert.equal(run("document.body.classList.contains('wide')"), false)
});

test('a strip of the mixer keeps its lesser controls folded, and stays open while you work on it', () => {
    const { run } = openStudio({ url: '?lib=0&tab=1' }),
        strip = i => `Array.from($('p1').querySelectorAll('[data-strip]')).find(e => e.dataset.strip === '${i}')`,
        fold = i => run(`[${strip(i)}.querySelector('.more').getAttribute('aria-expanded'), ${strip(i)}.classList.contains('open')]`),
        press = i => run(`(${strip(i)}.querySelector('.more').click(), 1)`);
    assert.deepEqual(fold(0), ['false', false]);
    assert.equal(run(strip(0) + ".querySelector('.extra').querySelector('input').dataset.edit"), '0 pan');
    press(0);
    press('band1');
    assert.deepEqual(fold(0), ['true', true]);
    run('(mixer(), 1)');
    assert.deepEqual(fold(0), ['true', true]);
    assert.deepEqual(fold(1), ['false', false]);
    assert.deepEqual(fold('band1'), ['true', true]);
    press(0);
    assert.deepEqual(fold(0), ['false', false])
});

test('on a phone the piano takes the place of the panel, and the menu brings the panel back', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run('(globalThis.innerWidth = 390, 1)');
    $('pianoOpen').click();
    assert.equal(run("document.body.classList.contains('playing-along')"), true);
    choose(run, 'Sound');
    assert.equal($('piano').hidden, true);
    assert.equal(run("document.body.classList.contains('playing-along')"), false);
    run('(globalThis.innerWidth = 1200, 1)');
    $('pianoOpen').click();
    choose(run, 'Notes');
    assert.equal($('piano').hidden, false, 'there is room for both on a computer')
});

test('the menu folds down to its icons and back, and is found as it was left', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page,
        slim = p => p.run("document.body.classList.contains('slim')");
    assert.deepEqual([slim(page), $('slim').getAttribute('aria-expanded')], [false, 'true']);
    $('slim').click();
    assert.deepEqual([slim(page), $('slim').getAttribute('aria-expanded')], [true, 'false']);
    assert.deepEqual(menu(run), ['Sequences', 'Sound', 'Notes', 'Analyze', 'Export'], 'the names stay for a screen reader');
    assert.equal(slim(openStudio({ localStorage: page.localStorage })), true);
    $('slim').click();
    assert.equal(slim(page), false)
});

test('the panel folds away with its button or a second press on the menu word, and any choice brings it back', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        state = () => [run("document.body.classList.contains('folded')"), run("Array.from($('tabs').children).map(b => b.getAttribute('aria-expanded')).indexOf('true')")];
    assert.deepEqual(state(), [false, 1]);
    $('foldPanel').click();
    assert.deepEqual(state(), [true, -1]);
    choose(run, 'Sound');
    assert.deepEqual(state(), [false, 1]);
    choose(run, 'Sound');
    assert.deepEqual(state(), [true, -1]);
    choose(run, 'Notes');
    assert.deepEqual(state(), [false, 2]);
    $('foldPanel').click();
    run('(ACTIONS.open(1), 1)');
    assert.deepEqual(state(), [false, 1], 'a button that leads to a section');
    $('foldPanel').click();
    run('(startTour(1), 1)');
    assert.deepEqual(state(), [false, 1], 'a tour shows what it talks about')
});

test('a second press on the heading of an open section folds it', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), ['Mixer']);
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), []);
    assert.equal(run("tabButtons[1].getAttribute('aria-expanded')"), 'false');
    run('(window.onresize(), redraw(), 1)');
    assert.deepEqual(open(run), [], 'a new size does not open it again');
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), ['Mixer']);
    run('(tabButtons[1].click(), ACTIONS.open(1), 1)');
    assert.deepEqual(open(run), ['Mixer'], 'a button that leads there opens it')
});

test('sheet music belongs to the musician, and a scientist who had it open gets the alignment', () => {
    const before = openStudio({ url: '?view=music' });
    before.$('showSheet').click();
    before.run("setView('science')");
    assert.equal(before.$('showSheet').hidden, true);
    assert.equal(before.$('sheetView').hidden, true);
    before.run("setView('music')");
    assert.equal(before.$('showSheet').hidden, false);
    assert.equal(before.$('sheetView').hidden, false, 'the musician finds it as it was left');
    // The browser may remember the choice from an earlier version.
    const later = openStudio({ url: '?view=science', localStorage: { 'ss-frame': '{"science":"sheet"}' } });
    assert.equal(later.run('document.body.dataset.show'), 'rows')
});
