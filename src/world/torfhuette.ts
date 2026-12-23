/** D537: Torfhütte und Nebenbau. Die kartierten Wandlinien bleiben auch für die Kollision maßgebend. */
import { Color } from 'three';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import { PALETTE } from './palette.js';
import { baueLoD2Dach } from './lod2dach.js';
import type { LoD2Koerper, Weltdaten } from './osm.js';
import koerperRoh from '../../public/world/fahlmoos-torfhuetten-lod2.json';

type PunktXZ = [number, number];
type Punkt = [number, number, number];
type HuettenKoerper = LoD2Koerper & { osmEcke: PunktXZ };
const HUETTEN: HuettenKoerper[] = koerperRoh.map(roh => ({
  ...roh,
  osmEcke: [roh.osmEcke[0], roh.osmEcke[1]],
  grundriss: roh.grundriss.map(([lat, lon]) => [lat, lon]),
  dachflaechen: roh.dachflaechen.map(flaeche => flaeche.map(([lat, lon, y]) => [lat, lon, y])),
  wandabschluesse: [],
}));

function gleicheEcke(a: PunktXZ, b: PunktXZ): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Eine Hülle für Bild, Platzierung und Kollision, auch wenn OSM die Reihenfolge ändert. */
export function mitTorfhuettenGrundrissen(welt: Weltdaten): Weltdaten {
  return { ...welt, gebaeude: welt.gebaeude.map(haus => {
    const koerper = haus.art === 'hut' ? HUETTEN.find(k => haus.punkte.some(p => gleicheEcke(p, k.osmEcke))) : undefined;
    return koerper ? { ...haus, punkte: koerper.grundriss } : haus;
  }) };
}

export function torfhuettenKoerper(punkte: readonly PunktXZ[]): LoD2Koerper | undefined {
  return HUETTEN.find(k => k.grundriss === punkte);
}

const schalung = new Color(PALETTE.haus.schalung);
const sockel = new Color(PALETTE.haus.sockel);
const sparren = new Color(PALETTE.haus.sparren);
const farben = {
  bretter: [.60, .69, .76, .64, .84, .71].map(f => schalung.clone().multiplyScalar(f)),
  reparatur: schalung.clone().lerp(new Color('#a19982'), .55),
  schattig: schalung.clone().multiplyScalar(.43),
  rahmen: sparren.clone().multiplyScalar(.62),
  stein: [1, .84, 1.18].map(f => sockel.clone().multiplyScalar(f)),
  glas: new Color(PALETTE.haus.fenster).lerp(new Color('#4d5650'), .32),
  dach: ['#585650', '#5d5a50', '#504d46', '#646059'].map(f => new Color(f)),
  rand: new Color('#403e36'),
  eisen: new Color('#4e493e'),
};

export const TORFHUETTE_MATERIAL: readonly [Color, number][] = [
  ...[...farben.bretter, farben.reparatur, farben.schattig, farben.rahmen].map(f => [f, 1] as [Color, number]),
  ...farben.stein.map(f => [f, 3] as [Color, number]),
  ...[...farben.dach, farben.rand].map(f => [f, 2] as [Color, number]),
  [farben.glas, 5],
];

