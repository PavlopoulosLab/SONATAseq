// What must hold so that a file, link or database reply cannot run code or freeze the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { openStudio, read } from './helpers/studio.js';

const pages = ['index.html', 'studio.html', 'explore.html', 'help.html'],
    root = new URL('../', import.meta.url),
    scripts = readdirSync(new URL('js/', root), { recursive: true }).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
    policy = page => /Content-Security-Policy" content="([^"]+)"/.exec(read(page))[1],
    rule = (page, name) => policy(page).split(';').map(x => x.trim()).find(x => x.startsWith(name + ' '));

test('no page allows inline scripts, and none is written', () => {
    for (const page of pages) {
        assert.doesNotMatch(rule(page, 'script-src') ?? rule(page, 'default-src'), /unsafe|\*|https?:|data:|blob:/, page);
        assert.doesNotMatch(read(page), /<script>|<script (?!src)|\son[a-z]+="|javascript:/i, page)
    }
    for (const file of scripts) assert.doesNotMatch(read(file), /[\s'"]on(click|change|input|load|error|key\w+|pointer\w+)=\\?["']|javascript:|\beval\(|new Function/, file)
});

test('pages cannot be given a style sheet from text, and links do not tell where the visitor came from', () => {
    for (const page of pages) {
        assert.equal(rule(page, 'style-src'), "style-src 'self'", page);
        assert.equal(rule(page, 'object-src'), "object-src 'none'", page);
        assert.match(read(page), /<meta name="referrer" content="no-referrer">/, page)
    }
});

test('only the Studio reaches other sites, and only the sequence and structure databases', () => {
    for (const page of pages.filter(p => p !== 'studio.html')) assert.equal(rule(page, 'connect-src'), undefined);
    const allowed = rule('studio.html', 'connect-src').match(/https:\/\/[^ ]+/g);
    assert.deepEqual(allowed, ['https://rest.uniprot.org', 'https://www.ebi.ac.uk', 'https://eutils.ncbi.nlm.nih.gov', 'https://rnacentral.org', 'https://rest.ensembl.org', 'https://files.rcsb.org', 'https://alphafold.ebi.ac.uk'])
});

test('every button built from text names an action that exists, and pressing it works', () => {
    const { run, $ } = openStudio({ url: '?demo=1&view=science' });
    run('for (let i = 0; i < 11; i++) tab(i)');
    const names = run("document.querySelectorAll('[data-do]').map(b => b.dataset.do.split(' ')[0])");
    assert.ok(names.length > 50);
    assert.deepEqual(names.filter(n => !run('Object.keys(ACTIONS)').includes(n)), []);
    run('tab(1)');
    run("document.querySelector('[data-do=\"tab 3\"]')?.click() ?? document.querySelectorAll('[data-do]').find(b => b.dataset.do === 'tab 3').click()");
    assert.equal(run('page'), 3);
    run("const pick0 = document.querySelectorAll('[data-do]').find(b => b.dataset.do === 'pick 0'); pick0.click()");
    assert.match($('dataLabel').textContent, /Alpha globins/)
});

test('mixer and note menus still change the sound', () => {
    const { run } = openStudio();
    run("const m = document.querySelectorAll('[data-edit]').find(e => e.dataset.edit === '1 sound'); m.value = 'Harp'; change(m)".replace('change(m)', "document.dispatchEvent({ type: 'change', target: m })"));
    assert.equal(run('rows[1].sound'), 'Harp');
    run("const n = document.querySelectorAll('[data-note]').find(e => e.dataset.note === 'A'); n.value = '60'; document.dispatchEvent({ type: 'change', target: n })");
    assert.equal(run('map.A'), 60)
});

test('text in exported tables cannot start a spreadsheet formula, and numbers stay numbers', () => {
    const { run, downloads } = openStudio();
    run(`csv('t', ['name'], [['=HYPERLINK("http://x")'], ['+1+1'], ['@SUM(A1)'], ['-2+3'], ['  =1'], [-4], ['-0.250'], ['-'], ['plain']])`);
    assert.deepEqual(downloads.at(-1).text.split('\r\n').slice(1), [`"'=HYPERLINK(""http://x"")"`, `"'+1+1"`, `"'@SUM(A1)"`, `"'-2+3"`, `"'  =1"`, '"-4"', '"-0.250"', '"-"', '"plain"'])
});

test('a session file cannot bring in markup or values outside the limits', () => {
    const { run, $ } = openStudio();
    const x = run('JSON.parse(sessionText())');
    x.label = '<img src=x onerror=alert(1)>'.repeat(50);
    Object.assign(x.rows[0], { octave: 99, level: -50, pan: 100, mute: '<b>', solo: 1 });
    x.settings.lo = 1e12;
    x.settings.seed = '<b>';
    run('openSession(' + JSON.stringify(JSON.stringify(x)) + ')');
    assert.deepEqual(run('[rows[0].octave, rows[0].level, rows[0].pan, rows[0].mute, rows[0].solo]'), [3, 0, 100, false, false]);
    assert.ok(run("num('lo')") <= 19999);
    assert.ok(run('label.length') <= 200);
    assert.equal(run("document.querySelectorAll('img').filter(i => i.attrs.src === 'x').length"), 0);
    x.map = { "A');alert(1);('": 60 };
    run('openSession(' + JSON.stringify(JSON.stringify(x)) + ')');
    assert.match($('notice').textContent, /could not be loaded/)
});

test('a very large session file is refused before it is read', async () => {
    const { run, $ } = openStudio();
    run("$('restore').onchange.call({ files: [{ size: 3e7, text() { throw Error('read') } }], value: '' })");
    assert.match($('notice').textContent, /20 MB/)
});

test('names from a file never become markup', () => {
    const { run } = openStudio();
    run("$('type').value = 'Protein'; load('>a<img src=x onerror=alert(1)>\"\\nACDEF\\n>b\\nACDEG', '<img src=x>'); for (let i = 0; i < 10; i++) tab(i); refresh(); showUsed()");
    assert.equal(run("document.querySelectorAll('img').filter(i => i.attrs.src === 'x').length"), 0)
});
