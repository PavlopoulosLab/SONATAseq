import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/figures.js';
import '../js/core/images.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;
const texts = fig => fig.items.filter(i => i.text !== undefined).map(i => i.text);
const bars = (fig, part) => fig.items.filter(i => i.part === part);
const column = (extra = {}) => ({ share: 1, h: 0, missing: 0, low: false, snv: false, ges: null, ...extra });
const inside = fig => {
    for (const i of fig.items) {
        if (i.text !== undefined && !i.turn) {
            const w = SS.textWidth(i.text, i.size),
                x = i.anchor === 'end' ? i.x - w : i.anchor === 'middle' ? i.x - w / 2 : i.x;
            assert.ok(x >= -0.5 && x + w <= fig.width + 0.5, `"${i.text}" runs from ${x} to ${x + w}`)
        }
        if (i.y !== undefined) assert.ok(i.y >= 0 && i.y <= fig.height, `${JSON.stringify(i)} is outside the page`)
    }
};

test('the alignment figure shows every letter, wrapped at 60 columns with numbered rulers', () => {
    const seq = 'ACGT'.repeat(20),
        fig = SS.alignmentFigure({ rows: [{ name: 'one', seq }, { name: 'two', seq: '-' + seq.slice(1) }], reference: 0, from: 0, to: 79, cols: Array.from(seq, () => column()) });
    assert.equal(fig.items.filter(i => i.letters).map(i => i.letters).join(''), seq.slice(0, 60) + '-' + seq.slice(1, 60) + seq.slice(60) + seq.slice(60));
    for (const n of ['1', '10', '60', '70', '80']) assert.ok(texts(fig).includes(n), n);
    assert.deepEqual(texts(fig).filter(t => t === 'one').length, 2);
    inside(fig)
});

test('the alignment figure marks differences, variants and low complexity where they are', () => {
    const cols = [column(), column({ snv: true }), column({ low: true }), column()],
        fig = SS.alignmentFigure({ rows: [{ name: 'a', seq: 'ACGT' }, { name: 'b', seq: 'AG-T' }], reference: 0, from: 0, to: 3, cols }),
        at = part => bars(fig, part).map(i => i.column);
    assert.deepEqual(at('difference'), [1]);
    assert.deepEqual(at('variant'), [1]);
    assert.deepEqual(at('low'), [2])
});

test('row totals count letters, not gaps, also when the range starts later', () => {
    const fig = SS.alignmentFigure({ rows: [{ name: 'a', seq: 'AC--GT' }], reference: 0, from: 2, to: 4, cols: Array.from('AC--GT', () => column()) });
    assert.ok(texts(fig).includes('3'));
    assert.deepEqual(fig.items.filter(i => i.letters).map(i => i.letters), ['--G'])
});

test('long row names are shortened to fit', () => {
    const fig = SS.alignmentFigure({ rows: [{ name: 'W'.repeat(100), seq: 'ACGT' }], reference: 0, from: 0, to: 3, cols: Array.from('ACGT', () => column()) });
    assert.ok(texts(fig).some(t => /^W+…$/.test(t)));
    inside(fig)
});

test('an alignment too long for one page is refused with the length that fits', () => {
    const seq = 'A'.repeat(20000);
    assert.throws(() => SS.alignmentFigure({ rows: Array.from({ length: 10 }, () => ({ name: 'x', seq })), reference: 0, from: 0, to: 19999, cols: Array.from(seq, () => column()) }), /up to \d+ columns/)
});

test('profile bars are proportional to the data', () => {
    const cols = [column({ share: 1, h: 0 }), column({ share: 0.5, h: 1 }), column({ share: 0.25, h: 2, missing: 0.5 })],
        fig = SS.profileFigure({ from: 0, to: 2, cols }),
        share = bars(fig, 'Consensus share').map(i => i.h),
        entropy = bars(fig, 'Entropy (bits)').map(i => i.h);
    assert.ok(Math.abs(share[1] / share[0] - 0.5) < 1e-9 && Math.abs(share[2] / share[0] - 0.25) < 1e-9);
    assert.ok(Math.abs(entropy.at(-2) / entropy.at(-1) - 0.5) < 1e-9);
    assert.ok(!texts(fig).some(t => /GES/.test(t)), 'no hydrophobicity without protein scores');
    inside(fig)
});

