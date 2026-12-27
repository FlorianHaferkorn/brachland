/** Netze des Torfstadels (D1430): Bretterwände mit Fugen, Tor, Legschindeldach, Torfsoden, Laterne, Torfboden mit Pfützen, Horste. */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import * as THREE from 'three';
import type { Spurauflage } from '../spiel/fussspuren.js';
import type { Hausmass } from './hausaufnahme.js';
import { imRahmen, mal, Netzbau, ton, type P3, type Rahmen, type Ton } from './netzbau.js';
import { dachmoos, type Dachstelle } from './dachbewuchs.js';
import { DIELE, FRISCHTORF, GEHOELZ, KERBEN, LATERNE, SITZBANK, TOR, TORFLAGEN, TORWAND, WERKZEUG, radspur, torfboden, vorGiebel, vorTor, wasserAn, wulst, type Horstart, type Pfuetze } from './torfstadel.js';
import { mulberry, wertrauschen } from './wandschaden.js';

type Hoehe = (x: number, z: number) => number;
type Wurf = () => number;
const mische = (a: Ton, b: Ton, f: number): Ton => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const klemme = (v: number) => Math.min(1, Math.max(0, v));

const FLAECHEN = [[4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3], [5, 1, 2, 6], [7, 6, 2, 3], [0, 1, 5, 4]] as const;
const SEITEN = 'vhlrou';
/** Sechsflächner aus acht Ecken (erst hinten, dann vorn, je unten links, unten rechts, oben rechts, oben links). Die Faser läuft längs. */
export function klotz(n: Netzbau, e: readonly P3[], farbe: Ton | readonly Ton[], saat: number, seiten = SEITEN, moos?: (i: number) => number, flanke = 1) {
  const einzeln = typeof farbe[0] === 'number', mitte = [0, 1, 2].map(k => e.reduce((s, p) => s + p[k], 0) / 8), su = saat * 7.31 % 1, sv = saat * 3.77 % 1;
  FLAECHEN.forEach((f, i) => {
    if (!seiten.includes(SEITEN[i])) return;
    const [a, b, c, d] = f.map(q => e[q]), u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...m) || 1;
    if (m[0] * (a[0] + c[0] - 2 * mitte[0]) + m[1] * (a[1] + c[1] - 2 * mitte[1]) + m[2] * (a[2] + c[2] - 2 * mitte[2]) < 0) m = m.map(q => -q);
    const breit = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hoch = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const uv = breit > hoch ? [[su, sv], [su, sv + breit], [su + hoch, sv + breit], [su + hoch, sv]] as const : [[su, sv], [su + breit, sv], [su + breit, sv + hoch], [su, sv + hoch]] as const;
    n.viereck([a, b, c, d], [m[0] / l, m[1] / l, m[2] / l], uv, einzeln ? farbe as Ton : f.map(q => mal((farbe as readonly Ton[])[q], i === 2 || i === 3 ? flanke : 1)), undefined, moos ? f.map(q => [moos(q)]) : [[0], [0], [0], [0]]);
  });
}

const GRAU = ton('#8f8b82'), BRAUN = ton('#6d5a45'), NASS = ton('#3c382f'), GRUEN = ton('#4c5136'), INNEN: Ton = [.006, .005, .004];
export const DACH = { neigung: 10 * Math.PI / 180, trauf: 2.13, ortgang: .55, ueber: .48 };

export const HAKENHOEHE = .205;
export interface Torfstadelnetze { korb?: THREE.BufferGeometry; holz: THREE.BufferGeometry; torf: THREE.BufferGeometry; eisen: THREE.BufferGeometry; glas: THREE.BufferGeometry; schatten: THREE.BufferGeometry;
  /** Erst nach der Heilung zu sehen: frische Soden und eine neue Kerbe. */ frisch: THREE.BufferGeometry }

