/**
 * BRACHLAND — Sturzbach hinter dem Betonwehr (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Bricht ein Feld, schiesst der See hindurch: glatte Zunge über die Sohle, darunter der Wechselsprung mit weisser Walze, dann braunes Wasser, das das Kiesbett
 * füllt und talab läuft. Menge und Zeit kommen aus `flutpegel.ts` (nur lesen). Hier steht die Hydraulik ohne three.js, das Bild zeichnet `scenes/Wehrsturz.tsx`.
 *
 * Rechnung je Feld, `q` = Abfluss je Meter Breite:
 *   Grenztiefe (q²/g)^(1/3) auf der Sohle, Energie bis zum Fuss erhalten, gegenseitige Tiefe des Wechselsprungs nach Bélanger,
 *   Tiefe weiter unten nach Strickler über die Breite des Kiesbetts. Bei 50 m³/s: 2,1 m und 4,5 m/s auf der Sohle, 1,3 m und 7 m/s am Fuss.
 */
import { PHYSIK } from '../engine/physik.js';
import { driftSchritt } from '../spieler/wegphysik.js';
export const G = 9.81;
/** Spielmeter. `sohle` unter dem Spiegel (Schwelle des Tiere-Chats in der Mitte), `bett` am Fuss des Wehrs, `gefaelle` und `breit` des Kiesbetts, `rauh` nach Strickler. */
export interface Sturzplan { sohle: number; bett: number; gefaelle: number; breit: number; rauh: number; /** Bis hierher trägt der Bach das Bild selbst (m³/s je Feld), ab hier ist der Sturzbach ganz da. */ von: number; voll: number }
export interface Feldsturz { /** m²/s */ q: number; grenz: number; grenztempo: number; fuss: number; fusstempo: number; froude: number; sprung: number }

export function feldsturz(strom: number, weite: number, fall: number): Feldsturz {
  const q = Math.max(0, strom) / weite; if (q < 1e-4) return { q: 0, grenz: 0, grenztempo: 0, fuss: 0, fusstempo: 0, froude: 0, sprung: 0 };
  const grenz = Math.cbrt(q * q / G), E = 1.5 * grenz + Math.max(0, fall);
  // Schiessender Ast: v²/2g + q/v = E, von oben her.
  let v = Math.sqrt(2 * G * E); for (let i = 0; i < 12; i++) v = Math.sqrt(2 * G * Math.max(.001, E - q / v));
  const fuss = q / v, froude = v / Math.sqrt(G * fuss);
  return { q, grenz, grenztempo: Math.sqrt(G * grenz), fuss, fusstempo: v, froude, sprung: fuss / 2 * (Math.sqrt(1 + 8 * froude * froude) - 1) };
}
/** Wassertiefe weiter unten, wo sich die Felder vereinen. */
export const taltiefe = (p: Sturzplan, summe: number): number => (Math.max(0, summe) / (p.breit * p.rauh * Math.sqrt(p.gefaelle))) ** .6;
/** Tempo der Welle, die über den trockenen Kies läuft: schneller als das Wasser dahinter, mit der Strecke langsamer. */
export const wellentempo = (tiefe: number, weg: number): number => 1.5 * Math.sqrt(G * Math.max(0, tiefe)) / (1 + weg / 90);
export const anteil = (p: Sturzplan, strom: number): number => { const t = Math.max(0, Math.min(1, (strom - p.von) / (p.voll - p.von))); return t * t * (3 - 2 * t); };

