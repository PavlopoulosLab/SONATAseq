// The few parts of a browser page that the studio's scripts touch: enough to run
// the real studio.html in Node with no packages installed. It draws and plays nothing.
const VOID = new Set(['meta', 'link', 'img', 'input', 'br', 'hr']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#10': '\n' };
const decode = s => s.replace(/&(#?\w+);/g, (all, name) => ENTITIES[name] ?? all);
const encode = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const blank = () => new Proxy(function() {}, {
    get: (_, key) => key === Symbol.toPrimitive ? () => 0 : blank(),
    set: () => true,
    apply: () => blank()
});

class Node {
    static focused = null;
    constructor(tag, attrs = {}) {
        this.tagName = tag.toUpperCase();
        this.attrs = attrs;
        this.childNodes = [];
        this.parentElement = null;
        this.style = {};
        this.clientWidth = 800;
        this.listeners = {};
        this.open = 'open' in attrs;
        this.hidden = 'hidden' in attrs;
        this.checked = 'checked' in attrs;
        this.disabled = false;
        this.dataset = new Proxy(this, {
            get: (node, key) => node.attrs['data-' + String(key).replace(/[A-Z]/g, c => '-' + c.toLowerCase())],
            set: (node, key, value) => (node.attrs['data-' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())] = String(value), true)
        });
        this.classList = {
            contains: name => this.className.split(/\s+/).includes(name),
            toggle: (name, on = !this.classList.contains(name)) => {
                const names = this.className.split(/\s+/).filter(x => x && x !== name);
                this.className = [...names, ...on ? [name] : []].join(' ')
            },
            add: name => this.classList.toggle(name, true),
            remove: name => this.classList.toggle(name, false)
        }
    }
    get id() { return this.attrs.id ?? '' }
    set id(v) { this.attrs.id = v }
    get type() { return this.attrs.type ?? (this.tagName === 'INPUT' ? 'text' : '') }
    get min() { return this.attrs.min ?? '' }
    set min(v) { this.attrs.min = String(v) }
    get max() { return this.attrs.max ?? '' }
    set max(v) { this.attrs.max = String(v) }
    get className() { return this.attrs.class ?? '' }
    set className(v) { this.attrs.class = v }
    get children() { return this.childNodes.filter(n => n instanceof Node) }
    get textContent() { return this.childNodes.map(n => n instanceof Node ? n.textContent : n).join('') }
    set textContent(v) { this.childNodes = v === '' ? [] : [String(v)] }
    get innerHTML() { return this.childNodes.map(n => n instanceof Node ? n.outerHTML : encode(n)).join('') }
    set innerHTML(html) {
        this.childNodes = [];
        this.append(...parse(html));
        this.picked = undefined
    }
    get outerHTML() {
        const tag = this.tagName.toLowerCase(),
            attrs = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${encode(String(v))}"`).join('');
        return `<${tag}${attrs}>` + (VOID.has(tag) ? '' : this.innerHTML + `</${tag}>`)
    }
    get options() { return this.all().filter(n => n.tagName === 'OPTION') }
    get selectedIndex() {
        if (this.picked !== undefined) return this.picked;
        const list = this.options,
            marked = list.findIndex(o => 'selected' in o.attrs);
        return marked >= 0 ? marked : list.length ? 0 : -1
    }
    set selectedIndex(i) { this.picked = i }
    get value() {
        if (this.tagName === 'SELECT') return this.options[this.selectedIndex]?.value ?? '';
        if (this.tagName === 'OPTION') return this.attrs.value ?? this.textContent;
        if (this.tagName === 'TEXTAREA') return this.typed ?? this.textContent;
        return this.typed ?? this.attrs.value ?? ''
    }
    set value(v) {
        if (this.tagName === 'SELECT') this.picked = this.options.findIndex(o => o.value === String(v));
        else if (this.tagName === 'OPTION') this.attrs.value = String(v);
        else if (this.type === 'range') {
            // Browsers keep a slider inside its limits.
            this.typed = String(Math.min(Math.max(+v, +(this.attrs.min ?? 0)), +(this.attrs.max ?? 100)))
        } else this.typed = String(v)
    }
    all() { return this.children.flatMap(n => [n, ...n.all()]) }
    append(...nodes) {
        for (const n of nodes) {
            if (n instanceof Node) n.parentElement = this;
            this.childNodes.push(n)
        }
    }
    appendChild(n) { this.append(n); return n }
    prepend(n) { this.append(n); this.childNodes.unshift(this.childNodes.pop()) }
    replaceChildren(...nodes) { this.childNodes = []; this.picked = undefined; this.append(...nodes) }
    remove() {
        if (!this.parentElement) return;
        const list = this.parentElement.childNodes;
        list.splice(list.indexOf(this), 1)
    }
    insertAdjacentHTML(where, html) {
        const nodes = parse(html),
            home = where === 'beforebegin' || where === 'afterend' ? this.parentElement : this;
        nodes.forEach(n => { if (n instanceof Node) n.parentElement = home });
        const at = { beforebegin: () => home.childNodes.indexOf(this), afterend: () => home.childNodes.indexOf(this) + 1, afterbegin: () => 0, beforeend: () => home.childNodes.length }[where]();
        home.childNodes.splice(at, 0, ...nodes)
    }
    after(n) {
        const home = this.parentElement;
        n.parentElement = home;
        home.childNodes.splice(home.childNodes.indexOf(this) + 1, 0, n)
    }
    setAttribute(k, v) { this.attrs[k] = String(v) }
    getAttribute(k) { return this.attrs[k] ?? null }
    removeAttribute(k) { delete this.attrs[k] }
    querySelectorAll(selector) {
        return this.all().filter(n => selector.split(/,(?![^(]*\))/).some(s => matches(n, s.trim().split(/\s+/), this)))
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
    addEventListener(type, f) { (this.listeners[type] ??= []).push(f) }
    dispatchEvent(event) {
        (this.listeners[event.type] ?? []).forEach(f => f(event));
        return true
    }
    // The page's own listeners hear a click after the button does.
    click() {
        const event = { type: 'click', target: this },
            result = this.onclick?.(event);
        this.top().dispatchEvent(event);
        return result
    }
    top() { return this.parentElement ? this.parentElement.top() : this }
    getContext() { return blank() }
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 100 } }
    contains(n) { return n === this || !!n && this.contains(n.parentElement) }
    getClientRects() { return [this.getBoundingClientRect()] }
    showModal() { this.open = true }
    close() { this.open = false; this.onclose?.() }
    closest(selector) { return matches(this, [selector], null) ? this : this.parentElement?.closest(selector) ?? null }
    focus() { Node.focused = this }
    scrollIntoView() {}
}

function simple(node, part) {
    for (const [, id, cls, nth, name, , value, not, tag] of part.matchAll(/#([\w-]+)|\.([\w-]+)|:nth-child\((\d+)\)|\[([\w-]+)(=(\w+))?\]|:not\(([^)]*)\)|([\w-]+)/g)) {
        if (id && node.id !== id) return false;
        if (cls && !node.classList.contains(cls)) return false;
        if (nth && node.parentElement.children.indexOf(node) !== nth - 1) return false;
        if (name && !(name in node.attrs && (value === undefined || node.attrs[name] === value))) return false;
        if (not && simple(node, not)) return false;
        if (tag && node.tagName !== tag.toUpperCase()) return false
    }
    return true
}

function matches(node, parts, root) {
    if (!simple(node, parts.at(-1))) return false;
    if (parts.length === 1) return true;
    for (let up = node.parentElement; up; up = up.parentElement) {
        if (matches(up, parts.slice(0, -1), root)) return true;
        if (up === root) break
    }
    return false
}

export function parse(html) {
    const top = new Node('root');
    let at = top;
    for (const [, comment, close, tag, attrs, text] of html.matchAll(/(<!--[\s\S]*?-->|<!doctype[^>]*>)|<\/([\w-]+)>|<([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)) {
        if (comment) continue;
        if (text !== undefined) at.append(decode(text));
        else if (close) {
            let up = at;
            while (up !== top && up.tagName !== close.toUpperCase()) up = up.parentElement;
            if (up !== top) at = up.parentElement
        } else {
            const node = new Node(tag, Object.fromEntries([...attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, decode(v ?? '')])));
            at.append(node);
            if (!VOID.has(tag.toLowerCase())) at = node
        }
    }
    return top.childNodes
}

export class Page extends Node {
    constructor(html) {
        super('document');
        this.found = new Map();
        this.append(...parse(html));
        this.documentElement = this.querySelector('html');
        this.body = this.querySelector('body')
    }
    get activeElement() { return Node.focused ?? this.body }
    getElementById(id) {
        let node = this.found.get(id);
        for (let up = node; up !== this; up = up.parentElement) {
            if (up && up.parentElement?.childNodes.includes(up)) continue;
            node = this.all().find(n => n.id === id) ?? null;
            this.found.set(id, node);
            break
        }
        return node
    }
    createElement(tag) { return new Node(tag) }
    createTreeWalker() { return { nextNode: () => false } }
}

export class Option extends Node {
    constructor(text, value) {
        super('option', { value: String(value) });
        this.textContent = text
    }
}

export class Storage {
    constructor(limit = Infinity) { this.limit = limit; this.map = new Map() }
    getItem(k) { return this.map.get(k) ?? null }
    setItem(k, v) {
        if (String(v).length > this.limit) throw Object.assign(Error('Quota exceeded'), { name: 'QuotaExceededError' });
        this.map.set(k, String(v))
    }
    removeItem(k) { this.map.delete(k) }
}
