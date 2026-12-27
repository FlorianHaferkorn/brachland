/** D1441: Anschleichen vor der Begegnung. Abstände in Metern, Zeiten in Sekunden. */
import type { Kleidungswerte } from './kleidung.js';
import { BEWEGUNG, GEHEN, istBodensprint } from '../spieler/tempo.js';
import { WINDRICHTUNG } from '../world/bergwiese.js';
import { kursNach, rest, tiertrittFrei, type Umfeld } from '../world/tierkurs.js';
import { WETTERWERTE, type Wetterzustand } from '../engine/wetter.js';
import { AUSRUESTUNG_AN, WETTER_AN, schalterAn } from './region.js';

export const SCHLEICHEN_AN = AUSRUESTUNG_AN || WETTER_AN || schalterAn('schleichen');
const S = BEWEGUNG.schleichen;

interface Ort { x: number; y: number; z: number }

/** Die Szene liefert die Spitzen der tatsächlich gesetzten Gräser vor der Sichtauswahl der Kamera. */
export class Grasbestand {
  private readonly halme: (Ort & { hoch: number })[] = [];
  leere() { this.halme.length = 0; }
  setze(x: number, y: number, z: number, hoch: number) {
    this.halme.push({ x, y, z, hoch });
  }
  hoeheBei(p: Ort): number {
    let hoch = 0;
    for (const h of this.halme) {
      if ((p.x - h.x) ** 2 + (p.z - h.z) ** 2 > S.halmAbstand ** 2) continue;
      // Am Hang darf ein kurzer Halm oberhalb des Spielers keine Deckung geben.
      hoch = Math.max(hoch, h.hoch + Math.min(0, h.y - p.y));
    }
    return hoch;
  }
}

/** Erst in der tiefen Haltung ist der Kopf unter den Spitzen. */
export function duckanteil(vorher: number, halten: boolean, dt: number): number {
  return Math.min(1, Math.max(0, vorher + (halten ? dt : -dt) / S.duckenS));
}

export function wahrnehmung(gras: number, geduckt: boolean, tempo: number, leiserTritt: boolean, kleidung?: Readonly<Kleidungswerte>, wetter?: Wetterzustand) {
  const leise = leiserTritt && tempo > 0 && !istBodensprint(true, true, tempo) ? S.leiserTritt : 1;
  const sicht = (geduckt && gras > S.hoehe ? S.sichtGedeckt : S.aufmerken) * leise;
  const rascheln = S.rascheln * Math.min(1, gras / S.hoehe) * Math.min(1, tempo / GEHEN) * leise;
  const stoff = kleidung?.stoff;
  if (wetter) {
    const regen = Math.min(1, wetter.regenMmH / WETTERWERTE.elemente.regenVollMmH);
    return {
      sicht: sicht * (kleidung?.sicht ?? 1), wetter,
      rascheln: rascheln * (stoff?.rascheln ?? 1) * (1 - regen * WETTERWERTE.schleichen.hoerenVerlust),
      geruch: (stoff?.geruch ?? 1) * (1 - regen * WETTERWERTE.schleichen.geruchVerlust),
    };
  }
  return stoff ? { sicht: sicht * (kleidung.sicht ?? 1), rascheln: rascheln * stoff.rascheln, geruch: stoff.geruch }
    : { sicht, rascheln };
}

/** Vektor von der Geruchsquelle zum Wolf, unabhängig von Blick und Laufrichtung. */
export function entdeckungsabstand(sicht: number, dx: number, dz: number, geruch = 1, wetter?: Wetterzustand): number {
  // Bei Flaute keine Vorzugsrichtung, darüber begrenzt die Verdünnung die Reichweite.
  const mitwind = (wetter
    ? (dx * wetter.windX + dz * wetter.windZ) / Math.max(wetter.windMs, WETTERWERTE.schleichen.vollwindMs)
    : dx * WINDRICHTUNG[0] + dz * WINDRICHTUNG[1]) / (Math.hypot(dx, dz) || 1);
  return Math.max(sicht, S.geruch * geruch * (1 + S.windanteil * mitwind));
}

/** Rascheln allein ist nur ein Hinweis, auch innerhalb des Begegnungsabstands. */
export function wolfsreiz(reiz: ReturnType<typeof wahrnehmung>, wolf: Ort, p: Ort) {
  const dx = wolf.x - p.x, dz = wolf.z - p.z, d = Math.hypot(dx, dz);
  if (d <= entdeckungsabstand(reiz.sicht, dx, dz, reiz.geruch, reiz.wetter)) return 'entdeckt';
  return d <= reiz.rascheln ? 'rascheln' : 'nichts';
}

export interface Wolfsspur extends Ort { seit: number; restS: number }
interface Wolfslauf extends Ort { x0: number; z0: number; kurs: number; spur?: Wolfsspur }

/** Nur ein neuer Reiz verrät einen neuen Ort. Der Kopf folgt dem Reiz, der Rumpf dreht nach.
 * Das Tier darf beim Nachsehen weder durch ein Hindernis noch fort aus seinem Revier. */
export function folgeSpur(l: Wolfslauf, p: Ort, reiz: ReturnType<typeof wolfsreiz>, dt: number, umfeld: Umfeld) {
  if (reiz !== 'nichts') {
    const s = l.spur ??= { x: p.x, y: p.y, z: p.z, seit: 0, restS: S.spurS };
    // Beim Rascheln sucht der Blick am Boden, beim Erkennen hebt er sich zur Figur.
    s.x = p.x; s.y = p.y + (reiz === 'entdeckt' ? S.hoehe : 0); s.z = p.z; s.restS = S.spurS;
  }
  const s = l.spur;
  if (!s) return 'ruhig';
  s.restS -= dt;
  if (s.restS <= 0) { l.spur = undefined; return 'ruhig'; }
  s.seit += dt;
  const dx = l.x - s.x, dz = l.z - s.z, d = Math.hypot(dx, dz);
  if (d <= S.halmAbstand) return 'schaut';
  const ziel = Math.atan2(dx, dz);
  l.kurs = kursNach('k7-wolf', 'merkt', l.kurs, ziel, dt);
  if (s.seit < S.hinsehenS || Math.abs(rest(l.kurs, ziel)) > S.losgehenGrad * Math.PI / 180) return 'schaut';

  const weg = Math.min(d, dt * S.nachsehenTempo);
  const x = l.x - Math.sin(l.kurs) * weg, z = l.z - Math.cos(l.kurs) * weg;
  if (Math.hypot(x - l.x0, z - l.z0) > S.suchradius
    || !tiertrittFrei(umfeld, x, z, false, umfeld.hoeheAn(x, z) - umfeld.hoeheAn(l.x, l.z), S.nachsehenTempo, dt)) return 'schaut';
  l.x = x; l.z = z;
  return 'sucht';
}
