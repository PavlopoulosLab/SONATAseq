'use strict';
// Finds record identifiers in a text and links them to the database they come from.
(() => {
    const SS = globalThis.SS ||= {};
    const SOURCES = [
        ['URS[0-9A-F]{10}', 'RNAcentral', id => 'https://rnacentral.org/rna/' + id],
        ['MIMAT\\d{7}', 'miRBase', id => 'https://www.mirbase.org/mature/' + id],
        ['ENS[A-Z]{0,4}[GTP]\\d{11}', 'Ensembl', id => 'https://www.ensembl.org/id/' + id],
        ['(?:NC|NM|NR|NG|NT|NW|XM|XR)_\\d{6,12}(?:\\.\\d+)?', 'NCBI Nucleotide', id => 'https://www.ncbi.nlm.nih.gov/nuccore/' + id],
        ['(?:NP|XP|YP|WP)_\\d{6,12}(?:\\.\\d+)?', 'NCBI Protein', id => 'https://www.ncbi.nlm.nih.gov/protein/' + id],
        // The accession pattern that UniProt publishes.
        ['[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2}', 'UniProt', id => 'https://www.uniprot.org/uniprotkb/' + id + '/entry']
    ];
    const ANY = new RegExp('(?<![A-Za-z0-9_])(?:' + SOURCES.map(s => '(' + s[0] + ')').join('|') + ')(?![A-Za-z0-9_])', 'g');

    // The text in pieces: { text } or { text, url, source }.
    SS.sourceLinks = text => {
        const out = [];
        let last = 0;
        for (const m of String(text).matchAll(ANY)) {
            const [, source, url] = SOURCES[m.slice(1).findIndex(Boolean)];
            if (m.index > last) out.push({ text: text.slice(last, m.index) });
            out.push({ text: m[0], source, url: url(m[0]) });
            last = m.index + m[0].length
        }
        if (last < text.length) out.push({ text: text.slice(last) });
        return out
    };
    const safe = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    SS.sourceHtml = text => SS.sourceLinks(String(text)).map(x => x.url ? `<a href="${x.url}" target="_blank" rel="noopener noreferrer" title="Open this record at ${x.source}">${x.text}</a>` : safe(x.text)).join('')
})();
