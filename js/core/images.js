'use strict';
// Print resolution for image files: browsers save PNG and JPEG without it, and TIFF not at all.
(() => {
    const SS = globalThis.SS ||= {};

    function crc32(bytes) {
        let crc = -1;
        for (const b of bytes) {
            crc ^= b;
            for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0)
        }
        return ~crc >>> 0
    }

    // A picture of palette numbers as a PNG address. Kept uncompressed, so it needs no library.
    SS.pngUrl = ({ cols, rows, palette, pixels }) => {
        const wide = cols + 1,
            size = wide * rows,
            blocks = Math.ceil(size / 65535),
            data = new Uint8Array(2 + size + 5 * blocks + 4),
            view = new DataView(data.buffer);
        data.set([0x78, 1]);
        let a = 1,
            b = 0,
            at = 2;
        for (let i = 0; i < size; i++) {
            if (i % 65535 === 0) {
                const length = Math.min(65535, size - i);
                data[at] = size - i <= 65535 ? 1 : 0;
                view.setUint16(at + 1, length, true);
                view.setUint16(at + 3, 65535 - length, true);
                at += 5
            }
            // Every line starts with its filter number, 0.
            const v = i % wide ? pixels[(i / wide | 0) * cols + i % wide - 1] : 0;
            data[at++] = v;
            a = (a + v) % 65521;
            b = (b + a) % 65521
        }
        view.setUint32(at, (b << 16 | a) >>> 0);
        const chunk = (name, body) => {
                const out = new Uint8Array(12 + body.length),
                    v = new DataView(out.buffer);
                v.setUint32(0, body.length);
                out.set(Array.from(name, x => x.charCodeAt(0)), 4);
                out.set(body, 8);
                v.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
                return out
            },
            head = new Uint8Array(13);
        new DataView(head.buffer).setUint32(0, cols);
        new DataView(head.buffer).setUint32(4, rows);
        head.set([8, 3], 8);
        let text = '';
        for (const part of [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), chunk('IHDR', head), chunk('PLTE', Uint8Array.from(palette.flatMap(h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16))))), chunk('IDAT', data), chunk('IEND', new Uint8Array(0))])
            for (let i = 0; i < part.length; i += 8192) text += String.fromCharCode(...part.subarray(i, i + 8192));
        return 'data:image/png;base64,' + btoa(text)
    };

    // Adds a pHYs chunk after the 33 bytes of signature and header. PNG counts whole dots
    // per metre; rounding up keeps 300 dpi from being read back as 299.999.
    SS.setPngDpi = (png, dpi) => {
        const chunk = new Uint8Array(21),
            view = new DataView(chunk.buffer),
            perMetre = Math.ceil(dpi / .0254);
        view.setUint32(0, 9);
        chunk.set([0x70, 0x48, 0x59, 0x73], 4);
        view.setUint32(8, perMetre);
        view.setUint32(12, perMetre);
        chunk[16] = 1;
        view.setUint32(17, crc32(chunk.subarray(4, 17)));
        const out = new Uint8Array(png.length + 21);
        out.set(png.subarray(0, 33));
        out.set(chunk, 33);
        out.set(png.subarray(33), 54);
        return out
    };

    // The JFIF header that starts every canvas JPEG holds the density.
    SS.setJpegDpi = (jpeg, dpi) => {
        const out = Uint8Array.from(jpeg);
        if (out[2] === 0xff && out[3] === 0xe0 && out[6] === 0x4a) out.set([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255], 13);
        return out
    };

    // LZW as defined for TIFF 6.0. `table` maps a known run plus one byte to its code;
    // entries carry the round they were made in, so a reset costs nothing.
    function lzw(bytes, table, state) {
        const out = [];
        let held = 0,
            bits = 0,
            width = 9,
            next = 258;
        const put = code => {
                held = held << width | code;
                bits += width;
                while (bits >= 8) {
                    bits -= 8;
                    out.push(held >>> bits & 255)
                }
                held &= (1 << bits) - 1
            },
            grow = () => {
                next++;
                if (next === 4095) {
                    put(256);
                    width = 9;
                    next = 258;
                    state.round++
                } else if (next > (1 << width) - 1) width++
            };
        state.round++;
        put(256);
        let run = bytes[0];
        for (let i = 1; i < bytes.length; i++) {
            const slot = run << 8 | bytes[i],
                entry = table[slot];
            if (entry >>> 12 === state.round) run = entry & 4095;
            else {
                put(run);
                table[slot] = (state.round << 12 | next) >>> 0;
                grow();
                run = bytes[i]
            }
        }
        put(run);
        grow();
        put(257);
        if (bits) out.push(held << 8 - bits & 255);
        return Uint8Array.from(out)
    }

    // RGB, LZW compressed, in strips of 64 rows.
    SS.toTiff = (rgba, width, height, dpi) => {
        const ROWS = 64,
            table = new Uint32Array(4096 * 256),
            state = { round: 0 },
            strips = [];
        for (let top = 0; top < height; top += ROWS) {
            const rows = Math.min(ROWS, height - top),
                rgb = new Uint8Array(rows * width * 3);
            for (let i = 0, from = top * width * 4; i < rgb.length; i += 3, from += 4) {
                rgb[i] = rgba[from];
                rgb[i + 1] = rgba[from + 1];
                rgb[i + 2] = rgba[from + 2]
            }
            strips.push(lzw(rgb, table, state))
        }
        const count = strips.length,
            entries = 13,
            extra = 8 + 2 + entries * 12 + 4,
            offsetsAt = extra + 6 + 16,
            lengthsAt = offsetsAt + count * 4,
            dataAt = lengthsAt + count * 4,
            out = new Uint8Array(dataAt + strips.reduce((s, x) => s + x.length + (x.length & 1), 0)),
            view = new DataView(out.buffer);
        out.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]);
        view.setUint16(8, entries, true);
        [
            [256, 4, 1, width],
            [257, 4, 1, height],
            [258, 3, 3, extra],
            [259, 3, 1, 5],
            [262, 3, 1, 2],
            [273, 4, count, count > 1 ? offsetsAt : dataAt],
            [277, 3, 1, 3],
            [278, 4, 1, ROWS],
            [279, 4, count, count > 1 ? lengthsAt : strips[0].length],
            [282, 5, 1, extra + 6],
            [283, 5, 1, extra + 14],
            [284, 3, 1, 1],
            [296, 3, 1, 2]
        ].forEach(([tag, type, n, value], i) => {
            const at = 10 + i * 12;
            view.setUint16(at, tag, true);
            view.setUint16(at + 2, type, true);
            view.setUint32(at + 4, n, true);
            view.setUint32(at + 8, value, true)
        });
        [8, 8, 8].forEach((v, i) => view.setUint16(extra + i * 2, v, true));
        [dpi, 1, dpi, 1].forEach((v, i) => view.setUint32(extra + 6 + i * 4, v, true));
        let at = dataAt;
        strips.forEach((s, i) => {
            view.setUint32(offsetsAt + i * 4, at, true);
            view.setUint32(lengthsAt + i * 4, s.length, true);
            out.set(s, at);
            at += s.length + (s.length & 1)
        });
        return out
    }
})();
