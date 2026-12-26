'use strict';
// The user study kit: takes one participant at a time through the tasks and keeps one row for each task.
const KIT = 'ss-kit',
    KIT_DESIGNS = { 'As in the paper': 'paper', 'Compare three presentations': 'three', 'Sound only': 'sound' },
    KIT_LOADS = ['After the domain task', 'After every task', 'Never'],
    KIT_SETUP = ['kitSeed', 'kitDesign', 'kitLoad', 'kitSpeed', 'kitPlace'],
    KIT_SCALES = Object.keys(SS.TLX),
    KIT_COLUMNS = ['kit_version', 'date', 'study_seed', 'design', 'participant', 'sequence_experience', 'music_training', 'trial', 'task', 'presentation', 'position_shown', 'columns_per_second', 'stimulus', 'stimulus_seed', 'targets', 'answers', 'regions_found', 'regions_total', 'agreement', 'seconds', 'plays', 'jumps', 'sound_helped', 'best', 'worst', ...KIT_SCALES.map(k => 'tlx_' + k), ...KIT_SCALES.map(k => 'weight_' + k), 'tlx_raw', 'tlx_weighted'];

$('p25').insertAdjacentHTML('beforeend', card('User study kit', '<p>For researchers who want to test with people. Each participant does a short practice, then looks for a repeat in one protein (mapping I) and for three domains in an alignment (mapping V). They say what helped and rate the workload with NASA TLX. The tasks follow <a href="https://doi.org/10.1186/s12859-021-04362-7" target="_blank" rel="noopener">Martin, Meagher and Barker (2021)</a>, with made-up sequences in place of real proteins.</p><div class="fields"><label>Participant number<input id="kitPerson" type="number" min="1" max="9999" value="1"></label><label>Design<select id="kitDesign">' + opts(Object.keys(KIT_DESIGNS)) + '</select></label><label>Workload questions<select id="kitLoad">' + opts(KIT_LOADS) + '</select></label><label>Columns per second<input id="kitSpeed" type="number" min="1" max="10" step="0.5" value="5"></label><label>Study seed<input id="kitSeed" type="number" min="1" max="99999" value="2021"></label></div><div class="row compact"><label><input type="checkbox" id="kitPlace" checked> Show the position and let people jump</label></div><p id="kitNote" class="hint"></p><div class="row"><button class="primary" id="kitStart">Start participant</button>' + button('kitCsv', 'Results CSV') + button('kitMaterial', 'Material and answers') + button('kitClear', 'Clear results') + '</div><div id="kitResult"></div><details><summary>Before you run a study</summary><ul><li>Get approval from your ethics committee and written consent. The box each participant ticks here does not replace that.</li><li>Use numbers, not names. Comments are free text, so check them for personal details. Whether someone has low vision or hearing loss is health data. The kit does not ask for it.</li><li>Keep the seed and the design the same for everyone. The seed decides the sequences, and the participant number decides the order.</li><li>Comparing three presentations is balanced after 36 people. Six people already use every order once. Decide how many people you need before you start.</li><li>The original study found that all five people said mapping V did not help them find domains. Do not expect it to work better because it is in an app. That is what the study is for.</li></ul></details>'));
document.body.insertAdjacentHTML('beforeend', '<dialog id="kitBox" aria-labelledby="kxTitle"><div class="row"><span class="badge" id="kitStep"></span><button class="push" id="kitEnd">End session</button></div><div id="kitBody"></div></dialog>');

let kitLog = [],
    // The results that were cleared, so that another tab does not bring them back.
    kitGone = new Set,
    kit = null,
    kitBus = null,
    kitTimer = null;

/* results and setup, kept apart from the visitor's own work so that opening an example cannot lose them */
const isKitRow = r => !!r && typeof r === 'object' && Object.keys(r).length === KIT_COLUMNS.length && KIT_COLUMNS.every(k => typeof r[k] === 'number' || typeof r[k] === 'string' && r[k].length <= 2000);

