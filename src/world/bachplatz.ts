/**
 * BRACHLAND — Bachlauf am Unterstand (D1081)
 *
 * Der Bach neben der Straße ist in den Karten ein halber Meter breit und lag bisher als Film auf dem Gras. Für das Stück
 * „Der Eimer“ bekommt er hier ein Bett: Bei rund 17 % Gefälle ordnet sich ein solcher Bach in kurze Becken mit kleinen
 * Stufen aus Blöcken. Am Waschplatz der Magd liegt das größte Becken, am Steg die engste Stelle, dahinter verschwindet
 * das Wasser in einem Plattendurchlass unter der Straße. Das Gelände bleibt, es wird nur das Bett eingetieft.
 * Alle Maße in Metern. Kein three.js, damit die Prüfung ohne Renderer läuft.
 */
import type { Bachstueck } from './bachbett.js';
import type { HoehenFeld } from './lod.js';

type Ort = readonly [number, number];
/** Achse aus der Karte: Zulauf von Westen, Knick, Lauf neben der Straße bis zum östlichen Ende der Linie. */
export const BACHLINIE: readonly Ort[] = [[-118, 23.3], [-74.1, 19.6], [-36.2, 28.1]];
/** Straße daneben. Ihre Fahrbahn wird nicht unterspült. */
const STRASSE: readonly [Ort, Ort] = [[-69.4, 14.6], [-49.6, 25.3]];
const STRASSE_HALB = 2;
/** Einlauf und Auslauf des Durchlasses, gemessen in x. */
export const DURCHLASS = { ein: -56.2, aus: -41 };
/** Stufen bachab; dazwischen steht das Wasser fast waagerecht. */
export const STUFEN = [-82, -78.4, -75.2, -72.1, -69.4, -66.3, -63.2, -59.75, -57.6] as const;
/** Schöpfbecken am Waschplatz (Mitte der Magd-Stelle bei x −60,4 und −62). */
const BECKEN = { x: -61.4, lang: 2.1 };
const ANFANG = -117, SCHRITT = .5, REICHWEITE = 2.6;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const weich = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const glocke = (d: number) => Math.exp(-d * d);

export interface Bachpunkt { x: number; z: number; s: number; y: number; nx: number; nz: number; halb: number; mitte: 0; drift: 0; bogen: number; anteil: number; tief: number }

/** Seitlicher Versatz der Rinne gegen die Kartenachse; positiv ist die Seite zur Mulde. */
function versatz(x: number): number {
  const schwung = .30 * Math.sin(x * .93 + .6) + .16 * Math.sin(x * 2.1);
  // Vom Steg an rückt der Bach von der Straßenkante ab.
  const ab = weich((x + 62.5) / 3.8) * .42 + weich((x + 58.6) / 2.2) * .52;
  return schwung * (1 - weich((x + 64.5) / 3)) + ab;
}
function halbeBreite(x: number): number {
  const frei = .46 + .09 * Math.sin(x * 1.7) + .06 * Math.sin(x * 3.9 + 1);
  const becken = .42 * glocke((x - BECKEN.x) / (BECKEN.lang * .72));
  const steg = -.10 * glocke((x + 58.3) / .9);
  return Math.max(.34, mix(frei, .42, weich((x + 58.8) / 1.5)) + becken + steg);
}

