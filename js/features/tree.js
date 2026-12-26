'use strict';
// The tree of the rows beside the alignment, and hearing one branch against another.
let treeFor = null,
    treeNow = null,
    branches = [],
    treeSpots = [],
    mixBefore = null;
const TREE_LETTERS = 2e8;

// Null when there are too few rows, or too many to compare quickly.
function rowTree() {
    if (treeFor === rows) return treeNow;
    treeFor = rows;
    treeNow = rows.length < 3 || rows.length > 300 || rows.length ** 2 / 2 * L > TREE_LETTERS ? null : SS.neighborJoining(SS.rowDistances(rows.map(r => r.seq)));
    branches = [];
    const collect = node => {
        if (!node.children) return;
        const list = SS.treeLeaves(node).sort((a, b) => a - b);
        if (node !== treeNow && list.length < rows.length) branches.push({ node, list });
        node.children.forEach(collect)
    };
    if (treeNow) collect(treeNow);
    return treeNow
}
const treeShown = () => look('rowOrder') === 'Tree' && !!rowTree();
const treeRoomFor = width => treeShown() ? Math.round(Math.min(110, width * .16)) : 0;

// Draws into the room left of the names. `line` gives the height of a row's middle.
function drawTree(g, room, step) {
    treeSpots = [];
    if (!room) return;
    const line = new Map(viewOrder().map((j, k) => [j, (k + .5) * step])),
        deepest = (n, d = 0) => n.children ? Math.max(...n.children.map(c => deepest(c, d + c.length))) : d,
        scale = (room - 14) / (deepest(treeNow) || 1),
        chosen = branches[num('branch')]?.node,
        walk = (node, x, inside) => {
            const color = inside ? teal : P.label,
                w = inside ? 2 : 1;
            if (!node.children) {
                rect(g, P.grid, x + 2, line.get(node.row), Math.max(0, room - 6 - x - 2), 1);
                return line.get(node.row)
            }
            const ys = node.children.map(c => {
                    const on = inside || c === chosen,
                        end = x + c.length * scale,
                        y = walk(c, end, on);
                    rect(g, on ? teal : P.label, x, y - (on ? 1 : .5), Math.max(1, end - x), on ? 2 : 1);
                    return y
                }),
                y = (ys[0] + ys.at(-1)) / 2;
            rect(g, color, x - w / 2, Math.min(...ys), w, Math.max(...ys) - Math.min(...ys));
            treeSpots.push({ x, y, node });
            return y
        };
    walk(treeNow, 3, treeNow === chosen)
}

const shortNames = list => list.slice(0, 4).map(j => rows[j].name.slice(0, 24)).join(', ') + (list.length > 4 ? ' and ' + (list.length - 4) + ' more' : '');
function fillBranches() {
    const tree = rowTree();
    $('treeBox').hidden = rows.length < 3;
    $('fewRows').hidden = rows.length > 2;
    $('treeNote').textContent = tree ? '' : 'This alignment is too large to compare every pair of rows here.';
    $('treeWorks').hidden = !tree;
    $('treeHear').disabled = !tree;
    $('branch').replaceChildren(...branches.map((b, k) => new Option(b.list.length + ' rows: ' + shortNames(b.list), k)));
    $('branch').value = '0'
}
// The mixer as it was before the first branch was heard.
const keepMix = () => mixBefore ??= rows.map(({ mute, solo, pan, level }) => ({ mute, solo, pan, level }));
function hearBranch(how) {
    const list = branches[num('branch')]?.list;
    if (!list) return;
    const on = playing;
    keepMix();
    if (how === 'sides') rows.forEach((r, j) => r.pan = list.includes(j) ? -70 : 70);
    else rows.forEach((r, j) => r.pan = mixBefore[j].pan);
    chooseRows(rows.map((_, j) => j).filter(j => how === 'sides' || list.includes(j) === (how === 'only')));
    // While music is on, it goes on from where it is.
    if (!on) hearIt()
}
// The tree as music: every branch a note, the root first. Pitch rises with the distance from the root in
// branching points, and a branch sits where its sequences sit in the picture, from left to right.
const TREE_SECONDS = 7;
function treeNotes() {
    const tree = rowTree();
    if (!tree) return [];
    const { span, notes } = SS.treeMusic(tree),
        order = viewOrder(),
        deep = Math.max(...notes.map(n => n.depth)),
        // Where a branch sits from left to right: the middle of its own sequences in the picture.
        seat = under => {
            if (order.length < 2) return 0;
            const mid = under.reduce((s, j) => s + order.indexOf(j), 0) / under.length;
            return clamp(2 * mid / (order.length - 1) - 1, -1, 1)
        };
    return notes.map(n => ({
        at: n.at / span * TREE_SECONDS,
        l: Math.max(.16, n.length / span * TREE_SECONDS),
        p: fitKey(Math.round(42 + 36 * (n.depth - 1) / Math.max(1, deep - 1))),
        pan: seat(n.under),
        leaves: n.leaves,
        row: n.row
    }))
}
// The sound of the tree while it lasts.
let treeOut = null;
function hushTree() {
    treeOut?.vol.disconnect();
    treeOut = null
}
silenceListeners.push(hushTree);
async function hearTree() {
    const list = treeNotes();
    if (!list.length) return;
    await audio();
    // This also ends a tree that still sounds.
    silence();
    const o = treeOut = routing(ctx),
        now = ctx.currentTime + .1;
    for (const n of list) sound(o, { sound: n.row === null ? 'Pad' : liveSound(), p: n.p, l: n.l, v: (n.row === null ? .5 : .8) * num('volume') / 100, pan: n.pan }, now + n.at);
    setTimeout(() => {
        if (treeOut === o) hushTree()
    }, (TREE_SECONDS + 3) * 1000)
}
$('treeHear').onclick = () => hearTree().catch(e => tell(e.message));
$('branchOnly').onclick = () => hearBranch('only');
$('branchRest').onclick = () => hearBranch('rest');
$('branchSides').onclick = () => hearBranch('sides');
$('branchBack').onclick = () => {
    if (!mixBefore) return;
    rows.forEach((r, j) => Object.assign(r, mixBefore[j]));
    mixBefore = null;
    mixer();
    refresh()
};
$('branch').onchange = () => draw();
$('treeShow').onclick = () => {
    $('rowOrder').value = treeShown() ? 'As loaded' : 'Tree';
    showTreeButton();
    draw()
};
const showTreeButton = () => $('treeShow').textContent = treeShown() ? 'Hide the tree' : 'Show beside the alignment';
$('rowOrder').addEventListener('change', showTreeButton);
$('newick').onclick = () => SS.download('rows.nwk', SS.newick(rowTree(), rows.map(r => r.name)));
// A branching point is a button too.
$('grid').addEventListener('click', e => {
    if (!treeRoom) return;
    const box = $('grid').getBoundingClientRect(),
        x = e.clientX - box.left,
        y = e.clientY - box.top;
    if (x >= treeRoom) return;
    const [spot] = treeSpots.filter(s => s.node !== treeNow).map(s => ({ ...s, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d);
    if (!spot || spot.d > 40) return;
    $('branch').value = String(branches.findIndex(b => b.node === spot.node));
    hearBranch('only')
});
const loadBeforeTree = load;
load = function(src, title) {
    mixBefore = null;
    loadBeforeTree(src, title);
    fillBranches()
};
const refreshBeforeTree = refresh;
refresh = function() {
    refreshBeforeTree();
    showTreeButton()
};
