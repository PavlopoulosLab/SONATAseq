'use strict';
// Spectrogram of a finished recording: how loud each frequency is at each moment.
(() => {
    const SS = globalThis.SS ||= {},
        SIZE = 4096,
        FLOOR = -80,
        LOW = 20,
        HIGH = 20000;

    // In-place FFT of SIZE points, with the tables made once.
    const turn = new Float64Array(SIZE),
        order = new Uint16Array(SIZE),
        hann = new Float64Array(SIZE);
    for (let i = 0, bits = Math.log2(SIZE); i < SIZE; i++) {
        turn[i] = i < SIZE / 2 ? Math.cos(2 * Math.PI * i / SIZE) : -Math.sin(2 * Math.PI * (i - SIZE / 2) / SIZE);
        for (let b = 0; b < bits; b++) order[i] |= (i >> b & 1) << bits - 1 - b;
        hann[i] = .5 - .5 * Math.cos(2 * Math.PI * i / SIZE)
    }
    function fft(re, im) {
        for (let half = 1; half < SIZE; half *= 2)
            for (let k = 0, step = SIZE / 2 / half; k < half; k++) {
                const c = turn[k * step],
                    s = turn[k * step + SIZE / 2];
                for (let a = k; a < SIZE; a += 2 * half) {
                    const b = a + half,
                        x = re[b] * c - im[b] * s,
                        y = re[b] * s + im[b] * c;
                    re[b] = re[a] - x;
                    im[b] = im[a] - y;
                    re[a] += x;
                    im[a] += y
                }
            }
    }

    // `db` holds rows from high to low frequency. 0 is the loudest cell and -80 the floor.
    // Each cell keeps the loudest of the windows and bins it covers, so short sounds stay visible.
    SS.spectrogram = (samples, rate, { cols: most = 900, rows = 240 } = {}) => {
        const hop = Math.max(256, Math.min(SIZE / 2, Math.floor(samples.length / most))),
            frames = Math.max(1, Math.ceil(samples.length / hop)),
            cols = Math.min(most, frames),
            top = Math.min(HIGH, rate / 2),
            edge = r => top * (LOW / top) ** (r / rows),
            hz = Array.from({ length: rows }, (_, r) => Math.sqrt(edge(r) * edge(r + 1))),
            power = new Float64Array(cols * rows),
            re = new Float64Array(SIZE),
            im = new Float64Array(SIZE),
            bin = rate / SIZE;
        for (let f = 0; f < frames; f++) {
            const from = f * hop - SIZE / 2;
            im.fill(0);
            for (let i = 0; i < SIZE; i++) re[order[i]] = (samples[from + i] || 0) * hann[i];
            fft(re, im);
            const col = Math.floor(f * cols / frames),
                at = k => k < SIZE / 2 ? re[k] ** 2 + im[k] ** 2 : 0;
            for (let r = 0; r < rows; r++) {
                const a = Math.ceil(edge(r + 1) / bin),
                    b = Math.floor(edge(r) / bin);
                let p = 0;
                for (let k = a; k <= b; k++) p = Math.max(p, at(k));
                if (a > b) {
                    // Rows narrower than a bin lie between two of them.
                    const x = hz[r] / bin,
                        k = Math.floor(x);
                    p = at(k) * (k + 1 - x) + at(k + 1) * (x - k)
                }
                const cell = r * cols + col;
                if (p > power[cell]) power[cell] = p
            }
        }
        const loudest = power.reduce((a, b) => Math.max(a, b), 0);
        if (loudest < 1e-9) throw Error('This range is silent, so there is nothing to draw.');
        return { cols, rows, hz, floor: FLOOR, low: LOW, high: top, duration: samples.length / rate, db: Float32Array.from(power, p => Math.max(FLOOR, 10 * Math.log10(p / loudest))) }
    }
})();
