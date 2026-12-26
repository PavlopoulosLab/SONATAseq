<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="Nucleotune logo: a treble clef holding a DNA ladder and the letters A, C, G and T on a wavy staff" width="340">
  </picture>
</p>

<h1 align="center">Nucleotune</h1>

<p align="center">Hear DNA, RNA and protein sequences and their alignments</p>

<p align="center"><i>Listen to the sounds of life hidden in sequences</i></p>

<p align="center">A source of ideas for musicians. A working tool for biomedical scientists, including those with low vision or hearing loss.</p>

Nucleotune is a web app that runs entirely in the browser. Each row of an alignment is a player and each column is a moment in time. Musicians get styles, a mixer, a note editor and a playable keyboard. Scientists get conservation, variants, periodicity and published property mappings beside the sound.

## Run it on your computer

You need a current browser and Python 3, which only serves the files. There is nothing to build or install. Tested in Chromium browsers only so far.

**1. Get the files.** With Git:

```bash
git clone https://github.com/PavlopoulosLab/Nucleotune.git
cd Nucleotune
```

Without Git: press the green **Code** button on GitHub, choose **Download ZIP**, unpack it and open a terminal in that folder.

**2. Start it.**

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, type `py` in place of `python3`. The `--bind` part keeps the folder private to your computer. Without it, anyone on the same network can browse it.

**3. Open <http://localhost:8000>** and press Play insulin.

| Page | Address |
| --- | --- |
| Front page | <http://localhost:8000> |
| Studio, with alpha globins loaded | <http://localhost:8000/studio.html?lib=0> |
| Explorer, for screen reader, braille and keyboard | <http://localhost:8000/explore.html> |
| Help | <http://localhost:8000/help.html> |

**To stop,** press Ctrl+C in the terminal. **To update,** run `git pull` and reload the page.

If something goes wrong:

- **Address already in use:** another program has port 8000. Use another number, such as 8080, in the command and in the address.
- **Blank page or missing parts:** open the `http://localhost` address, not the file itself. Opening `index.html` by double-click is not supported.
- **No sound:** press Play once, since browsers wait for a click before they allow sound. Then check the volume in the app and on the computer.
- **Old version after an update:** reload with Ctrl+Shift+R, or Cmd+Shift+R on a Mac.

The bundled examples work without an internet connection. Fetching records and BLAST need one.

## Find your way in the Studio

The Studio asks who you are, **I am a musician** or **I am a BioMedical Scientist**, and keeps the same frame for both:

- **In the middle** is what you look at, and it stays there: the alignment, plain for musicians and with everything known about it for scientists. Musicians also have the moving **Score**, where they start, and the **Sheet music**
- **On the left** is one menu of five words, in the same order in both views. On a phone it is at the bottom
- **On the right** is a panel with the sections of the word you chose, one open at a time. The arrow at its top makes it wider
- **Everything folds.** Press the open menu word again to close the panel, or a section heading to close the section. The small arrow under the menu leaves only its icons
- **At the bottom** is the play bar: Play, Stop, an 8-second preview, the position, for musicians a piano that opens above it, Loop and Volume
- **Menu**, at the top, has sessions, sharing, Help and the light theme

| Menu | Sections |
| --- | --- |
| **Sequences** | Open sequences (library, your own data, lookup by ID or microRNA name, tours, BLAST), Rows you hear, Range and search ⁴, Conserved stretches and tree ², Variants ² |
| **Sound** | Style and tempo ³, Key and harmony ¹, Rhythm and rests ¹, Mixer, Effects ¹ |
| **Notes** | Find the best notes, Note map, Note editor ¹, From a tune to a sequence ¹, Letter groups ², Which notes sound ² |
| **Analyze** | Statistics ², Repeats and melody, Compare two sequences ², Protein annotations ², Protein structures ², Find regions ², Molecular properties ², Listening studies ² |
| **Export** | Sound and video, Sheet music and MIDI ¹, Figures ², Tables and sequences ² |

¹ musician view only, ² scientist view only, ³ called Listening mode and tempo in the scientist view, which has no styles, ⁴ called Range in the musician view, which has no search. Places saved in the Explorer appear under Sequences as Findings from the Explorer.

