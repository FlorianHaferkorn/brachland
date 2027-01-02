/** D1832, Versuch „begehbar“ (Flo, 01.01.2027): Hindernisse, Schritt, Messweg und Kamerawände des langen Saals, ohne three.js.
 * Alles in Saalkoordinaten. Nichts davon gehört in die Weltposition oder den Spielstand. */
import K from '../../content/kamerafrei.json';
import { BEWEGUNG, lenkeSprint } from '../spieler/tempo.js';
import { BALKEN, BANK, BETT, FREI, LATERNE, LATERNEN, REIHEN, SAAL, STUEHLE, TISCH } from './saalmass.js';

/** Nur zusammen mit dem Saal selbst, Vorgabe aus. */
export const saalgangAn = (suche: string) => { const p = new URLSearchParams(suche); return p.get('saal') !== '0' && p.get('saalgang') !== '0'; };

/** Wie `SPIELER_RADIUS` in `spieler/kollision.ts`. Von dort geholt, käme three.js mit; der Test hält beide gleich. */
export const RADIUS = .35;
/** Zwei Meter vor der Tür, sie sitzt in der Mitte; Blick in den Saal (nach −z). So passt der volle Kameraarm davor (Urteil zu Paket 1). */
export const START = { x: 0, z: 3.9, gier: 0 } as const;
/** Für den Schrittklang: Im Saal liegen überall Dielen. */
export const BODEN = 'holz';
export const TEMPO = BEWEGUNG.innen.gehen;

export interface Klotz { name: string; x0: number; x1: number; z0: number; z1: number; hoch: number }
const um = (name: string, x: number, z: number, bx: number, bz: number, hoch: number): Klotz => ({ name, x0: x - bx / 2, x1: x + bx / 2, z0: z - bz / 2, z1: z + bz / 2, hoch });
const einzelbett = (seite: keyof typeof REIHEN, z: number) => um(`Betten ${seite}`, seite === 'links' ? -BETT.x : BETT.x, z, BETT.lang, BETT.breit, .75);
/** Betten einer Reihe, zwischen die die Figur nicht passt, sind ein Streifen: Sonst hakte sie beim Gleiten an jeder Ecke. */
function bettreihe(seite: 'links' | 'rechts'): Klotz[] {
  const aus: Klotz[] = [];
  for (const z of [...REIHEN[seite]].sort((a, b) => a - b)) {
    const bett = einzelbett(seite, z), vor = aus.at(-1);
    if (vor && bett.z0 - vor.z1 < 2 * RADIUS) vor.z1 = bett.z1; else aus.push(bett);
  }
  return aus;
}
/** Besen und Eimer an der Türwand: x im Raum, `weg` Abstand von der Wand. */
export const TUERSTUECKE = { besen: { x: 1.22, weg: .22 }, eimer: { x: .82, weg: .17 } } as const;
/** Was auf dem Boden steht. `hoch` reicht bis über Decken und Geschirr: Darüber darf die Kamera schweben. */
export const HINDERNISSE: readonly Klotz[] = [
  ...bettreihe('links'), ...bettreihe('rechts'),
  um('Tisch', TISCH.x, TISCH.z, TISCH.breit, TISCH.lang, 1.05),
  um('Bank', BANK.x, BANK.z, BANK.breit, BANK.lang, BANK.hoch),
  um('Besen', TUERSTUECKE.besen.x, SAAL.t / 2 - TUERSTUECKE.besen.weg, .5, .24, .6),
  um('Eimer', TUERSTUECKE.eimer.x, SAAL.t / 2 - TUERSTUECKE.eimer.weg, .3, .3, .32),
  ...STUEHLE.map((s, i) => ({ name: `Stuhl ${i}`, ...s })),
];

const klemm = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** D1849: Das einzelne freie Bett, nicht der durchgehende Kollisionsstreifen. Die Bedienung verzeiht
 * den Auslauf aus vollem Gehtempo (v²/2a, m). Wer schon dem Nachbarbett näher ist, bekommt kein Angebot. */
const bettmitten = REIHEN[FREI.seite], mitte = bettmitten[FREI.nummer]!;
const frei = einzelbett(FREI.seite, mitte);
const auslauf = TEMPO ** 2 / (2 * BEWEGUNG.laufen.laufBremsen);
export function amFreienBett({ x, z }: Pick<Gang, 'x' | 'z'>): boolean {
  const abstand = Math.hypot(x - klemm(x, frei.x0, frei.x1), z - klemm(z, frei.z0, frei.z1));
  return abstand <= RADIUS + auslauf && !bettmitten.some((m, i) => i !== FREI.nummer && Math.abs(z - m) <= Math.abs(z - mitte));
}

