'use strict';
// The front page's tune: one note per letter. Water-loving amino acids sound higher (GES order).
(() => {
    const SS = globalThis.SS ||= {};
    const ORDER = 'FMILVCWATGSPYHQNEKDR',
        PENTATONIC = [0, 2, 4, 7, 9],
        BASES = { A: ['adenine', 60], C: ['cytosine', 64], G: ['guanine', 67], T: ['thymine', 72] },
        NAMES = {
            A: 'alanine', R: 'arginine', N: 'asparagine', D: 'aspartic acid', C: 'cysteine', Q: 'glutamine', E: 'glutamic acid',
            G: 'glycine', H: 'histidine', I: 'isoleucine', L: 'leucine', K: 'lysine', M: 'methionine', F: 'phenylalanine',
            P: 'proline', S: 'serine', T: 'threonine', W: 'tryptophan', Y: 'tyrosine', V: 'valine'
        };
    SS.SONGS = {
        insulin: {
            title: 'human insulin',
            type: 'protein',
            lib: 7,
            sequence: 'MALWMRLLPLLALLALWGPDPAAAFVNQHLCGSHLVEALYLVCGERGFFYTPKTRREAEDLQVGQVELGGGPGAGSLQPLALEGSLQKRGIVEQCCTSICSLYQLENYCN'
        },
        hemoglobin: { title: 'human beta globin', type: 'protein', lib: 1, sequence: 'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH' },
        mitochondrion: { title: 'human mitochondrial DNA', type: 'dna', lib: 2, sequence: 'GATCACAGGTCTATCACCCTATTAACCACTCACGGGAGCTCTCCATGCATTTGGTATTTTCGTCTGGGGGGTATGCACGCGATAGCATTGCGAGACGCTGGAGCCGGAGCACCCTATGTCGCAGTATCTGTCTTTGATTCCTGCCTCATCCTATTATTTATCGCACCTACGTTCAATATTACAGGCGAACAT' }
    };
    SS.residueName = (letter, kind) => (kind === 'Protein' ? NAMES[letter] : letter === 'U' ? 'uracil' : BASES[letter]?.[0]) ?? null;
    // Latin letters only, without accents.
    SS.letters = text => text.normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '');
    SS.tune = (letters, type) => Array.from(letters, letter => {
        if (type === 'dna') return { letter, name: BASES[letter][0], pitch: BASES[letter][1], level: (BASES[letter][1] - 60) / 12, hue: 'ACGT'.indexOf(letter) };
        const place = ORDER.indexOf(letter);
        if (place < 0) return { letter, name: null, pitch: null, level: .5, hue: null };
        const degree = Math.floor(place * .75);
        return { letter, name: NAMES[letter], pitch: 60 + 12 * Math.floor(degree / 5) + PENTATONIC[degree % 5], level: degree / 14, hue: Math.floor(place / 5) }
    })
})();
