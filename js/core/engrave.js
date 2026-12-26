'use strict';
// Engraves a score plan (js/core/musicxml.js) as A4 pages: clefs, bars, note heads, stems, beams, rests and ties.
// Pages are figures (js/core/figures.js), so they become SVG, PDF or images. Every sign is drawn here; no music font is needed.
(() => {
    const SS = globalThis.SS ||= {},
        INK = '#04121f',
        SOFT = '#4a5d7c',
        WIDTH = 210 / 25.4 * 96,
        HEIGHT = 297 / 25.4 * 96,
        MARGIN = 48,
        LABEL = 84,
        FLAGS = { eighth: 1, '16th': 2, '32nd': 3, '64th': 4 },
        // Staff position of a letter, counted in steps from C0.
        STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 },
        // Steps from C0 of the bottom line.
        BOTTOM = { G: 30, F: 18, drums: 30 };

    // Points along lines and Bezier curves: [[x, y], [c1x, c1y, c2x, c2y, x, y], ...].
    function trace(path, steps = 10) {
        const out = [path[0]];
        for (const p of path.slice(1)) {
            if (p.length === 2) {
                out.push(p);
                continue
            }
            const [x0, y0] = out.at(-1);
            for (let i = 1; i <= steps; i++) {
                const t = i / steps,
                    u = 1 - t,
                    mix = k => u ** 3 * [x0, y0][k] + 3 * u * u * t * p[k] + 3 * u * t * t * p[2 + k] + t ** 3 * p[4 + k];
                out.push([mix(0), mix(1)])
            }
        }
        return out
    }
    // A pen stroke whose width changes along the way.
    function pen(points, widths) {
        const left = [],
            right = [];
        points.forEach(([x, y], i) => {
            const [ax, ay] = points[Math.max(0, i - 1)],
                [bx, by] = points[Math.min(points.length - 1, i + 1)],
                size = Math.hypot(bx - ax, by - ay) || 1,
                at = i / (points.length - 1) * (widths.length - 1),
                k = Math.min(widths.length - 2, Math.floor(at)),
                half = (widths[k] + (widths[k + 1] - widths[k]) * (at - k)) / 2,
                [nx, ny] = [-(by - ay) / size * half, (bx - ax) / size * half];
            left.push([x + nx, y + ny]);
            right.push([x - nx, y - ny])
        });
        return [...left, ...right.reverse()]
    }
    const oval = (rx, ry, turn = 0) => Array.from({ length: 20 }, (_, i) => {
        const a = i / 20 * 2 * Math.PI,
            [x, y] = [rx * Math.cos(a), ry * Math.sin(a)];
        return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]
    });
    const move = (shape, dx, dy) => shape.map(([x, y]) => [x + dx, y + dy]),
        bar = (x, y, w, h, slope = 0) => [[x, y], [x + w, y - slope], [x + w, y - slope + h], [x, y + h]];

    // Signs, in staff spaces.
    const hook = (y, w = .5) => [move(oval(.24, .24), -.38, y), pen(trace([[-.4, y + .1], [-.1, y + .42, .2, y + .2, w, y - .32]]), [.1, .14, .1])],
        restWith = n => [...Array.from({ length: n }, (_, i) => hook(i - .5 * (n - 1) - .45, .5 - i * .16)).flat(), pen([[.5, -.5 * (n - 1) - .77], [.08 - n * .1, .5 * (n - 1) + 1.05]], [.13, .13])];
    const SIGNS = {
        // Around the G line, the second from the bottom.
        G: [
            pen(trace([[.05, .55], [-.7, .5, -.72, -.62, .2, -.66], [1.3, -.68, 1.42, 1, .1, 1.02], [-1.25, 1.02, -1.8, -.1, -1.3, -1.05], [-.8, -2, .62, -2.6, .66, -4], [.66, -4.75, .3, -5.05, .08, -4.75], [-.4, -4.1, -.32, -3.4, -.2, -2.7], [0, -1.5, .3, .7, .46, 1.9], [.55, 2.8, -.45, 2.95, -.7, 2.35]], 12), [.08, .2, .36, .3, .2, .36, .42, .3, .3, .34, .12, .26, .22, .14, .14, .14, .12, .08]),
            move(oval(.34, .34), -.5, 2.2)
        ],
        // Around the F line, the second from the top.
        F: [move(oval(.36, .36), -.85, .08), pen(trace([[-1.12, -.05], [-1.05, -1.05, .75, -1.35, .85, .1], [.9, 1.3, -.2, 2.1, -1.25, 2.6]], 14), [.08, .16, .26, .44, .3, .16, .04]), move(oval(.19, .19), 1.4, -.5), move(oval(.19, .19), 1.4, .5)],
        drums: [bar(-.55, -1, .34, 2), bar(.15, -1, .34, 2)],
        sharp: [bar(-.24, -1.3, .11, 2.75), bar(.14, -1.45, .11, 2.75), bar(-.48, -.32, .96, .28, .24), bar(-.48, .58, .96, .28, .24)],
        natural: [bar(-.3, -1.35, .11, 2), bar(.2, -.7, .11, 2), bar(-.3, -.42, .6, .26, .16), bar(-.3, .5, .6, .26, .16)],
        flat: [bar(-.36, -1.75, .11, 2.35), pen(trace([[-.3, -.2], [.1, -.62, .62, -.42, .34, .06], [.2, .3, -.05, .45, -.32, .62]]), [.08, .26, .3, .2, .08])],
        whole: [bar(-.6, 0, 1.2, .5)],
        half: [bar(-.6, -.5, 1.2, .5)],
        quarter: [trace([[-.28, -1.45], [.38, -.62], [.02, -.18, .06, .08, .46, .52], [-.12, .32, -.36, .62, .06, 1.3], [-.72, .92, -.62, .12, .1, .3], [-.36, -.38], [.06, -.8, -.02, -1.05, -.28, -1.45]])],
        eighth: restWith(1),
        '16th': restWith(2),
        '32nd': restWith(3),
        '64th': restWith(4),
        head: [oval(.66, .44, -.36)],
        open: [oval(.68, .46, -.36), 'hole', oval(.54, .22, -.6)],
        wide: [oval(.86, .46), 'hole', oval(.4, .34, .9)],
        flag: [trace([[0, 0], [.12, .95, 1.25, 1.25, .86, 2.75], [.95, 1.85, .4, 1.4, 0, 1.25]])],
        dot: [oval(.17, .17)]
    };

    const steps = (p, flats) => {
        const name = (flats ? ['C', 'D-', 'D', 'E-', 'E', 'F', 'G-', 'G', 'A-', 'A', 'B-', 'B'] : ['C', 'C+', 'D', 'D+', 'E', 'F', 'F+', 'G', 'G+', 'A', 'A+', 'B'])[p % 12];
        return { dia: (Math.floor(p / 12) - 1) * 7 + STEP[name[0]], alter: name[1] === '+' ? 1 : name[1] === '-' ? -1 : 0 }
    };

    // Works out one bar of one part: positions, stems, beams and accidentals. Distances are in staff spaces, up is negative,
    // and 0 is the top line.
    function layBar(pieces, part, plan) {
        const seen = {},
            y = pos => 4 - pos / 2,
            out = pieces.map(piece => {
                if (!piece.chord) return { ...piece, top: 0, low: 4 };
                const notes = piece.chord.map(n => {
                    const { dia, alter } = n.drum ? { dia: n.drum[1] * 7 + STEP[n.drum[0]], alter: 0 } : steps(n.p, plan.flats),
                        shown = seen[dia] ?? 0,
                        sign = n.drum || piece.tieIn || shown === alter ? null : alter === 1 ? 'sharp' : alter === -1 ? 'flat' : 'natural';
                    if (!n.drum) seen[dia] = alter;
                    return { pos: dia - BOTTOM[part.clef], sign, cross: n.drum?.[3] === 'x' }
                }).sort((a, b) => a.pos - b.pos);
                return { ...piece, notes, up: notes[0].pos + notes.at(-1).pos < 8 }
            });
        // Short notes within a beat share a beam.
        const unit = Math.max(plan.beat, 24),
            groups = [];
        let group = null;
        for (const p of out) {
            const joins = p.notes && FLAGS[p.type];
            if (joins && group && Math.floor(group[0].from / unit) === Math.floor(p.from / unit)) group.push(p);
            else group = joins ? [p] : null;
            if (group?.length === 1) groups.push(group)
        }
        for (const g of groups) {
            const mean = g.reduce((s, p) => s + p.notes[0].pos + p.notes.at(-1).pos, 0) / g.length,
                up = mean < 8,
                end = up ? Math.min(4 - 3, ...g.map(p => y(p.notes.at(-1).pos) - 3.3)) : Math.max(3, ...g.map(p => y(p.notes[0].pos) + 3.3));
            for (const p of g) {
                p.up = up;
                if (g.length > 1) p.tip = end
            }
        }
        for (const p of out) {
            if (!p.notes) continue;
            const high = p.notes.at(-1).pos,
                deep = p.notes[0].pos;
            p.tip ??= p.type === 'whole' ? null : p.up ? Math.min(2, y(high) - 3.5) : Math.max(2, y(deep) + 3.5);
            // Neighbors a step apart cannot share a side of the stem.
            const order = p.up ? p.notes : [...p.notes].reverse();
            order.forEach((n, i) => n.aside = i > 0 && Math.abs(n.pos - order[i - 1].pos) < 2 && !order[i - 1].aside);
            // Accidentals step to the left until they do not touch.
            const taken = [];
            for (const n of [...p.notes].reverse()) {
                if (!n.sign) continue;
                let lane = 0;
                while (taken[lane] !== undefined && taken[lane] - n.pos < 6) lane++;
                taken[lane] = n.pos;
                n.lane = lane
            }
            p.top = Math.min(y(high) - (p.up ? .6 : 1.4), p.up && p.tip !== null ? p.tip : 9);
            p.low = Math.max(y(deep) + (p.up ? 1.4 : .6), !p.up && p.tip !== null ? p.tip : 0)
        }
        const threes = {};
        for (const p of out) if (p.triplet) (threes[Math.floor(p.from / plan.beat)] ??= []).push(p);
        return { pieces: out, groups: groups.filter(g => g.length > 1), threes: Object.values(threes) }
    }

    SS.engrave = (plan, { subtitle = '' } = {}) => {
        const { parts, bars, bar: length } = plan,
            laid = parts.map(part => part.measures.map(m => layBar(m, part, plan))),
            silent = parts.map(part => part.measures.map(m => m.every(p => !p.chord)));
        // Room for the closest two notes of any bar decides how many bars fit on a line.
        let closest = length;
        for (let m = 0; m < bars; m++) {
            const at = [...new Set(parts.flatMap((part, k) => silent[k][m] ? [] : part.measures[m].map(p => p.from)))].sort((a, b) => a - b);
            for (let i = 1; i < at.length; i++) closest = Math.min(closest, at[i] - at[i - 1])
        }
        let space = 6,
            systems;
        const layout = () => {
            const room = WIDTH - 2 * MARGIN - LABEL,
                fits = Math.max(1, Math.min(8, Math.floor((room - 7 * space) / Math.max(12 * space, (length / closest * 2.7 + 3) * space))));
            systems = [];
            for (let from = 0; from < bars; from += fits) {
                const to = Math.min(bars, from + fits);
                let y = 0;
                const staves = parts.map((_, k) => {
                    let top = -1,
                        low = 5;
                    for (let m = from; m < to; m++)
                        for (const p of laid[k][m].pieces) {
                            top = Math.min(top, p.top - (p.triplet ? 1.8 : 0));
                            low = Math.max(low, p.low)
                        }
                    y += k ? Math.max(1.8, -top + .6) : -top;
                    const at = y;
                    y += Math.max(4, low);
                    return at * space
                });
                systems.push({ from, to, fits, staves, height: y * space })
            }
            return Math.max(...systems.map(s => s.height))
        };
        const inner = HEIGHT - 2 * MARGIN - 70,
            tallest = layout();
        if (tallest > inner) {
            space *= inner / tallest * .97;
            layout()
        }
        const pages = [];
        let y = Infinity;
        for (const s of systems) {
            const step = s.height + 5.5 * space;
            if (y + s.height > HEIGHT - MARGIN) {
                pages.push([]);
                y = MARGIN + (pages.length === 1 ? 70 : 14)
            }
            s.page = pages.length - 1;
            s.y = y;
            // The first line of music also holds the meter, and the last one may be short.
            s.x = MARGIN + LABEL + (s.from ? 4 : 7) * space;
            s.barWidth = (WIDTH - MARGIN - s.x) / (s.to - s.from < s.fits && s.from ? s.fits : s.to - s.from);
            pages.at(-1).push(s);
            y += step
        }
        const inBar = (s, m, from) => s.x + (m - s.from) * s.barWidth + 2.3 * space + from / length * (s.barWidth - 2.9 * space);

        function page(number) {
            const items = [],
                line = (points, width = 1, stroke = INK) => items.push({ points, stroke, width }),
                fill = (shape, x, y, flip = 1, color = INK) => items.push({ shape: shape.map(([a, b]) => [x + a * space, y + b * space * flip]), fill: color }),
                sign = (name, x, y, flip) => {
                    let color = INK;
                    for (const shape of SIGNS[name]) shape === 'hole' ? color = '#ffffff' : fill(shape, x, y, flip, color)
                },
                text = (words, x, y, more) => items.push({ text: String(words), x, y, size: 9, fill: INK, ...more });
            if (!number) {
                text(SS.shorten(plan.title, 18, WIDTH - 2 * MARGIN), WIDTH / 2, MARGIN + 14, { size: 18, bold: true, anchor: 'middle' });
                text(SS.shorten(subtitle, 10, WIDTH - 2 * MARGIN), WIDTH / 2, MARGIN + 31, { size: 10, anchor: 'middle', fill: SOFT })
            }
            text('Nucleotune', MARGIN, HEIGHT - 26, { size: 8, fill: SOFT });
            text('Page ' + (number + 1) + ' of ' + pages.length, WIDTH - MARGIN, HEIGHT - 26, { size: 8, fill: SOFT, anchor: 'end' });
            for (const s of pages[number]) {
                const right = s.x + (s.to - s.from) * s.barWidth,
                    left = MARGIN + LABEL,
                    top = s.y + s.staves[0],
                    foot = s.y + s.staves.at(-1) + 4 * space;
                if (s.from) text(s.from + 1, left, top - 1.1 * space, { size: 8, fill: SOFT });
                else {
                    const [x, y] = [left + space, top - 3.4 * space - (laid[0].slice(s.from, s.to).some(b => b.pieces.some(p => p.top < -2)) ? 3 * space : 0)];
                    sign('head', x, y);
                    line([[x + .6 * space, y - .1 * space], [x + .6 * space, y - 2.6 * space]], .12 * space);
                    text('= ' + plan.tempo, x + 1.6 * space, y + .4 * space, { size: 10, bold: true })
                }
                line([[left, top], [left, foot]], 1.2);
                parts.forEach((part, k) => {
                    const y0 = s.y + s.staves[k],
                        at = pos => y0 + (4 - pos / 2) * space;
                    text(SS.shorten(part.name, 9, LABEL - 10), left - 6, y0 + 2 * space + 3, { anchor: 'end' });
                    for (let i = 0; i < 5; i++) line([[left, y0 + i * space], [right, y0 + i * space]], .1 * space);
                    sign(part.clef, left + 1.9 * space, y0 + { G: 3, F: 1, drums: 2 }[part.clef] * space);
                    if (!s.from)
                        for (const [i, n] of [plan.beats, plan.unit].entries()) text(n, left + 4.9 * space, y0 + (1.98 + 2 * i) * space, { size: 2.72 * space, bold: true, anchor: 'middle' });
                    let before = null;
                    for (let m = s.from; m < s.to; m++) {
                        const end = s.x + (m + 1 - s.from) * s.barWidth;
                        if (m === bars - 1) {
                            line([[end - .75 * space, y0], [end - .75 * space, y0 + 4 * space]], .14 * space);
                            line([[end - .22 * space, y0], [end - .22 * space, y0 + 4 * space]], .44 * space)
                        } else line([[end, y0], [end, y0 + 4 * space]], .14 * space);
                        if (silent[k][m]) {
                            sign('whole', end - s.barWidth / 2, y0 + space);
                            before = null;
                            continue
                        }
                        const { pieces, groups, threes } = laid[k][m],
                            stem = p => inBar(s, m, p.from) + (p.up ? .6 : -.6) * space;
                        for (const p of pieces) {
                            const x = inBar(s, m, p.from);
                            if (!p.notes) {
                                sign(p.type, x, y0 + (p.type === 'whole' ? 1 : 2) * space);
                                for (let d = 0; d < p.dots; d++) sign('dot', x + (1.1 + d * .5) * space, y0 + 1.5 * space);
                                before = null;
                                continue
                            }
                            const low = p.notes[0].pos,
                                high = p.notes.at(-1).pos,
                                wide = p.notes.some(n => n.aside);
                            for (let pos = -2; pos >= low; pos -= 2) line([[x - (wide && !p.up ? 2.1 : .95) * space, at(pos)], [x + (wide && p.up ? 2.1 : .95) * space, at(pos)]], .13 * space);
                            for (let pos = 10; pos <= high; pos += 2) line([[x - (wide && !p.up ? 2.1 : .95) * space, at(pos)], [x + (wide && p.up ? 2.1 : .95) * space, at(pos)]], .13 * space);
                            for (const n of p.notes) {
                                const hx = x + (n.aside ? p.up ? 1.2 : -1.2 : 0) * space,
                                    hy = at(n.pos);
                                if (n.cross)
                                    for (const d of [1, -1]) line([[hx - .5 * space, hy - .45 * d * space], [hx + .5 * space, hy + .45 * d * space]], .2 * space);
                                else sign(p.type === 'whole' ? 'wide' : p.type === 'half' ? 'open' : 'head', hx, hy);
                                if (n.sign) sign(n.sign, x - (1.35 + n.lane * 1.05 + (wide && !p.up ? 1.2 : 0)) * space, hy);
                                for (let d = 0; d < p.dots; d++) sign('dot', x + (1.15 + d * .5 + (wide && p.up ? 1.2 : 0)) * space, hy - (n.pos % 2 ? 0 : .5 * space));
                                // Ties run on the side away from the stem.
                                if (p.tieIn) {
                                    const from = before ? before.x + .85 * space : x - 2.2 * space,
                                        to = x - .85 * space,
                                        side = p.up ? 1 : -1,
                                        ty = hy + .55 * side * space,
                                        w = to - from,
                                        arch = b => [from + w * .25, ty + b * side * space, from + w * .75, ty + b * side * space, to, ty];
                                    items.push({ shape: [...trace([[from, ty], arch(1)]), ...trace([[from, ty], arch(.72)]).reverse()], fill: INK })
                                }
                            }
                            if (p.tieOut && m === s.to - 1 && p === pieces.at(-1))
                                for (const n of p.notes) {
                                    const side = p.up ? 1 : -1,
                                        ty = at(n.pos) + .55 * side * space,
                                        from = x + .85 * space,
                                        w = Math.max(space, end - .3 * space - from),
                                        arch = b => [from + w * .3, ty + b * side * space, from + w * .7, ty + b * side * space, from + w, ty + .25 * side * space];
                                    items.push({ shape: [...trace([[from, ty], arch(.95)]), ...trace([[from, ty], arch(.67)]).reverse()], fill: INK })
                                }
                            if (p.tip !== null) {
                                line([[stem(p), at(p.up ? low : high) - (p.up ? .15 : -.15) * space], [stem(p), y0 + p.tip * space]], .13 * space);
                                if (FLAGS[p.type] && !groups.some(g => g.includes(p)))
                                    for (let f = 0; f < FLAGS[p.type]; f++) sign('flag', stem(p), y0 + (p.tip + (p.up ? 1 : -1) * f * .8) * space, p.up ? 1 : -1)
                            }
                            if (p.short) sign('dot', x, p.up ? at(low) + space : at(high) - space);
                            before = { x }
                        }
                        for (const g of groups) {
                            const down = g[0].up ? 1 : -1;
                            for (let level = 1; level <= 4; level++)
                                for (let i = 0; i < g.length; i++) {
                                    if (FLAGS[g[i].type] < level) continue;
                                    let j = i;
                                    while (j + 1 < g.length && FLAGS[g[j + 1].type] >= level) j++;
                                    const y = y0 + (g[0].tip + down * (level - 1) * .75) * space,
                                        [a, b] = i < j ? [stem(g[i]), stem(g[j])] : i ? [stem(g[i]) - 1.1 * space, stem(g[i])] : [stem(g[i]), stem(g[i]) + 1.1 * space],
                                        half = .065 * space;
                                    items.push({ shape: [[a - half, y], [b + half, y], [b + half, y + down * .5 * space], [a - half, y + down * .5 * space]], fill: INK });
                                    i = j
                                }
                        }
                        for (const t of threes) text(3, (inBar(s, m, t[0].from) + inBar(s, m, t.at(-1).from)) / 2, y0 + (Math.min(0, ...t.map(p => p.top)) - .6) * space, { size: 1.6 * space, bold: true, anchor: 'middle' })
                    }
                })
            }
            return { title: plan.title, width: WIDTH, height: HEIGHT, items }
        }

        // Where a moment, in columns, lies on the pages.
        const place = column => {
            const at = Math.max(0, Math.min(bars - 1e-6, column / plan.perBar)),
                m = Math.floor(at),
                s = systems.find(s => m < s.to);
            return { page: s.page, x: inBar(s, m, (at - m) * length), y: s.y + s.staves[0] - space, height: s.staves.at(-1) - s.staves[0] + 6 * space, width: WIDTH, pageHeight: HEIGHT }
        };
        return { count: pages.length, page, place }
    }
})();
