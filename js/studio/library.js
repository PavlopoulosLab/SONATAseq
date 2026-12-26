'use strict';
// Library, record fetching, import handlers and keyboard shortcuts.
const shelfChoices = wanted => '<div class="choices">' + shelf.map((x, i) => wanted(x) ? '<button ' + act('pick', i) + '>' + x[0] + '<small>' + x[4] + '</small></button>' : '').join('') + '</div>';
// The public databases that can be looked up. Only services that let a browser read their answers belong here.
const NCBI_FASTA = id => 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=' + id + '&rettype=fasta&retmode=text',
    DATABASES = {
        'UniProt · protein': { example: 'P69905', type: 'Protein', url: id => 'https://rest.uniprot.org/uniprotkb/' + id + '.fasta' },
        'ENA · nucleotide': { example: 'X56734', type: 'DNA', url: id => 'https://www.ebi.ac.uk/ena/browser/api/fasta/' + id },
        'NCBI · DNA': { example: 'NC_012920.1', type: 'DNA', url: NCBI_FASTA },
        'NCBI · RNA': { example: 'NM_000518.5', type: 'RNA', url: NCBI_FASTA },
        'AlphaFold DB · protein and model': { example: 'P69905', get: 'model' },
        'miRBase · microRNA': { example: 'hsa-miR-21-5p', get: 'microRNA' }
    };
$('library').querySelector('summary').insertAdjacentHTML('afterend', '<h4>Real sequences</h4><p>Choose a record to load a recommended arrangement, then press Play. These public examples are stored offline. Messenger RNA uses U in place of T.</p><h5>One sequence</h5><div id="singles">' + ['Protein', 'DNA', 'RNA'].map(type => '<h6>' + type + '</h6>' + shelfChoices(x => x[1] === type && !families[x[2]])).join('') + '</div><h5>Alignments: the same protein in several species</h5><div id="alignments">' + shelfChoices(x => families[x[2]]) + '</div>' + '<p>Protein records from <a target="_blank" rel="noopener" href="https://www.uniprot.org/help/license">UniProtKB (CC BY 4.0)</a>. Globin examples aligned offline with FAMSA2; the histone and cytochrome groups have equal lengths and need no gaps. DNA and mRNA from NCBI Nucleotide. Short RNA from RNAcentral. Accession IDs are retained in the FASTA headers.</p><hr><h4>Look up a public record</h4><p>Only the requested public identifier is sent to the database. A connection is required. Each request loads a single record, replacing the current alignment. AlphaFold DB gives a protein together with its predicted structure. microRNAs come from a copy of miRBase inside the app: type a name such as hsa-miR-21-5p, several names, a family such as hsa-let-7, or a name without the species to compare species. Use aligned FASTA for your own homolog groups.</p><div class="row compact"><select id="db" aria-label="Database">' + opts(Object.keys(DATABASES)) + '</select><input id="accession" placeholder="P69905" aria-label="Accession"><button id="fetchBtn" class="primary">Fetch record</button></div><p id="remote"></p>');

