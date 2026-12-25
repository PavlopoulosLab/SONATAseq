'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // A spreadsheet runs a cell that starts like a formula, even in quotes, so such text gets an apostrophe in front.
    // Numbers and a lone gap sign are safe as they are.
    const cell = x => {
        const s = String(x ?? ''),
            risky = typeof x === 'string' && /^\s*[=+\-@]./s.test(s) && !/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s);
        return '"' + (risky ? "'" + s : s).replaceAll('"', '""') + '"'
    };
    SS.csv = table => table.map(row => row.map(cell).join(',')).join('\r\n')
})();
