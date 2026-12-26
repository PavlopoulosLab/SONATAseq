'use strict';
// The Annotations panel: known domains, sites and disease variants from UniProt, and predicted effects from AlphaMissense.
pages.push('Annotations');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 12">Annotations</button>');
tabButtons.push(Array.from($('tabs').children).at(-1));
$('panes').insertAdjacentHTML('beforeend', '<div id="p12" hidden></div>');
PANELS.push(['M4 5h12M4 5v4h5V5M12 5v4h4V5M4 14h.01M8 14h3M14 14h2', 'See and hear the known sites, domains and disease variants of a protein.']);
tabButtons[12].insertAdjacentHTML('afterbegin', panelIcon(12));
$('p12').innerHTML = card('What is known about this protein', '<p>Get the domains, active and binding sites, folds and disease variants that UniProt lists, and for human proteins the effects that AlphaMissense predicts. They are placed on the row with the same sequence.</p><div class="row compact"><button id="knownGet" class="primary">Get annotations</button><label>of <input id="knownIds" type="text" autocomplete="off" spellcheck="false" maxlength="200" aria-describedby="knownHint"></label></div><p class="hint" id="knownHint">UniProt accessions such as P68871. Leave empty to use the ones in the row names. Only the accessions are sent, to rest.uniprot.org and alphafold.ebi.ac.uk.</p><p id="knownMsg" role="status"></p>') +
    '<div id="knownHas" hidden>' +
    card('The whole protein', '<div class="row compact"><label>Show <select id="knownOf"></select></label></div><canvas id="knownAll" height="120" role="img" aria-label="Domains, sites, folds and variants along the protein"></canvas><p id="knownKey"></p>') +
    card('Hear the biology', '<div class="row"><button id="hearSites">Hear the sites</button><button id="hearHarm">Hear predicted harm</button><button id="hearFold">Hear the fold as rhythm</button></div>' + fields(field('markAt', 'A bell rings at', MARK_KINDS, 0, 'Sites ring lower than disease variants.'), field('domainLoud', 'Letters in domains', ['Same as others', 'Louder'], 0, 'Letters outside domains become quieter.'), field('effectRough', 'Roughness follows', EFFECT_KINDS, 0, 'Human proteins only. The more harm is predicted, the rougher.'), field('foldRhythm', 'Rhythm follows', ['Nothing', 'Helix, strand and loop'], 0, 'Helices are short, strands loud, and loops long and quiet.')) + '<p id="knownWorks"></p>') +
    card('Known disease variants', '<p>Listed by UniProt with a named disease. Press Hear to compare the protein with a copy that carries the change. This is not medical advice.</p><div id="knownVariants" class="scroll"></div>') +
    card('Domains and sites', '<div id="knownFeatures" class="scroll"></div><div class="row">' + button('knownCsv', 'Annotations CSV') + '</div><details><summary>Where this comes from, and its limits</summary><p>Domains, sites, folds and variants come from <a target="_blank" rel="noopener" href="https://www.uniprot.org">UniProt</a> (CC BY 4.0). A letter without an annotation is not proof that nothing happens there. A variant is listed when the entry names it with a disease and does not call that uncertain or benign. Most known variants of a protein are therefore not shown.</p><p>Predicted effects come from AlphaMissense (<a target="_blank" rel="noopener" href="https://doi.org/10.1126/science.adg7492">Cheng and others, 2023</a>), as published with the AlphaFold Database. They run from 0 to 1. Below 0.34 is called likely benign and above 0.564 likely pathogenic. They are predictions and can be wrong: the change that causes sickle cell disease, E7V in beta globin, scores only 0.22, because it does not break the protein but makes copies of it stick together.</p><p>The rhythm of the fold is adapted from Yu and Buehler (<a target="_blank" rel="noopener" href="https://doi.org/10.1063/1.5133026">2020</a>). Lengths and loudness are theirs, but each letter keeps the same time. A letter with no fold listed is played as a loop, even if its structure is simply not known.</p><p>Positions count from the first letter of the UniProt sequence. Older papers leave out the first methionine, so they call the same change E6V. A row is matched when at least 95% of the letters agree.</p></details>') + '</div>';

