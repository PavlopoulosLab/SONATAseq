// Draws the front page artwork from the studio's own data: node tools/make_home_art.mjs
import { writeFileSync } from 'node:fs';
import { openStudio } from '../tests/helpers/studio.js';

const root = new URL('../', import.meta.url),
    COLOURS = { A: '#36c9b4', C: '#7fb0f2', G: '#ab90ee', T: '#f68b42', U: '#f68b42' },
    // Amino acids in four groups, from water-avoiding to water-loving.
    GROUPS = [['FMILV', COLOURS.A], ['CWATG', COLOURS.C], ['SPYHQ', COLOURS.G], ['NEKDR', COLOURS.T]];

function strip(rows, protein) {
    const high = 60 / rows.length,
        paths = new Map;
    rows.forEach((row, j) => Array.from(row).forEach((x, i) => {
        const fill = protein ? GROUPS.find(g => g[0].includes(x))?.[1] : COLOURS[x];
        if (fill) paths.set(fill, (paths.get(fill) ?? '') + `M${i} ${+(j * high).toFixed(2)}h.8v${+(high - (rows.length > 1 ? 2 : 0)).toFixed(2)}h-.8z`)
    }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} 60" preserveAspectRatio="none">${Array.from(paths, ([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('')}</svg>\n`
}

const { run } = openStudio();
for (const [name, open] of [
    ['alpha-globins', 'pick(0)'],
    ['mitochondrial-dna', 'pick(2)'],
    ['variant-walk', 'demo(1)'],
    ['casein', 'pick(6)'],
    ['insulin', 'pick(7)'],
    ['gfp', 'pick(10)'],
    ['silk', 'pick(12)'],
    ['histone', 'pick(8)'],
    ['telomere', 'pick(17)'],
    ['huntingtin', 'pick(21)'],
    ['pax6', "openPair(ensCache['PAX6 protein'], 0, 'PAX6 protein')"]
]) {
    run(`(${open}, 1)`);
    writeFileSync(new URL(`assets/home/${name}.svg`, root), strip(run('rows.map(r => r.seq.slice(0, 160))'), run('kind') === 'Protein'));
    console.log(name, run("$('length').textContent"), run("val('style')"))
}
run('(pick(0), 1)');
run("($('from').value = 1, $('to').value = 120, range(), 1)");
writeFileSync(new URL('assets/home/figure.svg', root), run("SS.toSvg(figure('alignment'))"));
