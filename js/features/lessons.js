'use strict';
// Two made-up sequences that let you hear what a mutation does to the reading frames (after Temple, 2017).
const LESSONS = (() => {
    const same = 'TTAGGG'.repeat(44),
        put = (s, at, cut, letters) => s.slice(0, at - 1) + letters + s.slice(at - 1 + cut);
    return [
        // One base more at 79, two more at 241. The frame is lost in between and found again after.
        ['Hear a frameshift', 'One extra base changes the whole tune, until two more bring it back', put(put(same, 79, 1, 'AG'), 241, 0, 'TG')],
        ['Hear one changed base', 'The same sequence with a single letter swapped: a short blip', put(same, 80, 1, 'C')]
    ]
})();
$('singles').insertAdjacentHTML('afterend', '<h4>Listening lessons</h4><p>Made up for listening, not from a genome. Three instruments read the three frames of the same DNA.</p><div class="choices">' + LESSONS.map(([name, about], i) => '<button ' + act('lesson', i) + '>' + name + '<small>' + about + '</small></button>').join('') + '</div>');
ACTIONS.lesson = i => {
    const [name, , seq] = LESSONS[i];
    $('type').value = 'DNA';
    load('>' + ['Frameshift: extra bases at 79 and 241', 'Point mutation at 80'][i] + '\n' + seq, name + ' · made-up DNA');
    setView('science');
    putSound({ ...PLAIN, mode: 'Codons' });
    for (const [id, value] of Object.entries({ frame: 'All three', frameStop: 'Keep playing', frameVoices: 'Piano, guitar and organ', step: 'Sixteenth note', tempo: 90, swing: 0, human: 0 })) $(id).value = value;
    refresh();
    leaveLibrary()
};
