/** Bestand der Bergwiese (D1461, `?bergwiese=0` schaltet sie ab): welche Pflanze in welcher Zelle steht. Renderfrei, aus fester Saat; derselbe Fleck trägt bei jedem Besuch dieselben Pflanzen. */
import type { Krautstandort } from './hofkraut.js';
import { wertrauschen } from './wandschaden.js';
import type { DORFWIESE } from './dorfwiese.js';
import daten from '../../content/dorfheute.json';

export const WIESENARTEN = ['rispe', 'altgras', 'schafgarbe', 'salbei', 'klee', 'margerite', 'hahnenfuss'] as const;
export type Wiesenart = (typeof WIESENARTEN)[number] | 'wildeMoehre';
/** Kantenlänge der Pflanzzelle in Metern; je Zelle steht höchstens eine Pflanze. */
export const WIESENZELLE = .62;
/** Bis hier stehen die Pflanzen; ab `WIESE_NAH` das leichte Netz. */
export const WIESE_WEIT = 34, WIESE_NAH = 11;
/** Der Westwind legt die Wiese, wie im Halmteppich. */
export { WINDRICHTUNG } from '../engine/windphysik.js';

/** Welcher Anteil der Pflanzen in dieser Entfernung noch steht: Zum Rand hin lichtet sich der Bestand, statt als Kante zu enden. */
export const bestandsanteil = (weit: number) => 1 - .82 * weich(9, WIESE_WEIT, weit);

export interface Wiesenpflanze { /** Los für das Ausdünnen, 0 bis 1. */ los: number; art: number; x: number; y: number; z: number; dreh: number; mass: number; nurBild?: boolean }

const zufall = (x: number, z: number, k: number) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const weich = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const BLUETEN = WIESENARTEN.slice(2);

/** D1536. Bis 12 m um die Figur gilt D1461 einschließlich des Loses und
 * der kameraabhängigen Netzwahl. Danach trägt nur bis 16 m noch das
 * Detailnetz bei (4 m Übergabe und 3 m Kamerasaum als Setzungen). */
export const WIESE_UNVERAENDERT = 12, WIESE_UEBERGABE = 16;
export function nahanteil(weit: number, kamera: number): number {
  if (kamera >= WIESE_NAH || weit >= WIESE_UEBERGABE) return 0;
  if (weit <= WIESE_UNVERAENDERT) return 1;
  const uebergabe = weich(WIESE_UNVERAENDERT, WIESE_UEBERGABE, weit);
  return (1 - uebergabe) * weich(0, 3 * uebergabe, WIESE_NAH - kamera);
}

/** Blüten. Das Los am Rand der geschützten Nähe bleibt erhalten. Der sichtbare
 * Anteil schrumpft um die feste Wurzel, der tatsächliche Wuchs bleibt gleich.
 * Setzung in m: Ende 31–34, je 2 m zum Ein- und Auslaufen. Die lineare
 * Mitte hält den bisherigen Höchstwert von 6 % je m trotz kürzerem Weg. */
export function wiesenmass(weit: number, los: number): number {
  if (los > bestandsanteil(Math.min(weit, WIESE_UNVERAENDERT))) return 0;
  if (weit <= WIESE_UNVERAENDERT) return 1;
  const ende = WIESE_WEIT - 3 * los, rampe = 2;
  if (weit >= ende) return 0;
  const weg = weit - WIESE_UNVERAENDERT, rest = ende - weit;
  const strecke = ende - WIESE_UNVERAENDERT - rampe;
  if (weg < rampe) return 1 - weg * weg / (2 * rampe * strecke);
  if (rest < rampe) return rest * rest / (2 * rampe * strecke);
  return (rest - rampe / 2) / strecke;
}

