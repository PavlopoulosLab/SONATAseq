'use strict';
// Finds microRNAs by name in the packed copy of miRBase: a line ">hsa Homo sapiens", then lines "miR-21-5p 76 UAGC...".
(() => {
    const SS = globalThis.SS ||= {},
        WELL_KNOWN = ['hsa', 'mmu', 'rno', 'bta', 'gga', 'xtr', 'dre', 'dme', 'cel', 'ath', 'osa'],
        rank = x => (WELL_KNOWN.indexOf(x.code) + 1 || WELL_KNOWN.length + 1);
    let kept = null;

    SS.mirnas = text => {
        if (kept?.text === text) return kept.list;
        const list = [];
        let code = '',
            species = '';
        for (const line of text.split('\n')) {
            const [first, second, seq] = line.split(' ');
            if (first[0] === '>') {
                code = first.slice(1);
                species = line.slice(first.length + 1)
            } else list.push({ name: code + '-' + first, id: 'MIMAT' + second.padStart(7, '0'), seq, species, code, low: first.toLowerCase() })
        }
        kept = { text, list };
        return list
    };

    // One name: an accession, a full name, a human gene such as MIR21, or part of a name, with or without the species.
    function matches(word, list, codes) {
        const asked = word.toLowerCase().replace(/^mir(\d)/, 'hsa-mir-$1'),
            exact = list.filter(x => x.id.toLowerCase() === asked || x.code + '-' + x.low === asked);
        if (exact.length) return exact;
        const [, code, base, arm] = /^(?:([a-z0-9]+)-(?=[a-z]))?(.+?)(-[35]p)?$/.exec(asked) ?? [],
            known = codes.has(code),
            stem = known || !code ? base : code + '-' + base;
        if (!stem || !/^[a-z0-9-]+$/.test(stem)) return [];
        // let-7 also stands for let-7a and let-7a-2, miR-21 for miR-21a, and never for miR-210.
        const fits = new RegExp('^' + stem + (/\d$/.test(stem) ? '[a-z]*' : '') + '(-\\d+)?' + (arm ?? '(-[35]p)?') + '$');
        return list.filter(x => (!known || x.code === code) && fits.test(x.low)).map((x, i) => [x, i]).sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([x]) => x)
    }

    SS.findMirna = (query, text) => {
        const list = SS.mirnas(text),
            codes = new Set(list.map(x => x.code)),
            found = new Set,
            missing = [];
        for (const word of query.split(/[\s,;]+/).filter(Boolean)) {
            const hits = matches(word, list, codes);
            if (!hits.length) missing.push(word);
            for (const x of hits) found.add(x)
        }
        return { found: [...found].map(({ name, id, seq, species }) => ({ name, id, seq, species })), missing }
    };
    SS.mirnaArm = name => /-([35]p)$/.exec(name)?.[1] ?? ''
})();
