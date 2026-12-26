// Help: the search, and the button that leads from a topic to its place in the Studio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStudio } from './helpers/studio.js';

const count = run => run('SS_DOCS.length');

test('the search looks through every topic', () => {
    const { run } = openStudio();
    assert.equal(run('SS_DOCS.filter(d => !d.index).length'), 0);
    const found = word => run(`($('manualSearch').value = '${word}', $('manualSearch').oninput(), Array.from($('manualNav').querySelectorAll('[data-id]')).map(b => +b.dataset.id))`);
    assert.ok(found('melody').includes(38));
    assert.ok(found('mixer').includes(8));
    assert.deepEqual(found('zzzz'), [])
});

test('every topic leads to a place that is there, in the section it names', () => {
    const { run } = openStudio({ url: '?lib=0' });
    for (let i = 0; i < count(run); i++) {
        const { title, tab, target, selector, destination } = run(`JSON.parse(JSON.stringify(SS_DOCS[${i}]))`);
        assert.ok(run(`!!$('${target}')`), title);
        assert.ok(run(`!!document.querySelector(${JSON.stringify(selector)})`), title + ': ' + selector);
        if (tab < 0) continue;
        assert.ok(run(`$('${target}').closest('#p${tab}') === $('p${tab}')`), title);
        if (tab !== 26) assert.equal(destination, run(`pages[${tab}]`), title)
    }
});

test('Help, tours and explanations use the names that are on the screen', () => {
    const old = /Band mixer|Research lab|Effects (&amp;|&) filters|Key (&amp;|&) harmony|Rhythm (&amp;|&) stops|(Listen|Sound|Protein|Music|Analyze) tab|Sequence card|Alignment tools|Moving notes/;
    for (const file of ['js/data/manual.js', 'js/data/tips.js', 'js/features/tour.js', 'studio.html', 'help.html', 'README.md', 'index.html', 'explore.html', 'js/features/views.js', 'js/studio/music.js', 'js/studio/effects.js'])
        assert.equal(readFileSync(new URL('../' + file, import.meta.url), 'utf8').match(old)?.[0], undefined, file)
});

test('the README lists the menu as it is', () => {
    const { run } = openStudio(),
        text = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const lines = run(`MENU.map(([word, , , list]) => [word, list.filter(i => i !== 29).map(i => pages[i] + (MUSIC_ONLY.includes(i) ? ' ¹' : SCIENCE_ONLY.includes(i) ? ' ²' : i === LISTEN ? ' ³' : i === 17 ? ' ⁴' : ''))])`);
    for (const [word, names] of lines) {
        const row = text.split('\n').find(l => l.startsWith('| **' + word + '**'));
        assert.equal(row.split('|')[2].replace(/ \([^)]*\)/g, '').trim(), names.join(', '), word)
    }
});
