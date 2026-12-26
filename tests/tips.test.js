// Explanations: every control has one, every explanation has a control, and they show for mouse, keyboard and touch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// The controls without a sentence of their own. Participants of a study must not get hints, so their two windows are left out,
// and so are the piano keys, whose names are their notes.
const MISSING = `(() => {
        const out = [];
        for (const e of document.querySelectorAll('button, select, input, textarea, summary, canvas, a, th')) {
            if (e.type === 'hidden' || e.closest('#studyBox') || e.closest('#kitBox') || e.closest('#keys')) continue;
            if (e.tagName === 'TH' && !SS.explanationOf(e)) continue;
            if (!SS.explanationOf(e)) out.push(e.tagName + ' ' + (e.id || JSON.stringify(e.dataset)) + ' ' + e.textContent.trim().slice(0, 40))
        }
        return [...new Set(out)]
    })()`,
    USED = '[...new Set([...document.querySelectorAll("*")].map(e => SS.tipKey(e)).filter(Boolean))]';

const works = {
    globins: () => openStudio({ url: '?lib=0' }),
    science: () => {
        const page = openStudio({ url: '?lib=0&view=science' });
        page.run("tab(8); 1");
        for (const id of ['findRegions', 'pin']) page.$(id).click();
        return page
    },
    dna: () => {
        const page = openStudio();
        page.run("$('type').value = 'DNA'; load('>a\\nACGTACGTACGTACGTACGT\\n>b\\nACGTACGAACGTACGTACGT', 'x'); $('variants').value = 'POS,REF,ALT\\n5,A,G'; $('apply').click(); refresh(); 1");
        return page
    }
};

test('every control of the Studio is explained, whatever is loaded', () => {
    for (const [name, open] of Object.entries(works)) assert.deepEqual(open().run(MISSING), [], name)
});

test('every control of the Explorer is explained', () => {
    const page = openStudio({ file: 'explore.html' });
    page.$('saveFinding').click();
    assert.deepEqual(page.run(MISSING), [])
});

test('no explanation is left for a control that is gone', () => {
    // These come with data from the internet, a search or a recording, which this page has not got.
    const later = ['do hearVariant', 'do dropShape', 'tip finding', 'do scheme', 'do scheme before', 'data palette'],
        used = new Set(Object.values(works).flatMap(open => open().run(USED)));
    assert.deepEqual(openStudio().run('Object.keys(SS.TIPS)').filter(k => !used.has(k) && !later.includes(k) && !k.startsWith('do tab ') && !k.startsWith('column ') && !k.startsWith('part ')), []);
    const page = openStudio({ file: 'explore.html' });
    page.$('saveFinding').click();
    const there = new Set(page.run(USED));
    assert.deepEqual(page.run('Object.keys(SS.TIPS)').filter(k => !there.has(k)), [])
});

test('an explanation is a short sentence or two in plain punctuation, and says more than the label', () => {
    for (const file of ['studio.html', 'explore.html']) for (const [key, text] of Object.entries(openStudio({ file }).run('SS.TIPS'))) {
        assert.match(text, /^[A-Z0-9][^\u2013\u2014]*[.?]$/, key);
        assert.ok(text.length >= 12 && text.length <= 190, key + ' has ' + text.length)
    }
});

const key = (name, target, more = {}) => ({ key: name, target, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true }, ...more });

// A pointer over a control, and the clock moved on.
function hovering(page) {
    const waiting = [];
    page.give('setTimeout', (f, ms) => waiting.push([f, ms]));
    page.give('clearTimeout', n => { if (waiting[n - 1]) waiting[n - 1] = null });
    const tell = (type, target, more = {}) => page.run(`document.dispatchEvent({ type: '${type}', target: ${target}, pointerType: '${more.pointerType ?? 'mouse'}', clientX: 10, clientY: 10, screenX: ${more.still ? 0 : 7}, screenY: 0, preventDefault() {} }); 1`);
    return { tell, later: () => waiting.splice(0).forEach(x => x?.[0]()) }
}

