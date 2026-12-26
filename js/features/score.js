'use strict';
// The live score: notes scroll along a wavy five line staff toward the playhead.
const STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const diatonic = p => Math.floor(p / 12) * 7 + STEPS[p % 12];
let scoreFrame = 0,
    sheetShown = false;

function drawScore() {
    if (!plan.length || $('notes').hidden) return;
    if (sheetShown) return followSheet();
    // Two fifths of what is in sight, so that the letters below it stay in sight too.
    const H = clamp(Math.round(Math.min(innerHeight, $('screen').clientHeight || innerHeight) * .4), 104, 360),
        [g, w] = surface('score', H),
        now = playing ? ctx.currentTime - start : plan[pos - A]?.t ?? 0,
        head = w * .2,
        speed = Math.max(70, 46 / Math.max(.05, timing().dt)),
        gapY = H / 13,
        bottom = H * .66,
        phase = stillness.matches ? 0 : now * speed,
        wave = x => 9 * Math.sin((x + phase) / 62);
    rect(g, P.bg, 0, 0, w, H);
    g.strokeStyle = P.text;
    g.lineWidth = 1.6;
    g.globalAlpha = .55;
    for (let line = 0; line < 5; line++) {
        g.beginPath();
        for (let x = 0; x <= w; x += 8) g.lineTo(x, bottom - line * gapY + wave(x));
        g.stroke()
    }
    g.globalAlpha = 1;
    rect(g, P.cursor, head - 1, H * .08, 2, H * .84);
    const colours = [teal, P.c, purple, amber],
        first = now - head / speed - 2,
        lastTime = now + (w - head) / speed;
    let lo = 0,
        hi = plan.length;
    while (lo < hi) {
        const mid = lo + hi >> 1;
        plan[mid].t < first ? lo = mid + 1 : hi = mid
    }
    for (let k = lo; k < plan.length && plan[k].t < lastTime; k++)
        for (const e of plan[k].a) {
            const x = head + (e.at - now) * speed;
            if (x < -20 || x > w + 20) continue;
            const sounding = playing && e.at <= now && now < e.at + e.l;
            if (e.sound === 'Drums') {
                rect(g, P.text, x - 2, H - 14 + (e.p % 3) * 3, 4, 4);
                continue
            }
            let p = e.p;
            while (p < 55) p += 12;
            while (p > 88) p -= 12;
            const y = bottom - (diatonic(p) - diatonic(64)) * gapY / 2 + wave(x),
                row = /^Row (\d+)/.exec(e.src),
                colour = row ? colours[(row[1] - 1) % 4] : e.src === 'Harmony' || e.src === 'Bass' ? P.text : amber;
            g.globalAlpha = row ? 1 : .55;
            g.fillStyle = colour;
            // Short lines carry notes that lie above or below the staff.
            const place = diatonic(p) - diatonic(64);
            for (let s = -2; s >= place; s -= 2) rect(g, P.text, x - gapY, bottom - s * gapY / 2 + wave(x), gapY * 2, 1.4);
            for (let s = 10; s <= place; s += 2) rect(g, P.text, x - gapY, bottom - s * gapY / 2 + wave(x), gapY * 2, 1.4);
            rect(g, colour, x, y - 1, Math.max(0, e.l * speed - 4), 2);
            g.beginPath();
            g.ellipse(x, y, gapY * (sounding ? .72 : .55), gapY * (sounding ? .55 : .42), -.35, 0, 7);
            g.fill();
            if ([1, 3, 6, 8, 10].includes(p % 12)) text(g, '♯', x - gapY - 4, y + 4, colour);
            g.globalAlpha = 1
        }
}

function animateScore() {
    cancelAnimationFrame(scoreFrame);
    const step = () => {
        drawScore();
        if (playing) scoreFrame = requestAnimationFrame(step)
    };
    step()
}

const startPlayback = play;
play = async function() {
    await startPlayback();
    animateScore()
};
const drawViews = draw;
draw = function() {
    drawViews();
    if (!playing) drawScore()
};
