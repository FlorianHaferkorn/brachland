/** D1586–D1590. Der Gurt gehört zur laufenden Partie, der Beutel zum Spielstand.
 * In der Übung sind beide privat. Alle Zeiten sind Simulationssekunden. */
import roh from '../../content/geraete.json';
import werte from '../../content/geraetewerte.json';
import { Geraete, type Geraetewerte } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import { WINDRICHTUNG, windtempo } from '../engine/windphysik.js';
import { sichtFrei, type Versperrt } from './sichtlinie.js';
import { antrieb, jagdart, lenke } from './gegnersinn.js';
import { elementFaktor, type Aufsatz } from './geraete.js';
import type { Kampfgeraet, Kaempfer, Kampfwelt, Schieber } from './echtzeit.js';

export const BETRIEB: Geraetewerte = werte;
const { rauch: R, zaun: Z, loescher: L, koeder: K, schwaden: N } = BETRIEB;
type Ort = { x: number; y: number; z: number };
type Wind = { windX: number; windZ: number };
type Wetter = Wind & { regenMmH: number; bodennaesse: number };
export type Griff = 'raeucherkanne' | 'loescher' | 'zaungeraet';
export interface Tasche {
  anzahl: (id: string) => number;
  nimm: (id: string) => boolean;
}
interface Wolke extends Ort {
  ab: Ort; vx: number; vy: number; vz: number; varianz: number; aufsatz: Aufsatz; mg: number; erreicht: Set<string>;
  mitX: number; mitZ: number; scherX: number; scherZ: number;
}
interface Schnee extends Ort {
  vx: number; vy: number; vz: number; alter: number; kg: number;
}
interface Koeder extends Ort { vx: number; vy: number; vz: number; liegt: boolean; rest: number }
export interface Gurt {
  fach: Record<Griff, Kampfgeraet>;
  wahl: Griff;
  tasche: Tasche;
  wolken: Wolke[];
  schnee: Schnee[];
  koeder?: Koeder;
  wetter?: Wetter;
  imWasser: boolean;
  versperrt?: Versperrt;
  boden?: (x: number, z: number) => number;
  zeit: number;
  sperre: number;
  husten: number;
  rueckschlag: number;
  balg: number;
  ventilAb?: number;
  impuls?: ReturnType<typeof zaunimpuls>;
}

function probetasche(): Tasche {
  const beutel: Record<string, number> = { ...BETRIEB.uebung };
  return {
    anzahl: id => beutel[id] ?? 0,
    nimm: id => (beutel[id] ?? 0) > 0 && beutel[id]-- > 0,
  };
}

export function neuerGurt(tasche = probetasche()): Gurt {
  const daten = Geraete.parse(roh);
  function voll(id: Griff): Kampfgeraet {
    const geraet = daten.find(g => g.id === id)!;
    return { geraet, aufsatz: geraet.aufsaetze[0], fuellung: geraet.betriebsstoff.jeFuellung, vorrat: tasche.anzahl(geraet.betriebsstoff.gegenstand) };
  }
  return {
    fach: { raeucherkanne: voll('raeucherkanne'), loescher: voll('loescher'), zaungeraet: voll('zaungeraet') },
    wahl: 'raeucherkanne', tasche, wolken: [], schnee: [], zeit: 0, sperre: 0, husten: 0, rueckschlag: 0, balg: 0, imWasser: false,
  };
}

export function legeAn(w: Kampfwelt, g: Gurt): void {
  w.gurt = g;
  w.geraet = g.fach[g.wahl];
  for (const fach of Object.values(g.fach)) fach.bezahlt = undefined;
}

export function waehleGeraet(w: Kampfwelt, wahl: Griff): boolean {
  const g = w.gurt;
  if (!g || w.spielerin.phase !== 'bereit') return false;
  const fach = g.fach[wahl];
  if (wahl === 'raeucherkanne' && g.wahl === wahl) {
    const a = fach.geraet.aufsaetze;
    fach.aufsatz = a[(a.indexOf(fach.aufsatz) + 1) % a.length];
  }
  g.wahl = wahl;
  w.geraet = fach;
  return true;
}

export function windAmGurt(g: Gurt, p: Ort): Wind {
  if (g.wetter) return g.wetter;
  const v = windtempo(p.x, p.z, g.zeit);
  return { windX: v * WINDRICHTUNG[0], windZ: v * WINDRICHTUNG[1] };
}

