'use strict';
// Publication figures of the selected range: preview, then save as a drawing or an image.
$('p6').insertAdjacentHTML('beforeend', card('Save a figure', '<p>Figures cover the selected range and are 180 mm wide on white, ready for print. SVG and PDF are drawings that stay sharp at any size. PNG, JPG and TIFF are images at the resolution you choose.</p><div class="fields"><label>Figure<select id="figKind"><option value="alignment">Alignment</option><option value="profile">Column profile</option><option value="spectrum">Periodicity</option><option value="notes">Notes over time</option></select></label><label>Format<select id="figFormat">' + opts(['SVG', 'PDF', 'PNG', 'JPG', 'TIFF']) + '</select></label><label>Resolution<select id="figDpi"><option value="300">300 dpi</option><option value="600">600 dpi</option><option value="1200">1200 dpi</option></select></label></div><div class="row"><button class="primary" id="figSave">Save figure</button><button id="toGram">Save a spectrogram</button><span class="hint" id="figInfo" role="status"></span></div><div id="figBox"><img id="figPreview" alt=""></div>'));

const FIGURE_NAMES = {
        alignment: 'alignment',
        profile: 'column-profile',
        spectrum: 'periodicity',
        notes: 'notes'
    },
    IMAGE_TYPES = {
        PNG: 'image/png',
        JPG: 'image/jpeg',
        TIFF: 'image/tiff'
    };

function figure(name) {
    const protein = kind === 'Protein',
        range = { from: A, to: B },
        columns = () => cols.map((c, i) => ({
            share: c.share,
            h: c.h,
            missing: 1 - c.n / rows.length,
            low: c.low,
            snv: c.v.length > 0,
            ges: protein ? gesScores[GESletters.indexOf(c.ref)] ?? null : null
        }));
    if (name === 'alignment') {
        const order = viewOrder(),
            chosen = val('palette');
        return SS.alignmentFigure({ rows: order.map(i => rows[i]), reference: order.indexOf(num('ref')), cols: columns(), ...range, ...chosen === 'Letters' ? {} : { palette: chosen, color: colorOf } })
    }
    if (name === 'profile') return SS.profileFigure({ cols: columns(), ...range });
    if (name === 'spectrum') return SS.spectrumFigure({ residues: fourier(), spec: seqSpec });
    return SS.notesFigure({
        duration: plan.length * timing().dt,
        notes: events().map(e => ({ at: e.at, l: e.l, p: e.p, drum: e.sound === 'Drums', band: ['Harmony', 'Bass', 'Kit', 'Marker'].includes(e.src) }))
    })
}

const pixelSize = (fig, dpi) => {
    const w = Math.round(fig.width / 96 * dpi);
    return [w, Math.round(w * fig.height / fig.width)]
};

let previewUrl = null;

function showFigure() {
    const format = val('figFormat'),
        image = format in IMAGE_TYPES;
    $('figDpi').disabled = !image;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    try {
        const fig = figure(val('figKind')),
            [w, h] = pixelSize(fig, num('figDpi'));
        previewUrl = URL.createObjectURL(new Blob([SS.toSvg(fig)], { type: 'image/svg+xml' }));
        $('figPreview').src = previewUrl;
        $('figPreview').alt = 'Preview: ' + fig.title;
        $('figPreview').hidden = false;
        $('figSave').disabled = false;
        $('figInfo').textContent = '180 × ' + Math.round(fig.height / 96 * 25.4) + ' mm' + (image ? ', ' + w + ' × ' + h + ' pixels' : '')
    } catch (e) {
        $('figPreview').hidden = $('figSave').disabled = true;
        $('figInfo').textContent = e.message
    }
}

// Draws the figure at its full pixel size, so nothing is enlarged afterwards.
async function rasterize(fig, dpi) {
    const [w, h] = pixelSize(fig, dpi);
    if (w * h > 60e6 || h > 16000) throw Error('That is too many pixels for a browser. Choose a lower resolution, a shorter range, SVG or PDF.');
    const url = URL.createObjectURL(new Blob([SS.toSvg(fig, w)], { type: 'image/svg+xml' }));
    try {
        const img = new Image;
        img.src = url;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext('2d', { alpha: false });
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        return canvas
    } finally {
        URL.revokeObjectURL(url)
    }
}

async function imageBytes(fig, format, dpi) {
    const canvas = await rasterize(fig, dpi),
        { width, height } = canvas;
    if (format === 'TIFF') return SS.toTiff(canvas.getContext('2d').getImageData(0, 0, width, height).data, width, height, dpi);
    const blob = await new Promise(done => canvas.toBlob(done, IMAGE_TYPES[format], .95));
    if (!blob) throw Error('The browser could not make this image. Try a lower resolution.');
    return (format === 'PNG' ? SS.setPngDpi : SS.setJpegDpi)(new Uint8Array(await blob.arrayBuffer()), dpi)
}

// `make` returns the figure, or a promise of it.
async function saveFigure(button, name, format, dpi, make) {
    const file = name + (format in IMAGE_TYPES ? '-' + dpi + 'dpi' : '') + '.' + (format === 'TIFF' ? 'tif' : format.toLowerCase());
    button.disabled = true;
    try {
        const fig = await make();
        if (format === 'SVG') download(file, SS.toSvg(fig), 'image/svg+xml');
        else if (format === 'PDF') download(file, SS.toPdf(fig), 'application/pdf');
        else {
            tell('Drawing at ' + dpi + ' dpi…');
            download(file, await imageBytes(fig, format, dpi), IMAGE_TYPES[format])
        }
        tell('Saved ' + file)
    } catch (e) {
        tell(e.message)
    } finally {
        button.disabled = false
    }
}
$('figSave').onclick = () => saveFigure($('figSave'), FIGURE_NAMES[val('figKind')], val('figFormat'), num('figDpi'), () => figure(val('figKind')));

// Buttons beside the plots lead straight to their figure.
function openFigure(kind) {
    $('figKind').value = kind;
    tab(6);
    $('figKind').closest('.card').scrollIntoView({ block: 'start' })
}
for (const [place, kind] of [['#aligncard h2', 'alignment'], ['#p4 section:nth-child(1) h2', 'spectrum'], ['#p4 section:nth-child(5) h2', 'profile']]) {
    const b = document.createElement('button');
    b.textContent = 'Save as figure';
    b.className = 'figureLink';
    b.onclick = () => openFigure(kind);
    document.querySelector(place).after(b)
}

const refreshPanels = refresh;
refresh = function() {
    refreshPanels();
    if (page === 6) showFigure()
};
const showPanelOrFigure = tab;
tab = function(i, scroll) {
    showPanelOrFigure(i, scroll);
    if (i === 6 && cols.length) showFigure()
};
for (const id of ['figKind', 'figFormat', 'figDpi']) $(id).onchange = showFigure;
