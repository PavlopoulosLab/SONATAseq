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
    assert.equal(run("partOf(29).classList.contains('none')"), false);
    assert.equal(run('page'), 29);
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
    const { run } = openStudio({ sessionStorage: new Storage() });
    assert.equal(run("partOf(29).classList.contains('none')"), true)
});

test('findings made on another alignment are not shown beside this one', () => {
    const explorer = withAlignment();
    explorer.$('saveFinding').click();
    explorer.$('toStudio').click();
    const page = openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore' });
    page.run("load('>only\\nACGTACGT'); refresh(); 1");
    assert.equal(page.run("partOf(29).classList.contains('none')"), true)
});

// The Explorer with this text, and the Studio opened from it in the same tab.
const explorerWith = (text, type = 'Auto', options = {}) => {
        const page = openExplorer(options);
        page.$('type').value = type;
        page.$('input').value = text;
        page.$('openText').click();
        return page
    },
    applyReference = (page, values) => {
        for (const id in values) page.$(id).value = values[id];
        page.$('applyReference').click()
    },
    toStudio = (explorer, extra = {}) => {
        explorer.$('toStudio').click();
        return openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore', ...extra })
    },
    dna = '>a\nACGTACGTAC\n>b\nACGCACGTTC';

test('the Studio reads the letters as the Explorer did, whatever it held before', () => {
    const cases = [['Protein', three, 'Auto'], ['Protein', dna, 'Protein'], ['RNA', '>a\nACGUACGU\n>b\nACGCACGU', 'Auto'], ['DNA', dna, 'Auto']];
    for (const [kind, text, type] of cases) {
        const fresh = toStudio(explorerWith(text, type));
        assert.equal(fresh.run('kind'), kind);
        assert.equal(fresh.$('type').value, kind);
        // Earlier work in another alphabet: RNA before a protein, a protein before the rest.
        const sessionStorage = new Storage(),
            studio = openStudio({ sessionStorage });
        studio.run('demo(' + (kind === 'Protein' ? 6 : 4) + ')');
        studio.fire('pagehide');
        assert.equal(toStudio(explorerWith(text, type, { sessionStorage })).run('kind'), kind, kind + ' after other work')
    }
    assert.equal(toStudio(openExplorer()).run('kind'), 'Protein', 'the example the Explorer starts with')
});

test('the same letters read as another alphabet in the Explorer change in the Studio too', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load(" + JSON.stringify(dna) + ", 'x')");
    studio.fire('pagehide');
    assert.equal(toStudio(explorerWith(dna, 'Protein', { sessionStorage })).run('kind'), 'Protein')
});

test('an alphabet the Studio does not offer is detected from the letters', () => {
    for (const type of ['Peptide', '', undefined, 7]) {
        const sessionStorage = new Storage();
        sessionStorage.setItem(SENT, JSON.stringify({ text: three, title: 'x', type, pos: 0, findings: [] }));
        assert.equal(openStudio({ sessionStorage, url: '?from=explore' }).run('kind'), 'Protein', String(type))
    }
});

test('variants, contig, reference row and first position come along to the Studio', () => {
    const explorer = explorerWith(dna);
    applyReference(explorer, { reference: '1', first: '10', contig: 'chr2', variants: 'CHROM,POS,REF,ALT\nchr1,11,C,G\nchr2,13,C,T' });
    assert.equal(explorer.run('al.variants.length'), 1);
    const { run, $ } = toStudio(explorer);
    assert.deepEqual(['ref', 'origin', 'contig'].map(id => $(id).value), ['1', '10', 'chr2']);
    assert.deepEqual(run('hits.map(h => [h.i, h.p, h.a])'), [[3, 13, 'T']]);
    assert.equal(run('cols[0].coord'), 10);
    assert.match($('variantTable').textContent, /chr2/)
});

// Work in the Studio, taken to the Explorer, where the reference and the variants change.
const workAndBack = () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load(" + JSON.stringify(dna) + ", 'Mine'); $('variants').value = 'POS,REF,ALT\\n1,A,G'; variants(); rows[1].sound = 'Marimba'; rows[1].level = 12; map.A = 71; $('tempo').value = 77; marks = [2]; refresh()");
    studio.fire('pagehide');
    const explorer = openExplorer({ sessionStorage, url: '?from=studio' });
    assert.equal(explorer.$('variants').value, 'POS,REF,ALT\n1,A,G');
    applyReference(explorer, { reference: '1', first: '10', contig: 'chr2', variants: 'CHROM,POS,REF,ALT\nchr2,13,C,T' });
    return explorer
};