const LANE_NAMES = ['Domains', 'Sites', 'Fold', 'Disease', 'Predicted'],
    KNOWN_FIELDS = 'accession,id,protein_name,organism_name,sequence,cc_disease,ft_domain,ft_repeat,ft_zn_fing,ft_dna_bind,ft_motif,ft_region,ft_act_site,ft_binding,ft_site,ft_disulfid,ft_mod_res,ft_carbohyd,ft_lipid,ft_crosslnk,ft_signal,ft_transit,ft_propep,ft_transmem,ft_intramem,ft_helix,ft_strand,ft_turn,ft_variant';

/* loading */
// Gives every row the entry that fits it. Replies: [{ entry, effects }], effects as the CSV text or null.
function addKnown(replies) {
    const problems = [];
    let found = 0;
    const next = rows.map((_, j) => known[j] ?? null);
    for (const { entry, effects } of replies) {
        try {
            const read = SS.readUniprot(entry);
            let table = null;
            try {
                table = effects ? SS.readMissense(effects, read.seq) : null
            } catch (e) {
                problems.push('Predicted effects of ' + read.accession + ' were left out: ' + e.message + '.')
            }
            const fits = rows.map(r => kind === 'Protein' ? SS.fitKnown(read, table, r.seq) : null);
            if (!fits.some(Boolean)) problems.push('No row here is the protein ' + read.accession + '. At least 95% of the letters must agree.');
            fits.forEach((fit, j) => {
                // Close relatives can pass for each other, so the row that carries the accession keeps its own.
                if (!fit || next[j] && next[j] !== known[j] && !rows[j].name.includes(read.accession)) return;
                next[j] = fit;
                found++
            })
        } catch (e) {
            problems.push(e.message + '.')
        }
    }
    if (found) {
        known = next;
        fillKnownRows();
        refresh()
    }
    $('knownMsg').textContent = (found ? 'Annotations for ' + known.filter(Boolean).length + ' of ' + rows.length + ' rows. ' : '') + problems.join(' ');
    showKnown();
    return found
}

