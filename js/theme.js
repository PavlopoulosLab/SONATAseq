'use strict';
// Light and dark themes. Light unless the visitor picks dark; the pick stays in this browser.
(() => {
    const KEY = 'ss-theme',
        root = document.documentElement;
    let choice = null;
    try {
        choice = localStorage.getItem(KEY)
    } catch {}

    function apply(theme) {
        root.dataset.theme = theme;
        document.dispatchEvent(new CustomEvent('themechange'))
    }
    apply(choice === 'dark' ? 'dark' : 'light');
    document.addEventListener('click', e => {
        if (!e.target.closest('[data-theme-toggle]')) return;
        choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try {
            localStorage.setItem(KEY, choice)
        } catch {}
        apply(choice)
    })
})();
