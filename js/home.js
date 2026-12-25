'use strict';
// The demo on the home page: the start of human beta globin, one note per amino acid.
(() => {
    const SEQUENCE = 'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVY',
        // Amino acids from most water-avoiding to most water-loving (GES scale).
        ORDER = 'FMILVCWATGSPYHQNEKDR',
        PENTATONIC = [0, 2, 4, 7, 9],
        STEP = .24,
        canvas = document.getElementById('stave'),
        button = document.getElementById('hear'),
        status = document.getElementById('hearStatus'),
        still = matchMedia('(prefers-reduced-motion: reduce)');
    const degree = letter => Math.floor(ORDER.indexOf(letter) * .75),
        midi = letter => 52 + 12 * Math.floor(degree(letter) / 5) + PENTATONIC[degree(letter) % 5];
    let ctx = null,
        master = null,
        startedAt = 0,
        playing = false;

    function draw() {
        const css = getComputedStyle(document.documentElement),
            colour = name => css.getPropertyValue(name).trim(),
            w = canvas.clientWidth,
            h = canvas.clientHeight,
            d = Math.min(devicePixelRatio, 2),
            g = canvas.getContext('2d');
        canvas.width = w * d;
        canvas.height = h * d;
        g.scale(d, d);
        const now = playing ? ctx.currentTime - startedAt : -1,
            drift = playing && !still.matches ? now * 40 : 0,
            wave = x => 14 * Math.sin((x + drift) / 85);
        g.strokeStyle = colour('--text');
        g.globalAlpha = .4;
        g.lineWidth = 2;
        for (let line = 0; line < 5; line++) {
            g.beginPath();
            for (let x = 0; x <= w; x += 6) g.lineTo(x, h * .28 + line * h * .11 + wave(x));
            g.stroke()
        }
        g.globalAlpha = 1;
        const shown = w < 600 ? 18 : SEQUENCE.length,
            current = Math.floor(now / STEP),
            first = playing ? Math.max(0, Math.min(SEQUENCE.length - shown, current - shown / 2 | 0)) : 0,
            gap = w / shown,
            fills = ['--cv-a', '--cv-c', '--cv-g', '--cv-t'];
        g.font = '600 ' + Math.min(14, gap * .55) + 'px ui-monospace, monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (let i = 0; i < shown; i++) {
            const k = first + i,
                x = gap * (i + .5),
                y = h * .9 - degree(SEQUENCE[k]) / 14 * h * .72 + wave(x),
                on = playing && k === current,
                r = Math.min(13, gap * .46) * (on ? 1.4 : 1);
            g.strokeStyle = colour('--text');
            g.beginPath();
            g.moveTo(x + r - 1, y);
            g.lineTo(x + r - 1, y - 34);
            g.stroke();
            g.fillStyle = on ? colour('--orange-fill') : colour(fills[ORDER.indexOf(SEQUENCE[k]) / 5 | 0]);
            g.beginPath();
            g.ellipse(x, y, r * 1.15, r, -.3, 0, 7);
            g.fill();
            g.fillStyle = colour('--cv-celltext');
            g.fillText(SEQUENCE[k], x, y + 1)
        }
    }

    function note(pitch, at) {
        for (const [ratio, level] of [[1, .2], [2, .05]]) {
            const o = ctx.createOscillator(),
                v = ctx.createGain();
            o.type = 'triangle';
            o.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * ratio;
            v.gain.setValueAtTime(0, at);
            v.gain.linearRampToValueAtTime(level, at + .01);
            v.gain.exponentialRampToValueAtTime(.001, at + .5);
            o.connect(v).connect(master);
            o.start(at);
            o.stop(at + .52)
        }
    }

    function stop() {
        playing = false;
        master?.disconnect();
        master = null;
        button.textContent = 'Hear hemoglobin';
        status.textContent = '';
        draw()
    }

    function frame() {
        if (!playing) return;
        if (ctx.currentTime - startedAt > SEQUENCE.length * STEP + .3) return stop();
        draw();
        requestAnimationFrame(frame)
    }
    button.addEventListener('click', async () => {
        if (playing) return stop();
        ctx ??= new AudioContext();
        await ctx.resume();
        master = ctx.createGain();
        master.connect(ctx.destination);
        startedAt = ctx.currentTime + .08;
        [...SEQUENCE].forEach((letter, i) => note(midi(letter), startedAt + i * STEP));
        playing = true;
        button.textContent = 'Stop';
        status.textContent = 'Playing the first ' + SEQUENCE.length + ' residues of human beta globin. Water-loving residues sound higher.';
        frame()
    });
    addEventListener('resize', draw);
    document.addEventListener('themechange', draw);
    draw()
})();
