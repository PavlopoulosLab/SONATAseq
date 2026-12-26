'use strict';
// A tree of the rows by neighbor joining (Saitou and Nei, 1987), rooted halfway along its longest path.
(() => {
    const SS = globalThis.SS ||= {};

    // One minus the share of equal letters, over the columns where both rows have one. 1 where they share no column.
    SS.rowDistances = seqs => {
        const D = seqs.map(() => Array(seqs.length).fill(0));
        for (let a = 0; a < seqs.length; a++)
            for (let b = a + 1; b < seqs.length; b++) {
                let both = 0,
                    equal = 0;
                for (let i = 0; i < seqs[a].length; i++) {
                    if (SS.isGap(seqs[a][i]) || SS.isGap(seqs[b][i])) continue;
                    both++;
                    if (seqs[a][i] === seqs[b][i]) equal++
                }
                D[a][b] = D[b][a] = both ? 1 - equal / both : 1
            }
        return D
    };

    // Nodes are { row } for a leaf and { children } for a branching. `length` is the distance to the parent.
    SS.neighborJoining = distances => {
        const D = distances.map(r => [...r]),
            links = [], // the unrooted tree: links[node] = [[other, length], ...]
            join = (a, b, d) => {
                (links[a] ??= []).push([b, d]);
                (links[b] ??= []).push([a, d])
            },
            n = D.length;
        let live = D.map((_, i) => i);
        if (n < 2) return n ? { row: 0 } : null;
        while (live.length > 2) {
            const sum = new Map(live.map(i => [i, live.reduce((s, k) => s + D[i][k], 0)]));
            let best = Infinity,
                a = 0,
                b = 0;
            for (const i of live)
                for (const j of live) {
                    if (j <= i) continue;
                    const q = (live.length - 2) * D[i][j] - sum.get(i) - sum.get(j);
                    if (q < best - 1e-12) [best, a, b] = [q, i, j]
                }
            const u = D.length,
                toA = Math.min(D[a][b], Math.max(0, D[a][b] / 2 + (sum.get(a) - sum.get(b)) / (2 * (live.length - 2)))),
                row = [];
            for (const k of live) row[k] = Math.max(0, (D[a][k] + D[b][k] - D[a][b]) / 2);
            row[u] = 0;
            for (const k of live) D[k][u] = row[k];
            D.push(row);
            join(a, u, toA);
            join(b, u, D[a][b] - toA);
            live = [...live.filter(k => k !== a && k !== b), u]
        }
        join(live[0], live[1], D[live[0]][live[1]]);

        const farthest = from => {
            const seen = new Map([[from, [0, null]]]),
                queue = [from];
            let far = from;
            for (const x of queue)
                for (const [y, d] of links[x])
                    if (!seen.has(y)) {
                        seen.set(y, [seen.get(x)[0] + d, x]);
                        queue.push(y);
                        if (y < n && seen.get(y)[0] > seen.get(far)[0]) far = y
                    }
            return { far, seen }
        };
        const one = farthest(0).far,
            { far, seen } = farthest(one),
            half = seen.get(far)[0] / 2;
        // Walk back from the far end to the link that holds the middle.
        let low = far === one ? links[one][0][0] : far,
            high = far === one ? one : seen.get(far)[1];
        while (seen.get(high)[0] > half && seen.get(high)[1] !== null) [low, high] = [high, seen.get(high)[1]];
        const below = Math.max(0, seen.get(low)[0] - half),
            above = Math.max(0, half - seen.get(high)[0]),
            grow = (x, parent, length) => {
                const kids = links[x].filter(([y]) => y !== parent);
                return x < n ? { row: x, length } : { length, children: kids.map(([y, d]) => grow(y, x, d)) }
            };
        return { length: 0, children: [grow(high, low, above), grow(low, high, below)] }
    };

    SS.treeLeaves = node => node.children ? node.children.flatMap(SS.treeLeaves) : [node.row];
    const label = s => /^[\w.|-]+$/.test(s) ? s : "'" + s.replace(/'/g, "''") + "'",
        write = (node, names) => (node.children ? '(' + node.children.map(c => write(c, names) + ':' + c.length.toFixed(5)).join(',') + ')' : label(names[node.row]));
    SS.newick = (tree, names) => write(tree, names) + ';\n';

    // The tree itself as music, read outwards from the root: every branch is one note. A note begins where its
    // branch begins and lasts as long as the branch, so sister lineages sound together, and `depth` counts the
    // branching points between it and the root. Distances are the tree's own; the caller fits them to a span of time.
    SS.treeMusic = tree => {
        const notes = [];
        let span = 0;
        const walk = (node, at, depth) => {
            const length = node === tree ? 0 : node.length ?? 0;
            if (node !== tree) {
                const under = SS.treeLeaves(node);
                notes.push({ at, length, depth, row: node.children ? null : node.row, under, leaves: under.length });
                span = Math.max(span, at + length)
            }
            if (node.children)
                for (const c of node.children) walk(c, at + length, depth + 1)
        };
        if (tree) walk(tree, 0, 0);
        return { span: span || 1, notes }
    }
})();