export function balgstoss(p: Ort & { blick: number }, aufsatz: Aufsatz): Wolke {
  const x = -Math.sin(p.blick), z = -Math.cos(p.blick);
  return {
    ab: { x: p.x, y: p.y, z: p.z }, x: p.x + R.vorM * x, y: p.y + R.hoeheM, z: p.z + R.vorM * z,
    vx: x * R.auslassMs, vy: 0, vz: z * R.auslassMs, varianz: R.sigmaM ** 2, aufsatz,
    mitX: 0, mitZ: 0, scherX: 0, scherZ: 0,
    erreicht: new Set(), mg: R.masseMg * aufsatz.verbrauch,
  };
}

/** Gaußwolke. Je Achse σ² = σ₀² + 2Dt. Das Raumintegral der Konzentration
 * bleibt mg. Die zugemischte Luft verdünnt auch den Dichteunterschied.
 * Boussinesq-Näherung a = g Δρ/ρ, lineare Mitnahme dv/dt = (Wind-v)/τ.
 * Exakt bei konstantem Wind und Auftrieb innerhalb eines Teilschritts. */
export function treibe(q: Wolke, wind: Wind, dt: number): void {
  const tau = R.mitnahmeS, weg = -tau * Math.expm1(-dt / tau);
  const a = PHYSIK.schwerkraft * R.dichteDefizit * (R.sigmaM ** 2 / q.varianz) ** 1.5;
  // Nur fürs Bild: Windweg ohne Auslassimpuls, mit derselben Trägheit wie der Schwerpunkt.
  q.scherX += N.scherungProM * (wind.windX * dt + (q.mitX - wind.windX) * weg);
  q.scherZ += N.scherungProM * (wind.windZ * dt + (q.mitZ - wind.windZ) * weg);
  q.mitX += (wind.windX - q.mitX) * weg / tau;
  q.mitZ += (wind.windZ - q.mitZ) * weg / tau;
  q.x += wind.windX * dt + (q.vx - wind.windX) * weg;
  q.z += wind.windZ * dt + (q.vz - wind.windZ) * weg;
  q.y += a * tau * dt + (q.vy - a * tau) * weg;
  q.vx += (wind.windX - q.vx) * weg / tau;
  q.vz += (wind.windZ - q.vz) * weg / tau;
  q.vy += (a * tau - q.vy) * weg / tau;
  q.varianz += 2 * R.diffusionM2s * dt;
}

export function konzentration(q: Wolke, p: Ort): number {
  const r2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2;
  return q.mg * Math.exp(-r2 / (2 * q.varianz)) / (2 * Math.PI * q.varianz) ** 1.5;
}

export function co2Kg(fach: Kampfgeraet): number {
  return L.fuellungKg * fach.fuellung / fach.geraet.betriebsstoff.jeFuellung;
}

/** Sichtbarer Anteil des Ausstoßes, ohne eigene Treffer. Im Kernstrahl gilt
 * die Flugzeit des Schneerohrs, danach bremst eingemischte Luft den Strahl.
 * Abwärts wirkt g (1 − ρLuft/ρGemisch) gegen linearen Widerstand. */
function senkeSchnee(g: Gurt, dt: number, grund: number): void {
  const kernS = g.fach.loescher.aufsatz.reichweite / L.strahlMs;
  const sinken = -PHYSIK.schwerkraft * N.sinkanteil * N.sinkzeitS;
  const wegY = -N.sinkzeitS * Math.expm1(-dt / N.sinkzeitS);
  for (let i = g.schnee.length - 1; i >= 0; i--) {
    const q = g.schnee[i];
    const kern = Math.min(dt, Math.max(0, kernS - q.alter));
    q.alter += dt;
    if (q.alter >= N.nebelS) { g.schnee.splice(i, 1); continue; }
    const frei = dt - kern, weg = -N.bremszeitS * Math.expm1(-frei / N.bremszeitS);
    const wind = windAmGurt(g, q);
    q.x += q.vx * kern + wind.windX * frei + (q.vx - wind.windX) * weg;
    q.z += q.vz * kern + wind.windZ * frei + (q.vz - wind.windZ) * weg;
    q.vx += (wind.windX - q.vx) * weg / N.bremszeitS;
    q.vz += (wind.windZ - q.vz) * weg / N.bremszeitS;
    q.y += sinken * dt + (q.vy - sinken) * wegY;
    q.vy += (sinken - q.vy) * wegY / N.sinkzeitS;
    const boden = g.boden?.(q.x, q.z) ?? grund;
    if (q.y < boden) { q.y = boden; q.vy = 0; }
    // Die Kameraschranke reicht bis 45 cm über Grund. Nur auf Wandhöhe abfragen.
    if (g.versperrt?.(q.x, Math.max(q.y, boden + R.hoeheM), q.z))
      g.schnee.splice(i, 1);
  }
}