export function baueTorfstadel(m: Pick<Hausmass, 'umriss'>, hoehe: Hoehe, saat = 1430): { netze: Torfstadelnetze; dach: Dachstelle[] } {
  const holz = new Netzbau(), torf = new Netzbau(), eisen = new Netzbau(), glas = new Netzbau(), schatten = new Netzbau(), frisch = new Netzbau(), dach: Dachstelle[] = [], wurf = mulberry(saat), steig = Math.tan(DACH.neigung);
  const waende = m.umriss.slice(0, -1).map((p, i) => {
    const q = m.umriss[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], lang = Math.hypot(dx, dz), r: Rahmen = { x: q[0], y: DIELE, z: q[1], nx: dz / lang, nz: -dx / lang };
    return { r, lang };
  });
  const tief = Math.min(...waende.map(w => w.lang)), first = DACH.trauf + steig * tief / 2;
  for (const { r, lang } of waende) {
    const giebel = lang < 5, tor = !giebel && r.nx < 0, oben = (s: number) => DACH.trauf + (giebel ? steig * (lang / 2 - Math.abs(s - lang / 2)) : 0);
    const grund = (s: number) => { const [x, , z] = imRahmen(r, s, 0, .05); return hoehe(x, z) - DIELE; };
    // Dunkler Raum 5 cm hinter den Brettern: In den Fugen steht Schatten.
    const mitte = lang / 2, innen = (s: number, y: number) => imRahmen(r, s, y, -.06);
    for (const [a, b] of [[0, mitte], [mitte, lang]]) holz.viereck([innen(a, -.3), innen(b, -.3), innen(b, oben(b)), innen(a, oben(a))], [r.nx, 0, r.nz], [[0, 0], [0, 0], [0, 0], [0, 0]], INNEN, undefined, [[0], [0], [0], [0]]);
    // Schwelle auf Feldsteinen.
    for (let s = 0; s < lang - .05; s += 1.74) {
      const e = Math.min(lang, s + 1.74), g = Math.min(grund(s), grund(e));
      klotz(holz, [[s, g + .02, -.05], [e, g + .02, -.05], [e, .05, -.05], [s, .05, -.05], [s, g + .02, .045], [e, g + .02, .045], [e, .05, .045], [s, .05, .045]].map(p => imRahmen(r, p[0], p[1], p[2])), mal(NASS, .8), s + r.x, 'vlro');
      const k = s + .35 + wurf(), w = .16 + .1 * wurf(), h = grund(k);
      if (!(tor && Math.abs(k - TOR.s) < .8)) klotz(torf, [[k - w, h - .1, -.05], [k + w, h - .1, -.05], [k + w * .8, h + .10, -.05], [k - w * .8, h + .10, -.05], [k - w * 1.1, h - .1, .13], [k + w, h - .1, .15], [k + w * .7, h + .07, .10], [k - w * .8, h + .08, .09]].map(p => imRahmen(r, p[0], p[1], p[2])), ton('#77736a'), k);
    }
    for (let s = -.012; s < lang - .02;) {
      const alt = wurf(), breit = Math.min(.12 + .11 * wurf(), lang + .012 - s), fuge = wurf() < .10 ? .022 + .022 * wurf() : .004 + .009 * wurf(), x0 = s, x1 = s + breit - fuge; s += breit;
      const am = (x0 + x1) / 2, imTor = tor && x1 > TOR.s - TOR.breite / 2 && x0 < TOR.s + TOR.breite / 2;
      const l = tor ? Math.min(x1, Math.max(x0, x0 < TOR.s ? x0 : TOR.s + TOR.breite / 2)) : x0, q = tor && x0 < TOR.s - TOR.breite / 2 && x1 > TOR.s - TOR.breite / 2 ? TOR.s - TOR.breite / 2 : x1;
      const unten = imTor && l === x0 && q === x1 || imTor && q - l < .05 ? TOR.hoch + .02 : .02 + (wurf() < .22 ? .05 + .15 * wurf() : .055 * wurf());
      const hoch0 = oben(l), hoch1 = oben(q), z = .012 * wurf(), schief = (wurf() - .5) * .022, dick = .024, bauch = .026 * (wurf() - .35), los = wurf() < .12 ? .03 * wurf() : 0;
      // Unter der Traufe bleibt das Holz braun, im Wetter vergraut es, unten zieht Nässe hoch und Algen setzen an.
      const t0 = mal(mische(GRAU, BRAUN, .15 + .35 * alt), .74 + .46 * wurf()), nass = .35 + .5 * wurf(), reihen = [unten, unten + .28, unten + .75, 1.55, 0];
      const farbe = (y: number): Ton => { const n = klemme(1 - (y - .05) / (.35 + .4 * nass)), d = klemme((y - (giebel ? 1.75 : 1.35)) / .7), spritz = klemme(1 - (y - .02) / (.22 + .3 * nass)); return mal(mische(mische(t0, mische(NASS, GRUEN, .5 * nass), .85 * n), mal(BRAUN, .8), .55 * d), 1 - .5 * spritz); };
      const stufen = unten > 1.5 ? [unten, 0] : reihen;
      for (let k = 0; k + 1 < stufen.length; k++) {
        const letzte = k + 2 === stufen.length, ya = stufen[k], yb0 = letzte ? hoch0 : stufen[k + 1], yb1 = letzte ? hoch1 : stufen[k + 1], v = (y: number) => schief * (y - 1), w = (y: number) => bauch * Math.sin(Math.min(1, y / 2.1) * 3.1416) + los * Math.max(0, 1 - y / .9);
        const P = (x: number, y: number, zz: number) => imRahmen(r, x + v(y), y, zz + w(y)), fa = farbe(ya), fb = farbe(yb0);
        klotz(holz, [P(l, ya, z), P(q, ya, z), P(q, yb1, z), P(l, yb0, z), P(l, ya, z + dick), P(q, ya, z + dick), P(q, yb1, z + dick), P(l, yb0, z + dick)], [fa, fa, fb, fb, fa, fa, fb, fb], am * 3.1 + r.x, k ? 'vlr' : 'vlru',
          i => ([0, 1, 4, 5].includes(i) ? klemme(1 - (ya - .05) / .4) : klemme(1 - (yb0 - .05) / .4)) * nass * .8, .3); // Das Nachbarbrett verdeckt die Flanke.
      }
    }
    // Eckbretter decken den Stoß der Wände.
    for (const [a, b] of [[-.035, .085], [lang - .085, lang + .035]]) klotz(holz, [[a, .02, .01], [b, .02, .01], [b, oben(Math.max(0, a)), .01], [a, oben(Math.max(0, a)), .01], [a, .02, .045], [b, .02, .045], [b, oben(Math.max(0, a)), .045], [a, oben(Math.max(0, a)), .045]].map(p => imRahmen(r, p[0], p[1], p[2])), mal(mische(GRAU, BRAUN, .4), .8), a + r.z, 'vlr', i => i % 4 < 2 ? .5 : 0);
    schatten.viereck([[.2, -.3], [lang - .2, -.3], [lang - .2, oben(lang)], [.2, oben(0)]].map(([s, y]) => imRahmen(r, s, y, -.22)), [r.nx, 0, r.nz], [[0, 0], [0, 0], [0, 0], [0, 0]], INNEN);
  }

  // Tor: fünf Bretter, zwei Querriegel, Strebe von der unteren Bandseite nach oben, Langbänder und Ring.
  const T: Rahmen = { x: TORWAND.x, y: DIELE, z: TORWAND.z, nx: TORWAND.nx, nz: TORWAND.nz }, kiste = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: Ton, s: number, netz = holz, seiten = 'vlrou') =>
    klotz(netz, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(p => imRahmen(T, p[0], p[1], p[2])), t, s, seiten);
  const tl = TOR.s - TOR.breite / 2, tr = TOR.s + TOR.breite / 2;
  for (let i = 0; i < 6; i++) { const b = TOR.breite / 6; kiste(tl + i * b + .004, tl + (i + 1) * b - .004, .05 + .02 * wurf(), TOR.hoch - .01, .02 + .004 * wurf(), .046, mal(mische(GRAU, BRAUN, .45), .72 + .35 * wurf()), i + .3); }
  const riegel = mal(mische(GRAU, BRAUN, .55), .95);
  for (const y of [.34, 1.48]) kiste(tl + .03, tr - .03, y, y + .13, .046, .074, mal(riegel, .9 + .2 * wurf()), y);
  { const a = tl + .08, b = tr - .20, d = .14, P = (x: number, y: number, z: number) => imRahmen(T, x, y, z), e = (z: number) => [P(a, .47, z), P(a + d, .47, z), P(b + d, 1.48, z), P(b, 1.48, z)]; klotz(holz, [...e(.046), ...e(.072)], riegel, 9.2, 'vlr'); }
  for (const x of [tl - .10, tr + .01]) kiste(x, x + .09, .03, TOR.hoch + .1, .03, .066, mal(riegel, .85), x);
  kiste(tl - .16, tr + .16, TOR.hoch + .01, TOR.hoch + .12, .03, .072, mal(riegel, .9), 4.4);
  const rost = ton('#4a352a'), stahl = ton('#33302d');
  for (const y of [.385, 1.525]) kiste(tl - .06, tl + .52, y, y + .04, .074, .080, rost, y, eisen);
  eisen.rohr(Array.from({ length: 9 }, (_, i) => imRahmen(T, tr - .10 + .045 * Math.sin(i / 8 * 6.283), .98 + .045 * Math.cos(i / 8 * 6.283), .056 + .012 * (i % 8 ? 1 : 0))), .006, 5, rost);

  // Dach: zwei Flächen aus Legschindeln, je drei Lagen; Sparrenköpfe unter der Traufe, Windbretter am Ortgang.
  const c = Math.cos(DACH.neigung), si = Math.sin(DACH.neigung), lauf = (tief / 2 + DACH.ueber) / c;
  for (const { r, lang } of waende.filter(w => w.lang > 5)) {
    const P = (x: number, u: number, o: number): P3 => imRahmen(r, x, first + .06 - u * si + o * c, -tief / 2 + u * c + o * si), norden = r.nx > 0;
    const x0 = -DACH.ortgang, x1 = lang + DACH.ortgang;
    schatten.viereck([P(x0, 0, -.16), P(x1, 0, -.16), P(x1, lauf, -.16), P(x0, lauf, -.16)], [r.nx * si, c, r.nz * si], [[0, 0], [0, 0], [0, 0], [0, 0]], INNEN);
    klotz(holz, [P(x0, 0, -.03), P(x1, 0, -.03), P(x1, 0, 0), P(x0, 0, 0), P(x0, lauf - .03, -.03), P(x1, lauf - .03, -.03), P(x1, lauf - .03, 0), P(x0, lauf - .03, 0)], mal(BRAUN, .45), 2, 'vlru');
    for (let x = .06; x < lang; x += .85) klotz(holz, [P(x, .4, -.13), P(x + .08, .4, -.13), P(x + .08, .4, -.03), P(x, .4, -.03), P(x, lauf - .07, -.13), P(x + .08, lauf - .07, -.13), P(x + .08, lauf - .07, -.03), P(x, lauf - .07, -.03)], mal(BRAUN, .7), x, 'vlru');
    for (let k = 0; k * .29 < lauf - .06; k++) for (let x = x0 - .02 * wurf(); x < x1 - .03;) {
      const b = Math.min(.10 + .15 * wurf(), x1 + .02 - x), u1 = lauf + .035 - k * .29 + (wurf() - .5) * .045, u0 = Math.max(.0, u1 - .60), xa = x + .003, xb = x + b - .003, hebt = wurf() < .08 ? .018 * wurf() : 0, am = x; x += b;
      if (u1 - u0 < .12) continue;
      const lage = (a: number, bb: number) => wertrauschen((r.x + a) * 1.1, (r.z + bb) * 1.1, 71), feld = lage(am, u1) * .75 + .25 * wurf(), alt = .68 + .55 * wurf();
      const t = mal(mische(ton('#7d7a72'), ton('#5d5042'), wurf() * .7), alt), dunkel = mal(t, .55), mitte = P(am, u1, 0),
        // Unter überhängenden Kronen tropft es nach, Laub bleibt liegen.
        baum = Math.max(0, ...GEHOELZ.map(g => g.art === 'laubbaum' ? klemme(1.6 - Math.hypot(g.x - mitte[0], g.z - mitte[2]) / (2.4 * g.mass)) : 0)),
        ms = dachmoos({ feld, norden: norden ? 1 : 0, traufe: klemme((u1 - lauf + .7) / .7), first: klemme(1 - u1 / .7), baum });
      klotz(holz, [P(xa, u0, .012), P(xb, u0, .012), P(xb, u0, .030), P(xa, u0, .030), P(xa, u1, .034 + hebt), P(xb, u1, .034 + hebt), P(xb, u1, .058 + hebt), P(xa, u1, .058 + hebt)], [t, t, t, t, dunkel, dunkel, t, t], am * 1.7 + k, 'vlro', i => ms * (i > 3 ? 1 : .75));
      { const a = P(xa, u1, .058 + hebt), h = P(xa, Math.max(u1 - .27, .17), .046), b = P(xb, u1, .058 + hebt); if (u1 > .24) dach.push({ ort: a, quer: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], hoch: [h[0] - a[0], h[1] - a[1], h[2] - a[2]], n: [r.nx * si, c, r.nz * si], moos: ms }); }
    }
    for (const x of [x0 - .02, x1 - .005]) klotz(holz, [P(x, 0, -.13), P(x + .025, 0, -.13), P(x + .025, 0, .05), P(x, 0, .05), P(x, lauf + .02, -.13), P(x + .025, lauf + .02, -.13), P(x + .025, lauf + .02, .05), P(x, lauf + .02, .05)], mal(mische(GRAU, BRAUN, .35), .8), x, 'vlro', () => .25);
    // Firstbrett.
    klotz(holz, [P(x0, -.005, .05), P(x1, -.005, .05), P(x1, -.005, .078), P(x0, -.005, .078), P(x0, .17, .058), P(x1, .17, .058), P(x1, .17, .084), P(x0, .17, .084)], mal(GRAU, .72), 5, 'vlro', () => .55);
  }

  // Torfsoden: gestochen etwa 30 × 14 × 12 cm, beim Trocknen geschrumpft, verzogen, an den Kanten ausgebrochen.
  for (const l of TORFLAGEN) {
    const boden = Math.max(...[l.s0, l.s1].flatMap(s => [l.t0, l.t1].map(t => { const [x, z] = vorTor(s, t); return hoehe(x, z); }))) - DIELE + (l.rost ? .09 : .03);
    if (l.rost) for (const t of [l.t0 + .15, l.t1 - .15]) eisenlos(holz, T, l.s0 - .08, l.s1 + .08, boden - .13, boden, t - .05, t + .05, mal(NASS, 1.2));
    for (let k = 0; k < l.lagen; k++) {
      const quer = k % 2 === 1, sl = quer ? .30 : .145, tw = quer ? .145 : .30, ein = k * .022, a0 = l.s0 + ein, a1 = l.s1 - ein, h = .108;
      for (let s = a0; s < a1 - sl * .6; s += sl + .008) for (let t = l.t0; t < l.t1 - tw * .6; t += tw + .008) {
        // Oben fehlen schon ein paar: Es wird davon geheizt.
        if (k >= l.lagen - 2 && wertrauschen(s * 1.6, t * 1.6 + k * .4, 13) > (k === l.lagen - 1 ? .45 : .72)) continue;
        const j = () => (wurf() - .5) * .022, y = boden + k * h, e = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, b, d]) => imRahmen(T, s + a * sl + j(), y + b * (h + .004) + j() * .6, t + d * tw + j()));
        const f = mal(mische(ton('#40342a'), ton('#2a231d'), wurf()), .75 + .5 * wurf()); klotz(torf, e, e.map((_, i) => mal(f, i % 4 > 1 ? 1.12 : .78)), s * 5 + t * 3 + k, 'vhlro');
      }
    }
  }
  { const [x, z] = vorTor(1.95, 1.2), y = hoehe(x, z) - DIELE; klotz(torf, [[1.82, y - .02, 1.05], [2.10, y - .02, 1.12], [2.09, y + .10, 1.12], [1.81, y + .09, 1.06], [1.79, y - .02, 1.20], [2.06, y - .02, 1.27], [2.05, y + .09, 1.26], [1.78, y + .10, 1.20]].map(p => imRahmen(T, p[0], p[1], p[2])), ton('#3d2d20'), 3); }

  werkplatz(holz, eisen, frisch, T, hoehe, wurf);

  // Laterne am Haken: Fuß mit Tank, Glas, Haube, Drahtkorb.
  const L = (x: number, y: number, z: number) => imRahmen(T, LATERNE.s + x, LATERNE.y + y, LATERNE.t + z), kreis = (y: number, rr: number) => Array.from({ length: 13 }, (_, i) => L(rr * Math.cos(i / 12 * 6.283), y, rr * Math.sin(i / 12 * 6.283)));
  klotz(holz, [[-.035, .24, -.32], [.035, .24, -.32], [.035, .31, -.32], [-.035, .31, -.32], [-.035, .24, .05], [.035, .24, .05], [.035, .31, .05], [-.035, .31, .05]].map(p => L(p[0], p[1], p[2])), mal(BRAUN, .9), 6);
  klotz(holz, [[-.03, .0, -.32], [.03, .0, -.32], [.03, .08, -.32], [-.03, .08, -.32], [-.03, .20, -.10], [.03, .20, -.10], [.03, .25, -.06], [-.03, .25, -.06]].map(p => L(p[0], p[1], p[2])), mal(BRAUN, .8), 7);
  eisen.rohr([L(0, .24, 0), L(0, HAKENHOEHE, 0)], .005, 5, stahl);
  const korb = PHYSIK_AKTIV ? new Netzbau() : eisen;
  korb.rohr(Array.from({ length: 11 }, (_, i) => L(.075 * Math.cos(i / 10 * 3.1416), .115 + .09 * Math.sin(i / 10 * 3.1416), 0)), .003, 4, stahl);
  korb.rohr([L(0, -.17, 0), L(0, -.155, 0), L(0, -.11, 0), L(0, -.095, 0), L(0, -.075, 0)], [.070, .078, .076, .05, .042], 12, stahl, true);
  korb.rohr([L(0, .072, 0), L(0, .085, 0), L(0, .105, 0), L(0, .125, 0), L(0, .14, 0)], [.045, .062, .05, .028, .026], 12, stahl, true);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + .5, X = Math.cos(a), Z = Math.sin(a); korb.rohr([L(.068 * X, -.10, .068 * Z), L(.072 * X, 0, .072 * Z), L(.060 * X, .085, .060 * Z)], .0028, 4, stahl); }
  for (const y of [-.03, .03]) korb.rohr(kreis(y, .071), .0022, 4, stahl);
  glas.rohr([L(0, -.075, 0), L(0, -.04, 0), L(0, 0, 0), L(0, .04, 0), L(0, .075, 0)], [.040, .052, .056, .050, .038], 12, (_i, k) => [k, 0, 0]);

  return { netze: { ...(korb !== eisen && { korb: korb.geometrie() }), holz: holz.geometrie(['moos', 1]), torf: torf.geometrie(['moos', 1]), eisen: eisen.geometrie(), glas: glas.geometrie(), schatten: schatten.geometrie(), frisch: frisch.geometrie(['moos', 1]) }, dach };
}

