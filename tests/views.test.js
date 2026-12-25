import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const sources = "[...new Set(events().map(e => e.src.split(' ')[0]))]";
const letters = 'rows.reduce((n, r) => n + [...r.seq].filter(x => !gap(x)).length, 0)';
// Every letter of every row sounds once, on its mapped note, exactly on its column.
const faithful = run => {
    assert.deepEqual(run(sources), ['Row']);
    assert.equal(run('events().length'), run(letters));
    assert.ok(run('events().every(e => e.p === map[rows[+e.src.slice(4) - 1].seq[e.i]] && Math.abs(e.at - e.i * timing().dt) < 1e-9)'))
};

test('both views open on the arranged music', () => {
    for (const url of ['?lib=0', '?lib=0&view=science', '?lib=0&view=science&tab=9']) {
        const { run, $ } = openStudio({ url });
        assert.equal($('mode').value, 'Arranged', url);
        assert.ok(run(sources).includes('Harmony'), url)
    }
    const { run, $ } = openStudio();
    const before = run('events()');
    run("setView('science')");
    assert.equal($('mode').value, 'Arranged');
    assert.deepEqual(run('events()'), before)
});

test('choosing Direct in Science gives the data itself: no band, swing, rests or timing variation', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    const arranged = run('events()');
    $('mode').value = 'Direct';
    $('mode').onchange();
    faithful(run);
    run('pick(1)');
    assert.equal($('mode').value, 'Arranged', 'new data starts arranged');
    run('pick(0)');
    $('mode').value = 'Differences';
    $('mode').onchange();
    $('mode').value = 'Arranged';
    $('mode').onchange();
    assert.deepEqual(run('events()'), arranged, 'the arrangement comes back')
});

test('a link can ask for Direct', () => {
    faithful(openStudio({ url: '?demo=1&view=science&tab=4&mode=Direct' }).run)
});

test('going back to Music restores the arrangement exactly', () => {
    const { run, $ } = openStudio();
    run("preset(2); $('human').value = 20; $('stops').value = '3, 9-11'; refresh()");
    const before = run('events()');
    run("setView('science')");
    $('mode').value = 'Direct';
    $('mode').onchange();
    assert.notDeepEqual(run('events()'), before);
    run("setView('music')");
    assert.deepEqual(run('events()'), before);
    assert.equal($('mode').value, 'Arranged')
});

test('an example loaded in Science still has its arrangement waiting in Music', () => {
    const expected = openStudio();
    expected.run('pick(0)');
    const { run } = openStudio();
    run("setView('science'); pick(0); setView('music')");
    assert.deepEqual(run('events()'), expected.run('events()'))
});

test('Science keeps its own listening choice while the same data stays loaded', () => {
    const { run, $ } = openStudio();
    run("pick(0); chooseBio(4); setView('music')");
    assert.equal($('mode').value, 'Arranged');
    run("setView('science')");
    assert.equal($('mode').value, 'V · Simultaneous rows');
    run("setView('music'); pick(2); setView('science')");
    assert.equal($('mode').value, 'Arranged')
});

test('choosing a research mapping from Music moves to Science and leaves the arrangement alone', () => {
    const { run, $ } = openStudio();
    run('pick(0)');
    const before = run('events()');
    $('mode').value = 'I · Hydrophobicity';
    $('mode').onchange();
    assert.equal(run('view'), 'science');
    assert.equal($('mode').value, 'I · Hydrophobicity');
    run("setView('music')");
    assert.deepEqual(run('events()'), before)
});

test('the page says what each listening mode is, and where to hear the data', () => {
    const { run, $ } = openStudio();
    run("setView('science')");
    assert.match($('soundNote').textContent, /generated.*Direct/);
    $('mode').value = 'Direct';
    $('mode').onchange();
    assert.match($('soundNote').textContent, /letter plays/i)
});

test('a share link reproduces the sound of the view it was made in', () => {
    for (const setup of ["pick(0); setView('science'); chooseBio(1)", 'pick(1); preset(4)', "demo(1); setView('science'); $('mode').value = 'Differences'; refresh()"]) {
        const sender = openStudio();
        sender.run(setup);
        const hash = '#s=' + sender.run('SS.encodeSettings(collectState())'),
            receiver = openStudio({ url: hash });
        assert.equal(receiver.run('view'), sender.run('view'));
        assert.deepEqual(receiver.run('events()'), sender.run('events()'), setup)
    }
});

test('a project reopens in the view it was saved in, with both sounds', async () => {
    const sender = openStudio();
    sender.run("pick(0); $('swing').value = 40; refresh()");
    const music = sender.run('events()');
    sender.run("setView('science'); chooseBio(4)");
    const science = sender.run('events()');
    sender.$('project').click();
    const receiver = openStudio();
    await receiver.$('restore').onchange.call({ files: [{ text: async () => sender.downloads.at(-1).text }], value: '' });
    assert.equal(receiver.run('view'), 'science');
    assert.deepEqual(receiver.run('events()'), science);
    receiver.run("setView('music')");
    assert.deepEqual(receiver.run('events()'), music)
});

test('an older project file without a view opens with its recorded sound', async () => {
    const sender = openStudio();
    sender.run('pick(0); preset(2)');
    sender.$('project').click();
    const { view, sounds, ...old } = JSON.parse(sender.downloads.at(-1).text);
    const receiver = openStudio();
    receiver.run("setView('science')");
    await receiver.$('restore').onchange.call({ files: [{ text: async () => JSON.stringify(old) }], value: '' });
    assert.deepEqual(receiver.run('events()'), sender.run('events()'))
});

test('every panel card with a help topic has its Help button', () => {
    const { run } = openStudio(),
        labels = run("document.querySelectorAll('.helpTopic').map(b => b.getAttribute('aria-label'))");
    for (const title of ['Drop files, share settings, compare rows', 'Save a figure', 'Musician view, keyboard and MIDI', 'Exports and reproducibility'])
        assert.ok(labels.includes('Help for ' + title), title)
});

test('each Research lab card opens the help topic written for it', () => {
    const { run } = openStudio(),
        cards = run("document.querySelectorAll('#p8 section h2').map(h => h.textContent.replace('? Help', '') + ' > ' + h.querySelector('.helpTopic')?.getAttribute('aria-label'))");
    assert.deepEqual(cards, ['Listen to molecular properties > Help for Research mappings I to V', 'Letter groups > Help for Research mappings I to V', 'Find regions to audition > Help for Find and replay regions', 'Listening experiment > Help for Listening experiment', 'User study kit > Help for User study kit']);
    for (const t of ['Find and replay regions', 'Listening experiment', 'User study kit']) assert.match(run("(t => document.querySelector(t.selector + ' h2').textContent)(SS_DOCS.find(t => t.title === '" + t + "'))"), /Find regions|Listening experiment|User study kit/)
});
