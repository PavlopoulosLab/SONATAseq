'use strict';
// The sound forecast above the score and beside the note map: how smooth the current choices will sound, before Play.
const FORECAST_WORDS = [[75, 'Smooth'], [50, 'Mostly smooth'], [25, 'Edgy'], [0, 'Rough']],
    forecastWord = score => FORECAST_WORDS.find(([from]) => score >= from)[1],
    portion = x => (x > 0 && x < .01 ? 'under 1' : Math.round(x * 100)) + '%';
let shownForecast = null,
    baseForecast = null,
    sameStep = false;

const forecastNotes = () => events().filter(e => e.sound !== 'Drums' && !['Marker', 'Reference'].includes(e.src)).map(e => {
    const row = /^Row (\d+)$/.exec(e.src)?.[1];
    return { at: e.at, l: e.l, p: e.p, v: e.v, part: e.src, band: e.src === 'Harmony' || e.src === 'Bass', letter: row && !e.hand ? rows[row - 1].seq[e.i] : null }
});
const keyName = k => names[k] + ' major or ' + names[(k + 9) % 12] + ' minor';

function forecastFacts(f) {
    const out = [];
    if (f.off.length) {
        const by = f.off.filter(x => x.letter).slice(0, 3).map(x => x.letter + ' (' + names[x.pitch] + ')');
        out.push('Off notes: ' + portion(1 - f.inKey) + ' of the sound falls outside ' + keyName(f.key) + (by.length ? ', mostly from ' + by.join(', ') : '') + '.')
    } else out.push('Off notes: none. Every note belongs to ' + keyName(f.key) + '.');
    out.push(f.harmony === null ? 'Harmony: only one voice sounds at a time, so nothing can clash.' : 'Harmony: notes sounding together clash by a semitone ' + (f.clash ? portion(f.clash) + ' of the time.' : 'at no point.'));
    if (f.melody !== null) out.push('Melody: ' + (f.leaps ? portion(f.leaps) + ' of the moves are wide leaps' : 'no wide leaps') + (f.same > .5 ? ', and ' + portion(f.same) + ' repeat the same note, which can sound monotonous.' : '.'));
    return out
}

function forecastHtml(f, change) {
    const meters = [['In key', f.levels.inKey], ['Harmony', f.levels.harmony], ['Melody', f.levels.melody]].filter(x => x[1] !== null);
    return '<div class="forecastScore" data-part="score"><strong>' + f.score + '</strong><span>' + forecastWord(f.score) + '<small>' + (change ? (change > 0 ? 'up ' : 'down ') + Math.abs(change) + ' from before' : 'out of 100') + '</small></span></div>' +
        '<div class="forecastMeters">' + meters.map(([name, x]) => '<div data-part="' + name + '"><span>' + name + '</span><div class="meter"><div style="width:' + Math.round(x * 100) + '%"></div></div><b>' + Math.round(x * 100) + '</b></div>').join('') + '</div>'
}

// The same in one line, for the folded card.
function forecastLine(f, change) {
    const parts = [['In key', f.levels.inKey], ['Harmony', f.levels.harmony], ['Melody', f.levels.melody]].filter(x => x[1] !== null);
    return '<strong>' + f.score + '</strong> <b>' + forecastWord(f.score) + '</b> ' + (change ? '<small>' + (change > 0 ? 'up ' : 'down ') + Math.abs(change) + '</small> ' : '') +
        parts.map(([name, x]) => '<span data-part="' + name + '">' + name + ' ' + Math.round(x * 100) + ' <i class="meter"><i style="width:' + Math.round(x * 100) + '%"></i></i></span>').join(' ')
}

