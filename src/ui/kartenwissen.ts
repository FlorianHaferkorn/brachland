/**
 * BRACHLAND — Was gefundene Blätter auf der Karte zeigen (D916)
 *
 * Die Flurkarte zeigt den alten Almweg, das Pegelbuch, wie weit das Wasser hinter dem Wehr steht (D1772)
 * (`docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` §Wissen). Beides ist eine Zeichnung im Feldbuch, keine
 * Marke in der Welt, und erscheint nur, wer das Blatt im Beutel hat.
 *
 * Beide Linien kommen aus `content/kartenzeichnungen.json` (erzeugt von `tools/kartenzeichnungen.ts`). Ohne three.js und
 * React.
 */
import ZEICHNUNGEN_ROH from '../../content/kartenzeichnungen.json';
import { Kartenzeichnung } from '../data/schema.js';
import type { Weltdaten } from '../world/osm.js';
import { satzfassung } from '../spiel/saetze.js';

export const ZEICHNUNGEN: readonly Kartenzeichnung[] = Kartenzeichnung.array().parse(satzfassung('content/kartenzeichnungen.json', ZEICHNUNGEN_ROH));
const FARBEN = { blatt: '#d9c48f' };

export type Strecke = readonly [number, number, number, number];
export interface Kartenwissen { zeichnungen: readonly Kartenzeichnung[] }

/** Höhenlinie als Strecken in Rasterkoordinaten: Spalte und Zeile, Zellmitten auf ganzen Zahlen. */
export function hoehenlinie(hoehen: readonly (readonly number[])[], stand: number): Strecke[] {
  const strecken: Strecke[] = [];
  for (let j = 0; j + 1 < hoehen.length; j++) for (let i = 0; i + 1 < hoehen[j].length; i++) {
    const a = hoehen[j][i], b = hoehen[j][i + 1], c = hoehen[j + 1][i + 1], d = hoehen[j + 1][i];
    if (![a, b, c, d].every(Number.isFinite)) continue;
    const schnitt: [number, number][] = [], t = (von: number, bis: number) => (stand - von) / (bis - von);
    if (a < stand !== b < stand) schnitt.push([i + t(a, b), j]);
    if (b < stand !== c < stand) schnitt.push([i + 1, j + t(b, c)]);
    if (d < stand !== c < stand) schnitt.push([i + t(d, c), j + 1]);
    if (a < stand !== d < stand) schnitt.push([i, j + t(a, d)]);
    for (let k = 0; k + 1 < schnitt.length; k += 2) strecken.push([...schnitt[k], ...schnitt[k + 1]]);
  }
  return strecken;
}

export function kartenwissen(beutel: Readonly<Record<string, number>>, region: { id: string } | undefined): Kartenwissen {
  return { zeichnungen: ZEICHNUNGEN.filter(z => z.region === region?.id && (beutel[z.gegenstand] ?? 0) > 0) };
}

/** Über die Karte, unter die Marken. `kante` in Gerätepixeln wie bei `zeichneKarte`. */
export function zeichneKartenwissen(ctx: CanvasRenderingContext2D, welt: Pick<Weltdaten, 'bbox'>, kante: number, wissen: Kartenwissen, farben = FARBEN, strichmass = 1): void {
  const fein = kante / 460 * strichmass;
  ctx.save();
  const [sued, west, nord, ost] = welt.bbox;
  const zuPixel = ([lat, lon]: readonly number[]) => [(lon - west) / (ost - west) * kante, (nord - lat) / (nord - sued) * kante] as const;
  ctx.globalAlpha = 1;
  ctx.strokeStyle = farben.blatt;
  ctx.lineWidth = 1.6 * fein;
  for (const z of wissen.zeichnungen) {
    ctx.setLineDash([5 * fein, 3 * fein]);
    ctx.beginPath();
    z.linie.forEach((p, k) => (k ? ctx.lineTo(...zuPixel(p)) : ctx.moveTo(...zuPixel(p))));
    ctx.stroke();
    if (!z.kreuz) continue;
    const [x, y] = zuPixel(z.kreuz), r = 5 * fein;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  ctx.restore();
}

export const wissenslegende = (w: Kartenwissen, farben = FARBEN): { farbe: string; text: string }[] =>
  w.zeichnungen.map(z => ({ farbe: farben.blatt, text: z.legende }));