test('resting the pointer on a control shows its explanation, and pressing hides it', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page);
    tell('pointerover', "$('tempo')");
    assert.equal(page.$('tip').hidden, true, 'not at once');
    later();
    assert.equal(page.$('tip').hidden, false);
    assert.equal(page.$('tip').textContent, page.run('SS.brief(SS.TIPS.tempo)'));
    tell('pointerdown', "$('tempo')");
    assert.equal(page.$('tip').hidden, true);
    tell('pointerover', "$('tempo')", { pointerType: 'touch' });
    later();
    assert.equal(page.$('tip').hidden, true, 'a finger presses, it does not point')
});

test('a control reached with the Tab key is described at once, and keeps a description it already has', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page);
    page.fire('keydown', key('Tab', page.$('style')));
    tell('focusin', "$('style')");
    assert.equal(page.$('style').getAttribute('aria-describedby'), 'tipNote');
    assert.equal(page.$('tipNote').textContent, page.run('SS.TIPS.style'));
    tell('pointerover', "$('play')");
    assert.equal(page.$('tipNote').textContent, page.run('SS.TIPS.style'), 'the pointer elsewhere does not change what is read');
    tell('focusin', "$('style')");
    later();
    assert.equal(page.$('tip').hidden, false);
    tell('focusout', "$('style')");
    assert.equal(page.$('style').getAttribute('aria-describedby'), null);
    assert.equal(page.$('tip').hidden, true);
    tell('focusin', "$('glide')");
    assert.equal(page.$('glide').getAttribute('aria-describedby'), 'glideNote');
    tell('focusout', "$('glide')");
    assert.equal(page.$('glide').getAttribute('aria-describedby'), 'glideNote')
});

test('What is this? explains what is tapped and changes nothing', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    run('globalThis.playedNow = 0; play = async () => { playedNow++ }; 1');
    $('explain').click();
    assert.equal($('explainBox').hidden, false);
    run("document.elementFromPoint = () => $('play'); $('explainOver').onclick({ clientX: 5, clientY: 5 }); 1");
    assert.equal($('explainText').textContent, run('SS.TIPS.play'));
    assert.equal(run('playedNow'), 0);
    run("document.elementFromPoint = () => document.body; $('explainOver').onclick({ clientX: 5, clientY: 5 }); 1");
    assert.match($('explainText').textContent, /nothing to explain/i);
    run("$('explainOver').onclick({ clientX: 5, clientY: innerHeight - 5 }); 1");
    assert.ok($('explainBox').classList.contains('above'), 'clear of what was tapped');
    page.run("$('explainOver').dispatchEvent({ type: 'pointermove', pointerType: 'mouse', clientX: 5, clientY: 5 }); 1");
    assert.ok($('explainBox').classList.contains('above'), 'a mouse on its way to Done does not chase it away');
    page.fire('keydown', key('Escape', $('explainDone')));
    assert.equal($('explainBox').hidden, true);
    assert.equal($('explainOver').hidden, true)
});

test('a panel or a fold raises nothing by itself, and a piano key says nothing about letters', () => {
    const { run } = openStudio({ url: '?lib=0' });
    assert.equal(run("SS.explanationOf($('panes'))"), '');
    assert.equal(run("SS.explanationOf($('alongBox'))"), '');
    assert.notEqual(run("SS.explanationOf($('alongBox').querySelector('summary'))"), '');
    assert.equal(run("SS.explanationOf($('keys').querySelector('button'))"), '');
    assert.match(run("SS.explanationOf($('hearList').querySelector('input'))"), /^1 HBA_HUMAN.*\. Tick/)
});

