'use strict';
// Related gene pairs and quick start buttons.
$('remote').insertAdjacentHTML('afterend', '<hr><h2>Play a pair of related genes</h2><p>Ensembl orthologs · aligned pairs from different species. Try a stored human and mouse comparison or look up a human gene symbol. Select one returned pair if a gene has several matches. Coding DNA is cDNA, not genomic coordinates.</p><div id="pairshelf" class="row"></div><div class="fields"><label>Human gene symbol<input id="symbol" value="ACTB"></label><label>Compare with<select id="target">' + opts(['Mouse', 'Rat', 'Chicken', 'Cow', 'Zebrafish']) + '</select></label><label>Aligned molecule<select id="molecule">' + opts(['Protein', 'Coding DNA', 'Coding RNA']) + '</select></label></div><div class="row compact"><button class="primary" id="homolog">Find orthologs</button><select hidden id="listPair" aria-label="Ortholog matches"></select><button hidden id="loadPair">Play this pair</button></div><p id="pairInfo"></p>');

function openPair(h, mode, title) {
    let src = [h.source, h.target].map(x => '>' + x.species + ' ' + x.id + ' ' + x.protein_id + '\n' + (mode === 2 ? x.align_seq.replaceAll('T', 'U') : x.align_seq)).join('\n');
    if (!h.source.align_seq || h.source.align_seq.length !== h.target.align_seq.length) throw Error('Missing aligned pair');
    $('type').value = ['Protein', 'DNA', 'RNA'][mode];
    load(src, title + ' · Ensembl');
    preset(mode ? 3 : 2);
    openSource(null);
    window.scrollTo(0, 0)
}
Object.keys(ensCache).forEach(k => {
    let b = document.createElement('button');
    b.textContent = k;
    b.onclick = () => openPair(ensCache[k], k.includes('DNA') ? 1 : k.includes('RNA') ? 2 : 0, k);
    $('pairshelf').append(b)
});
$('homolog').onclick = async function() {
    let id = val('symbol').trim().toUpperCase(),
        target = ['mus_musculus', 'rattus_norvegicus', 'gallus_gallus', 'bos_taurus', 'danio_rerio'][$('target').selectedIndex],
        m = $('molecule').selectedIndex;
    if (!/^[A-Z0-9._-]{1,32}$/.test(id)) return tell('Enter a human gene symbol.');
    let url = 'https://rest.ensembl.org/homology/symbol/human/' + id + '?target_species=' + target + ';type=orthologues;sequence=' + (m ? 'cdna' : 'protein') + ';aligned=1;content-type=application/json';
    this.disabled = true;
    $('pairInfo').textContent = 'Checking Ensembl…';
    $('loadPair').hidden = $('listPair').hidden = true;
    try {
        let r = await fetch(url, {
            signal: AbortSignal.timeout(30000),
            referrerPolicy: 'no-referrer'
        });
        if (!r.ok) throw Error('Ensembl HTTP ' + r.status);
        let data = await r.json(),
            pairs = data.data.flatMap(x => x.homologies || []).filter(x => x.source?.align_seq && x.target?.align_seq);
        if (!pairs.length) throw Error('No aligned orthologs returned');
        $('listPair').innerHTML = opts(pairs.map((h, i) => (i + 1) + ' · ' + id + ' / ' + h.target.species + ' / ' + h.target.id + ' · ' + h.source.align_seq.length + ' columns'));
        $('loadPair').hidden = $('listPair').hidden = false;
        $('pairInfo').textContent = pairs.length + ' aligned pairs available';
        $('loadPair').onclick = () => {
            try {
                openPair(pairs[$('listPair').selectedIndex], m, id + ' / ' + target);
                play()
            } catch (e) {
                tell(e.message)
            }
        }
    } catch (e) {
        $('pairInfo').textContent = e.message + '. Try the stored pairs above.'
    } finally {
        this.disabled = false
    }
};
$('desc').insertAdjacentHTML('afterend', '<div class="row compact" id="easy"><span class="hint">Quick start</span><button class="music-only" onclick="preset(1)">Calm</button><button class="music-only" onclick="preset(6)">Dance</button><button class="music-only" onclick="preset(2)">Jazz</button><button class="science-only" onclick="preset(13);$(\'same\').click();resetCuts()">Compare rows</button><button class="science-only" onclick="preset(14);resetCuts()">Hear differences</button><button class="science-only" onclick="tab(3,true)">See the sound</button><button class="science-only" onclick="tab(4,true)">Analyze repeats</button></div>');

function resetCuts() {
    $('rare').value = 0;
    $('common').value = 100;
    $('site').selectedIndex = $('lcMode').selectedIndex = 0;
    $('bypass').checked = true;
    refresh()
}
