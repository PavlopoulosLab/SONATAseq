'use strict';
// Structures that belong to rows, and what they do to the sound of a letter.
const SHAPE_KINDS = ['Nothing', 'Exposure', 'Distance from reference', 'Uncertainty'],
    // A B-factor of this much or more counts as fully uncertain.
    MOBILE = 60,
    // Listening modes in which every note is one letter of one row.
    ROW_MODES = ['Arranged', 'Direct', 'Differences'];
// One entry per row: { name, chain, identity, exposure, ca }, or null. The list is replaced, never changed.
let shapes = [],
    shapeMemo = null;

// Superposition and distances for the current reference, and the number of the letter in each column.
function shapeData() {
    const key = val('ref') + val('shapeFit');
    if (shapeMemo?.shapes !== shapes || shapeMemo.rows !== rows || shapeMemo.key !== key) {
        const seqs = rows.map(r => r.seq),
            all = rows.map((_, j) => shapes[j] ?? null);
        shapeMemo = { shapes, rows, key, letters: seqs.map(SS.letterNumbers), ...SS.structureDistances(seqs, all, num('ref'), val('shapeFit') !== 'As in the files') }
    }
    return shapeMemo
}

// Exposure from 0 to 1, or the distance in angstroms. Null where the structure says nothing.
function shapeValue(what, j, i) {
    const data = shapeData();
    if (what === 'Exposure') return shapes[j]?.exposure[data.letters[j][i]] ?? null;
    if (what === 'Uncertainty') {
        const b = shapes[j]?.trust?.[data.letters[j][i]];
        // pLDDT counts the other way round: there a high value is a sure place.
        return b === null || b === undefined ? null : clamp(shapes[j].plddt ? 1 - b / 100 : b / MOBILE, 0, 1)
    }
    return what === 'Nothing' ? null : data.distance[j][i]
}
const shapeShare = (what, value) => value === null ? null : ['Exposure', 'Uncertainty'].includes(what) ? value : clamp(value / num('shapeFar'), 0, 1);

// Buried is low and exposed is high (after Bywater and Middleton, 2016), on the notes of the chosen key.
// Steps near zero are widened, because most residues inside a protein are nearly dry.
function shapePitch(j, i) {
    if (val('shapePitch') !== 'Exposure' || !shapes[j]) return null;
    const e = shapeValue('Exposure', j, i);
    return e === null ? null : fitKey(Math.round(36 + 60 * Math.log(1 + 9 * clamp(e, 0, 1)) / Math.log(10)))
}

const QUIETEST = .15;
// How much of its loudness the letter in column i of row j keeps.
function shapeLoudness(j, i) {
    const what = val('shapeLoud'),
        share = shapes.length ? shapeShare(what, shapeValue(what, j, i)) : null;
    return share === null ? 1 : QUIETEST + (1 - QUIETEST) * share
}
// How rough it sounds. A rough tone then always means the structure, so uncertain letters stay plain.
function shapeRoughness(j, i) {
    const what = val('shapeRough');
    if (what === 'Nothing' || !shapes.some(Boolean)) return roughness(rows[j].seq[i]);
    const share = shapeShare(what, shapeValue(what, j, i));
    return share >= .05 ? share : undefined
}
