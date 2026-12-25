'use strict';
// QR codes (ISO/IEC 18004), byte mode. Error correction M where it fits in a readable size, otherwise L.
(() => {
    const SS = globalThis.SS ||= {};
    // Error correction bytes per block, and blocks, for versions 1 to 40.
    const TABLE = {
        L: [1, [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25]],
        M: [0, [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28], [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]]
    };

    // Bits left for data and error correction once the fixed patterns are placed.
    function roomFor(version) {
        let bits = (16 * version + 128) * version + 64;
        if (version >= 2) {
            const n = Math.floor(version / 7) + 2;
            bits -= (25 * n - 10) * n - 55;
            if (version >= 7) bits -= 36
        }
        return Math.floor(bits / 8)
    }
    const dataBytes = (version, level) => roomFor(version) - TABLE[level][1][version - 1] * TABLE[level][2][version - 1];

    // Arithmetic in the field of 256 elements that Reed and Solomon's code uses.
    function times(x, y) {
        let z = 0;
        for (let i = 7; i >= 0; i--) {
            z = z << 1 ^ (z >>> 7) * 0x11d;
            z ^= (y >>> i & 1) * x
        }
        return z
    }

    function corrector(degree) {
        const poly = Array(degree - 1).fill(0).concat(1);
        let root = 1;
        for (let i = 0; i < degree; i++) {
            for (let j = 0; j < degree; j++) {
                poly[j] = times(poly[j], root);
                if (j + 1 < degree) poly[j] ^= poly[j + 1]
            }
            root = times(root, 2)
        }
        return data => {
            const rest = Array(degree).fill(0);
            for (const b of data) {
                const factor = b ^ rest.shift();
                rest.push(0);
                poly.forEach((p, i) => rest[i] ^= times(p, factor))
            }
            return rest
        }
    }

    function codewords(bytes, version, level) {
        const bits = [],
            put = (value, n) => {
                for (let i = n - 1; i >= 0; i--) bits.push(value >>> i & 1)
            },
            capacity = dataBytes(version, level) * 8;
        put(4, 4);
        put(bytes.length, version < 10 ? 8 : 16);
        for (const b of bytes) put(b, 8);
        put(0, Math.min(4, capacity - bits.length));
        put(0, (8 - bits.length % 8) % 8);
        const data = [];
        for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
        for (let pad = 0xec; data.length < capacity / 8; pad ^= 0xec ^ 0x11) data.push(pad);
        // Blocks are corrected on their own, then interleaved.
        const extra = TABLE[level][1][version - 1],
            blocks = TABLE[level][2][version - 1],
            total = roomFor(version),
            shorter = blocks - total % blocks,
            length = Math.floor(total / blocks) - extra,
            correct = corrector(extra),
            parts = [];
        for (let i = 0, k = 0; i < blocks; i++) {
            const part = data.slice(k, k += length + (i >= shorter ? 1 : 0));
            parts.push([part, correct(part)])
        }
        const out = [];
        for (let i = 0; i <= length; i++)
            for (const [part] of parts) if (i < part.length) out.push(part[i]);
        for (let i = 0; i < extra; i++)
            for (const [, more] of parts) out.push(more[i]);
        return out
    }

    const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

    function centers(version) {
        if (version === 1) return [];
        const n = Math.floor(version / 7) + 2,
            step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2,
            out = [6];
        for (let at = version * 4 + 10; out.length < n; at -= step) out.splice(1, 0, at);
        return out
    }

    function draw(words, version, level) {
        const size = version * 4 + 17,
            grid = Array.from({ length: size }, () => Array(size).fill(false)),
            fixed = Array.from({ length: size }, () => Array(size).fill(false)),
            set = (x, y, dark) => {
                if (x < 0 || y < 0 || x >= size || y >= size) return;
                grid[y][x] = !!dark;
                fixed[y][x] = true
            };
        for (let i = 0; i < size; i++) {
            set(6, i, i % 2 === 0);
            set(i, 6, i % 2 === 0)
        }
        for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
            for (let dy = -4; dy <= 4; dy++)
                for (let dx = -4; dx <= 4; dx++) {
                    const ring = Math.max(Math.abs(dx), Math.abs(dy));
                    set(cx + dx, cy + dy, ring !== 2 && ring !== 4)
                }
        const at = centers(version),
            last = at.length - 1;
        at.forEach((cx, i) => at.forEach((cy, j) => {
            if (i === 0 && j === 0 || i === 0 && j === last || i === last && j === 0) return;
            for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
        }));

        function format(mask) {
            const data = TABLE[level][0] << 3 | mask;
            let rest = data;
            for (let i = 0; i < 10; i++) rest = rest << 1 ^ (rest >>> 9) * 0x537;
            const bits = (data << 10 | rest) ^ 0x5412,
                bit = i => bits >>> i & 1;
            for (let i = 0; i <= 5; i++) set(8, i, bit(i));
            set(8, 7, bit(6));
            set(8, 8, bit(7));
            set(7, 8, bit(8));
            for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
            for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
            for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
            set(8, size - 8, true)
        }
        format(0);
        if (version >= 7) {
            let rest = version;
            for (let i = 0; i < 12; i++) rest = rest << 1 ^ (rest >>> 11) * 0x1f25;
            const bits = version << 12 | rest;
            for (let i = 0; i < 18; i++) {
                const a = size - 11 + i % 3,
                    b = Math.floor(i / 3);
                set(a, b, bits >>> i & 1);
                set(b, a, bits >>> i & 1)
            }
        }
        // Data runs in columns two wide, up and down, from the right.
        let k = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (let v = 0; v < size; v++)
                for (const x of [right, right - 1]) {
                    const y = right + 1 & 2 ? v : size - 1 - v;
                    if (fixed[y][x]) continue;
                    if (k < words.length * 8) grid[y][x] = !!(words[k >>> 3] >>> 7 - (k & 7) & 1);
                    k++
                }
        }
        const flip = mask => {
            for (let y = 0; y < size; y++)
                for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) grid[y][x] = !grid[y][x]
        };
        let best = 0,
            least = Infinity;
        for (let mask = 0; mask < 8; mask++) {
            flip(mask);
            format(mask);
            const score = penalty(grid);
            if (score < least)[best, least] = [mask, score];
            flip(mask)
        }
        flip(best);
        format(best);
        return grid
    }

    // How hard a pattern is to scan: long runs, solid blocks, shapes like the corner squares, and imbalance.
    function penalty(grid) {
        const size = grid.length;
        let score = 0,
            dark = 0;
        for (const cell of [(a, b) => grid[a][b], (a, b) => grid[b][a]])
            for (let a = 0; a < size; a++) {
                let run = 1,
                    line = '';
                for (let b = 0; b < size; b++) {
                    line += +cell(a, b);
                    if (b && cell(a, b) === cell(a, b - 1)) {
                        run++;
                        if (run === 5) score += 3;
                        else if (run > 5) score++
                    } else run = 1
                }
                for (const shape of ['10111010000', '00001011101'])
                    for (let i = line.indexOf(shape); i >= 0; i = line.indexOf(shape, i + 1)) score += 40
            }
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
                dark += grid[y][x];
                if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3
            }
        return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10
    }

    // Rows of true for dark, without the white margin. null if the text does not fit in any code.
    SS.qr = text => {
        const bytes = new TextEncoder().encode(text),
            fits = level => {
                for (let v = 1; v <= 40; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataBytes(v, level) * 8) return v;
                return null
            };
        const medium = fits('M'),
            level = medium && medium <= 15 ? 'M' : 'L',
            version = level === 'M' ? medium : fits('L');
        return version && draw(codewords(bytes, version, level), version, level)
    }
})();
