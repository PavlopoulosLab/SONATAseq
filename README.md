<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="SONATAseq logo: a treble clef holding a DNA ladder and the letters A, C, G and T on a wavy staff" width="340">
  </picture>
</p>

<h1 align="center">SONATAseq</h1>

<p align="center"><b>S</b>onification <b>O</b>f <b>N</b>ucleotide and <b>A</b>mino acid sequences <b>T</b>hrough <b>A</b>lignments</p>

<p align="center"><i>Listen to the sounds of life hidden in sequences</i></p>

<p align="center">Hear DNA, RNA and protein alignments. Arrange them as music, or listen to them as data.</p>

SONATAseq is a web app that runs entirely in the browser. Each row of an alignment is a player and each column is a moment in time. Musicians get styles, a band mixer and a playable keyboard. Scientists get conservation, variants, periodicity and published property mappings beside the sound.

## Features

**I am a musician**
- Fifteen styles, a band mixer, rhythm and pattern editor, and frequency filters
- Live score on a wavy five-line staff, and a three-octave keyboard that lights up
- Tap tempo and live MIDI output
- Stereo WAV and MIDI export
- Sheet music as MusicXML, for MuseScore, Sibelius, Finale and Dorico

**I am a BioMedical Scientist**
- Opens with the direct mapping: all sequences sound together, every letter plays its own note, in its own column, with no band or effects
- Consensus share, Shannon entropy, low complexity, sequence periodicity
- Single nucleotide variants from VCF, CSV or TSV
- Note mappings from molecular properties: water affinity and residue size for proteins, purines and pyrimidines or base pairing for DNA and RNA
- A fit score for any mapping, against BLOSUM62 (with a Mantel test) or transitions and transversions
- Codon listening in one or all three reading frames, and nearest-neighbor helix stability
- Two-sequence comparison: identity, difference list, one sequence per ear
- An alignment viewer with nine protein and five nucleotide palettes (Clustal X, Zappo, Taylor, hydrophobicity, BLOSUM62, identity, color-blind safe), sequence logo, row sorting, motif search in PROSITE style and a full-window view
- A folded map of the whole alignment along a Hilbert curve, with more folds for longer sequences and a ring at the current column
- One press to open NCBI BLAST with a chosen sequence filled in
- Five property mappings adapted from Martin, Meagher and Barker (2021), a region finder and a small listening experiment
- Print-ready figures (alignment, column profile, periodicity, notes): vector SVG and PDF, or PNG, JPG and TIFF at 300, 600 or 1200 dpi
- CSV and FASTA export

**Everywhere**
- A front page that plays insulin, hemoglobin, mitochondrial DNA or your own name
- A choice of 25 instruments for each sequence
- Paste or drop FASTA, Clustal and Stockholm alignments, or fetch data (UniProt, ENA, NCBI, RNAcentral, Ensembl orthologs)
- Share links that carry settings, never sequences
- Share settings as a link or QR code. It carries settings and at most the number of a bundled example, never your sequences. Links made on `localhost` work only on that computer
- Undo and redo, and sessions saved to one readable JSON file with every parameter
- A panel that lists the parameters behind whatever is playing
- Work survives a refresh
- Dark theme by default, with a light theme one click away
- Searchable help with worked examples

## Vision and hearing

SONATAseq is suitable for people with low vision or blindness, and for people who are hard of hearing or deaf. The **Explorer** (`explore.html`) offers every result as text, as a picture and as sound.

- **Low vision or blindness:** full keyboard control, spoken position and jumps through your own screen reader or braille display, a written summary, a few-second sound overview, a text view of 20, 40 or 80 letters per line, large type, and dark and light themes
- **Hard of hearing or deaf:** everything the Explorer plays is also drawn as bars and written as text, its pitches stay between 220 and 1250 Hz, and no result needs both ears
- **For everyone:** findings are saved with their evidence and a note, then exported as a plain text report or a CSV table

It has not yet been tried by blind, low-vision or hard of hearing researchers, or checked with a screen reader or braille display. The Studio's alignment is a drawing that screen readers cannot read, so use the Explorer instead.

## Run it locally

There is no build step and there are no dependencies. Serve the folder with any static web server:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open <http://localhost:8000>. The `--bind` part keeps the folder private to your computer. Without it, anyone on the same network can browse it.

## Deploy

Copy the four HTML pages with `assets`, `css`, `js` and `samples` to any static host that serves HTTPS. Leave out `.git`, `tests`, `tools` and any local notes. All paths are relative, so a sub-directory works too. With GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root* (a private repository needs a paid GitHub plan for Pages).

### Security headers

Each page already carries a content security policy that allows only its own scripts and, in the Studio, the five sequence databases. Two protections work only as headers, so set them on the host if it allows that:

```
Content-Security-Policy: frame-ancestors 'none'
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000
```

GitHub Pages does not let you set headers.

## Input

Aligned FASTA, Clustal, Stockholm, or one sequence per line. `.` and `-` are gaps, `*` is a silent stop. Short rows are padded at the end; the app does not align sequences. Limits: 64 sequences, 20,000 columns, 500,000 cells, 5 MB per file. Example files are in [`samples/`](samples/).

## Privacy

No server code, accounts, cookies, analytics or third-party scripts. Sequences and files stay in the browser unless you send one to BLAST. Fetching a record sends only the identifier or gene symbol to the chosen database. The one exception is *BLAST at NCBI*: after a confirmation, it sends the letters of one chosen sequence, without its name. Work is held in session storage so that a refresh does not lose it, and goes when the tab closes. Only if the visitor ticks *Keep my work in this browser* does a copy stay in local storage. The theme choice is kept in local storage too.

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
| `js/features/` | Views, keyboard, score, MIDI, drag and drop, comparison, note mapping, sharing, sheet music, figures, autosave, undo |
| `js/data/` | Bundled public records and help topics |
| `css/`, `assets/` | Themes and logo |
| `tools/make_logo.py` | Traces `tools/logo-source.webp` into the logo SVG files (needs Pillow) |
| `tools/make_home_art.mjs` | Draws the front page artwork from the studio's own data |

## Data sources

Protein records from [UniProtKB](https://www.uniprot.org/help/license) (CC BY 4.0), with globin examples aligned offline using FAMSA. DNA and mRNA from NCBI Nucleotide. Short RNA from RNAcentral. Ortholog pairs from Ensembl. Accessions are kept in the FASTA headers.

Palette rules: Clustal X as documented by Jalview, Taylor (1997), hydropathy from Kyte and Doolittle (1982), color-blind safe set by Okabe and Ito.

Property values: BLOSUM62 (Henikoff and Henikoff 1992), residue volumes (Zamyatnin 1972, via IMGT), DNA stacking energies (SantaLucia 1998, unified set) and RNA stacking energies (Xia et al. 1998, from the Turner 2004 table of the Nearest Neighbor Database).

## License

[MIT](LICENSE) © 2026 Georgios Pavlopoulos
