'use strict';
// Play a tune, get a sequence. The note map is read backwards: every note becomes the letter whose note is nearest.
let tuneLetters = '';
const tuneName = 'My melody';
function tuneFasta() {
    return '>' + tuneName + '\n' + tuneLetters
}
function showTune() {
    $('tuneTake').disabled = !take.length;
    $('tuneLoad').disabled = !tuneLetters
}
$('tuneMake').onclick = () => {
    const notes = SS.readNotes(val('tuneNotes'));
    tuneLetters = SS.lettersFromNotes(notes, map).slice(0, 20000);
    $('tuneOut').textContent = tuneLetters ? tuneFasta() : 'No notes were found. Write note names, for example C4 E4 G4, or record something and press Use what I played.';
    showTune()
};
$('tuneTake').onclick = () => {
    $('tuneNotes').value = take.map(n => pitch(n.p)).join(' ');
    $('tuneMake').click()
};
$('tuneLoad').onclick = () => {
    if (!tuneLetters) return;
    load(tuneFasta(), tuneName);
    refresh()
};
$('tuneCopy').onclick = () => tuneLetters && SS.download('melody-sequence.fasta', tuneFasta());
const refreshBeforeTune = refresh;
refresh = function() {
    refreshBeforeTune();
    showTune()
};
