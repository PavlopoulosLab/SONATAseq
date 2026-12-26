'use strict';
// Records the music with moving notes and letters as a video, in real time.
const VIDEO_SIZES = { 'Wide, 16 by 9': [1280, 720], Square: [1080, 1080], 'Tall, for phones': [720, 1280] },
    VIDEO_TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
let video = null;
$('video').onclick = () => {
    $('videoStatus').textContent = '';
    $('videoBox').showModal()
};
$('videoClose').onclick = () => $('videoBox').close();

const shorten = (g, s, width) => {
    if (g.measureText(s).width <= width) return s;
    while (s.length > 1 && g.measureText(s + '…').width > width) s = s.slice(0, -1);
    return s + '…'
};

// One picture: the title, the notes on a staff, the letters, and how far along the music is.
function drawFrame(g, w, h) {
    const now = playing ? ctx.currentTime - start : 0,
        { dt } = timing(),
        tall = h > w,
        edge = w * .05,
        unit = Math.min(w, h) / 720,
        head = w * .3,
        speed = Math.max(90, 60 / Math.max(.05, dt)) * unit * (tall ? .8 : 1.2),
        top = h * .2,
        staff = h * (tall ? .3 : .38),
        gapY = staff / 13,
        bottom = top + staff * .66,
        line = (x, y, size, s, color, bold) => {
            g.font = (bold ? 'bold ' : '') + size * unit + 'px Arial, Helvetica, sans-serif';
            text(g, s, x, y, color)
        };
    rect(g, P.bg, 0, 0, w, h);
    g.font = 'bold ' + 40 * unit + 'px Arial, Helvetica, sans-serif';
    line(edge, h * .085, 40, shorten(g, label, w - 2 * edge), P.text, true);
    g.font = 24 * unit + 'px Arial, Helvetica, sans-serif';
    line(edge, h * .085 + 36 * unit, 24, shorten(g, (val('mode') === 'Arranged' ? val('style') : val('mode') + ' listening') + ', ' + val('key') + ' ' + val('scale').toLowerCase(), w - 2 * edge), P.label);
    const wave = x => 9 * unit * Math.sin((x + now * speed * (stillness.matches ? 0 : 1)) / (62 * unit)),
        colors = [teal, P.c, purple, amber];
    g.strokeStyle = P.text;
    g.lineWidth = 1.6 * unit;
    g.globalAlpha = .5;
    for (let k = 0; k < 5; k++) {
        g.beginPath();
        for (let x = 0; x <= w; x += 8) g.lineTo(x, bottom - k * gapY + wave(x));
        g.stroke()
    }
    g.globalAlpha = 1;
    rect(g, P.cursor, head - 1, top, 3 * unit, staff);
    for (const c of plan) {
        if (c.t < now - head / speed - 3) continue;
        if (c.t > now + (w - head) / speed) break;
        for (const e of c.a) {
            if (e.sound === 'Drums') continue;
            const x = head + (e.at - now) * speed,
                place = diatonic(((e.p - 55) % 34 + 34) % 34 > e.p - 55 ? e.p + 12 * Math.ceil((55 - e.p) / 12) : e.p > 88 ? e.p - 12 * Math.ceil((e.p - 88) / 12) : e.p) - diatonic(64),
                y = bottom - place * gapY / 2 + wave(x),
                row = /^Row (\d+)/.exec(e.src)?.[1],
                color = row ? colors[(row - 1) % 4] : e.src === 'You' ? pink : amber,
                on = playing && e.at <= now && now < e.at + e.l;
            g.globalAlpha = row || e.src === 'You' ? 1 : .5;
            rect(g, color, x, y - unit, Math.max(0, e.l * speed - 4), 2.4 * unit);
            g.fillStyle = color;
            g.beginPath();
            g.ellipse(x, y, gapY * (on ? .8 : .55), gapY * (on ? .62 : .42), -.35, 0, 7);
            g.fill();
            g.globalAlpha = 1
        }
    }
    // Letters pass the same line as the notes do.
    const cellW = 40 * unit,
        listTop = top + staff + 30 * unit,
        order = viewOrder(),
        shown = order.slice(0, Math.max(1, Math.floor((h * .9 - listTop) / (44 * unit)))),
        step = Math.min(44 * unit, 44 * unit),
        spot = A + (playing ? soundingColumn() : 0);
    shown.forEach((j, k) => {
        const y = listTop + k * step;
        for (let i = Math.max(A, Math.floor(spot - head / cellW) - 1); i <= B; i++) {
            const x = head + (i - spot) * cellW;
            if (x > w) break;
            const a = rows[j].seq[i],
                here = i === Math.floor(spot);
            g.globalAlpha = (isHeard(rows[j]) ? 1 : .35) * (here ? 1 : .62);
            const color = gap(a) ? P.gap : val('palette') === 'Letters' ? themed(a) : colorOf(a, i) ?? P.gap;
            rect(g, color, x + 1, y, cellW - 2, step - 6 * unit);
            line(x + cellW * .3, y + step * .62, 24, a, gap(a) ? P.gaptext : val('palette') === 'Letters' ? P.celltext : SS.inkOn(color), here);
            g.globalAlpha = 1
        }
    });
    if (shown.length < rows.length) line(edge, listTop + shown.length * step + 18 * unit, 18, 'and ' + (rows.length - shown.length) + ' more', P.label);
    const share = clamp(now / (plan.length * dt), 0, 1);
    rect(g, P.grid, edge, h * .945, w - 2 * edge, 4 * unit);
    rect(g, teal, edge, h * .945, (w - 2 * edge) * share, 4 * unit);
    line(edge, h * .982, 20, 'Nucleotune', P.label);
    const where = 'Column ' + Math.min(B + 1, Math.floor(spot) + 1) + ' of ' + L;
    g.font = 20 * unit + 'px Arial, Helvetica, sans-serif';
    line(w - edge - g.measureText(where).width, h * .982, 20, where, P.label)
}