## Features

**I am a musician**
- Fifteen styles, a rhythm and pattern editor, and frequency filters
- Live score on a wavy five-line staff, and a three-octave keyboard that lights up
- A mixer: a strip for each sequence, the chords, the bass and the drums, each with level, live meter, pan, tone, echo, reverb, mute and solo, and a master strip
- A note editor: change, move, add or remove single notes on a piano roll. The sequence never changes, and the scientist view always plays the data without edits
- Studio effects for the whole mix: reverb, echo in time with the music, chorus, warmth, bass, treble and fades, with ready-made sounds
- Play along on the piano, the computer keys or a MIDI keyboard, kept in key if you like, and record it as a part of the piece. Count-in and click track
- Tempo by number or by name, in both views, and live MIDI output
- Stereo WAV, separate tracks in one ZIP, MIDI, spectrogram and video export
- A full score on real staves that follows the music, on a dark or a light page, saved as PDF, or as MusicXML for MuseScore, Sibelius, Finale and Dorico
- A sound forecast that scores key, harmony and melody before you press Play, and compares palettes
- From a tune to a sequence: write note names or use the part you recorded, and every note becomes the letter whose note is nearest in the map
- Find the best notes: tries thousands of note mappings, uses the one with the highest forecast and recommends several others, for proteins also a balance between smooth sound and similar amino acids staying close

**I am a BioMedical Scientist**
- Opens arranged, like the musician view. In the Direct listening mode, all sequences sound together, every letter plays its own note, in its own column, with no band or effects
- A preview of the whole alignment in 8 seconds, as one tone for the rows you hear, then its conserved stretches one by one
- Choice of the rows you hear, and a neighbor joining tree beside the alignment to hear one branch against another
- Domains, sites, folds and disease variants from UniProt and AlphaMissense predictions, seen and heard, with any listed variant played beside the normal protein
- Repeats by self-similarity, local rhythm by wavelets, rows compared as melodies, and three-base word signatures
- Consensus share, Shannon entropy, low complexity, sequence periodicity
- Single nucleotide variants from VCF, CSV or TSV
- Note mappings from molecular properties: water affinity and residue size for proteins, purines and pyrimidines or base pairing for DNA and RNA
- A fit score for any mapping, against BLOSUM62 (with a Mantel test) or transitions and transversions
- Rare codons held longer, after the codon usage of human, mouse, *Escherichia coli* or yeast
- A reference tone, a steady note on the home note of the key, to judge the letters against, and a line saying how many of them keep their mapped note
- Codon listening in one or all three reading frames, with an instrument for each frame, start and stop cues and frames that fall silent after a stop codon (after Temple 2017), and nearest-neighbor helix stability
- Two-sequence comparison: identity, difference list, one sequence per ear
- An alignment viewer with twelve protein and five nucleotide palettes (Clustal X, Zappo, Taylor, hydrophobicity, helix, strand and turn propensity, BLOSUM62, identity, color-blind safe), shading by conservation or by a share of rows, conservation, consensus and occupancy under the letters, the whole alignment as one picture, sequence logo, row sorting, motif search in PROSITE style and a full-window view
- One press to open NCBI BLAST with a chosen sequence filled in
- Five property mappings adapted from Martin, Meagher and Barker (2021), a region finder and a small listening experiment
- Letter groups of your own for the group mappings, or the published ones of Dayhoff and Murphy
- Protein structures from PDB or mmCIF files, or by PDB code or UniProt accession: superposed in 3D, with a marker that walks along each chain as the music plays. Solvent exposure or the distance from a reference structure can set loudness or roughness, and exposure also pitch. A structure without an alignment plays its own sequence
- How sure a structure is, heard as roughness: B-factors from an experiment, or pLDDT from a predicted model, where the scale turns round
- Hear the tree itself: every branch a note that begins where the branch begins, lasts as long as it, and rises in pitch away from the root
- Uncertain letters such as X, B, Z or N heard as a rougher tone
- A user study kit: two tasks after Martin, Meagher and Barker (2021), three presentations in balanced order, scored answers, NASA TLX workload and a results table. You recruit the people
- Print-ready figures (alignment, column profile, periodicity, notes, spectrogram): vector SVG and PDF, or PNG, JPG and TIFF at 300, 600 or 1200 dpi
- CSV and FASTA export