test('changes made in the Explorer reach an alignment the Studio already holds, and the work on it stays', () => {
    const { run, $ } = toStudio(workAndBack());
    assert.deepEqual(['ref', 'origin', 'contig'].map(id => $(id).value), ['1', '10', 'chr2']);
    assert.deepEqual(run('hits.map(h => [h.i, h.p, h.a])'), [[3, 13, 'T']]);
    assert.deepEqual(run('[rows[1].sound, rows[1].level, map.A, val("tempo"), marks, label]'), ['Marimba', 12, 71, '77', [2], 'Mine'])
});

test('variants removed in the Explorer are gone in the Studio', () => {
    const explorer = workAndBack();
    applyReference(explorer, { variants: '' });
    const { run, $ } = toStudio(explorer);
    assert.equal($('variants').value, '');
    assert.equal(run('hits.length'), 0)
});

test('a refresh of the Studio keeps what was changed there after the Explorer', () => {
    const explorer = workAndBack(),
        studio = toStudio(explorer);
    studio.run("$('ref').value = '0'; $('origin').value = '5'; $('contig').value = ''; $('variants').value = 'POS,REF,ALT\\n5,A,C'; variants(); refresh()");
    studio.fire('pagehide');
    const again = openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore', navigation: 'reload' });
    assert.deepEqual(['ref', 'origin', 'contig'].map(id => again.$(id).value), ['0', '5', '']);
    assert.deepEqual(again.run('hits.map(h => [h.i, h.p, h.a])'), [[0, 5, 'C']])
});

test('going back to the Explorer and opening the Studio again keeps what was set in the Studio', () => {
    for (const back of [false, true]) {
        let explorer = explorerWith(dna);
        const studio = toStudio(explorer);
        studio.run("$('ref').value = '1'; $('origin').value = '7'; $('variants').value = 'POS,REF,ALT\\n10,C,T'; variants(); refresh()");
        studio.fire('pagehide');
        const state = page => [page.$('ref').value, page.$('origin').value, page.run('hits.length')];
        // The browser either shows the same page again or loads it anew.
        if (back) {
            explorer.fire('pagehide');
            explorer = openExplorer({ sessionStorage: explorer.sessionStorage, navigation: 'back_forward' })
        }
        assert.deepEqual(state(toStudio(explorer)), ['1', '7', 1]);
        applyReference(explorer, { reference: '0', first: '3' });
        assert.deepEqual(state(toStudio(explorer)), ['0', '3', 0], 'a change made in the Explorer still goes first')
    }
});

test('a refresh keeps an alignment that was loaded after coming from the Explorer', () => {
    const explorer = explorerWith(dna),
        studio = toStudio(explorer);
    studio.run("load('>mine\\nGGGGCCCC', 'My data'); refresh(); 1");
    studio.fire('pagehide');
    const again = openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore', navigation: 'reload' });
    assert.deepEqual(again.run('[label, raw]'), ['My data', '>mine\nGGGGCCCC']);
    // A press on Open in the Studio still brings the Explorer's.
    assert.equal(toStudio(explorer).run('raw'), dna)
});

test('a second press on Open in the Studio, before the Studio opened, still brings the changes', () => {
    const explorer = workAndBack();
    explorer.$('toStudio').click();
    const { run, $ } = toStudio(explorer);
    assert.deepEqual(['ref', 'origin', 'contig'].map(id => $(id).value), ['1', '10', 'chr2']);
    assert.deepEqual(run('hits.map(h => [h.i, h.p, h.a])'), [[3, 13, 'T']])
});

test('a Studio opened in another tab does not count for this one', () => {
    const explorer = workAndBack(),
        copy = new Storage();
    explorer.$('toStudio').click();
    for (const [k, v] of explorer.sessionStorage.map) copy.setItem(k, v);
    openStudio({ sessionStorage: copy, url: '?from=explore' });
    assert.equal(toStudio(explorer).$('ref').value, '1')
});