/** Laufender Stand: je Feld, wie weit die Welle schon talab ist (m), und die Uhr des Bilds. */
export interface Sturzstand { welle: [number, number, number]; uhr: number }
export const sturzstand = (): Sturzstand => ({ welle: [0, 0, 0], uhr: 0 });
/** Zieht die Wellen weiter. Ohne Wasser stehen sie wieder am Wehr. */
export function zieheSturz(s: Sturzstand, p: Sturzplan, strom: ArrayLike<number>, dt: number): void {
  s.uhr += dt; const tief = taltiefe(p, strom[0]! + strom[1]! + strom[2]!);
  for (let i = 0; i < 3; i++) s.welle[i] = strom[i]! <= p.von ? (s.welle[i]! > 0 && strom[i]! > .5 ? 400 : 0) : Math.min(400, s.welle[i]! + dt * wellentempo(Math.max(tief, .4), s.welle[i]!));
}
/** Tempo (m/s, talab) und Tiefe, die eine Figur `ab` Meter hinter der Achse spürt; `quer` ist ihr Abstand zur nächsten Feldmitte. 0 heisst: hier läuft nur der Bach. */
export function sturzdruck(p: Sturzplan, strom: ArrayLike<number>, stand: Sturzstand, ab: number, naechstes: 0 | 1 | 2, quer: number, weite: number, spiegel: number, grund: number): { tempo: number; tiefe: number } {
  const k = anteil(p, strom[naechstes]!), summe = strom[0]! + strom[1]! + strom[2]!, vorn = Math.max(...stand.welle); if (ab < -1 || ab > vorn) return { tempo: 0, tiefe: 0 };
  const f = feldsturz(strom[naechstes]!, weite, spiegel - p.sohle - p.bett), voll = taltiefe(p, summe), t = voll * anteil(p, Math.max(strom[0]!, strom[1]!, strom[2]!)), nah = Math.min(1, Math.max(0, 1 - (ab - 5) / 12)) * (quer < weite / 2 + ab * .25 ? 1 : 0) * k;
  const hoehe = p.bett - p.gefaelle * Math.max(0, ab) + Math.max(t, f.fuss * nah), tiefe = Math.max(0, hoehe - grund), /* Tempo aus der vollen Tiefe: Mit der ausgeblendeten würde das Wasser beim Ausklingen immer schneller. */ tal = voll > 0 ? summe / (p.breit * voll) : 0;
  return tiefe < .05 ? { tempo: 0, tiefe: 0 } : { tempo: Math.max(tal, f.fusstempo * nah), tiefe };
}
/** Wo ein losgerissener Stamm `seit` Sekunden nach dem Bruch ist: Er kippt aus dem Feld, schiesst mit dem Wasser hinaus und wird im breiteren Bett langsamer. */
export function abtrieb(p: typeof STURZ, seit: number, h: { mitte: readonly [number, number, number]; los: number; quer: number }, spiegel: number): { da: boolean; weg: number; quer: number; sinkt: number; steil: number; dreh: number } {
  const t = Math.max(0, seit - h.los * 1.1), rasch = 6.4, ruhig = 2.7, tau = 2.6, an = .5, u = Math.max(0, t - an), weg = t < an ? rasch * t * t / (2 * an) : rasch * an / 2 + ruhig * u + (rasch - ruhig) * tau * (1 - Math.exp(-u / tau));
  const w = Math.min(1, weg / 5), g = w * w * (3 - 2 * w), oben = spiegel - p.sohle + (p.bett + 1.45 - (spiegel - p.sohle)) * g - p.gefaelle * weg, tanz = .16 * Math.sin(seit * 2.3 + h.los * 20) * g, unter = Math.max(0, weg - p.lang + 16) * .16;
  const ziel = oben + tanz - unter, fall = Math.min(1, t / .55);
  return { da: weg < p.lang - 5 && seit < p.fort, weg, quer: ((h.quer - .5) * Math.min(weg * .22, 7)) - p.zug * Math.max(0, weg - 6), sinkt: (ziel - h.mitte[1]) * fall * fall, steil: 1 - .8 * g, dreh: (h.quer - .5) * 3.4 * (1 - Math.exp(-t / 1.6)) + .12 * Math.sin(seit * .9 + h.los * 9) * g };
}
/** Laufende Lage für die Figur; `Wehrsturz` führt sie, solange Wasser schiesst. */
export const STURZLAGE = { an: false, achse: 0, spiegel: 0, weite: 0, felder: [0, 0, 0] as number[], strom: [0, 0, 0] as number[], stand: sturzstand() };
/** Schub in m/s auf eine Figur mit den Füssen auf `y`: talab und zum näheren Ufer hin. Bis Knöchelhöhe steht man. */
export function sturzschub(x: number, z: number, y: number): [number, number] | null {
  const L = STURZLAGE; if (!L.an) return null; const ab = x - L.achse; if (ab < -.5 || ab > STURZ.lang || Math.abs(z - L.felder[1]! + STURZ.zug * Math.max(0, ab - 6)) > STURZ.breit / 2 + 3) return null;
  let i = 0; for (let k = 1; k < 3; k++) if (Math.abs(L.felder[k]! - z) < Math.abs(L.felder[i]! - z)) i = k;
  const d = sturzdruck(STURZ, L.strom, L.stand, ab, i as 0 | 1 | 2, Math.abs(z - L.felder[i]!), L.weite, L.spiegel, y); if (d.tiefe < .25) return null;
  const k = Math.min(1, (d.tiefe - .25) / .5) * .75, mitte = L.felder[1]! - STURZ.zug * Math.max(0, ab - 6); return [d.tempo * k, (z < mitte ? -1 : 1) * d.tempo * k * .3];
}
/** Was die Figur aus eigener Kraft lief: gemessenes Tempo ohne den Schub des Wassers, zwischen Stand und eigenem Tempo. Bliebe der Schub im Nachlauf, käme er im nächsten Bild noch einmal dazu. */
export const ohneSchub = (gemessen: number, schub: number, eigen: number): number => (schub === 0 ? gemessen : Math.max(Math.min(0, eigen), Math.min(Math.max(0, eigen), gemessen - schub)));
/** Eine Übergabe statt zwei Kanten: Anteil des Durchlass-Sogs `ab` Meter hinter dem Mund, voll bis 1,5 m vor seinem `ende`, null ab 1,5 m dahinter. Der Rest ist Sturzbach. */
export const soganteil = (ab: number, ende: number, halb = 1.5): number => { const t = Math.max(0, Math.min(1, (ende + halb - ab) / (2 * halb))); return t * t * (3 - 2 * t); };
/** An der Figur ist es ein Wasser: Sog und Sturzbach nach Anteil gemischt, nie beide ganz. Der Körper läuft mit Wasserwiderstand auf dieses Tempo zu, auch wenn es null ist; `zug` ist sein Tempo (m/s).
 * `land`: Die Füsse stehen auf trockenem Grund ohne Strom. Dann bremst nicht Wasser, sondern die Haftreibung µ·g (Coulomb, unabhängig vom Tempo). */
