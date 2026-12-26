'use strict';
// Forecasts how notes will sound together, from the notes alone. Three shares between 0 and 1:
// in key, harmony (from the consonance of notes that overlap) and melody (from the size of the moves).
// The score is the mean of their levels: 0 is what random notes get. 100 means every note in key,
// harmony as consonant as a major chord, and only small moves.
(() => {
    const SS = globalThis.SS ||= {},
        MAJOR = [0, 2, 4, 5, 7, 9, 11],
        clamp = x => Math.max(0, Math.min(1, x));

    // How consonant two notes are, by the distance between their names: Huron's index (1994) for one to six semitones.
    // Unisons and octaves are not in it. Here they count as much as a fifth.
    const INDEX = [1.24, -1.428, -.582, .594, .386, 1.24, -.453],
        MAJOR_CHORD = (INDEX[3] + INDEX[4] + INDEX[5]) / 3;
    SS.consonance = (p, q) => {
        const d = Math.abs(p - q) % 12;
        return INDEX[Math.min(d, 12 - d)]
    };
    // What notes picked blindly from two octaves of the piano get, on average. Levels count up from chance.
    const CHANCE = { inKey: .629, harmony: Array.from({ length: 12 }, (_, d) => SS.consonance(0, d)).reduce((s, x) => s + x) / 12, melody: .531 },
        above = (name, x, best = 1) => x === null ? null : Math.min(1, (x - CHANCE[name]) / (best - CHANCE[name])),
        level = (...args) => { const x = above(...args); return x === null ? null : clamp(x) };

    // Notes: { at, l, p, v, part, band, letter }. `band` marks accompaniment, which is not judged on its own.
    SS.forecast = (notes, limit = 4000) => {
        // From the first note of the tune on, when an opening of the band alone would take up all the room.
        const lead = notes.findIndex(n => !n.band),
            list = notes.slice(lead < limit ? 0 : lead).slice(0, limit).sort((a, b) => a.at - b.at),
            own = list.filter(n => !n.band);
        if (!own.length) return null;
        const weight = n => n.l * n.v,
            sum = (a, f) => a.reduce((s, x) => s + f(x), 0),
            pitch = Array(12).fill(0);
        for (const n of list) pitch[n.p % 12] += weight(n);
        // The major key, with its relative minor, that holds the most of what sounds.
        let key = 0,
            most = -1;
        for (let k = 0; k < 12; k++) {
            const inside = MAJOR.reduce((s, d) => s + pitch[(k + d) % 12], 0);
            if (inside > most + 1e-9) [key, most] = [k, inside]
        }
        const outside = n => !MAJOR.includes((n.p - key + 120) % 12),
            total = sum(own, weight),
            causes = new Map();
        for (const n of own.filter(outside)) {
            const id = (n.letter ?? '') + ' ' + n.p % 12;
            causes.set(id, (causes.get(id) ?? 0) + weight(n))
        }
        const inKey = 1 - sum(own.filter(outside), weight) / total;

        let active = [],
            shared = 0,
            smooth = 0,
            clashes = 0;
        for (const n of list) {
            active = active.filter(m => m.at + m.l > n.at + .001);
            for (const m of active) {
                if (m.part === n.part || m.band && n.band) continue;
                const w = Math.min(m.at + m.l, n.at + n.l) - n.at,
                    size = w * Math.min(m.v, n.v),
                    apart = Math.abs(m.p - n.p) % 12;
                shared += size;
                smooth += size * SS.consonance(m.p, n.p);
                if (apart === 1 || apart === 11) clashes += size
            }
            active.push(n)
        }

        const parts = new Map();
        for (const n of own) parts.has(n.part) ? parts.get(n.part).push(n) : parts.set(n.part, [n]);
        let moves = 0,
            small = 0,
            same = 0,
            leaps = 0;
        for (const line of parts.values())
            for (let i = 1; i < line.length; i++) {
                const d = Math.abs(line[i].p - line[i - 1].p);
                moves++;
                // Full marks up to a major third, none from an octave on.
                small += clamp((12 - d) / 8);
                if (!d) same++;
                if (d > 7) leaps++
            }
        const harmony = shared ? smooth / shared : null,
            melody = moves ? small / moves : null,
            levels = { inKey: level('inKey', inKey), harmony: level('harmony', harmony, MAJOR_CHORD), melody: level('melody', melody) },
            shares = Object.values(levels).filter(x => x !== null),
            // The same mean without a floor. It still tells two poor sounds apart, which a search needs to find its way.
            slopes = [above('inKey', inKey), above('harmony', harmony, MAJOR_CHORD), above('melody', melody)].filter(x => x !== null);
        return {
            score: Math.round(sum(shares, x => x) / shares.length * 100),
            slope: sum(slopes, x => x) / slopes.length,
            levels, inKey, harmony, melody, key,
            clash: shared ? clashes / shared : null,
            same: moves ? same / moves : null,
            leaps: moves ? leaps / moves : null,
            off: Array.from(causes, ([id, w]) => ({ letter: id.split(' ')[0] || null, pitch: +id.split(' ')[1], share: w / total })).sort((a, b) => b.share - a.share),
            heard: list.length,
            all: notes.length
        }
    }
})();
