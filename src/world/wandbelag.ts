/**
 * BRACHLAND: Wand- und Bodenbeläge mit echter Bruchkante (D1782). Stammstücke für alle Räume: Putz, Ölsockel, Kachelspiegel, Fliesenboden.
 *
 * Ein Belag ist eine Platte, der Stücke fehlen. Wo sie fehlt, sagt eine Funktion in Metern (`Fehlt`); daraus entsteht der Umriss, die
 * Vorderseite und rundum die Bruchkante bis auf den Untergrund. Die Schichten liegen so aufeinander wie an der Wand: Unterputz, Putz 12 mm,
 * Ölfarbe 2 mm (in Wahrheit unter 1 mm, verstärkt, damit man den Rand sieht). Kein three.js-Renderer nötig, alles aus dem Seed.
 *
 * Alle Teile stehen vor einer Wand bei z = 0 mit dem Raum bei +z, x nach rechts, y nach oben; `stelle` aus `hausrat.ts` setzt sie an ihren Platz.
 */
import * as THREE from 'three';
import { mulberry, wertrauschen } from './wandschaden.js';
import type { Stubenbau } from './stubenbau.js';

export type Rechteck = [x0: number, y0: number, x1: number, y1: number];
/** Größer 0: Belag vorhanden. Der Betrag ist der ungefähre Abstand zum Rand in m. */
export type Fehlt = (x: number, y: number) => number;
/** Ausgebrochene Stelle: Mitte, halbe Größe, Drehung in rad. */
export type Loch = readonly [x: number, y: number, breit: number, hoch: number, dreh?: number];

/** Unregelmäßige Ausbrüche. `rau`: Zacken als Anteil der Größe. `zugabe` weitet jedes Loch, damit die obere Schicht vor der unteren endet. */
export function loecher(liste: readonly Loch[], saat: number, { rau = .55, zugabe = 0 }: { rau?: number; zugabe?: number } = {}): Fehlt {
  // Eine Schadstelle ist nie ein Oval: zwei, drei Schollen nebeneinander, daneben einzelne kleine Abplatzer.
  const w = mulberry(saat * 131 + 7), voll: Loch[] = liste.flatMap(([x, y, b, h, d = 0]): Loch[] => {
    const c = Math.cos(d), s = Math.sin(d), lang = Math.max(b, h), bei = (u: number, v: number, f: number, g: number): Loch => [x + u * b * c - v * h * s, y + u * b * s + v * h * c, b * f, h * g, d + (w() - .5) * 1.1];
    return [bei(-.28 + .16 * w(), -.2 + .4 * w(), .62, .8), bei(.3 + .16 * w(), -.25 + .5 * w(), .55, .62), bei(.1 * w(), .45 * (w() - .5), .5, .95), ...Array.from({ length: lang > .06 ? 2 + Math.floor(w() * 3) : 1 }, (): Loch => { const a = w() * 6.283, k = .012 + .22 * lang * w(); return [x + (lang * .95 + .03) * Math.cos(a) * (.8 + .5 * w()), y + (lang * .95 + .03) * Math.sin(a) * (.8 + .5 * w()), k * (.6 + .5 * w()), k, w() * 3]; })];
  });
  const alle = voll.map(([x, y, b, h, d = 0], i) => ({ x, y, b, h, c: Math.cos(d), s: Math.sin(d), i, weit: Math.max(b, h) * 1.9 + zugabe }));
  return (px, py) => {
    let da = 1;
    for (const l of alle) {
      let dx = px - l.x, dy = py - l.y; if (Math.abs(dx) > l.weit || Math.abs(dy) > l.weit) continue;
      const k0 = Math.min(l.b, l.h) * 1.1; dx += k0 * (wertrauschen(px * 13 + saat, py * 13, 41) - .5); dy += k0 * (wertrauschen(px * 13, py * 13 + saat, 42) - .5);
      const u = (dx * l.c + dy * l.s) / l.b, v = (dy * l.c - dx * l.s) / l.h, klein = Math.min(l.b, l.h), n = saat + l.i * 7;
      const zacken = .55 * wertrauschen(px * 9 + n, py * 9, 21) + .3 * wertrauschen(px * 27, py * 27 + n, 22) + .15 * wertrauschen(px * 71 + n, py * 71, 23);
      da = Math.min(da, (Math.hypot(u, v) - 1 + (zacken - .5) * 2 * rau) * klein - zugabe);
    }
    return da;
  };
}
/** Öffnung für Tür oder Fenster. `stich`: Höhe des Bogens über der Oberkante. */
export function oeffnung([x0, y0, x1, y1]: Rechteck, stich = 0): Fehlt {
  const m = (x0 + x1) / 2, halb = (x1 - x0) / 2;
  return (x, y) => Math.max(x0 - x, x - x1, y0 - y, y - y1 - stich * Math.max(0, 1 - ((x - m) / halb) ** 2));
}
export const beide = (...f: Fehlt[]): Fehlt => (x, y) => { let d = Infinity; for (const g of f) d = Math.min(d, g(x, y)); return d; };