const kitState = () => JSON.stringify({ log: kitLog, setup: Object.fromEntries(KIT_SETUP.map(id => [id, $(id).type === 'checkbox' ? $(id).checked : val(id)])), person: val('kitPerson'), gone: kitGone.size ? [...kitGone] : undefined }),
    KIT_FRESH = kitState();

// A short fingerprint of one result. It tells a cleared one apart without keeping anything of what it said.
function kitMark(row) {
    let a = 0xdeadbeef,
        b = 0x41c6ce57;
    for (const c of JSON.stringify(row)) {
        a = Math.imul(a ^ c.codePointAt(0), 2654435761);
        b = Math.imul(b ^ c.codePointAt(0), 1597334677)
    }
    return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}
const goneIn = saved => (Array.isArray(saved?.gone) ? saved.gone : []).filter(x => typeof x === 'string' && x.length <= 15),
    keptForLater = () => stored('localStorage', KEEP) !== null;
// What other tabs have kept in the browser since. Their results join the ones here, and what was cleared in any
// tab is cleared in all. A result that no other tab has seen is not among those, so it stays.
function joinKept() {
    try {
        const kept = JSON.parse(stored('localStorage', KIT));
        if (!kept) return;
        const before = kitLog.length,
            here = new Set(kitLog.map(kitMark)),
            more = (Array.isArray(kept.log) ? kept.log : []).filter(r => isKitRow(r) && !here.has(kitMark(r)));
        for (const x of goneIn(kept)) kitGone.add(x);
        kitLog = [...more, ...kitLog].filter(r => !kitGone.has(kitMark(r)));
        if (more.length || kitLog.length !== before) showKit()
    } catch {}
}
// Nothing is stored until the kit has been used.
function saveKit() {
    // Another tab may have ticked or unticked the box since.
    const later = keptForLater();
    if (later) joinKept();
    const text = kitState(),
        write = area => {
            const problem = storage(area, s => text === KIT_FRESH ? s.removeItem(KIT) : void s.setItem(KIT, text));
            // With no results here, an older copy can only hold cleared ones.
            if (problem && !kitLog.length) storage(area, s => s.removeItem(KIT));
            return problem
        };
    let problem = write('sessionStorage');
    if (later) problem ||= write('localStorage');
    else storage('localStorage', s => s.removeItem(KIT));
    $('kitNote').textContent = problem ? 'This browser could not keep the results. Save them after each participant.' : later ? 'Results stay in this browser until you clear them.' : 'Results stay in this tab only. Save them before you close it.'
}

function loadKit() {
    const text = stored('sessionStorage', KIT) ?? stored('localStorage', KIT);
    try {
        const saved = JSON.parse(text);
        if (!saved) return;
        kitLog = Array.isArray(saved.log) ? saved.log.filter(isKitRow) : [];
        kitGone = new Set(goneIn(saved));
        for (const id of KIT_SETUP)
            if (saved.setup?.[id] != null) putControl($(id), saved.setup[id]);
        putControl($('kitPerson'), saved.person)
    } catch {
        kitLog = []
    }
}
const kitMean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;

function showKit() {
    const groups = Map.groupBy(kitLog, r => r.task + ', ' + r.presentation);
    $('kitResult').innerHTML = kitLog.length ? table(['Task', 'People', 'Regions found', 'Agreement', 'Mean time', 'Sound helped', 'Workload'], [...groups].map(([name, list]) => {
        const asked = list.filter(r => r.sound_helped),
            load = kitMean(list.filter(r => r.tlx_weighted !== '').map(r => r.tlx_weighted));
        return [name, new Set(list.map(r => r.participant)).size, list.reduce((s, r) => s + r.regions_found, 0) + ' of ' + list.reduce((s, r) => s + r.regions_total, 0), pct(kitMean(list.map(r => r.agreement))), kitMean(list.map(r => r.seconds)).toFixed(0) + ' s', asked.length ? asked.filter(r => r.sound_helped === 'Yes').length + ' of ' + asked.length : 'Not asked', load === null ? 'Not asked' : load.toFixed(1)]
    })) : '<p>No results yet.</p>'
}