/** Schultern und Dach folgen der vermessenen Hülle. Schalung, Schwelle und Reparaturen sind Spielgestaltung. */
export function baueTorfhuette(
  koerper: LoD2Koerper, ring: readonly PunktXZ[], nachWelt: (lat: number, lon: number) => PunktXZ,
  boden: number, unterkante: number, hoeheAn: (x: number, z: number) => number, quad: HausQuad,
  tri: (a: Punkt, b: Punkt, c: Punkt, farbe: Color) => void,
): void {
  const hauptbau = koerper.f > 5;
  const dachpunkte = koerper.dachflaechen.flat().map(([lat, lon, y]) => ({ ort: nachWelt(lat, lon), y }));
  for (let seite = 0; seite < ring.length - 1; seite++) {
    const [a, b] = [ring[seite], ring[seite + 1]];
    const laenge = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t: PunktXZ = [(b[0] - a[0]) / laenge, (b[1] - a[1]) / laenge];
    const n: PunktXZ = [t[1], -t[0]];
    const normal: Punkt = [n[0], 0, n[1]];
    const punkt = (u: number, y: number, vor: number): Punkt =>
      [a[0] + t[0] * u + n[0] * vor, y, a[1] + t[1] * u + n[1] * vor];
    const profil = dachpunkte.flatMap(({ ort: [x,z], y }) => {
      const dx = x - a[0], dz = z - a[1];
      const u = dx * t[0] + dz * t[1];
      return Math.abs(dx * n[0] + dz * n[1]) < .12 && u >= -.12 && u <= laenge + .12
        ? [{ u: Math.max(0, Math.min(laenge, u)), y }] : [];
    }).sort((l, r) => l.u - r.u);
    const dach = (u: number) => {
      const rechts = profil.findIndex(p => p.u >= u);
      const a = profil[Math.max(0, rechts - 1)];
      const b = rechts < 0 ? profil.at(-1) : profil[rechts];
      if (!a || !b || rechts < 1 || b.u - a.u < .001) return boden + (b?.y ?? koerper.t) - .07;
      return boden + a.y + (b.y - a.y) * (u - a.u) / (b.u - a.u) - .07;
    };
    const kasten = fassadenKasten(quad, a, t, n);
    const feld = (l: number, r: number, unten: number, obenL: number, obenR: number, tiefe: number, f: Color) =>
      quad(punkt(l, unten, tiefe), punkt(r, unten, tiefe), punkt(r, obenR, tiefe), punkt(l, obenL, tiefe), f, normal);

    const sockelOben = boden + .27;
    const trittpunkt = punkt(laenge * .53, 0, .12);
    const hatTuer = n[1] > .7 && laenge > 3.2;
    const hatFenster = hauptbau && n[0] > .65;
    const oeffnung = hatTuer || hatFenster;
    const halb = hatTuer ? .51 : .36;
    const mitte = laenge * .53;
    const links = mitte - halb, rechts = mitte + halb;
    const unten = hatTuer ? Math.max(sockelOben, hoeheAn(trittpunkt[0], trittpunkt[2]) + .06) : boden + 1.23;
    const oben = Math.min(unten + (hatTuer ? 1.88 : .66), dach(links) - .09, dach(rechts) - .09);
    // Die Ziegel liegen unregelmäßig, sinken aber immer bis unter das sichtbare Gelände.
    const sockelTeile = Math.ceil(laenge / .69);
    for (let j = 0; j < sockelTeile; j++) {
      const l = j * laenge / sockelTeile, r = (j + 1) * laenge / sockelTeile;
      feld(l, r, unterkante - .03, sockelOben, sockelOben, 0, farben.stein[(j + seite) % farben.stein.length]);
    }

    // Schnittkanten an Tür, Fenster und First kommen vor der Brettteilung.
    const schnitte = [0, laenge];
    for (const { u } of profil) {
      if (u > .02 && u < laenge - .02 && !schnitte.some(k => Math.abs(k-u) < .02)) schnitte.push(u);
    }
    if (oeffnung) schnitte.push(links, rechts);
    schnitte.sort((l, r) => l - r);
    for (let abschnitt = 1; abschnitt < schnitte.length; abschnitt++) {
      const start = schnitte[abschnitt - 1], ende = schnitte[abschnitt];
      const ausschnitt = oeffnung && start >= links && ende <= rechts;
      const anzahl = Math.ceil((ende - start) / .205);
      for (let j = 0; j < anzahl; j++) {
        const l = start + j * (ende - start) / anzahl, r = start + (j + 1) * (ende - start) / anzahl;
        const farbwahl = j * 7 + abschnitt * 5 + seite * 11;
        const f = hatTuer && l > rechts + .3 && l < rechts + .78 ? farben.reparatur : farben.bretter[farbwahl % farben.bretter.length];
        const vor = .013 + .005 * (farbwahl % 3);
        // Millimeterfuge mit geschlossenem Windpapier dahinter.
        feld(l, r, sockelOben, dach(l), dach(r), -.018, farben.schattig);
        if (!ausschnitt || unten > sockelOben + .01) {
          feld(l + .002, r - .002, sockelOben, ausschnitt ? unten : dach(l), ausschnitt ? unten : dach(r), vor, f);
        }
        if (ausschnitt) feld(l + .002, r - .002, oben, dach(l), dach(r), vor, f);
      }
    }
    if (oeffnung) {
      // Tief sitzender Flügel in der alten Zarge, Fugen zwischen den Brettern bleiben matt.
      kasten(links - .075, links, unten - .045, oben + .065, -.065, .064, farben.rahmen);
      kasten(rechts, rechts + .075, unten - .045, oben + .065, -.065, .064, farben.rahmen);
      kasten(links, rechts, oben, oben + .065, -.065, .064, farben.rahmen);
      kasten(links - .11, rechts + .11, unten - .07, unten, -.045, .15, farben.stein[0]);
      const teilung = hatTuer ? 6 : 2;
      for (let j = 0; j < teilung; j++) {
        const l = links + j * 2 * halb / teilung, r = links + (j + 1) * 2 * halb / teilung;
        feld(l + .002, r - .002, unten, oben, oben, -.008, hatTuer ? farben.bretter[(j + 2) % farben.bretter.length] : farben.glas);
      }
      if (hatTuer) {
        for (const y of [unten + .30, oben - .32])
          kasten(links + .015, links + .42, y, y + .045, -.006, .013, farben.eisen);
        kasten(rechts - .21, rechts - .12, unten + .91, unten + .96, -.005, .045, farben.eisen);
      } else {
        kasten(mitte - .019, mitte + .019, unten, oben, -.02, .015, farben.rahmen);
      }
    }
  }

  baueLoD2Dach(koerper, nachWelt, boden, boden + koerper.t, (a, b, c, rolle) => {
    if (rolle === 'wand') return;
    const farbe = rolle === 'deckung' ? farben.dach[hauptbau ? 0 : 1]
      : rolle === 'untersicht' ? farben.rand : farben.rahmen;
    tri(a, b, c, farbe);
  });
}