/** Energieäquivalent C aus E = C U²/2. Die Nässe öffnet einen zweiten
 * Strompfad. Seine Energie fehlt am Ziel, die Stablänge bleibt gleich.
 * Aufteilung als Setzung, kein Modell für Körperwiderstände oder Verletzungen. */
export function zaunimpuls(naesse: number) {
  const farad = 2 * Z.energieJ / Z.spannungV ** 2;
  const eigenJ = Z.energieJ * Z.nassAnteil * Math.min(1, Math.max(0, naesse));
  return { farad, eigenJ, zielJ: Z.energieJ - eigenJ };
}

export function wirfKoeder(g: Gurt, s: Kaempfer): boolean {
  if (s.phase !== 'bereit' || g.koeder || !g.tasche.nimm('koeder')) return false;
  g.koeder = { x: s.x, y: s.y + K.hoeheM, z: s.z, vx: -Math.sin(s.blick) * K.wurfMs, vz: -Math.cos(s.blick) * K.wurfMs,
    vy: K.aufwaertsMs, liegt: false, rest: K.dauerS };
  return true;
}

/** Kurzer Wurf, Luftwiderstand vernachlässigt. Weicher Köder bleibt beim
 * unelastischen Aufprall liegen. An Hindernissen fällt er senkrecht ab. */
function fliege(g: Gurt, k: Koeder, grund: number, dt: number, schiebe?: Schieber): void {
  if (k.liegt) {
    k.rest -= dt;
    if (k.rest <= 0) g.koeder = undefined;
    return;
  }
  const x = k.x + k.vx * dt, z = k.z + k.vz * dt;
  const [nx, nz] = schiebe ? schiebe(x, z) : [x, z];
  if (nx !== x || nz !== z) k.vx = k.vz = 0;
  k.x = nx; k.z = nz;
  k.y += (k.vy - PHYSIK.schwerkraft * dt / 2) * dt;
  k.vy -= PHYSIK.schwerkraft * dt;
  const y = g.boden?.(nx, nz) ?? grund;
  if (k.y <= y) { k.y = y; k.liegt = true; k.vx = k.vy = k.vz = 0; }
}

export function lockt(g: Gurt, p: Pick<Ort, 'x' | 'z'>) {
  const k = g.koeder;
  return k?.liegt && Math.hypot(p.x - k.x, p.z - k.z) <= K.lockradiusM ? k : undefined;
}

export interface Einwirkung {
  ruhig: number; weicht: number; blind: number; kalt: number;
}

export function wirkungAn(k: Kaempfer): Einwirkung {
  return k.einwirkung ??= { ruhig: 0, weicht: 0, blind: 0, kalt: 0 };
}

function atme(g: Gurt, q: Wolke, k: Kaempfer, selbst: boolean, haltung: number): void {
  const blind = q.aufsatz.zustand === 'geblendet';
  if (k.phase === 'gefallen' || k.aufgegeben !== undefined || k.zustand === 'rueckgefuehrt' || k.zustand === 'wirtTot') return;
  if (!selbst && !blind && (k.werte.mensch || !k.werte.elemente?.length)) return;
  // Die Quelle bleibt am Ausstoßort. Der Wind trägt die Wolke auch über
  // die Nahbereichsgrenze hinaus, dort ist sie nur noch sichtbar (§18).
  if (Math.hypot(k.x - q.ab.x, k.z - q.ab.z) > q.aufsatz.reichweite) return;
  const atem = { x: k.x, y: k.y + k.werte.hoehe * R.atemAnteil, z: k.z };
  if (konzentration(q, atem) < R.schwelleMgM3) return;
  if (g.versperrt && !sichtFrei([q.x, q.y, q.z], [atem.x, atem.y, atem.z], g.versperrt, k.werte.radius)) return;
  if (selbst) {
    g.husten = R.hustenS;
    if (!blind) return;
  }
  const e = wirkungAn(k), dauer = q.aufsatz.dauerSek * elementFaktor('holz', k.werte.elemente);
  if (blind) e.blind = Math.max(e.blind, dauer);
  else {
    e.ruhig = Math.max(e.ruhig, dauer);
    if (q.aufsatz.id === 'rainfarn') {
      e.weicht = Math.max(e.weicht, dauer);
      if (!q.erreicht.has(k.id)) {
        q.erreicht.add(k.id);
        k.haltung -= haltung * q.aufsatz.haltung * elementFaktor('holz', k.werte.elemente);
        k.seitTreffer = 0;
      }
    }
  }
  // Ein schon angesetzter Schlag läuft aus, keine neue Angriffskette.
  if (!selbst) k.folge = [];
}

