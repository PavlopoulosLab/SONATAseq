import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import '../js/core/figures.js';
import '../js/core/images.js';
import '../js/core/spectrogram.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    RATE = 44100,
    tone = (hz, seconds, until = seconds) => Float32Array.from({ length: RATE * seconds }, (_, i) => i < until * RATE ? Math.sin(2 * Math.PI * hz * i / RATE) : 0);

const loudest = (s, col) => {
    let best = 0;
    for (let r = 1; r < s.rows; r++) if (s.db[r * s.cols + col] > s.db[best * s.cols + col]) best = r;
    return s.hz[best]
};

test('a tone lands on its own frequency, across the audible range', () => {
    for (const hz of [55, 440, 1000, 9000]) {
        const s = SS.spectrogram(tone(hz, 1), RATE);
        assert.ok(Math.abs(loudest(s, s.cols >> 1) / hz - 1) < .06, hz + ' came out as ' + loudest(s, s.cols >> 1))
    }
});

test('levels are decibels below the loudest cell, and silence sits on the floor', () => {
    const s = SS.spectrogram(tone(1000, 2, 1), RATE);
    assert.equal(Math.max(...s.db), 0);
    assert.equal(Math.min(...s.db), -80);
    const last = Array.from({ length: s.rows }, (_, r) => s.db[r * s.cols + s.cols - 1]);
    assert.ok(last.every(v => v === -80));
    assert.ok(Math.abs(s.duration - 2) < .001);
    assert.throws(() => SS.spectrogram(new Float32Array(RATE), RATE), /silent/)
});

test('a short click is not lost in a long range', () => {
    const x = new Float32Array(RATE * 60);
    x.set(tone(2000, .02), 30 * RATE);
    const s = SS.spectrogram(x, RATE),
        col = Array.from({ length: s.cols }, (_, c) => c).filter(c => Array.from({ length: s.rows }, (_, r) => s.db[r * s.cols + c]).some(v => v > -20));
    assert.ok(col.length && col.every(c => Math.abs(c / s.cols * 60 - 30) < .3))
});

const fig = SS.spectrogramFigure(SS.spectrogram(tone(440, 1), RATE)),
    raster = fig.items.find(i => i.image).image;

test('the figure has frequency, time and level scales', () => {
    const text = fig.items.map(i => i.text).filter(x => x !== undefined).join('|');
    for (const x of ['Frequency (Hz)', 'Time (s)', '20000', '-80', 'dB']) assert.ok(text.includes(x), x)
});

test('SVG embeds the picture as a PNG with the same pixels', () => {
    const png = Buffer.from(SS.toSvg(fig).match(/href="data:image\/png;base64,([^"]+)"/)[1], 'base64'),
        parts = [];
    let at = 8;
    while (at < png.length) {
        const size = png.readUInt32BE(at),
            name = png.toString('latin1', at + 4, at + 8);
        assert.equal(png.readUInt32BE(at + 8 + size), zlib.crc32(png.subarray(at + 4, at + 8 + size)));
        parts.push([name, png.subarray(at + 8, at + 8 + size)]);
        at += 12 + size
    }
    assert.deepEqual(parts.map(p => p[0]), ['IHDR', 'PLTE', 'IDAT', 'IEND']);
    const rows = zlib.inflateSync(parts[2][1]);
    assert.equal(rows.length, (raster.cols + 1) * raster.rows);
    for (const r of [0, 100, raster.rows - 1]) assert.deepEqual([...rows.subarray(r * (raster.cols + 1) + 1, (r + 1) * (raster.cols + 1))], [...raster.pixels.subarray(r * raster.cols, (r + 1) * raster.cols)])
});

test('PDF holds the picture as an image object', () => {
    const pdf = Buffer.from(SS.toPdf(fig)).toString('latin1'),
        id = pdf.match(/\/XObject << \/I0 (\d+) 0 R >>/)[1],
        body = pdf.match(new RegExp('\\n' + id + ' 0 obj\\n(<<.*?>>)\\nstream\\n([0-9a-f]+>)\\nendstream', 's'));
    assert.match(body[1], new RegExp('/Width ' + raster.cols + ' /Height ' + raster.rows));
    assert.equal(+body[1].match(/\/Length (\d+)/)[1], body[2].length);
    assert.equal(body[2].length, raster.pixels.length * 2 + 1);
    const at = +pdf.match(/startxref\n(\d+)/)[1],
        entries = pdf.slice(at).match(/\d{10} 00000 n/g);
    entries.forEach((e, i) => assert.ok(pdf.startsWith(i + 1 + ' 0 obj', +e.slice(0, 10))))
});

test('the panel saves the spectrogram in every format', async () => {
    const { run, $, downloads } = openStudio({ url: '?lib=0' });
    run("(renderRange = async () => { const d = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 5)); return { sampleRate: 44100, length: d.length, numberOfChannels: 2, getChannelData: () => d } }, imageBytes = async (fig, format, dpi) => new Uint8Array([dpi / 300]), 1)");
    for (const [format, type] of [['PNG', 'image/png'], ['TIFF', 'image/tiff'], ['SVG', 'image/svg+xml'], ['PDF', 'application/pdf'], ['CSV', 'text/csv']]) {
        $('gramFormat').value = format;
        $('gramFormat').onchange();
        assert.equal($('gramDpi').disabled, !['PNG', 'TIFF'].includes(format));
        await $('gramSave').onclick();
        assert.equal(downloads.at(-1).type, type);
        assert.equal($('gramSave').disabled, false)
    }
});
