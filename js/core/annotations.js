'use strict';
// Known biology of a protein from its UniProt entry, and predicted effects of changes from AlphaMissense,
// placed on the letters of an alignment row.
(() => {
    const SS = globalThis.SS ||= {},
        AA = SS.RESIDUES = 'ACDEFGHIKLMNPQRSTVWY',
        LANES = SS.LANES = {
            Domains: ['Domain', 'Repeat', 'Zinc finger', 'DNA binding', 'Region', 'Motif', 'Transmembrane', 'Intramembrane', 'Signal', 'Transit peptide', 'Propeptide'],
            Sites: ['Active site', 'Binding site', 'Site', 'Disulfide bond', 'Modified residue', 'Glycosylation', 'Lipidation', 'Cross-link'],
            Fold: ['Helix', 'Beta strand', 'Turn']
        },
        laneOf = type => Object.keys(LANES).find(k => LANES[k].includes(type)),
        // Bonds are written as a stretch, but only their two ends are bonded.
        BONDS = ['Disulfide bond', 'Cross-link'],
        words = (s, most = 160) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

    // Positions count from 1, as in UniProt. Unknown ends are left out.
    SS.readUniprot = json => {
        const seq = json?.sequence?.value,
            accession = json?.primaryAccession;
        if (typeof seq !== 'string' || !/^[A-Z]+$/.test(seq) || !/^[A-Z0-9]{6,10}$/.test(accession)) throw Error('No protein entry found');
        const illnesses = (json.comments ?? []).flatMap(c => c.disease?.acronym ? [c.disease] : []),
            // A variant counts when the entry names it with one of its diseases or says what it causes, and does not call that doubtful.
            illness = text => {
                const claim = text.split(';')[0];
                if (/not matching|benign/i.test(claim) || /uncertain significance|likely benign/i.test(text)) return null;
                const named = illnesses.find(d => claim.split(/[^\w-]+/).includes(d.acronym))?.diseaseId,
                    caused = /;\s*causes ([^;]+)/.exec(';' + text)?.[1].trim();
                return named ?? (caused ? caused[0].toUpperCase() + caused.slice(1) : null)
            },
            features = [],
            variants = [];
        for (const f of json.features ?? []) {
            const from = f.location?.start?.value,
                to = f.location?.end?.value;
            if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > seq.length) continue;
            if (f.type === 'Natural variant') {
                const { originalSequence: a, alternativeSequences: list = [] } = f.alternativeSequence ?? {},
                    disease = illness(f.description ?? '');
                if (disease && a?.length === 1)
                    for (const b of list)
                        if (b.length === 1) variants.push({ at: from, from: a, to: b, disease: words(disease), text: words((f.description ?? '').replace(/;?\s*dbSNP:rs\d+/g, '')) });
                continue
            }
            const lane = laneOf(f.type);
            if (!lane) continue;
            const text = words([f.ligand?.name, f.description].filter(Boolean).join(', '));
            if (BONDS.includes(f.type) && from !== to) features.push({ lane, type: f.type, from, to: from, text: 'to ' + to }, { lane, type: f.type, from: to, to, text: 'to ' + from });
            else features.push({ lane, type: f.type, from, to, text })
        }
        const d = json.proteinDescription ?? {};
        return {
            accession, seq, features, variants,
            name: words(d.recommendedName?.fullName?.value ?? d.submissionNames?.[0]?.fullName?.value ?? json.uniProtkbId ?? accession),
            human: json.organism?.taxonId === 9606
        }
    };

    // One entry per letter of the protein: thousandths for each of the 20 residues, or null where nothing is known.
    SS.readMissense = (csv, seq) => {
        const out = Array(seq.length).fill(null);
        let read = 0,
            wrong = 0;
        for (const line of csv.split(/\r?\n/)) {
            const m = /^([A-Z])(\d+)([A-Z]),(\d(?:\.\d+)?),/.exec(line);
            if (!m || !AA.includes(m[3]) || +m[4] > 1) continue;
            if (seq[m[2] - 1] !== m[1]) {
                wrong++;
                continue
            }
            (out[m[2] - 1] ??= Array(20).fill(null))[AA.indexOf(m[3])] = Math.round(m[4] * 1000);
            read++
        }
        if (!read || wrong > read) throw Error('the predictions are for another sequence');
        return out
    };

    // For each letter of the protein, its place among the letters of the row, or -1. Either may be a part of the other.
    function places(protein, letters) {
        if (protein.length <= letters.length) return SS.matchChain(protein, letters)?.at ?? null;
        const back = SS.matchChain(letters, protein)?.at;
        if (!back) return null;
        const at = Array(protein.length).fill(-1);
        back.forEach((k, i) => {
            if (k >= 0) at[k] = i
        });
        return at
    }

    // What is known about a row, or null when it is another protein. `from`, `to` and `at` count the letters of the
    // row from 0. `numbers` holds the position of each letter in the full protein, for people to read.
    SS.fitKnown = (entry, effects, row) => {
        const letters = Array.from(row).filter(x => !SS.isGap(x)).join(''),
            at = places(entry.seq, letters);
        if (!at) return null;
        const features = entry.features.flatMap(f => {
                const here = at.slice(f.from - 1, f.to).filter(x => x >= 0);
                return here.length ? [{ ...f, from: here[0], to: here.at(-1), start: f.from }] : []
            }),
            variants = entry.variants.flatMap(v => at[v.at - 1] >= 0 ? [{ ...v, at: at[v.at - 1], start: v.at }] : []);
        let predicted = null,
            numbers = Array(letters.length).fill(null);
        at.forEach((k, i) => {
            if (k >= 0) numbers[k] = i + 1
        });
        if (effects) {
            predicted = Array(letters.length).fill(null);
            at.forEach((k, i) => {
                // A prediction starts from the letter of the protein, so it says nothing about another one.
                if (k >= 0 && letters[k] === entry.seq[i]) predicted[k] = effects[i]
            })
        }
        return { accession: entry.accession, name: entry.name, features, variants, numbers, effects: predicted }
    };

    SS.safeKnown = (x, letters) => {
        const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most,
            isText = s => typeof s === 'string' && s.length <= 200,
            list = (a, ok) => Array.isArray(a) && a.length === letters && a.every(v => v === null || ok(v));
        if (!x || typeof x !== 'object' || !/^[A-Z0-9]{6,10}$/.test(x.accession) || !isText(x.name) || !Array.isArray(x.features) || !Array.isArray(x.variants)) return null;
        if (!x.features.every(f => f && laneOf(f.type) === f.lane && f.lane && whole(f.from, letters - 1) && whole(f.to, letters - 1) && f.to >= f.from && whole(f.start, 1e5) && isText(f.text))) return null;
        if (!x.variants.every(v => v && whole(v.at, letters - 1) && whole(v.start, 1e5) && /^[A-Z]$/.test(v.from) && /^[A-Z]$/.test(v.to) && isText(v.disease) && isText(v.text))) return null;
        if (!list(x.numbers, n => whole(n, 1e5)) || x.effects !== null && !list(x.effects, a => Array.isArray(a) && a.length === 20 && a.every(n => n === null || whole(n, 1000)))) return null;
        return {
            accession: x.accession, name: x.name,
            features: x.features.map(({ lane, type, from, to, start, text }) => ({ lane, type, from, to, start, text })),
            variants: x.variants.map(({ at, from, to, disease, text, start }) => ({ at, from, to, disease, text, start })),
            numbers: x.numbers, effects: x.effects
        }
    };

    // The cutoffs published with AlphaMissense.
    SS.effectClass = share => share < .34 ? 'likely harmless' : share > .564 ? 'likely harmful' : 'uncertain'
})();