function knownCodes(text) {
    const codes = [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    if (!codes.length) throw Error('No row name holds a UniProt accession. Enter one, such as P68871.');
    if (codes.length > MAX_CODES) throw Error('Enter up to ' + MAX_CODES + ' accessions at a time.');
    for (const c of codes)
        if (!/^([OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d([A-Z][A-Z0-9]{2}\d){1,2})$/.test(c)) throw Error(c.slice(0, 20) + ' is not a UniProt accession.');
    return codes
}
async function getKnown(code) {
    const entry = await request('https://rest.uniprot.org/uniprotkb/' + code + '.json?fields=' + KNOWN_FIELDS, 'json');
    let effects = null;
    // Predictions exist for human proteins only, and not for all of them.
    if (entry.organism?.taxonId === 9606) effects = await request('https://alphafold.ebi.ac.uk/files/AF-' + code + '-F1-aa-substitutions.csv', 'text').catch(() => null);
    return { entry, effects }
}
$('knownGet').onclick = async () => {
    const asked = rows;
    try {
        if (kind !== 'Protein') throw Error('Annotations are for proteins. Load a protein first.');
        const codes = knownCodes(val('knownIds') || rowAccessions().join(' '));
        $('knownGet').disabled = true;
        $('knownMsg').textContent = 'Requesting ' + codes.join(', ') + '…';
        const got = await Promise.allSettled(codes.map(getKnown)),
            failed = got.flatMap((g, k) => g.status === 'rejected' ? [codes[k] + ' (' + g.reason.message + ')'] : []);
        if (rows !== asked) return $('knownMsg').textContent = 'The sequences changed, so these annotations were not used.';
        const replies = got.filter(g => g.value).map(g => g.value);
        $('knownMsg').textContent = '';
        if (replies.length) addKnown(replies);
        if (failed.length) $('knownMsg').textContent += ' Could not get ' + failed.join(', ') + '.'
    } catch (e) {
        $('knownMsg').textContent = e.message
    } finally {
        $('knownGet').disabled = false
    }
};
$('knownIds').onkeydown = e => {
    if (e.key === 'Enter') $('knownGet').click()
};

function fillKnownRows() {
    const was = val('knownOf');
    $('knownOf').replaceChildren(...rows.flatMap((r, j) => known[j] ? [new Option(j + 1 + ' ' + r.name, j)] : []));
    if (known[was]) $('knownOf').value = was
}
const loadBeforeKnown = load;
load = function(src, title) {
    const kept = known;
    known = [];
    try {
        loadBeforeKnown(src, title)
    } catch (e) {
        known = kept;
        throw e
    }
    $('knownMsg').textContent = '';
    showKnown()
};

/* sound */
function hearKnown(settings) {
    putSound({ mode: 'Direct', ...PLAIN });
    for (const [id, value] of Object.entries({ markAt: 'Nothing', domainLoud: 'Same as others', effectRough: 'Nothing', foldRhythm: 'Nothing', ...settings })) $(id).value = value;
    refresh()
}
$('hearSites').onclick = () => {
    hearKnown({ markAt: 'Both' });
    hearIt()
};
$('hearFold').onclick = () => {
    hearKnown({ foldRhythm: 'Helix, strand and loop' });
    hearIt()
};
$('hearHarm').onclick = () => {
    hearKnown({ effectRough: rows.length > 1 ? EFFECT_KINDS[1] : EFFECT_KINDS[2] });
    hearIt()
};

// The protein beside a copy with one change, around the place of the change.
function hearVariant(n) {
    const r = knownRow(),
        entry = known[r],
        v = entry?.variants[n];
    if (!v) return;
    const letters = Array.from(rows[r].seq).filter(x => !gap(x)),
        changed = letters.with(v.at, v.to),
        name = rows[r].name.replace(/ \([A-Z]\d+[A-Z]\)$/, '').slice(0, 80),
        change = v.from + v.start + v.to;
    $('type').value = 'Protein';
    load('>' + name + '\n' + letters.join('') + '\n>' + name + ' (' + change + ')\n' + changed.join(''), entry.accession + ' and ' + change);
    // The copy keeps what is known about the rest of the protein.
    known = [entry, null];
    fillKnownRows();
    rows.forEach((x, j) => Object.assign(x, { sound: 'Piano', level: 80, octave: 0, pan: j ? 60 : -60, mute: false, solo: false }));
    mixer();
    $('from').value = Math.max(1, v.at - 9);
    $('to').value = Math.min(L, v.at + 11);
    hearKnown({ markAt: MARK_KINDS[2], effectRough: EFFECT_KINDS[1] });
    range();
    tell('Row 1 is on the left and ' + change + ' on the right.')
}
ACTIONS.hearVariant = n => {
    hearVariant(n);
    hearIt()
};

/* what it says */
const featureName = f => f.type + (f.text ? ', ' + f.text : '');
function knownText(i) {
    const here = knownAt(i);
    if (!here) return '';
    const letter = rows[knownRow()].seq[i],
        spot = knownMemo.entry.numbers[here.k],
        parts = [...new Set(here.features.map(featureName))];
    if (here.variants.length) parts.push('Known: ' + here.variants.map(v => v.from + v.start + v.to + ' in ' + v.disease).join(', '));
    const seen = new Set([letter]),
        guesses = rows.flatMap(r => {
            const x = r.seq[i],
                share = seen.has(x) ? null : predicted(x, i);
            seen.add(x);
            return share === null ? [] : [letter + spot + x + ' ' + share.toFixed(2) + ', ' + SS.effectClass(share)]
        }),
        mean = sensitivity(i);
    if (guesses.length) parts.push('Predicted: ' + guesses.join('; '));
    else if (mean !== null) parts.push('Predicted: an average change here scores ' + mean.toFixed(2));
    return parts.length ? letter + (spot ?? '') + '. ' + parts.join('. ') + '.' : ''
}

/* drawings */
const laneColor = name => ({ Domains: teal, Sites: amber, Fold: purple, Disease: pink })[name];
const LANE = 15;

// Which lanes hold anything, so that empty ones take no room.
function usedLanes(entry) {
    return LANE_NAMES.filter(n => n === 'Disease' ? entry.variants.length : n === 'Predicted' ? entry.effects : entry.features.some(f => f.lane === n))
}
// Draws the lanes for columns from..to, starting at x0 with z pixels per column.
function drawLanes(g, from, to, x0, z, labels) {
    const data = knownColumns(),
        lanes = usedLanes(data.entry);
    lanes.forEach((name, line) => {
        const y = line * LANE + 1;
        if (labels) text(g, name, 0, y + 11, P.label);
        for (let i = from; i < to; i++) {
            const here = knownAt(i),
                x = x0 + (i - from) * z,
                w = Math.max(1, z);
            if (!here) continue;
            if (name === 'Predicted') {
                const share = sensitivity(i);
                if (share !== null) rect(g, pink, x, y + 12 - 11 * share, w, 11 * share + .5);
                continue
            }
            if (name === 'Disease') {
                if (here.variants.length) rect(g, pink, x, y, Math.max(2, z - 1), 12);
                continue
            }
            const list = here.features.filter(f => f.lane === name);
            if (!list.length) continue;
            // Strands are drawn thin and helices full, so the two can be told apart without color.
            const thin = name === 'Fold' && list[0].type !== 'Helix' || name === 'Domains' && list.every(f => f.type === 'Region');
            rect(g, laneColor(name), x, thin ? y + 4 : y, name === 'Sites' ? Math.max(2, z - 1) : w + .4, thin ? 4 : 12)
        }
        if (z >= 1.5 && name === 'Domains')
            for (const f of data.entry.features) {
                if (f.lane !== name || f.type === 'Region' || !f.text) continue;
                const a = Math.max(from, data.letters.indexOf(f.from)),
                    room = (Math.min(to, data.letters.indexOf(f.to) + 1) - a) * z;
                if (room > f.text.length * 7 + 8) text(g, f.text, x0 + (a - from) * z + 4, y + 11, P.celltext)
            }
    });
    return lanes.length * LANE
}

function drawKnown() {
    const data = knownColumns();
    $('knownLanes').hidden = $('knownNow').hidden = !data;
    if (!data) return;
    const height = usedLanes(data.entry).length * LANE + 4;
    if (height > 4) {
        const [g] = surface('knownLanes', height);
        rect(g, P.column, left + (pos - first) * cell, 0, cell, height);
        drawLanes(g, first, viewEnd, left, cell, true)
    }
    $('knownNow').textContent = knownText(pos) || 'Nothing is listed for this column.';
    if (page === 12) drawKnownAll()
}
function drawKnownAll() {
    const data = knownColumns();
    if (!data) return;
    const lanes = usedLanes(data.entry),
        [g, w] = surface('knownAll', Math.max(20, lanes.length * LANE + 4)),
        x0 = Math.min(80, w * .2),
        z = (w - x0) / L;
    drawLanes(g, 0, L, x0, z, true);
    rect(g, P.cursor, x0 + (pos + .5) * z, 0, 2, lanes.length * LANE + 4)
}
$('knownAll').onclick = e => {
    const box = $('knownAll').getBoundingClientRect(),
        x0 = Math.min(80, box.width * .2),
        i = Math.floor((e.clientX - box.left - x0) / (box.width - x0) * L);
    if (i >= 0 && i < L) seek(i)
};

function showKnown() {
    const data = knownColumns();
    $('knownHas').hidden = !data;
    $('knownIds').placeholder = rowAccessions().join(', ') || 'P68871';
    if (!data) return;
    if (!known[val('knownOf')]) fillKnownRows();
    const { entry } = data,
        column = k => data.letters.indexOf(k),
        // The numbers of the first and last letter that the row really holds.
        stretch = ({ from, to }) => entry.numbers[from] + (to > from ? ' to ' + entry.numbers[to] : '');
    $('knownKey').textContent = 'Tall bars are helices, thin ones strands and turns. Thin bars among the domains are regions. The height under Predicted is the average predicted harm of a change.';
    $('knownVariants').innerHTML = entry.variants.length ? table(['Change', 'Disease', 'Note in UniProt', 'Predicted', 'Column', ''], entry.variants.slice(0, 300).map((v, n) => {
        const share = entry.effects?.[v.at]?.[SS.RESIDUES.indexOf(v.to)] ?? null;
        return [v.from + v.start + v.to, esc(v.disease), esc(v.text), share === null ? 'NA' : (share / 1000).toFixed(2) + ', ' + SS.effectClass(share / 1000), jumpLink(column(v.at)), '<button ' + act('hearVariant', n) + ' aria-label="Hear ' + v.from + v.start + v.to + '">Hear</button>']
    })) + (entry.variants.length > 300 ? '<p>First 300 of ' + entry.variants.length + '. The CSV holds all.</p>' : '') : '<p>UniProt names no variant of this protein with a disease.</p>';
    $('knownFeatures').innerHTML = table(['Kind', 'What', 'Position', 'Column'], entry.features.filter(f => f.lane !== 'Fold').slice(0, 300).map(f => [f.type, esc(f.text), stretch(f), jumpLink(column(f.from))]));
    const mode = val('mode'),
        chosen = val('domainLoud') !== 'Same as others' || val('effectRough') !== 'Nothing' || val('foldRhythm') !== 'Nothing';
    $('knownWorks').textContent = (chosen && !ROW_MODES.includes(mode) ? 'The ' + mode + ' listening mode does not play single letters of each row, so only the bell is heard there. Choose Direct. ' : chosen && mode === 'Arranged' ? 'Arranged leaves notes out and moves them. Choose Direct to hear every letter. ' : '') + (val('effectRough') !== 'Nothing' && !entry.effects ? 'There are no predictions for this row, so nothing sounds rough.' : val('effectRough') === EFFECT_KINDS[1] && rows.length < 2 ? 'This needs a second row that differs. Press Hear beside a variant to make one.' : '')
}
$('knownOf').onchange = () => refresh();
for (const id of ['markAt', 'domainLoud', 'effectRough', 'foldRhythm']) $(id).onchange = () => refresh();
$('knownCsv').onclick = () => {
    const { entry, letters } = knownColumns();
    csv('annotations', ['accession', 'kind', 'from', 'to', 'column', 'description', 'change', 'disease', 'predicted_effect'], [
        ...entry.features.map(f => [entry.accession, f.type, entry.numbers[f.from], entry.numbers[f.to], letters.indexOf(f.from) + 1, f.text, '', '', '']),
        ...entry.variants.map(v => [entry.accession, 'Disease variant', v.start, v.start, letters.indexOf(v.at) + 1, v.text, v.from + v.start + v.to, v.disease, ((entry.effects?.[v.at]?.[SS.RESIDUES.indexOf(v.to)] ?? null) === null) ? '' : entry.effects[v.at][SS.RESIDUES.indexOf(v.to)] / 1000])
    ])
};
const refreshBeforeKnown = refresh;
refresh = function() {
    refreshBeforeKnown();
    showKnown()
};
const tabBeforeKnown = tab;
tab = function(i, scroll) {
    tabBeforeKnown(i, scroll);
    if (i === 12) drawKnownAll()
};
