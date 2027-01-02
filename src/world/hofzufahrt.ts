/**
 * Hofzufahrt an der oberen Milbinger Straße (D1420, Vorgabe, aus mit `?milbingerhof=0`) nach dem von Flo freigegebenen Zielbild (26.12.2026).
 *
 * Lagen im System der Einfahrt: Ursprung an der Bordkante der Straße in der Mitte der vermessenen Zufahrt (Station 139,65),
 * `u` läuft an der Straße entlang nach Nordnordwesten, `v` von ihr weg in den Hof. Meter. Kein three.js: Grasteppich,
 * Straßenbewuchs und Prüfungen lesen dieselben Lagen wie die Szene.
 */
import { MILBINGERHOF_AN, STRASSENRISSE_AN } from './echt.js';
import { baueRisse, streifenort, STREIFEN } from './strassenrisse.js';
import type { Hausmass, Oeffnung } from './hausaufnahme.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import type { EfeuKarte } from './efeukarten.js';
import { mulberry, wertrauschen } from './wandschaden.js';

export const EINFAHRT = { x: 1354.21, z: 416.96, ux: -.41176, uz: -.91130, vx: -.91130, vz: .41176 };
/** Station der Einfahrt auf der oberen Milbinger Straße. */
const EINFAHRTSTATION = 139.65;
export const inEinfahrt = (x: number, z: number): [number, number] => [(x - EINFAHRT.x) * EINFAHRT.ux + (z - EINFAHRT.z) * EINFAHRT.uz, (x - EINFAHRT.x) * EINFAHRT.vx + (z - EINFAHRT.z) * EINFAHRT.vz];
export const ausEinfahrt = (u: number, v: number): [number, number] => [EINFAHRT.x + EINFAHRT.ux * u + EINFAHRT.vx * v, EINFAHRT.z + EINFAHRT.uz * u + EINFAHRT.vz * v];
/** Ausschnitt der neuen Decke und der Straße davor. */
export const DECKE = { u0: -9, u1: 10, v0: -4.6, v1: 13 };
/** Halber Abstand der Radspuren wie in `content/regions/oental.json`, halbe Breite des Kieses. */
export const SPUR = .77, HALB = 1.85;
/** Kanaldeckel aus `content/regions/oental.json`, dort im System der Straße. */
export const DECKEL = { u: -.75, v: 6.35, r: .305 };
/** Bordkante der Straße; sie läuft hier 2,5° schräg zur Zufahrt. */
export const bordkante = (u: number): number => -.044 * u;

const stufe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Mitte der Fahrgasse: Hinter dem Kies weicht sie der Ecke des Nachbarhauses (Gebäude 509) aus. */
export const gassenmitte = (v: number): number => v < 5.5 ? 0 : .035 * (v - 5.5) ** 2;
/** Frei vom Nachbarhaus, mit einer Handbreit Luft zur Wand. */
export const frei = (u: number, v: number): boolean => !(v > 7.7 && u < -1.6) && !(v > 2.4 && u < -6.4);

