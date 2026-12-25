'use strict';
// Draws the superposed structures and walks along them with the music.
$('shapeStage').innerHTML = '<canvas id="shape3d" tabindex="0" role="img" aria-label="The structures in three dimensions. Arrow keys turn them, plus and minus zoom. The text below describes the current column."></canvas><p id="shapeNow"></p><div id="shapeKey"></div><div class="row compact"><label>Color <select id="shapeColor">' + opts(['Rows', ...SHAPE_KINDS.slice(1)]) + '</select></label><label>Camera <select id="shapeCamera">' + opts(['Turn with the music', 'Walk along the chain', 'Stay still']) + '</select></label><button id="shapeOut" aria-label="Zoom out">−</button><button id="shapeIn" aria-label="Zoom in">+</button><button id="shapeReset">Reset view</button><button id="shapePng">Save picture</button></div><p class="hint"><span class="mouse-only">Drag to turn. Click a residue to go there.</span><span class="touch-only">Swipe sideways to turn. Tap a residue to go there.</span> Press Play and the markers walk along the chains.</p>';
if (matchMedia('(prefers-reduced-motion: reduce)').matches) $('shapeCamera').value = 'Stay still';

const FRONT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    TRAIL = 7;
let turned = FRONT,
    zoomed = 1,
    // Where the camera looks. Null until the first picture.
    aim = null,
    scene = null,
    spots = [],
    shapeFrame = 0,
    lastFrame = 0,
    // After a drag the camera waits before it follows again.
    waitUntil = 0;

const rgb = c => {
        const h = c.replace('#', ''),
            full = h.length < 6 ? Array.from(h, x => x + x).join('') : h;
        return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) || 0)
    },
    blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
    css = a => 'rgb(' + a.map(Math.round).join(' ') + ')';
const rowColor = j => [teal, amber, purple, pink, P.c][j % 5];

// Both ends of the color scale: blue for buried or near, amber for exposed or far. The hue changes as well as the
// lightness, because parts farther away are drawn fainter.
const shapeRamp = () => (P.cursor === '#ffffff' ? ['#4a6fae', '#ffc85c'] : ['#8fb0dc', '#b34700']).map(rgb);

// The parts that change only with the structures, the reference or the size of the job.
function shapeScene() {
    const data = shapeData();
    if (scene?.data === data) return scene;
    const all = data.moved.flatMap(m => m ? m.filter(Boolean) : []),
        middle = [0, 1, 2].map(k => all.reduce((s, p) => s + p[k], 0) / all.length),
        steps = all.length > 4000 ? 1 : all.length > 1500 ? 3 : 6;
    aim = null;
    return scene = { data, middle, radius: Math.max(8, ...all.map(p => Math.hypot(...p.map((v, k) => v - middle[k])))), chains: data.moved.map((m, j) => m && { j, ca: m, pieces: SS.chainPath(m, steps) }).filter(Boolean) }
}

// The column being played and how far the music is towards the next one.
function walker() {
    if (!playing || !chain || !plan[pos - A]) return [pos, 0];
    return [pos, clamp((ctx.currentTime - start - plan[pos - A].t) / timing().dt, 0, 1)]
}
// The place on the chain of row j. Over a gap the walker waits at the last residue.
function letterAt(j, [i, t]) {
    const at = shapeData().letters[j];
    let k = at[i],
        back = i;
    while (k < 0 && back > 0) k = at[--back];
    return Math.max(0, k) + (at[i] >= 0 && at[i + 1] >= 0 && i < B ? t : 0)
}

