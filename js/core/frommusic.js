'use strict';
// From music back to letters: reads note names and finds the letter each note stands for.
// Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {},
        STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

    // Note names to MIDI numbers, middle C as C4 (60). Anything that is not a note is skipped.
    SS.readNotes = text => Array.from(String(text).matchAll(/([A-Ga-g])([#b♯♭]?)(-?\d{1,2})?/g)).flatMap(m => {
        const before = String(text).slice(0, m.index),
            after = String(text).slice(m.index + m[0].length);
        // Only whole words count, so a letter inside a word is not a note.
        if (/[A-Za-z0-9#]$/.test(before) || /^[A-Za-z]/.test(after)) return [];
        const step = STEP[m[1].toUpperCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0),
            octave = m[3] === undefined ? 4 : +m[3];
        return [step + 12 * (octave + 1)]
    });

    // The letter whose note is nearest, counted inside the octave, so the same tune in any octave gives
    // the same sequence. Letters that rest have no note and are never produced.
    SS.lettersFromNotes = (notes, map) => {
        const pairs = Object.entries(map).filter(([, p]) => p >= 0);
        if (!pairs.length) return '';
        return notes.map(p => {
            let best = '',
                near = Infinity;
            for (const [x, q] of pairs) {
                const d = Math.abs(((p - q) % 12 + 18) % 12 - 6);
                if (d < near) {
                    near = d;
                    best = x
                }
            }
            return best
        }).join('')
    }
})();
