'use strict';
// The Structures panel: loads protein structures, matches them to the rows and maps them to sound.
pages.push('Structures');
$('tabs').insertAdjacentHTML('beforeend', '<button data-do="tab 10">Structures</button>');
tabButtons.push(Array.from($('tabs').children).at(-1));
$('panes').insertAdjacentHTML('beforeend', '<div id="p10" hidden></div>');
const MAX_CODES = 12,
    MAX_STRUCTURE = 3e7;
$('p10').innerHTML = card('Protein structures', '<p>Add the structures of the proteins in this alignment, as PDB or mmCIF files. Each chain goes to the row with the same sequence. Files are read in your browser and are not sent anywhere.</p><div class="row compact"><label class="file">Choose structure files<input class="vh" type="file" id="shapeFiles" multiple accept=".pdb,.ent,.cif,.mmcif"></label><label>or get by code <input id="shapeIds" type="text" autocomplete="off" spellcheck="false" maxlength="200" aria-describedby="shapeIdsHint"></label><button id="shapeGet">Get structures</button><button id="shapeExample">Globin example</button></div><p class="hint" id="shapeIdsHint">PDB codes such as 1A3N, or UniProt accessions for AlphaFold models. Only the codes are sent, to rcsb.org or alphafold.ebi.ac.uk.</p><p id="shapeMsg" role="status"></p><div class="row compact" id="shapeAlone" hidden><label>Chain <select id="shapeChain"></select></label><button id="shapeLoad" hidden>Open this structure on its own</button></div>') +
    '<div id="shapeHas" hidden>' +
    card('Walk along the structure', '<div id="shapeStage"></div>') +
    card('Hear the structure', '<p>Exposure is the share of a residue that water can touch. Distance is how far a residue lies from the reference residue in its column, once the structures are superposed.</p><div class="row"><button id="hearExposure">Hear exposure as loudness</button><button id="hearDepth">Hear exposure as pitch</button><button id="hearDistance">Hear distance as roughness</button><button id="hearTrust">Hear uncertainty as roughness</button></div>' + fields(field('shapeLoud', 'Loudness follows', SHAPE_KINDS, 0, 'Buried or near is quiet. Exposed or far is loud.'), field('shapePitch', 'Pitch follows', ['Letters', 'Exposure'], 0, 'Buried is low and exposed is high. It replaces the letter notes, except in Arranged.'), field('shapeRough', 'Roughness follows', SHAPE_KINDS, 0, 'The more, the rougher. Uncertain letters then sound plain. MIDI does not carry roughness.'), field('shapeFar', 'Full effect at · Å', [1, 20, .5], 3, 'For distance.'), field('shapeFit', 'Positions', ['Superposed on the reference', 'As in the files'], 0, 'Choose the second if your files are already superposed.')) + '<p id="shapeWorks"></p>') +
    card('Measurements', '<div id="shapeTable" class="scroll"></div><div class="row">' + button('shapeCsv', 'Structure values CSV') + '</div><details><summary>How these are calculated</summary><p>Exposure is relative solvent accessibility. A water-sized ball of 1.4 Å is rolled over each chain (Shrake and Rupley, 1973), and the area it touches is divided by the largest area possible for that residue (Tien and others, 2013). Each chain is taken alone, without partner chains, ligands or water, so a surface that is hidden inside a complex counts as exposed. Buried here means under 20%.</p><p>Structures are superposed by least squares on the alpha carbons of all columns shared with the reference row. A large movement of one part, such as a hinge between domains, therefore spreads into the other parts. RMSD is the root mean square of the distances. Change the reference row under Rows you hear.</p><p>A chain is accepted for a row when at least 95% of the letters agree. Residues that are missing from a structure are not measured, and their notes are left as they were. In AlphaFold models, stretches of low confidence have no reliable position.</p></details>') + '</div>';

/* loading */
let loose = [];
const stem = name => name.replace(/\.(pdb|ent|cif|mmcif)$/i, '');

function forgetLoose() {
    loose = [];
    $('shapeAlone').hidden = $('shapeLoad').hidden = true
}

