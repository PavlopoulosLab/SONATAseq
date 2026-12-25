'use strict';
// Material, order and scoring for a user study modelled on Martin, Meagher and Barker (2021):
// find a repeat in one protein, find three domains in an alignment, then rate the workload with NASA TLX.
(() => {
    const SS = globalThis.SS ||= {},
        // About how often each amino acid occurs in proteins, in percent.
        COMMON = { A: 8.3, R: 5.5, N: 4.1, D: 5.5, C: 1.4, Q: 3.9, E: 6.7, G: 7.1, H: 2.3, I: 5.9, L: 9.7, K: 5.8, M: 2.4, F: 3.9, P: 4.7, S: 6.6, T: 5.4, W: 1.1, Y: 2.9, V: 6.9 },
        TOTAL = Object.values(COMMON).reduce((a, b) => a + b);

    // The same seed always gives the same material (mulberry32).
    const random = seed => () => {
            seed = seed + 0x6d2b79f5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 2 ** 32
        },
        maker = seed => {
            const next = random(seed),
                between = (a, b) => a + Math.floor(next() * (b - a + 1)),
                letter = (not = '') => {
                    for (;;) {
                        let r = next() * TOTAL,
                            x = 'V';
                        for (const k in COMMON)
                            if ((r -= COMMON[k]) < 0) {
                                x = k;
                                break
                            }
                        if (!not.includes(x)) return x
                    }
                };
            return { next, between, letter, letters: n => Array.from({ length: n }, () => letter()) }
        };

    function repeatTask({ between, letter, letters }, length) {
        const motif = letters(8);
        // At least six different letters, so that the motif is a tune and not a single note.
        while (new Set(motif).size < 6) motif[between(0, 7)] = letter();
        const start = between(12, length - 44),
            s = letters(length);
        s.splice(start, 32, ...motif, ...motif, ...motif, ...motif);
        s[start - 1] = letter(motif[7]);
        s[start + 32] = letter(motif[0]);
        return { rows: [s.join('')], targets: [[start, start + 31]] }
    }

    function domainTask({ next, between, letter, letters }) {
        const rows = Array.from({ length: 5 }, () => []),
            targets = [];
        for (let part = 0; part < 4; part++) {
            // Between domains the rows are unrelated, and most have a run of gaps.
            // One row has none, since an alignment has no column of gaps alone.
            const loose = between(22, 40),
                whole = rows[between(0, 4)];
            for (const row of rows) {
                const s = letters(loose);
                if (row !== whole && next() < .8) {
                    const gaps = between(3, 12),
                        at = between(1, loose - gaps - 1);
                    s.fill('-', at, at + gaps)
                }
                row.push(...s)
            }
            if (part === 3) break;
            const ancestor = letters(between(35, 48));
            targets.push([rows[0].length, rows[0].length + ancestor.length - 1]);
            for (const row of rows) row.push(...ancestor.map(x => next() < .12 ? letter(x) : x))
        }
        return { rows: rows.map(r => r.join('')), targets }
    }
    // Targets are [first, last] columns, counted from 0.
    SS.studyStimulus = (task, seed, length = 253) => task === 'Repeat' ? repeatTask(maker(seed), length) : domainTask(maker(seed));
    SS.studySeed = (seed, task, stimulus) => seed * 100 + stimulus * 10 + (task === 'Domains' ? 1 : 0);

    // Who does what, in which order. In the comparison, every order of the three presentations is used once by six
    // people, and presentation, material and first task are fully balanced over 36.
    const SHOWN = ['Sound and letters', 'Letters only', 'Sound only'],
        ORDERS = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0], [0, 2, 1], [1, 0, 2]];
    SS.studyPlan = (design, person) => {
        const tasks = ['Repeat', 'Domains'];
        if (design !== 'three') return tasks.map(task => ({ task, presentation: design === 'sound' ? 'Sound only' : 'Sound and letters', stimulus: 0 }));
        const p = (person - 1) % 6,
            q = Math.floor((person - 1) / 6) % 6;
        if ((p + Math.floor(q / 3)) % 2) tasks.reverse();
        return ORDERS[p].flatMap(k => tasks.map(task => ({ task, presentation: SHOWN[k], stimulus: (k + p + q) % 3 })))
    };

    // Found: the answer covers at least half of a target and at least half of the answer lies in it.
    // Agreement: columns in both, divided by columns in either.
    SS.scoreRegions = (targets, answers) => {
        const cells = list => new Set(list.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))),
            real = cells(targets),
            said = cells(answers),
            both = [...said].filter(x => real.has(x)).length,
            shared = ([a, b], [c, d]) => Math.max(0, Math.min(b, d) - Math.max(a, c) + 1),
            size = ([a, b]) => b - a + 1;
        return {
            found: targets.filter(t => answers.some(s => shared(t, s) >= size(t) / 2 && shared(t, s) >= size(s) / 2)).length,
            agreement: both / (real.size + said.size - both)
        }
    };

    // NASA Task Load Index (Hart and Staveland 1988). The questions are in our own words.
    SS.TLX = {
        Mental: ['Mental demand', 'How much thinking, deciding, looking and listening did it take?', 'Low', 'High'],
        Physical: ['Physical demand', 'How much physical effort did it take?', 'Low', 'High'],
        Temporal: ['Time pressure', 'How rushed did you feel?', 'Low', 'High'],
        Performance: ['Performance', 'How well do you think you did?', 'Very well', 'Very badly'],
        Effort: ['Effort', 'How hard did you have to work for that result?', 'Low', 'High'],
        Frustration: ['Frustration', 'How irritated, stressed or discouraged did you feel?', 'Low', 'High']
    };
    const scales = Object.keys(SS.TLX);
    SS.TLX_PAIRS = scales.flatMap((a, i) => scales.slice(i + 1).map(b => [a, b]));
    SS.tlx = (ratings, choices) => {
        const weights = Object.fromEntries(scales.map(k => [k, choices.filter(c => c === k).length]));
        return {
            weights,
            raw: scales.reduce((s, k) => s + ratings[k], 0) / scales.length,
            weighted: scales.reduce((s, k) => s + ratings[k] * weights[k], 0) / SS.TLX_PAIRS.length
        }
    }
})();