$('videoStart').onclick = () => recordVideo(0);
// A sound device may need a second or two to wake up, as headphones without a wire do. Until then the clock of
// the music stands still, and a picture recorded meanwhile would run behind the sound. Gives up after 20 seconds.
async function soundAwake() {
    const from = ctx.currentTime;
    for (let k = 0; k < 1000 && ctx.currentTime === from; k++) await new Promise(r => setTimeout(r, 20));
    return ctx.currentTime !== from
}
// Some browsers promise a format and then cannot make it. `from` is the first format still worth trying.
async function recordVideo(from) {
    const say = s => $('videoStatus').textContent = s,
        kindOf = globalThis.MediaRecorder && VIDEO_TYPES.find((t, i) => i >= from && MediaRecorder.isTypeSupported(t)),
        canvas = document.createElement('canvas');
    if (from && !kindOf) return tell('This browser could not make the video. Save a WAV instead.');
    if (!kindOf || !canvas.captureStream) return say('This browser cannot record video. Use a recent Chrome, Edge, Firefox or Safari, or save a WAV instead.');
    const seconds = plan.length * timing().dt;
    if (!events().length) return say('Nothing sounds in this range.');
    if (seconds > 600) return say('Choose a range under 10 minutes.');
    const [w, h] = VIDEO_SIZES[val('videoShape')],
        g = canvas.getContext('2d'),
        looped = $('loop').checked;
    canvas.width = w;
    canvas.height = h;
    // The first try waits in the open window, where it can still be called off.
    const asked = $('videoBox').open;
    let awake = false;
    $('videoStart').disabled = true;
    say('Waiting for the sound to start.');
    try {
        await audio();
        awake = await soundAwake()
    } finally {
        $('videoStart').disabled = false;
        say('')
    }
    if (asked && !$('videoBox').open) return;
    if (!awake) return say('The sound did not start, so nothing was recorded. Check the sound output of your device and try again.');
    silence();
    $('loop').checked = false;
    pos = A;
    const tap = ctx.createMediaStreamDestination(),
        stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...tap.stream.getAudioTracks()]),
        recorder = new MediaRecorder(stream, { mimeType: kindOf, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 }),
        pieces = [];
    recorder.ondataavailable = e => pieces.push(e.data);
    recorder.onstop = () => {
        clearInterval(video?.timer);
        video = null;
        $('loop').checked = looped;
        $('videoBar').hidden = true;
        if (!pieces.some(p => p.size)) {
            silence();
            return recordVideo(VIDEO_TYPES.indexOf(kindOf) + 1)
        }
        const type = kindOf.split(';')[0];
        SS.download('nucleotune.' + type.split('/')[1], new Blob(pieces, { type }), type);
        tell('Video saved.')
    };
    drawFrame(g, w, h);
    video = {
        recorder,
        // A timer goes on, slowly, when the tab is hidden. An animation frame would stop.
        timer: setInterval(() => {
            drawFrame(g, w, h);
            $('videoTime').value = clamp((ctx.currentTime - start) / seconds, 0, 1)
        }, 33)
    };
    $('videoBox').close();
    $('videoBar').hidden = false;
    recorder.start(1000);
    await play();
    chain?.an.connect(tap)
}
// The end of the music, or Stop, ends the video.
silenceListeners.push(() => {
    if (playing && video?.recorder.state === 'recording') video.recorder.stop()
});
$('videoStop').onclick = () => stop();
