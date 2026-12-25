'use strict';
// Letters that stand for more than one residue, such as X, B and Z in proteins or N and R in DNA.
(() => {
    const SS = globalThis.SS ||= {},
        PROTEIN = { B: 'DN', Z: 'EQ', J: 'IL', X: 'ACDEFGHIKLMNPQRSTVWY' };

    // What the letter could be, and how rough to make it: from half for two choices up to 1 when it could be anything.
    // Null for a letter that names one residue.
    SS.uncertain = (x, kind) => {
        const protein = kind === 'Protein',
            letters = protein ? PROTEIN[x] : x === 'N' || x === 'X' ? 'ACGT' : SS.IUPAC[x];
        if (!letters) return null;
        return { letters: kind === 'RNA' ? letters.replace('T', 'U') : letters, depth: .5 + .5 * Math.log(letters.length) / Math.log(protein ? 20 : 4) }
    }
})();