/* sound */
function kitStop() {
    clearInterval(kitTimer);
    kitTimer = null;
    kitBus?.vol.disconnect();
    kitBus = null;
    if ($('kxPlay')) $('kxPlay').textContent = '▶︎ Play'
}

function kitNotes(i) {
    const { rows } = kit.stimulus;
    if (rows.length === 1) return [{ sound: 'Sine', p: gesNotes[GESletters.indexOf(rows[0][i])], v: .82 }];
    const tally = {};
    for (const r of rows)
        if (r[i] !== '-') tally[r[i]] = (tally[r[i]] || 0) + 1;
    return Object.entries(tally).map(([x, n]) => ({ sound: 'Saw', p: gesNotes[GESletters.indexOf(x)], v: .92 * n / rows.length }))
}

async function kitPlay() {
    if (kitTimer) return kitStop();
    const mine = kit;
    await audio();
    if (kit !== mine || kitTimer || !$('kxPlay')) return;
    const length = kit.stimulus.rows[0].length;
    if (!kit.place || kit.at >= length - 1) kit.at = 0;
    kit.plays++;
    $('kxPlay').textContent = '■ Stop';
    // The plain path, without effects or the visitor's audio filter.
    const o = kitBus = routing(ctx, true, true);
    o.hp.frequency.value = 0;
    o.lp.frequency.value = ctx.sampleRate / 2;
    const begin = ctx.currentTime + .09 - kit.at / kit.speed;
    let next = kit.at;
    kitTimer = setInterval(() => {
        const now = (ctx.currentTime - begin) * kit.speed;
        for (; next < length && next < now + kit.speed * .2; next++)
            for (const e of kitNotes(next)) sound(o, { ...e, l: .76 / kit.speed, pan: 0 }, Math.max(ctx.currentTime, begin + next / kit.speed));
        if (now >= length + .5) {
            kit.at = length - 1;
            kitWhere();
            return kitStop()
        }
        const at = clamp(Math.floor(now), 0, length - 1);
        if (at !== kit.at) {
            kit.at = at;
            kitWhere()
        }
    }, 40)
}

/* letters and position */
const kitWidth = () => innerWidth < 700 ? 25 : 60;

function kitLetters(shown = []) {
    const { rows } = kit.stimulus,
        length = rows[0].length,
        width = kitWidth(),
        inside = i => shown.some(([a, b]) => i >= a && i <= b);
    let html = '';
    for (let from = 0; from < length; from += width) {
        const to = Math.min(length, from + width);
        html += '<pre class="kitLetters">' + String(from + 1).padEnd(6) + (to - from > 12 ? String(to).padStart(to - from) : '') + '\n' + rows.map((r, k) => {
            let line = (rows.length > 1 ? 'Row ' + (k + 1) : '').padEnd(6);
            for (let i = from; i < to; i++) line += inside(i) ? (i === from || !inside(i - 1) ? '<mark>' : '') + r[i] + (i === to - 1 || !inside(i + 1) ? '</mark>' : '') : r[i];
            return line
        }).join('\n') + '\n<span class="kitMark" aria-hidden="true"> </span></pre>'
    }
    return '<div class="kitBlocks">' + html + '</div>'
}

function kitWhere() {
    if (!kit.place || !$('kxPlace')) return;
    $('kxPlace').value = kit.at + 1;
    $('kxWhere').textContent = 'Column ' + (kit.at + 1) + ' of ' + kit.stimulus.rows[0].length;
    const width = kitWidth();
    Array.from($('kitBody').querySelectorAll('.kitMark')).forEach((m, k) => m.textContent = k === Math.floor(kit.at / width) ? ' '.repeat(6 + kit.at % width) + '▲' : ' ')
}