type P = [number, number];
/** Umrisse des vorhandenen Belags im Rechteck; außen links herum, Löcher rechts herum. */
export function umrisse(da: Fehlt, [x0, y0, x1, y1]: Rechteck, raster: number, genau = raster * .12): P[][] {
  const nx = Math.ceil((x1 - x0) / raster) + 1, ny = Math.ceil((y1 - y0) / raster) + 1, w = nx + 2, h = ny + 2, f = new Float64Array(w * h);
  const X = (i: number) => x0 + (i - 1) * (x1 - x0) / (nx - 1), Y = (j: number) => y0 + (j - 1) * (y1 - y0) / (ny - 1);
  // Der Rand des Rechtecks ist Umriss: Außenreihe knapp fehlend, Randreihe genau auf der Kante.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f[j * w + i] = i === 0 || j === 0 || i === w - 1 || j === h - 1 ? -1 : da(X(i), Y(j)) || 1e-9;
  const ecke = (i: number, j: number, di: number, dj: number): P => {
    const a = f[j * w + i]!, c = f[(j + dj) * w + i + di]!, aussen = (k: number, l: number) => k === 0 || l === 0 || k === w - 1 || l === h - 1;
    const t = aussen(i, j) ? 1 : aussen(i + di, j + dj) ? 0 : a / (a - c);
    return [X(i) + (X(i + di) - X(i)) * t, Y(j) + (Y(j + dj) - Y(j)) * t];
  };
  const nach = new Map<number, number>(), ort = new Map<number, P>();
  const kante = (i: number, j: number, hoch: boolean) => { const k = (j * w + i) * 2 + (hoch ? 1 : 0); if (!ort.has(k)) ort.set(k, hoch ? ecke(i, j, 0, 1) : ecke(i, j, 1, 0)); return k; };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = f[j * w + i]! > 0, b = f[j * w + i + 1]! > 0, c = f[(j + 1) * w + i + 1]! > 0, d = f[(j + 1) * w + i]! > 0, z = +a + 2 * +b + 4 * +c + 8 * +d;
    if (z === 0 || z === 15) continue;
    const u = () => kante(i, j, false), r = () => kante(i + 1, j, true), o = () => kante(i, j + 1, false), l = () => kante(i, j, true);
    const zug = (von: number, bis: number) => { nach.set(von, bis); };
    // Vorhandenes liegt links des Zugs.
    if (z === 1) zug(u(), l()); else if (z === 2) zug(r(), u()); else if (z === 3) zug(r(), l()); else if (z === 4) zug(o(), r());
    else if (z === 5) { zug(u(), l()); zug(o(), r()); } else if (z === 6) zug(o(), u()); else if (z === 7) zug(o(), l()); else if (z === 8) zug(l(), o());
    else if (z === 9) zug(u(), o()); else if (z === 10) { zug(r(), u()); zug(l(), o()); } else if (z === 11) zug(r(), o()); else if (z === 12) zug(l(), r());
    else if (z === 13) zug(u(), r()); else zug(l(), u());
  }
  const aus: P[][] = [];
  while (nach.size) {
    const start = nach.keys().next().value as number, ring: P[] = []; let k: number | undefined = start;
    while (k !== undefined && nach.has(k)) { ring.push(ort.get(k)!); const n: number = nach.get(k)!; nach.delete(k); k = n; }
    const glatt = vereinfache(ring, genau); if (glatt.length > 2 && Math.abs(THREE.ShapeUtils.area(glatt.map(p => new THREE.Vector2(...p)))) > raster * raster * 2) aus.push(glatt);
  }
  return aus;
}
/** Douglas-Peucker für einen geschlossenen Ring. */
function vereinfache(ring: P[], genau: number): P[] {
  if (ring.length < 5) return ring;
  let fern = 0, weit = -1; ring.forEach((p, i) => { const d = Math.hypot(p[0] - ring[0]![0], p[1] - ring[0]![1]); if (d > weit) { weit = d; fern = i; } });
  const zug = (l: P[]): P[] => {
    const a = l[0]!, c = l[l.length - 1]!, lang = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9; let m = 0, k = 0;
    for (let i = 1; i < l.length - 1; i++) { const d = Math.abs((c[0] - a[0]) * (l[i]![1] - a[1]) - (c[1] - a[1]) * (l[i]![0] - a[0])) / lang; if (d > m) { m = d; k = i; } }
    return m <= genau ? [a, c] : [...zug(l.slice(0, k + 1)).slice(0, -1), ...zug(l.slice(k))];
  };
  return [...zug(ring.slice(0, fern + 1)).slice(0, -1), ...zug([...ring.slice(fern), ring[0]!]).slice(0, -1)];
}

