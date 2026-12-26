// The round trip: the Explorer hands its alignment and its findings to the Studio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { Storage } from './helpers/dom.js';

const SENT = 'ss-from-explore',
    three = '>Human\nACDEFGHIKLMNP\n>Mouse\nACDEFGHVKLMNP\n>Chick\nACDEFAHAKLMNP',
    openExplorer = (options = {}) => openStudio({ file: 'explore.html', ...options }),
    withAlignment = (options = {}) => {
        const page = openExplorer(options);
        page.$('input').value = three;
        page.$('openText').click();
        return page
    };

test('the page says what it is for and points at the Studio for the other job', () => {
    const { $ } = openExplorer(),
        lead = $('mainLead').textContent;
    assert.match(lead, /words/i);
    assert.match(lead, /nothing to set up|no settings/i);
    assert.match($('whichPage').textContent, /Studio/)
});

test('Open in the Studio hands over the alignment, the column and the findings', () => {
    const page = withAlignment();
    page.move ?? null;
    page.$('position').value = 7;
    page.$('position').dispatchEvent({ type: 'input' });
    page.$('saveFinding').click();
    page.$('toStudio').click();
    const sent = JSON.parse(page.sessionStorage.getItem(SENT));
    assert.equal(sent.text, three);
    assert.equal(sent.pos, 6);
    assert.equal(sent.type, 'Protein');
    assert.equal(sent.findings.length, 1);
    assert.equal(sent.findings[0].from, 6);
    assert.match(page.$('toStudio').getAttribute('href'), /^studio\.html/)
});

test('nothing is handed over before an alignment is opened by the visitor', () => {
    const page = openExplorer();
    page.$('toStudio').click();
    const sent = JSON.parse(page.sessionStorage.getItem(SENT));
    assert.ok(sent.text.length > 0, 'the example counts as the open alignment');
    assert.deepEqual(sent.findings, [])
});

const sendAndOpen = (extra = {}) => {
    const explorer = withAlignment();
    explorer.$('position').value = 4;
    explorer.$('position').dispatchEvent({ type: 'input' });
    explorer.$('saveFinding').click();
    explorer.$('note1').value = 'the heme site';
    explorer.$('note1').dispatchEvent({ type: 'input' });
    explorer.$('toStudio').click();
    return openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore', ...extra })
};

test('the Studio opens what was sent and stands at the same column', () => {
    const { run } = sendAndOpen();
    assert.equal(run('rows.length'), 3);
    assert.equal(run('rows[0].name'), 'Human');
    assert.equal(run('pos'), 3)
});

test('the findings are listed in the Studio, each with a button that hears it', () => {
    const { run, $ } = sendAndOpen();
    assert.equal($('foundBox').hidden, false);
    assert.match($('foundList').textContent, /the heme site/);
    assert.match($('foundList').textContent, /column 4/i);
    // Playing itself needs sound, which the page cannot have here, so only the start is counted.
    run('(globalThis.starts = [], play = async () => { starts.push(pos) }, 1)');
    run("$('foundList').querySelector('button').click()");
    assert.equal(run('A'), 3);
    assert.equal(run('B'), 3);
    assert.deepEqual(run('starts'), [3])
});

test('with nothing sent, the Studio shows no such list', () => {
    const { $ } = openStudio({ sessionStorage: new Storage() });
    assert.equal($('foundBox').hidden, true)
});

test('findings made on another alignment are not shown beside this one', () => {
    const explorer = withAlignment();
    explorer.$('saveFinding').click();
    explorer.$('toStudio').click();
    const page = openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore' });
    page.run("load('>only\\nACGTACGT'); refresh(); 1");
    assert.equal(page.$('foundBox').hidden, true)
});
