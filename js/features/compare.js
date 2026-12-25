'use strict';
// Listen to two rows side by side.
pages.push('Compare');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 9">Compare</button>');
tabButtons.push($('tabs').children[9]);
$('panes').insertAdjacentHTML('beforeend', '<div id="p9" hidden></div>');
$('p9').innerHTML = card('Compare two sequences', '<p>Pick two rows. Hear each alone, one in each ear, or only the letters of B that differ from A. Restore mix brings your mixer settings back.</p><div class="fields"><label>Sequence A<select id="cmpA"></select></label><label>Sequence B<select id="cmpB"></select></label></div><div class="row"><button data-hear="a">Hear A</button><button data-hear="b">Hear B</button><button data-hear="both">A left, B right</button><button data-hear="diff">Only the differences</button><button id="cmpRestore">Restore mix</button></div><div class="stats" id="cmpStats"></div><div id="cmpSites" class="row"></div>');

let savedMix = null;

function showComparison() {
    const a = rows[num('cmpA')],
        b = rows[num('cmpB')],
        r = SS.comparePair(a.seq, b.seq);
    $('cmpStats').innerHTML = [
        ['Identity', r.identity === null ? 'NA' : pct(r.identity)],
        ['Compared columns', r.compared],
        ['Differences', r.diff.length]
    ].map(([k, v]) => '<div class="stat"><strong>' + v + '</strong><small>' + k + '</small></div>').join('');
    $('cmpSites').innerHTML = r.diff.slice(0, 100).map(i => '<button ' + act('seek', i) + '>' + (i + 1) + ' ' + a.seq[i] + '→' + b.seq[i] + '</button>').join('') + (r.diff.length > 100 ? '<span class="hint">First 100 shown</span>' : '')
}

function fillComparison() {
    savedMix = null;
    for (const id of ['cmpA', 'cmpB']) $(id).replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' · ' + r.name, j)));
    $('cmpB').value = Math.min(1, rows.length - 1);
    showComparison()
}

function hearPair(kind) {
    const a = num('cmpA'),
        b = num('cmpB');
    savedMix ??= {
        rows: rows.map(({ mute, solo, pan }) => ({ mute, solo, pan })),
        sound: takeSound(),
        ref: val('ref')
    };
    silence();
    if (kind === 'diff') {
        $('ref').value = a;
        $('ref').onchange()
    }
    const heard = { a: [a], b: [b], both: [a, b], diff: [b] }[kind];
    rows.forEach((r, j) => {
        r.mute = !heard.includes(j);
        r.solo = false;
        r.pan = kind === 'both' && a !== b ? j === a ? -100 : j === b ? 100 : 0 : 0
    });
    putSound({ mode: kind === 'diff' ? 'Differences' : 'Direct', ...PLAIN });
    mixer();
    pos = A;
    refresh();
    play()
}

function restoreMix() {
    if (!savedMix) return;
    silence();
    rows.forEach((r, j) => Object.assign(r, savedMix.rows[j]));
    putSound(savedMix.sound);
    $('ref').value = savedMix.ref;
    savedMix = null;
    $('ref').onchange();
    mixer()
}

for (const id of ['cmpA', 'cmpB']) $(id).onchange = showComparison;
for (const b of $('p9').querySelectorAll('[data-hear]')) b.onclick = () => hearPair(b.dataset.hear);
$('cmpRestore').onclick = restoreMix;
const loadRows = load;
load = function(src, title) {
    loadRows(src, title);
    fillComparison()
};
