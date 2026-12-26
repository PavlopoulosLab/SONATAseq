'use strict';
// Publication figures. Each is a list of drawing items, written out as SVG or PDF.
// One unit is 1/96 inch, so a page of WIDTH units is 180 mm, a full journal page column.
(() => {
    const SS = globalThis.SS ||= {};
    const WIDTH = 180 / 25.4 * 96,
        INK = '#04224a',
        MUTED = '#4a5d7c',
        RULE = '#cbd7e8',
        TEAL = '#009688',
        AMBER = '#c77700',
        PINK = '#c2255c',
        GREY = '#9aa8bd',
        GAP = '#edf1f7';
    const LETTERS = { A: '#14a595', C: '#7fb0f2', G: '#ab90ee', T: '#f68b42', U: '#f68b42' };

    // Helvetica advance widths for characters 32 to 126, in thousandths of the size.
    const ADVANCE = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, ...Array(10).fill(556), 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
    SS.textWidth = (text, size) => Array.from(text).reduce((w, c) => w + (c === '…' ? 1000 : ADVANCE[c.codePointAt(0) - 32] ?? 600), 0) * size / 1000;

    const shorten = SS.shorten = (text, size, room) => {
        if (SS.textWidth(text, size) <= room) return text;
        const letters = Array.from(text);
        while (letters.length && SS.textWidth(letters.join('') + '…', size) > room) letters.pop();
        return letters.join('') + '…'
    };

    // Other letters get the hue the studio uses on screen: hsl(code * 47, 59%, 74%).
    const letterColour = SS.letterColor = x => {
        if (LETTERS[x]) return LETTERS[x];
        const hue = x.charCodeAt(0) * 47 % 360,
            part = n => {
                const k = (n + hue / 30) % 12;
                return Math.round(255 * (.74 - .59 * .26 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
            };
        return '#' + part(0) + part(8) + part(4)
    };

    function canvas(title) {
        const items = [];
        return {
            items,
            rect: (x, y, w, h, fill, more) => items.push({ x, y, w, h, fill, ...more }),
            line: (points, stroke, width = 1) => items.push({ points, stroke, width }),
            text: (text, x, y, more) => items.push({ text: String(text), x, y, size: 9, fill: MUTED, ...more }),
            page: height => ({ title, width: WIDTH, height, items })
        }
    }

    function ticks(low, high, count = 4) {
        const rough = (high - low) / count || 1,
            power = 10 ** Math.floor(Math.log10(rough)),
            step = [1, 2, 2.5, 5, 10].find(s => s * power >= rough * .999) * power,
            out = [];
        for (let k = Math.ceil(low / step - 1e-9); k * step <= high + step * 1e-6; k++) out.push(+(k * step).toPrecision(12));
        return out
    }

    // Tick labels for column numbers: the first, the last and round numbers between them.
    function columnTicks(from, to) {
        const first = from + 1,
            last = to + 1,
            space = (last - first) / 12;
        return [...new Set([first, ...ticks(first, last, 7).filter(t => Number.isInteger(t) && t - first > space && last - t > space), last])]
    }

    // `color` gives a letter's color in a column, or null for none. Without it each letter has its own.
    SS.alignmentFigure = ({ rows, reference, from, to, cols, palette, color = letterColour }) => {
        const PER_LINE = 60,
            NAMES = 104,
            TOTALS = 34,
            cell = (WIDTH - NAMES - TOTALS) / PER_LINE,
            rowHeight = 13.5,
            blockHeight = 27 + rows.length * rowHeight + 30,
            blocks = Math.ceil((to - from + 1) / PER_LINE),
            MOST = 2600;
        if (blocks * blockHeight + 30 > MOST) throw Error('This figure is too long. With these rows, choose a range of up to ' + Math.max(1, Math.floor((MOST - 30) / blockHeight)) * PER_LINE + ' columns.');
        const c = canvas('Alignment, columns ' + (from + 1) + ' to ' + (to + 1)),
            isGap = x => '-.*'.includes(x),
            totals = rows.map(r => Array.from(r.seq.slice(0, from)).filter(x => !isGap(x)).length);
        let y = 0;
        for (let start = from; start <= to; start += PER_LINE) {
            const end = Math.min(to, start + PER_LINE - 1),
                left = i => NAMES + (i - start) * cell,
                top = y + 24;
            for (let i = start; i <= end; i++)
                if (i === from || (i + 1) % 10 === 0) c.text(i + 1, left(i) + cell / 2, y + 10, { anchor: 'middle', size: 8 });
            for (let i = start; i <= end; i++) {
                if (cols[i].snv) c.rect(left(i) + cell / 2 - 2, y + 13, 4, 8, PINK, { part: 'variant', column: i });
                if (cols[i].low) c.rect(left(i), y + 21.5, cell, 2, AMBER, { part: 'low', column: i })
            }
            rows.forEach((r, j) => {
                const at = top + j * rowHeight,
                    piece = r.seq.slice(start, end + 1);
                c.text(shorten(r.name, 9, NAMES - 8), 0, at + 9.5, { fill: INK, bold: j === reference });
                const inks = new Map();
                Array.from(piece).forEach((x, k) => {
                    const fill = isGap(x) ? GAP : color(x, start + k),
                        ink = palette && fill && SS.inkOn(fill) === '#ffffff' ? '#ffffff' : INK;
                    if (fill) c.rect(left(start + k) + .3, at, cell - .6, rowHeight - 1.5, fill);
                    if (!inks.has(ink)) inks.set(ink, []);
                    inks.get(ink).push(k)
                });
                for (const [fill, list] of inks) c.items.push({ letters: list.map(k => piece[k]).join(''), xs: list.map(k => left(start + k) + cell / 2), y: at + 9, size: 8.5, fill });
                Array.from(piece).forEach((x, k) => {
                    const ref = rows[reference].seq[start + k];
                    if (!isGap(x) && !isGap(ref) && x !== ref) c.rect(left(start + k) + 1, at + rowHeight - 3, cell - 2, 1.3, INK, { part: 'difference', column: start + k })
                });
                totals[j] += Array.from(piece).filter(x => !isGap(x)).length;
                c.text(totals[j], WIDTH, at + 9.5, { anchor: 'end', size: 8 })
            });
            const base = top + rows.length * rowHeight + 17;
            c.text('Consensus share', 0, base - 3, { size: 8 });
            for (let i = start; i <= end; i++) c.rect(left(i) + .3, base - 15 * cols[i].share, cell - .6, 15 * cols[i].share, TEAL, { part: 'share', column: i });
            y += blockHeight
        }
        const shown = cols.slice(from, to + 1),
            keys = [[INK, 'Underline: differs from ' + shorten(rows[reference].name, 8, 130) + ' (bold)']];
        if (shown.some(x => x.snv)) keys.push([PINK, 'Imported SNV']);
        if (shown.some(x => x.low)) keys.push([AMBER, 'Low complexity']);
        let x = NAMES;
        for (const [fill, label] of keys) {
            c.rect(x, y + 6, 9, fill === INK ? 1.5 : 7, fill);
            c.text(label, x + 13, y + 12.5, { size: 8 });
            x += SS.textWidth(label, 8) + 30
        }
        if (palette) c.text('Colors: ' + palette, x, y + 12.5, { size: 8 });
        return c.page(y + 20)
    };

    SS.profileFigure = ({ from, to, cols }) => {
        const shown = cols.slice(from, to + 1),
            LEFT = 46,
            plot = WIDTH - LEFT - 4,
            size = Math.ceil(shown.length / 300),
            count = Math.ceil(shown.length / size),
            slot = plot * size / shown.length,
            c = canvas('Column profile, columns ' + (from + 1) + ' to ' + (to + 1)),
            x = i => LEFT + (i - from) * plot / shown.length;
        let y = 4;
        const lane = (name, key, fill) => {
            if (!shown.some(v => v[key])) return;
            c.text(name, LEFT, y + 8, { size: 8 });
            shown.forEach((v, k) => {
                const room = plot / shown.length,
                    width = Math.min(24, Math.max(.8, room));
                if (v[key]) c.rect(x(from + k) + Math.max(0, room - width) / 2, y + 11, width, 6, fill, { part: key })
            });
            y += 24
        };
        lane('Imported SNVs', 'snv', PINK);
        lane('Low complexity', 'low', AMBER);
        const top = Math.max(1, ...shown.map(v => v.h)),
            panels = [['Consensus share', 'share', 0, 1], ['Entropy (bits)', 'h', 0, ticks(0, top).at(-1) >= top - 1e-9 ? ticks(0, top).at(-1) : ticks(0, top).at(-1) + ticks(0, top)[1]]];
        if (shown.some(v => v.missing)) panels.push(['Missing share', 'missing', 0, 1]);
        if (shown.some(v => v.ges !== null)) panels.push(['Reference GES score', 'ges', -5, 15]);
        for (const [name, key, low, high] of panels) {
            const H = 66,
                head = y + 16,
                at = v => head + H * (high - v) / (high - low);
            c.text(name, LEFT, y + 10, { fill: INK, bold: true });
            for (const t of key === 'ges' ? [-5, 0, 5, 10, 15] : ticks(low, high, 2)) {
                c.line([[LEFT, at(t)], [LEFT + plot, at(t)]], t === 0 ? MUTED : RULE, .75);
                c.text(t, LEFT - 6, at(t) + 3, { anchor: 'end', size: 8 })
            }
            for (let k = 0; k < count; k++) {
                const values = shown.slice(k * size, (k + 1) * size).map(v => v[key]).filter(v => v !== null);
                if (!values.length) continue;
                const mean = values.reduce((a, b) => a + b) / values.length,
                    space = Math.min(1, slot * .15),
                    room = Math.min(slot, plot - k * slot) - space,
                    width = Math.min(24, Math.max(.4, room));
                c.rect(LEFT + k * slot + space / 2 + Math.max(0, room - width) / 2, Math.min(at(0), at(mean)), width, Math.abs(at(mean) - at(0)), TEAL, { part: name })
            }
            y = head + H + 12
        }
        for (const t of columnTicks(from, to)) c.text(t, x(t - 1) + plot / shown.length / 2, y + 2, { anchor: t === to + 1 && shown.length > 40 ? 'end' : 'middle', size: 8 });
        c.text('Alignment column' + (size > 1 ? ' (each bar is the mean of ' + size + ' columns)' : ''), LEFT + plot / 2, y + 17, { anchor: 'middle' });
        return c.page(y + 24)
    };

    SS.spectrumFigure = ({ spec, residues }) => {
        if (!residues) throw Error('The reference has no letters in this range, so there is no periodicity to draw.');
        const LEFT = 54,
            plot = WIDTH - LEFT - 10,
            H = 170,
            TOP = 22,
            peak = spec.reduce((a, b) => b[2] > a[2] ? b : a),
            marks = ticks(0, peak[2] || 1),
            high = marks.at(-1) >= peak[2] ? marks.at(-1) : marks.at(-1) + marks[1],
            x = f => LEFT + f * 2 * plot,
            y = p => TOP + H * (1 - p / high),
            c = canvas('Periodicity of ' + residues + ' residues');
        for (const t of marks.at(-1) === high ? marks : [...marks, high]) {
            c.line([[LEFT, y(t)], [LEFT + plot, y(t)]], t ? RULE : MUTED, .75);
            c.text(t.toPrecision(2) * 1, LEFT - 6, y(t) + 3, { anchor: 'end', size: 8 })
        }
        // Keep the tallest value for each half unit of width, so no peak is lost.
        const best = new Map;
        for (const [f, , p] of spec) {
            const slot = Math.round(x(f) * 2);
            if (!best.has(slot) || p > best.get(slot)[1]) best.set(slot, [x(f), p])
        }
        c.line(Array.from(best.values(), ([at, p]) => [at, y(p)]), TEAL, 1.2);
        if (peak[2] > 1e-12) {
            const label = 'Tallest value: period ' + peak[1].toPrecision(3) + ' residues',
                right = x(peak[0]) + 8 + SS.textWidth(label, 9) < WIDTH;
            c.text(label, x(peak[0]) + (right ? 6 : -6), y(peak[2]) - 5, { fill: INK, anchor: right ? 'start' : 'end' })
        }
        for (const f of [0, .1, .2, .3, .4, .5]) {
            c.text(f, x(f), TOP + H + 14, { anchor: 'middle', size: 8 });
            if (f) c.text(+(1 / f).toFixed(1), x(f), TOP + H + 40, { anchor: 'middle', size: 8 })
        }
        c.text('Cycles per residue', LEFT + plot / 2, TOP + H + 26, { anchor: 'middle' });
        c.text('Period (residues)', LEFT + plot / 2, TOP + H + 52, { anchor: 'middle' });
        c.text('Power', 9, TOP + H / 2, { anchor: 'middle', turn: true });
        return c.page(TOP + H + 60)
    };

    SS.notesFigure = ({ notes, duration }) => {
        if (!notes.length) throw Error('No notes sound in this range, so there is nothing to draw.');
        if (notes.length > 20000) throw Error('This range has ' + notes.length.toLocaleString('en') + ' notes. Choose a shorter one, up to 20,000 notes.');
        const pitched = notes.filter(n => !n.drum),
            drums = notes.filter(n => n.drum),
            low = 12 * Math.floor(Math.min(...pitched.map(n => n.p), 60) / 12),
            high = Math.max(low + 12, 12 * Math.ceil((Math.max(...pitched.map(n => n.p), 60) + 1) / 12)),
            LEFT = 46,
            TOP = 24,
            H = 190,
            plot = WIDTH - LEFT - 10,
            step = H / (high - low),
            x = t => LEFT + t / duration * plot,
            y = p => TOP + (high - p) * step,
            c = canvas('Notes over time');
        let bottom = TOP + H;
        for (let p = low; p <= high; p += 12) {
            c.line([[LEFT, y(p)], [LEFT + plot, y(p)]], RULE, .75);
            c.text('C' + (p / 12 - 1), LEFT - 6, y(p) + 3, { anchor: 'end', size: 8 })
        }
        for (const band of [true, false])
            for (const n of pitched)
                if (!!n.band === band) c.rect(x(n.at), y(n.p) - Math.max(1.6, step * .8) / 2, Math.max(.6, Math.min(n.l, duration - n.at) / duration * plot - .3), Math.max(1.6, step * .8), band ? GREY : TEAL, { part: band ? 'band' : 'note' });
        if (drums.length) {
            c.text('Drums', LEFT - 6, bottom + 14, { anchor: 'end', size: 8 });
            for (const n of drums) c.rect(x(n.at), bottom + 7, .9, 8, n.band ? GREY : TEAL, { part: 'drum' });
            bottom += 18
        }
        c.line([[LEFT, bottom + 4], [LEFT + plot, bottom + 4]], MUTED, .75);
        for (const t of ticks(0, duration, 7)) c.text(t, x(t), bottom + 16, { anchor: 'middle', size: 8 });
        c.text('Time (s)', LEFT + plot / 2, bottom + 30, { anchor: 'middle' });
        c.text('Pitch', 9, TOP + H / 2, { anchor: 'middle', turn: true });
        if (notes.some(n => n.band)) {
            let at = LEFT;
            for (const [fill, label] of [[TEAL, 'Sequence notes'], [GREY, 'Generated band']]) {
                c.rect(at, 4, 9, 7, fill);
                c.text(label, at + 13, 10.5, { size: 8 });
                at += SS.textWidth(label, 8) + 30
            }
        }
        return c.page(bottom + 38)
    };

    // One color per level, from quiet to loud. Lightness always moves one way, so it also reads in grey.
    const RAMPS = {
        'Light, for print': ['#ffffff', '#a9ddd4', '#1b8f7f', '#0b4a5c', '#04162b'],
        'Dark, as on screen': ['#07111f', '#30207a', '#2f5fc4', '#2bb8b4', '#d2ffe9']
    };
    SS.spectrogramColors = Object.keys(RAMPS);
    const ramp = stops => Array.from({ length: 256 }, (_, i) => {
        const at = i / 255 * (stops.length - 1),
            k = Math.min(stops.length - 2, Math.floor(at)),
            part = j => {
                const [a, b] = [stops[k], stops[k + 1]].map(h => parseInt(h.slice(j, j + 2), 16));
                return Math.round(a + (b - a) * (at - k)).toString(16).padStart(2, '0')
            };
        return '#' + part(1) + part(3) + part(5)
    });

    SS.spectrogramFigure = ({ cols, rows, db, floor, low, high, duration }, colors = SS.spectrogramColors[0]) => {
        const LEFT = 58,
            TOP = 34,
            H = 230,
            plot = WIDTH - LEFT - 10,
            palette = ramp(RAMPS[colors]),
            y = f => TOP + H * Math.log(high / f) / Math.log(high / low),
            c = canvas('Spectrogram');
        c.items.push({ image: { cols, rows, palette, pixels: Uint8Array.from(db, v => Math.round(255 * (1 - v / floor))) }, x: LEFT, y: TOP, w: plot, h: H });
        c.line([[LEFT, TOP], [LEFT + plot, TOP], [LEFT + plot, TOP + H], [LEFT, TOP + H], [LEFT, TOP]], MUTED, .75);
        for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter(f => f <= high)) {
            c.line([[LEFT - 4, y(f)], [LEFT, y(f)]], MUTED, .75);
            c.text(f, LEFT - 7, y(f) + 3, { anchor: 'end', size: 8 })
        }
        for (const t of ticks(0, duration, 7)) {
            const x = LEFT + t / duration * plot;
            c.line([[x, TOP + H], [x, TOP + H + 4]], MUTED, .75);
            c.text(t, x, TOP + H + 15, { anchor: 'middle', size: 8 })
        }
        c.text('Time (s)', LEFT + plot / 2, TOP + H + 29, { anchor: 'middle' });
        c.text('Frequency (Hz)', 9, TOP + H / 2, { anchor: 'middle', turn: true });
        const bar = 128,
            at = LEFT + plot - bar;
        palette.filter((_, i) => i % 4 === 0).forEach((fill, i) => c.rect(at + i * bar / 64, 4, bar / 64 + (i < 63 ? .3 : 0), 8, fill));
        c.line([[at, 4], [at + bar, 4], [at + bar, 12], [at, 12], [at, 4]], MUTED, .5);
        for (const v of [floor, floor / 2, 0]) c.text(v, at + bar * (1 - v / floor), 22, { anchor: v === 0 ? 'end' : v === floor ? 'start' : 'middle', size: 8 });
        c.text('Level (dB below the loudest)', at - 8, 11.5, { anchor: 'end', size: 8 });
        return c.page(TOP + H + 37)
    };

    const n = v => String(+v.toFixed(2)),
        xml = s => s.replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]).replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, '');

    // Neighbouring boxes of one colour share a path, which keeps files small.
    function* grouped(items) {
        let boxes = null;
        for (const i of items) {
            if (i.image) {
                if (boxes) yield boxes;
                boxes = null;
                yield i
            } else if (i.w !== undefined) {
                if (!boxes?.boxes || boxes.fill !== i.fill) {
                    if (boxes) yield boxes;
                    boxes = { fill: i.fill, boxes: [] }
                }
                boxes.boxes.push(i)
            } else if (i.shape) {
                if (!boxes?.shapes || boxes.fill !== i.fill) {
                    if (boxes) yield boxes;
                    boxes = { fill: i.fill, shapes: [] }
                }
                boxes.shapes.push(i.shape)
            } else {
                if (boxes) yield boxes;
                boxes = null;
                yield i
            }
        }
        if (boxes) yield boxes
    }

    // Sized in millimetres, or in pixels when a pixel width is given.
    SS.toSvg = (fig, pixels) => {
        const size = pixels ? `width="${pixels}" height="${Math.round(pixels * fig.height / fig.width)}"` : `width="${n(fig.width / 96 * 25.4)}mm" height="${n(fig.height / 96 * 25.4)}mm"`,
            out = [`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${n(fig.width)} ${n(fig.height)}" font-family="Arial, Helvetica, sans-serif"><title>${xml(fig.title)}</title><rect width="100%" height="100%" fill="#ffffff"/>`];
        for (const i of grouped(fig.items)) {
            if (i.boxes) out.push(`<path fill="${i.fill}" d="${i.boxes.map(b => `M${n(b.x)} ${n(b.y)}h${n(b.w)}v${n(b.h)}h${n(-b.w)}z`).join('')}"/>`);
            else if (i.shapes) out.push(`<path fill="${i.fill}" d="${i.shapes.map(s => s.map((p, k) => (k ? 'L' : 'M') + n(p[0]) + ' ' + n(p[1])).join('') + 'z').join('')}"/>`);
            else if (i.points) out.push(`<polyline fill="none" stroke="${i.stroke}" stroke-width="${i.width}" stroke-linejoin="round" points="${i.points.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}"/>`);
            else if (i.image) out.push(`<image x="${n(i.x)}" y="${n(i.y)}" width="${n(i.w)}" height="${n(i.h)}" preserveAspectRatio="none" href="${SS.pngUrl(i.image)}"/>`);
            else if (i.letters) out.push(`<text font-size="${i.size}" fill="${i.fill}" text-anchor="middle" y="${n(i.y)}" x="${i.xs.map(n).join(' ')}">${xml(i.letters)}</text>`);
            else out.push(`<text font-size="${i.size}" fill="${i.fill}"${i.bold ? ' font-weight="bold"' : ''}${i.anchor && i.anchor !== 'start' ? ` text-anchor="${i.anchor}"` : ''} ${i.turn ? `transform="translate(${n(i.x)} ${n(i.y)}) rotate(-90)"` : `x="${n(i.x)}" y="${n(i.y)}"`}>${xml(i.text)}</text>`)
        }
        return out.join('\n') + '\n</svg>\n'
    };

    // PDF text uses the built-in Helvetica in Windows Latin 1; other characters become "?".
    const latin = text => '<' + Array.from(text, ch => {
        const code = { '…': 0x85, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92 }[ch] ?? ch.codePointAt(0);
        return (code < 32 || code > 255 || code > 126 && code < 160 && ch.codePointAt(0) === code ? 63 : code).toString(16).padStart(2, '0')
    }).join('') + '>';

    // The drawing commands of one page.
    SS.pdfPage = fig => {
        const images = [],
            colour = hex => [1, 3, 5].map(k => n(parseInt(hex.slice(k, k + 2), 16) / 255)).join(' '),
            out = [`.75 0 0 -.75 0 ${n(fig.height * .75)} cm`],
            write = (text, x, y, i) => {
                const w = SS.textWidth(text, i.size),
                    shift = i.anchor === 'end' ? w : i.anchor === 'middle' ? w / 2 : 0;
                out.push(`BT /F${i.bold ? 2 : 1} ${i.size} Tf ${i.turn ? `0 -1 -1 0 ${n(x)} ${n(y + shift)}` : `1 0 0 -1 ${n(x - shift)} ${n(y)}`} Tm ${latin(text)} Tj ET`)
            };
        for (const i of grouped(fig.items)) {
            if (i.boxes) out.push(colour(i.fill) + ' rg', ...i.boxes.map(b => `${n(b.x)} ${n(b.y)} ${n(b.w)} ${n(b.h)} re`), 'f');
            else if (i.shapes) out.push(colour(i.fill) + ' rg', ...i.shapes.map(s => s.map((p, k) => `${n(p[0])} ${n(p[1])} ${k ? 'l' : 'm'}`).join('\n') + '\nh'), 'f');
            else if (i.points) out.push(`${colour(i.stroke)} RG ${i.width} w 1 j`, i.points.map((p, k) => `${n(p[0])} ${n(p[1])} ${k ? 'l' : 'm'}`).join('\n'), 'S');
            else if (i.image) out.push(`q ${n(i.w)} 0 0 ${n(-i.h)} ${n(i.x)} ${n(i.y + i.h)} cm /I${images.push(i.image) - 1} Do Q`);
            else {
                out.push(colour(i.fill) + ' rg');
                if (i.letters) Array.from(i.letters).forEach((x, k) => write(x, i.xs[k], i.y, { ...i, anchor: 'middle' }));
                else write(i.text, i.x, i.y, i)
            }
        }
        return { images, stream: out.join('\n'), width: fig.width * .75, height: fig.height * .75 }
    };

    SS.pdfFile = (title, pages) => {
        // Objects 1 to 5 are shared; then each page takes two, and the images follow.
        const images = pages.flatMap(p => p.images || []),
            pictures = p => p.images?.length ? ` /XObject << ${p.images.map((x, k) => `/I${k} ${6 + 2 * pages.length + images.indexOf(x)} 0 R`).join(' ')} >>` : '',
            picture = x => {
                const data = Array.from(x.pixels, b => b.toString(16).padStart(2, '0')).join('') + '>';
                return `<< /Type /XObject /Subtype /Image /Width ${x.cols} /Height ${x.rows} /BitsPerComponent 8 /ColorSpace [/Indexed /DeviceRGB 255 <${x.palette.join('').replaceAll('#', '')}>] /Filter /ASCIIHexDecode /Length ${data.length} >>\nstream\n${data}\nendstream`
            },
            font = name => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`,
            objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => 6 + 2 * i + ' 0 R').join(' ')}] /Count ${pages.length} >>`, font('Helvetica'), font('Helvetica-Bold'), `<< /Title ${latin(title)} /Creator (Nucleotune) >>`,
                ...pages.flatMap((p, i) => [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.width)} ${n(p.height)}] /Contents ${7 + 2 * i} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${pictures(p)} >> >>`, `<< /Length ${p.stream.length} >>\nstream\n${p.stream}\nendstream`]), ...images.map(picture)];
        let file = '%PDF-1.4\n';
        const offsets = objects.map((o, i) => {
            const at = file.length;
            file += `${i + 1} 0 obj\n${o}\nendobj\n`;
            return at
        });
        const start = file.length;
        file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${start}\n%%EOF\n`;
        return Uint8Array.from(file, ch => ch.charCodeAt(0))
    };
    SS.toPdf = fig => SS.pdfFile(fig.title, [SS.pdfPage(fig)])
})();
