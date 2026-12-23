/**
 * BRACHLAND — Was am Bachplatz liegt und wächst (D1081): Blöcke an den Stufen, Kies am Saum, flache Steine zum Knien,
 * Platz für die Eimer, Plattendurchlass, ein Stück alter Zaun, Farn, Nesseln und Blattkraut. Nur Lagen, in Metern;
 * gezeichnet wird in `scenes/Bachplatz.tsx`. Kein three.js.
 */
import { DURCHLASS, STUFEN, type Bachplatz } from './bachplatz.js';
import { mulberry } from './props.js';

export interface Lage { x: number; y: number; z: number; dreh: number; neigung: number; breit: number; hoch: number; tief: number; art: number }
type Hoehe = (x: number, z: number) => number;

/** Plätze, die frei bleiben: Magd, Alte, Wolf, Steg und ihre Wege [x, z, Halbmesser]. */
export const FREI: readonly (readonly [number, number, number])[] = [
  [-62, 20.7, .75], [-60.4, 21.5, .7], [-61.5, 24.6, .8], [-56, 20, .9], [-57.8, 20.3, .8], [-67.1, 26, 1.4], [-69, 28.4, 1],
  [-58.6, 21.9, .7], [-58.4, 22.6, .7], [-58.2, 23.6, .7], [-58, 24.4, .7], [-57.7, 25.4, .8], [-57.5, 26.4, .8], [-66, 28.6, 1.2], [-61, 21, .8],
];
const frei = (x: number, z: number, r: number) => FREI.every(([a, b, c]) => (x - a) ** 2 + (z - b) ** 2 > (c + r) ** 2);
const STRASSE = { x: -69.4, z: 14.6, dx: .8797, dz: .4755 };
/** Abstand von der Straßenmitte, positiv zur Bachseite. */
export const vonDerStrasse = (x: number, z: number) => (z - STRASSE.z) * STRASSE.dx - (x - STRASSE.x) * STRASSE.dz;

function punktAuf(platz: Bachplatz, x: number) {
  const i = Math.max(1, platz.achse.findIndex(p => p.x >= x)), a = platz.achse[i - 1], b = platz.achse[i];
  const t = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x))), m = (u: number, v: number) => u + (v - u) * t;
  return { x: m(a.x, b.x), z: m(a.z, b.z), y: m(a.y, b.y), nx: m(a.nx, b.nx), nz: m(a.nz, b.nz), halb: m(a.halb, b.halb) };
}

/** Blöcke [art 0–2] quer über jede Stufe; das Wasser zieht in den Lücken durch. */
export function stufenbloecke(platz: Bachplatz, hoehe: Hoehe): Lage[] {
  const aus: Lage[] = [];
  for (const [k, sx] of STUFEN.entries()) {
    const wurf = mulberry(1081 + k * 17), p = punktAuf(platz, sx + .12), oben = punktAuf(platz, sx - .25).y;
    const quer = p.halb + .28;
    for (let u = -quer; u < quer; ) {
      const breit = .30 + .34 * wurf();
      const q = u + breit / 2, rand = Math.abs(q) > p.halb * .8, x = p.x + p.nx * q + (wurf() - .5) * .22, z = p.z + p.nz * q + (wurf() - .5) * .22;
      u += breit * (rand ? .8 : 1.05);
      if (Math.abs(x + 58.3) < .62) continue;
      const boden = hoehe(x, z), spitze = rand ? Math.max(boden, oben) + .05 + .12 * wurf() : oben + .015 + .04 * wurf(), hoch = Math.max(.16, spitze - boden + .10);
      aus.push({ x, z, y: boden - .10, dreh: wurf() * 6.28, neigung: (wurf() - .5) * .2, breit: breit * 1.12, hoch: Math.min(.62, hoch), tief: breit * (.8 + .4 * wurf()), art: Math.floor(wurf() * 3) });
    }
  }
  return aus;
}

/** Rundkies und Handsteine am Wasserrand, dichter an den Stufen. */
export function saumsteine(platz: Bachplatz, hoehe: Hoehe): Lage[] {
  const aus: Lage[] = [], wurf = mulberry(1081);
  for (const a of platz.achse) {
    if (a.x < -92 || a.x > DURCHLASS.ein) continue;
    const zahl = a.x > -72 ? 7 : 3;
    for (let i = 0; i < zahl; i++) {
      const seite = wurf() < .5 ? -1 : 1, l = (wurf() - .5) * .6, q = seite * (a.halb + (wurf() + wurf() - .85) * .34);
      const x = a.x + a.nz * l + a.nx * q, z = a.z - a.nx * l + a.nz * q, breit = .05 + .22 * wurf() ** 2.6;
      if (Math.abs(x + 58.3) < .45) continue;
      aus.push({ x, z, y: hoehe(x, z) - breit * .16, dreh: wurf() * 6.28, neigung: (wurf() - .5) * .5, breit, hoch: breit * (.45 + .3 * wurf()), tief: breit * (.6 + .4 * wurf()), art: Math.floor(wurf() * 3) });
    }
  }
  return aus;
}

/** Drei flache Steine am Wasserrand zum Knien, dahinter eine Platte für die Eimer [breit = quer zum Blick]. */
export function kniesteine(platz: Bachplatz, hoehe: Hoehe): Lage[] {
  return [[-60.62, -.12, .74, .52, .20], [-61.42, -.16, .62, .46, .18], [-59.86, -.02, .5, .42, .18], [-61.05, -.86, .78, .56, .16]].map(([sx, ab, breit, tief, hoch], i) => {
    const p = punktAuf(platz, sx), q = -(p.halb - ab), x = p.x + p.nx * q, z = p.z + p.nz * q;
    // Die Oberseite liegt eine Handbreit über dem Wasser und nie unter der Grasnarbe.
    const y = Math.max(hoehe(x, z) + .035, i < 3 ? p.y + .07 : -Infinity);
    return { x, y, z, dreh: Math.atan2(p.nx, p.nz) + .12 * (i - 1), neigung: 0, breit, hoch, tief, art: 0 };
  });
}

