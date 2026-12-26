/**
 * Torfstadel am Filzenrand nach Zielbild (D1430): Lagen, Mulden, Bewuchs und Abendanteil. Kein three.js.
 *
 * `content/orte/torfstadel.json` geht vor: „ein Stadel aus grauen Brettern, in dem noch Torf trocknet“. Standort, Grundriss
 * und Traufe stehen im Aufmaß des Hausgenerators. Wandsystem der Torseite: `s` läuft auf der Wand von Nordwest nach
 * Südost, `t` steht senkrecht davor.
 */
import { TORFSTADEL_AN } from './echt.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import type { PropInstanz } from './props.js';
import { mulberry, wertrauschen } from './wandschaden.js';

export const STADEL = { x: -539.2, z: 570 };
/** Torwand: linkes Ende von außen gesehen, Richtung der Wand, Normale nach außen, Länge. */
export const TORWAND = { x: -542.63, z: 568.12, ax: .5573, az: .8303, nx: -.8303, nz: .5573, lang: 6.96, tief: 3.67 } as const;
export const vorTor = (s: number, t: number): [number, number] =>
  [TORWAND.x + TORWAND.ax * s + TORWAND.nx * t, TORWAND.z + TORWAND.az * s + TORWAND.nz * t];
export const inTorwand = (x: number, z: number): [number, number] => {
  const dx = x - TORWAND.x, dz = z - TORWAND.z; return [dx * TORWAND.ax + dz * TORWAND.az, dx * TORWAND.nx + dz * TORWAND.nz];
};
/** Boden des Stadels in Weltmetern (Aufmaß). */
export const DIELE = 18;
export const TOR = { s: 3.48, breite: 1.05, hoch: 1.92 };
/**
 * Petroleumlaterne am Wandhaken. Flachbrenner geben rund 10 Candela. Eine Dreiviertelstunde nach Sonnenuntergang liefert der
 * Himmel noch etwa 0,35 Lux; aus dem Verhältnis folgt die Stärke im Spiel (`moorabend.ts`).
 */
export const LATERNE = { s: 2.55, t: .36, y: 1.74, candela: 10, himmelLux: .35 };

export const TORFLAGEN = [
  { s0: .18, s1: 1.72, t0: .10, t1: .74, lagen: 8, rost: false }, { s0: -1.35, s1: .75, t0: 1.45, t1: 2.35, lagen: 4, rost: true },
] as const;

/** Sitzbrett auf zwei Klötzen am Südgiebel, von dort gehen Torfweg und Pfad nach Norden ab. `s` läuft von der Torecke nach rechts. */
export const SITZBANK = { s0: .45, s1: 1.95, t: .27, breit: .27, hoch: .45 };
export const vorGiebel = (s: number, t: number): [number, number] => vorTor(TORWAND.lang + t, -s);
/** Stecheisen und Schaufel lehnen zwischen Stapel und Laterne. */
export const WERKZEUG = { eisen: 1.98, schaufel: 2.28 };
/** Kerben über dem Stapel, eine je Fuhre; nach der Heilung kommt eine dazu. */
export const KERBEN = { s: .42, y: 1.26, zahl: 23 };
/** Frisch gestochene Soden rechts vom Tor, erst nach der Heilung des Moors: luftig gesetzt, damit der Wind durchgeht. */
export const FRISCHTORF = { s0: 4.75, s1: 6.55, t0: .16, t1: .80, lagen: 4 };

const stufe = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const aktiv = TORFSTADEL_AN && AKTIVE_REGION === 'fahlmoos';

