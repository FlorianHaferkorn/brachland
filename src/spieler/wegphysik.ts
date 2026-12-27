/** D1529. Nur außerhalb des Kampfs. Antritt, Bremsung und Wende gehören der Laufsteuerung. */
import { PHYSIK } from '../engine/physik.js';
import { WINDRICHTUNG } from '../engine/windphysik.js';
import { BEWEGUNG, lenkeSprint } from './tempo.js';
import { GLEIT_SINKEN, GLEIT_TEMPO } from './gleiten.js';

const g = PHYSIK.schwerkraft, grenze = BEWEGUNG.fall.endgeschwindigkeit;
const bezug = BEWEGUNG.tragtier.reiterLast;

export function beutellast(beutel: Record<string, number>, dinge: ReadonlyMap<string, { gewicht?: number }>): number {
  let kg = 0;
  for (const id in beutel) kg += (dinge.get(id)?.gewicht ?? 0) * beutel[id];
  return kg;
}

export function eimerlast(liter: number): number {
  return PHYSIK.weg.eimermasse + liter * PHYSIK.wasserdichte / 1000;
}

/** Waagerechtes Höchsttempo bei gleicher Leistung. Arbeit je kg und
 * horizontalem Meter = Wegarbeit entlang der Schräge + Hubarbeit bergauf. */
export function hangtempo(eben: number, steigung: number, last: number, sattel: boolean): number {
  const masse = bezug + (sattel ? BEWEGUNG.tragtier.masse.min : 0);
  const weg = Math.hypot(1, steigung);
  return eben * masse / (masse + last) / (weg + g * Math.max(0, steigung) / PHYSIK.weg.ebeneArbeit);
}

/** D1578: Gleiche Vortriebskraft, a = F/m. Beim Bremsen am Reibungsgrenzwert
 * steigt die mögliche Kraft mit der Normalkraft, a bleibt gleich. Der Schnitt
 * verkürzt nur die Schritte. Das Hangtempo ist eine zusätzliche Obergrenze. */
export function lenkeMitLast(lauf: { x: number; z: number }, vx: number, vz: number, dt: number,
  auslaufen: boolean, grenze: number, kg: number, schrittweite: number): void {
  const anteil = bezug / (bezug + kg);
  const tempo = anteil * schrittweite;
  lenkeSprint(lauf, vx * tempo, vz * tempo, dt, auslaufen, auslaufen ? grenze : grenze * anteil);
}

/** Quadratischer Wasserwiderstand des passiv mitgetragenen Körpers.
 * Die aktive Schwimmgeschwindigkeit gilt relativ zum Wasser. */
export function driftSchritt(v: { x: number; z: number }, strom: readonly [number, number], dt: number): void {
  const x = strom[0] - v.x, z = strom[1] - v.z;
  const k = .5 * PHYSIK.wasserdichte * PHYSIK.weg.stromflaeche / bezug;
  const q = k * Math.hypot(x, z) * dt;
  v.x += x * q / (1 + q);
  v.z += z * q / (1 + q);
}

interface Flug { y: number; steigen: number }

/** Exakte Bahn unter quadratischem Widerstand. Die vorgegebene Endgeschwindigkeit
 * legt ρ·cw·A/(2m) = g/v∞² fest. Beim Durchgang durch den Scheitel wechselt das Vorzeichen. */
function luftschritt(y: number, steigen: number, dt: number): Flug {
  const l = grenze ** 2 / g, rate = g / grenze;
  if (steigen > 0) {
    const winkel = Math.atan(steigen / grenze), auf = Math.min(dt, winkel / rate);
    const rest = Math.max(0, winkel - auf * rate);
    y += l * Math.log(Math.cos(rest) / Math.cos(winkel));
    if (auf === dt) return { y, steigen: grenze * Math.tan(rest) };
    dt -= auf;
    steigen = 0;
  }
  const u = -steigen / grenze, a = rate * dt, t = Math.tanh(a);
  return { y: y - l * Math.log(Math.cosh(a) + u * Math.sinh(a)), steigen: -grenze * (u + t) / (1 + u * t) };
}

/** Boden während dieses Zeitschritts als waagerecht angesetzt. Die Nullstelle
 * liefert die Geschwindigkeit zum Kontakt, auch bei einem Sprung aus y = Boden. */
export function fallSchritt(y: number, steigen: number, dt: number, boden: number): Flug & { dauer: number } {
  const ende = luftschritt(y, steigen, dt);
  if (ende.y > boden) return { ...ende, dauer: dt };
  let links = 0, rechts = dt;
  for (let i = 0; i < 32; i++) {
    const mitte = (links + rechts) / 2;
    if (luftschritt(y, steigen, mitte).y > boden) links = mitte;
    else rechts = mitte;
  }
  return { y: boden, steigen: luftschritt(y, steigen, rechts).steigen, dauer: rechts };
}

/** Flug in der Vertikalebene. Auftrieb steht senkrecht zur Anströmung,
 * Widerstand entgegen. Beide wachsen mit v². Aus dem stationären Flug
 * (12, −4) m/s folgen beide Koeffizienten durch Kräftegleichgewicht. */
export function schirmSchritt(vor: number, steigen: number, dt: number) {
  const k = g / Math.hypot(GLEIT_TEMPO, GLEIT_SINKEN) ** 3;
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  let weg = 0, hub = 0;
  for (let i = 0; i < n; i++) {
    const f = k * Math.hypot(vor, steigen);
    const ax = -f * (GLEIT_SINKEN * vor + GLEIT_TEMPO * steigen);
    const ay = f * (GLEIT_TEMPO * vor - GLEIT_SINKEN * steigen) - g;
    weg += (vor + ax * h / 2) * h;
    hub += (steigen + ay * h / 2) * h;
    vor += ax * h;
    steigen += ay * h;
  }
  return { vor, steigen, weg, hub };
}

/** Begrenzte Kursänderung in der Luft, entsprechend höchstens g Querbeschleunigung
 * (45° Querneigung im stationären Flug). Wind ist eine Geschwindigkeit, keine Kraft. */
export function gleitbahn(v: { x: number; z: number }, steigen: number, zielX: number, zielZ: number,
  wind: number | { windX: number; windZ: number }, dt: number) {
  const wx = typeof wind === 'number' ? wind * WINDRICHTUNG[0] : wind.windX;
  const wz = typeof wind === 'number' ? wind * WINDRICHTUNG[1] : wind.windZ;
  const vx = v.x - wx, vz = v.z - wz, tempo = Math.hypot(vx, vz);
  const richtung = tempo > 0 ? Math.atan2(vz, vx) : Math.atan2(zielZ, zielX);
  const ziel = Math.atan2(zielZ, zielX) - richtung;
  const dreh = g * dt / Math.max(tempo, .01);
  const winkel = richtung + Math.max(-dreh, Math.min(dreh, Math.atan2(Math.sin(ziel), Math.cos(ziel))));
  const flug = schirmSchritt(tempo, steigen, dt);
  const x = Math.cos(winkel), z = Math.sin(winkel);
  return {
    dx: x * flug.weg + wx * dt, dz: z * flug.weg + wz * dt, hub: flug.hub,
    vx: x * flug.vor + wx, vz: z * flug.vor + wz, steigen: flug.steigen,
  };
}

/** Ein Gefälle bis zur begehbaren Schräge plus eine Stufe bleibt ein Schritt. */
export function bodenFolgt(abfall: number, weg: number, grenze: number): boolean {
  return abfall <= PHYSIK.weg.stufenhoehe + grenze * weg;
}