export interface Platte { /** Stärke in m. */ dick: number; /** So weit läuft die Kante nach außen aus. */ schraeg?: number; farbe: number; /** Farbe der frischen Bruchkante. */ kante?: number; /** Versatz der Bildkarte in m. */ uv?: P; /** Gerade Ränder (`gerade`) bekommen keine Bruchkante. */ gerade?: Rechteck }
/** Körper aus Umrissen: Vorderseite bei `dick`, Kante bis z = 0. Bildkarte in Metern, Farbe je Ecke. */
export function plattenkoerper(ringe: readonly P[][], { dick, schraeg = 0, farbe, kante = farbe, uv: [du, dv] = [0, 0], gerade }: Platte): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], f = new THREE.Color(farbe), k = new THREE.Color(kante);
  const ecke = (x: number, y: number, z: number, n: readonly number[], c: THREE.Color) => { pos.push(x, y, z); nor.push(n[0]!, n[1]!, n[2]!); uv.push(x + du, y + dv + z); col.push(c.r, c.g, c.b); };
  const v = ringe.map(r => r.map(p => new THREE.Vector2(...p))), flaeche = v.map(r => THREE.ShapeUtils.area(r)), innen = (p: THREE.Vector2, r: THREE.Vector2[]) => { let ja = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i]!.y > p.y !== r[j]!.y > p.y && p.x < (r[j]!.x - r[i]!.x) * (p.y - r[i]!.y) / (r[j]!.y - r[i]!.y) + r[i]!.x) ja = !ja; return ja; };
  v.forEach((r, i) => {
    if (flaeche[i]! <= 0) return;
    const loch = v.filter((l, j) => flaeche[j]! < 0 && innen(l[0]!, r) && !v.some((q, m) => m !== i && flaeche[m]! > 0 && flaeche[m]! < flaeche[i]! && innen(l[0]!, q)));
    const punkte = [r, ...loch].flat(); for (const d of THREE.ShapeUtils.triangulateShape(r, loch)) for (const e of d) ecke(punkte[e]!.x, punkte[e]!.y, dick, [0, 0, 1], f);
  });
  const rand = (a: P, c: P) => !!gerade && [0, 1].some(i => [gerade[i]!, gerade[i + 2]!].some(g => Math.abs(a[i]! - g) < 1e-4 && Math.abs(c[i]! - g) < 1e-4));
  if (dick > 0) for (const r of ringe) for (let i = 0; i < r.length; i++) {
    const a = r[i]!, c = r[(i + 1) % r.length]!; if (rand(a, c)) continue;
    const vor = r[(i + r.length - 1) % r.length]!, nachher = r[(i + 2) % r.length]!;
    // Außen liegt rechts des Zugs. An den Ecken die gemittelte Richtung, damit die Kante geschlossen bleibt.
    const aussen = (p: P, q: P) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as P; };
    const n = aussen(a, c), m = (o: P): P => { const x = n[0] + o[0], y = n[1] + o[1], l = Math.max(.6, (x * x + y * y) / 2); return [x / l * schraeg, y / l * schraeg]; };
    const p = m(aussen(vor, a)), q = m(aussen(c, nachher)), s = Math.hypot(dick, schraeg), no = [n[0] * dick / s, n[1] * dick / s, schraeg / s];
    for (const [x, y, z] of [[...a, dick], [a[0] + p[0], a[1] + p[1], 0], [c[0] + q[0], c[1] + q[1], 0], [...a, dick], [c[0] + q[0], c[1] + q[1], 0], [...c, dick]] as [number, number, number][]) ecke(x, y, z, no, z > 0 ? f : k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** Belag vor der Wand bei z = `vor`. */
export function belag(b: Stubenbau, m: THREE.Material, da: Fehlt, feld: Rechteck, vor: number, platte: Platte, raster = .012) {
  const n = b.teil(m, plattenkoerper(umrisse(da, feld, raster), { gerade: feld, ...platte }), 0, 0, vor); n.userData.belag = true; return n;
}

export interface Wandstoffe { /** Grauer Unterputz. */ grund: THREE.Material; putz: THREE.Material; /** Ölfarbe. */ farbe: THREE.Material }
export const PUTZDICKE = .012, OELDICKE = .002;
/** Verputzte Wand. `offen`: Türen und Fenster. `bruch`: Stellen, an denen der Putz bis auf den Unterputz fehlt. */
export function putzwand(b: Stubenbau, st: Wandstoffe, feld: Rechteck, bruch: readonly Loch[], saat: number, { offen, ton = 0xc9a15c, kante = 0xe2cf9f, grund = 0x9a9a94 }: { offen?: Fehlt; ton?: number; kante?: number; grund?: number } = {}): Fehlt {
  const loch = loecher(bruch, saat), da = offen ? beide(offen, loch) : loch;
  belag(b, st.grund, offen ?? (() => 1), feld, 0, { dick: 0, farbe: grund, uv: [saat * .31, .4] });
  belag(b, st.putz, da, feld, 0, { dick: PUTZDICKE, schraeg: .005, farbe: ton, kante, uv: [saat * .37, 0] }).name = 'Putz';
  return da;
}
/** Ölfarbe bis auf `hoch`, von Hand gestrichen. Endet vor jedem Bruch des Putzes darunter; `blank` sind Stellen, an denen nur die Farbe ab ist. */
export function oelsockel(b: Stubenbau, st: Wandstoffe, [x0, y0, x1]: readonly [number, number, number], hoch: number, putz: Fehlt, blank: readonly Loch[], saat: number, { ton = 0x31402c, kante = 0xb7ab86 }: { ton?: number; kante?: number } = {}) {
  const ab = loecher(blank, saat + 3, { rau: .8 }), strich: Fehlt = (x, y) => hoch - .004 + .007 * (wertrauschen(x * 1.3 + saat, 0, 31) - .5) + .003 * wertrauschen(x * 14, saat, 32) - y;
  const da: Fehlt = (x, y) => Math.min(strich(x, y), putz(x, y) - .003 - .012 * wertrauschen(x * 21 + saat, y * 21, 33), ab(x, y));
  belag(b, st.farbe, da, [x0, y0, x1, hoch + .01], PUTZDICKE, { dick: OELDICKE, schraeg: .0015, farbe: ton, kante }, .01).name = 'Ölsockel';
}

export interface Kachelung { feld: Rechteck; mass: P; fuge?: number; /** Fehlende Kacheln [Spalte, Zeile] von links unten. */ fehlt: readonly (readonly [number, number])[]; /** Abgebrochene: dazu die Ecke 0 bis 3 (links unten, gegen den Uhrzeiger) und wie viel fehlt. */ bruch?: readonly (readonly [number, number, number, number])[]; /** Sprünge als Linienzüge in m. */ spruenge?: readonly (readonly P[])[]; ton?: number }
/** Kachelspiegel in Mörtel. Wo eine Kachel fehlt, liegt das gekämmte Bett frei. */
export function kachelspiegel(b: Stubenbau, st: { glasur: THREE.Material; bett: THREE.Material }, k: Kachelung, saat: number) {
  const { feld: [x0, y0, x1, y1], mass: [kb, kh], fuge = .003, ton = 0xe6d8b4 } = k, w = mulberry(saat ^ 0x5ca1e), D = .009, nx = Math.round((x1 - x0) / kb), ny = Math.round((y1 - y0) / kh), weg = new Set(k.fehlt.map(f => f.join())), fase = .0016;
  belag(b, st.bett, () => 1, [x0, y0, x0 + nx * kb, y0 + ny * kh], PUTZDICKE - .012, { dick: .013, farbe: 0x8d857a });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const l = x0 + i * kb, u = y0 + j * kh, mx = l + kb / 2, my = u + kh / 2, feld: Rechteck = [fuge / 2 + fase - kb / 2, fuge / 2 + fase - kh / 2, kb / 2 - fuge / 2 - fase, kh / 2 - fuge / 2 - fase];
    const br = k.bruch?.find(f => f[0] === i && f[1] === j), farbe = new THREE.Color(ton).multiplyScalar(.8 + .2 * w()).lerp(new THREE.Color(0xb48f52), .16 * w() * w()).getHex(), kipp = [(w() - .5) * .012, (w() - .5) * .012, (w() - .5) * .008] as const, vor = w() * .0012;
    if (weg.has(`${i},${j}`)) {
      // Zahnkelle: Rippen in Bögen, je Feld eine andere Zugrichtung.
      const dreh = w() < .5 ? 0 : Math.PI / 2, r: number[] = []; for (let q = -kb / 2 + .011; q < kb / 2 - .004; q += .0115) r.push(q);
      for (const q of r) {
        const n = 7, g = new THREE.BoxGeometry(.0074, dreh ? kb - .008 : kh - .008, .005, 1, n, 1), p = g.attributes.position!;
        for (let e = 0; e < p.count; e++) { const s = p.getY(e); p.setX(e, (p.getX(e)) * (p.getZ(e) > 0 ? .45 : 1.3) + .007 * Math.sin(s * 26 + saat + i * 2.1) + .003 * Math.sin(s * 71 + q * 40)); }
        g.computeVertexNormals(); const m = b.teil(st.bett, g, mx, my, .0148); m.rotation.z = dreh; m.geometry.translate(Math.min(kb / 2 - .014, Math.max(.014 - kb / 2, q)), 0, 0); m.userData.ton = 0x9b9387;
      }
      continue;
    }
    // Sprung: Die Kachel zerfällt längs der Linie in Scherben, die knapp auseinander stehen.
    const linien = (k.spruenge ?? []).flatMap(z => z.slice(1).map((p, q) => [z[q]!, p] as const)).filter(([p, q]) => Math.max(p[0], q[0]) > l && Math.min(p[0], q[0]) < l + kb && Math.max(p[1], q[1]) > u && Math.min(p[1], q[1]) < u + kh);
    const naht = (x0: number, y0: number) => { let d = 1; const x = x0 + .022 * (wertrauschen(x0 * 19, y0 * 19, saat + 1) - .5) + .005 * (wertrauschen(x0 * 90, y0 * 90, saat + 2) - .5), y = y0 + .022 * (wertrauschen(x0 * 19, y0 * 19, saat + 3) - .5); for (const [p, q] of linien) { const ex = q[0] - p[0], ey = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(x - p[0] - t * ex, y - p[1] - t * ey) - .0012); } return d; };
    const eck = br && ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)[br[2]]!;
    const da: Fehlt = (x, y) => Math.min(linien.length ? naht(mx + x, my + y) : 1, eck ? (kb + kh) * (1 - br![3]) - (kb / 2 + x * eck[0]) - (kh / 2 + y * eck[1]) + .02 * (wertrauschen((x + i) * 30, (y + j) * 30, saat) - .5) : 1);
    const ringe: P[][] = linien.length || eck ? umrisse(da, feld, linien.length ? .0016 : .005, linien.length ? .0003 : .0008) : [[[feld[0], feld[1]], [feld[2], feld[1]], [feld[2], feld[3]], [feld[0], feld[3]]]];
    const n = b.teil(st.glasur, plattenkoerper(ringe, { dick: D, schraeg: linien.length ? .0004 : fase, farbe, kante: eck ? 0xc9b48c : 0x9a8a68, uv: [mx, my] }), mx, my, .012 + vor); n.rotation.set(...kipp);
  }
}