test('a value set back in the Explorer after it reached the Studio is a change again', () => {
    const explorer = explorerWith(dna);
    assert.equal(toStudio(explorer).$('ref').value, '0');
    applyReference(explorer, { reference: '1' });
    const studio = toStudio(explorer);
    assert.equal(studio.$('ref').value, '1');
    studio.fire('pagehide');
    applyReference(explorer, { reference: '0' });
    assert.equal(toStudio(explorer).$('ref').value, '0')
});

test('an Explorer in which nothing was set leaves the reference and variants of the Studio alone', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("pick(0); $('ref').value = '1'; $('origin').value = '7'; $('variants').value = 'POS,REF,ALT\\n8,V,A'; variants(); refresh(); 1");
    studio.fire('pagehide');
    for (const url of ['', '?lib=0']) {
        const explorer = openExplorer({ sessionStorage, url });
        assert.equal(explorer.run('al.text'), studio.run('raw'));
        const { run, $ } = toStudio(explorer);
        assert.deepEqual([$('ref').value, $('origin').value, run('hits.length')], ['1', '7', studio.run('hits.length')], url)
    }
});

test('when the storage is full, the Studio is not opened with an earlier alignment', () => {
    const explorer = explorerWith(dna);
    toStudio(explorer);
    explorer.$('input').value = '>second\n' + 'ACGT'.repeat(400) + '\n>x\n' + 'ACGA'.repeat(400);
    explorer.$('openText').click();
    explorer.sessionStorage.limit = 3000;
    let stopped = false;
    explorer.$('toStudio').onclick({ preventDefault: () => stopped = true });
    assert.equal(stopped, true, 'the link does not open');
    assert.equal(explorer.sessionStorage.getItem(SENT), null);
    assert.match(explorer.$('say').textContent, /too large|not allow/);
    // Nor does a refresh bring another alignment back.
    explorer.fire('pagehide');
    const kept = explorer.sessionStorage.getItem('ss-explore');
    assert.ok(kept === null || JSON.parse(kept).text.startsWith('>second'), kept)
});

test('an earlier alignment kept by the Explorer does not come back in place of a larger one', () => {
    const explorer = explorerWith(dna);
    explorer.fire('pagehide');
    assert.ok(explorer.sessionStorage.getItem('ss-explore'));
    explorer.$('input').value = '>second\n' + 'ACGT'.repeat(400) + '\n>x\n' + 'ACGA'.repeat(400);
    explorer.sessionStorage.limit = 3000;
    explorer.$('openText').click();
    explorer.fire('pagehide');
    assert.equal(explorer.sessionStorage.getItem('ss-explore'), null)
});

test('when a new finding does not fit, the alignment and the findings kept before stay', () => {
    const explorer = explorerWith(dna);
    explorer.run("findings.push({ note: 'first' }); keep(); 1");
    const kept = explorer.sessionStorage.getItem('ss-explore');
    explorer.sessionStorage.limit = kept.length + 5;
    explorer.run("findings.push({ note: 'second' }); keep(); 1");
    assert.equal(explorer.sessionStorage.getItem('ss-explore'), kept);
    assert.match(explorer.$('say').textContent, /no room/)
});

test('a table of variants replaced from the Explorer is said to be one Undo away', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load(" + JSON.stringify(dna) + ", 'Mine'); $('variants').value = 'POS,REF,ALT\\n4,T,C'; variants(); refresh(); 1");
    const table = studio.run('variantText');
    studio.fire('pagehide');
    const explorer = explorerWith(dna, 'Auto', { sessionStorage });
    applyReference(explorer, { reference: '0', first: '3' });
    const back = toStudio(explorer);
    assert.equal(back.run('variantText'), '');
    assert.match(back.$('notice').textContent, /Undo brings your earlier work back/);
    back.$('undo').onclick();
    assert.equal(back.run('variantText'), table)
});

test('the Explorer says so when the Studio had no room to pass its alignment on', () => {
    const explorer = openExplorer({ url: '?from=studio' });
    assert.match(explorer.$('say').textContent, /Studio.*too large/)
});

