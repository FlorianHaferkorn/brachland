/** D1822, D1823 · Haarfarbe, Jackenstoff und Leinentasche der neu geschneiderten Brachgängerin (`?gangkleid=1`). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Document, Primitive } from '@gltf-transform/core';
import sharp from 'sharp';
import { gestaltPfad, haarbraun } from '../src/spieler/held.js';
// @ts-expect-error Werkzeug ohne Typen
import { bereit, io } from '../tools/schneiderei/einkleiden.mjs';
// @ts-expect-error Werkzeug ohne Typen
import { abriebort, BEREICHE, KANTE, RUHIG } from '../tools/schneiderei/gaengerabrieb.mjs';

const W = { koerper: 'w', kleid: 'waldlaeufer' } as const, NEU = process.env.GANGKLEID ?? 'public' + gestaltPfad(W, true);
await bereit;
const lade = async (datei: string): Promise<Primitive> => ((await io.read(datei)) as Document).getRoot().listMeshes().flatMap(m => m.listPrimitives()).find(p => p.getAttribute('_SAUM'))!;

test('D1822: Ihr Braun wechselt nur bei ihr und nur mit dem Schalter', () => {
  const sie = { koerper: 'w', haarfarbe: '#423325' } as const;
  assert.equal(haarbraun(sie, true), '#4f3927'); assert.equal(haarbraun(sie, false), '#423325');
  assert.equal(haarbraun({ ...sie, koerper: 'm' }, true), '#423325'); assert.equal(haarbraun({ ...sie, eigen: 'w-magd' }, true), '#423325'); assert.equal(haarbraun({ ...sie, haarfarbe: '#c9a36a' }, true), '#c9a36a', 'Gewählte Farben bleiben');
});

test('D1823: Die Plätze auf der Abriebkarte überlappen nicht', () => {
  const k = BEREICHE.map(({ wo, platz }: { wo: number[]; platz: number[] }) => [platz[0]!, platz[1]!, platz[0]! + (wo[2]! - wo[0]!) * platz[2]!, platz[1]! + (wo[3]! - wo[1]!) * platz[2]!]);
  k.forEach((a: number[], i: number) => { assert(a[2]! <= KANTE && a[3]! <= KANTE, 'Platz ' + i + ' ragt hinaus'); for (const b of k.slice(i + 1)) assert(a[2]! <= b[0]! || b[2]! <= a[0]! || a[3]! <= b[1]! || b[3]! <= a[1]!, 'Platz ' + i + ' überlappt'); });
});

test('D1823: Nur Jacke und Schulterbesatz tragen den Abrieb, Tasche und Hose nicht', async () => {
  const p = await lade(NEU), U = p.getAttribute('TEXCOORD_0')!, V = p.getAttribute('TEXCOORD_1')!, L = p.getAttribute('_LAGE')!; let drauf = 0, jacke = 0;
  for (let i = 0; i < L.getCount(); i++) { const lage = Math.floor(L.getScalar(i) + .5), v = V.getElement(i, []), soll = lage ? RUHIG : abriebort(...(U.getElement(i, []).map(x => x * .15) as [number, number]));
    assert(Math.hypot(v[0]! - soll[0], v[1]! - soll[1]) < .003, `Ecke ${i}, Lage ${lage}`); if (!lage) { jacke++; if (soll !== RUHIG) drauf++; } }
  assert(drauf / jacke > .7, `nur ${(100 * drauf / jacke).toFixed(0)} % der Jacke auf der Karte`);
});

/** D1825: Die erste Karte trug die Faltenschatten der Studie. Auf anderen Falten sahen sie wie Brandflecken aus. */
test('D1825: Die Abriebkarte trägt nur Abrieb an Kanten, kein Licht und keinen Schatten', async () => {
  const m = (await lade(NEU)).getMaterial()!; assert.deepEqual(m.getExtras(), { abrieb: true });
  const { data, info } = await sharp(m.getOcclusionTexture()!.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true }); assert.equal(info.width, KANTE);
  const feld = (x0: number, y0: number, x1: number, y1: number) => { let s = 0, q = 0, n = 0, tief = 9; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = (data[3 * (y * KANTE + x)]! / 127.5) ** 2; s += v; q += v * v; n++; tief = Math.min(tief, v); } const mittel = s / n; return { mittel, streu: Math.sqrt(Math.max(0, q / n - mittel ** 2)) / mittel, tief }; };
  const { wo, platz } = BEREICHE[0] as { wo: number[]; platz: number[] }, [x, y] = [platz[0]!, platz[1]!], [b, h] = [(wo[2]! - wo[0]!) * platz[2]!, (wo[3]! - wo[1]!) * platz[2]!], an = (u: number, v: number) => [Math.round(x + u * b), Math.round(y + v * h)] as const;
  const mitte = feld(...an(.1, .15), ...an(.4, .6)), rand = feld(823, 30, 829, 260), alles = feld(...an(0, 0), ...an(1, 1)); // `rand`: Rückennaht, sie läuft auf der Karte senkrecht.
  assert(mitte.streu < .08, 'Ruhige Fläche fleckig: ' + mitte.streu.toFixed(3)); assert(mitte.mittel > .95 && mitte.mittel < 1.1, 'Mittel ' + mitte.mittel.toFixed(2));
  assert(alles.tief > .7, /* knapp unter 1 schwingt nur die Bildverdichtung */ 'Dunkle Stelle in der Karte: ' + alles.tief.toFixed(2)); assert(rand.mittel > mitte.mittel + .04, `Naht ${rand.mittel.toFixed(2)}, Fläche ${mitte.mittel.toFixed(2)}`);
  const r = Math.floor(RUHIG[0] * KANTE); assert(Math.abs(data[3 * (r * KANTE + r)]! - 128) <= 2, 'Ruhiger Punkt ist neutral');
});
