// Known biology from UniProt and predicted effects from AlphaMissense: reading, sound, sessions and the panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const HBB = 'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH',
    at = (from, to = from) => ({ start: { value: from, modifier: 'EXACT' }, end: { value: to, modifier: 'EXACT' } }),
    ENTRY = {
        primaryAccession: 'P68871', uniProtkbId: 'HBB_HUMAN', organism: { scientificName: 'Homo sapiens', taxonId: 9606 },
        proteinDescription: { recommendedName: { fullName: { value: 'Hemoglobin subunit beta' } } },
        sequence: { value: HBB },
        comments: [{ commentType: 'DISEASE', disease: { diseaseId: 'Sickle cell disease', acronym: 'SKCA' } }],
        features: [
            { type: 'Domain', location: at(3, 147), description: 'Globin' },
            { type: 'Binding site', location: at(64), description: 'distal binding residue', ligand: { name: 'heme b' } },
            { type: 'Helix', location: at(5, 16) },
            { type: 'Disulfide bond', location: at(20, 40), description: '' },
            { type: 'Natural variant', location: at(7), description: 'in SKCA; Hb S; dbSNP:rs334', alternativeSequence: { originalSequence: 'E', alternativeSequences: ['V'] } },
            { type: 'Natural variant', location: at(7), description: 'in Machida; dbSNP:rs33930165', alternativeSequence: { originalSequence: 'E', alternativeSequences: ['Q'] } },
            { type: 'Natural variant', location: at(9), description: 'in familial cancer not matching SKCA', alternativeSequence: { originalSequence: 'K', alternativeSequences: ['T'] } },
            { type: 'Natural variant', location: at(10), description: 'in SKCA; uncertain significance', alternativeSequence: { originalSequence: 'S', alternativeSequences: ['T'] } },
            { type: 'Site', location: { start: { value: null, modifier: 'UNKNOWN' }, end: { value: 4 } }, description: 'odd' }
        ]
    },
    CSV = 'protein_variant,am_pathogenicity,am_class\nE7V,0.2229,LBen\nE7K,0.2696,LBen\nH64Y,0.9709,LPath\nH64A,0.5,Amb\nX1Y,abc,Amb\n',
    SICKLE = HBB.slice(0, 6) + 'V' + HBB.slice(7),
    give = `addKnown([{ entry: ${JSON.stringify(ENTRY)}, effects: ${JSON.stringify(CSV)} }]);`,
    open = (extra = '', text = `>HBB_HUMAN P68871\n${HBB}\n>sickle\n${SICKLE}`) => {
        const page = openStudio();
        page.run(`$('type').value = 'Protein'; load(${JSON.stringify(text)}); preset(13); setView('science'); ${give} ${extra};1`);
        return page
    };

test('a UniProt entry is read into places, sites and variants named with a disease', () => {
    const { run } = openStudio(),
        x = run(`SS.readUniprot(${JSON.stringify(ENTRY)})`);
    assert.deepEqual([x.accession, x.name, x.human], ['P68871', 'Hemoglobin subunit beta', true]);
    assert.deepEqual(x.features.map(f => [f.lane, f.type, f.from, f.to, f.text]), [
        ['Domains', 'Domain', 3, 147, 'Globin'], ['Sites', 'Binding site', 64, 64, 'heme b, distal binding residue'], ['Fold', 'Helix', 5, 16, ''],
        // The two ends are bonded. The letters between them are not part of it.
        ['Sites', 'Disulfide bond', 20, 20, 'to 40'], ['Sites', 'Disulfide bond', 40, 40, 'to 20']]);
    assert.deepEqual(x.variants.map(v => [v.at, v.from, v.to, v.disease]), [[7, 'E', 'V', 'Sickle cell disease']]);
    assert.throws(() => run('SS.readUniprot({ results: [] })'), /No protein/)
});

test('a variant that is said to cause an illness counts too', () => {
    const { run } = openStudio(),
        entry = { ...ENTRY, features: ['in Quong Sze; causes alpha-thalassemia; dbSNP:rs41397847', 'in Clinic; unstable', 'in X; likely benign; causes nothing'].map((description, i) => ({ type: 'Natural variant', location: at(7 + i), description, alternativeSequence: { originalSequence: HBB[6 + i], alternativeSequences: ['P'] } })) };
    assert.deepEqual(run(`SS.readUniprot(${JSON.stringify(entry)}).variants.map(v => [v.at, v.disease])`), [[7, 'Alpha-thalassemia']])
});

