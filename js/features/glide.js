'use strict';
// The whole alignment in eight seconds, then its conserved stretches one by one: first the overview, then the detail.
const GLIDE_SECONDS = 8,
    GLIDE_STEPS = 25,
    KEPT_SHARE = .9,
    KEPT_LEAST = 5;
let gliding = null;
// The share of all rows that have the most common letter. A gap counts against it.
const keptShare = c => (c.c[c.top] || 0) / rows.length;

function conservedRuns() {
    const out = [];
    let from = -1;
    for (let i = 0; i <= L; i++) {
        const ok = i < L && keptShare(cols[i]) >= KEPT_SHARE;
        if (ok && from < 0) from = i;
        if (!ok && from >= 0) {
            if (i - from >= KEPT_LEAST) out.push([from, i - 1]);
            from = -1
        }
    }
    return out.sort((x, y) => y[1] - y[0] - x[1] + x[0] || x[0] - y[0])
}

async function startGlide() {
    if (playing) stop();
    await audio();
    stopGlide();
    const o = ctx.createOscillator(),
        g = ctx.createGain(),
        pan = ctx.createStereoPanner(),
        at = ctx.currentTime + .08,
        steps = Math.min(L, GLIDE_SECONDS * GLIDE_STEPS),
        loud = .22 * num('volume') / 100;
    o.type = 'triangle';
    o.connect(g).connect(pan).connect(ctx.destination);
    for (let k = 0; k < steps; k++) {
        const from = Math.floor(k * L / steps),
            some = cols.slice(from, Math.max(from + 1, Math.floor((k + 1) * L / steps))),
            share = some.reduce((s, c) => s + keptShare(c), 0) / some.length;
        o.frequency.setTargetAtTime(220 * 2 ** (2.5 * share), at + k * GLIDE_SECONDS / steps, .008)
    }
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + .04);
    g.gain.setValueAtTime(loud, at + GLIDE_SECONDS - .05);
    g.gain.linearRampToValueAtTime(0, at + GLIDE_SECONDS);
    pan.pan.setValueAtTime(-.8, at);
    pan.pan.linearRampToValueAtTime(.8, at + GLIDE_SECONDS);
    o.start(at);
    o.stop(at + GLIDE_SECONDS + .05);
    gliding = {
        o,
        g,
        back: pos,
        // The marker walks along, so that the eye finds what the ear heard.
        timer: setInterval(() => {
            const i = Math.floor((ctx.currentTime - at) / GLIDE_SECONDS * L);
            if (i >= L) return stopGlide();
            pos = clamp(i, 0, L - 1);
            draw()
        }, 60)
    };
    showGlide()
}
function stopGlide() {
    if (!gliding) return;
    const { o, g, back, timer } = gliding;
    gliding = null;
    clearInterval(timer);
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(0, ctx.currentTime, .015);
    o.stop(ctx.currentTime + .1);
    pos = clamp(back, A, B);
    draw();
    showGlide()
}
function showGlide() {
    $('glide').textContent = gliding ? '■ Stop the overview' : '▶︎ Hear it all in 8 seconds';
    $('glide').disabled = rows.length < 2
}
let glideFor = null;
function showRuns() {
    $('hearRow').hidden = $('glideBox').hidden = rows.length < 2;
    if (glideFor === cols) return;
    glideFor = cols;
    stopGlide();
    showGlide();
    const list = conservedRuns();
    $('glideList').innerHTML = list.length ? '<p>' + list.length + (list.length === 1 ? ' stretch' : ' stretches') + ' of ' + KEPT_LEAST + ' or more columns where at least 90% of the rows agree' + (list.length > 12 ? '. The 12 longest:' : ', longest first:') + '</p><div class="row compact">' + list.slice(0, 12).map(([a, b]) => '<button ' + act('listen', a, b) + ' aria-label="Hear columns ' + (a + 1) + ' to ' + (b + 1) + '">▶︎ ' + (a + 1) + ' to ' + (b + 1) + '</button>').join('') + '<button ' + act('allColumns') + '>Whole alignment</button></div>' : '<p>No stretch of ' + KEPT_LEAST + ' columns where at least 90% of the rows agree.</p>'
}
ACTIONS.allColumns = () => $('entire').click();
$('glide').onclick = () => gliding ? stopGlide() : startGlide().catch(e => tell(e.message));
silenceListeners.push(stopGlide);
const refreshBeforeGlide = refresh;
refresh = function() {
    refreshBeforeGlide();
    showRuns()
};
