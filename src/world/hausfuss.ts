/**
 * D1859 · Hausfuß: Spritzschutz vor der Wand als Kiesbett mit Randstein, Plattenreihe oder Traufpflaster, je nach Bauzeit.
 * Hier entsteht nur der Plan je Haus aus Grundriss, Gelände und Saat. Gezeichnet wird er in `scenes/Hausfuss.tsx`.
 */
import daten from '../../content/hausfuss.json';
import type { Bauzeit } from './dorfheute.js';
import type { Achse } from './dorfteil.js';
import { mulberry } from './wandschaden.js';

export const HAUSFUSS = daten;
export type Fussart = 'kies' | 'platten' | 'pflaster';
type Lage = readonly [number, number];
/** Ein Stück Bett. Je drei Punkte quer zur Wand, erst die Wandseite; `u` in Metern entlang der Wand. */
export interface Fussfeld { von: Achse[]; bis: Achse[]; u: readonly [number, number]; erde: readonly [number, number]; saat: number }
export interface Fussstein { ort: Achse; x: Achse; y: Achse; z: Achse; ton: number }
export interface Hausfuss { art: Fussart; felder: Fussfeld[]; steine: Fussstein[] }

/** Auswahl aus Anteilen; der Rest bis eins bleibt leer. */
export function ausAnteil<T extends string>(anteil: Partial<Record<T, number>>, wurf: number): T | undefined {
  for (const [art, teil] of Object.entries(anteil) as [T, number][]) { if (wurf < teil) return art; wurf -= teil; }
  return undefined;
}

/** Ecke des um `d` nach außen versetzten Grundrisses, auf Gehrung. Spitze Ecken werden gekappt. */
function versetzt(p: readonly Lage[], k: number, d: number): Lage {
  const n = p.length - 1, a = p[(k + n - 1) % n], b = p[k % n], c = p[(k + 1) % n];
  const la = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, lb = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
  const na = [(b[1] - a[1]) / la, -(b[0] - a[0]) / la], nb = [(c[1] - b[1]) / lb, -(c[0] - b[0]) / lb];
  const s = Math.max(.35, 1 + na[0] * nb[0] + na[1] * nb[1]);
  return [b[0] + (na[0] + nb[0]) * d / s, b[1] + (na[1] + nb[1]) * d / s];
}

/**
 * `p` ist der geschlossene Grundriss in Weltmetern, im Umlauf des Hausbaus. `luecken` nennt je Wand die Öffnung, vor der
 * nichts liegt. `frei` schließt Nachbarhäuser, Straßen und Gehwege aus.
 */