test('long profiles average neighbouring columns and say so', () => {
    const cols = Array.from({ length: 2000 }, (_, i) => column({ share: i % 5 / 4 })),
        fig = SS.profileFigure({ from: 0, to: 1999, cols }),
        drawn = bars(fig, 'Consensus share');
    assert.ok(drawn.length <= 600);
    const size = +/mean of (\d+) columns/.exec(texts(fig).join('\n'))[1],
        mean = k => { const part = cols.slice(k * size, (k + 1) * size); return part.reduce((s, c) => s + c.share, 0) / part.length };
    drawn.forEach((bar, k) => assert.ok(Math.abs(bar.h / drawn[0].h - mean(k) / mean(0)) < 1e-9));
    inside(fig)
});

test('hydrophobicity is drawn on both sides of zero, and unscored letters are left out', () => {
    const fig = SS.profileFigure({ from: 0, to: 2, cols: [column({ ges: -3.7 }), column({ ges: 12.3 }), column()] }),
        [low, high, ...rest] = bars(fig, 'Reference GES score');
    assert.equal(rest.length, 0);
    assert.ok(Math.abs(high.y + high.h - low.y) < 1e-9, 'both start at the zero line');
    assert.ok(Math.abs(low.h / high.h - 3.7 / 12.3) < 1e-9)
});

test('the periodicity figure names its tallest peak', () => {
    const spec = Array.from({ length: 512 }, (_, i) => [(i + 1) / 1024, 1024 / (i + 1), i === 340 ? 0.2 : 0.001]),
        fig = SS.spectrumFigure({ spec, residues: 1000 });
    assert.ok(texts(fig).includes('Tallest value: period 3.00 residues'));
    inside(fig)
});

test('notes are placed by time and pitch, with the generated band kept apart', () => {
    const fig = SS.notesFigure({ duration: 4, notes: [{ at: 0, l: 1, p: 60, band: false }, { at: 2, l: 1, p: 72, band: false }, { at: 1, l: 1, p: 48, band: true }, { at: 1, l: 0.1, p: 36, drum: true, band: true }] }),
        [first, second] = bars(fig, 'note'),
        [band] = bars(fig, 'band');
    assert.ok(second.x > first.x && second.y < first.y && band.y > first.y);
    assert.notEqual(band.fill, first.fill);
    assert.equal(bars(fig, 'drum').length, 1);
    assert.ok(texts(fig).includes('Generated band'));
    inside(fig);
    assert.ok(!texts(SS.notesFigure({ duration: 1, notes: [{ at: 0, l: 1, p: 60 }] })).includes('Generated band'))
});

test('an empty performance or an all-gap reference has no figure', () => {
    assert.throws(() => SS.spectrumFigure({ spec: [[0.5, 2, 0]], residues: 0 }), /no letters/);
    assert.throws(() => SS.notesFigure({ duration: 1, notes: [] }), /No notes/)
});

test('the SVG is 180 mm wide and row names cannot break out of it', () => {
    const fig = SS.alignmentFigure({ rows: [{ name: '<b>&"x', seq: 'ACGT' }], reference: 0, from: 0, to: 3, cols: Array.from('ACGT', () => column()) }),
        svg = SS.toSvg(fig);
    assert.match(svg, /^<svg [^>]*width="180mm"/);
    assert.ok(svg.includes('&lt;b&gt;&amp;') && !svg.includes('<b>'));
    assert.match(SS.toSvg(fig, 2126), /width="2126"/)
});

