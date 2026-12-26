'use strict';
// Protein structures: reads PDB and mmCIF files, measures how exposed each residue is,
// matches chains to rows and superposes them. Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {},
        LETTER = { ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V', MSE: 'M', SEP: 'S', TPO: 'T', PTR: 'Y', CSO: 'C', HYP: 'P', SEC: 'U', PYL: 'O' },
        // Largest surface of each residue in square angstroms, theoretical values of Tien et al. (2013).
        LARGEST = { A: 129, R: 274, N: 195, D: 193, C: 167, Q: 225, E: 223, G: 104, H: 224, I: 197, L: 201, K: 236, M: 224, F: 240, P: 159, S: 155, T: 172, W: 285, Y: 263, V: 174, U: 167, O: 236 },
        RADIUS = { C: 1.7, N: 1.55, O: 1.52, S: 1.8, P: 1.8, SE: 1.9 },
        PROBE = 1.4,
        isGap = x => '-.*'.includes(x),
        round = x => Math.round(x * 1000) / 1000;

    /* reading */
    const pdbAtoms = function*(text) {
        let model = 1;
        for (const line of text.split(/\r?\n/)) {
            if (line.startsWith('MODEL ')) model = parseInt(line.slice(6)) || model;
            if (!/^(ATOM {2}|HETATM)/.test(line)) continue;
            const name = line.slice(12, 16).trim();
            yield { model, chain: line[21].trim() || 'A', n: line.slice(22, 27).trim(), aa: line.slice(17, 20).trim(), name, el: line.slice(76, 78).trim() || name.replace(/^\d+/, '')[0], x: +line.slice(30, 38), y: +line.slice(38, 46), z: +line.slice(46, 54), b: +line.slice(60, 66) }
        }
    };
    const cifAtoms = function*(text) {
        const start = text.indexOf('_atom_site.');
        if (start < 0) return;
        const fields = [];
        let row = [];
        for (const line of text.slice(start).split(/\r?\n/)) {
            if (line.startsWith('_atom_site.')) {
                fields.push(line.trim().slice(11));
                continue
            }
            if (/^(#|loop_|_|data_)/.test(line)) break;
            for (const m of line.matchAll(/'((?:[^']|'(?=\S))*)'(?=\s|$)|"((?:[^"]|"(?=\S))*)"(?=\s|$)|(\S+)/g)) row.push(m[1] ?? m[2] ?? m[3]);
            if (row.length < fields.length) continue;
            const v = Object.fromEntries(fields.map((f, i) => [f, row[i]])),
                code = v.pdbx_PDB_ins_code;
            row = [];
            yield { model: +v.pdbx_PDB_model_num || 1, chain: v.auth_asym_id ?? v.label_asym_id, n: (v.auth_seq_id ?? v.label_seq_id) + (/^[?.]?$/.test(code ?? '') ? '' : code), aa: v.label_comp_id ?? v.auth_comp_id, name: v.label_atom_id ?? v.auth_atom_id, el: v.type_symbol, x: +v.Cartn_x, y: +v.Cartn_y, z: +v.Cartn_z, b: +v.B_iso_or_equiv }
        }
    };

    // The methods a file says it was made with: EXPDTA in PDB files, _exptl.method in mmCIF, alone or in a loop.
    const methods = text => {
        if (!text.includes('_atom_site.')) return Array.from(text.matchAll(/^EXPDTA(.*)/gm), m => m[1]).join(' ').split(';');
        const start = text.search(/^[ \t]*_exptl\./im),
            names = [],
            values = [];
        if (start < 0) return [];
        for (const m of text.slice(start).matchAll(/#.*|^;([^]*?)\n;|'((?:[^'\n]|'(?=\S))*)'(?=\s|$)|"((?:[^"\n]|"(?=\S))*)"(?=\s|$)|(\S+)/gm)) {
            if (/^_exptl\./i.test(m[4])) names.push(m[4].toLowerCase());
            else if (/^(_|loop_|data_)/i.test(m[4])) break;
            else if (m[0][0] !== '#') values.push(m[1] ?? m[2] ?? m[3] ?? m[4])
        }
        // One value per name, or in a loop one row of values after another.
        return values.filter((_, i) => names[i % names.length] === '_exptl.method')
    };

    // The sequence that an AlphaFold database record carries beside its model, as one FASTA entry.
    SS.modelFasta = record => {
        const clean = x => String(x ?? '').replace(/[\s>]+/g, ' ').trim(),
            seq = String(record.uniprotSequence ?? '').toUpperCase().replace(/[^A-Z]/g, ''),
            name = [record.uniprotAccession, record.gene, record.uniprotDescription].map(clean).filter(Boolean).join(' '),
            from = clean(record.organismScientificName);
        if (!seq) throw Error('This record has no sequence');
        return '>' + (name + (from ? ' · ' + from : '')).slice(0, 200) + '\n' + seq
    };

    // The protein chains of a file: { id, seq, residues: [{ aa, ca, atoms }] }. Hydrogens, water, ligands and
    // second conformations are left out, and so are residues without an alpha carbon.
    SS.readStructure = text => {
        const chains = new Map(),
            // AlphaFold and other predicted models write pLDDT, where a high value means a sure place. An
            // experimental entry solved with the help of a model names it too, so a stated experiment decides.
            // Without one the values do: pLDDT is a percentage and never passes 100, while a B-factor often does.
            named = /_ma_qa_metric|\bpLDDT\b|ALPHAFOLD/i.test(text) && !methods(text).some(m => /[a-z]/i.test(m) && !/THEORETICAL/i.test(m));
        let over = false;
        for (const a of text.includes('_atom_site.') ? cifAtoms(text) : pdbAtoms(text)) {
            const aa = LETTER[a.aa],
                el = String(a.el).toUpperCase();
            if (!aa || el === 'H' || el === 'D' || ![a.x, a.y, a.z].every(Number.isFinite)) continue;
            const key = a.model + ' ' + a.chain;
            if (!chains.has(key)) chains.set(key, { chain: a.chain, model: a.model, residues: new Map() });
            const { residues } = chains.get(key);
            if (!residues.has(a.n)) residues.set(a.n, { aa, ca: null, b: null, atoms: new Map() });
            const r = residues.get(a.n);
            if (r.aa !== aa || r.atoms.has(a.name)) continue;
            r.atoms.set(a.name, { el, x: a.x, y: a.y, z: a.z });
            if (a.name === 'CA') {
                r.ca = [a.x, a.y, a.z];
                r.b = Number.isFinite(a.b) ? a.b : null;
                if (r.b > 100 || r.b < 0) over = true
            }
        }
        const out = [],
            plddt = named && !over,
            seen = new Set();
        for (const { chain, model, residues } of chains.values()) {
            const kept = [...residues.values()].filter(r => r.ca).map(r => ({ ...r, atoms: [...r.atoms.values()] })),
                seq = kept.map(r => r.aa).join('');
            // Other models of the same chain are other views of one protein.
            if (!seq || seen.has(chain + ' ' + seq) && model > 1) continue;
            out.push({ id: seen.has(chain) ? chain + ', model ' + model : chain, seq, residues: kept, plddt });
            seen.add(chain).add(chain + ' ' + seq)
        }
        if (!out.length) throw Error('No protein coordinates found. Choose a PDB or mmCIF file.');
        return out
    };

    /* exposure */
    const DOTS = Array.from({ length: 200 }, (_, i) => {
        const y = 1 - (2 * i + 1) / 200,
            r = Math.sqrt(1 - y * y),
            a = i * Math.PI * (3 - Math.sqrt(5));
        return [r * Math.cos(a), y, r * Math.sin(a)]
    });
    // The area of each atom that a water molecule can touch (Shrake and Rupley, 1973).
    SS.surfaceArea = atoms => {
        const size = 2 * (1.9 + PROBE),
            cells = new Map(),
            key = (x, y, z) => x + ' ' + y + ' ' + z,
            place = a => [a.x, a.y, a.z].map(v => Math.floor(v / size)),
            balls = atoms.map(a => ({ x: a.x, y: a.y, z: a.z, r: (RADIUS[a.el] ?? 1.7) + PROBE }));
        balls.forEach(b => {
            const k = key(...place(b));
            cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b])
        });
        return balls.map(b => {
            const [cx, cy, cz] = place(b),
                near = [];
            for (let i = -1; i < 2; i++)
                for (let j = -1; j < 2; j++)
                    for (let k = -1; k < 2; k++)
                        for (const o of cells.get(key(cx + i, cy + j, cz + k)) ?? [])
                            if (o !== b && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 + (o.z - b.z) ** 2 < (o.r + b.r) ** 2) near.push(o);
            let free = 0,
                last = null;
            const hides = (o, x, y, z) => (o.x - x) ** 2 + (o.y - y) ** 2 + (o.z - z) ** 2 < o.r * o.r;
            for (const [dx, dy, dz] of DOTS) {
                const x = b.x + dx * b.r,
                    y = b.y + dy * b.r,
                    z = b.z + dz * b.r;
                // The atom that hid the last dot often hides the next one too.
                if (last && hides(last, x, y, z)) continue;
                last = near.find(o => hides(o, x, y, z)) ?? null;
                if (!last) free++
            }
            return 4 * Math.PI * b.r * b.r * free / DOTS.length
        })
    };
    // For each residue of a chain taken alone: 0 when it is buried, 1 when it is as exposed as it can be.
    SS.exposure = chain => {
        const area = SS.surfaceArea(chain.residues.flatMap(r => r.atoms));
        let at = 0;
        return chain.residues.map(r => {
            let sum = 0;
            for (let i = 0; i < r.atoms.length; i++) sum += area[at++];
            return Math.min(1, sum / LARGEST[r.aa])
        })
    };

    /* matching a chain to a row */
    const MATCH = 3,
        MISMATCH = -3,
        OPEN = -8;
    // Where each residue of the chain sits in the row, or null when the two are not the same protein.
    // Parts missing from the structure are skipped. At least 95% of the letters must agree.
    SS.matchChain = (chain, row) => {
        const n = chain.length,
            m = row.length;
        if (n < 3 || m < 3 || n * m > 4e7) return null;
        if (n > 12) {
            let shared = 0;
            for (let i = 0; i + 5 <= n; i++) shared += row.includes(chain.slice(i, i + 5));
            if (shared / (n - 4) < .3) return null
        }
        // Best scores that end in a pair, in a skipped row letter and in a skipped chain letter.
        const back = new Uint8Array((n + 1) * (m + 1));
        let pair = new Float64Array(m + 1),
            skipRow = new Float64Array(m + 1).fill(-1e9),
            skipChain = new Float64Array(m + 1).fill(-1e9),
            best = 0,
            end = [0, 0];
        for (let i = 1; i <= n; i++) {
            const p = new Float64Array(m + 1),
                r = new Float64Array(m + 1).fill(-1e9),
                c = new Float64Array(m + 1).fill(-1e9);
            for (let j = 1; j <= m; j++) {
                const from = [pair[j - 1], skipRow[j - 1], skipChain[j - 1]],
                    k = from[1] > from[0] ? from[2] > from[1] ? 2 : 1 : from[2] > from[0] ? 2 : 0,
                    a = p[j - 1] + OPEN > r[j - 1],
                    b = pair[j] + OPEN > skipChain[j];
                p[j] = from[k] + (chain[i - 1] === row[j - 1] ? MATCH : MISMATCH);
                r[j] = a ? p[j - 1] + OPEN : r[j - 1];
                c[j] = b ? pair[j] + OPEN : skipChain[j];
                back[i * (m + 1) + j] = k | (a ? 0 : 4) | (b ? 0 : 8);
                if ((i === n || j === m) && p[j] > best) {
                    best = p[j];
                    end = [i, j]
                }
            }
            [pair, skipRow, skipChain] = [p, r, c]
        }
        const at = Array(n).fill(-1);
        let [i, j] = end,
            state = 0,
            paired = 0,
            same = 0;
        while (i > 0 && j > 0) {
            const b = back[i * (m + 1) + j];
            if (state === 0) {
                at[i - 1] = j - 1;
                paired++;
                same += chain[i - 1] === row[j - 1];
                state = b & 3;
                i--;
                j--
            } else if (state === 1) {
                if (!(b & 4)) state = 0;
                j--
            } else {
                if (!(b & 8)) state = 0;
                i--
            }
        }
        const identity = paired ? same / paired : 0;
        return identity >= .95 && paired >= .8 * Math.min(n, m) ? { at, identity } : null
    };
    // What the app keeps of a chain, one entry per letter of the row, or null when the chain does not belong to it.
    SS.fitChain = (chain, row) => {
        const letters = Array.from(row).filter(x => !isGap(x)).join(''),
            hit = SS.matchChain(chain.seq, letters);
        if (!hit) return null;
        const exposure = Array(letters.length).fill(null),
            ca = Array(letters.length).fill(null),
            trust = Array(letters.length).fill(null),
            // Kept with the chain, since several rows may ask for it.
            all = chain.exposure ??= SS.exposure(chain);
        hit.at.forEach((j, i) => {
            if (j < 0) return;
            exposure[j] = round(all[i]);
            ca[j] = chain.residues[i].ca.map(round);
            trust[j] = chain.residues[i].b === null ? null : round(chain.residues[i].b)
        });
        return { name: '', chain: chain.id, identity: round(hit.identity), exposure, ca, trust, plddt: !!chain.plddt }
    };
    // Checks a structure that comes from a saved file.
    SS.safeShape = (s, letters) => {
        const list = (a, ok) => Array.isArray(a) && a.length === letters && a.every(x => x === null || ok(x));
        if (!s || typeof s !== 'object' || typeof s.name !== 'string' || typeof s.chain !== 'string' || !(s.identity >= 0 && s.identity <= 1)) return null;
        if (!list(s.exposure, x => typeof x === 'number' && x >= 0 && x <= 1) || !list(s.ca, x => Array.isArray(x) && x.length === 3 && x.every(v => Number.isFinite(v) && Math.abs(v) < 1e5))) return null;
        const trust = s.trust === undefined ? Array(letters).fill(null) : s.trust;
        if (!list(trust, x => typeof x === 'number' && x >= 0 && x <= 1e4)) return null;
        return { name: s.name.slice(0, 200), chain: s.chain.slice(0, 40), identity: s.identity, exposure: s.exposure, ca: s.ca, trust, plddt: !!s.plddt }
    };

    /* superposition */
    const middle = points => [0, 1, 2].map(k => points.reduce((s, p) => s + p[k], 0) / points.length);
    // The eigenvector of the largest eigenvalue of a symmetric 4 by 4 matrix, by Jacobi rotations.
    const leading = M => {
        const V = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => +(i === j)));
        for (let sweep = 0; sweep < 50; sweep++) {
            let off = 0;
            for (let p = 0; p < 3; p++)
                for (let q = p + 1; q < 4; q++) {
                    off += Math.abs(M[p][q]);
                    if (Math.abs(M[p][q]) < 1e-14) continue;
                    const h = (M[q][q] - M[p][p]) / (2 * M[p][q]),
                        t = (h < 0 ? -1 : 1) / (Math.abs(h) + Math.sqrt(h * h + 1)),
                        c = 1 / Math.sqrt(t * t + 1),
                        s = t * c;
                    for (let k = 0; k < 4; k++) [M[k][p], M[k][q]] = [c * M[k][p] - s * M[k][q], s * M[k][p] + c * M[k][q]];
                    for (let k = 0; k < 4; k++) [M[p][k], M[q][k]] = [c * M[p][k] - s * M[q][k], s * M[p][k] + c * M[q][k]];
                    for (let k = 0; k < 4; k++) [V[k][p], V[k][q]] = [c * V[k][p] - s * V[k][q], s * V[k][p] + c * V[k][q]]
                }
            if (off < 1e-12) break
        }
        const top = [0, 1, 2, 3].reduce((a, b) => M[b][b] > M[a][a] ? b : a);
        return V.map(r => r[top])
    };
    const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
        meanApart = (P, Q) => Math.sqrt(P.reduce((s, p, i) => s + apart(p, Q[i]) ** 2, 0) / P.length);
    // The turn and shift that bring points P closest to points Q, by least squares (Horn, 1987). It never mirrors.
    SS.superpose = (P, Q) => {
        const a = middle(P),
            b = middle(Q),
            S = [0, 1, 2].map(i => [0, 1, 2].map(j => P.reduce((s, p, k) => s + (p[i] - a[i]) * (Q[k][j] - b[j]), 0))),
            [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S,
            [w, x, y, z] = leading([
                [xx + yy + zz, yz - zy, zx - xz, xy - yx],
                [yz - zy, xx - yy - zz, xy + yx, zx + xz],
                [zx - xz, xy + yx, yy - xx - zz, yz + zy],
                [xy - yx, zx + xz, yz + zy, zz - xx - yy]
            ]),
            R = [
                [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
                [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)],
                [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z]
            ],
            move = p => R.map((r, i) => r[0] * (p[0] - a[0]) + r[1] * (p[1] - a[1]) + r[2] * (p[2] - a[2]) + b[i]);
        return { move, rmsd: meanApart(P.map(move), Q) }
    };

    // The number of the letter in each column of a row, or -1 for a gap.
    SS.letterNumbers = seq => {
        let n = 0;
        return Array.from(seq, x => isGap(x) ? -1 : n++)
    };
    // Distance of every residue from the reference residue in its column, after superposing the alpha carbons of all
    // columns that both rows have. With fit off, the coordinates are used as they are in the files.
    // Also gives the moved alpha carbons, for drawing.
    SS.structureDistances = (seqs, shapes, ref, fit = true) => {
        const at = seqs.map(SS.letterNumbers),
            // Without a reference structure there are no distances, but the others can still be drawn together.
            base = shapes[ref] ? ref : shapes.findIndex(Boolean),
            out = { distance: [], rmsd: [], pairs: [], moved: [] };
        seqs.forEach((_, r) => {
            const shape = shapes[r],
                none = () => Array(at[r].length).fill(null);
            if (!shape) {
                out.distance.push(none());
                out.rmsd.push(null);
                out.pairs.push(0);
                out.moved.push(null);
                return
            }
            const both = at[r].map((k, i) => [k < 0 ? null : shape.ca[k], at[base][i] < 0 ? null : shapes[base].ca[at[base][i]]]),
                shared = both.filter(([p, q]) => p && q),
                enough = shared.length >= 3,
                move = r !== base && fit && enough ? SS.superpose(shared.map(x => x[0]), shared.map(x => x[1])).move : p => p,
                real = base === ref && enough;
            out.moved.push(shape.ca.map(p => p && move(p)));
            out.distance.push(real ? both.map(([p, q]) => p && q ? apart(move(p), q) : null) : none());
            out.pairs.push(real ? shared.length : 0);
            out.rmsd.push(real ? meanApart(shared.map(x => move(x[0])), shared.map(x => x[1])) : null)
        });
        return out
    }
})();
