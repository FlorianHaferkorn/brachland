/**
 * BRACHLAND — Der Steg am Flussvater und sein Bruch (D1787, `?flutkampf=1`)
 *
 * `runde/story/szenen.md`, Szene 1: Der erste Schlag zerbricht den Steg. Das wasserseitige Ende geht zuerst, der Rest in weniger als einer Sekunde. Bretter brechen quer,
 * fallen, schwimmen auf und treiben später mit der gemeinsamen Strömung (`flutpegel.ts`) zum Durchlass. Die Pfosten bleiben. Kein Schaden, kein Kampfwert.
 * Kein three.js; gezeichnet wird in `scenes/Stegbruch.tsx`.
 */
import { PHYSIK } from '../engine/physik.js';
import { FELDSTROM, FLUTPEGEL, zugstaerke } from './flutpegel.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';

/** Werte in `content/staubecken.json`. Meter, Höhen über dem Spiegel. */
export interface Stegplan {
  /** Mitte der Kante am Ufer. */ von: readonly [number, number]; /** Grad von Norden nach Westen. */ richtung: number; lang: number; breit: number; oben: number; /** Von hier kommt der Schlag: Mitte des Flussvaters im Kampf. */ stoss: readonly [number, number];
  brett: { breit: number; dick: number; fuge: number; /** Dieses Brett fehlt, gezählt vom Ufer. */ fehlt: number };
  /** Abstand der Pfostenpaare vom Ufer. */ joche: readonly number[];
  /** `ab`: neben der Mitte. `hoch`: [Joch, Seite, Höhe] der Pfosten, die über die Bretter ragen; die übrigen enden darunter. */ pfosten: { ab: number; r: number; hoch: readonly (readonly [number, number, number])[] };
}
export type Stegart = 'brett' | 'balken' | 'joch';
/** Ein Stück, lange Achse entlang seiner z-Richtung. `ganz`: Brett, zu dem die Hälfte gehört. */
export interface Stegstueck {
  art: Stegart; ganz: number; lang: number; breit: number; dick: number; /** Sekunden nach dem Schlag. */ bricht: number;
  ruhe: readonly [x: number, y: number, z: number, gier: number];
  x: number; y: number; z: number; gier: number; roll: number; kipp: number; vx: number; vy: number; vz: number; dGier: number; dRoll: number; dKipp: number; da: boolean;
}
export interface Stegpfosten { x: number; z: number; r: number; oben: number; unten: number }
export interface Steg {
  stuecke: Stegstueck[]; bretter: { x: number; y: number; z: number; gier: number; lang: number; bricht: number }[]; pfosten: Stegpfosten[];
  /** Trittfelder vom Ufer zum Wasser: vier Ecken in x und z; ab `bricht` tragen sie nicht mehr. */ felder: { ecken: [number, number][]; bricht: number }[];
  hoehe: number; /** Sekunden seit dem Schlag, −1: er steht. */ uhr: number; ruht: boolean;
  traegt(x: number, z: number): boolean;
}

/** So lange läuft der Bruch vom wasserseitigen Ende zum Ufer. */
export const BRUCHLAUF = .72;
/** Altes Fichtenholz, durchnässt: So viel seiner Dicke taucht ein. */
const TAUCHT = .72;