// Gives every row the chain that fits it best. Files: [{ name, text }].
function addStructures(files) {
    const chains = [],
        problems = [];
    for (const { name, text } of files) {
        try {
            chains.push(...SS.readStructure(text).map(chain => ({ name, chain, used: false })))
        } catch (e) {
            problems.push(name + ': ' + e.message)
        }
    }
    let found = 0;
    const next = rows.map((r, j) => {
        let best = shapes[j] ?? null,
            score = best?.identity ?? 0;
        for (const c of chains) {
            const fit = SS.fitChain(c.chain, r.seq);
            if (!fit) continue;
            c.used = true;
            // Of equal chains, the one the row is named after goes first. A new file replaces an old one.
            const id = stem(c.name).toUpperCase(),
                title = r.name.toUpperCase(),
                worth = fit.identity + (title.includes(id) ? .002 : 0) + (title.includes(id + '_' + c.chain.id.toUpperCase()) ? .001 : 0);
            if (worth > score || best === shapes[j] && worth >= score) {
                best = { ...fit, name: c.name };
                score = worth
            }
        }
        if (best && best !== shapes[j]) found++;
        return best
    });
    const unused = files.map(f => f.name).filter(n => chains.some(c => c.name === n) && !chains.some(c => c.name === n && c.used));
    if (unused.length) problems.push('No row here is the protein in ' + unused.join(', ') + '. At least 95% of the letters must agree.');
    if (found) {
        shapes = next;
        refresh()
    }
    forgetLoose();
    if (!found && chains.length) {
        loose = chains;
        $('shapeChain').replaceChildren(...chains.map((c, k) => new Option(stem(c.name) + ', chain ' + c.chain.id + ', ' + c.chain.seq.length + ' residues', k)));
        $('shapeChain').value = 0;
        $('shapeAlone').hidden = $('shapeLoad').hidden = false
    }
    $('shapeMsg').textContent = (found ? 'Structures for ' + shapes.filter(Boolean).length + ' of ' + rows.length + ' rows. ' : '') + problems.join(' ');
    showShapes();
    return found
}

// A structure holds its own sequence, so it can be played without an alignment.
$('shapeLoad').onclick = () => {
    const c = loose[num('shapeChain')];
    if (!c) return;
    const name = (stem(c.name) + '_' + c.chain.id).replace(/[\r\n>]/g, ' ');
    $('type').value = 'Protein';
    load('>' + name + '\n' + c.chain.seq, name);
    shapes = [{ ...SS.fitChain(c.chain, c.chain.seq), name: c.name }];
    refresh();
    $('shapeMsg').textContent = 'Playing the sequence of ' + name + '. Residues that are missing from the structure are missing here too.';
    showShapes()
};

async function openStructures(list) {
    const files = [];
    if (list.some(f => f.size > MAX_STRUCTURE)) return tell('Choose structure files under 30 MB.');
    for (const f of list) files.push({ name: f.name, text: await f.text() });
    tab(10);
    addStructures(files);
    tell($('shapeMsg').textContent)
}
$('shapeFiles').onchange = async function() {
    const list = Array.from(this.files);
    if (list.length) await openStructures(list);
    this.value = ''
};

