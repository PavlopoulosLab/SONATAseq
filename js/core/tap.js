'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // Beats per minute from tap times in milliseconds. A pause over 2 s starts a new count.
    SS.tapTempo = times => {
        let first = times.length - 1;
        while (first > 0 && times.length - first < 6 && times[first] - times[first - 1] <= 2000) first--;
        const taps = times.slice(first);
        if (taps.length < 2) return null;
        const bpm = 60000 * (taps.length - 1) / (taps.at(-1) - taps[0]);
        return Math.round(Math.min(320, Math.max(40, bpm)))
    }
})();