export function abgelenkt(g: Gurt, k: Kaempfer): boolean {
  return !!(k.einwirkung?.ruhig || k.einwirkung?.blind ||
    (!k.werte.mensch && !k.werte.wache && jagdart(k.werte.gegnerart) && lockt(g, k)));
}

/** Gang zum Futter, vor Rainfarn zurückweichen oder auslaufen. Wie beim
 * Gegnersinn teilen sich Schub und Drehmoment die verfügbare Bodenhaftung. */
export function weicheAus(g: Gurt, k: Kaempfer, s: Kaempfer, dt: number, schiebe?: Schieber): void {
  const art = k.werte.gegnerart;
  if (!jagdart(art)) return;
  const futter = lockt(g, k), weg = k.einwirkung?.weicht;
  const ziel = weg ? s : futter;
  const motor = antrieb(art, k.werte);
  const j = k.jagd ??= { vx: 0, vz: 0, omega: 0, seite: 1, lauert: 0, scheu: 0, absetzen: 0, leben: k.leben };
  let vx = 0, vz = 0, omega = 0;
  if (ziel && k.phase === 'bereit' && !k.einwirkung?.blind && !k.werte.mensch) {
    const dx = ziel.x - k.x, dz = ziel.z - k.z, d = Math.hypot(dx, dz);
    const diff = Math.atan2(-dx, -dz) - k.blick, winkel = Math.atan2(Math.sin(diff), Math.cos(diff));
    const tempo = (weg ? -R.ausweichenMs : Math.min(K.gangMs, Math.sqrt(2 * motor.a * Math.max(0, d - K.abstandM)))) *
      Math.max(0, Math.cos(winkel));
    if (d > 0) {
      omega = Math.sign(winkel) * Math.min(Math.abs(winkel) / dt, Math.sqrt(2 * motor.alpha * Math.abs(winkel)));
      vx = dx * tempo / d; vz = dz * tempo / d;
    }
  }
  lenke(j, motor, dt, vx, vz, omega);
  k.blick += j.omega * dt;
  const x = k.x + j.vx * dt, z = k.z + j.vz * dt;
  [k.x, k.z] = schiebe ? schiebe(x, z) : [x, z];
  if (k.x !== x) j.vx = 0;
  if (k.z !== z) j.vz = 0;
}

