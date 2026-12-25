'use strict';
// Reduced alphabets: groups of amino acids that share a pitch (mapping II) or a sound (mapping III).
// Written as text, such as "FIL 67 Piano; KR 60 Sine", so that sessions, links and undo can carry them.
(() => {
    const SS = globalThis.SS ||= {},
        ALL = 'ACDEFGHIKLMNPQRSTVWY',
        PENTATONIC = [0, 2, 4, 7, 9];
    SS.DEFAULT_GROUPS = 'FILVWY 67 Piano; ACGMP 64 Sine; KQST 62 Guitar; DEHNR 60 Acid';
    SS.GROUP_PITCHES = [24, 108];
    SS.GROUP_SETS = {
        'Published, 4 groups': ['FILVWY', 'ACGMP', 'KQST', 'DEHNR'],
        'Charge, 3 groups': ['ACFGILMNPQSTVWY', 'HKR', 'DE'],
        'Dayhoff, 6 groups': ['ILMV', 'FWY', 'C', 'AGPST', 'HKR', 'DENQ'],
        'Murphy, 10 groups': ['ILMV', 'FWY', 'C', 'A', 'G', 'ST', 'P', 'H', 'KR', 'DENQ']
    };

    SS.writeGroups = groups => groups.map(g => (g.letters || '-') + ' ' + g.p + ' ' + g.sound).join('; ');

    // The groups in a text, or null if any part of it is not valid.
    SS.readGroups = (text, sounds) => {
        if (typeof text !== 'string' || text.length > 800) return null;
        const seen = new Set,
            groups = [];
        for (const part of text.split('; ')) {
            const m = /^([A-Z]{1,20}|-) (\d{2,3}) (.+)$/.exec(part),
                letters = m && m[1] !== '-' ? m[1] : '';
            if (!m || +m[2] < SS.GROUP_PITCHES[0] || +m[2] > SS.GROUP_PITCHES[1] || !sounds.includes(m[3])) return null;
            for (const x of letters) {
                if (!ALL.includes(x) || seen.has(x)) return null;
                seen.add(x)
            }
            groups.push({ letters, p: +m[2], sound: m[3] })
        }
        return groups.length <= 20 ? groups : null
    };

    // Gives group `i` these letters and takes them out of the others.
    SS.moveLetters = (groups, i, typed) => {
        const letters = [...new Set(String(typed).toUpperCase())].filter(x => ALL.includes(x)).join('');
        return groups.map((g, k) => ({ ...g, letters: k === i ? letters : Array.from(g.letters).filter(x => !letters.includes(x)).join('') }))
    };
    SS.ungrouped = groups => Array.from(ALL).filter(x => !groups.some(g => g.letters.includes(x)));

    // Pitches up a C major pentatonic scale from middle C, from the most water loving group to the most water avoiding.
    SS.spreadGroups = (sets, score) => {
        const mean = sets.map(s => Array.from(s).reduce((a, x) => a + score(x), 0) / s.length),
            order = mean.map((_, i) => i).sort((a, b) => mean[b] - mean[a]);
        return mean.map((_, i) => {
            const k = order.indexOf(i);
            return 60 + 12 * Math.floor(k / 5) + PENTATONIC[k % 5]
        })
    }
})();