export function baueBachplatz(grund: (x: number, z: number) => number) {
  const achse: Bachpunkt[] = [];
  const [p0, p1, p2] = BACHLINIE;
  const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  // Der Knick der Kartenlinie wird über acht Meter ausgerundet.
  const roh = (s: number): Ort => {
    const an = (q: number): Ort => q < l1 ? [mix(p0[0], p1[0], q / l1), mix(p0[1], p1[1], q / l1)]
      : [mix(p1[0], p2[0], (q - l1) / l2), mix(p1[1], p2[1], (q - l1) / l2)];
    if (Math.abs(s - l1) > 4) return an(s);
    const t = (s - l1 + 4) / 8, a = an(l1 - 4), c = an(l1 + 4);
    return [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * p1[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * p1[1] + t * t * c[1]];
  };
  const linie: { x: number; z: number }[] = [];
  for (let s = 0; s < l1 + l2; s += SCHRITT) {
    const [x, z] = roh(s), [vx, vz] = roh(Math.max(0, s - .4)), [nx, nz] = roh(Math.min(l1 + l2, s + .4)), l = Math.hypot(nx - vx, nz - vz);
    if (x < ANFANG) continue;
    if (x > DURCHLASS.ein + 1.6) break;
    const q = versatz(x);
    linie.push({ x: x - (nz - vz) / l * q, z: z + (nx - vx) / l * q });
  }
  let station = 0;
  linie.forEach((p, i) => {
    const a = linie[Math.max(0, i - 1)], b = linie[Math.min(linie.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (i) station += Math.hypot(p.x - a.x, p.z - a.z);
    achse.push({ ...p, s: station, y: 0, nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l, halb: halbeBreite(p.x), mitte: 0, drift: 0,
      bogen: .5 * Math.sin(p.x * .93 + .6), tief: 0, anteil: weich((p.x - ANFANG) / 5) });
  });
  // Talweg: Boden knapp unter Geländehöhe, geglättet, ohne Gegensteigung.
  const boden = achse.map(p => Math.min(...[-.6, 0, .6].map(q => grund(p.x + p.nx * q, p.z + p.nz * q))));
  const tal = boden.map((_, i) => {
    let summe = 0, n = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(boden.length - 1, i + 3); k++) { summe += boden[k]; n++; }
    return Math.min(summe / n, boden[i] + .04) - .17;
  });
  for (let i = 1; i < tal.length; i++) tal[i] = Math.min(tal[i], tal[i - 1] - .002);
  const bei = (x: number) => {
    let i = achse.findIndex(p => p.x >= x);
    if (i < 0) return tal[tal.length - 1];
    if (!i) return tal[0];
    return mix(tal[i - 1], tal[i], (x - achse[i - 1].x) / (achse[i].x - achse[i - 1].x));
  };
  achse.forEach((p, i) => {
    const k = STUFEN.findIndex(x => p.x < x);
    // Vor der ersten und nach der letzten Stufe folgt das Wasser dem Hang.
    if (k <= 0) { p.y = tal[i]; p.tief = .20; return; }
    const oben = STUFEN[k - 1], unten = STUFEN[k], fuss = bei(unten);
    const still = mix(fuss, tal[i], .16);
    // Auf dem ersten halben Meter fällt das Wasser über die Blöcke der Stufe.
    p.y = mix(tal[i], still, weich((p.x - oben) / .55));
    const im = (p.x - oben) / (unten - oben);
    p.tief = .13 + .30 * Math.sin(Math.PI * Math.min(1, Math.max(0, im))) ** .7 + .14 * glocke((p.x - BECKEN.x) / 1.2);
  });
  for (let i = 1; i < achse.length; i++) achse[i].y = Math.min(achse[i].y, achse[i - 1].y);

  const eimer = new Map<number, number[]>(), zelle = (x: number, z: number) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);
  for (let i = 0; i + 1 < achse.length; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const id = zelle(achse[i].x + a * 3.2, achse[i].z + b * 3.2), liste = eimer.get(id);
    if (!liste) eimer.set(id, [i]); else if (liste[liste.length - 1] !== i) liste.push(i);
  }
  const [sa, sb] = STRASSE, sl = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]);
  const vonStrasse = (x: number, z: number) => {
    const t = Math.max(0, Math.min(1, ((x - sa[0]) * (sb[0] - sa[0]) + (z - sa[1]) * (sb[1] - sa[1])) / sl ** 2));
    return Math.hypot(x - mix(sa[0], sb[0], t), z - mix(sa[1], sb[1], t)) - STRASSE_HALB;
  };
  const ende = achse[achse.length - 1];

  function profil(x: number, z: number) {
    const liste = eimer.get(zelle(x, z));
    if (!liste) return;
    let naechst = REICHWEITE, treffer = -1, t = 0;
    for (const i of liste) {
      const a = achse[i], b = achse[i + 1], dx = b.x - a.x, dz = b.z - a.z;
      const f = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - a.x - f * dx, z - a.z - f * dz);
      if (d < naechst) { naechst = d; treffer = i; t = f; }
    }
    if (treffer < 0) return;
    const a = achse[treffer], b = achse[treffer + 1];
    const kerbe = .07 * Math.sin(3.1 * x + 1.9 * z) + .05 * Math.sin(5.3 * z - 2.2 * x);
    const halb = mix(a.halb, b.halb, t) + kerbe, pegel = mix(a.y, b.y, t), rand = naechst - halb;
    const q = Math.min(1, naechst / halb);
    const grob = .035 * Math.sin(6.1 * x - 4.3 * z) * Math.cos(5.2 * z + 2.7 * x);
    // Über der Wasserlinie erst ein flacher Kiessaum, dann die Böschung bis zur Grasnarbe.
    const boden = rand < 0 ? pegel - mix(a.tief, b.tief, t) * (1 - q * q) + grob * (1 - q)
      : pegel + .05 * Math.min(1, rand / .12) + .30 * Math.max(0, rand - .10);
    const gewicht = mix(a.anteil, b.anteil, t) * (1 - weich((rand - .10) / .62))
      * weich((ende.x - x) / .7) * weich((vonStrasse(x, z) + .12) / .3);
    return gewicht > 0 ? { gewicht, boden, pegel, rand } : undefined;
  }
  function umfasst(x: number, z: number, r: number) {
    const weit = REICHWEITE + r;
    if (x < achse[0].x - weit || x > ende.x + weit) return false;
    for (const p of achse) if ((x - p.x) ** 2 + (z - p.z) ** 2 < weit * weit) return true;
    return false;
  }
  /** Teilstücke des Wassers für das Bandstück mit dieser Mitte; leer heißt: Das Wasser läuft unter der Straße. */
  function folge(ax: number, az: number, bx: number, bz: number): Bachstueck[] | undefined {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const auf = (p: Ort, q: Ort) => Math.abs((mx - p[0]) * (q[1] - p[1]) - (mz - p[1]) * (q[0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]) < .05;
    if (mx < p0[0] || mx > p2[0] || !(mx < p1[0] ? auf(p0, p1) : auf(p1, p2)) || mx > DURCHLASS.aus) return;
    const aus: Bachstueck[] = [];
    for (let i = 0; i + 1 < achse.length; i++) {
      const a = achse[i], b = achse[i + 1], x = (a.x + b.x) / 2;
      // Der erste Abschnitt vor dem Bett gehört dem ersten Bandstück mit.
      if ((x >= ax || (i === 0 && ax < ANFANG)) && x < bx && b.x < DURCHLASS.ein + 1.1) aus.push({ a, b, dx: b.x - a.x, dz: b.z - a.z, laenge: b.s - a.s });
    }
    return aus;
  }
  /** Vier Meter lange Abschnitte für den Uferbewuchs. */
  const abschnitte: Bachstueck[] = [];
  for (let i = 0; i + 8 < achse.length; i += 8) {
    const a = achse[i], b = achse[i + 8];
    if (b.x < DURCHLASS.ein) abschnitte.push({ a, b, dx: b.x - a.x, dz: b.z - a.z, laenge: b.s - a.s });
  }
  return { achse, profil, umfasst, folge, abschnitte };
}
export type Bachplatz = ReturnType<typeof baueBachplatz>;