/** Ausgetretene und ausgefahrene Mulden: Ort, Achse, Halbmesser längs und quer, Tiefe. Wasser steht nur, wo das Gelände danach eine Senke hat. */
export interface Mulde { x: number; z: number; ax: number; az: number; lang: number; quer: number; tief: number; /** Füllstand der Senke, Vorgabe .82. */ stand?: number }
const spur = (x: number, z: number, lang: number, quer: number, tief: number, ax = .7186, az = -.6954, stand?: number): Mulde => ({ x, z, ax, az, lang, quer, tief, stand });
export const MULDEN: readonly Mulde[] = [
  // Vor dem Tor, vom Ein- und Ausgehen; davor eine kleinere.
  (([x, z]) => spur(x, z, 1.25, .62, .085, .80, .60))(vorTor(4.55, 2.75)), spur(-540.35, 576.15, 1.25, .6, .10, .24, .97),
  // In den Radspuren des Torfwegs, auf dem flachen Stück lang, zur Steigung im Westen hin als kurze Schlaglöcher.
  spur(-538.75, 582.95, 1, .36, .12), spur(-539.75, 583.9, 1, .36, .13), spur(-539.7, 581.8, 1, .36, .13), spur(-538.25, 580.4, .95, .30, .09), spur(-534.5, 578.38, 1.4, .34, .03, .652, -.758, .42), spur(-535, 576.7, .95, .30, .08, .652, -.758),
];
/** Abtrag der Mulden in Metern, ≤ 0. */
export function muldenversatz(x: number, z: number): number {
  let v = 0;
  for (const m of MULDEN) {
    const dx = x - m.x, dz = z - m.z, a = (dx * m.ax + dz * m.az) / m.lang, b = (dz * m.ax - dx * m.az) / m.quer, q = a * a + b * b;
    if (q < 4) v -= m.tief * Math.exp(-q * 1.1) * (1 - q / 4);
  }
  return v;
}
interface Relief { umfasst(x: number, z: number, rand: number): boolean; versatz(x: number, z: number): number }
/** Mulden als Geländerelief. Es ersetzt am Ort das Wegrelief, deshalb trägt es dessen Rinnen mit. */
export function torfrelief(weg?: Relief): Relief {
  return {
    umfasst: (x, z, r) => MULDEN.some(m => Math.hypot(x - m.x, z - m.z) < 2 * Math.max(m.lang, m.quer) + .3 + r),
    versatz: (x, z) => (weg?.versatz(x, z) ?? 0) + muldenversatz(x, z),
  };
}

