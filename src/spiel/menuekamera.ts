/**
 * BRACHLAND — Menükamera mit Boden- und Wandprüfung (D592, A-62 (2)); renderfrei, getestet in `tests/menuekamera.test.ts`.
 *
 * Die Menükamera (`ui/Menuewelt.tsx`, D573) fährt auf 3,4 m an die Figur und pendelt ±20° um sie. Bis D592 prüfte sie
 * nichts: An einem Hang, im Wald oder neben einer Mauer stand sie im Gelände, im Stamm oder in der Wand. Jetzt fragt
 * sie **dieselbe** Prüfung wie die Spielkamera (`scenes/RegionsSzene.tsx`, Kamera-Einzug D192: Kollisionsfeld der
 * Figur mit Stämmen und Gebäuden, gezeichnete Geländefläche + 0,45 m). Kein Raycast gegen die Szene — bei über
 * 100.000 Props je Bild unbezahlbar; das Rasterfeld beantwortet dieselbe Frage in konstanter Zeit.
 *
 * Zwei Stufen, beide wie die Spielkamera: (1) **beim Öffnen** eine Lage wählen — die Seite, von der die Spielkamera
 * kam, wenn dort der ganze Pendelbogen frei ist, sonst die nächste freie Richtung, sonst näher heran, sonst ohne Pendel;
 * (2) **je Bild** die Sichtlinie Figur → Kamera abtasten und hart einziehen, wenn etwas dazwischen steht.
 *
 * Soulframe: keine öffentliche Quelle zur Menükamera (D592) — Empfehlung aus A-62 (2), nicht Soulframe.
 */

/** Ist der Punkt (x, y, z) versperrt — Stamm, Gebäude oder unter der Geländefläche? */
export type Versperrt = (x: number, y: number, z: number) => boolean;

let pruefung: Versperrt | null = null;
/** Die Spielkamera meldet ihre Prüfung je Bild (eine Zeile in `RegionsSzene.tsx`). */
export function meldeKameraPruefung(f: Versperrt): void { pruefung = f; }
/** Die zuletzt gemeldete Prüfung — null, solange keine Spielkamera lief (Kampfplatz, Galerie). */
export function kameraPruefung(): Versperrt | null { return pruefung; }

export interface MenueKameraMasse {
  /** Wunschabstand zur Figur (m). */
  abstand: number;
  /** Kamera über dem Fusspunkt (m). */
  hoehe: number;
  /** Auf dieser Höhe über dem Fusspunkt beginnt die Sichtlinie (Brust, m). */
  brust: number;
  /** Pendel um die Mittellage (rad). */
  pendel: number;
}
export const MENUE_KAMERA: MenueKameraMasse = { abstand: 3.4, hoehe: 1.55, brust: 1.15, pendel: 0.35 };

/** Näher heran, wenn auf dem Wunschabstand nichts frei ist — die letzte Stufe ist die kürzeste Spielkamera (1,6 m). */
export const ABSTAENDE = [1, 0.8, 0.65, 0.47] as const;
/** Proben auf der Sichtlinie (wie `SICHT_PROBEN` der Spielkamera) und Puffer vor dem ersten Hindernis (m). */
export const PROBEN = 10, PUFFER = 0.3, KUERZESTER = 1.2;

export interface MenueLage { winkel: number; abstand: number; pendel: number }

/** Kamerapunkt zur Richtung `w` (0 = +z, wie `Menuewelt`) im Abstand `d`. */
export function kameraPunkt(fuss: readonly [number, number, number], w: number, d: number, m = MENUE_KAMERA): [number, number, number] {
  return [fuss[0] + Math.sin(w) * d, fuss[1] + m.hoehe, fuss[2] + Math.cos(w) * d];
}

/**
 * Wie weit ist die Sichtlinie von der Brust der Figur in Richtung `w` frei (bis höchstens `d`)? Hartes Einziehen wie
 * die Spielkamera: das erste versperrte Stück minus Puffer, nie unter `KUERZESTER`.
 */
export function freierAbstand(fuss: readonly [number, number, number], w: number, d: number, versperrt: Versperrt,
  m = MENUE_KAMERA): number {
  const bx = fuss[0], by = fuss[1] + m.brust, bz = fuss[2];
  const [kx, ky, kz] = kameraPunkt(fuss, w, d, m);
  for (let i = 1; i <= PROBEN; i++) {
    const t = i / PROBEN;
    if (versperrt(bx + (kx - bx) * t, by + (ky - by) * t, bz + (kz - bz) * t)) return Math.max(KUERZESTER, d * t - PUFFER);
  }
  return d;
}

/** Ist die ganze Lage frei — Mitte und beide Enden des Pendels samt Zwischenpunkten? */
function bogenFrei(fuss: readonly [number, number, number], w: number, d: number, pendel: number, versperrt: Versperrt,
  m: MenueKameraMasse): boolean {
  const schritte = pendel > 0 ? 4 : 0;
  for (let i = -schritte; i <= schritte; i++) {
    const wi = w + (schritte ? (pendel * i) / schritte : 0);
    if (freierAbstand(fuss, wi, d, versperrt, m) < d) return false;
  }
  return true;
}

/**
 * Lage beim Öffnen: Richtungen in 20°-Schritten abwechselnd links und rechts von `winkel0` (der Seite der Spielkamera),
 * erst auf dem Wunschabstand mit vollem Pendel, dann näher, dann ohne Pendel. Ist gar nichts frei (in einer Hütte,
 * in dichtem Wald), bleibt die Kamera auf der Seite der Spielkamera, so weit die Sichtlinie es erlaubt, ohne Pendel.
 */
export function waehleMenueLage(fuss: readonly [number, number, number], winkel0: number, versperrt: Versperrt | null,
  m = MENUE_KAMERA): MenueLage {
  if (!versperrt) return { winkel: winkel0, abstand: m.abstand, pendel: m.pendel };
  const richtungen: number[] = [0];
  for (let k = 1; k <= 9; k++) richtungen.push(k * (Math.PI / 9), -k * (Math.PI / 9));
  for (const pendel of [m.pendel, 0]) for (const f of ABSTAENDE) for (const dw of richtungen) {
    const d = m.abstand * f;
    if (d < KUERZESTER) continue;
    if (bogenFrei(fuss, winkel0 + dw, d, pendel, versperrt, m)) return { winkel: winkel0 + dw, abstand: d, pendel };
  }
  return { winkel: winkel0, abstand: freierAbstand(fuss, winkel0, m.abstand, versperrt, m), pendel: 0 };
}