/** Woran man sieht, dass hier jemand arbeitet (D1435): Bank, Stecheisen, Schaufel, Kerben je Fuhre und frisch gestochener Torf. */
function werkplatz(holz: Netzbau, eisen: Netzbau, frisch: Netzbau, T: Rahmen, hoehe: Hoehe, wurf: Wurf) {
  const stiel = mal(mische(GRAU, BRAUN, .8), .62), blatt = ton('#4b4541'), leer = () => [[0], [0], [0], [0]];
  // Rohre tragen kein Moos, das Netz verlangt den Wert trotzdem.
  const rund = (...a: Parameters<Netzbau['rohr']>) => { holz.rohr(...a); while (holz.mehr.length < holz.ort.length / 3) holz.mehr.push(0); };
  // Bank: Brett von 4 cm auf zwei Fichtenklötzen, waagerecht ausgerichtet; die Klötze reichen bis in den Boden.
  const [gx, gz] = vorGiebel(0, 0), G: Rahmen = { x: gx, y: DIELE, z: gz, nx: TORWAND.ax, nz: TORWAND.az }, b = SITZBANK, grund = (s: number) => { const [x, z] = vorGiebel(s, b.t); return hoehe(x, z) - DIELE; };
  const sitz = Math.max(grund(b.s0), grund(b.s1)) + b.hoch;
  for (const s of [b.s0 + .24, b.s1 - .26]) rund([imRahmen(G, s, grund(s) - .06, b.t), imRahmen(G, s, sitz - .04, b.t)], .125 + .015 * wurf(), 11, (i: number) => mal(BRAUN, i ? .75 : .5), true);
  { const e = (z: number, y: number) => [[b.s0, y, z], [b.s1, y, z]] as const, h = b.t - b.breit / 2, v = b.t + b.breit / 2, [a, c] = e(h, sitz - .04), [d, f] = e(v, sitz - .04), hebe = (p: readonly number[]) => [p[0], sitz, p[2]] as const;
    klotz(holz, [a, c, hebe(c), hebe(a), d, f, hebe(f), hebe(d)].map(p => imRahmen(G, p[0], p[1], p[2])), mal(mische(GRAU, BRAUN, .25), 1.05), 3.3, SEITEN, () => .10); }
  // Stiele lehnen: Fuß 34 cm vor der Wand, oben liegen sie an den Brettern an.
  const lehne = (s: number, lang: number) => { const [x, z] = vorTor(s, .34), y0 = hoehe(x, z) - DIELE, y = Math.sqrt(lang * lang - .28 * .28); return (l: number, quer = 0, vor = 0): P3 => imRahmen(T, s + quer, y0 + y * l / lang - vor * .2, .34 - .28 * l / lang + vor); };
  { // Stecheisen: schmales Blatt mit Flügel im rechten Winkel, so löst ein Stich zwei Seiten der Sode.
    const P = lehne(WERKZEUG.eisen, 1.42); rund([P(.36), P(.9), P(1.38)], .015, 7, stiel); rund([P(1.385, -.075), P(1.385, .075)], .014, 7, stiel, true);
    eisen.rohr([P(.26), P(.40)], [.012, .019], 7, blatt);
    klotz(eisen, [P(.0, -.06, -.002), P(.0, .06, -.002), P(.30, .06, -.002), P(.30, -.06, -.002), P(.0, -.06, .002), P(.0, .06, .002), P(.30, .06, .002), P(.30, -.06, .002)], blatt, 1);
    klotz(eisen, [P(.0, .056), P(.0, .060), P(.20, .060), P(.20, .056), P(.0, .056, .11), P(.0, .060, .11), P(.20, .060, .09), P(.20, .056, .09)], blatt, 2); }
  { const P = lehne(WERKZEUG.schaufel, 1.36); rund([P(.32), P(.8), P(1.33)], .016, 7, mal(stiel, .85), true); eisen.rohr([P(.22), P(.38)], [.012, .020], 7, blatt);
    klotz(eisen, [P(.0, -.09, .004), P(.0, .09, .004), P(.27, .115, -.002), P(.27, -.115, -.002), P(.0, -.09, .008), P(.0, .09, .008), P(.27, .115, .002), P(.27, -.115, .002)], mal(blatt, .8), 3); }
  // Kerben: dunkler Schnitt, daneben helles Holz. Vier stehen, die fünfte geht quer.
  const kerbe = (n: Netzbau, i: number, hell: number) => {
    const g = Math.floor(i / 5), k = i % 5, x0 = KERBEN.s + (g % 3) * .20, y0 = KERBEN.y - Math.floor(g / 3) * .115, j = (wurf() - .5) * .006;
    const [a, u, c, o] = k < 4 ? [x0 + k * .030 + j, y0, x0 + k * .030 - j, y0 + .062 + j] : [x0 - .016, y0 + .012, x0 + .106, y0 + .052];
    for (const [v, t] of [[0, mal(NASS, .35)], [.004, mal(ton('#b39a72'), hell)]] as const) { const q = k < 4 ? [v, 0] : [0, v]; n.viereck(([[a, u], [a + (k < 4 ? .005 : 0), u + (k < 4 ? 0 : .005)], [c + (k < 4 ? .005 : 0), o + (k < 4 ? 0 : .005)], [c, o]] as const).map(([x, y]) => imRahmen(T, x + q[0], y + q[1], .0385 + v * .1)), [T.nx, 0, T.nz], [[0, 0], [.01, 0], [.01, .06], [0, .06]], t, undefined, leer()); }
  };
  for (let i = 0; i < KERBEN.zahl; i++) kerbe(holz, i, .62);
  kerbe(frisch, KERBEN.zahl, 1.25);
  // Frische Soden sind schwarz, nass und noch ungeschrumpft; jede zweite Lage liegt quer, mit Luft dazwischen.
  const f = FRISCHTORF, boden = Math.max(...[f.s0, f.s1].map(s => { const [x, z] = vorTor(s, f.t1); return hoehe(x, z) - DIELE; })) - .01;
  for (let k = 0; k < f.lagen; k++) { const quer = k % 2 === 1, sl = quer ? .32 : .15, tw = quer ? .15 : .32, ein = k * .05;
    for (let s = f.s0 + ein; s < f.s1 - ein - sl * .7; s += sl + (quer ? .03 : .10)) for (let t = f.t0; t < f.t1 - tw * .7; t += tw + (quer ? .09 : .02)) {
      const j = () => (wurf() - .5) * .018, y = boden + k * .128, t0 = mal(mische(ton('#231a13'), ton('#17110d'), wurf()), .9 + .3 * wurf());
      const e = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, c, d]) => imRahmen(T, s + a * sl + j(), y + c * .130 + j() * .3, t + d * tw + j()));
      klotz(frisch, e, e.map((_, i) => mal(t0, i % 4 > 1 ? 1.2 : .8)), s * 5 + t * 3 + k, 'vhlro');
    } }
}
function eisenlos(n: Netzbau, r: Rahmen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: Ton) {
  klotz(n, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(p => imRahmen(r, p[0], p[1], p[2])), t, x0, 'vlrou');
}