/* pages */
function kitPage(step, title, html) {
    kitStop();
    $('kitStep').textContent = step;
    $('kitBody').innerHTML = '<h2 id="kxTitle" tabindex="-1">' + title + '</h2>' + html + '<p id="kxError" class="kitError" role="alert"></p>';
    $('kitBox').scrollTop = 0;
    $('kxTitle').focus()
}

function kitRefuse(text, id) {
    $('kxError').textContent = text;
    if (id) $(id).focus()
}
const kitChoice = (id, title, list) => '<label>' + title + ' <select id="' + id + '"><option value="">Choose</option>' + opts(list) + '</select></label>';

function kitWelcome() {
    kitPage('Participant ' + kit.person, 'Welcome', '<p>You will look for patterns in protein sequences. There is one short practice and ' + kit.plan.length + ' tasks. We are testing the display, not you. You can stop at any time with End session.</p><div class="fields">' + kitChoice('kxSequences', 'Your experience with protein or DNA sequences', ['None', 'Student', 'Use them at work', 'Doctorate or beyond']) + kitChoice('kxMusic', 'Your musical training', ['None', 'Some lessons', 'Two years or more']) + '</div><div class="row"><label><input type="checkbox" id="kxConsent"> I agree to take part, and to my answers being used in this study</label></div><div class="row"><button class="primary" id="kxNext">Continue</button></div>');
    $('kxNext').onclick = () => {
        if (!$('kxConsent').checked) return kitRefuse('Please tick the box to agree, or press End session.', 'kxConsent');
        kit.sequences = val('kxSequences');
        kit.music = val('kxMusic');
        kitReady()
    }
}

function kitReady() {
    const practice = kit.i < 0,
        trial = kit.trial = practice ? { task: 'Repeat', presentation: kit.plan[0].presentation === 'Sound only' ? 'Sound only' : 'Sound and letters' } : kit.plan[kit.i],
        { task, presentation } = trial,
        heard = presentation !== 'Letters only',
        seen = presentation !== 'Sound only';
    kit.seed = practice ? 7 : SS.studySeed(kit.study, task, trial.stimulus);
    kit.stimulus = SS.studyStimulus(task, kit.seed, practice ? 90 : 253);
    // Without letters, people need the position to be able to answer at all.
    kit.place = kit.showPlace || !seen;
    kitPage(practice ? 'Practice' : 'Task ' + (kit.i + 1) + ' of ' + kit.plan.length, task === 'Repeat' ? 'Find the repeat' : 'Find three domains',
        '<p>' + (task === 'Repeat' ? 'You will get one protein of ' + kit.stimulus.rows[0].length + ' amino acids. Somewhere in it a short motif, of fewer than 20 letters, is repeated four times in a row. Find where the four copies begin and end.' : 'You will get five aligned proteins. They share three conserved domains, each shorter than 50 letters. Find where each domain begins and ends.') + '</p><p>' +
        (heard ? task === 'Repeat' ? 'Each amino acid has its own pitch, so a repeat sounds like a tune that comes back. ' : 'All five play together. Where they agree you hear one loud note. Where they differ you hear several quieter ones. Gaps are silent. ' : '') + (seen ? heard ? 'You can also read the letters.' : 'This time there is no sound. Read the letters.' : 'This time there are no letters. Listen, and use the column number.') +
        '</p><p>The clock starts when you press Begin.' + (practice ? ' This practice does not count.' : '') + '</p><div class="row"><button class="primary" id="kxBegin">Begin</button></div>');
    $('kxBegin').onclick = kitTask
}

