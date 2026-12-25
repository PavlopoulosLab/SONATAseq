'use strict';
// A ZIP archive without compression. Sound barely shrinks, so there is nothing to gain from more.
(() => {
    const SS = globalThis.SS ||= {},
        TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
            for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1;
            return n
        });
    function check(bytes) {
        let c = ~0;
        for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ c >>> 8;
        return ~c >>> 0
    }
    const pack = list => {
        const out = new DataView(new ArrayBuffer(list.reduce((s, [size]) => s + size, 0)));
        let at = 0;
        for (const [size, value] of list) {
            size === 2 ? out.setUint16(at, value, true) : out.setUint32(at, value, true);
            at += size
        }
        return new Uint8Array(out.buffer)
    };
    // Files: [{ name, data }], data as bytes. Returns the pieces of the archive, ready for a Blob.
    SS.zip = files => {
        const parts = [],
            directory = [];
        let at = 0,
            size = 0;
        for (const { name, data } of files) {
            const title = new TextEncoder().encode(name),
                // Names in UTF-8, stored as is, dated 1 January 1980, the earliest date there is.
                facts = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, check(data)], [4, data.length], [4, data.length], [2, title.length], [2, 0]],
                entry = pack([[4, 0x02014b50], [2, 20], ...facts, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
            parts.push(pack([[4, 0x04034b50], ...facts]), title, data);
            directory.push(entry, title);
            at += 30 + title.length + data.length;
            size += entry.length + title.length
        }
        return [...parts, ...directory, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])]
    }
})();
