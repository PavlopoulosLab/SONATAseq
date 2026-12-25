'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // Note maps from project files and links end up in markup, so only letters and MIDI notes pass.
    SS.safeMap = map => {
        if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
        const entries = Object.entries(map);
        const ok = entries.every(([k, n]) => /^[A-Z]$/.test(k) && Number.isInteger(n) && n >= -1 && n <= 119);
        return ok ? Object.fromEntries(entries) : null
    }
})();