/** Legt das Bett ins Höhenfeld. `aufFlaeche` ist `hoeheAufFlaeche`; ohne die örtlichen Reliefs liefert sie das nackte Gelände. */
export function mitBachplatz<F extends HoehenFeld>(feld: F, aufFlaeche: (feld: HoehenFeld, x: number, z: number) => number): F & { bachplatz: Bachplatz } {
  const nackt: HoehenFeld = { ...feld, feinrelief: undefined, feldwegrelief: undefined, bachbett: undefined }, flaeche = (x: number, z: number) => aufFlaeche(nackt, x, z);
  const platz = baueBachplatz(flaeche), bett = feld.bachbett, fein = feld.feinrelief;
  const imDurchlass = (x: number, z: number) => x > DURCHLASS.ein + .9 && x < DURCHLASS.aus && Math.abs(z - 23.6 - (x + 56.2) * .224) < 1.6;
  const teile = new Map(bett?.teile);
  platz.abschnitte.forEach((a, i) => teile.set(-1 - i, a));
  return {
    ...feld,
    bachplatz: platz,
    bachbett: bett && {
      ...bett, teile, folge: platz.folge,
      profil: (x: number, z: number) => platz.profil(x, z) ?? bett.profil(x, z),
      umfasst: (x: number, z: number, r: number) => platz.umfasst(x, z, r) || bett.umfasst(x, z, r),
    },
    feinrelief: {
      umfasst: (x: number, z: number, r: number) => platz.umfasst(x, z, r) || !!fein?.umfasst(x, z, r),
      versatz: (x: number, z: number) => {
        const p = platz.profil(x, z);
        return p ? p.gewicht * (p.boden - flaeche(x, z)) : fein?.umfasst(x, z, 0) ? fein.versatz(x, z) : 0;
      },
    },
    wasserTiefe: (x: number, z: number) => {
      const p = platz.profil(x, z);
      if (p) return p.gewicht * Math.max(0, p.pegel - p.boden);
      // Die Kartenlinie selbst liegt hier trocken: Das Wasser läuft in der Rinne oder unter der Straße.
      return platz.umfasst(x, z, 0) || imDurchlass(x, z) ? 0 : feld.wasserTiefe(x, z);
    },
    nass: (x: number, z: number) => {
      const p = platz.profil(x, z);
      if (p) return p.gewicht * (1 - weich(p.rand / .5));
      return platz.umfasst(x, z, 0) || imDurchlass(x, z) ? 0 : feld.nass(x, z);
    },
  };
}
