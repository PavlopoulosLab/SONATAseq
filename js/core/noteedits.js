'use strict';
// Changes made by hand to notes that come from a sequence. They are kept apart from the notes, so that every one can be taken back.
// A changed note is named by its part, its column and its number there: { src, i, n, up, by, long, loud, off }.
// `up` is in semitones, `by` and `long` in columns, `loud` is a factor.
// An added note stands on its own: { src, at, length, p, v }, in columns.
globalThis.SS ??= {};
{
    const bound = (x, a, b) => Math.max(a, Math.min(x, b)),
        SHORTEST = .025,
        LOW = 12,
        HIGH = 119;
    // The drums the kit can play, from low to high.
    SS.DRUM_NOTES = [[36, 'Kick'], [37, 'Rim'], [38, 'Snare'], [42, 'Closed hat'], [45, 'Tom'], [46, 'Open hat'], [49, 'Crash'], [52, 'Cymbal'], [53, 'Bell']];

    // The drum nearest to a pitch. Between two, the one further the way it was moved.
    const nearestDrum = (p, up) => SS.DRUM_NOTES.map(d => d[0]).reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) || up > 0 && b - p === p - a ? b : a);
    const keyOf = c => c.src + '|' + c.i + '|' + c.n;
    SS.sameNote = (a, b) => a?.kind === b?.kind && a.index === b.index && a.src === b.src && a.i === b.i && a.n === b.n;

    // Changes `plan` in place: [{ t, a: [note] }], one entry for each column from `from`.
    // Returns the tag of every note in a column that was touched, and the notes that were removed.
    SS.editNotes = (plan, from, dt, changed) => {
        const tags = new Map,
            ghosts = [],
            byColumn = new Map,
            moved = [];
        for (const c of changed) {
            if (c.i < from || c.i >= from + plan.length) continue;
            if (!byColumn.has(c.i)) byColumn.set(c.i, new Map);
            byColumn.get(c.i).set(keyOf(c), c)
        }
        for (const [i, changes] of byColumn) {
            const column = plan[i - from],
                count = {},
                stay = [];
            for (const e of column.a) {
                const n = count[e.src] = (count[e.src] ?? -1) + 1,
                    tag = { kind: 'made', src: e.src, i, n },
                    c = changes.get(keyOf(tag));
                tags.set(e, tag);
                if (!c) {
                    stay.push(e);
                    continue
                }
                // Where it stood before, from which the next step is counted.
                e.from = e.p;
                e.p = bound(e.p + (c.up ?? 0), LOW, HIGH);
                // The same step from another drum, after a change of style, may end where the kit has none.
                if (c.up && e.sound === 'Drums') e.p = nearestDrum(e.p, c.up);
                e.l = Math.max(SHORTEST, e.l + (c.long ?? 0) * dt);
                e.v = bound(e.v * (c.loud ?? 1), .01, 1.5);
                e.hand = true;
                const to = i + (c.by ?? 0);
                if (c.off) ghosts.push(e);
                // Moved out of the range that plays.
                else if (to < from || to >= from + plan.length) continue;
                else if (to === i) stay.push(e);
                else {
                    e.at += plan[to - from].t - column.t;
                    e.i = to;
                    moved.push(e)
                }
            }
            column.a = stay
        }
        for (const e of moved) plan[e.i - from].a.push(e);
        return { tags, ghosts }
    };

    // Joins a change to the ones a note already has. A note without any change left is dropped from the list.
    SS.changeNote = (changed, mode, tag, patch) => {
        const mine = c => c.mode === mode && SS.sameNote({ ...tag, kind: '' }, { ...c, kind: '', index: tag.index }),
            next = patch && { mode, src: tag.src, i: tag.i, n: tag.n, ...changed.find(mine), ...patch },
            rest = changed.filter(c => !mine(c)),
            bare = !next || !next.up && !next.by && !next.long && (next.loud ?? 1) === 1 && !next.off;
        return bare ? rest : [...rest, next]
    };

    const whole = (x, a, b) => Number.isFinite(x) ? bound(Math.round(x), a, b) : 0,
        isWhole = (x, top) => Number.isInteger(x) && x >= 0 && x < top,
        PART = /^(Row \d{1,5}|Harmony|Bass|Kit)$/,
        MOST = 5000;
    // Edits from a file, without anything that does not belong. `length` is the number of columns.
    SS.safeEdits = (x, length, modes) => ({
        changed: (Array.isArray(x?.changed) ? x.changed : []).filter(c => c && modes.includes(c.mode) && PART.test(c.src) && isWhole(c.i, length) && isWhole(c.n, 100)).slice(0, MOST).map(c => ({
            mode: c.mode, src: c.src, i: c.i, n: c.n,
            up: whole(c.up, LOW - HIGH, HIGH - LOW),
            by: whole(c.by, -length, length),
            long: Number.isFinite(c.long) ? bound(c.long, -64, 64) : 0,
            loud: Number.isFinite(c.loud) ? bound(c.loud, .05, 20) : 1,
            off: c.off === true
        })),
        added: (Array.isArray(x?.added) ? x.added : []).filter(n => n && modes.includes(n.mode) && PART.test(n.src) && isWhole(n.at, length) && n.length > 0 && n.length <= 64 && isWhole(n.p, HIGH + 1) && n.p >= LOW && n.v > 0 && n.v <= 1.5).slice(0, MOST).map(({ mode, src, at, length, p, v }) => ({ mode, src, at, length, p, v }))
    })
}
