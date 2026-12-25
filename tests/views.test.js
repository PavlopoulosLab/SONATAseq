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

test('Science opens on the data itself: no band, swing, rests or timing variation', () => {
    const { run, $ } = openStudio();
    assert.ok(run(sources).includes('Harmony'), 'Music starts with a band');
    run("setView('science')");
    assert.equal($('mode').value, 'Direct');
    faithful(run)
});

test('a Science link opens on the data itself', () => {
    faithful(openStudio({ url: '?lib=0&view=science&tab=9' }).run)
});

test('an example loaded in Science plays directly too', () => {
    const { run } = openStudio();
    run("setView('science')");
    run('pick(1)');
    faithful(run);
    run('demo(4)');
    faithful(run)
});

test('going back to Music restores the arrangement exactly', () => {
    const { run, $ } = openStudio();
    run("preset(2); $('human').value = 20; $('stops').value = '3, 9-11'; refresh()");
    const before = run('events()');
    run("setView('science')");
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
    faithful(run)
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

test('Arranged can still be chosen in Science, and the page says what it is', () => {
    const { run, $ } = openStudio();
    run("setView('science')");
    assert.match($('soundNote').textContent, /each letter plays/i);
    $('mode').value = 'Arranged';
    $('mode').onchange();
    assert.ok(run(sources).includes('Harmony'));
    assert.match($('soundNote').textContent, /generated/)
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
    for (const title of ['Drop files, share settings, compare rows', 'Save a figure', 'Music view, keyboard and MIDI', 'Exports and reproducibility'])
        assert.ok(labels.includes('Help for ' + title), title)
});