export interface Bodenlage { /** Deckung der getretenen und gekiesten Fläche */ belag: number; kies: number; rad: number; /** Grüner Mittelstreifen */ mitte: number }
export function bodenlage(u: number, v: number): Bodenlage {
  const quer = u - gassenmitte(v), ab = Math.abs(quer), breit = wertrauschen(u * .9, v * .9, 1421), fein = wertrauschen(u * 2.6, v * 2.6, 1422);
  const halb = HALB - .30 * stufe(6, 9, v) + 1.1 * Math.exp(-Math.max(0, v - bordkante(u)) / .55);
  // Links der Einfahrt, wo beim Abbiegen das Hinterrad über die Ecke läuft, liegt die Erde offen.
  const ecke = 1 - stufe(.35, 1.15, Math.hypot((u + 2.35) * .8, (v - 1.9) * .62) + .5 * (fein - .5));
  const belag = Math.max((1 - stufe(halb - .30, halb + .35, ab + .75 * (breit - .5) + .3 * (fein - .5))) * (1 - stufe(10.5, 12.6, v + 1.6 * (breit - .5))), .9 * ecke);
  const rad = Math.exp(-(((ab - SPUR + .10 * (breit - .5)) / .24) ** 2)) * stufe(-.1, .7, v) * (1 - .5 * stufe(8, 12, v));
  const mitte = (1 - stufe(.22, .44, ab + .22 * (fein - .5))) * stufe(.9, 2.1, v + (breit - .5)) * (1 - stufe(5.6, 7.2, v + (breit - .5)));
  const kies = (1 - stufe(4.6, 7.6, v + 1.8 * (breit - .5))) * (1 - .75 * ecke) * (1 - .45 * stufe(halb - .75, halb, ab));
  return { belag, kies, rad, mitte };
}
/** Löcher in der Asphaltdecke: Mitte und Halbmesser. */
const LOECHER = [[-5.1, -3.3, .42], [5.6, -2.5, .55], [-6.3, -1.2, .50], [4.3, -3.95, .34], [6.3, -.75, .40]] as const;
/**
 * Abstand zur Bruchkante der Asphaltdecke in Metern, innen positiv. Die Decke ist ein späterer Überzug: An beiden Enden und am Rand
 * gegenüber ist sie weggebrochen, darunter liegt die ältere Straße mit ihren Schollen. Ab u = 8 liegt die alte Straße höher als die Decke.
 */
export function bruchabstand(u: number, v: number): number {
  const bucht = 2.3 * (wertrauschen(u * .42 + 7, v * .62 + 3, 1441) - .5), zacke = .60 * (wertrauschen(u * 1.9, v * 1.9, 1442) - .5) + .42 * (wertrauschen(u * 4.4, v * 4.4, 1443) - .5);
  let d = Math.min(u + 6.9 + bucht, 6.7 - u + bucht, v + 4.22 + .22 * bucht) + zacke * (v < bordkante(u) ? 1 : 0);
  for (const [a, b, r] of LOECHER) d = Math.min(d, Math.hypot((u - a) * .78, v - b) - r + .8 * zacke);
  return Math.min(d, u - DECKE.u0 - .3, DECKE.u1 - 2 - u, v - DECKE.v0 - .1);
}
/** Höhe des Bodens über dem Gelände auch neben der Decke: Die alte Straße liegt 1,8 cm auf, an ihrem Rand beginnt die Wiese. */
export const bodenhub = (u: number, v: number): number => v > bordkante(u) || bruchabstand(u, v) > 0 ? deckenhub(u, v) : v > -4.4 ? .018 : 0;

/** Höhe der Decke über dem Gelände in Metern: Kies liegt auf, die Räder haben ihn 3 bis 4 cm eingedrückt und zur Mitte geschoben. */
export function deckenhub(u: number, v: number): number {
  const { belag, kies, rad, mitte } = bodenlage(u, v);
  // Zur Bruchkante hin haben Wurzeln und Frost den Überzug leicht angehoben.
  if (v < bordkante(u)) return .032 + .016 * (1 - stufe(.1, 1.6, bruchabstand(u, v)));
  return .012 + belag * (.022 + .020 * kies) * (1 - .92 * rad) + .016 * mitte + .006 * (wertrauschen(u * 5, v * 5, 1423) - .5);
}

const nah = (x: number, z: number): [number, number] | null => {
  if (!MILBINGERHOF_AN || AKTIVE_REGION !== 'oental' || Math.abs(x - EINFAHRT.x) > 34 || Math.abs(z - EINFAHRT.z) > 34) return null;
  return inEinfahrt(x, z);
};
/** Auf der neuen Decke entfallen Bewuchs und Splitt des Straßenbausatzes und die Laubstreu. */
export function aufDecke(x: number, z: number): boolean {
  const o = nah(x, z);
  return !!o && o[0] > DECKE.u0 && o[0] < DECKE.u1 && o[1] > DECKE.v0 && o[1] < DECKE.v1 && ((o[1] < bordkante(o[0]) + .25 && bruchabstand(...o) > .05) || bodenlage(...o).belag > .3);
}

