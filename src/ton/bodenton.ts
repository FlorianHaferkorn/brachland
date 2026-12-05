/**
 * BRACHLAND — Bodenton (D579): Schritt, Rolle, Landung und Abbremsen klingen nach dem Untergrund
 * (`spiel/untergrund.ts`) — je Klasse ein eigenes Band in `content/bodenwirkung.json`, Aufnahmen CC0 unter
 * `public/ton/boden/` (Herkunft `assets/HERKUNFT.md`, geschnitten mit `tools/bodentonbau.py`).
 *
 *  * `planeBodenklang` — rein (`tests/bodenwirkung.test.ts`): Band, Datei ohne direkte Wiederholung, Pegel nach
 *    Stärke (Stärke^exponent), Tonhöhe nach Stärke und Masse (stärker und schwerer klingt tiefer), ± Streuung.
 *  * `spieleBodenton` — über den Effekte-Bus des Kampftons (`kampfton.ts` `spieleDatei`): dieselben Regler
 *    (`lautstaerke-gesamt` × `lautstaerke-effekte`), dasselbe Entsperren, stumm im Hintergrund.
 */
import type { Bodenwirkung, Untergrundklasse } from '../data/schema.js';
import { BODENWIRKUNG, type Bodenereignis } from '../spiel/bodenereignis.js';
import { ladeDateien, spieleDatei, waehle } from './kampfton.js';

export interface Bodenklang { band: string; datei: string; pegel: number; rate: number }

const begrenze = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Klang eines Ereignisses auf einer Klasse; null, wenn er still bleibt (leiser Schritt, fehlendes Band). */
export function planeBodenklang(klasse: Untergrundklasse, e: Pick<Bodenereignis, 'art' | 'staerke' | 'masse'>,
  zufall: () => number = Math.random, zuletzt: Record<string, number> = {}, d: Bodenwirkung = BODENWIRKUNG): Bodenklang | null {
  const t = d.ton;
  if (e.art === 'schritt' && e.staerke < t.stillUnter) return null;
  const art = e.art === 'bremsen' ? 'schritt' : e.art;
  const band = `${klasse}-${art}`;
  const b = t.baender[band];
  if (!b) return null;
  const i = waehle(b.dateien.length, zuletzt[band], zufall);
  zuletzt[band] = i;
  const streuP = 1 + (zufall() * 2 - 1) * b.streuPegel;
  const streuH = Math.pow(2, ((zufall() * 2 - 1) * b.streuHalbton) / 12);
  // Abbremsen schleift: dasselbe Band, etwas tiefer, die Stärke aus dem abgebauten Tempo.
  const tiefer = e.art === 'bremsen' ? 0.9 : 1;
  const rate = Math.pow(e.staerke, -t.tonExponent) * Math.pow(Math.max(1, e.masse) / d.staerke.masseBezug, -t.masseExponent) * streuH * tiefer;
  return {
    band, datei: b.dateien[i],
    pegel: begrenze(b.pegel * Math.pow(e.staerke, t.exponent) * streuP, 0, 1),
    rate: begrenze(rate, t.rate.min, t.rate.max),
  };
}

const zuletzt: Record<string, number> = {};
let geladen = false;

/** Alle Bodentöne vorladen (beim Betreten der Welt; sie sind klein, zusammen gut 100 KB). */
export function ladeBodenton(): void {
  if (geladen) return;
  geladen = true;
  ladeDateien(BODENWIRKUNG.ordner, Object.values(BODENWIRKUNG.ton.baender).flatMap(b => b.dateien));
}

/** Ein Bodenereignis hörbar machen; `daempfung` 0…1 nach Abstand zur Kamera. */
export function spieleBodenton(klasse: Untergrundklasse, e: Bodenereignis, daempfung = 1): void {
  const plan = planeBodenklang(klasse, e, Math.random, zuletzt);
  if (!plan) return;
  spieleDatei(BODENWIRKUNG.ordner, plan.datei, plan.pegel * daempfung, plan.rate);
}
