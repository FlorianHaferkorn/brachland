/** Wasser in Spielmetern und Sekunden. Die Richtung der Flussachse geht von A nach B. */
import { PHYSIK } from './physik.js';

/** Höhe der Stammachse über dem Spiegel. Archimedes für einen liegenden
 * Vollzylinder. Die eingetauchte Kreissegmentfläche fällt monoton mit y/r.
 * Bei Überdichte gibt es keine Schwimmlage. */
export function stammlage(radius: number, dichte = PHYSIK.holzdichte): number | null {
  const anteil = dichte / PHYSIK.wasserdichte;
  if (anteil > 1) return null;
  let unten = -1, oben = 1;
  for (let i = 0; i < 44; i++) {
    const y = (unten + oben) / 2;
    const flaeche = Math.acos(y) - y * Math.sqrt(1 - y * y);
    if (flaeche > anteil * Math.PI) unten = y;
    else oben = y;
  }
  return radius * (unten + oben) / 2;
}

/** Manning-Strickler, stationäres Rechteckgerinne. Energiegefälle näherungsweise
 * aus der Spiegeldifferenz. Negative Werte treiben nie gegen das Gefälle. */
export function fliessTempo(gefaelle: number, breite: number, tiefe: number, laenge = Infinity): number {
  if (gefaelle <= 0 || breite <= 0 || tiefe <= 0) return 0;
  const radius = breite * tiefe / (breite + 2 * tiefe);
  const normal = radius ** (2 / 3) * Math.sqrt(gefaelle) / PHYSIK.gerinnerauheit;
  // Stufen: Obergrenze ohne Energieverlust ab kritischem Zufluss (Fr=1).
  // Das Spiel braucht nur die horizontale Projektion des Tempos.
  const frei = Math.sqrt(PHYSIK.schwerkraft * (tiefe + 2 * gefaelle * laenge));
  return Math.min(normal, frei) / Math.hypot(1, gefaelle);
}

/** Grenzfall Tiefwasser, Kreisfrequenz in rad/s zur Wellenzahl k in rad/m. */
export function wellenfrequenz(k: number): number {
  return Math.sqrt(PHYSIK.schwerkraft * k);
}

/** Projektion der Flut auf die freie Bahn zum Verhau in m/s. */
export function treibtempo(dx: number, dz: number): number {
  const weg = Math.hypot(dx, dz);
  return weg ? Math.max(0, (PHYSIK.flutOst * dx - PHYSIK.flutNord * dz) / weg) : 0;
}

/** Normalabfluss im Ersatzrechteck (D1530, Kiesbett n = 0,045 s/m^(1/3)).
 * Die Tiefe ist die Unbekannte. Am Überfall gilt Fr = 1, im Strahl Q = b d |v|. */
export function normalabfluss(q: number, breite: number, gefaelle: number) {
  let a = 0, b = 1;
  const fluss = (d: number) => breite * d * fliessTempo(gefaelle, breite, d);
  if (!(q > 0 && breite > 0 && gefaelle > 0)) throw new RangeError('Kein Normalabfluss');
  while (fluss(b) < q) b *= 2;
  for (let i = 0; i < 36; i++) {
    const d = (a + b) / 2;
    if (fluss(d) < q) a = d; else b = d;
  }
  return { tiefe: b, tempo: fliessTempo(gefaelle, breite, b) };
}
