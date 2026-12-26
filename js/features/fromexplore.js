'use strict';
// What the Explorer sent: the same alignment, the column it stood on, and the findings written there.
const SENT_BY_EXPLORER = 'ss-from-explore',
    FOUND = 29;
function sentFromExplorer() {
    try {
        const sent = JSON.parse(sessionStorage.getItem(SENT_BY_EXPLORER));
        return sent && typeof sent.text === 'string' ? sent : null
    } catch {
        return null
    }
}
// Only beside the alignment they were made on.
function showFound() {
    const sent = sentFromExplorer(),
        list = sent && sent.text === raw && Array.isArray(sent.findings) ? sent.findings : [];
    // Its section is there only while it has something to show.
    partOf(FOUND).classList.toggle('none', !list.length);
    if (page === FOUND && !list.length) tab(15);
    if (!list.length) return $('foundList').replaceChildren();
    $('foundList').replaceChildren(...list.slice(0, 200).map(f => {
        const from = clamp(Math.floor(f.from) || 0, 0, L - 1),
            to = clamp(Math.floor(f.to ?? f.from) || 0, from, L - 1),
            line = document.createElement('p'),
            go = document.createElement('button'),
            what = from === to ? 'Column ' + (from + 1) : 'Columns ' + (from + 1) + ' to ' + (to + 1);
        go.textContent = '▶︎ ' + what;
        go.dataset.tip = 'finding';
        go.setAttribute('aria-label', 'Hear ' + what.toLowerCase());
        go.onclick = () => listenAt(from, to);
        // The button already says where it is, so only a kind that adds something is repeated.
        const kind = ['Conserved region', 'Range', 'Difference', 'Gap', 'Variant'].includes(f.what) ? f.what + '. ' : '';
        const words = document.createElement('span');
        words.textContent = ' ' + kind + (f.note || f.evidence || '');
        line.append(go, words);
        return line
    }))
}
// Opening the Studio from the Explorer brings the alignment with it.
function takeFromExplorer() {
    const sent = sentFromExplorer();
    if (!sent || new URLSearchParams(location.search).get('from') !== 'explore') return false;
    // After a refresh the work done here since then is back, and it goes first.
    if (cameBack === 'refresh') return false;
    const alphabet = Array.from($('type').options).some(o => o.value === sent.type) ? sent.type : 'Auto',
        // When nothing was changed in the Explorer, or this was taken before, what was changed here since then goes first.
        taken = !!sent.mark && stored('sessionStorage', 'ss-agreed') === JSON.stringify(sent.mark),
        fresh = sent.changed !== false && !taken,
        other = sent.text !== raw || sent.readAnew !== false && !taken && alphabet !== 'Auto' && alphabet !== kind;
    const replaced = other || fresh && variantText && variantText !== (sent.variants ?? '');
    if (other) {
        $('type').value = alphabet;
        load(sent.text, sent.title || 'From the Explorer')
    }
    // An alignment that was here already keeps its sound and edits, and only these follow the Explorer.
    if (other || fresh) {
        if (sent.reference >= 0 && sent.reference < rows.length) $('ref').value = String(sent.reference);
        if (sent.first > 0) $('origin').value = String(sent.first);
        $('contig').value = sent.contig ?? '';
        $('variants').value = sent.variants ?? '';
        variants()
    }
    // The Explorer reads this to tell whether something was changed there since.
    if (sent.mark) storage('sessionStorage', s => s.setItem('ss-agreed', JSON.stringify(sent.mark)));
    refresh();
    if (sent.pos >= 0 && sent.pos < L) seek(clamp(sent.pos, A, B));
    if (sent.findings?.length) tab(FOUND);
    tell('Opened from the Explorer' + (sent.findings?.length ? ', with ' + sent.findings.length + (sent.findings.length === 1 ? ' finding' : ' findings') : '') + '.' + (replaced && cameBack ? ' Undo brings your earlier work back.' : ''));
    return true
}
const refreshBeforeFound = refresh;
refresh = function() {
    refreshBeforeFound();
    showFound()
};
takeFromExplorer();
showFound();
