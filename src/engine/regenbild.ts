/** D1666. Abbildung des Wetterzustands ohne eigenen Kalender oder Wasserspeicher. */
import daten from '../../content/regenbild.json';
import type { Regenbilddaten } from '../data/schema.js';
import { PHYSIK } from './physik.js';
import { WETTERWERTE, type Wetterzustand } from './wetter.js';
import { falltempoLuft } from './windphysik.js';

export const REGENWERTE: Regenbilddaten = daten;
export type Regenstoff = keyof typeof daten.stoffe;
type Wasser = Pick<Wetterzustand, 'regenMmH' | 'bodennaesse'>;
const anteil = (a: number) => Math.min(1, Math.max(0, a));

/** Windweg in m je m Fallhöhe bei erreichtem Endtempo. Wie für die
 * Windkopplung des freien Regens steht die mittlere Tropfenklasse für
 * das Gemisch. Ortswind in m/s, ohne Umströmung der einzelnen Häuser. */
const klassen = daten.fall.tropfen;
const tropfen = klassen[Math.floor(klassen.length / 2)];
const falltempo = falltempoLuft(tropfen.durchmesserMm / 1000, PHYSIK.wasserdichte, tropfen.cw);
export const schlagregenneigung = (windMs: number) => windMs / falltempo;

export function sichtbaresWasser(w?: Wasser): number {
  return w ? anteil((w.bodennaesse - daten.rest) / (1 - daten.rest)) : 0;
}

/** D1597 rückwärts ab der Sichtbarkeitsschwelle. -ln(1-Nässe) mal
 * filmMm ergibt die gespeicherte Wassersäule in mm. Auf Asphalt als
 * Zufluss aus einer gesetzten Zahl von Muldenflächen angenähert.
 * Der Überlauf begrenzt die Höhe erst an der jeweiligen Senke. */
export function strassenvorratM(boden: number): number {
  const mm = -Math.log1p(-Math.min(1 - Number.EPSILON, anteil(boden))) * WETTERWERTE.wasser.filmMm;
  return mm * daten.asphalt.einzugsverhaeltnis / 1000;
}

/** Im dünnen Film fällt der Bodenspeicher wie exp(-t / bodenH).
 * Potenzieren ersetzt dort die Zeitkonstante. Näherung bei Sättigung,
 * dafür auch nach Zeitsprung ohne erfundene Vorgeschichte rekonstruierbar.
 * Auftreffender Regen benetzt die Oberfläche schon vor der Sättigung. */
export function stoffnaesse(art: Regenstoff, boden: number, regen: number): number {
  const rest = anteil(boden) ** (WETTERWERTE.wasser.bodenH / daten.stoffe[art].trockenH);
  return rest + (1 - rest) * anteil(regen);
}

/** Manning-Strickler für den dünnen laufenden Film zwischen den Senken.
 * Breites Gerinne, hydraulischer Radius ≈ Tiefe. Wirksamer Einzug als
 * Setzung statt einer Einzugsgebietskarte. Q/b in m²/s, Ergebnis in m.
 * Unterhalb des Mindestgefälles begrenzt der Überlauf den Rückhalt separat. */
export function laufhoehe(regenMmH: number, gefaelle: number): number {
  const m = daten.mulde;
  const q = Math.max(0, regenMmH) / 3_600_000 * m.einzugM2 / m.laufbreiteM;
  return (q * PHYSIK.gerinnerauheit / Math.sqrt(Math.max(m.mindestGefaelle, gefaelle))) ** .6;
}

/** Unpolarisiertes Licht bei senkrechtem Einfall aus Luft. */
export const WASSER_F0 = ((daten.mulde.brechzahl - 1) / (daten.mulde.brechzahl + 1)) ** 2;

/** Vom offenen Rand her fluten. Die niedrigste erreichbare Schwelle
 * begrenzt den Spiegel. Nachbarn wie im Dreiecksnetz von lod.aufNetz,
 * also keine Abkürzung quer durch den Rücken zwischen zwei Senken.
 * Eingabe quadratisches Gitter in m, Ausgabe Rückhalt bis Überlauf in m. */
export function* fuelleMulden(h: Float32Array, n: number): Generator<void, Float32Array> {
  const tiefe = new Float32Array(h.length).fill(-1);
  const rand: number[] = [];
  const pegel = (i: number) => h[i] + tiefe[i];
  function besuche(i: number, schwelle: number) {
    if (tiefe[i] >= 0) return;
    tiefe[i] = Math.max(0, schwelle - h[i]);
    let j = rand.length;
    while (j > 0) {
      const eltern = (j - 1) >> 1;
      if (pegel(rand[eltern]) <= pegel(i)) break;
      rand[j] = rand[eltern];
      j = eltern;
    }
    rand[j] = i;
  }
  for (let i = 0; i < n; i++) {
    besuche(i, -Infinity);
    besuche(h.length-1-i, -Infinity);
    besuche(i*n, -Infinity);
    besuche(i*n+n-1, -Infinity);
  }
  let block = 0;
  while (rand.length) {
    // Arbeit unabhängig vom Gelände in feste Portionen teilen.
    if (++block > 512) { block = 1; yield; }
    const i = rand[0], ende = rand.pop()!;
    if (rand.length) {
      let j = 0;
      while (2*j+1 < rand.length) {
        let k = 2*j+1;
        if (k+1 < rand.length && pegel(rand[k+1]) < pegel(rand[k])) k++;
        if (pegel(ende) <= pegel(rand[k])) break;
        rand[j] = rand[k];
        j = k;
      }
      rand[j] = ende;
    }
    const p = pegel(i), x = i % n;
    if (x > 0) besuche(i-1, p);
    if (x < n-1) besuche(i+1, p);
    if (i >= n) {
      besuche(i-n, p);
      if (x < n-1) besuche(i-n+1, p);
    }
    if (i < h.length-n) {
      besuche(i+n, p);
      if (x > 0) besuche(i+n-1, p);
    }
  }
  return tiefe;
}