test('an alignment that was only opened in the Explorer resets nothing in the Studio', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load(" + JSON.stringify(dna) + ", 'Mine'); $('ref').value = '1'; $('origin').value = '7'; $('variants').value = 'POS,REF,ALT\\n10,C,T'; variants(); refresh(); 1");
    studio.fire('pagehide');
    const explorer = explorerWith(dna, 'Auto', { sessionStorage }),
        state = page => [page.$('ref').value, page.$('origin').value, page.run('hits.length')],
        first = toStudio(explorer);
    assert.deepEqual(state(first), ['1', '7', 1]);
    first.fire('pagehide');
    applyReference(explorer, { reference: '1', first: '3' });
    const second = toStudio(explorer);
    assert.deepEqual(state(second), ['1', '3', 0], 'what is set there still goes first');
    second.fire('pagehide');
    // Opened again to start over, it goes back to the start in the Studio too.
    explorer.$('openText').click();
    assert.deepEqual(state(toStudio(explorer)), ['0', '1', 0])
});

test('the address of the Studio opened once more does not bring old values back', () => {
    const explorer = workAndBack(),
        studio = toStudio(explorer);
    studio.run("$('ref').value = '0'; $('origin').value = '9'; $('variants').value = ''; variants(); refresh(); 1");
    studio.fire('pagehide');
    const again = openStudio({ sessionStorage: explorer.sessionStorage, url: '?from=explore' });
    assert.deepEqual(['ref', 'origin'].map(id => again.$(id).value), ['0', '9'])
});

test('choosing the alphabet in the Explorer that the Studio already has changes nothing there', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load(" + JSON.stringify(dna) + ", 'Mine'); $('ref').value = '1'; $('origin').value = '7'; $('variants').value = 'POS,REF,ALT\\n10,C,T'; variants(); refresh(); 1");
    studio.fire('pagehide');
    const again = toStudio(explorerWith(dna, 'DNA', { sessionStorage }));
    assert.deepEqual([again.$('ref').value, again.$('origin').value, again.run('hits.length')], ['1', '7', 1])
});

test('own data kept only in the browser, because the tab is full, also outlives a refresh after the Explorer', () => {
    const explorer = explorerWith(dna),
        studio = toStudio(explorer),
        { sessionStorage, localStorage } = studio;
    studio.$('keepWork').checked = true;
    studio.$('keepWork').onchange();
    studio.run("load('>mine\\nGGGGCCCC', 'My data'); refresh(); 1");
    sessionStorage.limit = 300;
    studio.fire('pagehide');
    assert.equal(sessionStorage.getItem('ss-work'), null);
    const again = openStudio({ sessionStorage, localStorage, url: '?from=explore', navigation: 'reload' });
    assert.equal(again.run('label'), 'My data')
});

test('when the Explorer brings another alignment, the page says how to get the earlier work back, and Undo does', () => {
    const sessionStorage = new Storage(),
        studio = openStudio({ sessionStorage });
    studio.run("$('type').value = 'DNA'; load('>mine\\nGGGGCCCC', 'My data'); refresh(); startTour(0); 1");
    studio.fire('pagehide');
    const back = toStudio(openExplorer({ sessionStorage, url: '?from=studio' }));
    assert.notEqual(back.run('label'), 'My data');
    assert.match(back.$('notice').textContent, /Undo brings your earlier work back/);
    back.$('undo').onclick();
    assert.equal(back.run('label'), 'My data')
});

test('a warning that there is no room to keep the work is not covered by the next message', () => {
    const explorer = openExplorer(),
        said = () => explorer.$('say').textContent;
    explorer.sessionStorage.limit = 500;
    explorer.$('input').value = '>a\n' + 'ACDEFGHIKL'.repeat(40) + '\n>b\n' + 'ACDEFGHIKV'.repeat(40);
    explorer.$('openText').click();
    assert.equal(explorer.sessionStorage.getItem('ss-explore'), null);
    assert.match(said(), /^Opened Pasted alignment.*no room/s);
    applyReference(explorer, { reference: '1' });
    assert.match(said(), /^Reference: .*no room/s);
    explorer.$('saveFinding').onclick();
    assert.match(said(), /no room/);
    // Typing a note does not repeat it at every letter.
    explorer.run("say('quiet'); keep(); 1");
    assert.equal(said(), 'quiet');
    explorer.sessionStorage.limit = Infinity;
    applyReference(explorer, { reference: '0' });
    assert.doesNotMatch(said(), /no room/)
});