export function planeHausfuss(p: readonly Lage[], luecken: readonly (readonly [number, number] | undefined)[], zeit: Bauzeit,
  stufe: number, saat: number, grund: (x: number, z: number) => number, frei: (x: number, z: number) => boolean): Hausfuss | undefined {
  const s = daten.streifen, w = mulberry(Math.floor(saat * 0x7fffffff)), art = ausAnteil<Fussart>(s.anteil[zeit], w());
  if (!art) return undefined;
  const alt = Math.max(0, Math.min(2, Math.floor(stufe))), { randstein: r } = s;
  const plan: Hausfuss = { art, felder: [], steine: [] };
  const breite = art === 'platten' ? s.platteM + .03 : s.breiteM;
  const auf = (q: Lage, hub: number): Achse => [q[0], grund(q[0], q[1]) + hub, q[1]];
  const zwischen = (a: Lage, b: Lage, t: number): Lage => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let weg = 0;
  for (let k = 0; k < p.length - 1; k++) {
    const a = p[k], b = p[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < .3) { weg += l; continue; }
    const t: Lage = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Lage = [t[1], -t[0]];
    const reihen = [0, .5, 1].map(f => [versetzt(p, k, f * breite), versetzt(p, k + 1, f * breite)] as const);
    const kante = [versetzt(p, k, breite + r.breiteM / 2), versetzt(p, k + 1, breite + r.breiteM / 2)] as const;
    const luecke = luecken[k];
    // Die Feldgrenzen liegen genau an der Öffnung, damit Bett und Randstein dort bündig enden.
    const teile = luecke ? [[0, luecke[0]], [luecke[1], l]] : [[0, l]];
    for (const [von, bis] of teile) {
      if (bis - von < .12) continue;
      const zahl = Math.max(1, Math.round((bis - von) / (art === 'platten' ? s.platteM + .006 : s.feldM)));
      let lauf: { u0: number; u1: number } | undefined;
      const setzeKante = () => {
        if (!lauf || art !== 'kies') { lauf = undefined; return; }
        const stueck = Math.max(1, Math.round((lauf.u1 - lauf.u0) / r.laengeM));
        for (let i = 0; i < stueck; i++) {
          const u0 = lauf.u0 + (lauf.u1 - lauf.u0) * i / stueck, u1 = lauf.u0 + (lauf.u1 - lauf.u0) * (i + 1) / stueck;
          const q0 = zwischen(...kante, u0 / l), q1 = zwischen(...kante, u1 / l), laenge = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
          const los = w(), kipp = w() < s.gekippt[alt] ? (w() - .35) * .5 : (w() - .5) * .05, tief = w() * .012 + (Math.abs(kipp) > .05 ? w() * .035 : 0), ton = .84 + .22 * w();
          if (laenge < .12 || los < s.luecke[alt] * .5) continue;
          const y0 = grund(...q0), y1 = grund(...q1), c = Math.cos(kipp), sn = Math.sin(kipp), fuge = (laenge - .008) / laenge;
          const mitte = zwischen(q0, q1, .5), oben = Math.max((y0 + y1) / 2, grund(...mitte) - .01) + r.ueberM - tief;
          // Der Stein dreht um seine Längsachse, die Oberkante bleibt am Boden orientiert.
          plan.steine.push({ ton, ort: [mitte[0] - n[0] * sn * r.hoeheM / 2, oben - c * r.hoeheM / 2, mitte[1] - n[1] * sn * r.hoeheM / 2],
            x: [(q1[0] - q0[0]) * fuge, (y1 - y0) * fuge, (q1[1] - q0[1]) * fuge],
            y: [n[0] * sn * r.hoeheM, c * r.hoeheM, n[1] * sn * r.hoeheM], z: [n[0] * c * r.breiteM, -sn * r.breiteM, n[1] * c * r.breiteM] });
        }
        lauf = undefined;
      };
      for (let i = 0; i < zahl; i++) {
        const u0 = von + (bis - von) * i / zahl, u1 = von + (bis - von) * (i + 1) / zahl;
        const los = w(), e0 = w(), e1 = w(), saatFeld = Math.floor(w() * 0x7fffffff);
        const m = zwischen(...reihen[1], (u0 + u1) / 2 / l), aussen = zwischen(...reihen[2], (u0 + u1) / 2 / l);
        const fall = Math.abs(grund(...aussen) - grund(a[0] + t[0] * (u0 + u1) / 2 + n[0] * .02, a[1] + t[1] * (u0 + u1) / 2 + n[1] * .02)) / breite;
        // Lücken im Zusammenhang statt Einzelfelder: benachbarte Felder teilen ihren Wurf über drei Meter.
        const alterung = los * .35 + .65 * bruch(saat, Math.floor((weg + u0) / 2.7));
        if (!frei(...m) || !frei(...aussen) || fall > s.maxGefaelle || alterung < s.luecke[alt]) { setzeKante(); continue; }
        const quer = (u: number) => reihen.map(([q0, q1]) => auf(zwischen(q0, q1, u / l), s.hubM));
        const erde = s.erde[alt];
        plan.felder.push({ von: quer(u0), bis: quer(u1), u: [weg + u0, weg + u1], erde: [erde * (.45 + e0), erde * (.45 + e1)], saat: saatFeld });
        if (lauf) lauf.u1 = u1; else lauf = { u0, u1 };
        if (art === 'platten') {
          const neig = (w() - .5) * (alt ? .09 : .025), roll = (w() - .5) * (alt ? .08 : .02), g = s.platteM, d: Lage = [m[0], m[1]];
          const y = Math.max(grund(...d), grund(...aussen) - .02) - .008 + w() * .012, kurz = Math.min(g, u1 - u0 - .006);
          const hang = (grund(d[0] + t[0] * .2, d[1] + t[1] * .2) - grund(d[0] - t[0] * .2, d[1] - t[1] * .2)) / .4 + neig;
          plan.steine.push({ ton: .8 + .3 * w(), ort: [d[0], y, d[1]], x: [t[0] * kurz, hang * kurz, t[1] * kurz],
            y: [-t[0] * hang * .05 - n[0] * roll * .05, .05, -t[1] * hang * .05 - n[1] * roll * .05], z: [n[0] * g, (roll - .03) * g, n[1] * g] });
        }
      }
      setzeKante();
    }
    weg += l;
  }
  return plan.felder.length ? plan : undefined;
}
const bruch = (saat: number, i: number) => { const v = Math.sin(saat * 917.3 + i * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Lose Steine eines Feldes: Kies als Streukorn über dem Bett, Traufpflaster als dicht gesetzte Feldsteine. */
export function steineImFeld(f: Fussfeld, art: Fussart, setze: (x: number, y: number, z: number, mass: readonly [number, number, number], drehung: number, ton: number) => void): void {
  if (art === 'platten') return;
  const w = mulberry(f.saat), s = daten.steine, spanne = ([a, b]: readonly number[]) => a + (b - a) * w() ** 1.6;
  const ort = (u: number, v: number): Achse => {
    const i = v < .5 ? 0 : 1, q = v * 2 - i;
    return [0, 1, 2].map(k => { const a = f.von[i][k] + (f.von[i + 1][k] - f.von[i][k]) * q, b = f.bis[i][k] + (f.bis[i + 1][k] - f.bis[i][k]) * q; return a + (b - a) * u; }) as Achse;
  };
  const laenge = Math.hypot(f.bis[1][0] - f.von[1][0], f.bis[1][2] - f.von[1][2]), breite = Math.hypot(f.von[2][0] - f.von[0][0], f.von[2][2] - f.von[0][2]);
  const richtung = Math.atan2(f.bis[1][2] - f.von[1][2], f.bis[1][0] - f.von[1][0]), erde = (f.erde[0] + f.erde[1]) / 2;
  if (art === 'kies') {
    const zahl = Math.round(laenge * breite * s.jeM2 * (1.15 - .75 * Math.min(1, erde)));
    for (let i = 0; i < zahl; i++) {
      const g = spanne(s.kiesM), [x, y, z] = ort(w(), .04 + .92 * w());
      setze(x, y + g * .12, z, [g, g * (.5 + .3 * w()), g * (.68 + .3 * w())], w() * 6.283, .62 + .62 * w());
    }
    return;
  }
  const mittel = (s.pflasterM[0] + s.pflasterM[1]) / 2, spalten = Math.max(1, Math.round(laenge / mittel)), reihen = Math.max(1, Math.round(breite / mittel));
  for (let j = 0; j < reihen; j++) for (let i = 0; i < spalten; i++) {
    const fehlt = w() < .05 + .1 * erde, lx = laenge / spalten, lz = breite / reihen;
    const [x, y, z] = ort((i + .5 + (w() - .5) * .22) / spalten, (j + .5 + (w() - .5) * .22) / reihen);
    const hoch = .07 + .03 * w(), m = [lx * (.9 + .2 * w()), hoch, lz * (.9 + .2 * w())] as const, ton = .62 + .42 * w(), sinkt = w() * .018;
    if (!fehlt) setze(x, y - hoch * .08 - sinkt, z, m, -richtung + (w() - .5) * .3, ton);
  }
}