export function baueSteg(feld: HoehenFeld): Steg | undefined {
  const becken = feld.staubecken, P = becken?.plan.steg; if (!becken || !P) return;
  const S = becken.spiegel, a = P.richtung * Math.PI / 180, rx = -Math.sin(a), rz = -Math.cos(a), qx = -rz, qz = rx, wurf = mulberry(178_700), B = P.brett;
  const am = (s: number, q: number): [number, number] => [P.von[0] + rx * s + qx * q, P.von[1] + rz * s + qz * q], bricht = (s: number) => .03 + (1 - s / P.lang) * BRUCHLAUF;
  const stuecke: Stegstueck[] = [], stueck = (art: Stegart, ganz: number, s: number, q: number, y: number, quer: boolean, lang: number, breit: number, dick: number, t: number) => {
    const [x, z] = am(s, q), gier = a + (quer ? Math.PI / 2 : 0), dx = x - P.stoss[0], dz = z - P.stoss[1], r = Math.hypot(dx, dz), w = Math.max(0, s / P.lang) ** 2, zufall = () => wurf() * 2 - 1;
    // Der Stoss kommt vom Leib und läuft nach aussen. Am Ende hebt er die Bretter an, am Ufer verlieren sie nur den Halt.
    const schub = .3 + 2.9 * w, seit = zufall() * (.3 + .9 * w);
    stuecke.push({ art, ganz, lang, breit, dick, bricht: t, ruhe: [x, y, z, gier], x, y, z, gier, roll: 0, kipp: 0, vx: dx / r * schub - dz / r * seit, vz: dz / r * schub + dx / r * seit, vy: (.1 + 2.7 * w) * (.7 + .6 * wurf()), dGier: zufall() * (.5 + 2 * w), dRoll: zufall() * (1 + 7 * w), dKipp: zufall() * (.6 + 3 * w), da: false });
  };
  const bretter: Steg['bretter'] = [], oben = S + P.oben;
  for (let i = 0, s = B.breit / 2 + .02; s < P.lang - B.breit / 2; i++, s += B.breit + B.fuge) {
    if (i === B.fehlt) continue;
    const versatz = (wurf() - .5) * .07, [x, z] = am(s, versatz), t = bricht(s) + (wurf() - .5) * .05, lang = P.breit * (.97 + .05 * wurf()), bei = (wurf() - .5) * .34 * lang, nr = bretter.length;
    bretter.push({ x, y: oben, z, gier: a + Math.PI / 2 + (wurf() - .5) * .03, lang, bricht: t });
    // Quer gebrochen, ungleich lang. `quer` dreht die lange Achse auf die Querrichtung.
    stueck('brett', nr, s, versatz + (bei - lang / 2) / 2, oben - B.dick / 2, true, bei + lang / 2, B.breit, B.dick, t);
    stueck('brett', nr, s, versatz + (bei + lang / 2) / 2, oben - B.dick / 2, true, lang / 2 - bei, B.breit, B.dick, t);
  }
  const balken = oben - B.dick - .07, enden = [0, ...P.joche.slice(1, -1), P.lang];
  for (const q of [-.4, .4]) for (let i = 1; i < enden.length; i++) { const von = enden[i - 1]!, bis = enden[i]!, m = von + (bis - von) * (.42 + .16 * wurf()); for (const [u, v] of [[von, m], [m, bis]] as const) stueck('balken', -1, (u + v) / 2, q, balken, false, v - u, .1, .14, bricht(m)); }
  for (const s of P.joche) stueck('joch', -1, s, 0, balken - .13, true, P.pfosten.ab * 2 + .1, .1, .12, bricht(s) + .06);
  const pfosten = P.joche.flatMap((s, j) => [-1, 1].map(seite => { const [x, z] = am(s, seite * P.pfosten.ab), h = P.pfosten.hoch.find(p => p[0] === j && p[1] === seite); return { x, z, r: P.pfosten.r, oben: S + (h ? h[2] : P.oben - B.dick - .01), unten: hoeheAufFlaeche(feld, x, z) - .6 }; }));
  const halb = P.breit / 2, felder: Steg['felder'] = [], n = 5; for (let i = 0; i < n; i++) { const u = P.lang * i / n, v = P.lang * (i + 1) / n; felder.push({ ecken: [am(u, -halb), am(v, -halb), am(v, halb), am(u, halb)], bricht: bricht((u + v) / 2) }); }
  const steg: Steg = { stuecke, bretter, pfosten, felder, hoehe: oben, uhr: -1, ruht: true,
    traegt(x, z) { const ex = x - P.von[0], ez = z - P.von[1], s = ex * rx + ez * rz, q = ex * qx + ez * qz; if (s < 0 || s > P.lang || Math.abs(q) > halb) return false; const f = felder[Math.min(n - 1, Math.floor(s / P.lang * n))]!; return steg.uhr < f.bricht; } };
  return steg;
}

const ausgang = new WeakMap<Stegstueck, Stegstueck>();
/** Nach einer Niederlage steht er wieder, als wäre nichts gewesen. */
export function stelleSteg(s: Steg): void { s.uhr = -1; s.ruht = true; for (const p of s.stuecke) { const neu = ausgang.get(p); if (neu) Object.assign(p, neu); } }
/** Der erste Schlag. */
export function brichSteg(s: Steg): void { if (s.uhr >= 0) return; for (const p of s.stuecke) if (!ausgang.has(p)) ausgang.set(p, { ...p }); s.uhr = 0; s.ruht = false; }
/** Nach geladenem Sieg: nur die Pfosten, die Bretter sind längst fort. */
export function raeumeSteg(s: Steg): void { brichSteg(s); s.uhr = 1e6; s.ruht = true; for (const p of s.stuecke) p.da = false; }

