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
import { amStueck, type Stubenbau } from './stubenbau.js';

export type Rechteck = [x0: number, y0: number, x1: number, y1: number];
/** Größer 0: Belag vorhanden. Der Betrag ist der ungefähre Abstand zum Rand in m. */
export type Fehlt = (x: number, y: number) => number;
/** Ausgebrochene Stelle: Mitte, halbe Größe, Drehung in rad. */
export type Loch = readonly [x: number, y: number, breit: number, hoch: number, dreh?: number];

/** Unregelmäßige Ausbrüche: eckige Schollen mit geraden Bruchkanten und bröseligem Rand. `rau`: Tiefe der Zacken. `zugabe` weitet jedes Loch. */
export function loecher(liste: readonly Loch[], saat: number, { rau = .55, zugabe = 0 }: { rau?: number; zugabe?: number } = {}): Fehlt {
  const w = mulberry(saat * 131 + 7);
  /** Sternförmiges Vieleck um x/y; `ecken` in m, gegen den Uhrzeiger. */
  const scholle = (x: number, y: number, b: number, h: number, d: number, n: number) => {
    const c = Math.cos(d), s = Math.sin(d), ecken = Array.from({ length: n }, (_, i): P => { const a = (i + .75 * w()) / n * 6.2832, r = 1 - rau * (i % 2 ? .15 + .75 * w() : .3 * w()), u = b * r * Math.cos(a), v = h * r * Math.sin(a); return [u * c - v * s, u * s + v * c]; });
    return { x, y, ecken, winkel: ecken.map(p => Math.atan2(p[1], p[0])), klein: Math.min(b, h), weit: Math.max(b, h) + .04 + zugabe };
  };
  const alle = liste.flatMap(([x, y, b, h, d = 0]) => {
    const c = Math.cos(d), s = Math.sin(d), lang = Math.max(b, h), gross = lang > .05, neben = (u: number, v: number): P => [x + u * b * c - v * h * s, y + u * b * s + v * h * c];
    return [scholle(x, y, b, h, d, gross ? 13 : 7), ...(gross ? [scholle(...neben(-.55 + .2 * w(), .5 * (w() - .5)), b * .55, h * .75, d + w() - .5, 9), scholle(...neben(.6 + .15 * w(), .7 * (w() - .5)), b * .45, h * .55, d + w() - .5, 9)] : []),
      ...Array.from({ length: gross ? 2 : 1 }, () => { const a = w() * 6.283, k = .008 + .07 * lang * w(), f = 1.05 + .2 * w(); return scholle(...neben(f * Math.cos(a), f * Math.sin(a)), k, k * (.5 + .5 * w()), w() * 3, 6); })];
  });
  // Das Raster fragt zeilenweise. Je Zeile zählen nur die Löcher auf dieser Höhe, die meisten Zeilen einer Wand haben keins.
  let zeile = NaN, nah = alle;
  return (px, py) => {
    if (py !== zeile) { zeile = py; nah = alle.filter(l => Math.abs(py - l.y) <= l.weit); }
    let da = 1;
    for (let m = 0; m < nah.length; m++) {
      const l = nah[m]!, dx = px - l.x, dy = py - l.y; if (Math.abs(dx) > l.weit) continue;
      const a = Math.atan2(dy, dx), n = l.ecken.length; let k = 0, best = 9; for (let i = 0; i < n; i++) { let e = a - l.winkel[i]! + 12.5664; while (e >= 6.28319) e -= 6.28319; if (e < best) { best = e; k = i; } }
      const p = l.ecken[k]!, q = l.ecken[(k + 1) % n]!, ex = q[0] - p[0], ey = q[1] - p[1], brosel = Math.min(1, l.klein / .05), kante = ((dx - p[0]) * ey - (dy - p[1]) * ex) / (Math.hypot(ex, ey) || 1e-9) - zugabe;
      // Der bröselige Rand macht höchstens 11 mm aus. Wo er nichts mehr ändert, wird er nicht gerechnet.
      if (kante - .0111 * brosel >= da) continue;
      da = Math.min(da, kante + brosel * (.014 * (wertrauschen(px * 34 + saat, py * 34, 21) - .5) + .008 * (wertrauschen(px * 85, py * 85 + saat, 22) - .5)));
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
export const umrisse = (da: Fehlt, feld: Rechteck, raster: number, genau?: number): P[][] => amStueck(umrissschritte(da, feld, raster, genau));
/** Dieselbe Rechnung mit einer möglichen Pause je Rasterzeile (D1762). */
export function* umrissschritte(da: Fehlt, [x0, y0, x1, y1]: Rechteck, raster: number, genau = raster * .12): Generator<void, P[][]> {
  const nx = Math.ceil((x1 - x0) / raster) + 1, ny = Math.ceil((y1 - y0) / raster) + 1, w = nx + 2, h = ny + 2, f = new Float64Array(w * h);
  const X = (i: number) => x0 + (i - 1) * (x1 - x0) / (nx - 1), Y = (j: number) => y0 + (j - 1) * (y1 - y0) / (ny - 1);
  // Der Rand des Rechtecks ist Umriss: Außenreihe knapp fehlend, Randreihe genau auf der Kante.
  for (let j = 0; j < h; j++) { yield; for (let i = 0; i < w; i++) f[j * w + i] = i === 0 || j === 0 || i === w - 1 || j === h - 1 ? -1 : da(X(i), Y(j)) || 1e-9; }
  const ecke = (i: number, j: number, di: number, dj: number): P => {
    const a = f[j * w + i]!, c = f[(j + dj) * w + i + di]!, aussen = (k: number, l: number) => k === 0 || l === 0 || k === w - 1 || l === h - 1;
    const t = aussen(i, j) ? 1 : aussen(i + di, j + dj) ? 0 : a / (a - c);
    return [X(i) + (X(i + di) - X(i)) * t, Y(j) + (Y(j + dj) - Y(j)) * t];
  };
  const nach = new Map<number, number>(), ort = new Map<number, P>();
  const kante = (i: number, j: number, hoch: boolean) => { const k = (j * w + i) * 2 + (hoch ? 1 : 0); if (!ort.has(k)) ort.set(k, hoch ? ecke(i, j, 0, 1) : ecke(i, j, 1, 0)); return k; };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    if (!i) yield;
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
export const belag = (...a: Parameters<typeof belagschritte>) => amStueck(belagschritte(...a));
export function* belagschritte(b: Stubenbau, m: THREE.Material, da: Fehlt, feld: Rechteck, vor: number, platte: Platte, raster = .012): Generator<void, THREE.Mesh> {
  const ringe = yield* umrissschritte(da, feld, raster); yield;
  const n = b.teil(m, plattenkoerper(ringe, { gerade: feld, ...platte }), 0, 0, vor); n.userData.belag = true; yield; return n;
}

export interface Wandstoffe { /** Grauer Unterputz. */ grund: THREE.Material; putz: THREE.Material; /** Ölfarbe. */ farbe: THREE.Material }
export const PUTZDICKE = .012, OELDICKE = .002, ANSTRICH = .001;
/** Verputzte Wand in drei Lagen: grauer Unterputz, heller Putz, Anstrich. An jedem Bruch enden sie nacheinander. `offen`: Türen und Fenster.
 * `bruch`: Stellen, an denen der Putz bis auf den Unterputz fehlt. `blatt`: Hier ist nur der Anstrich ab. `ab`: Unterkante des Anstrichs. */
export const putzwand = (...a: Parameters<typeof putzschritte>) => amStueck(putzschritte(...a));
export function* putzschritte(b: Stubenbau, st: Wandstoffe, feld: Rechteck, bruch: readonly Loch[], saat: number, { offen, ton = 0xc9a15c, kante = 0xe2cf9f, grund = 0x9a9a94, roh = 0xb9ab8e, ab = feld[1], blatt = [] }: { offen?: Fehlt; ton?: number; kante?: number; grund?: number; roh?: number; ab?: number; blatt?: readonly Loch[] } = {}): Generator<void, Fehlt> {
  const loch = loecher(bruch, saat), da = offen ? beide(offen, loch) : loch, weg = loecher(blatt, saat + 17);
  yield* belagschritte(b, st.grund, offen ?? (() => 1), feld, 0, { dick: 0, farbe: grund, uv: [saat * .31, .4] });
  (yield* belagschritte(b, st.putz, da, feld, 0, { dick: PUTZDICKE, schraeg: .007, farbe: roh, kante: grund, uv: [saat * .37, 0] }, .009)).name = 'Putz';
  const rand: Fehlt = (x, y) => { const w = weg(x, y), l = loch(x, y) - .002, d = l - .026 >= w ? w : Math.min(w, l - .026 * wertrauschen(x * 17 + saat, y * 17, 34) ** 1.6); return offen ? Math.min(d, offen(x, y) - .02 * Math.max(0, wertrauschen(x * 11, y * 11 + saat, 35) - .5)) : d; };
  (yield* belagschritte(b, st.putz, rand, [feld[0], ab, feld[2], feld[3]], PUTZDICKE, { dick: ANSTRICH, schraeg: .0015, farbe: ton, kante, uv: [saat * .37, 0] }, .009)).name = 'Anstrich';
  return da;
}
/** Ölfarbe bis auf `hoch`, von Hand gestrichen. Endet vor jedem Bruch des Putzes darunter; `blank` sind Stellen, an denen nur die Farbe ab ist. Die Oberkante ist angestoßen. */
export const oelsockel = (...a: Parameters<typeof sockelschritte>) => amStueck(sockelschritte(...a));
export function* sockelschritte(b: Stubenbau, st: Wandstoffe, [x0, y0, x1]: readonly [number, number, number], hoch: number, putz: Fehlt, blank: readonly Loch[], saat: number, { ton = 0x31402c, kante = 0xb7ab86 }: { ton?: number; kante?: number } = {}): Generator<void, void> {
  const w = mulberry(saat * 77 + 5), stoss = Array.from({ length: Math.round((x1 - x0) * 2) }, (): Loch => { const g = .008 + .035 * w() ** 2.5; return [x0 + (x1 - x0) * w(), hoch - .3 * g, g * (1 + w()), g, (w() - .5) * .6]; });
  const ab = loecher([...blank, ...stoss], saat + 3, { rau: .7 }), strich: Fehlt = (x, y) => hoch - .006 + .012 * (wertrauschen(x * 1.3 + saat, 0, 31) - .5) + .006 * (wertrauschen(x * 23, saat, 32) - .5) - y;
  const da: Fehlt = (x, y) => { const d = Math.min(strich(x, y), ab(x, y)), p = putz(x, y) - .003; return p - .022 >= d ? d : Math.min(d, p - .022 * wertrauschen(x * 21 + saat, y * 21, 33) ** 1.5); };
  (yield* belagschritte(b, st.farbe, da, [x0, y0, x1, hoch + .012], PUTZDICKE, { dick: OELDICKE, schraeg: .002, farbe: ton, kante }, .0085)).name = 'Ölsockel';
}

export interface Kachelung { feld: Rechteck; mass: P; fuge?: number; /** Fehlende Kacheln [Spalte, Zeile] von links unten. */ fehlt: readonly (readonly [number, number])[]; /** Abgeplatztes in Kachelmaßen, von links unten gezählt: 13,5 / 1 liegt mitten auf der Unterkante der Kachel [13, 1]. */ bruch?: readonly Loch[]; /** Sprünge als Linienzüge, auch in Kachelmaßen. */ spruenge?: readonly (readonly P[])[]; ton?: number; fugenton?: number }
/** Wellige Mörtelrippe entlang eines Linienzugs, flach gewölbt. */
function rippe(pos: number[], nor: number[], zug: readonly P[], breit: number, hoch: number) {
  const quer = [[-breit, 0, -.8], [0, hoch, 0], [breit, 0, .8]] as const;
  const ring = zug.map(([x, y], i) => { const [ax, ay] = zug[Math.max(0, i - 1)]!, [bx, by] = zug[Math.min(zug.length - 1, i + 1)]!, l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l; return quer.map(([q, h, n]) => [x + nx * q, y + ny * q, h, nx * n, ny * n, Math.sqrt(1 - n * n)] as const); });
  for (let i = 1; i < ring.length; i++) for (let k = 1; k < 3; k++) for (const e of [ring[i - 1]![k - 1]!, ring[i]![k - 1]!, ring[i]![k]!, ring[i - 1]![k - 1]!, ring[i]![k]!, ring[i - 1]![k]!]) { pos.push(e[0], e[1], e[2]); nor.push(e[3], e[4], e[5]); }
}
/** Kachelspiegel in Mörtel. Wo eine Kachel fehlt, liegt das gekämmte Bett frei. */
export const kachelspiegel = (...a: Parameters<typeof kachelschritte>) => amStueck(kachelschritte(...a));
export function* kachelschritte(b: Stubenbau, st: { glasur: THREE.Material; bett: THREE.Material }, k: Kachelung, saat: number): Generator<void, void> {
  const { feld: [x0, y0, x1, y1], mass: [kb, kh], fuge = .0026, ton = 0xe6d8b4, fugenton = 0x75685a } = k, w = mulberry(saat ^ 0x5ca1e), D = .009, nx = Math.round((x1 - x0) / kb), ny = Math.round((y1 - y0) / kh), weg = new Set(k.fehlt.map(f => f.join())), fase = .0011;
  const ort = ([x, y]: P): P => [x0 + x * kb, y0 + y * kh], platzer = loecher((k.bruch ?? []).map(([x, y, bx, by, d]): Loch => [...ort([x, y]), bx * kb, by * kh, d]), saat + 23, { rau: .75 });
  yield* belagschritte(b, st.bett, () => 1, [x0, y0, x0 + nx * kb, y0 + ny * kh], PUTZDICKE - .012, { dick: .013, farbe: 0x6a6051 });
  // Am Rand läuft der Fugenmörtel dünn auf den Anstrich aus.
  const X = x0 + nx * kb, Y = y0 + ny * kh, quell: Fehlt = (x, y) => { const d = Math.hypot(Math.max(x0 - x, 0, x - X), Math.max(y0 - y, 0, y - Y)), innen = Math.min(x - x0, X - x, y - y0, Y - y); return Math.min(.001 + .007 * wertrauschen(x * 12 + saat, y * 12, 61) ** 2 + .002 * wertrauschen(x * 60, y * 60 + saat, 62) - d, .004 - innen); };
  (yield* belagschritte(b, st.bett, quell, [x0 - .02, y0 - .02, X + .02, Y + .02], PUTZDICKE, { dick: .0025, schraeg: .002, farbe: 0x7f6d54, kante: 0x6f5f4a }, .006)).name = 'Fugenmörtel';
  const pos: number[] = [], nor: number[] = [], risse = (k.spruenge ?? []).flatMap(z => z.slice(1).map((p, q) => [ort(z[q]!), ort(p)] as const));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    yield;
    const l = x0 + i * kb, u = y0 + j * kh, mx = l + kb / 2, my = u + kh / 2, rand = fuge / 2 + fase, feld: Rechteck = [rand - kb / 2, rand - kh / 2, kb / 2 - rand, kh / 2 - rand], ganz: Rechteck = [-kb / 2, -kh / 2, kb / 2, kh / 2];
    const farbe = new THREE.Color(ton).multiplyScalar((.87 + .13 * w()) * (j ? 1 : .93) * (i < 5 ? .86 + .03 * i : 1)).lerp(new THREE.Color(0xa8875c), .16 * w() * w()).getHex(), kipp = [(w() - .5) * .009, (w() - .5) * .009, (w() - .5) * .006] as const, vor = w() * .0008, leer = weg.has(`${i},${j}`);
    let br = false; for (let q = 0; q <= 12 && !br; q++) for (let r = 0; r <= 12; r++) if (platzer(l + q / 12 * kb, u + r / 12 * kh) < 0) { br = true; break; }
    if (leer || br) {
      // Zahnkelle: kurze Züge, die an jeder Kachel neu ansetzen, mal längs, mal quer, mal aus dem Handgelenk im Bogen.
      const T = .0142, art = (i * 2 + j * 3) % 4, zug = (punkt: (t: number) => P, lang: number, [a, c, e, f]: Rechteck) => {
        let stueck: P[] = []; const n = Math.max(2, Math.ceil(lang / (lang > .16 ? .014 : .021))), fertig = () => { if (stueck.length > 1) rippe(pos, nor, stueck, .0064, .0042); stueck = []; };
        for (let q = 0; q <= n; q++) { const [x, y] = punkt(q / n); if (x < a || x > e || y < c || y > f) { fertig(); continue; } stueck.push([l + x + .012 * (wertrauschen((l + x) * 17, (u + y) * 17, saat + 71) - .5), u + y + .012 * (wertrauschen((l + x) * 17, (u + y) * 17, saat + 72) - .5)]); }
        fertig();
      };
      const kamm = (f: Rechteck, laengs: boolean) => { const [a, c, e, g] = f; if (laengs) for (let x = a + T / 2; x < e; x += T) zug(t => [x, c + .003 + t * (g - c - .006)], g - c, f); else for (let y = c + T / 2; y < g; y += T) zug(t => [a + .003 + t * (e - a - .006), y], e - a, f); };
      if (art === 1 || art === 2) { const ex = art === 1 ? kb : 0, ey = art === 1 ? 0 : kh; for (let r = .022; r < Math.hypot(kb, kh) - .012; r += T) zug(t => { const a = t * Math.PI / 2 + (art === 1 ? Math.PI / 2 : -Math.PI / 2); return [ex + r * Math.cos(a), ey + r * Math.sin(a)]; }, r * 1.57, [.002, .002, kb - .002, kh - .002]); }
      else { const sx = kb * (art ? .42 : .55), sy = kh * (art ? .6 : .45); kamm([0, 0, sx, sy], art === 0); kamm([sx, 0, kb, sy], art !== 0); kamm([0, sy, sx, kh], art !== 0); kamm([sx, sy, kb, kh], art === 0); }
    }
    if (leer) continue;
    // Sprung: Die Kachel zerfällt längs der Linie in Scherben, die knapp auseinander stehen.
    const linien = risse.filter(([p, q]) => Math.max(p[0], q[0]) > l && Math.min(p[0], q[0]) < l + kb && Math.max(p[1], q[1]) > u && Math.min(p[1], q[1]) < u + kh);
    const naht = (x0: number, y0: number) => { let d = 1; const x = x0 + .022 * (wertrauschen(x0 * 19, y0 * 19, saat + 1) - .5) + .005 * (wertrauschen(x0 * 90, y0 * 90, saat + 2) - .5), y = y0 + .022 * (wertrauschen(x0 * 19, y0 * 19, saat + 3) - .5); for (const [p, q] of linien) { const ex = q[0] - p[0], ey = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(x - p[0] - t * ex, y - p[1] - t * ey) - .0011); } return d; };
    const da: Fehlt = (x, y) => Math.min(linien.length ? naht(mx + x, my + y) : 1, br ? platzer(mx + x, my + y) : 1), schnitt = (f: Rechteck, raster: number): P[][] => linien.length || br ? umrisse(da, f, raster, raster * .18) : [[[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]]];
    // Die Fuge ist fast bündig verstrichen und bricht mit der Kachel.
    b.teil(st.bett, plattenkoerper(schnitt(ganz, .004), { dick: .0078, farbe: fugenton, kante: 0x4f4536, uv: [mx, my] }), mx, my, .012).name = 'Fuge';
    const n = b.teil(st.glasur, plattenkoerper(schnitt(feld, linien.length ? .0018 : .004), { dick: D, schraeg: linien.length ? .0004 : fase, farbe, kante: linien.length ? 0x5a4a38 : br ? 0xb39c78 : 0xb3a48d }), mx, my, .012 + vor); n.rotation.set(...kipp);
    const uv = n.geometry.attributes.uv!; for (let e = 0; e < uv.count; e++) uv.setXY(e, uv.getX(e) * 2 / kb, uv.getY(e) * 2 / kh);
  }
  const g = new THREE.BufferGeometry(), uv: number[] = []; for (let e = 0; e < pos.length; e += 3) uv.push(pos[e]!, pos[e + 1]!);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = b.teil(st.bett, g, 0, 0, .0128); m.name = 'Kellenrippen'; m.userData.ton = 0x7d7262;
}

export interface Fliesung { feld: Rechteck; mass: number; fuge?: number; /** Fehlt ganz, etwa unter Einbauten. */ frei?: Fehlt; /** Ausgetretene Mulden bis auf den Estrich. */ loch: readonly Loch[]; toene: readonly [number, number] }
/** So tief liegt der festgetretene Mörtel in den Mulden unter der Fliese. */
const TIEF = .0055;
/** Schachboden, Oberkante auf y = 0. `feld` in x und z; in den Mulden steht der Mörtel. */
export const fliesenboden = (...a: Parameters<typeof fliesenschritte>) => amStueck(fliesenschritte(...a));
export function* fliesenschritte(b: Stubenbau, st: { fliese: THREE.Material; bett: THREE.Material }, f: Fliesung, saat: number): Generator<void, void> {
  const { feld: [x0, z0, x1, z1], mass: m, fuge = .004, toene } = f, w = mulberry(saat ^ 0xb0de), D = .014, fase = .0022, weg = loecher(f.loch, saat, { rau: .5 }), frei = f.frei ?? (() => 1);
  // In der Ebene des Bodens liegt y der Platte nach hinten: Raum-z = −y.
  const lege = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => b.teil(mat, g.rotateX(-Math.PI / 2), x, y, z);
  lege(plattenkoerper(umrisse((x, y) => frei(x, -y), [x0, -z1, x1, -z0], .02), { dick: 0, farbe: 0x625d56 }), st.bett, 0, -TIEF, 0).name = 'Estrich';
  const nx = Math.ceil((x1 - x0) / m - 1e-6), nz = Math.ceil((z1 - z0) / m - 1e-6);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    yield;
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
