'use strict';
// Shows how well the current note map keeps similar letters close in sound.
const plainMapping = () => {
    for (const id of ['mapBy', 'bright', 'charge', 'rough', 'frame', 'frameStop', 'frameVoices', 'shapeLoud', 'shapePitch', 'shapeRough', 'shapeFit']) $(id).selectedIndex = 0;
    $('shapeFar').value = 3;
    $('groups').value = SS.DEFAULT_GROUPS
};
const sizeHeard = () => val('bright') === 'Residue size';
const noteFit = () => kind === 'Protein' ? SS.proteinFit(map, { size: sizeHeard() }) : SS.nucleotideFit(map);

const semitones = n => +n.toFixed(1) + (n === 1 ? ' semitone' : ' semitones');

function fitText() {
    const f = noteFit();
    if (!f) return '<p>Give at least four letters different notes to see a score.</p>';
    if (kind !== 'Protein') return meter(f.right + ' of ' + f.of, f.right / f.of) +
        '<p>Transitions (A↔G, C↔' + (kind === 'RNA' ? 'U' : 'T') + ') are the more common mutations. Here they sound like a smaller step than a transversion in ' + f.right + ' of ' + f.of + ' comparisons. Chance is about half.</p><p>Average step: ' + semitones(f.transitions) + ' for transitions, ' + semitones(f.transversions) + ' for transversions.</p>';
    const others = Object.entries(SS.NOTE_ORDERS.Protein).map(([name, order]) => [name, ...[false, true].map(size => SS.proteinFit(notesFor(order), { size, shuffles: 0 }).fit.toFixed(2))]),
        far = f.far.filter(x => x.step > 7).slice(0, 3);
    return meter(f.fit.toFixed(2), f.fit) +
        '<p>' + (f.p <= .05 ? 'Amino acids that replace each other in evolution sound closer than chance would make them' : 'Similar amino acids sound no closer than chance would make them') + ' (p ' + (f.p <= .001 ? '≤ 0.001' : '= ' + f.p.toFixed(3)) + '). 0 is chance and 1 is perfect agreement with BLOSUM62.</p>' +
        (far.length ? '<p>Similar, but far apart here: ' + far.map(x => x.pair[0] + ' and ' + x.pair[1] + ', ' + semitones(x.step)).join('. ') + '.</p>' : '') +
        table(['Order in this key and palette', 'Pitch only', 'With size as brightness'], others) +
        '<details><summary>How the score is calculated</summary><p>For all pairs of amino acids, the distance in sound is compared with their BLOSUM62 score by rank correlation. The p value comes from a Mantel test: the letters are shuffled over the same sounds 999 times. When brightness is on, pitch and brightness count equally, which is an assumption about hearing. Rests are left out.</p><p>The score shows that the information is in the sound. It does not show that people can hear it. That needs a listening test.</p></details>'
}

const meter = (label, share) => '<div class="fitScore"><strong>' + label + '</strong><div class="meter"><div style="width:' + pct(clamp(share, 0, 1)) + '"></div></div></div>';

function showFit() {
    const unsure = Object.keys(counts).filter(x => counts[x] && SS.uncertain(x, kind)).sort(),
        many = unsure.reduce((s, x) => s + counts[x], 0);
    $('roughNote').textContent = many ? many + ' uncertain letter' + (many > 1 ? 's' : '') + ': ' + unsure.map(x => x + ' ' + counts[x]).join(', ') : 'No uncertain letters in this sequence.';
    $('proteinSound').hidden = $('chargeSound').hidden = kind !== 'Protein' && val('mode') !== 'Codons';
    $('codonSettings').hidden = kind === 'Protein' || val('mode') !== 'Codons';
    if (page !== 5) return;
    const mode = val('mode'),
        shifted = mode === 'Arranged' ? 'This describes Direct mode. Arranged moves notes to fit the chords, so the score does not hold there.' : ['Direct', 'Differences', 'Consensus'].includes(mode) ? '' : 'The current listening mode does not play this note map.';
    $('fit').innerHTML = (shifted ? '<p>' + shifted + '</p>' : '') + fitText()
}
const refreshBeforeFit = refresh;
refresh = function() {
    refreshBeforeFit();
    showFit()
};
const tabBeforeFit = tab;
tab = function(i, scroll) {
    tabBeforeFit(i, scroll);
    if (cols.length) showFit()
};