function pick(i) {
    let [t, k, ids, j] = shelf[i];
    $('type').value = k;
    let src = families[ids] ?? cached[ids];
    if (k === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
    load(src, t + ' · ' + ids);
    preset(j)
}
$('db').onchange = () => {
    $('accession').placeholder = DATABASES[val('db')].example
};
$('fetchBtn').onclick = async function() {
    const { get, type, url } = DATABASES[val('db')];
    // Several names at once, and nothing leaves the computer.
    if (get === 'microRNA') return getMirna(val('accession').trim() || $('accession').placeholder);
    let id = val('accession').trim().toUpperCase() || $('accession').placeholder;
    if (!/^[A-Z0-9][A-Z0-9_.-]{2,30}$/.test(id)) return tell('Enter a single accession.');
    if (get === 'model') return getModel(id);
    let source = url(id),
        previous = rows;
    this.disabled = true;
    $('remote').textContent = 'Requesting ' + id + '…';
    try {
        let r = await fetch(source, {
            signal: AbortSignal.timeout(18000),
            credentials: 'omit',
            referrerPolicy: 'no-referrer'
        });
        if (!r.ok) throw Error('HTTP ' + r.status);
        let src = '',
            stream = r.body.getReader(),
            dec = new TextDecoder();
        while (true) {
            let {
                done,
                value
            } = await stream.read();
            if (done) break;
            src += dec.decode(value);
            if (src.length > 30000) {
                stream.cancel();
                throw Error('Choose a record under 20,000 letters')
            }
        }
        if (!src.startsWith('>') || /\n\s*>/.test(src)) throw Error('Expected one FASTA record');
        if (rows !== previous) throw Error('Another example is active');
        if (type === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
        $('type').value = type;
        load(src, val('db') + ' · ' + id);
        preset(type === 'Protein' ? 3 : 0);
        $('remote').textContent = 'Loaded ' + id;
        tell('Loaded ' + id + ' · Press Play')
    } catch (e) {
        $('remote').innerHTML = esc(e.message) + ' · Browser or network restrictions may block requests. <a target="_blank" rel="noopener" href="' + source + '">Open source</a> and save the FASTA for Import data, or use offline examples.'
    } finally {
        this.disabled = false
    }
};
// Two ways to change what is loaded, one open at a time. They stay open, so that the next choice is a press away.
const sources = { browse: 'library', open: 'importer' };

function openSource(name) {
    for (const [button, box] of Object.entries(sources)) {
        $(box).open = box === name;
        $(button).setAttribute('aria-expanded', String(box === name))
    }
}
for (const [button, box] of Object.entries(sources)) $(button).onclick = () => openSource($(box).open ? null : box);
$('byId').onclick = () => {
    openSource('library');
    $('db').scrollIntoView({ block: 'center' });
    $('accession').focus({ preventScroll: true })
};
$('load').onclick = () => {
    try {
        load(val('input'), 'Local alignment');
        tell('Alignment loaded')
    } catch (e) {
        $('msg').textContent = e.message
    }
};
$('clear').onclick = () => $('input').value = '';
// Examples set the alphabet menu too, so new text returns it to what the visitor last chose.
let chosenAlphabet = 'Auto';
$('type').onchange = () => chosenAlphabet = val('type');
$('input').oninput = () => $('type').value = chosenAlphabet;
for (let [id, dest] of [
        ['fasta', 'input'],
        ['vcf', 'variants']
    ]) $(id).onchange = async function() {
    let f = this.files[0];
    if (!f) return;
    if (f.size > 5000000) return tell('Choose a plain text file under 5 MB.');
    let txt = await f.text();
    if (id === 'fasta' && txt.trim().startsWith('{')) {
        try {
            let x = JSON.parse(txt);
            if (!x.sequence) throw Error();
            txt = '>' + String(x.rnacentral_id || 'RNAcentral') + '\n' + x.sequence;
            $('type').value = 'RNA'
        } catch {
            return tell('Expected RNAcentral JSON with a sequence.')
        }
    }
    $(dest).value = txt;
    this.value = '';
    if (id === 'fasta') {
        if (!txt.trim().startsWith('{') && !f.name.endsWith('.json')) $('type').value = 'Auto';
        $('load').click();
    } else $('apply').click()
};
$('apply').onclick = () => {
    variants();
    refresh();
    tell($('report').textContent)
};
$('remove').onclick = () => {
    $('variants').value = '';
    $('apply').click()
};
for (let id of ['ref', 'origin', 'contig']) $(id).onchange = () => {
    variants();
    refresh()
};
$('demo').onclick = () => demo($('example').selectedIndex);
$('style').onchange = () => preset($('style').selectedIndex);
$('recommend').onclick = () => {
    let index = hits.length ? 14 : cols.filter(c => c.low).length > L * .15 ? 3 : L > 300 ? 6 : rows.length > 7 ? 1 : kind === 'RNA' ? 8 : kind === 'DNA' ? 0 : 2;
    preset(index);
    if (hits.length) {
        $('mode').value = 'Imported SNVs';
        refresh()
    }
    tell(hits.length ? 'Mapped alternate bases only' : styles[index][7])
};
$('unmute').onclick = () => {
    rows.forEach(x => x.mute = x.solo = false);
    freeBand(true);
    mixer();
    refresh()
};
$('same').onclick = () => {
    rows.forEach(x => x.sound = 'Piano');
    mixer();
    refresh()
};
$('combo').onclick = () => {
    assign();
    refresh()
};
$('remap').onclick = () => {
    remap();
    refresh()
};
$('play').onclick = () => playing ? silence() : play().catch(e => tell(e.message));
$('stop').onclick = stop;
$('volume').oninput = () => filter();
$('seek').oninput = () => seek(num('seek') - 1);

function range() {
    let a = Math.round(num('from')),
        b = Math.round(num('to'));
    if (a < 1 || b > L || b < a) return tell('Use an increasing range within the alignment.');
    pos = A = a - 1;
    B = b - 1;
    refresh()
}
$('region').onclick = range;
$('entire').onclick = () => {
    $('from').value = 1;
    $('to').value = L;
    range()
};
for (let [id, s] of [
        ['prev', -1],
        ['next', 1]
    ]) $(id).onclick = () => {
    let flag = i => cols[i] && test(cols[i], val('jump'));
    for (let j = 1; j <= L; j++) {
        let i = (pos + j * s + L) % L;
        if (flag(i) && (!flag(i - 1) || ['SNV', 'Variable'].includes(val('jump')))) {
            seek(i);
            return
        }
    }
    tell('No matching sites')
};
$('zoom').onchange = draw;
// A click on a picture of the alignment goes to that column. With Shift, two clicks set the range.
const columnClick = id => e => {
    let r = e.target.getBoundingClientRect(),
        x = e.clientX - r.left,
        i = id.startsWith('grid') ? x < left ? -1 : first + Math.floor((x - left) / cell) : id === 'roll' ? A + Math.floor((x - 29) / (r.width - 29) * plan.length) : Math.floor(x / r.width * L);
    if (i < 0 || i >= L) return;
    if (e.shiftKey) {
        if (anchor === null) {
            anchor = i;
            tell('Shift + click the other boundary')
        } else {
            $('from').value = 1 + Math.min(i, anchor);
            $('to').value = 1 + Math.max(i, anchor);
            anchor = null;
            range()
        }
    } else {
        anchor = null;
        seek(i)
    }
};
for (let id of ['grid', 'gridHead', 'gridFoot', 'overview']) $(id).onclick = columnClick(id);
for (let id of ['lo', 'hi', 'bypass']) $(id).onchange = () => {
    $('lo').value = clamp(num('lo'), 20, 19999);
    $('hi').value = clamp(num('hi'), num('lo') + 1, 20000);
    if (id !== 'bypass') $('bypass').checked = false;
    filter();
    spectrum()
};
let drag = null;

function cut(e) {
    let r = $('spectrum').getBoundingClientRect(),
        x = clamp((e.clientX - r.left) / r.width, 0, 1);
    if (!drag) drag = Math.abs(x - logX(num('lo'))) < Math.abs(x - logX(num('hi'))) ? 'lo' : 'hi';
    $(drag).value = clamp(Math.round(20 * 1000 ** x), drag === 'lo' ? 20 : num('lo') + 1, drag === 'lo' ? num('hi') - 1 : 20000);
    $(drag).onchange()
}
$('spectrum').onpointerdown = e => {
    e.target.setPointerCapture(e.pointerId);
    cut(e)
};
$('spectrum').onpointermove = e => {
    if (drag) cut(e)
};
$('spectrum').onlostpointercapture = () => drag = null;
$('panes').addEventListener('input', e => {
    let o = $(e.target.id + 'Out');
    if (o) o.value = e.target.value
});
$('panes').addEventListener('change', e => {
    let id = e.target.id;
    if (!id || ['lo', 'hi', 'bypass', 'restore', 'trialSeed', 'bioRef'].includes(id) || id.startsWith('kit') || isBandTone(id)) return;
    if (['regionType', 'minSpan', 'fraction', 'copies'].includes(id)) {
        findRuns();
        return
    }
    if (['key', 'scale', 'mapBy'].includes(id)) remap();
    if (id === 'custom') $('mask').value = 'Custom pattern';
    if (['win', 'threshold'].includes(id)) variants();
    if (num('rare') > num('common')) $(id === 'rare' ? 'common' : 'rare').value = val(id);
    refresh()
});
window.onkeydown = e => {
    if (/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test(e.target.tagName)) return;
    if (e.code === 'KeyB') mark();
    if (e.code === 'Space') {
        e.preventDefault();
        $('play').click()
    }
    if (e.key === 'ArrowRight') seek(Math.min(B, pos + 1));
    if (e.key === 'ArrowLeft') seek(Math.max(A, pos - 1))
};
let resized;
window.onresize = () => {
    draw();
    // These take longer, so they wait until the size stays.
    clearTimeout(resized);
    resized = setTimeout(() => {
        if (page === 8) lab();
        if (page === 4) analysis();
        if (page === 3) spectrum()
    }, 150)
};