export function zieheWasser(zug: { x: number; z: number }, g: number, sog: readonly [number, number], schub: readonly [number, number] | null, dt: number, land = false): void {
  const x = g * sog[0] + (1 - g) * (schub?.[0] ?? 0), z = g * sog[1] + (1 - g) * (schub?.[1] ?? 0);
  if (land && !x && !z) {
    const v = Math.hypot(zug.x, zug.z), rest = v && Math.max(0, v - PHYSIK.weg.bodenreibung * PHYSIK.schwerkraft * dt) / v;
    zug.x *= rest; zug.z *= rest; return;
  }
  driftSchritt(zug, [x, z], dt);
  // Der quadratische Widerstand läuft nur langsam auf null zu: den Rest nimmt der Stand der Füsse.
  if (!x && !z && Math.hypot(zug.x, zug.z) < .05) zug.x = zug.z = 0;
}
/** Wasser drückt niemanden eine Böschung hinauf: Stiege der Boden `weite` Meter voraus in Richtung des Zugs steiler als `grenze`, fällt der Anteil hangauf weg. */
export function hangfest(zug: { x: number; z: number }, hoehe: (x: number, z: number) => number, x: number, z: number, weite: number, grenze: number): void {
  const boden = hoehe(x, z), steil = (sx: number, sz: number) => { const s = Math.hypot(sx, sz); return s > 0 && (hoehe(x + sx / s * weite, z + sz / s * weite) - boden) / weite > grenze; };
  if (!steil(zug.x, zug.z)) return;
  if (!steil(zug.x, 0)) zug.z = 0; else if (!steil(0, zug.z)) zug.x = 0; else zug.x = zug.z = 0;
}
/** Maße für das Wehr im Œntal. `bett` ist das Gelände 1 bis 4 m hinter der Achse, `lang` und `seite` die Fläche des Bilds, `wolken` die Gischt. */
export const STURZ = { sohle: 3.35, bett: 42.45, gefaelle: .012, breit: 21, rauh: 28, /* Regel der Leitung, 01.01.2027: Der Durchlass wird begehbar, wenn Tiefe mal Tempo unter 1 m²/s fällt, bei 5,4 m Weite also unter 5,4 m³/s. Bis dahin bleibt das Wasser reissend, danach klingt es ab. */ von: 4, voll: 5.9, lang: 66, seite: 14, wolken: 84, /** So viele Meter zieht das Tal je Meter nach Norden. */ zug: .3, /** Nach so vielen Sekunden ist jeder Stamm fort. */ fort: 24 } as const;
