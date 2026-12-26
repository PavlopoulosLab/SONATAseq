'use strict';
// How far what you hear follows the note map. Arranged moves notes into the chords, so most of them land elsewhere.
const MAP_MODES = ['Arranged', 'Direct', 'Differences', 'Consensus', 'Imported SNVs'],
    share100 = x => Math.round(x * 100) + '%';
// null where the letters do not come from the map at all.
function mappingShare() {
    if (!rows.length || !MAP_MODES.includes(val('mode'))) return null;
    const oct = 12 * num('oct'),
        mine = val('mode') === 'Consensus' ? e => e.src === 'Consensus' : e => /^Row \d+$/.test(e.src),
        letterOf = e => val('mode') === 'Consensus' ? cols[e.i].top : rows[+e.src.slice(4) - 1].seq[e.i],
        shiftOf = e => oct + 12 * (val('mode') === 'Consensus' ? heardRows().map(j => rows[j])[0]?.octave ?? 0 : rows[+e.src.slice(4) - 1].octave);
    let heard = 0,
        exact = 0,
        sameName = 0;
    for (const e of events()) {
        if (e.sound === 'Drums' || e.hand || !mine(e)) continue;
        const want = map[letterOf(e)];
        if (!(want >= 0)) continue;
        heard++;
        if (e.p === want + shiftOf(e)) exact++;
        if (((e.p - want) % 12 + 12) % 12 === 0) sameName++
    }
    // Every letter that could have sounded, whether it did or not.
    let of = 0;
    for (let i = A; i <= B; i++)
        if (val('mode') === 'Consensus') of += map[cols[i].top] >= 0 ? 1 : 0;
        else
            for (const j of heardRows())
                if (map[rows[j].seq[i]] >= 0) of++;
    return { heard, of: Math.max(of, heard), exact, sameName }
}
function showFollow() {
    const s = mappingShare();
    $('mapFollow').textContent = !s ? 'This listening mode does not play the note map letter by letter, so there is nothing to compare.' :
        !s.heard ? 'No letter sounds with these settings, so there is nothing to compare with the note map.' :
        s.heard + ' of ' + s.of + ' letters sound. ' + share100(s.exact / s.heard) + ' of them keep the exact note from the map, ' + share100(s.sameName / s.heard) + ' its note name in some octave.' +
        (val('mode') === 'Arranged' ? ' Arranged fits every note to the chord of the bar, so what you hear is mostly not the mapped note. Direct keeps the map.' : '')
}
$('soundNote').insertAdjacentHTML('afterend', '<p id="mapFollow" class="hint"></p>');
const refreshBeforeFollow = refresh;
refresh = function() {
    refreshBeforeFollow();
    showFollow()
};
