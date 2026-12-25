'use strict';
// Chooses which rows of the alignment are heard. It sets the same mute and solo switches as the band mixer.
function chooseRows(list) {
    rows.forEach((r, j) => {
        r.solo = false;
        r.mute = !list.includes(j);
        // A row turned all the way down in the mixer comes back when it is asked for.
        if (!r.mute && !r.level) r.level = 50
    });
    mixer();
    refresh()
}
const heardRows = () => rows.flatMap((r, j) => isHeard(r) ? [j] : []);
const toggleRow = j => {
    const now = heardRows();
    chooseRows(now.includes(j) ? now.filter(x => x !== j) : [...now, j])
};
$('hearAll').onclick = () => chooseRows(rows.map((_, j) => j));
$('hearNone').onclick = () => chooseRows([]);
$('hearInvert').onclick = () => {
    const now = heardRows();
    chooseRows(rows.map((_, j) => j).filter(j => !now.includes(j)))
};

ACTIONS.rows = () => {
    $('moreBox').open = $('hearBox').open = true;
    $('hearBox').scrollIntoView({ block: 'center' })
};

let hearFor = null;
function showHeard() {
    $('hearBox').hidden = rows.length < 2;
    if (hearFor !== rows) {
        hearFor = rows;
        $('hearList').replaceChildren(...rows.map((r, j) => {
            const label = document.createElement('label'),
                box = document.createElement('input'),
                name = document.createElement('span');
            box.setAttribute('type', 'checkbox');
            box.onchange = () => toggleRow(j);
            name.textContent = name.title = j + 1 + ' ' + r.name;
            label.append(box, name);
            return label
        }))
    }
    const boxes = $('hearList').querySelectorAll('input');
    rows.forEach((r, j) => boxes[j].checked = isHeard(r));
    const heard = heardRows().length;
    $('hearNow').textContent = heard + ' of ' + rows.length;
    $('hearSome').textContent = 'You hear ' + heard + ' of ' + rows.length + ' rows';
    $('hearSome').hidden = heard === rows.length
}
const refreshBeforeRows = refresh;
refresh = function() {
    refreshBeforeRows();
    showHeard()
};

// A name beside the letters is a switch too.
$('grid').addEventListener('click', e => {
    const box = $('grid').getBoundingClientRect(),
        x = e.clientX - box.left,
        j = viewOrder()[Math.floor((e.clientY - box.top) / (cell < 12 ? 15 : 25))];
    if (rows.length > 1 && x >= treeRoom && x < left - 4 && j !== undefined) toggleRow(j)
});
