'use strict';
// What the Explorer sent: the same alignment, the column it stood on, and the findings written there.
const SENT_BY_EXPLORER = 'ss-from-explore';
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
    $('foundBox').hidden = !list.length;
    if (!list.length) return $('foundList').replaceChildren();
    $('foundList').replaceChildren(...list.slice(0, 200).map(f => {
        const from = clamp(Math.floor(f.from) || 0, 0, L - 1),
            to = clamp(Math.floor(f.to ?? f.from) || 0, from, L - 1),
            line = document.createElement('p'),
            go = document.createElement('button'),
            what = from === to ? 'Column ' + (from + 1) : 'Columns ' + (from + 1) + ' to ' + (to + 1);
        go.textContent = '▶︎ ' + what;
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
    if (sent.text !== raw) {
        load(sent.text, sent.title || 'From the Explorer');
        if (sent.reference >= 0 && sent.reference < rows.length) {
            $('ref').value = String(sent.reference);
            $('ref').onchange?.()
        }
        if (sent.first > 0) $('origin').value = String(sent.first)
    }
    refresh();
    if (sent.pos >= 0 && sent.pos < L) seek(clamp(sent.pos, A, B));
    tell('Opened from the Explorer' + (sent.findings?.length ? ', with ' + sent.findings.length + (sent.findings.length === 1 ? ' finding' : ' findings') : '') + '.');
    return true
}
const refreshBeforeFound = refresh;
refresh = function() {
    refreshBeforeFound();
    showFound()
};
takeFromExplorer();
showFound();
