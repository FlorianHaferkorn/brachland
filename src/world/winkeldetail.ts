/**
 * Holz und Blech an den Dächern winkliger Häuser (D753): Sparrenköpfe, Pfettenköpfe, Rinne mit Fallrohr und Laube.
 *
 * Maße und Abstände folgen den rechteckigen Häusern in `terrain.ts` (D119, D292). Bauteile entstehen nur, wo die
 * Dachkante frei liegt; in den Kehlen, wo ein Nachbarflügel anschließt, hingen sie sonst im Dach.
 */
import type { Color } from 'three';
import { baueFassadenFallrohr, type HausQuad } from './hausbauteil.js';
import { halbrinne } from './dorfdeckung.js';
import { dachteile, imRing } from './winkeldach.js';
import type { Dachteil, Fluegel, Lage, Winkeldach } from './winkeldach.js';

type Punkt = [number, number, number];
type Seite = -1 | 1;

export interface Winkeldetail {
  wohnhaus: boolean;
  heute?: boolean;
  /** Oberkante des Laubenbodens; ohne Angabe hat das Haus keine Laube. */
  laube?: number;
  /** Geländehöhe an einer Weltstelle, für den Fuß des Fallrohrs. */
  grund: (x: number, z: number) => number;
  sparren: Color; blech: Color; dunkel: Color; bretter: readonly Color[];
}

const uv = (t: Dachteil, a: number, q: number): Lage => t.f.laengsU ? [a, q] : [q, a];
const kante = (t: Dachteil, s: Seite) => s < 0 ? t.q0 : t.q1;

/** Liegt die Stelle weder über dem Haus noch unter dem Dach eines anderen Flügels? */
function frei(t: Dachteil, alle: readonly Dachteil[], ring: readonly Lage[], a: number, q: number): boolean {
  const [u, v] = uv(t, a, q);
  return !imRing(u, v, ring) && !alle.some(o => {
    if (o === t) return false;
    const [oa, oq] = o.f.laengsU ? [u, v] : [v, u];
    return oa > o.a0 - .1 && oa < o.a1 + .1 && oq > o.q0 - .1 && oq < o.q1 + .1;
  });
}

/** Freie Abschnitte einer Traufe, entlang des Firsts gemessen. */
export function freieTraufe(t: Dachteil, alle: readonly Dachteil[], ring: readonly Lage[], s: Seite): [number, number][] {
  const n = Math.max(2, Math.ceil((t.a1 - t.a0) / .25)), aus: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= n; i++) {
    // Die letzten Zentimeter am Rand zählen zum Feld daneben.
    const a = t.a0 + (t.a1 - t.a0) * Math.min(.999, Math.max(.001, i / n)), offen = frei(t, alle, ring, a, kante(t, s));
    if (offen && start < 0) start = i;
    if (start >= 0 && (!offen || i === n)) {
      const ende = offen ? i : i - 1;
      if ((ende - start) * (t.a1 - t.a0) / n > .6) aus.push([t.a0 + (t.a1 - t.a0) * start / n, t.a0 + (t.a1 - t.a0) * ende / n]);
      start = -1;
    }
  }
  return aus;
}

interface Traufwand { t: Dachteil; s: Seite; a0: number; a1: number; q: number; rohrwand: number }

/** Wandstücke, die parallel unter einer freien Traufe stehen, das längste zuerst. */
function traufwaende(teile: readonly Dachteil[], ring: readonly Lage[]): Traufwand[] {
  const aus: Traufwand[] = [];
  for (const t of teile) for (const s of [-1, 1] as const) for (const [von, bis] of freieTraufe(t, teile, ring, s))
    for (let k = 0; k < ring.length - 1; k++) {
      const [aA, qA] = t.f.laengsU ? ring[k] : [ring[k][1], ring[k][0]];
      const [aB, qB] = t.f.laengsU ? ring[k + 1] : [ring[k + 1][1], ring[k + 1][0]];
      if (Math.abs(qB - qA) > .06 * Math.abs(aB - aA)) continue;
      // Weiter außen liegende Kante, damit an leicht schrägen Wänden nichts in der Wand steckt.
      const q = s < 0 ? Math.min(qA, qB) : Math.max(qA, qB), luft = (kante(t, s) - q) * s;
      if (luft < .12 || luft > 2) continue;
      const a0 = Math.max(von, Math.min(aA, aB)), a1 = Math.min(bis, Math.max(aA, aB));
      if (a1 - a0 < 2.2 || imRing(...uv(t, (a0 + a1) / 2, q + s * .3), ring)) continue;
      // Für die Rohrschellen zählt die Wand genau am Anschluss, auch wenn sie leicht schräg steht.
      aus.push({ t, s, a0, a1, q, rohrwand: qA + (qB - qA) * (a0 + .4 - aA) / (aB - aA) });
    }
  return aus.sort((x, y) => (y.a1 - y.a0) - (x.a1 - x.a0));
}