function kitTask() {
    const { task, presentation } = kit.trial,
        heard = presentation !== 'Letters only',
        length = kit.stimulus.rows[0].length,
        many = kit.stimulus.targets.length,
        here = heard && kit.place;
    Object.assign(kit, { at: 0, plays: 0, jumps: 0 });
    kitPage($('kitStep').textContent, task === 'Repeat' ? 'Where is the repeat?' : 'Where are the three domains?',
        (heard ? '<div class="row"><button class="primary" id="kxPlay">▶︎ Play</button>' + (kit.place ? '<label class="grow">Position <input id="kxPlace" type="range" min="1" max="' + length + '" value="1"></label><span id="kxWhere"></span>' : '') + '</div>' : '') +
        (presentation === 'Sound only' ? '' : kitLetters()) +
        Array.from({ length: many }, (_, i) => '<div class="row compact" role="group" aria-label="' + (many > 1 ? 'Domain ' + (i + 1) : 'Repeat') + '"><strong>' + (many > 1 ? 'Domain ' + (i + 1) : 'Repeat') + '</strong>' + [['From', 'First column'], ['To', 'Last column']].map(([k, name]) => '<label>' + name + ' <input id="kx' + k + i + '" type="number" min="1" max="' + length + '"></label>' + (here ? '<button id="kxSet' + k + i + '" aria-label="' + name + ' is the current position">Use position</button>' : '')).join('') + '</div>').join('') +
        '<div class="row"><button class="primary" id="kxSubmit">Submit answer</button><button id="kxNone">I could not find ' + (many > 1 ? 'any' : 'it') + '</button></div>');
    if (heard) $('kxPlay').onclick = () => kitPlay().catch(e => kitRefuse(e.message));
    if (here) {
        kitWhere();
        $('kxPlace').oninput = () => {
            kitStop();
            kit.at = num('kxPlace') - 1;
            kitWhere()
        };
        $('kxPlace').onchange = () => kit.jumps++;
        for (let i = 0; i < many; i++)
            for (const k of ['From', 'To']) $('kxSet' + k + i).onclick = () => $('kx' + k + i).value = kit.at + 1
    }
    kit.begun = performance.now();
    const answer = list => {
        kit.seconds = +((performance.now() - kit.begun) / 1000).toFixed(1);
        kit.answers = list;
        kitReveal()
    };
    $('kxNone').onclick = () => answer([]);
    $('kxSubmit').onclick = () => {
        const list = [];
        for (let i = 0; i < many; i++) {
            const [a, b] = [val('kxFrom' + i), val('kxTo' + i)];
            if (a === '' && b === '') continue;
            if (a === '' || b === '') return kitRefuse('Give both the first and the last column, or leave both empty.', 'kx' + (a === '' ? 'From' : 'To') + i);
            if (![+a, +b].every(x => Number.isInteger(x) && x >= 1 && x <= length)) return kitRefuse('Columns run from 1 to ' + length + '.', 'kxFrom' + i);
            if (+a > +b) return kitRefuse('The first column comes after the last one.', 'kxFrom' + i);
            list.push([a - 1, b - 1])
        }
        if (!list.length) return kitRefuse('Enter the columns, or press I could not find ' + (many > 1 ? 'any' : 'it') + '.', 'kxFrom0');
        answer(list)
    }
}
const kitText = list => list.map(([a, b]) => a + 1 + '-' + (b + 1)).join(';');