/** Schiebt einen Kreis aus Möbeln und Wänden. Wer schräg gegen eine Kante geht, gleitet daran entlang. */
export function schiebe(x: number, z: number, r: number = RADIUS): [number, number] {
  const wx = SAAL.b / 2 - r, wz = SAAL.t / 2 - r;
  for (let runde = 0; runde < 8; runde++) {
    let bewegt = false;
    for (const k of HINDERNISSE) {
      const nx = klemm(x, k.x0, k.x1), nz = klemm(z, k.z0, k.z1), d = Math.hypot(x - nx, z - nz);
      // Die Teilschritte sind kleiner als r: Die Mitte gerät nie in ein Möbel, die Richtung hinaus ist immer bestimmt.
      if (d >= r - 1e-6 || d < 1e-9) continue;
      bewegt = true; x = nx + (x - nx) / d * r; z = nz + (z - nz) / d * r;
    }
    x = klemm(x, -wx, wx); z = klemm(z, -wz, wz);
    if (!bewegt) break;
  }
  return [x, z];
}

export interface Gang { x: number; z: number; vx: number; vz: number }
export const neuerGang = (): Gang => ({ x: START.x, z: START.z, vx: 0, vz: 0 });
/** Längster Teilschritt in m: kleiner als jedes Möbel, auch bei langen Bildern. */
const TEIL = .05;
/** Ein Bild Gehen. `vor` und `seit` aus der Steuerung, `gier` ist die Blickrichtung der Kamera (0 = −z, positiv links). Nur gehen. */
export function gehSchritt(g: Gang, vor: number, seit: number, gier: number, dt: number): void {
  const s = Math.sin(gier), c = Math.cos(gier), laenge = Math.max(1, Math.hypot(vor, seit)), tempo = TEMPO / laenge;
  const wx = (-s * vor + c * seit) * tempo, wz = (-c * vor - s * seit) * tempo;
  const lauf = { x: g.vx, z: g.vz }, steht = !vor && !seit; lenkeSprint(lauf, wx, wz, dt, steht, steht ? BEWEGUNG.laufen.laufBremsen : BEWEGUNG.laufen.laufAntritt);
  const n = Math.max(1, Math.ceil(Math.hypot(lauf.x, lauf.z) * dt / TEIL)), ax = g.x, az = g.z;
  for (let i = 0; i < n; i++) [g.x, g.z] = schiebe(g.x + lauf.x * dt / n, g.z + lauf.z * dt / n);
  // Was die Wand oder das Bett nimmt, ist auch aus der Geschwindigkeit heraus.
  g.vx = dt > 0 ? (g.x - ax) / dt : 0; g.vz = dt > 0 ? (g.z - az) / dt : 0;
}

/** Fester Messweg `saalweg=1`: vom Start bis z −5, wenden, zurück bis z 5. Der M1 misst mit derselben Adresse. */
/** Nur für Messläufe: Figur versetzen und Werte ablesen. */
export const saalprobeAn = (suche: string) => saalgangAn(suche) && new URLSearchParams(suche).get('saalprobe') === '1';
export const saalwegAn = (suche: string) => saalgangAn(suche) && new URLSearchParams(suche).get('saalweg') === '1';
export const WEG = { hinten: -5, vorn: 5, wendeS: 1 } as const;
export interface Saalweg { teil: 'hin' | 'wenden' | 'zurueck' | 'fertig'; gewendet: number }
export const neuerSaalweg = (): Saalweg => ({ teil: 'hin', gewendet: 0 });
/** Lenkt ein Bild des Messwegs: Vortrieb und Blickrichtung. Der Bremsweg zählt mit, damit die Figur am Ziel steht. */
export function lenkeSaalweg(w: Saalweg, g: Gang, dt: number): { vor: number; gier: number } {
  const brems = (g.vx * g.vx + g.vz * g.vz) / (2 * BEWEGUNG.laufen.laufBremsen);
  if (w.teil === 'hin' && g.z - brems <= WEG.hinten) w.teil = 'wenden';
  if (w.teil === 'wenden') { w.gewendet = Math.min(1, w.gewendet + dt / WEG.wendeS); if (w.gewendet === 1) w.teil = 'zurueck'; return { vor: 0, gier: Math.PI * w.gewendet }; }
  if (w.teil === 'zurueck' && g.z + brems >= WEG.vorn) w.teil = 'fertig';
  return { vor: w.teil === 'fertig' ? 0 : 1, gier: w.teil === 'hin' ? 0 : Math.PI };
}
/** Bildzeiten in ms: Mittel, 95. Perzentil (nächster Rang), längstes Bild. */
export function bildzeiten(ms: readonly number[]) {
  const s = [...ms].sort((a, b) => a - b), summe = s.reduce((a, b) => a + b, 0), n = s.length;
  return { bilder: n, sekunden: summe / 1000, mittel: n ? summe / n : 0, p95: s[Math.max(0, Math.ceil(.95 * n) - 1)] ?? 0, laengstes: s[n - 1] ?? 0 };
}