export interface Pfuetze { x0: number; z0: number; n: number; schritt: number; pegel: number; tiefe: Float32Array }
/** Stehendes Wasser: Je Mulde wird der Ausschnitt bis zum tiefsten Überlauf gefüllt; ein Teil ist versickert. */
export function fuellePfuetzen(hoehe: (x: number, z: number) => number): Pfuetze[] {
  const aus: Pfuetze[] = [];
  for (const m of MULDEN) {
    const stand = m.stand ?? .82, schritt = .1, halb = Math.ceil((m.lang * 1.7 + .3) / schritt), n = 2 * halb + 1, x0 = m.x - halb * schritt, z0 = m.z - halb * schritt, H = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = hoehe(x0 + i * schritt, z0 + j * schritt);
    // Von der Mitte bergab zum tiefsten Punkt der Mulde.
    let tief = halb * n + halb;
    for (let k = tief; ;) { for (const q of [k - 1, k + 1, k - n, k + n, k - n - 1, k - n + 1, k + n - 1, k + n + 1]) if (H[q] < H[tief]) tief = q; if (tief === k || tief % n < 1 || tief % n > n - 2 || tief < n || tief >= n * (n - 1)) break; k = tief; }
    // Überlauf: Immer die niedrigste Randzelle dazunehmen, bis es tiefer hinausgeht als der Grund oder der Ausschnitt endet.
    const drin = new Uint8Array(n * n), rand = new Set([tief]); let pegel = H[tief];
    for (;;) {
      let k = -1; for (const q of rand) if (k < 0 || H[q] < H[k]) k = q;
      const i = k % n, j = Math.floor(k / n);
      if (H[k] < H[tief] || !i || !j || i === n - 1 || j === n - 1) break;
      pegel = Math.max(pegel, H[k]); drin[k] = 1; rand.delete(k);
      for (const q of [k - 1, k + 1, k - n, k + n]) if (!drin[q]) rand.add(q);
    }
    const spiegel = H[tief] + (pegel - H[tief]) * stand;
    if (spiegel - H[tief] < .012) continue;
    // Nass ist, was mit dem Grund zusammenhängt; der Ring darum trägt seine Höhe über dem Spiegel für das Ufer.
    const tiefe = new Float32Array(n * n).fill(-1), offen = [tief]; tiefe[tief] = spiegel - H[tief];
    while (offen.length) { const k = offen.pop()!; for (const q of [k - 1, k + 1, k - n, k + n, k - n - 1, k - n + 1, k + n - 1, k + n + 1]) if (tiefe[q] === -1) { tiefe[q] = spiegel - H[q]; if (H[q] < spiegel) offen.push(q); } }
    // Das Ufer steigt oft nur wenige Zentimeter je Meter: Acht Zellen weiter hinaus steht noch die wahre Höhe über dem Spiegel, sonst endet der nasse Saum an der Zellkante.
    let kante = Array.from(tiefe.keys()).filter(k => tiefe[k] !== -1);
    for (let ring = 0; ring < 8; ring++) { const neu: number[] = []; for (const k of kante) for (const q of [k - 1, k + 1, k - n, k + n]) if (q >= 0 && q < n * n && Math.abs(q % n - k % n) < 2 && tiefe[q] === -1) { tiefe[q] = Math.min(-.012, spiegel - H[q]); neu.push(q); } kante = neu; }
    aus.push({ x0, z0, n, schritt, pegel: spiegel, tiefe });
  }
  return aus;
}
/** Wassertiefe in Metern an einer Stelle, negativ über dem Spiegel; dazu der Pegel. */
export function wasserAn(p: readonly Pfuetze[], x: number, z: number): { tiefe: number; pegel: number } {
  let tiefe = -1, pegel = 0;
  for (const q of p) {
    const u = (x - q.x0) / q.schritt, v = (z - q.z0) / q.schritt, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= q.n - 1 || j >= q.n - 1) continue;
    const k = j * q.n + i, a = u - i, b = v - j, T = q.tiefe, d = (T[k] * (1 - a) + T[k + 1] * a) * (1 - b) + (T[k + q.n] * (1 - a) + T[k + q.n + 1] * a) * b;
    if (d > tiefe) { tiefe = d; pegel = q.pegel; }
  }
  return { tiefe, pegel };
}

