'use strict';
// The tempo beside the live score: type a number, or choose a named pace. It is the same setting as Speed in Rhythm & stops.
const PACES = [['Very slow', 50], ['Slow', 70], ['Walking', 90], ['Lively', 120], ['Fast', 160], ['Very fast', 210]];
$('pace').innerHTML = '<option value="">Custom</option>' + PACES.map(([name, bpm]) => '<option value="' + bpm + '">' + name + ', ' + bpm + '</option>').join('');

function showTempo() {
    $('bpm').value = val('tempo');
    $('pace').value = PACES.some(p => p[1] === num('tempo')) ? val('tempo') : ''
}

function setTempo(bpm) {
    if (Number.isFinite(bpm) && bpm > 0) $('tempo').value = clamp(Math.round(bpm), 40, 320);
    refresh()
}
$('bpm').onchange = () => setTempo(parseFloat(val('bpm')));
$('pace').onchange = () => setTempo(parseFloat(val('pace')));
const refreshMusic = refresh;
refresh = function() {
    refreshMusic();
    showTempo()
};