test('the table of predictions is read by position, and odd lines are left out', () => {
    const { run } = openStudio(),
        x = run(`SS.readMissense(${JSON.stringify(CSV)}, ${JSON.stringify(HBB)})`);
    assert.equal(x[6]['ACDEFGHIKLMNPQRSTVWY'.indexOf('V')], 223);
    assert.equal(x[63]['ACDEFGHIKLMNPQRSTVWY'.indexOf('Y')], 971);
    assert.equal(x[0], null);
    // Predictions made for another sequence do not belong here.
    assert.throws(() => run(`SS.readMissense('protein_variant,am_pathogenicity,am_class\\nW7V,0.2,LBen\\n', ${JSON.stringify(HBB)})`), /sequence/)
});

test('annotations follow the letters of a row that is gapped or only part of the protein', () => {
    const gapped = HBB.slice(40, 60) + '---' + HBB.slice(60, 120),
        { run } = open('', '>part\n' + gapped);
    assert.deepEqual(run("known[0].features.filter(f => f.type === 'Binding site').map(f => f.from)"), [23]);
    assert.match(run('knownText(26)'), /Binding site, heme b/, 'letter 24 is in column 27, after three gaps');
    assert.equal(run('known[0].variants.length'), 0, 'position 7 is not in this part')
});

test('a protein that is not here changes nothing and says so', () => {
    const { run, $ } = open('', '>other\nMKWVTFISLLFLFSSAYSRGVFRRDAHKSEVAHRFKDLGEENFKALVLIAFAQYLQQCPF');
    assert.equal(run('known.some(Boolean)'), false);
    assert.match($('knownMsg').textContent, /P68871/)
});

test('nothing changes in the sound until it is chosen', () => {
    const { run } = open();
    const before = run('(known = [], refresh(), events())');
    run(give + '1');
    assert.deepEqual(run('events()'), before)
});

test('a bell rings at sites or at disease variants, as chosen', () => {
    const { run } = open(),
        bells = "events().filter(e => e.src === 'Marker').map(e => [e.i, e.p])";
    run("$('markAt').value = 'Known disease variants'; refresh(); 1");
    assert.deepEqual(run(bells).map(x => x[0]), [6]);
    const disease = run(bells)[0][1];
    run("$('markAt').value = 'Active and binding sites'; refresh(); 1");
    assert.deepEqual(run(bells).map(x => x[0]), [63]);
    assert.notEqual(run(bells)[0][1], disease);
    run("$('markAt').value = 'Both'; refresh(); 1");
    assert.deepEqual(run(bells).map(x => x[0]), [6, 63])
});

test('letters outside domains can be quieter', () => {
    const { run } = open("$('domainLoud').value = 'Louder'; refresh()"),
        v = i => run(`plan[${i}].a.find(e => e.src === 'Row 1').v`);
    assert.ok(v(0) < v(2) / 2)
});

test('a change is rough by its predicted effect, and unchanged letters stay plain', () => {
    const { run } = open("$('effectRough').value = 'Predicted effect of a change'; refresh()"),
        rough = (i, r) => run(`plan[${i}].a.find(e => e.src === 'Row ${r}').rough ?? null`);
    assert.ok(Math.abs(rough(6, 2) - .223) < .001);
    assert.equal(rough(6, 1), null);
    assert.equal(rough(20, 2), null);
    run("$('effectRough').value = 'How sensitive the position is'; refresh(); 1");
    assert.ok(Math.abs(rough(63, 1) - (.971 + .5) / 2) < .001, 'the average of the predictions there')
});

test('known disease and predicted effect are told apart in words', () => {
    const { run } = open(),
        text = run('knownText(6)');
    assert.match(text, /Known: E7V in Sickle cell disease/);
    assert.match(text, /Predicted: E7V 0\.22, likely harmless/);
    assert.match(run('knownText(63)'), /Binding site, heme b/)
});

test('one press compares the protein with a known variant of it', () => {
    const { run } = open('', '>HBB_HUMAN P68871\n' + HBB);
    run('hearVariant(0); 1');
    assert.equal(run('rows.length'), 2);
    assert.equal(run('rows[1].seq'), SICKLE);
    assert.match(run('rows[1].name'), /E7V/);
    assert.ok(run('known[0].variants.length') === 1, 'the annotations come along');
    assert.ok(run('A <= 6 && B >= 6 && B - A < 40'))
});

