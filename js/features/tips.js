'use strict';
// Explanations: a sentence about every control, from js/data/tips.js or js/data/tips-explore.js. It shows where the pointer
// rests or the Tab key lands, cut to one short line, and What is this? shows all of it for whatever is tapped, also on a touch screen. An open window
// covers that button, so in there only the pointer and the Tab key bring it up.
(() => {
    const TIPS = SS.TIPS,
        CONTROLS = ['BUTTON', 'SELECT', 'INPUT', 'TEXTAREA', 'SUMMARY', 'A', 'CANVAS'],
        MARKS = ['tip', 'do', 'edit', 'step', 'hear', 'view-button', 'group', 'jump', 'part'],
        BRIEF = 100, // letters, the most a tooltip shows
        WAIT = 600, // a pointer on its way elsewhere should not raise anything
        LINGER = 150; // time to move the pointer onto the explanation

    // The names an element may go by in the list, the most exact first.
    SS.tipKey = e => {
        // These hold whole panels. Their headings and tabs carry the words.
        if (e.tagName === 'DETAILS' || e.id === 'panes') return null;
        const keys = [],
            words = e.textContent?.trim() ?? '';
        if (e.id) keys.push(e.id, e.id.replace(/\d+$/, ''));
        for (const name of MARKS) {
            const value = e.getAttribute('data-' + name);
            if (value === null || value === undefined) continue;
            const kind = name === 'view-button' ? 'viewButton' : name,
                parts = value.split(' ');
            keys.push(kind + ' ' + value, kind + ' ' + parts[0], kind + ' ' + parts.at(-1))
        }
        for (const [name, key] of [['data-palette', 'data palette'], ['data-theme-toggle', 'data themeToggle']])
            if (e.getAttribute(name) !== null) keys.push(key);
        // A piano key holds a note too, and needs no words.
        if (e.tagName === 'SELECT' && e.getAttribute('data-note') !== null) keys.push('data note');
        if (e.tagName === 'SUMMARY') keys.push(e.parentElement.id, 'fold ' + words);
        if (e.tagName === 'TH') keys.push('column ' + words);
        return keys.find(k => k && Object.hasOwn(TIPS, k)) ?? null
    };

    // The browser would show a title a second time, so it is kept here from the moment it is needed.
    const titles = new Map();
    function titleOf(e) {
        const title = e.getAttribute('title') ?? e.title;
        if (title) {
            titles.set(e, title);
            e.removeAttribute('title');
            if (e.title) e.title = ''
        }
        return titles.get(e) ?? ''
    }
    SS.explanationOf = e => {
        const text = Object.hasOwn(TIPS, SS.tipKey(e) ?? '') ? TIPS[SS.tipKey(e)] : '',
            // A title that only repeats the name says nothing new.
            title = e.getAttribute('title') ?? (e.title || titles.get(e)) ?? '',
            more = title && title !== e.getAttribute('aria-label') ? title : '';
        if (text || more) return (more && text ? more.replace(/[.?]?$/, '. ') : more) + text;
        if (e.tagName === 'SUMMARY') return 'Opens or closes this part.';
        if (e.tagName === 'A') return e.getAttribute('target') === '_blank' ? 'Opens this page in a new tab.' : 'Goes to this page.';
        // A button whose words say it all, such as Close.
        return e.tagName === 'BUTTON' && /^(Close|Close ×|Cancel|End session|Back to the Explorer)$/.test(e.textContent.trim()) ? e.textContent.trim().replace(' ×', '') + (/^End|^Back/.test(e.textContent.trim()) ? '.' : ' this window.') : ''
    };

    // The first sentence, and the next while it stays one short line.
    SS.brief = text => {
        const all = text.match(/.+?[.?](?= |$)/g) ?? [text];
        let line = all[0];
        if (line.length < 30 && all[1] && (line + all[1]).length <= BRIEF) line += all[1];
        return line
    };

    // From what is under the pointer to the control it belongs to.
    function find(target) {
        for (let e = target; e && e !== document.body; e = e.parentElement) {
            const control = e.tagName === 'LABEL' && e.control || e,
                text = SS.explanationOf(control);
            // A tick box or a file button is best pointed at by its label.
            if (text) return { control, text, place: ['checkbox', 'file'].includes(control.type) && control.closest('label') || control };
            if (CONTROLS.includes(control.tagName)) return null
        }
        return null
    }

    const tip = document.createElement('div'),
        // What a screen reader reads for the control in focus, whatever the pointer rests on meanwhile.
        note = document.createElement('div');
    tip.id = 'tip';
    note.id = 'tipNote';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = note.hidden = true;
    document.body.append(tip, note);

    let shown = null, // the control whose words are up
        waiting = null, // the one whose words are on their way
        muted = null, // the one just pressed
        described = null,
        timer = 0,
        byKey = false,
        at = [];

    function hide() {
        clearTimeout(timer);
        shown = waiting = null;
        tip.hidden = true
    }
    // The bars at the bottom stay free.
    const floor = () => Math.min(innerHeight, ...['bar', 'tabs', 'say'].map(id => $(id)?.getBoundingClientRect().top).filter(y => y > innerHeight / 2));
    function put(place, x) {
        const box = place.getBoundingClientRect(),
            own = tip.getBoundingClientRect(),
            middle = x !== undefined && box.width > 320 ? x : box.left + box.width / 2,
            // Beside a word of the menu, so that the other words stay in sight.
            beside = place.closest('#rail') && box.top + box.height <= innerHeight / 2 + 200 && box.left < 20 && innerWidth > 860 && innerHeight > 500,
            under = box.top + box.height + 8,
            over = box.top - own.height - 8,
            low = floor();
        if (beside) {
            tip.style.left = box.left + box.width + 8 + 'px';
            tip.style.top = Math.min(innerHeight - own.height - 8, box.top + (box.height - own.height) / 2) + 'px';
            return
        }
        tip.style.left = Math.max(8, Math.min(innerWidth - own.width - 8, middle - own.width / 2)) + 'px';
        // Over the control, since the eye goes on downwards.
        tip.style.top = Math.max(8, over >= 8 ? over : under + own.height <= low - 8 ? under : low - own.height - 8) + 'px'
    }
    // In an open window, what lies outside it is covered and silent.
    const home = e => e.closest('dialog') ?? document.body;
    function show({ control, text, place }, x) {
        if (waiting === control || muted === control) return;
        clearTimeout(timer);
        waiting = null;
        if (shown === control) return;
        waiting = control;
        // Words that are up stay a moment longer, so the pointer can cross to them.
        timer = setTimeout(() => {
            if (waiting !== control) return;
            waiting = null;
            shown = control;
            home(control).append(tip);
            // A menu of icons needs its names said.
            tip.textContent = SS.brief((document.body.classList.contains('slim') && control.closest('#tabs') ? control.textContent.trim() + '. ' : '') + text);
            tip.hidden = false;
            put(place, x)
        }, tip.hidden ? WAIT : LINGER)
    }

    document.addEventListener('pointermove', e => at = [e.screenX, e.screenY], { passive: true });
    document.addEventListener('pointerover', e => {
        if (e.pointerType === 'touch' || explaining) return;
        // The Tab key can scroll the page under a pointer that rests.
        if (byKey && e.screenX === at[0] && e.screenY === at[1]) return;
        // The pointer may rest on the explanation, to read it magnified.
        if (e.target === tip) {
            clearTimeout(timer);
            waiting = null;
            return
        }
        let found = find(e.target);
        // Notes and letters stay in sight. What is this? explains the pictures.
        if (found?.control.tagName === 'CANVAS') found = null;
        if (found?.control !== muted) muted = null;
        if (found) {
            titleOf(found.control);
            return show(found, e.clientX)
        }
        clearTimeout(timer);
        waiting = null;
        if (!tip.hidden) timer = setTimeout(hide, LINGER)
    });
    // Whoever presses has read enough.
    document.addEventListener('pointerdown', () => {
        byKey = false;
        muted = shown ?? waiting;
        hide()
    }, { passive: true });
    document.addEventListener('pointerleave', hide);
    window.addEventListener('blur', hide);
    window.addEventListener('scroll', e => {
        if (!tip.hidden && e.target.contains?.(shown)) hide()
    }, { passive: true, capture: true });
    window.addEventListener('keydown', e => {
        byKey = e.key === 'Tab';
        // The first Escape is for the words alone. The next one closes a window or leaves a field.
        if (e.key === 'Escape' && !tip.hidden) {
            e.preventDefault();
            e.stopImmediatePropagation();
            hide()
        } else if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) hide()
    }, true);

    // A button that switches itself off loses the focus without a word, so this is also called at the next focus.
    function undescribe() {
        described?.removeAttribute('aria-describedby');
        described = null
    }
    document.addEventListener('focusin', e => {
        undescribe();
        const found = find(e.target);
        if (!found) return;
        titleOf(found.control);
        if (!found.control.getAttribute('aria-describedby')) {
            home(found.control).append(note);
            note.textContent = found.text;
            described = found.control;
            described.setAttribute('aria-describedby', 'tipNote')
        }
        if (byKey) show(found)
    });
    document.addEventListener('focusout', () => {
        undescribe();
        hide()
    });

    /* What is this? */
    // A clear sheet over the page takes the taps, and the keys are held back, so nothing can change. The page still scrolls.
    const over = document.createElement('div'),
        box = document.createElement('div'),
        words = document.createElement('p'),
        done = document.createElement('button'),
        START = 'Tap or point at anything to read what it does. Nothing changes until you press Done.';
    let explaining = false,
        marked = null, // outlined on the page
        asked = null; // whose words are shown
    over.id = 'explainOver';
    box.id = 'explainBox';
    words.id = 'explainText';
    done.id = 'explainDone';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'What is this?');
    words.setAttribute('role', 'status');
    done.textContent = 'Done';
    box.append(words, done);
    over.hidden = box.hidden = true;
    document.body.append(over, box);

    function mark(e) {
        marked?.classList.remove('explained');
        marked = e;
        marked?.classList.add('explained')
    }
    function look({ clientX, clientY }) {
        over.hidden = true;
        const under = document.elementFromPoint(clientX, clientY);
        over.hidden = false;
        tell(find(under))
    }
    function tell(found) {
        if (found && found.control === asked) return;
        asked = found?.control ?? null;
        mark(found?.place ?? null);
        words.textContent = found?.text ?? 'Nothing to explain here. Try a button, a slider or a picture.';
    }
    function explain(on) {
        explaining = on;
        over.hidden = box.hidden = !on;
        hide();
        mark(null);
        asked = null;
        words.textContent = START;
        box.classList.remove('above');
        if (on) return done.focus();
        // On a narrow page the button is in a menu that has closed again.
        const from = $('explain');
        (from.getClientRects().length ? from : $('menuOpen') ?? from).focus()
    }
    over.onclick = e => {
        look(e);
        // The words keep clear of what was tapped. They stay put while a mouse only moves, or it could never reach Done.
        box.classList.toggle('above', e.clientY > innerHeight * .55);
        // The menu may open, so that what is in it can be tapped next. It closes at every click, so this comes after.
        if (asked?.id === 'menuOpen') setTimeout(showMenu, 0, true)
    };
    // The focus stays on Done.
    over.onmousedown = e => e.preventDefault();
    over.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse') look(e)
    });
    done.onclick = () => explain(false);
    $('explain').onclick = () => explain(true);
    window.addEventListener('keydown', e => {
        if (!explaining) return;
        const inside = box.contains(e.target);
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            return explain(false)
        }
        if (['Tab', 'Shift'].includes(e.key) || inside && ['Enter', ' '].includes(e.key)) return;
        e.stopImmediatePropagation();
        // The browser keeps its own keys, such as zoom.
        if (!inside && !e.ctrlKey && !e.metaKey) e.preventDefault()
    }, true);
    // A control reached with the Tab key explains itself.
    document.addEventListener('focusin', e => {
        if (explaining && !box.contains(e.target)) tell(find(e.target))
    });
    // Screen readers press a control without a pointer, past the sheet.
    window.addEventListener('click', e => {
        if (!explaining || e.target === over || box.contains(e.target)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        tell(find(e.target))
    }, true)
})();