**Everywhere**
- The alignment expands to the whole window. So does the musician's sheet music, which zooms from 50% to 300%
- An explanation for every control: a short tooltip under the pointer or the Tab key, and all of it with What is this? in the Menu, also on a touch screen
- A front page that plays insulin, hemoglobin, mitochondrial DNA or your own name
- 34 examples to start from: single proteins, DNA and RNA, and alignments of several species, with links to their sources
- Guided tours: hear the sickle cell change, or make a song from insulin. Two listening lessons on mutations
- The sound scores shown before anything plays, if you want them
- A choice of 25 instruments for each sequence
- Paste or drop FASTA, Clustal and Stockholm alignments, or fetch data (UniProt, ENA, NCBI, RNAcentral, Ensembl orthologs)
- microRNAs by name, such as hsa-miR-21-5p, a whole family such as hsa-let-7, or one microRNA across species: 74,463 mature sequences of miRBase 23.1 come with the app, so this works offline
- Look up a UniProt accession in AlphaFold DB to load a protein's sequence and its predicted structure together
- Share settings as a link or QR code. It carries settings and at most the number of a bundled example, never your sequences. Links made on `localhost` work only on that computer
- Undo and redo, and sessions saved to one readable JSON file with every parameter
- A panel that lists the parameters behind whatever is playing
- Work survives a refresh
- Dark theme by default, with a light theme one click away
- Searchable help with worked examples

## Vision and hearing

Nucleotune is suitable for people with low vision or blindness, and for people who are hard of hearing or deaf. The **Explorer** (`explore.html`) is the plain-text way into an alignment: every column in words, one line of sound, and nothing to set up. The Studio is where you decide how an alignment sounds. The two hand the same alignment back and forth, so you can start in either.

- **Low vision or blindness:** full keyboard control, spoken position and jumps through your own screen reader or braille display, a written summary, a few-second sound overview, a text view of 20, 40 or 80 letters per line, large type, and dark and light themes
- **Hard of hearing or deaf:** everything the Explorer plays is also drawn as bars and written as text, its pitches stay between 220 and 1250 Hz, and no result needs both ears
- **Judging the pitch:** Hear the scale, or the T key, plays a fully variable, a half conserved and a fully conserved column, and a quiet midpoint tone can run under the overview, after Putra and Setiawan (2024)
- **For everyone:** findings are saved with their evidence and a note, then exported as a plain text report or a CSV table, or handed to the Studio, where each one gets a button that plays that place

It has not yet been tried by blind, low-vision or hard of hearing researchers, or checked with a screen reader or braille display. The Studio's alignment is a drawing that screen readers cannot read, so use the Explorer instead.

## Deploy

To put it online for others, copy the four HTML pages with `assets`, `css`, `js` and `samples` to any static host that serves HTTPS. Leave out `.git`, `tests`, `tools` and any local notes. All paths are relative, so a sub-directory works too. With GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root* (a private repository needs a paid GitHub plan for Pages, and the site itself is normally public even then).

### Security headers

Each page already carries a content security policy that allows only its own scripts and, in the Studio, the five sequence databases and two structure databases. Two protections work only as headers, so set them on the host if it allows that:

```
Content-Security-Policy: frame-ancestors 'none'
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000
```

GitHub Pages does not let you set headers.

## Input

Aligned FASTA, Clustal, Stockholm, or one sequence per line. Protein structures as PDB or mmCIF, up to 30 MB each. `.` and `-` are gaps, `*` is a silent stop. Short rows are padded at the end; the app does not align sequences. Limits: 64 sequences, 20,000 columns, 500,000 cells, 5 MB per file. Example files are in [`samples/`](samples/).

## Privacy

No server code, accounts, cookies, analytics or third-party scripts. Sequences and files stay in the browser unless you send one to BLAST. Fetching a record or a structure sends only the identifier or gene symbol to the chosen database. The one exception is *BLAST at NCBI*: after a confirmation, it sends the letters of one chosen sequence, without its name. Work is held in session storage so that a refresh does not lose it, and goes when the tab closes. Only if the visitor ticks *Keep my work in this browser* does a copy stay in local storage. The theme choice is kept in local storage too.

