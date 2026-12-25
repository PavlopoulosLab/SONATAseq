'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // Hands the browser a file to save.
    SS.download = (file, data, type = 'text/plain') => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([data], { type }));
        a.download = file;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
})();
