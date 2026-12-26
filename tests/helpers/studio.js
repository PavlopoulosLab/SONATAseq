// Opens the real studio.html, or another page, in a fresh context and returns a way to run code in it.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Page, Option, Storage } from './dom.js';

const root = new URL('../../', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');

export function openStudio({ file = 'studio.html', confirm = () => true, url = '', sessionStorage = new Storage(), localStorage = new Storage(), navigation = 'navigate' } = {}) {
    const document = new Page(read(file)),
        [, search, hash] = /^(\?[^#]*)?(#.*)?$/.exec(url).map(x => x ?? ''),
        listeners = {},
        downloads = [];
    const page = {
        document, sessionStorage, localStorage, Option, console, URLSearchParams, TextEncoder, TextDecoder,
        btoa, atob, AbortSignal, structuredClone,
        location: { search, hash, origin: 'http://localhost', pathname: '/' + file },
        performance: { now: () => performance.now(), getEntriesByType: () => [{ type: navigation }] },
        navigator: {},
        history: { replaceState() {} },
        confirm,
        NodeFilter: { SHOW_TEXT: 4 },
        CustomEvent: class { constructor(type) { this.type = type } },
        Image: class {},
        Blob: class { constructor(parts, options) { this.text = parts.join(''); this.type = options?.type } },
        URL: { createObjectURL: blob => (downloads.push(blob), 'blob:test'), revokeObjectURL() {} },
        getComputedStyle: () => ({ getPropertyValue: () => '#123456' }),
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        // Those that listen in the capture phase come first, as in a browser.
        addEventListener: (type, f, how) => (listeners[type] ??= [])[how === true || how?.capture ? 'unshift' : 'push'](f),
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {},
        requestAnimationFrame: () => 0,
        cancelAnimationFrame() {},
        scrollTo() {},
        devicePixelRatio: 1,
        innerWidth: 1200,
        innerHeight: 800,
        scrollY: 0
    };
    page.window = page;
    vm.createContext(page);
    for (const script of document.querySelectorAll('script[src]')) {
        vm.runInContext(read(script.attrs.src), page, { filename: script.attrs.src })
    }
    return {
        // Results come back as plain JSON, so values from the page compare cleanly.
        run: code => {
            const value = vm.runInContext(code, page);
            return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
        },
        // Puts something the browser would have into the page.
        give: (name, value) => page[name] = value,
        // Runs what an onclick or onchange attribute would.
        fire: (type, event = {}) => {
            for (const f of listeners[type] ?? []) {
                f(event);
                if (event.stopped) break
            }
        },
        $: id => document.getElementById(id),
        downloads,
        sessionStorage,
        localStorage
    }
}
