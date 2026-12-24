/** D1089–D1093: Fehler abseits der Zielbild-Kameras sind ohne Schalter behoben, Gestaltung bleibt hinter einem. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
(globalThis as { location?: unknown }).location = { search: '?weltlook=1' };
const { BODENLICHT_AN, DACHFARBE_AN, LAUB_NUR_AM_BAUM, LICHTUNGSGRAS_AN, PFLANZENLICHT_AN } = await import('../src/world/echt.js');
const { lichtungswuchs } = await import('../src/world/grasteppich.js');
const { gesperrt, wiesenanteil } = await import('../src/world/bauwerke.js');
const { ziegelfarbe } = await import('../src/world/hausausbau.js');

test('Behebungen sind Vorgabe, das Wiesengras nicht', () => {
  assert.ok(PFLANZENLICHT_AN && DACHFARBE_AN && LAUB_NUR_AM_BAUM);
  assert.ok(!LICHTUNGSGRAS_AN && !BODENLICHT_AN);
});

test('Dächer mit Dunststich im Luftbild bleiben braun bis grau', () => {
  for (const c of ['#807c87', '#928186', '#b57c7d']) {
    const f = ziegelfarbe(c, .5);
    assert.ok(f.r >= f.g && f.g >= f.b, `${c} wird violett`);
  }
});

test('Fichtentrieb: eine Nadel ist breiter als ein Bildpunkt', () => {
  const b = readFileSync('public/material/wald-fichtentrieb.webp');
  assert.equal(b.toString('latin1', 12, 16), 'VP8X');
  const breite = 1 + b.readUIntLE(24, 3), kachelMeter = .9;
  assert.ok(kachelMeter / (breite / 4) <= .002, `${(4000 * kachelMeter / breite).toFixed(1)} mm je Bildpunkt`);
});

test('Gras: unter der Krone licht, auf der Lichtung geschlossen und höher', () => {
  const [unten] = lichtungswuchs(.22, .3, -3, .5), [frei, hoch] = lichtungswuchs(.22, .3, Infinity, .5);
  assert.equal(unten, .22);
  assert.ok(frei > .8 && hoch > .4 && hoch < .6);
  let vorher = 0;
  for (let r = -2; r < 8; r += .25) { const [d] = lichtungswuchs(.22, .3, r, .5); assert.ok(d >= vorher); vorher = d; }
});

test('Wiese an der Felsmulde: kein Sprung am Scheibenrand, frei bis zum Terrassenfuß', () => {
  let vorher = 0;
  for (let r = 0; r < 40; r += .5) {
    const a = wiesenanteil(-801 + r, 600.5);
    assert.ok(a - vorher < .1 && a >= vorher, `Sprung bei ${r} m`);
    if (!gesperrt(-801 + r, 600.5, 'streu')) assert.equal(a, 1);
    vorher = a;
  }
  assert.equal(wiesenanteil(-801, 600.5), 0); assert.equal(vorher, 1);
});