function paintShapes(g, w, h) {
    const { middle, radius, chains } = shapeScene(),
        riding = val('shapeCamera') === 'Walk along the chain',
        center = aim ?? middle,
        scale = .46 * Math.min(w, h) / radius * zoomed * (riding ? 2.6 : 1),
        what = val('shapeColor'),
        back = rgb(P.bg),
        [low, high] = shapeRamp(),
        nothing = rgb(P.gaptext),
        here = walker(),
        view = p => {
            const d = p.map((v, k) => v - center[k]),
                [x, y, z] = turned.map(r => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]),
                f = 1 / Math.max(.25, 1 - z / (4.5 * radius));
            return { x: w / 2 + x * f * scale, y: h / 2 - y * f * scale, z, f }
        },
        parts = [],
        markers = [];
    rect(g, P.bg, 0, 0, w, h);
    spots = [];
    for (const { j, ca, pieces } of chains) {
        const own = rgb(rowColor(j)),
            at = letterAt(j, here),
            // Every residue of the row in its own color, worked out once per picture.
            colors = what === 'Rows' ? null : ca.map(() => nothing);
        if (colors) shapeData().letters[j].forEach((k, i) => {
            const share = k < 0 ? null : shapeShare(what, shapeValue(what, j, i));
            if (share !== null) colors[k] = blend(low, high, share)
        });
        for (const piece of pieces) {
            let a = view(piece[0].p);
            for (let n = 1; n < piece.length; n++) {
                const b = view(piece[n].p),
                    walked = at - piece[n].at;
                if (b.z < 3 * radius) parts.push({ a, b, z: (a.z + b.z) / 2, color: colors ? colors[Math.min(ca.length - 1, Math.round((piece[n].at + piece[n - 1].at) / 2))] : own, near: walked >= 0 && walked < TRAIL ? 1 - walked / TRAIL : 0 });
                a = b
            }
        }
        ca.forEach((p, k) => {
            if (!p) return;
            const v = view(p);
            spots.push({ x: v.x, y: v.y, z: v.z, j, k })
        });
        const p = SS.alongChain(ca, at);
        if (p) markers.push({ ...view(p), p, j, own, k: Math.round(at) })
    }
    const thick = clamp(scale * (chains.length > 8 ? .45 : .7), 1.6, 26);
    g.lineCap = 'round';
    // The dark rim separates a strand from the ones well behind it. It is drawn as if it lay a little deeper, so that
    // superposed strands do not cut into each other.
    for (const s of [...parts, ...parts.map(p => ({ ...p, rim: true, z: p.z - 4 }))].sort((a, b) => a.z - b.z)) {
        const width = thick * s.a.f * (1 + .55 * s.near),
            fog = clamp(.36 - .36 * s.z / radius, 0, .62);
        g.strokeStyle = s.rim ? P.bg : css(blend(s.color, back, fog * (1 - s.near)));
        g.lineWidth = s.rim ? width + 4 : width;
        g.beginPath();
        g.moveTo(s.a.x, s.a.y);
        g.lineTo(s.b.x, s.b.y);
        g.stroke()
    }
    const heard = plan[pos - A]?.a ?? [];
    for (const m of markers.sort((a, b) => a.z - b.z)) {
        const sounds = playing && heard.some(e => e.src === 'Row ' + (m.j + 1)),
            r = clamp(thick * 1.15, 9, 22) * (sounds ? 1 + .35 * (1 - here[1]) : 1),
            letter = gap(rows[m.j].seq[pos]) ? '' : rows[m.j].seq[pos];
        g.beginPath();
        g.arc(m.x, m.y, r, 0, 2 * Math.PI);
        g.fillStyle = css(m.own);
        g.fill();
        g.strokeStyle = P.cursor;
        g.lineWidth = 2.5;
        g.stroke();
        g.font = 'bold 12px Arial, Helvetica, sans-serif';
        g.textAlign = 'center';
        text(g, letter, m.x, m.y + 4, '#04182f');
        g.textAlign = 'start'
    }
    return markers
}

function shapeKey() {
    const what = val('shapeColor'),
        name = j => '<span><i style="background:' + rowColor(j) + '"></i>' + esc(rows[j].name) + '</span>';
    $('shapeKey').innerHTML = shapes.map((s, j) => s ? name(j) : '').join('') + (what === 'Rows' ? '' : '<span class="ramp" style="' + ['low', 'high'].map((k, i) => '--shape-' + k + ':' + css(shapeRamp()[i])).join(';') + '">' + (what === 'Exposure' ? 'Buried' : '0 Å') + '<b></b>' + (what === 'Exposure' ? 'Exposed' : num('shapeFar') + ' Å or more') + '</span>')
}

const shapesShown = () => page === 10 && shapes.some(Boolean);

// Lower on a phone, where the width is what limits the picture.
const shapeHeight = () => Math.min(440, $('shape3d').clientWidth || 800);

function drawShapes() {
    if (!shapesShown()) return [];
    const h = shapeHeight(),
        [g, w] = surface('shape3d', h);
    return paintShapes(g, w, h)
}