const UNIPROT = /^([OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d([A-Z][A-Z0-9]{2}\d){1,2})$/;

function structureCodes(text) {
    const codes = [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    if (!codes.length) throw Error('Enter a PDB code or a UniProt accession.');
    if (codes.length > MAX_CODES) throw Error('Enter up to ' + MAX_CODES + ' codes at a time.');
    for (const c of codes)
        if (!/^\d[A-Z0-9]{3}$/.test(c) && !UNIPROT.test(c)) throw Error(c.slice(0, 20) + ' is not a PDB code or a UniProt accession.');
    return codes
}
const rowAccessions = () => [...new Set(rows.flatMap(r => SS.sourceLinks(r.name)).filter(x => x.source === 'UniProt').map(x => x.text))].slice(0, MAX_CODES);

async function request(url, type) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw Error(r.status === 404 ? 'not found' : 'HTTP ' + r.status);
    if (+r.headers.get('content-length') > MAX_STRUCTURE) throw Error('larger than 30 MB');
    return r[type]()
}
// Isoforms can come with the record that was asked for.
async function modelRecord(code) {
    const records = await request('https://alphafold.ebi.ac.uk/api/prediction/' + code, 'json');
    return records.find(x => x.uniprotAccession === code) ?? records[0]
}
async function getStructure(code) {
    if (code.length === 4) return { name: code + '.cif', text: await request('https://files.rcsb.org/download/' + code + '.cif', 'text') };
    return modelFile(code, await modelRecord(code))
}
async function modelFile(code, record) {
    const url = new URL(record.cifUrl);
    if (url.origin !== 'https://alphafold.ebi.ac.uk') throw Error('unexpected address');
    return { name: 'AF-' + code + '.cif', text: await request(url.href, 'text') }
}
// The sequence and the model of one accession. The sequence stays when the model cannot be fetched.
async function getModel(code) {
    if (!UNIPROT.test(code)) return $('remote').textContent = 'Enter a UniProt accession, such as P69905.';
    const asked = rows;
    let loaded = null;
    $('fetchBtn').disabled = true;
    $('remote').textContent = 'Requesting ' + code + '…';
    try {
        const record = await modelRecord(code);
        if (rows !== asked) return $('remote').textContent = 'The sequences changed, so ' + code + ' was not loaded.';
        const text = SS.modelFasta(record);
        $('type').value = 'Protein';
        load(text, 'AlphaFold DB · ' + code);
        preset(3);
        loaded = rows;
        const file = await modelFile(code, record);
        if (rows !== loaded) return;
        if (!addStructures([file])) throw Error('it does not fit this sequence');
        $('remote').textContent = 'Loaded ' + code + ' with its AlphaFold model. The structure is under Protein, in the BioMedical Scientist view.';
        tell('Loaded ' + code + ' with its model · Press Play')
    } catch (e) {
        $('remote').textContent = loaded ? 'Loaded the sequence of ' + code + ', but not its model (' + e.message + ').' : 'Could not get ' + code + ' (' + e.message + ').';
        tell($('remote').textContent)
    } finally {
        $('fetchBtn').disabled = false
    }
}
async function getStructures(codes) {
    const asked = rows;
    $('shapeGet').disabled = $('shapeExample').disabled = true;
    $('shapeMsg').textContent = 'Requesting ' + codes.join(', ') + '…';
    try {
        const got = await Promise.allSettled(codes.map(getStructure)),
            failed = got.flatMap((g, k) => g.status === 'rejected' ? [codes[k] + ' (' + g.reason.message + ')'] : []);
        if (rows !== asked) return $('shapeMsg').textContent = 'The sequences changed, so these structures were not used.';
        const files = got.filter(g => g.value).map(g => g.value);
        if (files.length) addStructures(files);
        else $('shapeMsg').textContent = '';
        if (failed.length) $('shapeMsg').textContent += ' Could not get ' + failed.join(', ') + '. You can download the file from its database and choose it here.'
    } finally {
        $('shapeGet').disabled = $('shapeExample').disabled = false
    }
}
$('shapeGet').onclick = () => {
    try {
        getStructures(structureCodes(val('shapeIds') || rowAccessions().join(' '))).catch(e => $('shapeMsg').textContent = e.message)
    } catch (e) {
        $('shapeMsg').textContent = e.message
    }
};
$('shapeIds').onkeydown = e => {
    if (e.key === 'Enter') $('shapeGet').click()
};
$('shapeExample').onclick = () => {
    pick(0);
    tab(10);
    getStructures(['1A3N', '3HRW', '9H0M'])
};

// New sequences leave the old structures behind.
const loadBeforeShapes = load;
load = function(src, title) {
    const kept = shapes;
    shapes = [];
    try {
        loadBeforeShapes(src, title)
    } catch (e) {
        shapes = kept;
        throw e
    }
    forgetLoose();
    $('shapeMsg').textContent = '';
    showShapes()
};
ACTIONS.dropShape = j => {
    shapes = shapes.map((s, k) => k === j ? null : s);
    refresh();
    showShapes()
};

/* sound */
function hearShape(loud, rough, color) {
    putSound({ mode: 'Direct', ...PLAIN });
    $('shapeLoud').value = loud;
    $('shapeRough').value = rough;
    $('shapePitch').value = 'Letters';
    $('shapeColor').value = color;
    refresh()
}
$('hearExposure').onclick = () => {
    hearShape('Exposure', 'Nothing', 'Exposure');
    hearIt()
};
$('hearDepth').onclick = () => {
    hearShape('Nothing', 'Nothing', 'Exposure');
    $('shapePitch').value = 'Exposure';
    // One melody at a time. Rows you hear brings the others back.
    const j = shapes[num('ref')] ? num('ref') : shapes.findIndex(Boolean);
    chooseRows([j]);
    hearIt()
};
$('hearDistance').onclick = () => {
    hearShape('Nothing', 'Distance from reference', 'Distance from reference');
    hearIt()
};
$('hearTrust').onclick = () => {
    hearShape('Nothing', 'Uncertainty', 'Uncertainty');
    hearIt()
};

/* what was measured */
const angstroms = x => x.toFixed(1) + ' Å',
    exposed = x => Math.round(x * 100) + '% exposed';

function showShapes() {
    const any = shapes.some(Boolean),
        codes = rowAccessions();
    $('shapeHas').hidden = !any;
    $('shapeIds').placeholder = codes.join(', ') || '1A3N';
    if (!any) return;
    const data = shapeData(),
        ref = num('ref');
    $('shapeTable').innerHTML = table(['Row', 'Structure', 'Chain', 'Residues found', 'RMSD', 'Farthest column', 'Buried', ''], rows.map((r, j) => {
        const s = shapes[j];
        if (!s) return [esc(r.name), 'None', '', '', '', '', '', ''];
        const seen = s.exposure.filter(x => x !== null),
            far = data.distance[j].reduce((a, d, i) => d !== null && d > (data.distance[j][a] ?? 0) ? i : a, -1);
        return [esc(r.name), esc(s.name), esc(s.chain), seen.length + ' of ' + s.exposure.length, j === ref ? 'Reference' : data.rmsd[j] === null ? 'NA' : data.rmsd[j].toFixed(2) + ' Å', far < 0 ? '' : jumpLink(far) + ' ' + angstroms(data.distance[j][far]), pct(seen.filter(x => x < .2).length / seen.length), '<button ' + act('dropShape', j) + ' aria-label="Remove the structure of row ' + (j + 1) + '">Remove</button>']
    }));
    const mode = val('mode'),
        chosen = val('shapeLoud') !== 'Nothing' || val('shapeRough') !== 'Nothing' || val('shapePitch') !== 'Letters',
        distance = [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2]);
    $('shapeWorks').textContent = (chosen && !ROW_MODES.includes(mode) ? 'The ' + mode + ' listening mode does not play single letters of each row, so the structure is not heard there. Choose Direct. ' : chosen && mode === 'Arranged' ? 'Arranged leaves notes out and moves them. Choose Direct to hear every residue. ' : '') + (distance && !shapes[ref] ? 'The reference row has no structure, so there are no distances. Choose another reference row under Variants. ' : '') + (distance && shapes.filter(Boolean).length < 2 ? 'Distance needs the structures of at least two rows.' : '');
    showColumn()
}