// What sounds when there is no tune to judge.
function soundsOnly(list) {
    const others = { Marker: 'the bells', Reference: 'the reference tone', Harmony: 'the band', Bass: 'the band', Kit: 'the band' },
        parts = [...new Set(list.map(e => others[e.src] ?? 'drums'))].sort();
    return parts.length ? 'Only ' + (parts.slice(0, -1).join(', ') + (parts.length > 1 ? ' and ' : '') + parts.at(-1)) + (parts.length > 1 || /s$/.test(parts[0]) ? ' play' : ' plays') : 'Nothing sounds'
}
function showForecast() {
    const f = SS.forecast(forecastNotes());
    // Loading an example redraws several times. Only what was shown before the whole step counts as before.
    if (!sameStep) {
        baseForecast = shownForecast;
        sameStep = true;
        Promise.resolve().then(() => sameStep = false)
    }
    if (!f) {
        const what = soundsOnly(events());
        $('forecast').innerHTML = $('forecastMap').innerHTML = $('forecastPlay').innerHTML = '<p>' + what + ' with these settings, so there is nothing to forecast.</p>';
        $('forecastFacts').innerHTML = $('playFacts').innerHTML = '';
        $('forecastLine').textContent = what;
        return
    }
    // A redraw that changes nothing keeps the last change on show.
    const known = baseForecast?.raw === raw,
        change = known ? f.score - baseForecast.score || baseForecast.change : 0;
    shownForecast = { raw, score: f.score, change };
    $('forecast').innerHTML = $('forecastMap').innerHTML = $('forecastPlay').innerHTML = forecastHtml(f, change);
    $('forecastLine').innerHTML = forecastLine(f, change);
    $('forecastFacts').innerHTML = $('playFacts').innerHTML = forecastFacts(f).map(x => '<li>' + x + '</li>').join('') + (f.all > f.heard ? '<li>Based on the first ' + f.heard.toLocaleString('en') + ' of ' + f.all.toLocaleString('en') + ' notes.</li>' : '')
}
const refreshBeforeForecast = refresh;
refresh = function() {
    refreshBeforeForecast();
    showForecast();
    if ($('paletteBox').open) comparePalettes()
};

// Tries every palette and letter order on the first part of the sequence, then puts everything back.
function comparePalettes() {
    const before = { map, B, scale: val('scale'), mapBy: val('mapBy'), plan },
        found = [];
    B = Math.min(B, A + 299);
    try {
        for (const id of ['scale', 'mapBy'])
            for (const { value } of $(id).options) {
                $(id).value = value;
                map = notesFor(SS.NOTE_ORDERS[kind][val('mapBy')], Object.keys(counts).sort());
                prepare();
                const f = SS.forecast(forecastNotes());
                if (f) found.push({ id, value, f });
                $(id).value = before[id]
            }
    } finally {
        ({ map, B } = before);
        prepare()
    }
    const now = x => x.value === before[x.id],
        cell = x => x === null ? '' : Math.round(x * 100);
    $('paletteTable').innerHTML = [['scale', 'Pitch palette'], ['mapBy', 'Order of letters']].map(([id, title]) => table([title, 'Forecast', 'In key', 'Harmony', 'Melody', ''], found.filter(x => x.id === id).sort((a, b) => b.f.score - a.f.score).map(x => [esc(x.value), '<b>' + x.f.score + '</b> ' + forecastWord(x.f.score), cell(x.f.levels.inKey), cell(x.f.levels.harmony), cell(x.f.levels.melody), now(x) ? 'In use' : '<button data-palette="' + x.id + '" data-value="' + esc(x.value) + '">Use</button>']))).join('')
}

function usePalette(id, value) {
    if (!['scale', 'mapBy'].includes(id)) return;
    putControl($(id), value);
    remap();
    refresh()
}
$('paletteBox').ontoggle = () => {
    if ($('paletteBox').open) comparePalettes()
};
$('paletteTable').addEventListener('click', e => {
    const b = e.target.closest?.('[data-palette]');
    if (b) usePalette(b.dataset.palette, b.dataset.value)
});

/* the scores, shown before the Play button starts anything */
const ASK_FIRST = 'ss-ask';
function askFirst(on) {
    $('askFirst').checked = $('askFirst2').checked = on;
    storage('localStorage', s => on ? s.removeItem(ASK_FIRST) : s.setItem(ASK_FIRST, 'no'))
}
for (const id of ['askFirst', 'askFirst2']) $(id).onchange = () => askFirst($(id).checked);
const playOrPause = $('play').onclick;
$('play').onclick = () => {
    if (playing || !plan.length || !$('askFirst').checked) return playOrPause();
    const seconds = plan.length * timing().dt;
    $('playWhat').textContent = label + '. ' + (val('mode') === 'Arranged' ? val('style') + ', arranged' : val('mode') + ' listening mode') + ', ' + (seconds < 60 ? Math.round(seconds) + ' seconds' : Math.floor(seconds / 60) + ' min ' + Math.round(seconds % 60) + ' s') + (pos > A ? ', from column ' + (pos + 1) : '') + '.';
    $('playBox').showModal();
    $('playNow').focus()
};
$('playNow').onclick = () => {
    $('playBox').close();
    return playOrPause()
};
$('playNot').onclick = () => $('playBox').close();