/** Achse des Torfwegs am Stadel (OSM-Weg, Weltmeter). */
const WEG: readonly (readonly [number, number])[] = [[-564.92, 596.53], [-545.03, 587.99], [-537.33, 580.53], [-532.22, 574.59], [-530.36, 572.43], [-526.4, 569.15], [-519.85, 563]];
/** Lage zum Weg: Abstand quer (mit Vorzeichen) und Strecke längs in Metern. */
export function wegort(x: number, z: number): [quer: number, laengs: number] {
  let best = Infinity, quer = 0, laengs = 0, bis = 0;
  for (let i = 1; i < WEG.length; i++) {
    const [ax, az] = WEG[i - 1], dx = WEG[i][0] - ax, dz = WEG[i][1] - az, l = Math.hypot(dx, dz), t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l / l)), px = x - ax - dx * t, pz = z - az - dz * t, d = Math.hypot(px, pz);
    if (d < best) { best = d; quer = Math.sign(pz * dx - px * dz) * d; laengs = bis + t * l; }
    bis += l;
  }
  return [quer, laengs];
}
/** Halbe Spurweite des Torfwagens. */
export const SPURWEITE = .73;
const schlinger = (x: number, z: number) => .09 * Math.sin(x * .43 + z * .22) + .065 * Math.sin(z * .71 - x * .18);
/** Für das Material: quer und längs zum Weg, dazu 1 in der Radspur. */
export function radspur(x: number, z: number): [number, number, number] {
  const [q, l] = wegort(x, z), v = q + schlinger(x, z);
  return [v, l, (1 - stufe(.13, .27, Math.abs(Math.abs(v) - SPURWEITE))) * (1 - stufe(20, 27, Math.hypot(x + 538, z - 577)))];
}
/** Was die Räder und Schuhe zur Seite drücken: Wülste neben den Spuren und ausgetretene Ränder, in Metern über dem Gelände. */
export function wulst(x: number, z: number): number {
  const [v, , rad] = radspur(x, z), a = Math.abs(Math.abs(v) - SPURWEITE), rau = wertrauschen(x * 1.9, z * 1.9, 11);
  return Math.max(0, .042 * Math.exp(-(((a - .31) / .085) ** 2)) * (.25 + 1.1 * rau) - .02 * rad) * (1 - stufe(18, 25, Math.hypot(x + 538, z - 577)));
}
/** 1 = blanker, nasser Torf: Radspuren, Platz vor dem Tor und Trampelpfad dorthin; 0 = Narbe. */
export function torfboden(x: number, z: number): number {
  const [q] = wegort(x, z), versatz = schlinger(x, z), rau = wertrauschen(x * 1.7, z * 1.7, 5) - .5;
  const rinne = 1 - stufe(.20, .62, Math.abs(Math.abs(q + versatz) - SPURWEITE) + rau * .34), ruecken = .30 * (1 - stufe(.5, 1.5, Math.abs(q)));
  const [s, t] = inTorwand(x, z), platz = 1 - stufe(.55, 1.15, Math.hypot((s - 3.4) / 2.6, (t - 1.2) / 2.1) + rau * .35);
  // Pfad vom Tor schräg zum Weg.
  const [px, pz] = vorTor(4.4, 2.6), dx = -540.4 - px, dz = 582.2 - pz, l = Math.hypot(dx, dz), u = Math.min(1, Math.max(0, ((x - px) * dx + (z - pz) * dz) / l / l));
  const pfad = (1 - stufe(.25, .75, Math.hypot(x - px - dx * u, z - pz - dz * u) + rau * .4)) * .9;
  const am = 1 - stufe(20, 27, Math.hypot(x + 538, z - 577));
  return Math.max(rinne, ruecken, t > 0 ? platz : 0, pfad) * am;
}

/** Gras rund um den Stadel; `null` außerhalb. Im Wasser und auf blankem Torf wächst keines, ins Haus wächst auch keines. */
export function torfwuchs(x: number, z: number): { dichte: number; hoehe: number } | null {
  if (!aktiv || Math.hypot(x + 538, z - 577) > 22) return null;
  const [s, t] = inTorwand(x, z);
  if (s > -.05 && s < TORWAND.lang + .05 && t < .06 && t > -TORWAND.tief - .05) return { dichte: 0, hoehe: 0 };
  if (muldenversatz(x, z) < -.03) return { dichte: 0, hoehe: 0 };
  if (amSitz(s, t)) return { dichte: .12, hoehe: .06 };
  // Moorwiese wächst in Bulten: handhohe Lücken neben kniehohen Schöpfen. Am Wegrand bleibt das Gras stehen, das kein Rad mehr trifft.
  const blank = torfboden(x, z), horst = wertrauschen(x * .9, z * .9, 31), bult = stufe(.42, .78, wertrauschen(x * 1.9 + 7, z * 1.9, 47)), rand = stufe(.02, .12, blank) * (1 - stufe(.16, .30, blank));
  return { dichte: (1 - stufe(.2, .6, blank)) * (.55 + .45 * Math.max(horst, bult)), hoehe: (.11 + .16 * horst + .34 * bult + .14 * rand) * (1 - .6 * blank) };
}

/** Der Boden vor der Bank ist zertreten. */
const amSitz = (s: number, t: number) => s > TORWAND.lang - .1 && s < TORWAND.lang + .85 && -t > SITZBANK.s0 - .15 && -t < SITZBANK.s1 + .15;

/** 1, wo kein Bodendecker und keine Streu liegt: nasser Torf, Pfützen, Stadel und Stapel. */
export function torfsperre(x: number, z: number): 0 | 1 {
  if (!aktiv || Math.hypot(x + 538, z - 577) > 27) return 0;
  const [s, t] = inTorwand(x, z);
  return torfboden(x, z) > .2 || muldenversatz(x, z) < -.008 || (s > -.2 && s < TORWAND.lang + .2 && t < .2 && t > -TORWAND.tief - .2) || TORFLAGEN.some(l => s > l.s0 && s < l.s1 && t > l.t0 && t < l.t1) || amSitz(s, t) ? 1 : 0;
}