export function baueWinkeldetails(ring: readonly Lage[], fluegel: readonly Fluegel[], d: Winkeldach,
  welt: (u: number, v: number) => [number, number], quad: HausQuad, o: Winkeldetail): void {
  const teile = dachteile(fluegel, d), [nx, nz] = welt(0, 0);
  /** Kasten im System des Flügels; `yU` und `yO` je an der kleinen und großen q-Kante. */
  const kasten = (t: Dachteil, a0: number, a1: number, q0: number, q1: number, yU: Lage, yO: Lage, farbe: Color, seiten: string) => {
    const P = (a: number, q: number, y: number): Punkt => { const [x, z] = welt(...uv(t, a, q)); return [x, y, z]; };
    const N = (a: number, y: number, q: number): Punkt => { const [x, z] = welt(...uv(t, a, q)); return [x - nx, y, z - nz]; };
    if (seiten.includes('u')) quad(P(a0, q0, yU[0]), P(a1, q0, yU[0]), P(a1, q1, yU[1]), P(a0, q1, yU[1]), farbe, [0, -1, 0]);
    if (seiten.includes('o')) quad(P(a0, q0, yO[0]), P(a1, q0, yO[0]), P(a1, q1, yO[1]), P(a0, q1, yO[1]), farbe, [0, 1, 0]);
    for (const [a, s, name] of [[a0, -1, '<'], [a1, 1, '>']] as const)
      if (seiten.includes('a') || seiten.includes(name)) quad(P(a, q0, yU[0]), P(a, q1, yU[1]), P(a, q1, yO[1]), P(a, q0, yO[0]), farbe, N(s, 0, 0));
    if (seiten.includes('-')) quad(P(a0, q0, yU[0]), P(a1, q0, yU[0]), P(a1, q0, yO[0]), P(a0, q0, yO[0]), farbe, N(0, 0, -1));
    if (seiten.includes('+')) quad(P(a0, q1, yU[1]), P(a1, q1, yU[1]), P(a1, q1, yO[1]), P(a0, q1, yO[1]), farbe, N(0, 0, 1));
  };
  /** Wie `kasten`, aber nach außen gezählt: `i` innen, `r` Rand, `v` Vorderseite, `h` Rückseite. */
  const vor = (t: Dachteil, s: Seite, a0: number, a1: number, i: number, r: number, yi: Lage, yr: Lage, farbe: Color, seiten: string) => {
    const w = seiten.replace('v', s > 0 ? '+' : '-').replace('h', s > 0 ? '-' : '+');
    if (s > 0) kasten(t, a0, a1, i, r, [yi[0], yr[0]], [yi[1], yr[1]], farbe, w);
    else kasten(t, a0, a1, r, i, [yr[0], yi[0]], [yr[1], yi[1]], farbe, w);
  };

  const traufen = teile.flatMap(t => ([-1, 1] as const).flatMap(s => freieTraufe(t, teile, ring, s).map(([von, bis]) => ({ t, s, von, bis }))));
  const punkt = (t: Dachteil) => (a: number, y: number, q: number): Punkt => {
    const [x, z] = welt(...uv(t, a, q));
    return [x, y, z];
  };
  // An der Stirn statt unter der Untersicht. Der Rinnenrand bleibt 4 cm unter der Deckung.
  const rand = d.traufe + d.dick - .04;
  // Gedeckelt je Haus, auf alle Traufen verteilt: Der Rhythmus trägt das Bild, nicht die Zahl.
  const abstand = Math.max(1.1, traufen.reduce((l, k) => l + k.bis - k.von, 0) / (o.wohnhaus ? 14 : 8));
  for (const { t, s, von, bis } of traufen) {
    const q = kante(t, s);
    if (o.heute) halbrinne(quad, punkt(t), von, bis, q, rand, s, o.blech, o.dunkel);
    else kasten(t, von, bis, q - (s < 0 ? .05 : .08), q + (s < 0 ? .08 : .05), [d.traufe - .14, d.traufe - .14], [d.traufe - .02, d.traufe - .02], o.blech, s < 0 ? 'u-' : 'u+');
    if (d.flach || d.ueber < .5) continue;
    const zahl = Math.round((bis - von) / abstand), tief = d.ueber + .25;
    for (let i = 0; i < zahl; i++) {
      const a = von + (bis - von) * (i + .5) / zahl, innen = q - s * tief;
      // Im Walm steigt das Dach zur Stirn hin; dort läge der Sparren über der Haut.
      if (t.e0 && a - t.a0 < tief || t.e1 && t.a1 - a < tief) continue;
      const yr = d.traufe - .02 + .02 * t.steigung, yi = d.traufe - .02 + tief * t.steigung;
      vor(t, s, a - .08, a + .08, innen, q - s * .02, [yi - .22, yi], [yr - .22, yr], o.sparren, 'uav');
    }
  }
  if (o.wohnhaus && !d.flach && !d.walm) for (const t of teile) for (const s of [-1, 1] as const) {
    if (s < 0 ? t.f.innenA || t.f.stossA : t.f.innenB || t.f.stossB) continue;
    const a = s < 0 ? t.a0 : t.a1, halb = t.m - t.q0;
    // Schmale Anbauten tragen nur die Firstpfette.
    for (const q of halb > 4 ? [t.m, t.m - halb * .55, t.m + halb * .55] : [t.m]) {
      if (!frei(t, teile, ring, a - s * .1, q) || !frei(t, teile, ring, a - s * (d.ueberGiebel - .3), q)) continue;
      const y = t.first - Math.abs(q - t.m) * t.steigung - .02, [a0, a1] = [a - s * .02, a - s * (d.ueberGiebel + .25)].sort((x, z) => x - z);
      kasten(t, a0, a1, q - .11, q + .11, [y - .24, y - .24], [y, y], o.sparren, s < 0 ? 'u<-+' : 'u>-+');
    }
  }

  const waende = traufwaende(teile, ring);
  if (o.heute && waende.length) {
    const { t, s, a0, rohrwand: wand } = waende[0];
    const a = a0 + .4, r = wand + s * .14, rinne = kante(t, s) + s * .075;
    const [x, z] = welt(...uv(t, a, r));
    const fuss = o.grund(x, z) + .08, knie = d.traufe - .22 - Math.min(.5, Math.abs(rinne - r) * .7);
    if (knie - fuss > 1) {
      // Erst unter der Dachkante zur Wand abknicken. Einlauf 2 cm im Rinnenprofil.
      const P = punkt(t);
      baueFassadenFallrohr(quad, P, a, [[rand - .055, rinne], [d.traufe - .13, rinne],
        [knie, r], [knie - .15, r], [fuss, r]], o.blech);
      for (const y of [knie - .32, fuss + .25]) {
        baueFassadenFallrohr(quad, P, a, [[y + .022, r], [y - .022, r]], o.dunkel, .061);
        const band: Lage = [y - .014, y + .014];
        vor(t, s, a - .019, a + .019, wand - s * .01, r, band, band, o.dunkel, 'oua');
      }
    }
  } else if (waende.length) {
    // Ein Fallrohr an der längsten Traufwand, von der Rinne schräg an die Wand und bis zum Boden.
    const { t, s, a0, q } = waende[0], a = a0 + .4, r = q + s * .14, rinne = kante(t, s), oben = d.traufe - .12;
    const [x, z] = welt(...uv(t, a, r)), fuss = o.grund(x, z) + .08, knie = oben - .1 - Math.min(.5, Math.abs(rinne - r) * .7);
    if (knie - fuss > 1) {
      vor(t, s, a - .055, a + .055, r - s * .055, r + s * .055, [fuss, knie], [fuss, knie], o.blech, 'avu');
      if (Math.abs(rinne - r) > .15) vor(t, s, a - .055, a + .055, r - s * .055, rinne, [knie - .11, knie], [oben - .11, oben], o.blech, 'auo');
    }
  }
  const wand = o.laube === undefined || d.flach ? undefined
    : waende.find(w => w.a1 - w.a0 >= 6 && (kante(w.t, w.s) - w.q) * w.s >= .65 && d.traufe - o.laube! > 1.9);
  if (!wand || o.laube === undefined) return;
  const { t, s, q } = wand, y = o.laube, mitte = (wand.a0 + wand.a1) / 2, halb = Math.min(6, (wand.a1 - wand.a0) / 2 - .5);
  const a0 = mitte - halb, a1 = mitte + halb, tiefe = Math.min(1.1, (kante(t, s) - q) * s - .15), r = q + s * tiefe;
  const eben = (von: number, bis: number): Lage => [von, bis];
  const balken = (von: number, bis: number, i: number, aussen: number, yU: number, yO: number, farbe: Color, seiten: string) =>
    vor(t, s, von, bis, i, aussen, eben(yU, yO), eben(yU, yO), farbe, seiten);
  balken(a0, a1, q, r, y - .08, y, o.dunkel, 'ouav');
  // Handlauf mit Rückseite: Von der Tür und von schräg oben sieht man über ihn hinweg.
  balken(a0 - .06, a1 + .06, r - s * .02, r + s * .1, y + .85, y + .97, o.dunkel, 'ouavh');
  const bretter = Math.max(3, Math.round((a1 - a0) / .42)), breite = (a1 - a0) / bretter * .43;
  for (let i = 0; i < bretter; i++) {
    const a = a0 + (a1 - a0) * (i + .5) / bretter;
    balken(a - breite, a + breite, r + s * .02, r + s * .05, y + .04, y + .85, o.bretter[(i * 2) % o.bretter.length], 'v');
  }
  for (const a of [a0, a1]) balken(a - .06, a + .06, r - s * .06, r + s * .08, y, y + 1.01, o.dunkel, 'oavh');
  // Balkenköpfe des Blockbaus tragen die Laube (D292), alle rund 1,6 m einer.
  const koepfe = Math.max(2, Math.round((a1 - a0) / 1.6) + 1);
  for (let i = 0; i < koepfe; i++) {
    const a = a0 + .1 + (a1 - a0 - .2) * i / (koepfe - 1);
    balken(a - .08, a + .08, q - s * .02, r - s * .04, y - .3, y - .08, o.bretter[0], 'uav');
  }
}
