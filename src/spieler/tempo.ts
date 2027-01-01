/**
 * BRACHLAND — Fortbewegungstempi an einer Stelle
 *
 * ## Warum diese Datei existiert
 *
 * Dieselbe Zahl stand an drei Orten und war an allen dreien verschieden:
 *
 * | Quelle | gehen | rennen |
 * |---|---|---|
 * | `RegionsSzene.tsx` (der Code, der läuft) | 4,2 | 11,0 |
 * | Ledger D18 (die Entscheidung) | 3,0 | 7,0 |
 * | `tools/masstab.ts` (die Messung) | 1,4 | 5,0 |
 *
 * `npm run masstab` meldete deshalb „Querung gehen 48 min" für ein Spiel, in dem
 * man 16 min braucht — die Messung beschrieb einen Fußgänger, den es nicht gibt.
 * Aufgefallen ist es erst, als `tools/gleitcheck.ts` den Gleitflug gegen den
 * Fußweg rechnen sollte und dafür ein Renntempo brauchte.
 *
 * Ein reines Modul ohne three.js und React, damit die Werkzeuge es importieren
 * können — dieselbe Bauart wie `ausdauer.ts` und `spiel/reiten.ts`.
 *
 * **Seit D412 stehen die Zahlen in `content/bewegung.json`** (Schema `Bewegung`), je mit
 * Realwert und Begründung der Abweichung (D398). Wer eine ändert, ändert sie dort, und
 * Spiel wie Messung ziehen mit; dieses Modul reicht sie nur unter den alten Namen weiter.
 */
import { PHYSIK } from '../engine/physik.js';
import BEWEGUNG_ROH from '../../content/bewegung.json';
import type { Bewegung } from '../data/schema.js';

/** Die Bewegungswerte, geprüft von `npm run validate`. */
export const BEWEGUNG = BEWEGUNG_ROH as Bewegung;

/**
 * Renntempo aus der Adresse, für den Vergleich am M1 (D411: „Rennen 7,0 gegen 8,5 probieren“).
 *
 * `?renntempo=7` oder `?renntempo=8.5` (auch `7,0`). Zugelassen ist nur, was in
 * `laufen.rennenProbe` steht — ein Tippfehler in der Adresse soll kein drittes Tempo
 * erfinden, das dann jemand für einen Spielwert hält. Sonst gilt die Vorgabe des gewählten Gangs.
 * Muster wie `src/world/echt.ts`: gelesen einmal beim Laden, ohne Adresse (Werkzeuge, Tests)
 * der Standard.
 */
export function renntempoAusAdresse(suche: string, laufen = BEWEGUNG.laufen): number {
  const parameter = new URLSearchParams(suche);
  const vorgabe = parameter.get('kimodo') === '1' ? laufen.rennen.kimodo : laufen.rennen.standard;
  const wert = Number(parameter.get('renntempo')?.replace(',', '.'));
  // D1842. Mit Kimodo gibt es nur das eine Renntempo, für ein anderes fehlt die Bewegung.
  if (vorgabe === laufen.rennen.kimodo) return vorgabe;
  return laufen.rennenProbe.find(r => Math.abs(r - wert) < 1e-6) ?? vorgabe;
}

/**
 * Laufschritt und Rennen in Metern je Sekunde.
 *
 * Der Laufschritt ist schneller als der Mensch geht (1,4): Faktor 3, die eine
 * benannte Abweichung der Bewegung — die Region ist 4 km breit, und der Weg ist sonst
 * reine Wartezeit (Ledger G-27, D18). Die **Strecken** sind 1 : 1.
 *
 * Rennen war 11,0 m/s — schneller als der 100-m-Weltrekord im Mittel, auf Dauer und
 * ohne Ermüdung (Physik-Prüfung v1 §4.7). Seit D411/D412 **8,5 m/s**: Faktor 2 zum
 * Laufschritt, zehrt weiter nicht (D55). D1339 senkt das Tempo für Kimodo.
 * Ein erlaubter Wert in `?renntempo=` hat in beiden Fällen Vorrang.
 */
export const GEHEN = BEWEGUNG.laufen.gehen;

/**
 * Waten.
 *
 * Waten greift auf 39,5 km Bachlauf — jeden Bach der Region, denn ein Gebirgsbach
 * ist mit 4 m Breite und 85 cm Tiefe genau das: watbar, nicht schwimmbar. Für
 * schwimmbar sorgen die Weiher (`SCHWIMMEN_AB`).
 *
 * Was Waten kostet, ist genau das, was
 * einen Bach zu einem Hindernis macht: Tempo, ein bisschen Ausdauer, und **kein
 * Sprung**. Wer über den Bach will, sucht die schmale Stelle oder springt vorher ab.
 */
export const WATEN_AB = 0.30;
export const WATEN_TEMPO = 1.9;
export const WATEN_JE_SEK = 7;