export type Horstart = 'pfeifengras' | 'wollgras' | 'heide' | 'segge' | 'duerr';
export interface Horst { x: number; z: number; art: Horstart; mass: number; dreh: number }
/** Einzelne Horste nach Standort: Wollgras in nassen Senken, Pfeifengras am Wegrand, Heide auf trockenen Buckeln. */
export function moorhorste(hoehe: (x: number, z: number) => number, saat = 1430): Horst[] {
  const wurf = mulberry(saat), aus: Horst[] = [], nass = fuellePfuetzen(hoehe);
  const frei = (x: number, z: number) => { const [s, t] = inTorwand(x, z); return torfboden(x, z) < .25 && wasserAn(nass, x, z).tiefe < -.05 && !(s > -.5 && s < TORWAND.lang + .5 && t < .35 && t > -TORWAND.tief - .4) && !amSitz(s, t) && !TORFLAGEN.some(l => s > l.s0 - .3 && s < l.s1 + .3 && t > l.t0 - .3 && t < l.t1 + .3); };
  // Seggen säumen auch die Pfützen.
  const nassrand = (x: number, z: number) => MULDEN.some(m => Math.hypot(x - m.x, z - m.z) < m.lang + .9);
  const buckel = (x: number, z: number) => hoehe(x, z) - (hoehe(x - 1.6, z) + hoehe(x + 1.6, z) + hoehe(x, z - 1.6) + hoehe(x, z + 1.6)) / 4;
  for (let k = 0; k < 9000 && aus.length < 470; k++) {
    const x = -538 + (wurf() - .5) * 38, z = 577 + (wurf() - .5) * 32, b = buckel(x, z), w = wurf();
    if (!frei(x, z) || aus.some(h => Math.hypot(h.x - x, h.z - z) < (h.art === 'segge' ? .52 : .34))) continue;
    // Gleiche Arten stehen in Gruppen; das Rauschen gibt ihre Herde vor.
    const herd = wertrauschen(x * .22, z * .22, 77), saum = nassrand(x, z) || [[.45, 0], [-.45, 0], [0, .45], [0, -.45]].some(([a, c]) => torfboden(x + a, z + c) > .2),
      art: Horstart = herd > .60 && b < .012 ? 'wollgras' : saum && wertrauschen(x * .5, z * .5, 19) > .28 ? (wurf() < .45 ? 'duerr' : 'segge') : herd < .36 && b > -.004 ? 'heide' : wurf() < .3 ? 'segge' : 'pfeifengras';
    // Pfeifengras säumt vor allem Weg und Platz; in der Narbe steht es lockerer.
    if (w > (saum ? 1 : art === 'wollgras' ? .30 : .16)) continue;
    aus.push({ x, z, art, mass: (art === 'pfeifengras' ? .8 : .78) + .5 * wurf(), dreh: wurf() * 6.283 });
  }
  // Niedrige Büschel auf dem Mittelstreifen und an den Kanten der Spur; dort streift der Wagen darüber, höher werden sie nicht.
  for (let k = 0, n = 0; k < 6000 && n < 130; k++) {
    const x = -538 + (wurf() - .5) * 34, z = 577 + (wurf() - .5) * 30, [v] = radspur(x, z), a = Math.abs(v);
    if (!(a < .30 || a > 1.12 && a < 1.45) || torfboden(x, z) > .5 || wasserAn(nass, x, z).tiefe > -.03 || wertrauschen(x * .8, z * .8, 23) < .38 || aus.some(h => Math.hypot(h.x - x, h.z - z) < .2)) continue;
    n++; aus.push({ x, z, art: wurf() < .8 ? 'segge' : 'pfeifengras', mass: .22 + .24 * wurf(), dreh: wurf() * 6.283 });
  }
  return aus;
}
/** Junge Moorbirken (Modell 4,5 m) und Latschen; als Welt-Props gezeichnet, damit Wind, Fernstufe und Hindernis stimmen. */
export const GEHOELZ: readonly { art: 'laubbaum' | 'busch'; variante: number; x: number; z: number; mass: number; dreh: number }[] = [
  { art: 'laubbaum', variante: 6, x: -533.9, z: 573.4, mass: .74, dreh: .7 }, { art: 'laubbaum', variante: 6, x: -548.6, z: 570.6, mass: .82, dreh: 2.4 },
  { art: 'laubbaum', variante: 6, x: -549.7, z: 571.9, mass: .60, dreh: 4.1 }, { art: 'laubbaum', variante: 6, x: -524.6, z: 577.4, mass: .55, dreh: 5.2 },
  { art: 'laubbaum', variante: 6, x: -527.2, z: 556.2, mass: .78, dreh: 1.6 },
  { art: 'busch', variante: 16, x: -546.6, z: 566.8, mass: 1, dreh: .4 }, { art: 'busch', variante: 17, x: -551.6, z: 566.4, mass: .9, dreh: 2.2 }, { art: 'busch', variante: 16, x: -544.9, z: 565.2, mass: .9, dreh: 3.6 },
  { art: 'busch', variante: 16, x: -531.4, z: 569.0, mass: .95, dreh: 5.1 }, { art: 'busch', variante: 15, x: -529.6, z: 567.2, mass: 1, dreh: 1.1 },
];
/** Stellt das Gehölz auf und räumt Sträucher und Farn von Weg, Vorplatz und Torfstapeln. */
export function mitMoorgehoelz(props: PropInstanz[], hoehe: (x: number, z: number) => number): PropInstanz[] {
  const bleibt = props.filter(p => {
    const [x, , z] = p.position; if (Math.hypot(x + 538, z - 577) > 24) return true;
    const [s, t] = inTorwand(x, z); return torfboden(x, z) < .15 && !(t > -.2 && t < 4.5 && s > -2.5 && s < TORWAND.lang + .4);
  });
  return [...bleibt, ...GEHOELZ.map((g): PropInstanz => ({ art: g.art, variante: g.variante, position: [g.x, hoehe(g.x, g.z), g.z], drehung: g.dreh, skalierung: g.mass }))];
}
/** Das junge Gehölz wirft noch keine Laubdecke. */
export const istMoorgehoelz = (p: PropInstanz): boolean => GEHOELZ.some(g => g.x === p.position[0] && g.z === p.position[2]);
/** Hindernisse der Torfstapel und der Bank, `[x, z, r]`. */
export const TORFKREISE: readonly (readonly [number, number, number])[] = aktiv ? [...TORFLAGEN.flatMap(l => {
  const n = Math.round((l.s1 - l.s0) / .6); return Array.from({ length: n }, (_, i) => [...vorTor(l.s0 + (i + .5) * (l.s1 - l.s0) / n, (l.t0 + l.t1) / 2), .42] as const);
}), ...[.8, 1.6].map(s => [...vorGiebel(s, SITZBANK.t), .22] as const)] : [];

/** Abendlicht am Ort: volle Wirkung bis 38 m um den Stadel, aus bei 90 m; im Tageslauf von .765 bis .86. */
export const abendstunde = (zeit: number): number => stufe(.755, .79, zeit) * (1 - stufe(.83, .87, zeit));
export const abendnaehe = (x: number, z: number): number => 1 - stufe(38, 90, Math.hypot(x - STADEL.x, z - STADEL.z));
/** Die Laterne brennt von der Dämmerung bis zum Morgen. */
export const laterneBrennt = (zeit: number): number => Math.max(stufe(.745, .775, zeit), 1 - stufe(.22, .26, zeit));
/** Bodennebel aus Ausstrahlung: ab der Dämmerung, am Morgen löst ihn die Sonne auf. */
export const nebelstunde = (zeit: number): number => Math.max(stufe(.76, .80, zeit), 1 - stufe(.27, .33, zeit));
