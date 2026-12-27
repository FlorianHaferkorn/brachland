/**
 * BRACHLAND — Was gefundene Blätter auf der Karte zeigen (D916)
 *
 * Die Flurkarte zeigt den alten Almweg, das Pegelbuch, was bei welchem Wasserstand herausschaut
 * (`docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` §Wissen). Beides ist eine Zeichnung im Feldbuch, keine
 * Marke in der Welt, und erscheint nur, wer das Blatt im Beutel hat.
 *
 * Der Almweg kommt aus `content/kartenzeichnungen.json` (erzeugt von `tools/kartenzeichnungen.ts`), die Wasserstände aus
 * dem Höhenraster und der `flutlinie` der Region. Ohne three.js und React.
 */
import ZEICHNUNGEN_ROH from '../../content/kartenzeichnungen.json';
import { Kartenzeichnung } from '../data/schema.js';
import type { Weltdaten } from '../world/osm.js';

export const ZEICHNUNGEN: readonly Kartenzeichnung[] = Kartenzeichnung.array().parse(ZEICHNUNGEN_ROH);
export const PEGELBUCH = 'pegelbuch';
/** Abstand der Wasserstände unter der Flutlinie in Metern. */
export const PEGELSTUFE = 5;
const FARBEN = { blatt: '#d9c48f', pegel: '#7fb4cc' };

export type Strecke = readonly [number, number, number, number];
export interface Kartenwissen { zeichnungen: readonly Kartenzeichnung[]; /** Wasserstände in m ü. NN, der höchste zuerst. */ pegel: readonly number[] }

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

export function kartenwissen(beutel: Readonly<Record<string, number>>, region: { id: string; flutlinie?: number } | undefined, tiefster: number): Kartenwissen {
  const zeichnungen = ZEICHNUNGEN.filter(z => z.region === region?.id && (beutel[z.gegenstand] ?? 0) > 0), pegel: number[] = [];
  if (region?.flutlinie !== undefined && (beutel[PEGELBUCH] ?? 0) > 0) for (let h = region.flutlinie; h > tiefster; h -= PEGELSTUFE) pegel.push(h);
  return { zeichnungen, pegel };
}

/** Über die Karte, unter die Marken. `kante` in Gerätepixeln wie bei `zeichneKarte`. */
export function zeichneKartenwissen(ctx: CanvasRenderingContext2D, welt: Pick<Weltdaten, 'bbox' | 'hoehen'>, kante: number, wissen: Kartenwissen, farben = FARBEN, strichmass = 1): void {
  const zelle = kante / welt.hoehen.length, fein = kante / 460 * strichmass;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = farben.pegel;
  if (wissen.pegel.length) {
    // Ein einziger Pfad, sonst scheint an den Zellkanten ein Gitter durch.
    ctx.globalAlpha = .16;
    ctx.beginPath();
    welt.hoehen.forEach((reihe, j) => reihe.forEach((h, i) => { if (h < wissen.pegel[0]) ctx.rect(i * zelle, j * zelle, zelle, zelle); }));
    ctx.fill();
  }
  wissen.pegel.forEach((stand, stufe) => {
    ctx.globalAlpha = stufe ? .45 : 1;
    ctx.lineWidth = (stufe ? .7 : 1.4) * fein;
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of hoehenlinie(welt.hoehen, stand)) {
      ctx.moveTo((x0 + .5) * zelle, (y0 + .5) * zelle);
      ctx.lineTo((x1 + .5) * zelle, (y1 + .5) * zelle);
    }
    ctx.stroke();
  });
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

export const wissenslegende = (w: Kartenwissen, farben = FARBEN): { farbe: string; text: string }[] => [
  ...w.zeichnungen.map(z => ({ farbe: farben.blatt, text: z.legende })),
  ...(w.pegel.length ? [{ farbe: farben.pegel, text: `Wasserstand ${w.pegel[0]} m, darunter alle ${PEGELSTUFE} m` }] : []),
];
