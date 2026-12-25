'use strict';
// help.html shows the same topics as the manual inside the studio.
(() => {
    const toc = document.getElementById('toc'),
        topics = document.getElementById('topics');
    SS_DOCS.forEach((topic, i) => {
        const id = 'topic-' + (i + 1),
            link = document.createElement('a'),
            section = document.createElement('section');
        link.href = '#' + id;
        link.textContent = topic.title;
        toc.append(link);
        section.id = id;
        section.className = 'topic';
        section.innerHTML = '<h2></h2>' + topic.html;
        section.querySelector('h2').textContent = topic.title;
        topics.append(section)
    });
    for (const [pmid, title] of [
            [34556048, 'Martin, Meagher and Barker (2021). Protein alignment sonification and user evaluation'],
            [9183531, 'Tiwari and colleagues. Three-base periodicity in DNA'],
            [23720385, 'Sequence determinants of protein architecture'],
            [18812177, 'Protein repeats by recurrent correlation'],
            [12136088, 'MAFFT: FFT for multiple alignment'],
            [41981150, 'FAMSA2: large protein alignments'],
            [1438297, 'Henikoff and Henikoff (1992). BLOSUM matrices'],
            [4566650, 'Zamyatnin (1972). Protein volume in solution'],
            [9465037, 'SantaLucia (1998). DNA nearest-neighbor energies']
        ]) {
        const item = document.createElement('li'),
            link = document.createElement('a');
        link.href = 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
        link.textContent = title + ' (PMID ' + pmid + ')';
        item.append(link);
        document.getElementById('refs').append(item)
    }
    // The topics are added after load, so jump to a linked topic now.
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
})();