/** Zaunrest neben der Straße: Pfosten [x, z, Höhe, Schiefe] und Stangen [von, nach, Höhe von, Höhe nach]. */
export const ZAUN = {
  pfosten: Array.from({ length: 6 }, (_, i) => {
    const wurf = mulberry(311 + i * 7), l = 9.6 + i * 1.85 + (wurf() - .5) * .16, q = -3.35 + (wurf() - .5) * .12;
    return { x: STRASSE.x + STRASSE.dx * l - STRASSE.dz * q, z: STRASSE.z + STRASSE.dz * l + STRASSE.dx * q, hoch: 1.02 + .14 * wurf(), schief: (wurf() - .5) * (i === 4 ? .5 : .16) };
  }),
  // Zwischen drittem und viertem Pfosten ist die obere Stange gebrochen und liegt mit einem Ende im Gras.
  stangen: [[0, 1, .92, .90], [0, 1, .48, .46], [1, 2, .90, .93], [1, 2, .46, .50], [2, 3, .93, -.02], [2, 3, .50, .47], [3, 4, .90, .74], [4, 5, .40, .44]] as const,
};

/** Kreise [x, z, Halbmesser] für die Kollision: Pfosten und stehende Stangen. */
export const ZAUNKREISE: readonly (readonly [number, number, number])[] = [
  ...ZAUN.pfosten.map(p => [p.x, p.z, .12] as const),
  ...ZAUN.stangen.filter(([, , a, b]) => a > .6 && b > .6).flatMap(([i, j]) => [.2, .4, .6, .8].map(t => {
    const a = ZAUN.pfosten[i], b = ZAUN.pfosten[j];
    return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, .14] as const;
  })),
];

/** Bewuchs: art 0–1 Nesseln, 2–3 Blattkraut, 4–6 Farn. Hoch auf der Muldenseite, am Schöpfplatz kurz getreten. */
export function bewuchs(platz: Bachplatz, hoehe: Hoehe): Lage[] {
  const aus: Lage[] = [], wurf = mulberry(5081);
  const setze = (x: number, z: number, art: number, mass: number) => {
    if (!frei(x, z, .15 + mass * .25)) return;
    if (vonDerStrasse(x, z) < 2.15 && vonDerStrasse(x, z) > -2.15) return;
    const p = platz.profil(x, z);
    if (p && p.rand < .10) return;
    aus.push({ x, z, y: hoehe(x, z) - .03, dreh: wurf() * 6.28, neigung: 0, breit: mass, hoch: mass, tief: mass, art });
  };
  for (const a of platz.achse) {
    if (a.x < -88 || a.x > DURCHLASS.ein + 1) continue;
    for (const seite of [-1, 1]) {
      // Horste statt gleichmäßiger Reihe.
      const herd = .5 + .5 * Math.sin(a.x * .9 + seite * 1.7) * Math.cos(a.x * .37 + seite);
      const zahl = Math.floor((seite > 0 ? 2.6 : 1.3) * herd + wurf());
      for (let i = 0; i < zahl; i++) {
        const weit = a.halb + .34 + 1.25 * wurf() ** 1.4, l = (wurf() - .5) * .5, x = a.x + a.nz * l + a.nx * weit * seite, z = a.z - a.nx * l + a.nz * weit * seite;
        const los = wurf(), art = los < .42 ? 2 + Math.floor(wurf() * 2) : los < .72 ? 4 + Math.floor(wurf() * 3) : Math.floor(wurf() * 2);
        setze(x, z, art, art < 2 ? .45 + .4 * wurf() : art < 4 ? .16 + .15 * wurf() : .75 + .5 * wurf());
      }
    }
  }
  // Am Zaun und an der Straßenkante wächst, was niemand mäht.
  for (const p of ZAUN.pfosten) for (let i = 0; i < 7; i++) setze(p.x + (wurf() - .5) * 1.7, p.z + (wurf() - .5) * 1.0, wurf() < .5 ? Math.floor(wurf() * 2) : 2 + Math.floor(wurf() * 2), .2 + .35 * wurf());
  return aus.map(l => l.art < 2 || l.art > 3 ? l : { ...l, breit: Math.min(.32, l.breit), hoch: Math.min(.32, l.hoch), tief: Math.min(.32, l.tief) });
}

/** Deckplatten und Wangen des Durchlasses: Mitte, Drehung, Maße. */
export function durchlass(platz: Bachplatz, hoehe: Hoehe) {
  const p = punktAuf(platz, DURCHLASS.ein + .3), dreh = Math.atan2(p.nx, p.nz);
  const vor = { x: p.nz, z: -p.nx };
  const oben = Math.max(...[-.75, 0, .75].map(q => hoehe(p.x + p.nx * q + vor.x * .9, p.z + p.nz * q + vor.z * .9)));
  const decke = Math.max(p.y + .30, oben + .02);
  return { p, vor, dreh, decke, platten: [0, .52, 1.02].map((l, i) => ({ x: p.x + vor.x * l, z: p.z + vor.z * l, y: decke - i * .012, breit: 1.62 - .1 * i, tief: .54, dick: .15 })) };
}
