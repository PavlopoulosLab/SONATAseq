'use strict';
// Looks for the best way to hand out a set of notes to letters. Two letters swap their notes at a time, so every
// letter keeps a note of its own and the sequence can still be told from the sound.
(() => {
    const SS = globalThis.SS ||= {};

    // Takes the first swap that helps and goes on until none does. `rate` returns a number, or null when nothing sounds.
    // Yields { map, score } after each trial, so that the caller can pause, show progress or stop.
    // The same start always gives the same result.
    SS.tuneMap = function* (start, rate, most = Infinity) {
        let map = { ...start },
            score = rate(map) ?? -Infinity,
            left = most,
            better = true;
        const letters = Object.keys(map).filter(x => map[x] >= 0);
        yield { map, score };
        while (better && left > 0) {
            better = false;
            for (let i = 0; i < letters.length; i++)
                for (let j = i + 1; j < letters.length; j++) {
                    if (left-- <= 0) return { map, score };
                    const [a, b] = [letters[i], letters[j]],
                        next = { ...map, [a]: map[b], [b]: map[a] },
                        found = rate(next);
                    if (found !== null && found > score + 1e-9) {
                        map = next;
                        score = found;
                        better = true
                    }
                    yield { map, score }
                }
        }
        return { map, score }
    }
})();
