"""Packs the mature sequences of miRBase (public domain) into js/data/mirbase.js.

Get https://www.mirbase.org/download/mature.fa, then: python3 tools/make_mirna.py mature.fa 23.1
"""
import sys
from pathlib import Path

source, release = sys.argv[1:3]
species = {}
for record in Path(source).read_text().lstrip('>').split('\n>'):
    head, *lines = record.split('\n')
    name, accession, *words = head.split()
    code, rest = name.split('-', 1)
    organism = ' '.join(words[:-1])
    species.setdefault(code, (organism, []))[1].append(f"{rest} {int(accession.removeprefix('MIMAT'))} {''.join(lines).strip()}")
text = '\n'.join(line for code, (organism, rows) in species.items() for line in [f'>{code} {organism}', *rows])
assert '`' not in text and '\\' not in text and '$' not in text
out = Path(__file__).parent.parent / 'js/data/mirbase.js'
out.write_text("'use strict';\n// Mature microRNAs of miRBase " + release + ', public domain. Made by tools/make_mirna.py. Loaded only when a microRNA is looked up.\n(globalThis.SS ||= {}).MIRBASE = `' + text + '`;\n')
print(out, len(species), 'species')