// Moves the camera a little. Returns whether it still has somewhere to go.
function follow(markers, seconds) {
    const camera = val('shapeCamera'),
        { middle, radius } = shapeScene(),
        lead = markers.find(m => m.j === num('ref')) ?? markers[0],
        ease = 1 - Math.exp(-seconds * 2.2),
        goal = camera === 'Walk along the chain' && lead ? lead.p : middle,
        from = aim ?? middle,
        step = goal.map((v, k) => v - from[k]),
        far = Math.hypot(...step);
    aim = from.map((v, k) => v + step[k] * Math.min(1, ease * 1.6));
    let busy = far > .05;
    if (camera !== 'Stay still' && lead && performance.now() > waitUntil) {
        const out = lead.p.map((v, k) => v - middle[k]),
            d = Math.hypot(...out),
            before = turned;
        // Close to the middle every side is the front, so the view turns less there.
        turned = SS.turnTowards(turned, out, ease * Math.min(1, d / (.35 * radius)));
        busy ||= before.some((r, i) => r.some((v, k) => Math.abs(v - turned[i][k]) > .0005))
    }
    return busy || performance.now() <= waitUntil && camera !== 'Stay still' && playing
}

function animateShapes() {
    cancelAnimationFrame(shapeFrame);
    if (!shapesShown()) return;
    lastFrame = performance.now();
    const step = now => {
        const markers = drawShapes(),
            busy = markers.length && follow(markers, clamp((performance.now() - lastFrame) / 1000, 0, .1));
        lastFrame = performance.now();
        if (shapesShown() && (busy || playing)) shapeFrame = requestAnimationFrame(step)
    };
    step()
}

const drawBeforeShapes = draw;
draw = function() {
    drawBeforeShapes();
    if (!shapesShown()) return;
    showColumn();
    if (!playing) animateShapes()
};
const playBeforeShapes = play;
play = async function() {
    await playBeforeShapes();
    animateShapes()
};
const tabBeforeShapes = tab;
tab = function(i, scroll) {
    tabBeforeShapes(i, scroll);
    if (i !== 10 || !cols.length) return;
    showShapes();
    shapeKey();
    animateShapes()
};
const refreshBefore3d = refresh;
refresh = function() {
    refreshBefore3d();
    shapeKey();
    animateShapes()
};

/* turning by hand */
const zoomBy = f => {
    zoomed = clamp(zoomed * f, .4, 6);
    animateShapes()
};
const turnBy = (across, down) => {
    turned = SS.turn(turned, across, down);
    waitUntil = performance.now() + 4000;
    if (!playing) drawShapes()
};
let grip = null;
$('shape3d').onpointerdown = e => {
    grip = { x: e.clientX, y: e.clientY, moved: 0 };
    e.target.setPointerCapture(e.pointerId)
};
$('shape3d').onpointermove = e => {
    if (!grip) return;
    const dx = e.clientX - grip.x,
        dy = e.clientY - grip.y;
    grip = { x: e.clientX, y: e.clientY, moved: grip.moved + Math.abs(dx) + Math.abs(dy) };
    if (grip.moved > 4) turnBy(dx * .01, dy * .01)
};
$('shape3d').onpointerup = e => {
    if (grip && grip.moved <= 4) {
        const box = $('shape3d').getBoundingClientRect(),
            away = s => Math.hypot(s.x - e.clientX + box.left, s.y - e.clientY + box.top),
            hit = spots.filter(s => away(s) < 16).sort((a, b) => b.z - a.z)[0];
        if (hit) seek(shapeData().letters[hit.j].indexOf(hit.k))
    }
    grip = null
};
$('shape3d').onpointercancel = () => grip = null;
$('shape3d').onkeydown = e => {
    const by = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key];
    if (by) turnBy(...by);
    else if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(.8);
    else return;
    e.preventDefault();
    // Elsewhere the arrows move along the sequence.
    e.stopPropagation()
};
$('shapeIn').onclick = () => zoomBy(1.25);
$('shapeOut').onclick = () => zoomBy(.8);
$('shapeReset').onclick = () => {
    turned = FRONT;
    zoomed = 1;
    aim = null;
    waitUntil = 0;
    animateShapes()
};
for (const id of ['shapeColor', 'shapeCamera']) $(id).addEventListener('change', () => {
    shapeKey();
    waitUntil = 0;
    animateShapes()
});
$('shapePng').onclick = () => {
    const canvas = document.createElement('canvas'),
        scale = 3,
        w = $('shape3d').clientWidth || 800,
        h = shapeHeight();
    canvas.width = w * scale;
    canvas.height = h * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    paintShapes(g, w, h);
    canvas.toBlob(blob => blob ? download('structure.png', blob, 'image/png') : tell('This browser could not make the picture.'), 'image/png')
};
window.addEventListener('resize', animateShapes);
document.addEventListener('themechange', () => {
    shapeKey();
    animateShapes()
});