/** D1536. Rispen und Altgras behalten bis zur Auslese ihren vollen Umriss.
 * Erst hinter der bisherigen Losgrenze endet die Deckung stetig. Setzung
 * .32 im Losraum bei maximal .82 × 1.5 / 25 je m, also mindestens 6,5 m
 * für die ganze Blende. Am Außenrand zählt die alte Höhe als Flächenanteil,
 * weil D1461 selbst beim Schrumpfen ein bildpunktbreites Band zeichnet.
 * Beide Schranken separat nehmen, damit sich die Steigungen nicht addieren. */
export function strohmass(weit: number, los: number): number {
  if (weit <= WIESE_UNVERAENDERT) return Number(los <= bestandsanteil(weit));
  if (los > bestandsanteil(WIESE_UNVERAENDERT) || weit >= WIESE_WEIT) return 0;
  const auslese = weich(0, .32, los - bestandsanteil(weit));
  const rand = weich(.72 * WIESE_WEIT, WIESE_WEIT, weit);
  return Math.sqrt(1 - Math.max(auslese, rand));
}

/** Höchstens eine Pflanze pro Zelle. Die ganzen getroffenen Quadrate
 * liegen im um die Zelldiagonale vergrößerten Kreis. */
export const wiesenplatz = (radius: number) => Math.ceil(Math.PI * (radius / WIESENZELLE + Math.SQRT2) ** 2);

/** Höhe der Halme in Zügen quer zum Hang, 0 (kurz) bis 1 (hoch). Hohe Züge tragen Rispen und Altgras. */
export const wuchszug = (x: number, z: number) => weich(.30, .72, .62 * wertrauschen(x * .13 + z * .05, z * .19 - x * .04, 61) + .38 * wertrauschen(x * .47, z * .47, 62));

export function wieseInZelle(ix: number, iz: number, ort: Krautstandort, dorf?: typeof DORFWIESE): Wiesenpflanze | null {
  const x = (ix + zufall(ix, iz, 1)) * WIESENZELLE, z = (iz + zufall(ix, iz, 2)) * WIESENZELLE, los = zufall(ix, iz, 3), zug = wuchszug(x, z);
  if (dorf) {
    const anteil = dorf.anteil(x, z);
    if (anteil && ort.biom(x, z) === 'siedlung') {
      // D1635. Durch Tritt lückig, Wildkräuter in Gruppen. Niedrige Horste
      // und die meisten Halme trägt weiterhin das gemeinsame Grasraster.
      const horst = dorf.zug(x, z, zug);
      if (los >= anteil * (.17 + .17 * horst) || ort.wandabstand(x, z) < 1.35 || !platzFrei(ort, x, z, .55)) return null;
      const gruppe = wertrauschen(x * .46, z * .46, 1635), wurf = zufall(ix, iz, 4);
      // In den Lücken bekommt der Klee Licht. Die Dolden stehen
      // truppweise über der Narbe, Rispen vor allem in hohen Zügen.
      const art = gruppe < .19 || (gruppe > .63 && wurf < .72) ? WIESENARTEN.length :
        gruppe < .44 - .17 * horst && wurf < .82 ? WIESENARTEN.indexOf('klee') : WIESENARTEN.indexOf('rispe');
      // Im Lagergras sind einige Rispen umgelegt. Die Dolden ragen
      // über die Narbe, der Klee steht im Licht der niedrigeren Stellen.
      const lager = dorf.lagergras(x, z, anteil);
      if (art === 0 && lager > .7 && wurf > .5) return null;
      const [klein,gross] = daten.muster.wiese.doldeM;
      const [kopfMin,kopfMax] = daten.muster.wiese.kleeblueteM;
      const groesse = zufall(ix, iz, 6);
      // Das Netz trägt in beiden Stufen eine 8-cm-Dolde. Zwischen 7 und
      // 9 cm bleibt auch für die Wuchsvariation des Stängels Spielraum.
      const mass = art === WIESENARTEN.length ? (klein + (gross-klein)*(.25+.50*groesse))/.08 :
        art === 0 ? .43 + .19 * horst - .12 * lager + .28 * groesse :
        // Das Ausgangsnetz hat 26 mm Kopfbreite, mit drei Blättern
        // in der Ferne bleibt die projizierte Spannweite etwas kleiner.
        (kopfMin + (kopfMax-kopfMin)*(.30+.60*groesse)) / .026;
      return { x, y: ort.hoehe(x, z), z, art, los: zufall(ix, iz, 7), nurBild: true,
        mass, dreh: (zufall(ix, iz, 5) - .5) * (art === 0 ? 1.5 : 6.283) };
    }
  }
  // Blüten wachsen in Gruppen: Je Art ein eigenes Fleckmuster von zwei bis fünf Metern, dazwischen stehen nur einzelne.
  let art = -1, best = 0;
  BLUETEN.forEach((_, k) => { const f = weich(.68, .82, wertrauschen(x * .31 + k * 37.3, z * .31 - k * 19.1, 70 + k)); if (f > best) { best = f; art = k + 2; } });
  // Im kurzen Gras kommen sie zum Licht, im hohen Zug werden sie überwachsen.
  best *= 1 - .7 * zug;
  if (los > .78 * best) {
    const rest = (los - .78 * best) / Math.max(.01, 1 - .78 * best);
    if (rest < .035 + .15 * zug * zug) art = 1; else if (rest < .10 + .52 * zug) art = 0; else return null;
  }
  if (ort.biom(x, z) !== 'wiese' || ort.wandabstand(x, z) < .5) return null;
  // Am Pfad knickt der Tritt alles Hohe.
  const r = WIESENARTEN[art] === 'klee' ? .15 : .55;
  if (!platzFrei(ort, x, z, r)) return null;
  // Gemähte Wiesen tragen kaum Überständer.
  const aufgabe = ort.aufgabe(x, z);
  if (zufall(ix, iz, 4) > .35 + .65 * aufgabe) return null;
  return { los: zufall(ix, iz, 7), art, x, y: ort.hoehe(x, z), z, dreh: (zufall(ix, iz, 5) - .5) * (art < 2 ? 1.5 : 6.283), mass: (.72 + .5 * zufall(ix, iz, 6)) * (art < 2 ? .82 + .3 * zug : 1) };
}