test('the PDF is well formed, 180 mm wide, and escapes text', () => {
    const fig = SS.alignmentFigure({ rows: [{ name: 'a(b)\\é漢', seq: 'ACGT' }], reference: 0, from: 0, to: 3, cols: Array.from('ACGT', () => column()) }),
        pdf = Buffer.from(SS.toPdf(fig)).toString('latin1'),
        start = +/startxref\n(\d+)\n%%EOF/.exec(pdf)[1];
    assert.ok(pdf.startsWith('%PDF-1.4'));
    assert.ok(pdf.slice(start).startsWith('xref'));
    const offsets = [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map(m => +m[1]);
    offsets.forEach((at, i) => assert.ok(pdf.slice(at).startsWith(i + 1 + ' 0 obj'), 'object ' + (i + 1)));
    const [, width] = /MediaBox \[0 0 ([\d.]+)/.exec(pdf);
    assert.ok(Math.abs(width / 72 * 25.4 - 180) < 0.1);
    const [, length, stream] = /\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/.exec(pdf);
    assert.equal(+length, stream.length);
    assert.ok(stream.includes('<61286229 5ce93f>'.replace(' ', '')), 'é is kept and a character Helvetica lacks becomes ?')
});

// A decoder written from the TIFF 6.0 specification, to check the encoder against.
function unlzw(bytes) {
    const out = [];
    let table, width, previous, at = 0;
    const reset = () => { table = Array.from({ length: 258 }, (_, i) => i < 256 ? [i] : []); width = 9; previous = null };
    reset();
    for (;;) {
        let code = 0;
        for (let i = 0; i < width; i++, at++) code = code << 1 | bytes[at >> 3] >> 7 - (at & 7) & 1;
        if (code === 257) return out;
        if (code === 256) { reset(); continue }
        const entry = table[code] ?? [...previous, previous[0]];
        out.push(...entry);
        if (previous) table.push([...previous, entry[0]]);
        previous = entry;
        width = table.length >= 2047 ? 12 : table.length >= 1023 ? 11 : table.length >= 511 ? 10 : 9
    }
}

test('TIFF pixels survive compression and the file states its resolution', () => {
    const w = 97, h = 150, rgba = new Uint8ClampedArray(w * h * 4);
    let seed = 1;
    for (let i = 0; i < rgba.length; i++) rgba[i] = i % 4 === 3 ? 255 : i < rgba.length / 2 ? (seed = seed * 16807 % 2147483647) & 255 : 200;
    const file = Buffer.from(SS.toTiff(rgba, w, h, 600)),
        tags = {};
    assert.equal(file.toString('latin1', 0, 4), 'II*\0');
    const ifd = file.readUInt32LE(4);
    for (let i = 0; i < file.readUInt16LE(ifd); i++) {
        const at = ifd + 2 + i * 12, type = file.readUInt16LE(at + 2), count = file.readUInt32LE(at + 4), size = { 2: 1, 3: 2, 4: 4, 5: 8 }[type],
            from = size * count > 4 ? file.readUInt32LE(at + 8) : at + 8;
        tags[file.readUInt16LE(at)] = Array.from({ length: count }, (_, k) => type === 5 ? file.readUInt32LE(from + k * 8) / file.readUInt32LE(from + k * 8 + 4) : type === 3 ? file.readUInt16LE(from + k * 2) : type === 4 ? file.readUInt32LE(from + k * 4) : file[from + k])
    }
    assert.deepEqual([tags[256], tags[257], tags[282], tags[283], tags[296], tags[259]], [[w], [h], [600], [600], [2], [5]]);
    const pixels = tags[273].flatMap((at, i) => unlzw(file.subarray(at, at + tags[279][i])));
    assert.deepEqual(pixels, Array.from(rgba).filter((_, i) => i % 4 !== 3))
});

test('PNG and JPEG files are stamped with their resolution', () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
        stamped = Buffer.from(SS.setPngDpi(png, 300)),
        at = stamped.indexOf('pHYs');
    assert.equal(at, 37);
    assert.deepEqual([stamped.readUInt32BE(at + 4), stamped.readUInt32BE(at + 8), stamped[at + 12]], [11812, 11812, 1]);
    assert.equal(stamped.readUInt32BE(at + 13), 0x2ae19909, 'checksum');
    assert.equal(stamped.length, png.length + 21);
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]),
        out = Buffer.from(SS.setJpegDpi(jpeg, 600));
    assert.deepEqual([out[13], out.readUInt16BE(14), out.readUInt16BE(16)], [1, 600, 600]);
    assert.equal(out.length, jpeg.length)
});

test('the studio draws all four figures from what is loaded', () => {
    const { run } = openStudio();
    run("pick(0); setView('science'); $('mode').value = 'Direct'; $('mode').onchange(); 1");
    for (const kind of ['alignment', 'profile', 'spectrum', 'notes']) inside(run(`figure('${kind}')`));
    assert.ok(texts(run("figure('profile')")).includes('Reference GES score'));
    assert.equal(run("figure('notes').items.filter(i => i.part === 'note').length"), run('events().length'));
    assert.deepEqual(run("figure('alignment').items.filter(i => i.letters).slice(0, 1).map(i => i.letters)"), run('[rows[0].seq.slice(0, 60)]'));
    run("$('from').value = 11; $('to').value = 20; range()");
    assert.deepEqual(run("figure('alignment').items.filter(i => i.letters).map(i => i.letters)"), run('rows.map(r => r.seq.slice(10, 20))'))
});

test('vector figures download directly, named after their content', async () => {
    const studio = openStudio();
    for (const [format, type] of [['SVG', 'image/svg+xml'], ['PDF', 'application/pdf']]) {
        studio.$('figFormat').value = format;
        await studio.$('figSave').onclick();
        assert.equal(studio.downloads.at(-1).type, type)
    }
});
