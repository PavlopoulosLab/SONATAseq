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
        mitochondrion: { title: 'human mitochondrial DNA', type: 'dna', lib: 2, sequence: 'GATCACAGGTCTATCACCCTATTAACCACTCACGGGAGCTCTCCATGCATTTGGTATTTTCGTCTGGGGGGTATGCACGCGATAGCATTGCGAGACGCTGGAGCCGGAGCACCCTATGTCGCAGTATCTGTCTTTGATTCCTGCCTCATCCTATTATTTATCGCACCTACGTTCAATATTACAGGCGAACAT' },
        glow: { title: 'green fluorescent protein from a jellyfish', type: 'protein', lib: 10, sequence: 'MSKGEELFTGVVPILVELDGDVNGHKFSVSGEGEGDATYGKLTLKFICTTGKLPVPWPTLVTTFSYGVQCFSRYPDHMKQHDFFKSAMPEGYVQERTIFFKDDGNYKTRAEVKFEGDTLVNRIELKGIDFKEDGNILGHKLEYNYNSHNVYIMADKQKNGIKVNFKIRHNIEDGSVQLADHYQQNTPIGDGPVLLPDNHYLSTQSALSKDPNEKRDHMVLLEFVTAAGITHGMDELYK' },
        silk: { title: 'silk, from the middle of silkworm fibroin', type: 'protein', lib: 12, sequence: 'VGAGAGAGAAAGSGAGAGAGYGAASGAGAGAGAGAGAGYGTGAGAGAGAGYGAGAGAGAGAGYGAGAGAGAGAGYGAGAGAGAGAGYGAGAGAGAGAGYGAGAGAGAGAGYGAASGAGAGAGYGQGVGSGAASGAGAGAGAGSAAGSGAGAGAGTGAGAGYGAGAGAGAGAGYGAASGTGAGYGAGAGAGYGGASGAGAG' },
        telomere: { title: 'human chromosome 1, a telomere', type: 'dna', lib: 17, sequence: 'CACCCTAAACCCTAACCCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCCTAAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTAACCCTA' },
        micro: { title: 'the let-7 microRNA hairpin', type: 'rna', lib: 23, sequence: 'UGGGAUGAGGUAGUAGGUUGUAUAGUUUUAGGGUCACACCCACCACUGGGAGAUAACUAUACAAUCUACUGUCUUUCCUA' }
    };
    SS.residueName = (letter, kind) => (kind === 'Protein' ? NAMES[letter] : letter === 'U' ? 'uracil' : BASES[letter]?.[0]) ?? null;
    // Latin letters only, without accents.
    SS.letters = text => text.normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '');
    SS.tune = (letters, type) => Array.from(letters, letter => {
        if (type !== 'protein') {
            const base = letter === 'U' ? 'T' : letter,
                pitch = BASES[base][1];
            return { letter, name: letter === 'U' ? 'uracil' : BASES[base][0], pitch, level: (pitch - 60) / 12, hue: 'ACGT'.indexOf(base) }
        }
        const place = ORDER.indexOf(letter);
        if (place < 0) return { letter, name: null, pitch: null, level: .5, hue: null };
        const degree = Math.floor(place * .75);
        return { letter, name: NAMES[letter], pitch: 60 + 12 * Math.floor(degree / 5) + PENTATONIC[degree % 5], level: degree / 14, hue: Math.floor(place / 5) }
    })
})();
