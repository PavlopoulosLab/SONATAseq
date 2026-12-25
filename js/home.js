'use strict';
// The front page player: a molecule or a name, one note per letter, with a small band.
(() => {
    const $ = id => document.getElementById(id),
        canvas = $('stave'),
        still = matchMedia('(prefers-reduced-motion: reduce)'),
        LEAD = .7,
        // Each chord lasts eight letters: C, A minor, F, G.
        CHORDS = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
        STEPS = { glass: .22, island: .21, night: .245 };
    let ctx = null,
        out = null,
        noise = null,
        timer = 0,
        playing = false,
        times = [],
        sound = 'glass',
        song = null,
        notes = [],
        colours = {};

    const pick = (attribute, value) => {
        for (const b of document.querySelectorAll('[' + attribute + ']')) b.setAttribute('aria-pressed', String(b.getAttribute(attribute) === value))
    };

    function choose(key) {
        song = SS.SONGS[key];
        notes = SS.tune(song.sequence, song.type);
        pick('data-song', key);
        idle()
    }

    function chooseName(text) {
        const letters = SS.letters(text);
        if (!letters) return false;
        const once = SS.tune(letters, 'protein'),
            silent = [...new Set(once.filter(n => !n.name).map(n => n.letter))];
        // A short name repeats until it makes a tune, with a breath between.
        const breath = { letter: '', name: null, pitch: null, level: .5, hue: null };
        notes = [];
        do notes.push(...once, breath); while (notes.length < 40);
        song = { title: letters, name: true, silent, letters: once.length };
        pick('data-song', '');
        idle();
        return once.some(n => n.name)
    }

    function describe() {
        if (!song.name) return song.type !== 'protein' ? 'The ' + (song.type === 'dna' ? 'first ' : '') + notes.length + ' bases of ' + song.title + '. Each of the four bases has its own pitch.' : 'The ' + notes.length + ' amino acids of ' + song.title + '. Water-loving ones sound higher. The backing band is added.';
        const list = song.silent.join(', ').replace(/, (?=[^,]*$)/, ' and ');
        return song.title + ' as amino acids. ' + (list ? list + (song.silent.length > 1 ? ' are' : ' is') + ' not among the 20 standard ones, so ' + (song.silent.length > 1 ? 'they rest.' : 'it rests.') : 'Every letter is one of the 20 standard ones.') + ' Your name stays in this browser.'
    }

    function idle() {
        $('hear').textContent = song.name ? 'Play my name' : { 7: 'Play insulin', 1: 'Play hemoglobin', 2: 'Play mitochondrial DNA', 10: 'Play the glow', 12: 'Play silk', 17: 'Play a telomere', 23: 'Play a microRNA' }[song.lib];
        $('reading').textContent = '';
        draw()
    }

    /* drawing */
    function readColours() {
        const css = getComputedStyle(document.documentElement);
        for (const name of ['text', 'accent', 'orange-fill', 'cv-a', 'cv-c', 'cv-g', 'cv-t', 'cv-celltext', 'bg']) colours[name] = css.getPropertyValue('--' + name).trim()
    }

    // Which letter sounds now, as a number with a fraction. Minus while the staff rolls in.
    function place() {
        if (!playing) return null;
        const now = ctx.currentTime;
        let i = times.length - 1;
        while (i > 0 && times[i] > now) i--;
        if (now < times[0]) return (now - times[0]) / LEAD;
        return i + Math.min(1, (now - times[i]) / STEPS[sound])
    }

    function draw() {
        const w = canvas.clientWidth,
            h = canvas.clientHeight,
            d = Math.min(devicePixelRatio, 2),
            g = canvas.getContext('2d'),
            at = place(),
            gap = w < 700 ? 38 : 52,
            r = gap * .3,
            shown = Math.floor(w / gap),
            rest = Math.max(0, Math.min((w - 1120) / 2, w)) + 24 + r,
            head = w * .32;
        canvas.width = w * d;
        canvas.height = h * d;
        g.scale(d, d);
        const current = at === null || at < 0 ? -1 : Math.floor(at);
        let origin = rest;
        if (at !== null) {
            if (still.matches) origin = rest - Math.floor(Math.max(0, current) / (shown - 2)) * (shown - 2) * gap;
            else {
                const ease = at < 0 ? (1 + at) ** 2 * (1 - 2 * at) : 1;
                origin = rest + (head - rest) * ease - Math.max(0, at) * gap
            }
        }
        const wave = x => h * .055 * Math.sin((x - (still.matches ? 0 : origin * .6)) / 150);
        g.strokeStyle = colours.text;
        g.globalAlpha = .38;
        g.lineWidth = 1.6;
        for (let line = 0; line < 5; line++) {
            g.beginPath();
            for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, h * .3 + line * h * .115 + wave(x));
            g.stroke()
        }
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        notes.forEach((n, i) => {
            const x = origin + i * gap;
            if (x < -gap || x > w + gap || !n.letter) return;
            const y = h * .86 - n.level * h * .66 + wave(x),
                on = i === current && n.pitch !== null,
                since = on ? at - i : 0,
                size = r * (on ? 1.55 - .4 * since : 1);
            g.globalAlpha = i < current ? .35 : 1;
            if (on && !still.matches) {
                g.strokeStyle = colours['orange-fill'];
                g.globalAlpha = 1 - since;
                g.lineWidth = 2;
                g.beginPath();
                g.arc(x, y, size + since * 34, 0, 7);
                g.stroke();
                g.globalAlpha = 1
            }
            g.strokeStyle = colours.text;
            g.lineWidth = 1.6;
            if (n.pitch !== null) {
                g.beginPath();
                g.moveTo(x + size, y);
                g.lineTo(x + size, y - 38);
                g.stroke()
            }
            g.beginPath();
            g.ellipse(x, y, size * 1.14, size, -.3, 0, 7);
            g.fillStyle = n.pitch === null ? colours.bg : on ? colours['orange-fill'] : colours[['cv-a', 'cv-c', 'cv-g', 'cv-t'][n.hue]];
            g.fill();
            if (n.pitch === null) g.stroke();
            g.fillStyle = n.pitch === null ? colours.text : colours['cv-celltext'];
            g.font = '700 ' + Math.round(size * .95) + 'px Arial, Helvetica, sans-serif';
            g.fillText(n.letter, x, y + 1)
        });
        g.globalAlpha = 1;
        return current
    }

    /* sound */
    const hz = p => 440 * 2 ** ((p - 69) / 12);

    function tone(type, frequency, at, length, level, cutoff) {
        const o = ctx.createOscillator(),
            v = ctx.createGain();
        o.type = type;
        o.frequency.value = frequency;
        v.gain.setValueAtTime(0, at);
        v.gain.linearRampToValueAtTime(level, at + .008);
        v.gain.exponentialRampToValueAtTime(.0008, at + length);
        if (cutoff) {
            const f = ctx.createBiquadFilter();
            f.frequency.value = cutoff;
            o.connect(f).connect(v)
        } else o.connect(v);
        v.connect(out);
        o.start(at);
        o.stop(at + length + .02);
        return o
    }

    function hiss(at, length, level, cutoff) {
        const s = ctx.createBufferSource(),
            f = ctx.createBiquadFilter(),
            v = ctx.createGain();
        s.buffer = noise;
        f.type = 'highpass';
        f.frequency.value = cutoff;
        v.gain.setValueAtTime(level, at);
        v.gain.exponentialRampToValueAtTime(.0008, at + length);
        s.connect(f).connect(v).connect(out);
        s.start(at, Math.random() * .3, length + .02)
    }
    const kick = at => tone('sine', 130, at, .22, .5).frequency.exponentialRampToValueAtTime(44, at + .11);

    const BANDS = {
        glass(i, at, p, chord) {
            if (p) {
                tone('sine', hz(p + 12), at, 1.1, .17);
                tone('sine', hz(p + 12) * 3.93, at, .18, .035)
            }
            if (i % 8 === 0) chord.forEach((c, k) => tone('triangle', hz(c + 12), at + k * .05, 1.9, .06));
            if (i % 4 === 0) tone('sine', hz(chord[0]), at, .9, .16)
        },
        island(i, at, p, chord) {
            if (p) {
                tone('sine', hz(p), at, .55, .2);
                tone('triangle', hz(p) * 2, at, .3, .06)
            }
            if (i % 4 === 2) chord.forEach(c => tone('square', hz(c + 12), at, .11, .04, 1700));
            if ([0, 3, 6].includes(i % 8)) tone('triangle', hz(chord[i % 8 === 6 ? 2 : 0] - 12), at, .42, .34);
            if (i % 8 === 4) {
                kick(at);
                hiss(at, .1, .12, 1800)
            }
            hiss(at, .03, i % 2 ? .05 : .025, 7000)
        },
        night(i, at, p, chord) {
            if (p) {
                tone('sawtooth', hz(p), at, .4, .11, 2100);
                tone('sawtooth', hz(p) * 1.006, at, .4, .07, 2100)
            }
            tone('sawtooth', hz(chord[0] - 12), at, .19, .2, 420);
            if (i % 8 === 0) chord.forEach(c => tone('sawtooth', hz(c + 12), at, 1.9, .028, 900));
            if (i % 2 === 0) kick(at);
            else hiss(at, .05, .09, 8000);
            if (i % 4 === 2) hiss(at, .14, .13, 1500)
        }
    };

    // Letters are scheduled a moment ahead, so the sound can change while it plays.
    function schedule() {
        while (times.length < notes.length && (times.at(-1) + STEPS[sound]) < ctx.currentTime + .25) {
            const i = times.length;
            times.push(times[i - 1] + STEPS[sound]);
            sing(i)
        }
        if (times.length === notes.length && ctx.currentTime > times.at(-1) + 1) stop()
    }
    const sing = i => BANDS[sound](i, times[i], notes[i].pitch, CHORDS[(i >> 3) % 4]);

    function stop() {
        if (!playing) return;
        playing = false;
        clearInterval(timer);
        out.gain.setTargetAtTime(0, ctx.currentTime, .03);
        const old = out;
        setTimeout(() => old.disconnect(), 300);
        idle()
    }

    async function start() {
        stop();
        ctx ??= new AudioContext();
        await ctx.resume();
        if (!noise) {
            noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
            noise.getChannelData(0).forEach((x, i, all) => all[i] = Math.random() * 2 - 1)
        }
        out = ctx.createGain();
        out.gain.value = .9;
        out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
        times = [ctx.currentTime + LEAD];
        playing = true;
        sing(0);
        timer = setInterval(schedule, 60);
        $('hear').textContent = 'Stop';
        $('hearStatus').textContent = describe();
        frame()
    }

    function frame() {
        if (!playing) return;
        const n = notes[draw()];
        if (n) $('reading').textContent = n.name ?? (n.letter ? n.letter + ' rests' : '');
        requestAnimationFrame(frame)
    }

    $('hear').onclick = () => playing ? stop() : start();
    for (const b of document.querySelectorAll('[data-song]')) b.onclick = () => {
        stop();
        choose(b.dataset.song);
        start()
    };
    for (const b of document.querySelectorAll('[data-sound]')) b.onclick = () => {
        sound = b.dataset.sound;
        pick('data-sound', sound);
        if (!playing) start()
    };
    $('nameForm').onsubmit = e => {
        e.preventDefault();
        stop();
        if (chooseName($('name').value || $('name').placeholder)) start();
        else $('hearStatus').textContent = 'Type a name in Latin letters, with at least one amino acid letter such as A, E, L or S.'
    };
    document.addEventListener('visibilitychange', () => document.hidden && stop());
    addEventListener('resize', draw);
    document.addEventListener('themechange', () => {
        readColours();
        draw()
    });
    readColours();
    choose('insulin')
})();