/** Dreiecke des alten Straßennetzes ohne die alte Einfahrt; `null`, wenn hier nichts zu tun ist. */
export function ohneAlteEinfahrt(index: ArrayLike<number>, ort: (i: number) => readonly [number, number]): number[] | null {
  if (!MILBINGERHOF_AN || AKTIVE_REGION !== 'oental') return null;
  const aus: number[] = [];
  for (let k = 0; k + 2 < index.length; k += 3) {
    const e = [index[k], index[k + 1], index[k + 2]].map(ort), [u, v] = inEinfahrt((e[0][0] + e[1][0] + e[2][0]) / 3, (e[0][1] + e[1][1] + e[2][1]) / 3);
    if (Math.abs(u) > 3.4 || v < bordkante(u) - .05 || v > 8.5) aus.push(index[k], index[k + 1], index[k + 2]);
  }
  return aus.length < index.length ? aus : null;
}

/** Haustür des Putzhauses; dorthin läuft eine schmale Trittspur durchs hohe Gras. */
export const HAUSTUER = { x: 1334.02, z: 401.34 };
const PFAD = [[.3, 6.6], [4.2, 8.9], [10.5, 10.6], [17, 11.2], [22.0, 11.6]] as const;
export function pfadabstand(u: number, v: number): number {
  let d = Infinity;
  for (let i = 1; i < PFAD.length; i++) {
    const [a, b] = PFAD[i - 1], ex = PFAD[i][0] - a, ey = PFAD[i][1] - b, t = Math.max(0, Math.min(1, ((u - a) * ex + (v - b) * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(u - a - ex * t, v - b - ey * t));
  }
  return d;
}
/** Graswuchs um die Einfahrt für den Grasteppich; `null` außerhalb. */
export function einfahrtwuchs(x: number, z: number): { dichte: number; hoehe: number } | null {
  const o = nah(x, z); if (!o) return null;
  const [u, v] = o, tritt = 1 - stufe(.16, .50, pfadabstand(u, v) + .16 * (wertrauschen(u * 1.4, v * 1.4, 1424) - .5));
  if (v < bordkante(u) + .1) return null;
  if (Math.abs(u) > 11 || v > 15) return tritt > .25 ? { dichte: .80, hoehe: .10 + .12 * (1 - tritt) } : null;
  const l = bodenlage(u, v), horst = wertrauschen(u * .55, v * .55, 1425), klein = wertrauschen(u * 1.7, v * 1.7, 1426);
  const rand = stufe(HALB, HALB + 2.4, Math.abs(u - gassenmitte(v)));
  return { dichte: .98 * (1 - stufe(.25, .6, l.belag)) * (1 - .3 * tritt), hoehe: (.13 + rand * (.13 + .24 * horst) + .10 * klein) * (1 - .68 * tritt) };
}

export type Pflanzenart = 'rasen' | 'saum' | 'dolde' | 'garbe' | 'klee' | 'salbei';
export interface Pflanze { art: Pflanzenart; u: number; v: number; mass: number; dreh: number; /** erst nach der Heilung des Tals */ spaet?: boolean }
/** Blütengruppen: Mitte, Halbmesser, Stückzahl. Jede Art hält zusammen, dazwischen bleibt Gras. */
export const GRUPPEN: readonly { art: Pflanzenart; u: number; v: number; r: number; n: number; spaet?: boolean }[] = [
  { art: 'dolde', u: -2.75, v: 4.75, r: .55, n: 6 }, { art: 'garbe', u: -2.55, v: 4.05, r: .45, n: 5 }, { art: 'klee', u: -2.95, v: 3.35, r: .50, n: 9 }, { art: 'klee', u: -2.6, v: 2.75, r: .30, n: 4 },
  { art: 'garbe', u: 2.75, v: 5.0, r: .75, n: 13 }, { art: 'garbe', u: 3.0, v: 2.6, r: .70, n: 12 }, { art: 'salbei', u: 2.6, v: 6.5, r: .45, n: 7 }, { art: 'salbei', u: 2.9, v: 3.8, r: .40, n: 6 },
  { art: 'dolde', u: 2.35, v: 6.0, r: .40, n: 4 }, { art: 'klee', u: 2.35, v: 3.3, r: .35, n: 6 }, { art: 'dolde', u: 5.4, v: 4.4, r: .9, n: 7 }, { art: 'garbe', u: -4.6, v: 6.2, r: .9, n: 11 }, { art: 'salbei', u: -5.6, v: 4.6, r: .7, n: 8 },
  { art: 'garbe', u: 6.2, v: 8.6, r: 1.1, n: 12 }, { art: 'klee', u: -4.3, v: 1.7, r: .8, n: 12 },
  { art: 'salbei', u: 4.6, v: 6.3, r: .9, n: 14, spaet: true }, { art: 'garbe', u: 4.3, v: 2.2, r: .8, n: 12, spaet: true }, { art: 'dolde', u: -5.9, v: 6.4, r: 1.0, n: 10, spaet: true }, { art: 'klee', u: 0, v: 3.6, r: .35, n: 5, spaet: true },
];
export function pflanzen(): Pflanze[] {
  const wurf = mulberry(1420), aus: Pflanze[] = [], setze = (art: Pflanzenart, u: number, v: number, mass: number, spaet?: boolean) => { const dreh = wurf() * 6.283; if (frei(u, v)) aus.push({ art, u, v, mass, dreh, ...(spaet ? { spaet } : {}) }); };
  // Mittelstreifen: niedrig, weil jeder Wagen ihn mit dem Boden streift.
  for (let i = 0; i < 1500; i++) { const v = 1 + 6.4 * wurf(), u = gassenmitte(v) + (wurf() - .5) * 1.1; if (wurf() < bodenlage(u, v).mitte * .62) setze('rasen', u, v, .70 + .55 * wurf()); }
  // Ränder: Gras wächst in Zungen in den Kies.
  for (let i = 0; i < 7000; i++) {
    const v = .25 + 11.5 * wurf(), u = gassenmitte(v) + (wurf() < .5 ? -1 : 1) * (1.15 + 2.0 * wurf()), l = bodenlage(u, v); if (v < bordkante(u) + .2) continue;
    const saum = l.belag * (1 - l.belag) * 4; if (wurf() < saum * .42 * (1 - l.rad)) setze(wurf() < .26 && l.belag < .55 ? 'saum' : 'rasen', u, v, .7 + .7 * wurf());
    else if (l.belag < .2 && wurf() < .05) setze('saum', u, v, .75 + .5 * wurf());
  }
  for (const g of GRUPPEN) for (let i = 0; i < g.n; i++) { const w = wurf() * 6.283, r = g.r * Math.sqrt(wurf()); setze(g.art, g.u + r * Math.cos(w), g.v + r * Math.sin(w), .78 + .42 * wurf(), g.spaet); }
  return aus;
}

export interface Stein { u: number; v: number; r: number; dreh: number; ton: number }
/** Einzelne größere Steine am Rand, wo sie beim Ziehen der Spur liegen blieben; dazu loser Kies obenauf. */
export function steine(): { gross: Stein[]; kies: Stein[] } {
  const wurf = mulberry(1427), gross: Stein[] = ([[-1.86, 2.52, .115], [-1.72, 3.50, .075], [-1.60, 4.95, .055], [-1.98, 2.86, .058], [-1.70, 2.10, .045], [1.95, 2.1, .06], [2.05, 4.3, .085], [-2.2, 6.4, .10], [2.15, .55, .05], [-2.5, .8, .07], [-1.0, 8.6, .06]] as const)
    .map(([u, v, r]) => ({ u, v, r, dreh: wurf() * 6.283, ton: .85 + .3 * wurf() })), kies: Stein[] = [];
  for (let i = 0; i < 30000 && kies.length < 2600; i++) {
    const v = -.35 + 8.5 * wurf(), u = gassenmitte(v) + (wurf() - .5) * 5.4, l = bodenlage(u, v), auf = v < bordkante(u) ? .10 : l.belag * (.25 + .75 * l.kies);
    // Die Räder schleudern den losen Kies aus der Spur an Rand und Mitte.
    if (wurf() < auf * (1 - .93 * l.rad) * (1 - .6 * l.mitte)) kies.push({ u, v, r: .007 + .017 * wurf() ** 2.2, dreh: wurf() * 6.283, ton: .55 + .85 * wurf() });
  }
  return { gross, kies };
}
export interface Risslinie { /** Punkte mit halber Breite in Metern */ punkte: readonly (readonly [number, number, number])[]; /** Anteil Moos im Grund */ moos: number }
/**
 * Risse der Asphaltdecke als Linienzüge. Lange Risse laufen mit der Fahrtrichtung und einen halben Meter neben der Kante, kurze zweigen ab;
 * zwischen ihnen bleibt die Decke heil. Zu den Bruchkanten hin werden es mehr, sie klaffen weiter und tragen Moos.
 */
export function risse(): Risslinie[] {
  if (STRASSENRISSE_AN) return abgenommeneRisse();
  const wurf = mulberry(1444), aus: Risslinie[] = [];
  const zug = (u: number, v: number, richtung: number, lang: number, halb: number, zweige: number) => {
    const punkte: [number, number, number][] = []; let w = richtung, s = 0, moos = 0;
    while (s < lang) {
      const d = bruchabstand(u, v); if (d < -.05 || v > bordkante(u) + .1) { punkte.push([u, v, halb]); break; }
      // Zu den Enden klafft der Riss, im heilen Teil läuft er in einen Haarriss aus.
      const locker = 1 - stufe(.1, 1.7, d), auf = Math.min(1, (lang - s) / (.35 * lang)) * (.45 + 1.1 * wertrauschen(u * 2.1, v * 2.1, 1445));
      punkte.push([u, v, halb * auf * (1 + .9 * locker)]); moos = Math.max(moos, locker);
      if (zweige > 0 && s > .25 && wurf() < .07) zug(u, v, w + (wurf() < .5 ? -1 : 1) * (.7 + .8 * wurf()), lang * (.14 + .30 * wurf()), halb * .68, zweige - 1);
      // Der Bruch läuft in kurzen geraden Stücken um die Körner herum und kehrt immer wieder in seine Richtung zurück.
      const schritt = .04 + .16 * wurf() ** 2; w += (richtung - w) * .7 + (wurf() - .5) * 1.9; u += Math.cos(w) * schritt; v += Math.sin(w) * schritt; s += schritt;
    }
    if (punkte.length > 2) aus.push({ punkte, moos });
  };
  for (const [u, v, w, l, b] of [[-6.5, -.62, .02, 5.2, .0055], [.2, -.50, -.05, 2.6, .0045], [3.0, -.72, -.04, 3.9, .0055], [-5.6, -2.15, .03, 4.3, .0045], [.6, -2.30, -.03, 5.6, .0050], [-3.6, -3.45, .02, 3.6, .0040], [2.2, -3.6, .05, 3.4, .0045]] as const) zug(u, v, w, l, b, 2);
  for (const [u, b] of [[-5.3, .0060], [-3.1, .0045], [-.9, .0035], [1.9, .0045], [4.2, .0055], [5.5, .0060]] as const) zug(u, bordkante(u), -1.571 + (wurf() - .5) * .5, 1.5 + 2.8 * wurf(), b, 2);
  // Netzrisse an der Kante zum Kies und rund um die Ausbrüche.
  for (let i = 0; i < 20; i++) { const u = -6 + 12 * wurf(); zug(u, bordkante(u), -1.571 + (wurf() - .5) * 1.7, .25 + .75 * wurf() ** 2, .0032, 1); }
  for (let i = 0; i < 240; i++) { const u = DECKE.u0 + (DECKE.u1 - DECKE.u0) * wurf(), v = DECKE.v0 + 4.6 * wurf(), d = bruchabstand(u, v); if (d > 0 && d < .12 && v < bordkante(u) - .05) { const e = .05, gu = bruchabstand(u + e, v) - bruchabstand(u - e, v), gv = bruchabstand(u, v + e) - bruchabstand(u, v - e); zug(u, v, Math.atan2(gv, gu) + (wurf() - .5) * 1.3, .4 + 1.3 * wurf(), .0060, 1); } }
  return aus;
}

/** D1852: Die neue Decke trägt dieselben abgenommenen Risse wie die Straße, in deren Zug sie liegt. Zur Bruchkante hin klaffen sie weiter. */
function abgenommeneRisse(): Risslinie[] {
  const aus: Risslinie[] = [], versatz = EINFAHRTSTATION - streifenort(EINFAHRTSTATION, 0)[0];
  for (const { punkte } of baueRisse()) {
    let zug: [number, number, number][] = [], moos = 0;
    const schliesse = () => { if (zug.length > 2) aus.push({ punkte: zug, moos }); zug = []; moos = 0; };
    for (const [s, q, h] of punkte) {
      const u = s + versatz - EINFAHRTSTATION, v = -STREIFEN.halb - q;
      if (u < DECKE.u0 || u > DECKE.u1 || v < DECKE.v0 || v > bordkante(u) + .1) { schliesse(); continue; }
      const d = bruchabstand(u, v); if (d < -.05) { schliesse(); continue; }
      const locker = 1 - stufe(.1, 1.7, d); zug.push([u, v, Math.min(.02, h * (1 + .9 * locker))]); moos = Math.max(moos, locker);
    }
    schliesse();
  }
  return aus;
}

export interface Scholle extends Stein { kipp: number; beton?: boolean }
/** Was aus der Decke brach: lose Schollen und Grus vor der Bruchkante, Gras in den Rissen und unter der Kante. Eigene Saat, damit die übrigen Lagen bleiben. */
export function bruchzone(): { schollen: Scholle[]; grus: Stein[]; gras: Pflanze[] } {
  const wurf = mulberry(1446), schollen: Scholle[] = [], grus: Stein[] = [], gras: Pflanze[] = [];
  // Ein Trampelpfad in der Mitte der alten Straße bleibt frei von Brocken und hohem Gras.
  const gang = (u: number, v: number) => Math.exp(-(((v + 2.1 + .25 * Math.sin(u * .8)) / .55) ** 2));
  for (let i = 0; i < 26000; i++) {
    const u = DECKE.u0 + (DECKE.u1 - 1.6 - DECKE.u0) * wurf(), v = -4.75 + 4.75 * wurf(), z = wurf(), d = bruchabstand(u, v); if (v > bordkante(u) - .12) continue;
    const g = gang(u, v), vor = d < 0 ? Math.exp(d / .34) : 0;
    if (d < -.05 && schollen.length < 150 && z < .045 * vor * (1 - .9 * g)) schollen.push({ u, v, r: .045 + .15 * wurf() ** 2, dreh: wurf() * 6.283, ton: .8 + .4 * wurf(), kipp: (wurf() - .5) * .34 });
    else if (d < .25 && grus.length < 1500 && z < .30 * (d < 0 ? vor : .25) * (1 - .6 * g)) grus.push({ u, v, r: .006 + .022 * wurf() ** 2, dreh: wurf() * 6.283, ton: .6 + .8 * wurf() });
    else if (d < 0 && d > -.9 && z > 1 - .055 * (1 - .96 * g) * (v < -3.7 ? 1.5 : 1)) gras.push({ art: wurf() < .30 && g < .1 ? 'saum' : 'rasen', u, v, mass: .55 + .65 * wurf(), dreh: wurf() * 6.283 });
  }
  // Die abgenommenen Züge haben alle zwei Zentimeter einen Punkt, die erwürfelten etwa alle acht.
  const dicht = STRASSENRISSE_AN ? 6 : 26;
  for (const r of risse()) for (const [u, v, b] of r.punkte) if (v < bordkante(u) - .05 && wurf() < (b - .0045) * dicht * r.moos * (1 - .9 * gang(u, v))) gras.push({ art: 'rasen', u, v, mass: .32 + .42 * wurf(), dreh: wurf() * 6.283 });
  // Büschel an der Naht zwischen Asphalt und Kies, außer dort, wo die Räder laufen.
  for (let i = 0; i < 90; i++) { const u = -3.2 + 6.4 * wurf(), v = bordkante(u) - .16 + .22 * wurf(); if (bodenlage(u, v + .5).rad < .3 && wurf() < .25 + .6 * wertrauschen(u * 1.7, 2, 1447)) gras.push({ art: 'rasen', u, v, mass: .35 + .5 * wurf(), dreh: wurf() * 6.283 }); }
  // Beiderseits der Einfahrt endet der Gehweg; seine Platten sind dort abgebrochen und überwachsen.
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) {
    const v = bordkante(s * 3.4) + .05 + 1.95 * wurf(), ab = wurf(), u = s * (3.62 - .62 * ab);
    if (i % 2) schollen.push({ u, v, r: .07 + .13 * wurf() * (1 - .5 * ab), dreh: wurf() * 6.283, ton: .85 + .3 * wurf(), kipp: (wurf() - .5) * .8, beton: true });
    gras.push({ art: wurf() < .55 ? 'saum' : 'rasen', u: s * (3.5 - .5 * wurf()), v, mass: .7 + .5 * wurf(), dreh: wurf() * 6.283 });
  }
  return { schollen, grus, gras };
}
/** Verstecktes: vier Murmeln neben dem größten Stein. */
export const MURMELN = [[-2.03, 2.50, 0], [-2.055, 2.535, 1], [-2.00, 2.545, 2], [-2.10, 2.44, 3]] as const;
export function laub(): { u: number; v: number; mass: number; dreh: number; kipp: number }[] {
  const wurf = mulberry(1428), aus = [[-2.05, 2.05], [-2.45, 2.12], [-2.12, 1.80], [-1.75, 1.78]].map(([u, v]) => ({ u, v, mass: 1.1, dreh: wurf() * 6.283, kipp: .2 * wurf() }));
  for (let i = 0; i < 400 && aus.length < 95; i++) { const v = .1 + 10 * wurf() ** 1.3, u = gassenmitte(v) + (wurf() - .5) * 6; if (bodenlage(u, v).rad < .5 && frei(u, v)) aus.push({ u, v, mass: .6 + .5 * wurf(), dreh: wurf() * 6.283, kipp: .35 * wurf() }); }
  return aus;
}

/** Putzhaus gegenüber der Einfahrt, Gebäude 507. Lage, Traufe und Firste aus dem amtlichen LoD2-Modell (`public/world/oental-lod2.json`). */
export const PUTZHAUS = { x: 1329.8, z: 402.7, ecke: [1324.65, 401.55] as const, wu: [.88060, -.47385] as const, lang: 8.35, tief: 8.53, traufe: 4.18, first: 6.72, zwerch: { u0: 1.93, u1: 6.97, first: 6.29 } };
/**
 * Aufmaß des Putzhauses für den Altbau-Baukasten. Der Hausgenerator meldet für Häuser mit eigenen LoD2-Flächen keine Dachform,
 * deshalb steht sie hier: Satteldach längs, davor ein Zwerchhaus. Der 64 cm vorspringende Eckerker im Südwesten entfällt.
 */
export function putzhausmass(oeffnungen: { fenster: readonly Oeffnung[]; tuer?: Oeffnung }, boden: number): Hausmass {
  const { ecke, wu, lang, tief, traufe, first, zwerch } = PUTZHAUS, wv = [-wu[1], wu[0]];
  const welt = (u: number, v: number): [number, number] => [ecke[0] + wu[0] * u + wv[0] * v, ecke[1] + wu[1] * u + wv[1] * v];
  const ring = [[0, 0], [0, tief], [lang, tief], [lang, 0], [0, 0]] as const, umriss = ring.map(([u, v]) => welt(u, v));
  const e = [umriss[1][0] - umriss[0][0], umriss[1][1] - umriss[0][1]], aussen = e[1] * -wu[0] + -e[0] * -wu[1] > 0;
  const r = aussen ? ring : [...ring].reverse(), ueber = .45, m = tief / 2, schmal = (zwerch.u1 - zwerch.u0) / 2;
  // Der amtliche Grundriss ist um wenige Zentimeter schief; die Öffnungen rücken in die Flucht der begradigten Wand und drehen sich mit.
  const anWand = (o: Oeffnung): Oeffnung => {
    const p = [o.x - ecke[0], o.z - ecke[1]], u = p[0] * wu[0] + p[1] * wu[1], v = p[0] * wv[0] + p[1] * wv[1], nu = o.nx * wu[0] + o.nz * wu[1], nv = o.nx * wv[0] + o.nz * wv[1];
    const laengs = Math.abs(nu) > Math.abs(nv), s = Math.sign(laengs ? nu : nv), [x, z] = laengs ? welt(s < 0 ? 0 : lang, v) : welt(u, s < 0 ? 0 : tief), n = laengs ? wu : wv;
    return { ...o, x, z, nx: n[0] * s, nz: n[1] * s };
  };
  return { ring: r, umriss: r.map(([u, v]) => welt(u, v)), welt, boden, fuss: boden - .6,
    fluegel: [{ u0: 0, u1: lang, v0: 0, v1: tief, laengsU: true, innenA: false, innenB: false }, { u0: zwerch.u0, u1: zwerch.u1, v0: m, v1: tief, laengsU: false, innenA: true, innenB: false }],
    dach: { traufe: boden + traufe, first: boden + first + .3, ueber, ueberGiebel: .42, dick: .20, flach: false, walm: false,
      neigung: s => s < 6 ? (zwerch.first - traufe) / (schmal + ueber) : (first - traufe) / (m + ueber) },
    fenster: oeffnungen.fenster.map(anWand), tuer: oeffnungen.tuer && anWand(oeffnungen.tuer) };
}

/** Efeu an der Hausecke neben der Tür: am Boden breit, nach oben in Zungen; Tür und Fenster bleiben frei. */
export function putzefeu(m: Pick<Hausmass, 'boden' | 'welt' | 'fenster' | 'tuer'>): EfeuKarte[] {
  const wurf = mulberry(1431), { wu, lang, tief } = PUTZHAUS, wv = [-wu[1], wu[0]], aus: EfeuKarte[] = [], loecher = [...m.fenster, ...(m.tuer ? [m.tuer] : [])];
  for (const [tuerseite, breit, hoch] of [[true, 2.3, 3.1], [false, .9, 1.5]] as const) for (let i = 0; i < 230; i++) {
    const a = .12 + breit * wurf(), y = .15 + hoch * wurf(), n = tuerseite ? wu : wv;
    if (y > hoch * (1 - a / breit) ** .6 * (.45 + .9 * wertrauschen(a * 2.3, tuerseite ? 1 : 5, 1432)) + .35) continue;
    const [x, z] = tuerseite ? m.welt(lang, tief - a) : m.welt(lang - a, tief);
    if (loecher.some(o => Math.hypot(o.x - x, o.z - z) < o.breite / 2 + .34 && m.boden + y < o.oben + .3 && m.boden + y > o.unten - .3)) continue;
    aus.push({ ort: [x, m.boden + y, z], normal: [n[0], n[1]], vorstand: .06 + .12 * wurf(), groesse: .6 + .3 * wurf(), winkel: (wurf() - .5) * .7, saat: 1 + Math.floor(wurf() * 1e9) });
  }
  return aus;
}
