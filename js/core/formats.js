'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const CLUSTAL = /^(CLUSTAL([WXO]|(?=[\s(])|$)|(MUSCLE|PROBCONS|T-COFFEE|MAFFT|KALIGN|PRANK|FAMSA)\b.*align)/i,
        STOCKHOLM = /^#\s*STOCKHOLM/i;

    // Rows come in blocks; a name continues the same row in the next block.
    function readBlocks(lines, format, firstLine) {
        const rows = new Map();
        let block = new Set;
        lines.forEach((line, i) => {
            if (/^[\s*:.]*$/.test(line)) return block = new Set;
            if (format === 'Stockholm' && line.startsWith('#')) return;
            const [name, ...parts] = line.trim().split(/\s+/);
            if (format === 'Clustal' && parts.length > 1 && /^\d+$/.test(parts.at(-1))) parts.pop();
            if (!parts.length) throw Error('Line ' + (firstLine + i) + ' of the ' + format + ' file has a name but no sequence.');
            if (block.has(name)) throw Error('The name ' + name + ' appears twice in one block of the ' + format + ' file.');
            block.add(name);
            rows.set(name, (rows.get(name) || '') + parts.join(''))
        });
        if (!rows.size) throw Error('The ' + format + ' file holds no sequences.');
        const [[first, sequence]] = rows;
        for (const [name, s] of rows)
            if (s.length !== sequence.length) throw Error('The ' + format + ' file is incomplete: ' + name + ' has ' + s.length + ' columns and ' + first + ' has ' + sequence.length + '.');
        return Array.from(rows, ([name, s]) => '>' + name + '\n' + s).join('\n')
    }

    // Clustal and Stockholm text becomes FASTA. Anything else passes through.
    SS.toFasta = text => {
        const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/),
            head = lines.findIndex(l => l.trim()),
            title = head < 0 ? '' : lines[head].trim(),
            format = STOCKHOLM.test(title) ? 'Stockholm' : CLUSTAL.test(title) ? 'Clustal' : null;
        if (!format) return { text, format };
        let body = lines.slice(head + 1);
        const end = format === 'Stockholm' ? body.findIndex(l => l.trim() === '//') : -1,
            more = end >= 0 && body.slice(end + 1).some(l => l.trim());
        if (end >= 0) body = body.slice(0, end);
        const result = { text: readBlocks(body, format, head + 2), format };
        if (more) result.note = 'The file holds several alignments. Only the first was read.';
        return result
    }
})();
