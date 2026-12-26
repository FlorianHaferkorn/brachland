/**
 * D1057: Frei laufende Tiere wechselten beim Losgehen ihre Richtung in einem einzigen Bild, um bis zu 180°. Jetzt gehen sie einen Bogen.
 * Wie schnell ein Tier wendet, steht je Grösse in `content/tiergang.json`: ruhig beim Äsen, `schreck` beim Aufmerken und auf der Flucht.
 * Führt der Bogen durch Wasser, gegen ein Hindernis oder über einen Steilhang, dreht es auf der Stelle und geht dann los. Ohne three.js.
 */
import TIERGANG_ROH from '../../content/tiergang.json';
import { Tiergang } from '../data/schema.js';

export const TIERGANG = Tiergang.parse(TIERGANG_ROH);
/** `weich`: 1/s, so sanft läuft die Drehung aus. `anlauf`: Anteil des Wendetempos im ersten Augenblick. */
const WEICH = { ruhig: 3, merkt: 1.5, flucht: 14 }, ANLAUF = .25;
/** Querbeschleunigung im Lauf (m/s²), derselbe Wert wie beim Begleiter (D963): 1,6 g. */
const QUER = 16;
export type Laune = keyof typeof WEICH;

export const rest = (kurs: number, ziel: number) => Math.atan2(Math.sin(ziel - kurs), Math.cos(ziel - kurs));

/** Neuer Kurs nach `dt` Sekunden, auf dem kürzeren Weg nach `ziel`. `gang` (0 bis 1): Wer gerade erst losgeht, dreht noch langsam. */
export function kursNach(kreatur: string, laune: Laune, kurs: number, ziel: number, dt: number, gang = 1, tempo = 0): number {
  const g = TIERGANG.groessen[TIERGANG.arten[kreatur] ?? 'mittel'], ab = rest(kurs, ziel);
  const rate = Math.min(laune === 'ruhig' ? g.ruhig : g.schreck, WEICH[laune] * Math.abs(ab), QUER / Math.max(tempo, .1)) * (ANLAUF + (1 - ANLAUF) * gang);
  return kurs + Math.sign(ab) * Math.min(Math.abs(ab), rate * dt);
}

/** Auf der Flucht wendet das Tier erst und rennt dann: Anteil des Fluchttempos bei diesem Kurs. */
export const fluchtanteil = (kurs: number, weg: number) => Math.max(0, Math.cos(rest(kurs, weg)));

export interface Umfeld { hoeheAn(x: number, z: number): number; tiefeAn(x: number, z: number): number; schiebeRaus(x: number, z: number): readonly [number, number] }

/** Gemeinsame Schrittprüfung für den Bogen beim Aufbruch und die Suche im Gras. */
export function tiertrittFrei(u: Umfeld, x: number, z: number, nass: boolean, hub: number, tempo: number, dt: number): boolean {
  const [fx, fz] = u.schiebeRaus(x, z), b = TIERGANG.bogen;
  if (fx !== x || fz !== z || (!nass && u.tiefeAn(x, z) > b.wasserM)) return false;
  return Math.abs(hub) <= b.steigung * tempo * dt + .02;
}

/** Ist der ganze Bogen vom Losgehen bis kurz hinter das Ende der Drehung begehbar? Geprüft alle 5 cm bis 12 cm, einmal je Aufbruch. */
export function bogenFrei(kreatur: string, x: number, z: number, kurs: number, ziel: number, tempo: number, u: Umfeld): boolean {
  const B = TIERGANG.bogen, nass = TIERGANG.imWasser.includes(kreatur), DT = Math.min(.24, .12 / tempo); let gang = 0, y = u.hoeheAn(x, z), danach = 0;
  for (let i = 0; i < 60 && danach < B.voraus; i++) {
    gang += (1 - gang) * Math.min(1, DT * 3); kurs = kursNach(kreatur, 'ruhig', kurs, ziel, DT, gang);
    const nx = x - Math.sin(kurs) * tempo * DT, nz = z - Math.cos(kurs) * tempo * DT, ny = u.hoeheAn(nx, nz);
    if (!tiertrittFrei(u, nx, nz, nass, ny - y, tempo, DT)) return false;
    if (Math.abs(rest(kurs, ziel)) < .1) danach += tempo * DT;
    x = nx; z = nz; y = ny;
  }
  return true;
}
