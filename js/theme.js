'use strict';
// Light and dark themes. Dark unless the visitor picks light; the pick stays in this browser.
(() => {
    const KEY = 'ss-theme',
        root = document.documentElement;
    let choice = null;
    try {
        choice = localStorage.getItem(KEY)
    } catch {}

    function apply(theme) {
        root.dataset.theme = theme;
        // phones color their own bar to match the page
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#081222' : '#f4f8fc');
        document.dispatchEvent(new CustomEvent('themechange'))
    }
    apply(choice === 'light' ? 'light' : 'dark');
    document.addEventListener('click', e => {
        if (!e.target.closest('[data-theme-toggle]')) return;
        choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try {
            localStorage.setItem(KEY, choice)
        } catch {}
        apply(choice)
    })
})();
