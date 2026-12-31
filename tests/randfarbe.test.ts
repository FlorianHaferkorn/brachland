/** D1806. Farbe unter durchsichtigen Rändern: dieselben Bytes wie die alte Rechnung über das ganze Bild. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fuelleFarbe } from '../src/world/alphamips.js';

/** Die Fassung bis zum 31.12.2026, jede Runde über alle Pixel. Nur als Vergleich. */
function jedesPixel(d: Uint8Array, b: number, h: number, runden: number): void {
  const deck = new Uint8Array(b * h);
  for (let i = 0; i < b * h; i++) deck[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  const nachbarn = [-1, 1, -b, b];
  for (let r = 0; r < runden; r++) {
    const neu: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
      const i = y * b + x;
      if (deck[i]) continue;
      let n = 0, rr = 0, gg = 0, bb = 0;
      for (let k = 0; k < 4; k++) {
        const j = i + nachbarn[k];
        if (j < 0 || j >= b * h || (k < 2 && Math.floor(j / b) !== y) || !deck[j]) continue;
        n++; rr += d[j * 4]; gg += d[j * 4 + 1]; bb += d[j * 4 + 2];
      }
      if (n) { d[i * 4] = rr / n; d[i * 4 + 1] = gg / n; d[i * 4 + 2] = bb / n; neu.push(i); }
    }
    for (const i of neu) deck[i] = 1;
  }
}

/** Fester Zufall, damit ein Fehler wiederkehrt. */
const wuerfel = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

test('Gleiche Bytes bei jeder Form, Dichte und Rundenzahl', () => {
  let verschieden = 0;
  for (const [b, h] of [[1, 1], [1, 9], [9, 1], [2, 2], [7, 5], [32, 32], [61, 40]] as const) for (const dichte of [0, .002, .05, .5, .97, 1]) for (const runden of [0, 1, 2, 4, 9]) {
    const w = wuerfel(b * 1000 + h * 10 + runden + Math.round(dichte * 100)), bild = new Uint8Array(b * h * 4);
    for (let i = 0; i < b * h; i++) { for (let k = 0; k < 3; k++) bild[i * 4 + k] = w() * 256; bild[i * 4 + 3] = w() < dichte ? 1 + w() * 254 : 0; }
    const alt = bild.slice(), neu = bild.slice(); jedesPixel(alt, b, h, runden); fuelleFarbe(neu, b, h, runden);
    assert.deepEqual(neu, alt, `${b} × ${h}, Dichte ${dichte}, ${runden} Runden`);
    if (Buffer.compare(bild, neu)) verschieden++;
  }
  assert.equal(verschieden, 59, 'So viele Fälle füllen etwas, sonst prüft der Vergleich nichts');
});
