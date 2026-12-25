<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="Sequence Sonifier logo: a treble clef holding a DNA ladder and the letters A, C, G and T on a wavy staff" width="340">
  </picture>
</p>

<h1 align="center">Sequence Sonifier</h1>

<p align="center">Hear DNA, RNA and protein alignments. Arrange them as music, or listen to them as data.</p>

Sequence Sonifier is a web app that runs entirely in the browser. Each row of an alignment is a player and each column is a moment in time. Musicians get styles, a band mixer and a playable keyboard. Scientists get conservation, variants, periodicity and published property mappings beside the sound.

## Features

**Music view**
- Fifteen styles, a band mixer, rhythm and pattern editor, and frequency filters
- Live score on a wavy five-line staff, and a three-octave keyboard that lights up
- Tap tempo and live MIDI output
- Stereo WAV and MIDI export

**Science view**
- Opens with the direct mapping: every letter plays its own note, in its own column, with no band or effects
- Consensus share, Shannon entropy, low complexity, sequence periodicity
- Single nucleotide variants from VCF, CSV or TSV
- Two-sequence comparison: identity, difference list, one sequence per ear
- Five property mappings adapted from Martin, Meagher and Barker (2021), a region finder and a small listening experiment
- Print-ready figures (alignment, column profile, periodicity, notes): vector SVG and PDF, or PNG, JPG and TIFF at 300, 600 or 1200 dpi
- CSV, FASTA and project export

**Everywhere**
- Paste or drop FASTA, Clustal and Stockholm alignments, or fetch data (UniProt, ENA, NCBI, RNAcentral, Ensembl orthologs)
- Share links that carry settings, never sequences
- Work survives a refresh
- Light theme by default, dark on request
- Searchable help with worked examples

## Run it locally

There is no build step and there are no dependencies. Serve the folder with any static web server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Deploy

Copy the files to any static host that serves HTTPS. All paths are relative, so a sub-directory works too. With GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root* (a private repository needs a paid GitHub plan for Pages).

## Input

Aligned FASTA, Clustal, Stockholm, or one sequence per line. `.` and `-` are gaps, `*` is a silent stop. Short rows are padded at the end; the app does not align sequences. Limits: 64 sequences, 20,000 columns, 500,000 cells, 5 MB per file. Example files are in [`samples/`](samples/).

## Privacy

No server code, accounts, cookies, analytics or third-party scripts. Sequences and files stay in the browser. Fetching a record sends only the identifier or gene symbol to the chosen database. Work is held in session storage so that a refresh does not lose it, and goes when the tab closes. Only if the visitor ticks *Keep my work in this browser* does a copy stay in local storage. The theme choice is kept in local storage too.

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
| Tested in two common browsers | **Open**: tested in a Chromium browser only |
| HTTPS, stable public URL, maintained five years | **Open**: depends on hosting |

## Development

```bash
npm test
```

The tests need a current Node.js (written on version 26) and no packages. They run the shipped `studio.html` in a small stand-in for a browser page (`tests/helpers/`) and compare results with definitions, the published mapping table and a snapshot of the notes every example plays (`tests/playback.json`). Sound, drawing on screen and image export need a real browser.

| Path | Contents |
| --- | --- |
| `index.html`, `studio.html`, `help.html` | The three pages |
| `js/core/` | Pure logic with tests in `tests/` |
| `js/studio/` | Alignment model, music planner, synth, drawings, exports |
| `js/features/` | Views, keyboard, score, MIDI, drag and drop, comparison, sharing, figures, autosave |
| `js/data/` | Bundled public records and help topics |
| `css/`, `assets/` | Themes and logo |
| `tools/make_logo.py` | Traces `tools/logo-source.webp` into the logo SVG files (needs Pillow) |

## Data sources

Protein records from [UniProtKB](https://www.uniprot.org/help/license) (CC BY 4.0), with globin examples aligned offline using FAMSA. DNA and mRNA from NCBI Nucleotide. Short RNA from RNAcentral. Ortholog pairs from Ensembl. Accessions are kept in the FASTA headers.

## License

[MIT](LICENSE) © 2026 Georgios Pavlopoulos