/** Blanker Torf als dünne Decke über dem Gelände; Pfützen liegen waagerecht auf ihrem Pegel. `erde`: Deckung und Wassertiefe in Metern, `spur`: quer und längs zum Weg, Radspur. */
export function baueTorfboden(hoehe: Hoehe, pfuetzen: readonly Pfuetze[], spuren?: { probe?: Spurauflage }): THREE.BufferGeometry {
  const schritt = .125, x0 = -558, z0 = 561, na = 312, nb = 264, w = na + 1, deckung = new Float32Array(w * (nb + 1)), tief = new Float32Array(w * (nb + 1)), hoch = new Float32Array(w * (nb + 1));
  for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
    const x = x0 + i * schritt, z = z0 + j * schritt, k = j * w + i, { tiefe, pegel } = wasserAn(pfuetzen, x, z);
    const v = Math.abs(radspur(x, z)[0]), am = klemme((27 - Math.hypot(x + 538, z - 577)) / 7);
    // Neben und zwischen den Spuren liegt dünn bewachsener Moorboden; ohne ihn schien hier der Kies des allgemeinen Feldwegs durch.
    deckung[k] = Math.max(torfboden(x, z), .66 * klemme((1.62 - v) / .35) * am, klemme((.075 + tiefe) / .045)); tief[k] = Math.max(-.2, tiefe);
    // Das Band des Feldwegs liegt 1,5 cm über dem Gelände, die Decke muss darüber bleiben.
    // Über dem Wasser ist die Decke eben, am Ufer geht sie ohne Stufe in den Boden über.
    if (deckung[k] > .01) hoch[k] = tiefe > 0 ? pegel + .022 : Math.max(hoehe(x, z) + .024 + wulst(x, z) * Math.min(1, Math.max(0, -tiefe / .05)), tiefe > -.03 ? pegel + .022 : -1e9);
  }
  // D1450: Dasselbe Dreieck und dieselbe Pfütze wie im Netz. Nur für Spuren das Raster behalten.
  if (spuren) spuren.probe = (x, z) => {
    const u = (x - x0) / schritt, v = (z - z0) / schritt;
    if (u < 0 || v < 0 || u >= na || v >= nb) return;
    const i = Math.floor(u), j = Math.floor(v), a = j * w + i, b = a + w, c = a + 1, d = b + 1;
    const s = u - i, t = v - j;
    const lies = (h: Float32Array) => s + t <= 1 ? h[a]*(1-s-t) + h[b]*t + h[c]*s : h[d]*(s+t-1) + h[b]*(1-s) + h[c]*(1-t);
    if (lies(deckung) < .42) return; // mittlere Deckungsgrenze im Torfbodenmaterial
    const wasser = lies(tief);
    return { art: 'torf', y: lies(hoch), wasser, nass: klemme((wasser + .075) / .063) };
  };
  // Nur belegte Punkte kommen ins Netz.
  const nummer = new Int32Array(deckung.length).fill(-1), ort: number[] = [], uv: number[] = [], werte: number[] = [], spur: number[] = [], index: number[] = [];
  const punkt = (k: number) => {
    if (nummer[k] >= 0) return nummer[k];
    const x = x0 + k % w * schritt, z = z0 + Math.floor(k / w) * schritt;
    const y = hoch[k] || hoehe(x, z) + .024;
    if (spuren) hoch[k] = y;
    ort.push(x, y, z); uv.push(x / 3, z / 3); werte.push(deckung[k], tief[k]); spur.push(...radspur(x, z)); return nummer[k] = ort.length / 3 - 1;
  };
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const k = j * w + i, e = [k, k + w, k + 1, k + w + 1]; if (e.some(q => deckung[q] > .10)) { const [a, b, c, d] = e.map(punkt); index.push(a, b, c, c, b, d); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('erde', new THREE.Float32BufferAttribute(werte, 2)); g.setAttribute('spur', new THREE.Float32BufferAttribute(spur, 3));
  g.setIndex(index); g.computeVertexNormals(); return g;
}

