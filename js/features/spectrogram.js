'use strict';
// Saves the spectrogram of the selected range. It is calculated from the finished sound, not from the live picture.
$('gram').insertAdjacentHTML('afterend', '<p class="hint">The picture above fills while you play. A saved spectrogram covers the whole selected range, with frequency, time and level scales. You do not have to play it first.</p><div class="row compact" id="gramTools"><label>Format <select id="gramFormat">' + opts(['PNG', 'JPG', 'TIFF', 'SVG', 'PDF', 'CSV']) + '</select></label><label>Resolution <select id="gramDpi"><option value="300">300 dpi</option><option value="600">600 dpi</option><option value="1200">1200 dpi</option></select></label><label>Colors <select id="gramColors">' + opts(SS.spectrogramColors) + '</select></label><button class="primary" id="gramSave">Save spectrogram</button><span class="hint" id="gramInfo" role="status"></span></div>');

async function analyseRange() {
    $('gramInfo').textContent = 'Listening to the range…';
    try {
        const audio = await renderRange(),
            [left, right] = [0, 1].map(k => audio.getChannelData(k));
        return SS.spectrogram(left.map((v, i) => (v + right[i]) / 2), audio.sampleRate)
    } finally {
        $('gramInfo').textContent = ''
    }
}

$('gramFormat').onchange = () => {
    $('gramDpi').disabled = !(val('gramFormat') in IMAGE_TYPES);
    $('gramColors').disabled = val('gramFormat') === 'CSV'
};
$('gramSave').onclick = async () => {
    if (val('gramFormat') !== 'CSV') return saveFigure($('gramSave'), 'spectrogram', val('gramFormat'), num('gramDpi'), async () => SS.spectrogramFigure(await analyseRange(), val('gramColors')));
    $('gramSave').disabled = true;
    try {
        // One line per moment and frequency. Cells on the floor are left out.
        const s = await analyseRange(),
            table = [];
        for (let k = 0; k < s.db.length; k++) {
            if (s.db[k] > s.floor) table.push([((k % s.cols + .5) / s.cols * s.duration).toFixed(3), s.hz[Math.floor(k / s.cols)].toFixed(1), s.db[k].toFixed(1)])
        }
        csv('spectrogram', ['time_s', 'frequency_hz', 'level_db'], table);
        tell('Saved spectrogram.csv')
    } catch (e) {
        tell(e.message)
    } finally {
        $('gramSave').disabled = false
    }
};
$('toGram').onclick = () => {
    tab(3);
    $('gram').scrollIntoView({ block: 'center' })
};