function kitReveal() {
    const { targets } = kit.stimulus,
        practice = kit.i < 0,
        heard = kit.trial.presentation !== 'Letters only',
        score = kit.score = SS.scoreRegions(targets, kit.answers);
    kitPage($('kitStep').textContent, 'The answer', '<p>' + (targets.length > 1 ? 'The domains are at columns ' : 'The repeat is at columns ') + targets.map(([a, b]) => a + 1 + ' to ' + (b + 1)).join(', ') + '. You found ' + score.found + ' of ' + targets.length + '.</p>' + kitLetters(targets) +
        (practice ? '' : '<div class="fields">' + (heard ? kitChoice('kxHelped', 'Did the sound help you find ' + (targets.length > 1 ? 'them' : 'it') + '?', ['Yes', 'No']) : '') + '<label>What was the best thing about ' + (heard ? 'the sound' : 'this way of showing it') + '?<textarea id="kxBest" rows="2" maxlength="500"></textarea></label><label>What was the worst thing?<textarea id="kxWorst" rows="2" maxlength="500"></textarea></label></div>') +
        '<div class="row"><button class="primary" id="kxNext">Continue</button></div>');
    $('kxNext').onclick = () => {
        if (practice) {
            kit.i++;
            return kitReady()
        }
        if (heard && !val('kxHelped')) return kitRefuse('Please say whether the sound helped.', 'kxHelped');
        Object.assign(kit, { helped: heard ? val('kxHelped') : '', best: val('kxBest'), worst: val('kxWorst') });
        if (kit.load === KIT_LOADS[1] || kit.load === KIT_LOADS[0] && kit.trial.task === 'Domains') kitWorkload();
        else kitRecord()
    }
}

function kitWorkload() {
    const rated = {};
    kitPage($('kitStep').textContent, 'How demanding was that task?', '<p>Move each slider to rate the task you just did.</p>' + KIT_SCALES.map(k => {
        const [name, question, low, high] = SS.TLX[k];
        return '<div class="kitScale"><label for="kx' + k + '"><strong>' + name + '.</strong> ' + question + '</label><div class="row compact"><span>' + low + '</span><input id="kx' + k + '" type="range" min="0" max="100" step="5" value="50" aria-valuetext="Not rated yet"><span>' + high + '</span><output id="kxOut' + k + '">Not rated</output></div></div>'
    }).join('') + '<h3>Which mattered more?</h3><p>For each pair, choose the one that added more to the workload of this task.</p><div class="fields">' + SS.TLX_PAIRS.map(([a, b], i) => '<label>' + SS.TLX[a][0] + ' or ' + SS.TLX[b][0].toLowerCase() + '?<select id="kxPair' + i + '"><option value="">Choose</option><option value="' + a + '">' + SS.TLX[a][0] + '</option><option value="' + b + '">' + SS.TLX[b][0] + '</option></select></label>').join('') + '</div><div class="row"><button class="primary" id="kxNext">Continue</button></div>');
    for (const k of KIT_SCALES) $('kx' + k).oninput = () => {
        rated[k] = num('kx' + k);
        $('kxOut' + k).textContent = rated[k];
        $('kx' + k).setAttribute('aria-valuetext', rated[k] + ' of 100')
    };
    $('kxNext').onclick = () => {
        const missing = KIT_SCALES.find(k => rated[k] === undefined);
        if (missing) return kitRefuse('Please rate ' + SS.TLX[missing][0].toLowerCase() + '. Move the slider even if the middle is right, then move it back.', 'kx' + missing);
        const choices = SS.TLX_PAIRS.map((_, i) => val('kxPair' + i)),
            open = choices.indexOf('');
        if (open >= 0) return kitRefuse('Please choose one in every pair. ' + choices.filter(c => !c).length + ' left.', 'kxPair' + open);
        kitRecord(rated, SS.tlx(rated, choices))
    }
}