export function schrittGurt(w: Kampfwelt, g: Gurt, dt: number, haltung: number, schiebe?: Schieber): void {
  const s = w.spielerin, fach = g.fach[g.wahl];
  g.zeit += dt;
  g.impuls = undefined;
  g.sperre = Math.max(0, g.sperre - dt);
  g.rueckschlag = Math.max(0, g.rueckschlag - dt);
  g.husten = Math.max(0, g.husten - dt);
  if (g.koeder) fliege(g, g.koeder, s.y, dt, schiebe);
  for (const k of [s, ...w.gegner]) {
    const e = k.einwirkung;
    if (!e) continue;
    e.ruhig = Math.max(0, e.ruhig - dt); e.weicht = Math.max(0, e.weicht - dt);
    e.blind = Math.max(0, e.blind - dt); e.kalt = Math.max(0, e.kalt - dt);
    if (!e.ruhig && !e.weicht && !e.blind && !e.kalt) k.einwirkung = undefined;
  }
  if (s.schlag.geraet && (s.phase === 'aktiv' || s.phase === 'erholung')) {
    if (fach.bezahlt !== s.schwung) {
      fach.bezahlt = s.schwung;
      const stoff = fach.geraet.betriebsstoff;
      if (s.schlag.geraet.wechsel) {
        if (g.tasche.nimm(stoff.gegenstand)) fach.fuellung = stoff.jeFuellung;
        fach.vorrat = g.tasche.anzahl(stoff.gegenstand);
      } else if (g.wahl === 'raeucherkanne') {
        fach.fuellung -= fach.aufsatz.verbrauch;
        g.balg = 0;
      } else if (g.wahl === 'loescher') {
        g.ventilAb = fach.fuellung;
      } else if (g.wahl === 'zaungeraet') {
        fach.fuellung -= fach.aufsatz.verbrauch;
        g.sperre = Z.periodeS;
        g.impuls = zaunimpuls(g.imWasser ? 1 : Math.max(g.wetter?.bodennaesse ?? 0, (g.wetter?.regenMmH ?? 0) / Z.regenVollMmH));
      }
    }
    if (s.phase === 'aktiv' && !s.schlag.geraet.wechsel) {
      if (g.wahl === 'raeucherkanne' && s.zeit + 1e-9 >= g.balg / R.balgHz && g.balg / R.balgHz < s.schlag.aktiv) {
        const q = balgstoss(s, fach.aufsatz);
        q.erreicht = s.erreicht;
        g.wolken.push(q); g.balg++;
      }
    }
    if (g.wahl === 'loescher' && !s.schlag.geraet.wechsel && g.ventilAb !== undefined) {
      // Vom Öffnungszeitpunkt bis jetzt, einschließlich des angebrochenen
      // letzten Schritts. Wird sie getroffen, schließt das Ventil sofort.
      const offen = s.phase === 'aktiv' ? s.zeit : s.schlag.aktiv;
      const vorher = co2Kg(fach);
      fach.fuellung = Math.max(0, g.ventilAb - offen * fach.geraet.betriebsstoff.jeFuellung / L.entleerungS);
      const kg = vorher - co2Kg(fach);
      if (kg > 0) g.schnee.push({ kg, alter: 0, x: s.x, y: s.y + R.hoeheM, z: s.z,
        vx: -L.strahlMs * Math.sin(s.blick), vy: 0, vz: -L.strahlMs * Math.cos(s.blick) });
    }
  }
  if (g.schnee.length) senkeSchnee(g, dt, s.y);
  for (let i = g.wolken.length - 1; i >= 0; i--) {
    const q = g.wolken[i];
    treibe(q, windAmGurt(g, q), dt);
    if (g.versperrt?.(q.x, q.y, q.z) || konzentration(q, q) < R.schwelleMgM3) { g.wolken.splice(i, 1); continue; }
    atme(g, q, s, true, haltung);
    for (const k of w.gegner) atme(g, q, k, false, haltung);
  }
}

/** In der Welt nutzt das Tier seine normale Wendegeschwindigkeit und
 * Trittprüfung. Erst nach der Landung ist der Köder ein Ziel. */
export function folgeKoeder(g: Gurt, tier: Ort & { kurs: number; locktempo?: number }, dt: number,
  wende: (ziel: number, tempo: number) => number, frei: (x: number, z: number, tempo: number) => boolean): boolean {
  const k = lockt(g, tier);
  if (!k && !tier.locktempo) return false;
  let soll = 0;
  if (k) {
    const dx = tier.x - k.x, dz = tier.z - k.z, ziel = Math.atan2(dx, dz);
    const rest = Math.max(0, Math.hypot(dx, dz) - K.abstandM);
    if (rest > 0) tier.kurs = wende(ziel, tier.locktempo ?? 0);
    soll = Math.min(K.gangMs, Math.sqrt(2 * K.beschleunigungMs2 * rest)) * Math.max(0, Math.cos(ziel - tier.kurs));
  }
  const dv = K.beschleunigungMs2 * dt, v = tier.locktempo ?? 0;
  tier.locktempo = Math.max(v - dv, Math.min(v + dv, soll));
  const x = tier.x - Math.sin(tier.kurs) * tier.locktempo * dt, z = tier.z - Math.cos(tier.kurs) * tier.locktempo * dt;
  if (frei(x, z, tier.locktempo)) { tier.x = x; tier.z = z; }
  else tier.locktempo = 0;
  return true;
}