/** Brusttiefe in m (RegionsSzene). */
export const SCHWIMMEN_AB = 1.35;
/** Vorhandene Spielwerte aus RegionsSzene, m/s und Ausdauerpunkte/s ohne Tauchzeug. */
export const SCHWIMMEN_TEMPO = 1.6;
export const SCHWIMMEN_JE_SEK = 9;

/** Meldet Sprint aus dem Bodenschritt nach der Kollisionsauflösung. */
export function istBodensprint(sprintVortrieb: boolean, trockenerBoden: boolean, tempo: number): boolean {
  return sprintVortrieb && trockenerBoden && tempo > GEHEN + 0.02;
}
export const RENNEN = renntempoAusAdresse(typeof location === 'undefined' ? '' : location.search);

/**
 * Klettertempo senkrecht in m/s (D412: 2,2 → 1,0, Faktor 3 auf rund 0,3 m/s).
 *
 * Stand bis D412 als Konstante in `RegionsSzene.tsx`. Die Reichweite je voller
 * Ausdauer bleibt (`klettern.reichweite`, 13,75 m); `ausdauer.ts` rechnet die Zehrung
 * daraus, damit Tempo und Reichweite nicht auseinanderlaufen.
 */
export const KLETTERN_TEMPO = BEWEGUNG.klettern.tempo;

/**
 * D942: Weg eines Bildes bei aufgeschaltetem Ziel. Quer zum Ziel geht es höchstens `gradJeSekunde` um es herum (nie unter
 * `mindest` m/s); der Anteil auf das Ziel zu oder von ihm weg bleibt. Mit vollem Laufschritt drehte sich das Bild aus 1–2,5 m
 * mit 100–180° je Sekunde. `zumX/zumZ`: von der Figur zum Ziel.
 */
export function bremseUmkreisen(dx: number, dz: number, zumX: number, zumZ: number, dt: number, u = BEWEGUNG.umkreisen): [number, number] {
  const d = Math.hypot(zumX, zumZ);
  if (d < 1e-3 || dt <= 0) return [dx, dz];
  const rx = zumX / d, rz = zumZ / d, hin = dx * rx + dz * rz, quer = dz * rx - dx * rz;
  const grenze = Math.max(u.mindest, u.gradJeSekunde * Math.PI / 180 * d) * dt;
  if (Math.abs(quer) <= grenze) return [dx, dz];
  const q = Math.sign(quer) * grenze;
  return [hin * rx - q * rz, hin * rz + q * rx];
}

/** Schwerkraft in m/s² und Absprunggeschwindigkeit in m/s. */
export const SCHWERKRAFT = PHYSIK.schwerkraft;
export function absprungAusAdresse(suche: string): number {
  const s = BEWEGUNG.sprung;
  return new URLSearchParams(suche).get('kimodo') === '1' ? s.kimodo : s.standard;
}
export const ABSPRUNG = absprungAusAdresse(typeof location === 'undefined' ? '' : location.search);

/** D1339 · Höhenänderung beim freien Wurf, m. Die mittlere Steigrate
 * über dt ist bei konstanter Schwerkraft exakt, auch über den Scheitel. */
export function sprungweg(vorher: number, nachher: number, dt: number): number {
  return (vorher + nachher) * .5 * dt;
}

/** Scheitelhöhe eines Sprungs in Metern: v² / 2g. */
export const SPRUNGHOEHE = (ABSPRUNG * ABSPRUNG) / (2 * SCHWERKRAFT);

/**
 * Wie lange man für eine Strecke braucht, in Sekunden.
 *
 * Mit Umwegfaktor, weil niemand die Luftlinie geht: Gelände, Steigungsgrenze und
 * Gewässer machen aus jeder geraden Linie einen Bogen. 1,4 ist der übliche
 * Anhaltswert für offenes Gelände und die Annahme, mit der `gleitcheck.ts`
 * rechnet — sie steht hier, damit beide Seiten dieselbe benutzen.
 */
export const UMWEGFAKTOR = 1.4;

/** Im freien Sprint ändert sich die Geschwindigkeit in m/s entlang des
 * Differenzvektors. Beide Achsen teilen sich den Beschleunigungsbetrag. */
export function lenkeSprint(lauf: { x: number; z: number }, vx: number, vz: number, dt: number, bremsen: boolean,
  grenze = bremsen ? BEWEGUNG.laufen.sprintBremsen : BEWEGUNG.laufen.sprintAntritt): void {
  const ax = vx - lauf.x, az = vz - lauf.z;
  const anteil = Math.min(1, grenze * dt / (Math.hypot(ax, az) || 1));
  lauf.x += ax * anteil;
  lauf.z += az * anteil;
}

export function fussweg(meter: number, rennend = true): number {
  return (meter * UMWEGFAKTOR) / (rennend ? RENNEN : GEHEN);
}
