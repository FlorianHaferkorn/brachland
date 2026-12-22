/**
 * D844: Ein Tier weicht vor einer bestimmten Person einzelne Schritte zurück und behält sie im Blick („Der Eimer“: der gereinigte
 * Wolf vor der Magd). Rein, ohne three.js: schreibt die Lage fort, die das Gelenktier zeichnet. Wer die Person ist, entscheidet der Aufrufer.
 */
import type { Tierlage } from './gelenktier.js';

export interface Weichart {
  /** Näher als so viele Meter, und das Tier weicht. */
  nah: number;
  schritte: number;
  /** Meter je Schritt und Tempo im Schritt (m/s). */
  weite: number; tempo: number;
  /** Sekunden Erstarren vor dem ersten Schritt und Halt zwischen zweien. */
  schreck: number; pause: number;
  /** Erst wenn die Person weiter weg ist als das, richtet es sich wieder auf. */
  ruhe: number;
}
/** Ein Schritt ist ein Umlauf aller vier Läufe im Clip `Rueckwaerts` (0,3 m in 0,6 s): klein, langsam, mit Halt dazwischen. */
export const WOLF_WEICHT: Weichart = { nah: 4.5, schritte: 3, weite: .3, tempo: .5, schreck: .6, pause: .4, ruhe: 8 };
/** Drehtempo in rad/s. */
const DREHT = 2.4;
/** Abweichungen von der geraden Flucht, wenn hinter dem Tier kein Platz ist. */
const AUSWEG = [0, .5, -.5, 1, -1] as const;

export function baueZurueckweichen(art: Weichart, frei: (x: number, z: number) => boolean = () => true) {
  let stand: 'ruhig' | 'schreck' | 'schritt' | 'pause' | 'fern' = 'ruhig', uhr = 0, rest = 0, weg = 0, rx = 0, rz = 0;
  /** Ein Schritt weg von der Person; `false`, wenn ringsum kein Platz ist. */
  const setzeAn = (l: Tierlage, px: number, pz: number) => {
    const grund = Math.atan2(l.x - px, l.z - pz);
    for (const a of AUSWEG) {
      const x = Math.sin(grund + a), z = Math.cos(grund + a);
      if (frei(l.x + x * art.weite, l.z + z * art.weite)) { rx = x; rz = z; weg = 0; stand = 'schritt'; return true; }
    }
    return false;
  };
  return {
    /** Schreibt `l.x`, `l.z` und `l.kurs` fort. Liefert, ob das Tier geduckt stehen soll (`setzeScheu`). */
    rueck(l: Tierlage, person: { x: number; z: number } | null, dt: number): boolean {
      const d = person ? Math.hypot(person.x - l.x, person.z - l.z) : Infinity;
      if (stand === 'ruhig') { if (d >= art.nah) return false; stand = 'schreck'; uhr = art.schreck; rest = art.schritte; }
      if (stand !== 'schritt' && d > art.ruhe) { stand = 'ruhig'; return false; }
      if (person && d > .01) {
        const soll = Math.atan2(l.x - person.x, l.z - person.z), ab = Math.atan2(Math.sin(soll - l.kurs), Math.cos(soll - l.kurs));
        l.kurs += Math.sign(ab) * Math.min(Math.abs(ab), DREHT * dt);
      }
      if (stand === 'schreck' || stand === 'pause') {
        uhr -= dt;
        if (uhr <= 0 && !(person && setzeAn(l, person.x, person.z))) stand = 'fern';
      } else if (stand === 'schritt') {
        const s = Math.min(art.tempo * dt, art.weite - weg);
        l.x += rx * s; l.z += rz * s; weg += s;
        if (weg >= art.weite - 1e-6) { rest--; stand = rest > 0 ? 'pause' : 'fern'; uhr = art.pause; }
      } else if (d < art.nah * .6) { stand = 'pause'; uhr = art.pause; rest = art.schritte; }   // Sie geht ihm nach: noch einmal
      return true;
    },
  };
}
