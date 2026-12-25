import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/share.js';
import '../js/core/tap.js';
import '../js/core/compare.js';
import '../js/core/validate.js';
import '../js/core/midiout.js';

const SS = globalThis.SS;

test('settings survive a share-link round trip, including non-ASCII mode names', () => {
  const state = { c: { tempo: '96', mode: 'I · Hydrophobicity' }, s: { t: 'lib', i: 0 } };
  const text = SS.encodeSettings(state);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(SS.decodeSettings(text), state);
});

test('a damaged or oversized share link is rejected', () => {
  assert.equal(SS.decodeSettings('%%%'), null);
  assert.equal(SS.decodeSettings('bm90IGpzb24'), null);
  assert.equal(SS.decodeSettings(SS.encodeSettings([1, 2])), null);
  assert.equal(SS.decodeSettings('A'.repeat(20001)), null);
});

test('tap tempo averages recent taps, clamps and resets after a pause', () => {
  assert.equal(SS.tapTempo([0]), null);
  assert.equal(SS.tapTempo([0, 500, 1000, 1500]), 120);
  assert.equal(SS.tapTempo([0, 100]), 320);
  assert.equal(SS.tapTempo([0, 1900]), 40);
  assert.equal(SS.tapTempo([0, 500, 4000]), null);
  assert.equal(SS.tapTempo([0, 500, 4000, 4600]), 100);
});

test('pair comparison ignores gaps and counts differences by column', () => {
  assert.deepEqual(SS.comparePair('ACGT-A', 'ACCTGA'), { compared: 5, identical: 4, identity: 0.8, diff: [2] });
  assert.deepEqual(SS.comparePair('--', 'AC'), { compared: 0, identical: 0, identity: null, diff: [] });
});

test('a note map from a project file is accepted only if it holds letters and MIDI notes', () => {
  assert.deepEqual(SS.safeMap({ A: 60, C: -1 }), { A: 60, C: -1 });
  assert.equal(SS.safeMap({ "A');alert(1)//": 60 }), null);
  assert.equal(SS.safeMap({ A: '60"><img>' }), null);
  assert.equal(SS.safeMap({ A: 400 }), null);
  assert.equal(SS.safeMap(null), null);
});

test('MIDI output gives each instrument a channel and puts drums on channel 10', () => {
  const voices = { Piano: 0, Flute: 73, Drums: 0 };
  const channels = new Map();
  const piano = SS.midiMessages({ sound: 'Piano', p: 60, v: 1 }, voices, channels);
  assert.deepEqual(piano.on, [[0xc0, 0], [0x90, 60, 110]]);
  assert.deepEqual(piano.off, [0x80, 60, 0]);
  const again = SS.midiMessages({ sound: 'Piano', p: 62, v: 2 }, voices, channels);
  assert.deepEqual(again.on, [[0x90, 62, 127]]);
  const flute = SS.midiMessages({ sound: 'Flute', p: 72, v: 0.5 }, voices, channels);
  assert.deepEqual(flute.on, [[0xc1, 73], [0x91, 72, 55]]);
  const drum = SS.midiMessages({ sound: 'Drums', p: 36, v: 0.5 }, voices, channels);
  assert.deepEqual(drum.on[1], [0x99, 36, 55]);
});

test('MIDI output drops notes once all 15 pitched channels are taken', () => {
  const voices = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['v' + i, i]));
  const channels = new Map();
  const sent = Object.keys(voices).map(sound => SS.midiMessages({ sound, p: 60, v: 1 }, voices, channels));
  assert.equal(sent.filter(Boolean).length, 15);
  assert.equal(sent[15], null);
});