/** Ein Horst: gebogene Halme aus je drei Abschnitten, beim Wollgras mit Fruchtschöpfen, bei der Heide kurze aufrechte Zweige. */
export function horstgeometrie(art: Horstart, saat: number): THREE.BufferGeometry {
  const wurf: Wurf = mulberry(saat), quer: number[] = [], ort: number[] = [], normale: number[] = [], farbe: number[] = [], index: number[] = [];
  const halm = (hoch: number, breit: number, neig: number, bogen: number, fuss: number, unten: Ton, oben: Ton, teile = 3): P3 => {
    const a = wurf() * 6.283, X = Math.cos(a), Z = Math.sin(a), q = a + 1.571 + (wurf() - .5), bx = Math.cos(q), bz = Math.sin(q), f0 = fuss * Math.sqrt(wurf()), b0 = ort.length / 3; let p: P3 = [0, 0, 0];
    for (let k = 0; k <= teile; k++) {
      const t = k / teile, aus = f0 + hoch * (neig * t + bogen * t * t), y = hoch * (t - .55 * bogen * t * t * t) * (neig > .8 ? .30 : 1), br = breit * (1 - .8 * t) / 2, f = mische(unten, oben, t); p = [X * aus, y, Z * aus];
      for (const s of [-1, 1]) { ort.push(p[0] + bx * br * s, p[1], p[2] + bz * br * s); normale.push(X * .4, .9, Z * .4); farbe.push(...f); quer.push(bx * s, bz * s, br); }
      if (k) { const b = b0 + 2 * k; index.push(b - 2, b - 1, b, b, b - 1, b + 1); }
    }
    return p;
  };
  const schopf = (p: P3, r: number) => {
    // Büschel aus Wollhaaren: kurze Strahlen rundum, die unteren hängen.
    const t = ton('#dedace');
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = .95 - 1.8 * (i + .5) / 16, q = Math.sqrt(Math.max(.05, 1 - y * y)), l = .95 + .35 * wurf(), n: P3 = [Math.cos(a) * q, y, Math.sin(a) * q], s = [-Math.sin(a), 0, Math.cos(a)], b = ort.length / 3; for (const [g, v] of [[.10, -.62], [.10, .62], [l, 0]]) { ort.push(p[0] + (n[0] * g + s[0] * v) * r, p[1] + (n[1] * g - (g > .5 ? .35 * g : 0)) * r, p[2] + (n[2] * g + s[2] * v) * r); normale.push(n[0] * .5, .7 + .3 * y, n[2] * .5); farbe.push(...mal(t, (y < 0 ? .5 : .8) * (g > .5 ? 1 : .8))); quer.push(0, 0, 1); } index.push(b, b + 1, b + 2); }
  };
  const gruen = ton('#5b6430'), stroh = ton('#9a8a55'), basis = ton('#57522f');
  if (art === 'pfeifengras') for (let i = 0; i < 120; i++) { const w = wurf(); halm(.45 + .45 * wurf(), .009 + .005 * wurf(), .12 + .34 * wurf(), .20 + .55 * wurf(), .09, basis, mische(gruen, stroh, w * w)); }
  else if (art === 'wollgras') {
    for (let i = 0; i < 46; i++) halm(.24 + .26 * wurf(), .007, .10 + .3 * wurf(), .2 + .3 * wurf(), .08, basis, mische(gruen, ton('#7a5a3a'), wurf() * .7));
    for (let i = 0; i < 8; i++) schopf(halm(.36 + .24 * wurf(), .004, .05 + .24 * wurf(), .04 + .12 * wurf(), .10, basis, mal(gruen, 1.1)), .016 + .009 * wurf());
  } else if (art === 'segge') {
    // Steifsegge und Pfeifengras am Weg: dichter Schopf, Blätter kniehoch, im Bogen überhängend, die äußeren schon strohig.
    for (let i = 0; i < 95; i++) { const w = wurf(), aussen = i % 3 === 0; halm(.42 + .34 * wurf(), .010 + .008 * wurf(), .06 + (aussen ? .55 : .28) * wurf(), .30 + .65 * wurf(), .10, mal(basis, .8), mische(gruen, stroh, aussen ? .45 + .55 * w : w * w * .8), 4); }
  } else if (art === 'duerr') {
    // Dürre Halme vom Vorjahr: dünn, bleich, viele geknickt oder umgelegt.
    for (let i = 0; i < 34; i++) { const liegt = wurf() < .2; halm(.40 + .40 * wurf(), .006 + .004 * wurf(), liegt ? .85 + .25 * wurf() : .05 + .35 * wurf(), liegt ? .05 : .10 + .35 * wurf(), .16, mal(stroh, .6), mal(mische(stroh, ton('#b8a67c'), wurf()), .95), 4); }
  } else for (let i = 0; i < 150; i++) { const w = wurf(); halm(.12 + .17 * wurf(), .010 + .010 * wurf(), .10 + .9 * wurf(), .06, .20, ton('#2c251d'), w < .30 ? mische(ton('#75606a'), ton('#6b5550'), wurf()) : mische(ton('#565634'), ton('#6a5240'), wurf()), 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setAttribute('quer', new THREE.Float32BufferAttribute(quer, 3)); g.setIndex(index); return g;
}
