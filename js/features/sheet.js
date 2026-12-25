'use strict';
// Saves what plays as a score for notation programs, and folds the live score and the piano away.
const BAND = ['Harmony', 'Bass', 'Kit', 'Marker'];
const scorePart = e => /^Row /.test(e.src) || BAND.includes(e.src) ? e.src : e.sound;

function scoreText() {
    const { ticks, n, d, dt } = timing(),
        parts = new Map(),
        minor = scales[val('scale')].includes(3) && !scales[val('scale')].includes(4);
    for (const e of events()) {
        const id = scorePart(e) + (e.sound === 'Drums' ? ' drums' : '');
        if (!parts.has(id)) {
            const row = /^Row (\d+)/.exec(e.src)?.[1];
            parts.set(id, { row: row ? +row : 1e3 + parts.size, name: row ? row + ' ' + rows[row - 1].name : BAND.includes(e.src) ? e.src : e.sound, instrument: e.sound, program: voices[e.sound], drums: e.sound === 'Drums', notes: [] })
        }
        const columns = e.l / dt;
        parts.get(id).notes.push({ at: e.i - A, length: Math.max(1, Math.round(columns)), p: e.p, short: e.sound !== 'Drums' && columns < .5 })
    }
    return SS.musicXml({
        title: label,
        tempo: bioID() >= 0 ? 30 * num('bioSpeed') : num('tempo'),
        beats: n,
        unit: d,
        perBar: ticks,
        columns: plan.length,
        flats: (minor ? ['D', 'G', 'C', 'F', 'A#', 'D#'] : ['F', 'A#', 'D#', 'G#']).includes(val('key')),
        parts: [...parts.values()].sort((a, b) => a.row - b.row)
    })
}

function saveScore() {
    const count = events().length;
    if (!count) return tell('Nothing sounds with these settings, so there is no score to save.');
    if (count > 20000) return tell('Choose a range with fewer than 20,000 notes for a score.');
    SS.download('sonataseq-score.musicxml', scoreText(), 'application/vnd.recordare.musicxml+xml');
    tell('Score saved. Open it in MuseScore, Sibelius, Finale or Dorico.')
}
$('musicxml').onclick = $('sheet').onclick = saveScore;

const FOLDED = 'ss-folded';
for (const id of ['scoreBox', 'pianoBox']) {
    const folded = () => (stored('localStorage', FOLDED) ?? '').split(' ').filter(Boolean);
    $(id).open = !folded().includes(id);
    $(id).ontoggle = () => {
        const rest = folded().filter(x => x !== id);
        storage('localStorage', s => s.setItem(FOLDED, ($(id).open ? rest : [...rest, id]).join(' ')));
        if (!$(id).open) return;
        if (id === 'scoreBox') drawScore();
        else $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3
    }
}
