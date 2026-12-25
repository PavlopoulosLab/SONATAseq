'use strict';
// Hands one sequence to NCBI's own BLAST page. Sent as a form, so it stays out of web addresses and history.
const BLAST = 'https://blast.ncbi.nlm.nih.gov/Blast.cgi';

function sendForm(form) {
    document.body.append(form);
    form.submit();
    form.remove()
}

function blastText() {
    const whole = $('blastPart').selectedIndex === 0;
    return SS.blastQuery(rows[num('blastRow')].seq, kind, whole ? 0 : A, whole ? L - 1 : B)
}

function describeBlast() {
    const n = blastText().length;
    $('blastGo').disabled = !n;
    $('blastInfo').textContent = n ? n.toLocaleString('en') + (n === 1 ? ' letter' : ' letters') + ' will be sent, without gaps.' : 'This part holds only gaps.'
}

$('blast').onclick = () => {
    $('blastRow').replaceChildren(...rows.map((r, i) => new Option(i + 1 + ' · ' + r.name, i)));
    $('blastRow').value = val('ref');
    $('blastPart').selectedIndex = A > 0 || B < L - 1 ? 1 : 0;
    $('blastProgram').replaceChildren(...SS.blastPrograms(kind).map(([id, name]) => new Option(name, id)));
    describeBlast();
    $('blastBox').showModal()
};
for (const id of ['blastRow', 'blastPart']) $(id).onchange = describeBlast;
$('blastClose').onclick = () => $('blastBox').close();
$('blastGo').onclick = () => {
    const form = document.createElement('form');
    for (const [k, v] of Object.entries({ action: BLAST, method: 'post', target: '_blank', rel: 'noopener noreferrer' })) form.setAttribute(k, v);
    form.append(...Object.entries({ PAGE_TYPE: 'BlastSearch', PROGRAM: val('blastProgram'), QUERY: blastText() }).map(([name, value]) => {
        const field = document.createElement('input');
        field.setAttribute('type', 'hidden');
        field.setAttribute('name', name);
        field.value = value;
        return field
    }));
    sendForm(form);
    $('blastBox').close()
};
$('blastBox').onkeydown = e => {
    if (e.key !== 'Escape') e.stopPropagation()
};