/** Abstand eines Punkts zu einem Quader. */
const abstand = (x: number, y: number, z: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  Math.hypot(x - klemm(x, x0, x1), y - klemm(y, y0, y1), z - klemm(z, z0, z1));
/** Die Form, die `Kamerafahrt` erwartet: Wände, Decke, Balken und Laternen sperren, über Betten und Tisch darf die Kamera schweben. */
export const KAMERAFELD = {
  trifftKugel(x: number, y: number, z: number, r: number): boolean {
    if (Math.abs(x) > SAAL.b / 2 - r || Math.abs(z) > SAAL.t / 2 - r || y > SAAL.h - r) return true;
    if (y > SAAL.h - BALKEN.hoch - r && BALKEN.orte.some(o => abstand(0, y, z, 0, 0, SAAL.h - BALKEN.hoch, SAAL.h, o - BALKEN.breit / 2, o + BALKEN.breit / 2) < r)) return true;
    if (LATERNEN.some(([lx, lz]) => abstand(x, y, z, lx - LATERNE.halb, lx + LATERNE.halb, LATERNE.unten, SAAL.h, lz - LATERNE.halb, lz + LATERNE.halb) < r)) return true;
    return HINDERNISSE.some(k => abstand(x, y, z, k.x0, k.x1, 0, k.hoch, k.z0, k.z1) < r);
  },
};
/** Kamera im Saal (Urteil zu Paket 1): Die Blickrichtung gehört der Spielerhand. Die Kamera weicht nie seitlich aus, sie wird nur kürzer.
 * Unter `gleiten[0]` Arm wandert der Blickpunkt von der Brust nach oben, unter `ausblenden` verschwindet die Figur (ihr Schatten bleibt).
 * `radius` und `boden` wie draußen (`content/kamerafrei.json`, D789). Längen in m, `folge` in m/s, Blick beim Eintreten leicht von oben. */
export const KAMERA = { brust: 1.3, hoch: 1.6, arm: 1.8, gleiten: [.9, .5], ausblenden: .5, zeigen: .58, radius: K.radius, boden: .45, folge: 1.5, neigung: .12, winkel: 60 } as const;
const versperrt = (x: number, y: number, z: number) => y < KAMERA.boden || KAMERAFELD.trifftKugel(x, y, z, KAMERA.radius);
/** Wohin der Arm zeigt: `neigung` positiv hebt die Kamera. */
const richtung = (gier: number, neigung: number) => [Math.sin(gier) * Math.cos(neigung), Math.sin(neigung), Math.cos(gier) * Math.cos(neigung)] as const;
/** So weit ist der Weg vom Blickpunkt in Blickrichtung zurück frei, höchstens der volle Arm. */
export function freierArm(x: number, h: number, z: number, gier: number, neigung: number): number {
  const [dx, dy, dz] = richtung(gier, neigung), trifft = (t: number) => versperrt(x + dx * t, h + dy * t, z + dz * t);
  if (trifft(0)) return 0;
  for (let gut = 0; ;) {
    let bis = Math.min(KAMERA.arm, gut + .05);
    if (trifft(bis)) { for (let i = 0; i < 6; i++) { const t = (gut + bis) / 2; if (trifft(t)) bis = t; else gut = t; } return gut; }
    if (bis === KAMERA.arm) return bis;
    gut = bis;
  }
}
/** Blickpunkthöhe zu diesem Ort: Wird der Arm kurz, sieht man über die Schulter. Hängt dort oben etwas, bleibt er auf Brusthöhe. */
export function blickhoehe(x: number, z: number, gier: number, neigung: number): number {
  const arm = freierArm(x, KAMERA.brust, z, gier, neigung), [von, bis] = KAMERA.gleiten;
  const h = KAMERA.brust + (KAMERA.hoch - KAMERA.brust) * klemm((von - arm) / (von - bis), 0, 1);
  return versperrt(x, h, z) ? KAMERA.brust : h;
}
export interface Kamerastand { x: number; y: number; z: number; h: number; arm: number }
/** Ein Bild Kamera. Kürzer wird der Arm sofort, länger nur mit `folge`; nie länger als gerade frei ist. Ohne `vor` gleich am Ziel. */
export function kameraSchritt(vor: Kamerastand | null, x: number, z: number, gier: number, neigung: number, dt: number): Kamerastand {
  const ziel = blickhoehe(x, z, gier, neigung), weg = KAMERA.folge * dt;
  let h = vor ? vor.h + klemm(ziel - vor.h, -weg, weg) : ziel;
  if (versperrt(x, h, z)) h = ziel;
  const frei = freierArm(x, h, z, gier, neigung), arm = vor ? Math.min(frei, vor.arm + weg) : frei, [dx, dy, dz] = richtung(gier, neigung);
  return { x: x + dx * arm, y: h + dy * arm, z: z + dz * arm, h, arm };
}