function showColumn() {
    if (!shapes.some(Boolean)) return;
    const parts = rows.map((r, j) => {
        if (!shapes[j] || gap(r.seq[pos])) return null;
        const e = shapeValue('Exposure', j, pos),
            d = j === num('ref') ? null : shapeValue('Distance from reference', j, pos);
        return r.name + ' ' + r.seq[pos] + ', ' + (e === null ? 'not in the structure' : exposed(e)) + (d === null ? '' : ', ' + angstroms(d) + ' from the reference')
    }).filter(Boolean);
    $('shapeNow').textContent = 'Column ' + (pos + 1) + '. ' + (parts.slice(0, 6).join('. ') || 'No structure here') + (parts.length > 6 ? '. And ' + (parts.length - 6) + ' more' : '') + '.'
}
$('shapeCsv').onclick = () => csv('structure', ['column', 'row', 'letter', 'structure', 'chain', 'exposure', 'distance_angstrom'], rows.flatMap((r, j) => shapes[j] ? Array.from(r.seq).flatMap((x, i) => gap(x) ? [] : [[i + 1, r.name, x, shapes[j].name, shapes[j].chain, shapeValue('Exposure', j, i) ?? '', shapeValue('Distance from reference', j, i)?.toFixed(3) ?? '']]) : []));

const refreshBeforeShapes = refresh;
refresh = function() {
    refreshBeforeShapes();
    showShapes()
};