test('annotations are kept in a session, undone, and dropped with new sequences', () => {
    const { run } = open();
    const saved = run('sessionText()');
    run("load('>x\\nMKV'); 1");
    assert.equal(run('known.some(Boolean)'), false);
    run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.equal(run('known[0].features.length'), 5);
    assert.equal(run('known[0].effects[6]["ACDEFGHIKLMNPQRSTVWY".indexOf("V")]'), 223);
    const bad = JSON.parse(saved);
    bad.known[0].features[0].from = 'x';
    run('openSession(' + JSON.stringify(JSON.stringify(bad)) + '); 1');
    assert.equal(run('known[0]'), null, 'a damaged entry is left out')
});

test('only accessions are asked for, from the two databases', async () => {
    const { run, $ } = openStudio({ url: '?lib=1&view=science' });
    run(`globalThis.asked = []; globalThis.fetch = (url, o) => { asked.push([url, o.credentials, o.referrerPolicy]); return Promise.resolve({ ok: true, headers: { get: () => null }, json: () => Promise.resolve(${JSON.stringify(ENTRY)}), text: () => Promise.resolve(${JSON.stringify(CSV)}) }) }; $('knownGet').click(); 1`);
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    const asked = run('asked');
    assert.ok(asked.length >= 4);
    for (const [url, credentials, referrer] of asked) {
        assert.match(url, /^https:\/\/(rest\.uniprot\.org\/uniprotkb\/[A-Z0-9]+\.json\?fields=[\w,]+|alphafold\.ebi\.ac\.uk\/files\/AF-[A-Z0-9]+-F1-aa-substitutions\.csv)$/);
        assert.deepEqual([credentials, referrer], ['omit', 'no-referrer'])
    }
    assert.match($('knownMsg').textContent, /Annotations for/)
});

test('a row that holds part of a domain shows and exports the positions it really holds', () => {
    // Letters 50 to 147, without 80 to 85 and with four extra letters after 120.
    const { run, $, downloads } = open('', '>part P68871\n' + HBB.slice(49, 79) + HBB.slice(85, 120) + 'GSGS' + HBB.slice(120)),
        spans = [[50, 147]],
        cells = s => s.replace(/<[^>]*>/g, '|').split('|').filter(Boolean),
        shown = cells($('knownFeatures').innerHTML).filter(x => /^\d+ to \d+$/.test(x));
    $('knownCsv').onclick();
    const csv = downloads.at(-1).text.split(/\r?\n/).filter(l => l.includes('"Domain"')).map(l => l.split('","').slice(2, 4).map(Number));
    assert.deepEqual(shown, spans.map(([a, b]) => a + ' to ' + b));
    assert.deepEqual(csv, spans);
    // The printed ends are the numbers of the letters at both ends, as the spoken text counts them.
    assert.deepEqual(run("known[0].features.filter(f => f.type === 'Domain').map(f => [known[0].numbers[f.from], known[0].numbers[f.to]])"), spans);
    // Sessions saved before positions were right hold the same letter numbers.
    const again = openStudio();
    again.give('saved', run("({ ...projectState(), known: known.map(k => k && { ...k, features: k.features.map(f => ({ ...f, start: 3 })) }) })"));
    again.run('openProject(saved); refresh(); 1');
    assert.match(again.$('knownFeatures').innerHTML, /50 to 147/)
});

test('a letter inserted in a domain still belongs to it', () => {
    const { run } = open("$('domainLoud').value = 'Louder'; refresh()", '>more P68871\n' + HBB.slice(0, 70) + 'G' + HBB.slice(70));
    assert.match(run('knownText(70)'), /Domain, Globin/)
});

test('the sickle cell tour names every place where its bell rings', () => {
    const { run, $ } = openStudio();
    run("startTour(0); while (touring.at < touring.steps.length - 1) $('tourNext').click(); 1");
    const rung = run("[...new Set(events().filter(e => e.src === 'Marker').map(e => cols[e.i].coord))]");
    assert.ok(rung.length > 1);
    for (const n of rung) assert.match($('tourText').textContent, new RegExp('\\b' + n + '\\b'))
});