function kitRecord(rated = {}, load = null) {
    const { trial, stimulus, score } = kit,
        row = {
            kit_version: 1, date: new Date().toISOString(), study_seed: kit.study, design: kit.design, participant: kit.person,
            sequence_experience: kit.sequences, music_training: kit.music, trial: kit.i + 1, task: trial.task, presentation: trial.presentation,
            position_shown: kit.place && trial.presentation !== 'Letters only' ? 'Yes' : 'No', columns_per_second: kit.speed, stimulus: trial.stimulus + 1, stimulus_seed: kit.seed,
            targets: kitText(stimulus.targets), answers: kitText(kit.answers), regions_found: score.found, regions_total: stimulus.targets.length, agreement: +score.agreement.toFixed(3),
            seconds: kit.seconds, plays: kit.plays, jumps: kit.jumps, sound_helped: kit.helped, best: kit.best, worst: kit.worst
        };
    for (const k of KIT_SCALES) {
        row['tlx_' + k] = rated[k] ?? '';
        row['weight_' + k] = load?.weights[k] ?? ''
    }
    row.tlx_raw = load ? +load.raw.toFixed(2) : '';
    row.tlx_weighted = load ? +load.weighted.toFixed(2) : '';
    kitLog.push(row);
    saveKit();
    kit.i++;
    if (kit.i < kit.plan.length) return kitReady();
    kitPage('Participant ' + kit.person, 'Thank you', '<p>That was the last task. Your answers are saved. Please tell the researcher that you are done.</p><div class="row"><button class="primary" id="kxNext">Close</button></div>');
    kit.done = true;
    kitNextPerson();
    $('kxNext').onclick = () => $('kitBox').close()
}

function kitNextPerson() {
    $('kitPerson').value = kitLog.reduce((m, r) => Math.max(m, r.participant), 0) + 1;
    saveKit();
    showKit()
}

$('kitStart').onclick = () => {
    // Another tab may have used this number since.
    if (keptForLater()) saveKit();
    const person = Math.floor(num('kitPerson')),
        design = val('kitDesign'),
        plan = person >= 1 && SS.studyPlan(KIT_DESIGNS[design], person);
    if (!plan) return tell('Give the participant a number from 1.');
    if (kitLog.some(r => r.participant === person)) return tell('Participant ' + person + ' already has results. Choose another number.');
    if (num('volume') === 0) return tell('Raise the volume before starting.');
    silence();
    kit = { person, design, plan, i: -1, study: clamp(Math.floor(num('kitSeed')) || 1, 1, 99999), load: val('kitLoad'), speed: clamp(num('kitSpeed') || 5, 1, 10), showPlace: $('kitPlace').checked };
    $('kitBox').showModal();
    kitWelcome()
};
const kitLeave = () => {
    if (kit?.done || confirm('End this session? Finished tasks are kept. The current one is not.')) $('kitBox').close()
};
$('kitEnd').onclick = kitLeave;
$('kitBox').oncancel = e => {
    e.preventDefault();
    kitLeave()
};
// The Studio's own keys must not act behind the study.
$('kitBox').onkeydown = e => e.stopPropagation();
$('kitBox').onclose = () => {
    kitStop();
    if (kit && kitLog.some(r => r.participant === kit.person)) kitNextPerson();
    kit = null
};
$('kitCsv').onclick = () => kitLog.length ? csv('user-study', KIT_COLUMNS, kitLog.map(r => KIT_COLUMNS.map(k => r[k]))) : tell('There are no results yet.');
$('kitMaterial').onclick = () => {
    const seed = clamp(Math.floor(num('kitSeed')) || 1, 1, 99999),
        sets = KIT_DESIGNS[val('kitDesign')] === 'three' ? 3 : 1;
    download('user-study-material.fasta', ['Repeat', 'Domains'].flatMap(task => Array.from({ length: sets }, (_, k) => {
        const s = SS.studySeed(seed, task, k),
            { rows, targets } = SS.studyStimulus(task, s);
        return rows.map((r, j) => '>' + task + '-' + (k + 1) + (rows.length > 1 ? '-' + (j + 1) : '') + ' seed ' + s + ' target ' + kitText(targets) + '\n' + r)
    }).flat()).join('\n') + '\n')
};
$('kitClear').onclick = () => {
    if (keptForLater()) saveKit();
    if (!kitLog.length || !confirm('Clear the results of all participants? This cannot be undone.')) return;
    for (const r of kitLog) kitGone.add(kitMark(r));
    kitLog = [];
    kitNextPerson()
};
for (const id of ['kitPerson', ...KIT_SETUP]) $(id).onchange = saveKit;
$('keepWork').addEventListener('change', saveKit);
loadKit();
saveKit();
showKit();