export interface Fliesung { feld: Rechteck; mass: number; fuge?: number; /** Fehlt ganz, etwa unter Einbauten. */ frei?: Fehlt; /** Ausgetretene Mulden bis auf den Estrich. */ loch: readonly Loch[]; toene: readonly [number, number] }
/** Schachboden, Oberkante auf y = 0. `feld` in x und z; Mulden liegen 14 mm tief im Estrich. */
export function fliesenboden(b: Stubenbau, st: { fliese: THREE.Material; bett: THREE.Material }, f: Fliesung, saat: number) {
  const { feld: [x0, z0, x1, z1], mass: m, fuge = .004, toene } = f, w = mulberry(saat ^ 0xb0de), D = .014, fase = .0022, weg = loecher(f.loch, saat, { rau: .5 }), frei = f.frei ?? (() => 1);
  // In der Ebene des Bodens liegt y der Platte nach hinten: Raum-z = −y.
  const lege = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => b.teil(mat, g.rotateX(-Math.PI / 2), x, y, z);
  lege(plattenkoerper(umrisse((x, y) => frei(x, -y), [x0, -z1, x1, -z0], .02), { dick: 0, farbe: 0x8b857b }), st.bett, 0, -D, 0).name = 'Estrich';
  const nx = Math.ceil((x1 - x0) / m - 1e-6), nz = Math.ceil((z1 - z0) / m - 1e-6);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    // Reihen beginnen vorn an der Schiene.
    const mx = x0 + (i + .5) * m, mz = z1 - (j + .5) * m, r = m / 2 - fuge / 2 - fase, feld: Rechteck = [Math.max(-r, x0 - mx), Math.max(-r, mz - z1), Math.min(r, x1 - mx), Math.min(r, mz - z0)];
    const da: Fehlt = (x, y) => Math.min(weg(mx + x, mz - y), frei(mx + x, mz - y));
    let innen = true, leer = true; for (let a = 0; a <= 6; a++) for (let c = 0; c <= 6; c++) { const d = da(feld[0] + (feld[2] - feld[0]) * a / 6, feld[1] + (feld[3] - feld[1]) * c / 6); if (d < .02) innen = false; if (d > 0) leer = false; }
    const farbe = new THREE.Color(toene[(i + j) % 2]!).multiplyScalar(.72 + .28 * w()).getHex(), kipp = [(w() - .5) * .007, 0, (w() - .5) * .007] as const, tief = .0008 + .0012 * w(), dreh = (w() - .5) * .006;
    if (leer) continue;
    const ringe: P[][] = innen ? [[[feld[0], feld[1]], [feld[2], feld[1]], [feld[2], feld[3]], [feld[0], feld[3]]]] : umrisse(da, feld, .008, .0012);
    const n = lege(plattenkoerper(ringe, { dick: D, schraeg: fase, farbe, kante: innen ? farbe : 0x7d4a38, uv: [mx, -mz] }), st.fliese, mx, -D - tief, mz); n.rotation.set(kipp[0], dreh, kipp[2]); n.userData.fliese = true;
  }
}
