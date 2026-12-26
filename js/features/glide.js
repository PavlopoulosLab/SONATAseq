'use strict';
// A preview of the whole alignment in eight seconds, then its conserved stretches one by one: first the overview, then the detail.
const GLIDE_SECONDS = 8,
    GLIDE_STEPS = 25,
    KEPT_SHARE = .9,
    KEPT_LEAST = 5;
let gliding = null;
// The share of all rows that have the most common letter. A gap counts against it.
const keptShare = c => (c.c[c.top] || 0) / rows.length;
// The same for the rows that are heard, column by column. The preview plays this.
function heardShares() {
    const heard = heardRows();
    if (heard.length === rows.length) return cols.map(keptShare);
    return cols.map((_, i) => {
        const tally = {};
        let most = 0;
        for (const j of heard) {
            const x = rows[j].seq[i];
            if (!gap(x)) most = Math.max(most, tally[x] = (tally[x] || 0) + 1)
        }
        return most / heard.length
    })
}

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
    glideFrom(0, pos)
}
// `from` is the share of the preview that has been heard already, when it goes on with other rows.
function glideFrom(from, back) {
    const shares = heardShares(),
        o = ctx.createOscillator(),
        g = ctx.createGain(),
        pan = ctx.createStereoPanner(),
        now = ctx.currentTime + .08,
        // When the whole preview would have begun.
        at = now - from * GLIDE_SECONDS,
        steps = Math.min(L, GLIDE_SECONDS * GLIDE_STEPS),
        loud = .22 * num('volume') / 100;
    o.type = 'triangle';
    o.connect(g).connect(pan).connect(ctx.destination);
    for (let k = Math.floor(from * steps); k < steps; k++) {
        const first = Math.floor(k * L / steps),
            some = shares.slice(first, Math.max(first + 1, Math.floor((k + 1) * L / steps))),
            share = some.reduce((s, x) => s + x, 0) / some.length;
        o.frequency.setTargetAtTime(220 * 2 ** (2.5 * share), Math.max(now, at + k * GLIDE_SECONDS / steps), .008)
    }
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(loud, now + .04);
    g.gain.setValueAtTime(loud, at + GLIDE_SECONDS - .05);
    g.gain.linearRampToValueAtTime(0, at + GLIDE_SECONDS);
    pan.pan.setValueAtTime(1.6 * from - .8, now);
    pan.pan.linearRampToValueAtTime(.8, at + GLIDE_SECONDS);
    o.start(now);
    o.stop(at + GLIDE_SECONDS + .05);
    gliding = {
        o,
        g,
        at,
        back,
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
    $('glide').textContent = gliding ? '■ Stop preview' : 'Preview (8 s)';
    $('glideNote').hidden = !gliding;
    $('glide').disabled = heardRows().length < 2;
    $('glide').title = $('glide').disabled ? 'Choose two or more rows to compare' : ''
}
let glideFor = null;
function showRuns() {
    $('glideBox').hidden = rows.length < 2;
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
const seekBeforeGlide = seek;
// Whoever goes somewhere during the preview has heard enough of it, and stays there.
seek = function(i) {
    if (gliding) {
        gliding.back = i;
        stopGlide()
    }
    seekBeforeGlide(i)
};
const refreshBeforeGlide = refresh;
refresh = function() {
    // A change of settings stops all sound. The preview then goes on from the same place, like the music does.
    const { at, back } = gliding ?? {},
        of = cols;
    refreshBeforeGlide();
    showRuns();
    showGlide();
    const from = at === undefined ? 1 : clamp((ctx.currentTime - at) / GLIDE_SECONDS, 0, 1);
    if (from < 1 && of === cols && heardRows().length > 1) glideFrom(from, back)
};
