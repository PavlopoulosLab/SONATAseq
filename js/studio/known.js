'use strict';
// Known biology of the rows and what it does to the sound.
// One entry per row: { accession, name, features, variants, numbers, effects }, or null. Replaced, never changed.
let known = [];
const MARK_KINDS = ['Nothing', 'Active and binding sites', 'Known disease variants', 'Both'],
    EFFECT_KINDS = ['Nothing', 'Predicted effect of a change', 'How sensitive the position is'],
    HEARD_SITES = ['Active site', 'Binding site'];
let knownMemo = null;

// The row whose annotations are shown and heard: the chosen one, or else the first that has any.
function knownRow() {
    const chosen = $('knownOf') ? num('knownOf') : 0;
    return known[chosen] ? chosen : known.findIndex(Boolean)
}
// By column of that row: the features there, the variants there, and the predictions.
function knownColumns() {
    const r = knownRow();
    if (r < 0) return null;
    if (knownMemo?.entry !== known[r] || knownMemo.rows !== rows) {
        const letters = SS.letterNumbers(rows[r].seq),
            entry = known[r],
            covers = Array.from({ length: entry.numbers.length }, () => []),
            changes = Array.from({ length: entry.numbers.length }, () => []);
        for (const f of entry.features)
            for (let k = f.from; k <= f.to; k++) covers[k].push(f);
        for (const v of entry.variants) changes[v.at].push(v);
        knownMemo = { entry, rows, r, letters, covers, changes }
    }
    return knownMemo
}
const knownAt = i => {
    const k = knownColumns()?.letters[i] ?? -1;
    return k < 0 ? null : { k, features: knownMemo.covers[k], variants: knownMemo.changes[k], effects: knownMemo.entry.effects?.[k] ?? null }
};

// Bells for this column. Sites and disease variants have their own pitch.
function knownMarks(i) {
    const what = val('markAt'),
        here = what === 'Nothing' ? null : knownAt(i),
        out = [];
    if (!here) return out;
    if (what !== MARK_KINDS[2] && here.features.some(f => HEARD_SITES.includes(f.type))) out.push(84);
    if (what !== MARK_KINDS[1] && here.variants.length) out.push(91);
    return out
}
const inDomain = i => !!knownAt(i)?.features.some(f => f.lane === 'Domains' && f.type !== 'Region');
const knownLoudness = i => val('domainLoud') === 'Louder' && known.some(Boolean) && !inDomain(i) ? .3 : 1;

// The predicted share of harm of a letter in this column, from 0 to 1, or null.
function predicted(letter, i) {
    const here = knownAt(i),
        value = here?.effects?.[SS.RESIDUES.indexOf(letter)];
    return value === null || value === undefined ? null : value / 1000
}
function sensitivity(i) {
    const list = knownAt(i)?.effects?.filter(x => x !== null) ?? [];
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length / 1000 : null
}
// Undefined where a letter stays plain, null when this setting is off.
function knownRoughness(j, i) {
    const what = val('effectRough');
    if (what === 'Nothing' || !known[knownRow()]?.effects) return null;
    return (what === EFFECT_KINDS[1] ? predicted(rows[j].seq[i], i) : sensitivity(i)) || undefined
}

// Lengths 0.5, 1 and 2 and loudness 0.5, 1 and 0.25, as in table II of Yu and Buehler (2020), around the usual note.
// There the notes also arrive faster. Here every column keeps its time, so that the rows stay together.
const FOLD_NOTES = { Helix: { length: .425, level: .65 }, 'Beta strand': { length: .85, level: 1.3 }, Loop: { length: 1.7, level: .325 } };
function foldNote(i) {
    if (val('foldRhythm') === 'Nothing') return null;
    const here = knownAt(i);
    if (!here || !knownMemo.entry.features.some(f => f.lane === 'Fold')) return null;
    return FOLD_NOTES[here.features.find(f => f.type in FOLD_NOTES)?.type ?? 'Loop']
}
