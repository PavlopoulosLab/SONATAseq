'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const isGap = x => '-.*'.includes(x);
    // Identity over columns where both sequences have a letter.
    SS.comparePair = (a, b) => {
        let compared = 0,
            identical = 0;
        const diff = [];
        for (let i = 0; i < Math.min(a.length, b.length); i++) {
            if (isGap(a[i]) || isGap(b[i])) continue;
            compared++;
            if (a[i] === b[i]) identical++;
            else diff.push(i)
        }
        return { compared, identical, identity: compared ? identical / compared : null, diff }
    }
})();