test('the words stay while the pointer crosses to them, and give way to another control', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page);
    tell('pointerover', "$('style')");
    later();
    tell('pointerover', "$('tempo')");
    assert.equal(page.$('tip').textContent, page.run('SS.brief(SS.TIPS.style)'), 'not taken away at once');
    tell('pointerover', "$('tip')");
    later();
    assert.equal(page.$('tip').hidden, false);
    assert.equal(page.$('tip').textContent, page.run('SS.brief(SS.TIPS.style)'), 'the pointer reached the words');
    tell('pointerover', "$('tempo')");
    later();
    assert.equal(page.$('tip').textContent, page.run('SS.brief(SS.TIPS.tempo)'));
    tell('pointerover', 'document.body');
    later();
    assert.equal(page.$('tip').hidden, true)
});

test('Escape puts away the words first and only then closes anything, and using a control by key puts them away too', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page),
        up = () => (tell('pointerover', 'document.body'), tell('pointerover', "$('style')"), later());
    up();
    const first = key('Escape', page.$('style')), second = key('Escape', page.$('style'));
    page.fire('keydown', first);
    assert.ok(first.stopped && page.$('tip').hidden);
    page.fire('keydown', second);
    assert.equal(second.stopped, false);
    up();
    assert.equal(page.$('tip').hidden, false);
    page.fire('keydown', key('ArrowDown', page.$('style')));
    assert.equal(page.$('tip').hidden, true)
});

test('a button that switches itself off does not keep the description of another', () => {
    const page = openStudio({ url: '?lib=0' }), { tell } = hovering(page);
    tell('focusin', "$('undo')");
    // Disabled now, so no focusout comes.
    tell('focusin', "$('style')");
    assert.equal(page.$('undo').getAttribute('aria-describedby'), null)
});

test('during What is this? the keys do nothing to the music, and a press by a screen reader explains', () => {
    const page = openStudio({ url: '?lib=0' }), { $ } = page;
    $('explain').click();
    const letter = key('a', $('explainDone'), { code: 'KeyA' }), tab = key('Tab', $('explainDone')), enter = key('Enter', $('explainDone'));
    for (const e of [letter, tab, enter]) page.fire('keydown', e);
    assert.deepEqual([letter, tab, enter].map(e => e.stopped), [true, false, false]);
    const press = { target: $('stop'), stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true } };
    page.fire('click', press);
    assert.ok(press.stopped);
    assert.equal($('explainText').textContent, page.run('SS.TIPS.stop'))
});

test('a tooltip is one short line of the explanation, and the rest is for those who ask', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page, { tell, later } = hovering(page);
    tell('pointerover', "$('tempo')");
    later();
    assert.equal($('tip').textContent, 'Speed in beats per minute, from 40 to 320.');
    tell('focusin', "$('tempo')");
    assert.equal($('tipNote').textContent, run('SS.TIPS.tempo'), 'a screen reader gets all of it');
    $('explain').click();
    run("document.elementFromPoint = () => $('tempo'); $('explainOver').onclick({ clientX: 5, clientY: 5 }); 1");
    assert.equal($('explainText').textContent, run('SS.TIPS.tempo'));
    for (const file of ['studio.html', 'explore.html']) for (const [key, text] of openStudio({ file }).run('Object.entries(SS.TIPS).map(([k, t]) => [k, SS.brief(t)])')) assert.ok(text.length <= 100, key + ' has ' + text.length)
});

test('a pointer resting on a picture raises nothing, so the notes and letters stay in sight', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page);
    for (const id of ['score', 'grid', 'overview']) {
        tell('pointerover', `$('${id}')`);
        later();
        assert.equal(page.$('tip').hidden, true, id)
    }
});

test('with the menu down to its icons, the tooltip says the name first', () => {
    const page = openStudio({ url: '?lib=0' }), { tell, later } = hovering(page);
    page.$('slim').click();
    tell('pointerover', "$('tabs').children[4]");
    later();
    assert.match(page.$('tip').textContent, /^Export\. Save sound/)
});