function platzFrei(ort: Krautstandort, x: number, z: number, r: number) {
  return !(ort.belegt(x, z) || ort.belegt(x + r, z) || ort.belegt(x - r, z) || ort.belegt(x, z + r) || ort.belegt(x, z - r));
}

/** Weg in m zwischen zwei Bestandswechseln (D1461). Die Übergabe erfolgt
 * erst mit der fertigen Liste, der vorige Bestand bleibt bis dahin gültig. */
export const SAMMELWEG = 3;
export function sammleWiese(x: number, z: number, ort: Krautstandort, zellen: Map<number, Wiesenpflanze | null>, fluss: boolean, dorf?: typeof DORFWIESE): Wiesenpflanze[] {
  // Auch bei entgegengesetzten Ecklagen von Mitte und Wurzel darf
  // zwischen zwei Sammlungen keine wirksame Pflanze verloren gehen.
  const pflanzen: Wiesenpflanze[] = [], gesehen = new Set<number>();
  const r = Math.ceil((WIESE_WEIT + SAMMELWEG) / WIESENZELLE + (fluss ? Math.SQRT2 : 0));
  const cx = Math.floor(x / WIESENZELLE), cz = Math.floor(z / WIESENZELLE);
  for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
    if (Math.hypot(ix - cx, iz - cz) > r) continue;
    const s = (ix + 65536) * 131072 + iz + 65536; gesehen.add(s);
    let p = zellen.get(s); if (p === undefined) { p = wieseInZelle(ix, iz, ort, dorf); zellen.set(s, p); }
    if (p) pflanzen.push(p);
  }
  for (const k of zellen.keys()) if (!gesehen.has(k)) zellen.delete(k);
  return pflanzen;
}
