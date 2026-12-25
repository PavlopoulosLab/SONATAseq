'use strict';
// Tap tempo and the tempo read-out on the stage.
const taps = [];
const showTempo = () => $('bpm').textContent = $('tempo').value + ' BPM';
$('tap').onclick = () => {
    taps.push(performance.now());
    if (taps.length > 8) taps.shift();
    const bpm = SS.tapTempo(taps);
    if (bpm === null) return $('bpm').textContent = 'Tap again';
    $('tempo').value = bpm;
    refresh()
};
const refreshMusic = refresh;
refresh = function() {
    refreshMusic();
    showTempo()
};