## NAR Web Server Issue checklist

Measured against the [submission guidelines](https://academic.oup.com/nar/pages/Submission_Webserver) as read on 25 December 2026. Check the page again before any submission.

| Requirement | Status |
| --- | --- |
| Free, no login or e-mail | Met |
| Sample data loads with one click | Met |
| Help with result interpretation and live sample outputs | Met (`help.html`) |
| Standard license shown on the landing page | Met (MIT) |
| User data kept private | Met: processed in the browser |
| No tracking or third-party cookies | Met: no cookies at all |
| Analyzes user data, not a static portal | Met |
| Tested in two common browsers | **Open**: tested in a Chromium browser only, at phone, tablet and desktop sizes. Not yet on a real phone |
| HTTPS, stable public URL, maintained five years | **Open**: depends on hosting |

## Development

```bash
npm test
```

The tests need a current Node.js (written on version 26) and no packages. They run the shipped `studio.html` and `explore.html` in a small stand-in for a browser page (`tests/helpers/`) and compare results with definitions, the published mapping table and a snapshot of the notes every example plays (`tests/playback.json`). Sound, drawing on screen and image export need a real browser.

| Path | Contents |
| --- | --- |
| `index.html`, `studio.html`, `explore.html`, `help.html` | The four pages |
| `js/core/` | Pure logic with tests in `tests/` |
| `js/studio/` | Alignment model, music planner, synth, drawings, exports |
| `js/features/` | Views, keyboard, playing along, video, tours, score, MIDI, drag and drop, comparison, note mapping, sharing, sheet music, figures, autosave, undo |
| `js/data/` | Bundled public records and help topics |
| `css/`, `assets/` | Themes and logo |
| `tools/make_logo.py` | Traces `tools/logo-source.webp` into the logo SVG files (needs Pillow) |
| `tools/make_mirna.py` | Packs the mature sequences of miRBase into `js/data/mirbase.js` |
| `tools/make_home_art.mjs` | Draws the front page artwork from the studio's own data |

## Data sources

Protein records from [UniProtKB](https://www.uniprot.org/) ([CC BY 4.0](https://www.uniprot.org/help/license); [The UniProt Consortium 2026](https://doi.org/10.1093/nar/gkag1225)), with globin examples aligned offline using FAMSA2 ([Gudyś et al. 2026](https://doi.org/10.1038/s41587-026-03095-3)). DNA and other RNA from [NCBI Nucleotide](https://www.ncbi.nlm.nih.gov/nuccore/). Short RNA from [RNAcentral](https://rnacentral.org/). Mature microRNAs from [miRBase](https://www.mirbase.org/) 23.1 (public domain). Ortholog pairs from [Ensembl](https://www.ensembl.org/). Accessions are kept in the FASTA headers.

Palette rules: [Clustal X as documented by Jalview](https://www.jalview.org/help/html/colourSchemes/clustal.html), [Taylor (1997)](https://doi.org/10.1093/protein/10.7.743), hydropathy from [Kyte and Doolittle (1982)](https://doi.org/10.1016/0022-2836%2882%2990515-0), helix, strand and turn propensities from Chou and Fasman (1978) ([AAindex](https://www.genome.jp/entry/aaindex:CHOP780201)), conservation after [Livingstone and Barton (1993)](https://doi.org/10.1093/bioinformatics/9.6.745), color-blind safe set by [Okabe and Ito](https://jfly.uni-koeln.de/color/).

Property values: BLOSUM62 ([Henikoff and Henikoff 1992](https://doi.org/10.1073/pnas.89.22.10915)), residue volumes ([Zamyatnin 1972](https://doi.org/10.1016/0079-6107%2872%2990005-3), via [IMGT](https://www.imgt.org/IMGTeducation/Aide-memoire/_UK/aminoacids/abbreviation.html)), DNA stacking energies ([SantaLucia 1998](https://doi.org/10.1073/pnas.95.4.1460), unified set) and RNA stacking energies ([Xia et al. 1998](https://doi.org/10.1021/bi9809425), from the Turner 2004 table of the [Nearest Neighbor Database](https://rna.urmc.rochester.edu/NNDB/)).

Annotations come from [UniProtKB](https://www.uniprot.org/), and predicted effects from AlphaMissense ([Cheng et al. 2023](https://doi.org/10.1126/science.adg7492)) through the [AlphaFold Protein Structure Database](https://alphafold.ebi.ac.uk/), when you ask for them. AlphaMissense Copyright (2023) DeepMind Technologies Limited, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A shortened beta globin entry with predictions for three positions is bundled for the tour.

Ideas for sound: reading frames, cues and the mutation lessons after [Temple (2017)](https://doi.org/10.1186/s12859-017-1632-x), fold as note length and loudness after [Yu and Buehler (2020)](https://doi.org/10.1063/1.5133026), exposure as pitch after [Bywater and Middleton (2016)](https://doi.org/10.1016/j.heliyon.2016.e00175), and the word signature after [Medina Rodríguez et al. (DNA Symphony, 2013)](https://rmedinar.github.io/publications/p5-05-11-2013). None of their program code is used, and they have not endorsed this app.

Letter groups: [Murphy, Wallqvist and Levy (2000)](https://doi.org/10.1093/protein/13.3.149) as listed in [Biopython](https://biopython.org/), and [Dayhoff's six classes](https://doi.org/10.1093/sysbio/syab027). Roughness near 70 Hz after [Fastl and Zwicker](https://doi.org/10.1007/978-3-540-68888-4). Workload: NASA Task Load Index ([Hart and Staveland 1988](https://doi.org/10.1016/S0166-4115%2808%2962386-9)).

Structures: solvent exposure after [Shrake and Rupley (1973)](https://doi.org/10.1016/0022-2836%2873%2990011-9), relative to the largest areas of [Tien et al. (2013)](https://doi.org/10.1371/journal.pone.0080635). Superposition after [Horn (1987)](https://doi.org/10.1364/JOSAA.4.000629). Each chain is measured alone. In three hemoglobin entries, exposure agreed with Biopython 1.89 (*r* = 0.999, largest difference 0.031 on a scale from 0 to 1), and so did the superposition (RMSD 0.733 Å). Structures come from the [RCSB Protein Data Bank](https://www.rcsb.org/) and the [AlphaFold Protein Structure Database](https://alphafold.ebi.ac.uk/) (CC BY 4.0) when you ask for them. None are bundled.

Codon usage: counted from the [codon usage database](https://www.kazusa.or.jp/codon/) of [Nakamura, Gojobori and Ikemura (2000)](https://doi.org/10.1093/nar/28.1.292) for human, mouse, *Escherichia coli* W3110 and *Saccharomyces cerevisiae*, as relative adaptiveness ([Sharp and Li 1987](https://doi.org/10.1093/nar/15.3.1281)).

Reference tones follow [Putra and Setiawan (2024)](https://doi.org/10.7717/peerj-cs.2275), who found that several reference tones lower the error in reading a value by ear. Hearing a tree itself follows the idea of [Boutin and de Vienne (2017)](https://hal.science/hal-01893569). Structure confidence: B-factors as deposited, and pLDDT as defined by [Jumper et al. (2021)](https://doi.org/10.1038/s41586-021-03819-2).

Sound forecast: harmony uses the interval class index of [Huron (1994)](https://doi.org/10.2307/40285624); equal weights for key, harmony and melody are our choice.

## License

The code is [MIT](LICENSE) © 2026 Georgios Pavlopoulos.

The five property mappings and the tasks of the user study kit are adapted from Martin EJ, Meagher TR, Barker D (2021), *Using sound to understand protein sequence data: new sonification algorithms for protein sequences and multiple sequence alignments*, BMC Bioinformatics 22:456, [doi:10.1186/s12859-021-04362-7](https://doi.org/10.1186/s12859-021-04362-7), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: Web Audio instruments in place of Sonic Pi, adjustable spacing and direction, editable letter groups, tones for uncertain letters, a second gap rule, and made-up sequences in the tasks. None of their program code is used. Nucleotune is independent of that study, and its authors have not endorsed it. Please cite them if you use these mappings.

Bundled records keep the licenses of their sources, listed above.