/**
 * Ein Bild weiter; `true`, solange sich etwas bewegt. `mitte`: Durchlass; `sperren`: Leib des Flussvaters als Kreise, leer, wenn er fort ist.
 * In der Luft fällt jedes Stück frei. Im Wasser trägt der Auftrieb, und die Strömung nimmt es mit; liegt es auf Grund, bleibt es liegen.
 */
export function taktSteg(s: Steg, dt: number, feld: HoehenFeld, mitte: readonly [number, number], sperren: readonly (readonly [number, number, number])[]): boolean {
  if (s.uhr < 0 || s.uhr > 1e5) return false;
  const menge = FELDSTROM[1]!, spiegel = feld.staubecken!.spiegel - FLUTPEGEL[1]!, K = zugstaerke(menge); s.uhr += dt;
  if (s.ruht && menge <= 0 && s.uhr > 2) return false;
  let bewegt = s.uhr < 2;
  for (const p of s.stuecke) {
    if (s.uhr < p.bricht || (s.uhr > 2 && !p.da)) continue;
    p.da = true; const grund = hoeheAufFlaeche(feld, p.x, p.z) + p.dick / 2, liegt = spiegel + (.5 - TAUCHT) * p.dick, nass = p.y < spiegel + .02;
    if (nass) {
      const dx = mitte[0] - p.x, dz = mitte[1] - p.z, r = Math.max(1.4, Math.hypot(dx, dz)), v = Math.min(7, K / r), auf = grund > liegt - .005, zieht = 1 - Math.exp(-dt * (auf ? 6 : 1.5)), dreh = Math.exp(-dt * 2.6);
      p.vx += ((auf ? 0 : dx / r * v) - p.vx) * zieht; p.vz += ((auf ? 0 : dz / r * v) - p.vz) * zieht;
      // Treibholz stösst aneinander und schiebt sich auseinander, sonst läge nach einer Weile alles auf einem Punkt.
      if (!auf) for (const o of s.stuecke) { if (o === p || !o.da) continue; const ex = p.x - o.x, ez = p.z - o.z, d = Math.hypot(ex, ez), soll = (p.lang + o.lang) * .3; if (d >= soll) continue; const e = d > 1e-4 ? 1 / d : 0, druck = (soll - d) * dt * 2.2; p.vx += (e ? ex * e : Math.sin(p.ruhe[0] * 40)) * druck; p.vz += (e ? ez * e : Math.cos(p.ruhe[2] * 40)) * druck; }
      p.vy += ((liegt - p.y) * 5 - p.vy) * (1 - Math.exp(-dt * 5)); p.dRoll *= dreh; p.dKipp *= dreh; p.dGier = p.dGier * Math.exp(-dt * .9) + (auf ? 0 : dt * v * .05 * Math.sin(p.ruhe[0] * 9 + p.ruhe[2] * 5));
      // Flach ist die stabile Lage, auf welcher Seite auch immer.
      const eben = 1 - Math.exp(-dt * 3.2); p.roll += (Math.round(p.roll / Math.PI) * Math.PI - p.roll) * eben; p.kipp += (Math.round(p.kipp / Math.PI) * Math.PI - p.kipp) * eben;
    } else p.vy -= PHYSIK.schwerkraft * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.gier += p.dGier * dt; p.roll += p.dRoll * dt; p.kipp += p.dKipp * dt;
    if (p.y < grund) { p.y = grund; if (p.vy < 0) p.vy = 0; if (!nass) { const reibt = Math.exp(-dt * 8); p.vx *= reibt; p.vz *= reibt; p.dRoll *= reibt; p.dKipp *= reibt; p.dGier *= reibt; const eben = 1 - reibt; p.roll += (Math.round(p.roll / Math.PI) * Math.PI - p.roll) * eben; p.kipp += (Math.round(p.kipp / Math.PI) * Math.PI - p.kipp) * eben; } }
    for (const [x, z, r] of sperren) { const ex = p.x - x, ez = p.z - z, d = Math.hypot(ex, ez), soll = r + p.lang * .35; if (d < soll && d > 1e-6) { p.x = x + ex / d * soll; p.z = z + ez / d * soll; const hin = (p.vx * ex + p.vz * ez) / d; if (hin < 0) { p.vx -= hin * ex / d; p.vz -= hin * ez / d; } } }
    // Ist der Durchlass frei, zieht es die Stücke hindurch und talwärts davon.
    if (!sperren.length && Math.hypot(p.x - mitte[0], p.z - mitte[1]) < 2) p.da = false;
    if (Math.hypot(p.vx, p.vy, p.vz) > .03 || Math.abs(p.dRoll) + Math.abs(p.dGier) > .03) bewegt = true;
  }
  s.ruht = !bewegt; return true;
}
