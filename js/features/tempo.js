'use strict';
// The tempo, in Listen: type a number, or choose a named pace.
const PACES = [['Very slow', 50], ['Slow', 70], ['Walking', 90], ['Lively', 120], ['Fast', 160], ['Very fast', 210]];
$('pace').innerHTML = '<option value="">Custom</option>' + PACES.map(([name, bpm]) => '<option value="' + bpm + '">' + name + ', ' + bpm + '</option>').join('');

let lastTempo = val('tempo');
function setTempo(bpm) {
    $('tempo').value = Number.isFinite(bpm) && bpm > 0 ? clamp(Math.round(bpm), 40, 320) : lastTempo;
    refresh()
}
$('tempo').onchange = () => setTempo(parseFloat(val('tempo')));
$('pace').onchange = () => setTempo(parseFloat(val('pace')));
const refreshMusic = refresh;
refresh = function() {
    refreshMusic();
    lastTempo = val('tempo');
    $('pace').value = PACES.some(p => p[1] === num('tempo')) ? val('tempo') : ''
};
