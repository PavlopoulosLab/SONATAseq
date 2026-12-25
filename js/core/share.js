'use strict';
// Share links carry settings only. They live in the URL fragment, which browsers never send to a server.
(() => {
    const SS = globalThis.SS ||= {};
    const LIMIT = 20000;
    SS.encodeSettings = state => {
        const bytes = new TextEncoder().encode(JSON.stringify(state));
        return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    };
    SS.decodeSettings = text => {
        if (typeof text !== 'string' || text.length > LIMIT || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
        try {
            const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
            const state = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
            return state && typeof state === 'object' && !Array.isArray(state) ? state : null
        } catch {
            return null
        }
    }
})();
