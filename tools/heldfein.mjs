/**
 * D760: spielbare Brachgängerin aus der Detailstudie `assets/referenz/duo03` (1.419.252 Dreiecke, `tools/kopfstudie.mjs`).
 *
 *   node tools/heldfein.mjs [ausgabe.glb]
 *
 * Reines Node, kein Blender: `meshoptimizer` verringert Flächen entlang der vorhandenen Ecken, Gewichte und UVs
 * bleiben deshalb die der Studie. Das Haar baut `haarbau.mjs` neu, Brauen und Wimpern werden flache Bänder.
 * Skelett, Ruhepose und die übrigen Frisuren kommen aus `assets/referenz/brachgaengerin.glb`; beide Quellen haben
 * bitgleiche Bindematrizen, `held-clips.glb` spielt unverändert. Alles mit gleichem Material wird ein Netz.
 */
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRTextureTransform } from '@gltf-transform/extensions';
import { prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { baueHaar, hebeKnoten, haarbild, FELDER, VOLL } from './haarbau.mjs';

const AUSGABE = process.argv[2] ?? 'public/figuren/held/w-waldlaeufer-fein.glb';
/** Zieldreiecke je Netz der Studie. Kopf und Stiefel tragen die Nahansicht, der Rest steht in Spielentfernung. */
const ZIEL = {
  Kopf: 11500, BL_Jacke: 5600, Kragen: 2600, Female_Ranger_Legs: 4600, Female_Ranger_Feet: 5000, Haargrund: 2000,
  Augapfel_L: 500, Augapfel_R: 500, 'BL_Taschenklappe/Brachland · gewalktes Leder': 2600,
  'BL_Taschenklappe/Brachland · Wollköper': 2600, 'BL_Taschenklappe/Brachland · mattes Messing': 900,
  BL_Faltmass: 60, BL_Faltmassgelenk: 90,
};
/** Anteil der behaltenen Strähnen, höchstens so viele Stützstellen je Band (nur wo die Sehne mehr als `KRUMM` abweicht), Verbreiterung gegen die ausgedünnte Deckung. */
const STRAEHNEN = {
  'Brauen und Wimpern': [.8, 3, 1.05, .0004, .0001],
};

/** Meter. Unter einem Millimeter bleibt die Sehne in der Spielkamera unsichtbar, am Knoten zählt jede Biegung. */
const KRUMM = .0016;
/** Strähnen der Studie. Verringert zerfielen sie; `haarbau.mjs` führt an ihrer Stelle Karten über dieselbe Kopfhaut. */
const ERSETZT = ['Haar_Long', 'Schlaefen', 'Scheitel', 'Lose Locken', 'Schlaefenlocken', 'Deckhaar', 'Seitenhaare'];

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const basis = await io.read('assets/referenz/brachgaengerin.glb');
const studie = await io.read('assets/referenz/duo03/brachgaengerin.glb');
const wurzel = basis.getRoot(), haut = wurzel.listSkins()[0];
const bindung = h => new Map(h.listJoints().map((g, i) => [g.getName(), h.getInverseBindMatrices().getElement(i, [])]));
{ // Voraussetzung für die Übernahme der Gewichte.
  const a = bindung(haut), b = bindung(studie.getRoot().listSkins()[0]);
  assert.deepEqual([...a.keys()], [...b.keys()], 'Gelenkfolge');
  for (const [n, m] of a) m.forEach((v, i) => assert(Math.abs(v - b.get(n)[i]) < 1e-5, 'Bindung ' + n));
}

/** @typedef {{pos:number[],nor:number[],uv:number[],far:number[],gel:number[],gew:number[],idx:number[]}} Netz */
const leer = () => ({ pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [] });
function lies(p, netz, faktor = [1, 1, 1]) {
  const n = leer(), z = p.getAttribute('POSITION').getCount(), e = [];
  const feld = (sem, liste, breite, ersatz) => {
    const a = p.getAttribute(sem);
    for (let i = 0; i < z; i++) { if (a) a.getElement(i, e); for (let k = 0; k < breite; k++) liste.push(a ? e[k] : ersatz[k]); }
  };
  feld('POSITION', n.pos, 3); feld('NORMAL', n.nor, 3); feld('TEXCOORD_0', n.uv, 2, [0, 0]);
  feld('COLOR_0', n.far, 3, [1, 1, 1]); feld('JOINTS_0', n.gel, 4); feld('WEIGHTS_0', n.gew, 4);
  for (let i = 0; i < n.far.length; i++) n.far[i] *= faktor[i % 3];
  n.idx = [...p.getIndices().getArray()];
  const lid = p.listTargets().find((_, i) => (netz.getExtras().targetNames ?? [])[i] === 'Lidschluss');
  if (lid) for (const [k, sem] of [['lid', 'POSITION'], ['lidn', 'NORMAL']]) {
    n[k] = []; for (let i = 0; i < z; i++) { lid.getAttribute(sem).getElement(i, e); n[k].push(e[0], e[1], e[2]); }
  }
  return n;
}
function dazu(ziel, n) {
  const ab = ziel.pos.length / 3;
  for (const k of ['pos', 'nor', 'uv', 'far', 'gel', 'gew', 'lid', 'lidn', 'art', 'lage']) if (n[k]) { ziel[k] ??= []; for (const v of n[k]) ziel[k].push(v); }
  for (const i of n.idx) ziel.idx.push(i + ab);
}
function verringere(n, dreiecke) {
  if (n.idx.length / 3 <= dreiecke) return n;
  const z = n.pos.length / 3, b = 11, merk = new Float32Array(z * b);
  // Der Lidschluss zählt als Merkmal mit (in cm), sonst reisst das geschlossene Lid an ausgedünnten Stellen auf.
  for (let i = 0; i < z; i++) merk.set([...n.nor.slice(3 * i, 3 * i + 3), ...n.uv.slice(2 * i, 2 * i + 2), ...n.far.slice(3 * i, 3 * i + 3),
    ...(n.lid ? n.lid.slice(3 * i, 3 * i + 3).map(v => v * 100) : [0, 0, 0])], b * i);
  const [idx, fehler] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(n.idx), Float32Array.from(n.pos), 3,
    merk, b, [.35, .35, .35, .6, .6, .25, .25, .25, .5, .5, .5], null, dreiecke * 3, .05, []);
  return { ...n, idx: [...idx], fehler };
}
/** Unbenutzte Ecken fallen weg. */
function raeume(n) {
  const neu = new Map(), aus = leer();
  if (n.lid) { aus.lid = []; aus.lidn = []; }
  for (const i of n.idx) {
    if (!neu.has(i)) {
      neu.set(i, neu.size);
      for (const [k, b] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3], ['gel', 4], ['gew', 4], ...(n.lid ? [['lid', 3], ['lidn', 3]] : [])])
        for (let j = 0; j < b; j++) aus[k].push(n[k][i * b + j]);
    }
    aus.idx.push(neu.get(i));
  }
  return aus;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const klemme = v => Math.min(1, Math.max(0, v));
const eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** Röhrchen → Band. Ein Ring sind drei bis fünf aufeinanderfolgende Ecken; Inseln liegen am Stück im Netz. */
function baender(n, [anteil, stuetzen, breite, weit, schmal], mitte) {
  const z = n.pos.length / 3, eltern = Int32Array.from({ length: z }, (_, i) => i);
  const w = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  for (let i = 0; i < n.idx.length; i += 3) { eltern[w(n.idx[i])] = w(n.idx[i + 1]); eltern[w(n.idx[i + 1])] = w(n.idx[i + 2]); }
  const inseln = new Map();
  for (let i = 0; i < z; i++) { const r = w(i); (inseln.get(r) ?? inseln.set(r, []).get(r)).push(i); }
  // Ringgrösse aus dem Netz, nicht aus der Teilbarkeit: 35 Dreierringe haben auch 105 = 21 × 5 Ecken. In einem Röhrchen
  // liegen benachbarte Ringe genau eine Ringgrösse auseinander, der grösste Eckabstand je Dreieck ist höchstens 2s − 1.
  const spanne = new Map(), zahl = new Map();
  for (let i = 0; i < n.idx.length; i += 3) {
    const d = [n.idx[i], n.idx[i + 1], n.idx[i + 2]], r = w(d[0]), sp = Math.max(...d) - Math.min(...d);
    spanne.set(r, Math.max(spanne.get(r) ?? 0, sp)); zahl.set(r, (zahl.get(r) ?? 0) + 1);
  }
  const aus = leer(); let nr = 0, genommen = 0;
  if (n.lid) { aus.lid = []; aus.lidn = []; }
  for (const [wurzelEcke, ecken] of inseln) {
    // Gleichmässig über die Wuchsfolge auslassen, damit keine Schneise entsteht.
    nr++; if (Math.floor(nr * anteil) === Math.floor((nr - 1) * anteil)) continue;
    // Zwei Ecken je Ring: Brauen und Wimpern der Studie sind schon flache Bänder.
    const t = zahl.get(wurzelEcke), passt = t === ecken.length - 2 ? [2] : [3, 4, 5].filter(s => ecken.length % s === 0 && ecken.length / s >= 2 && [0, s - 2, 2 * (s - 2)].includes(t - 2 * s * (ecken.length / s - 1)));
    const seiten = passt.find(s => spanne.get(wurzelEcke) <= 2 * s - 1 && spanne.get(wurzelEcke) >= s) ?? passt[0];
    assert(seiten && ecken.at(-1) - ecken[0] === ecken.length - 1, 'Strähne ohne Ringfolge: ' + ecken.length);
    const punkt = i => n.pos.slice(3 * i, 3 * i + 3), ringe = [];
    for (let r = 0; r < ecken.length; r += seiten) {
      const e = ecken.slice(r, r + seiten), m = [0, 0, 0], f = [0, 0, 0];
      for (const i of e) for (let k = 0; k < 3; k++) { m[k] += n.pos[3 * i + k] / seiten; f[k] += n.far[3 * i + k] / seiten; }
      const l = [0, 0, 0]; if (n.lid) for (const i of e) for (let k = 0; k < 3; k++) l[k] += n.lid[3 * i + k] / seiten;
      ringe.push({ m, f, l, r: Math.max(...e.map(i => Math.hypot(...sub(punkt(i), m)))), i: e[0] });
    }
    // Stützstellen dort behalten, wo die Mittellinie am stärksten von der Sehne abweicht.
    const wahl = [0, ringe.length - 1];
    while (wahl.length < Math.min(stuetzen, ringe.length)) {
      let best = -1, wo = -1;
      for (let s = 0; s + 1 < wahl.length; s++) {
        const a = ringe[wahl[s]].m, d = sub(ringe[wahl[s + 1]].m, a), l2 = dot(d, d) || 1e-12;
        for (let i = wahl[s] + 1; i < wahl[s + 1]; i++) {
          const v = sub(ringe[i].m, a), t = dot(v, d) / l2, ab = Math.hypot(...v.map((x, k) => x - t * d[k]));
          if (ab > best) { best = ab; wo = i; }
        }
      }
      if (wo < 0 || best < KRUMM && wahl.length > 2) break;
      wahl.push(wo); wahl.sort((a, b) => a - b);
    }
    const ab = aus.pos.length / 3; genommen++;
    const dick = Math.max(...ringe.map(r => r.r));
    wahl.forEach((ri, s) => {
      const r = ringe[ri], tang = eins(sub(ringe[Math.min(ri + 1, ringe.length - 1)].m, ringe[Math.max(ri - 1, 0)].m));
      const aussen = eins(sub(r.m, mitte)), quer = eins(kreuz(tang, aussen)), normale = eins(kreuz(quer, tang));
      // Begrenzt: Zu breite Karten stehen am Scheitel ab, zu schmale flimmern.
      const spitze = s === wahl.length - 1, halb = Math.min(weit, Math.max(schmal, Math.max(r.r, spitze ? dick * .3 : dick * .75) * breite)) * (spitze ? .7 : 1);
      for (const v of [-1, 1]) {
        aus.pos.push(...r.m.map((x, k) => x + v * halb * quer[k]));
        // Licht folgt überwiegend der Kopfform. Reine Bandnormalen zerlegen das Haar in schwarze und kupferne Streifen.
        aus.nor.push(...eins(normale.map((x, k) => .45 * x + .55 * aussen[k] + v * .3 * quer[k])));
        aus.uv.push((nr * 7 % 5 + .5 + v * .46) / 6, .01 + .98 * s / (wahl.length - 1)); aus.far.push(...r.f);
        if (n.lid) { aus.lid.push(...r.l); aus.lidn.push(0, 0, 0); }
        aus.gel.push(...n.gel.slice(4 * r.i, 4 * r.i + 4)); aus.gew.push(...n.gew.slice(4 * r.i, 4 * r.i + 4));
      }
      if (s) { const a = ab + 2 * s; aus.idx.push(a - 2, a - 1, a, a, a - 1, a + 1); }
    });
  }
  return Object.assign(aus, { genommen, gesamt: inseln.size });
}

// ---- Teile der Studie einsammeln
/**
 * Schnitt der Studie: tailliert auf 28 cm. Das Zielbild zeigt eine gerade, weite Arbeitsjacke mit lockeren Ärmeln. Alles, was
 * auf der Jacke sitzt (Gurt, Taschen, Knöpfe, Futter, Hemd), läuft durch dieselbe Verformung und bleibt deshalb aufliegend.
 * Mehr Weite trägt die Bewegung nicht: Bei +25 % an der Taille sinken im Lauf 7 % der Armecken in die Jacke, bei +13 % 5 %, ohne Schnitt 3 %.
 */
const WEITE = [[.84, 1.05, 1.05], [.95, 1.08, 1.08], [1.05, 1.1, 1.1], [1.16, 1.13, 1.12], [1.26, 1.08, 1.07], [1.36, 1, 1]];
function jackenweite([x, y, z]) {
  const s = Math.abs(x), arm = klemme((s - .25) / .08) * klemme((.64 - s) / .16), o = [x, y, z];
  if (arm > 0) { o[1] = 1.42 + (y - 1.42) * (1 + .1 * arm) - .006 * arm; o[2] = .05 + (z - .05) * (1 + .1 * arm); }
  if (s < .3 && y < 1.36) {
    const i = Math.max(1, WEITE.findIndex(w => w[0] >= y)), [a, b] = [WEITE[i - 1], WEITE[i]], t = klemme((y - a[0]) / (b[0] - a[0])), w = t * t * (3 - 2 * t);
    o[0] = x * (a[1] + (b[1] - a[1]) * w); o[2] = .025 + (z - .025) * (a[2] + (b[2] - a[2]) * w);
  }
  return o;
}
function schneide(n, weite = jackenweite) {
  for (let i = 0; i < n.pos.length; i += 3) {
    const p = n.pos.slice(i, i + 3), N = eins(n.nor.slice(i, i + 3)), hilf = Math.abs(N[1]) < .8 ? [0, 1, 0] : [1, 0, 0], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const t = eins(kreuz(hilf, N)), b = kreuz(N, t), q = weite(p), e = 1e-4, d = r => weite(p.map((v, k) => v + r[k] * e)).map((v, k) => v - q[k]), neu = eins(kreuz(d(t), d(b)));
    for (let k = 0; k < 3; k++) { n.pos[i + k] = q[k]; n.nor[i + k] = neu[k]; }
  }
}
/** Weiches Rauschen im Raum, Werte 0 … 1, `m` = Fleckgrösse in Metern. */
function krume(p, m, saat) {
  const g = p.map(v => Math.floor(v / m)), f = p.map((v, k) => { const t = v / m - g[k]; return t * t * (3 - 2 * t); }); let s = 0;
  for (let e = 0; e < 8; e++) { const o = [e & 1, e >> 1 & 1, e >> 2], h = Math.sin((g[0] + o[0]) * 127.1 + (g[1] + o[1]) * 311.7 + (g[2] + o[2]) * 74.7 + saat) * 43758.5453; s += (h - Math.floor(h)) * o.reduce((a, v, k) => a * (v ? f[k] : 1 - f[k]), 1); }
  return s;
}
/** Getrockneter Lehm nach dem Zielbild: am Saum und an den Knien der Hose, am Stiefel von der Sohle her. Lineare Farbe. */
function beschmutze(n, stiefel) {
  const lehm = [.15, .1, .058];
  for (let i = 0; i < n.pos.length; i += 3) {
    const p = n.pos.slice(i, i + 3), y = p[1], fleck = .6 * krume(p, .045, 3) + .4 * krume(p, .017, 9);
    const nah = stiefel ? .25 + .75 * klemme((.13 - y) / .11) : Math.max(klemme((.42 - y) / .26), .75 * klemme(1 - Math.abs(y - .52) / .13) * klemme((.05 - p[2]) / .06));
    const a = klemme((fleck - .78 + .62 * nah) * 3.2) * (stiefel ? .7 : .75);
    for (let k = 0; k < 3; k++) n.far[i + k] = n.far[i + k] * (stiefel ? .62 : 1) * (1 - a) + lehm[k] * a;
  }
}
/**
 * Gesichtszüge nach dem Zielbild, vermessen am Augenabstand (D768): Augen 126 → 150, Kiefer 532 → 580, Mund 227 → 250, Nase 179 → 165.
 * Nase, Mund und Kinn sitzen schon auf der richtigen Höhe. Lid, Wimpern und Augapfel wachsen um denselben Punkt, sonst klafft das Lid.
 * Er liegt an der Hornhaut: Um die Mitte des Augapfels gewachsen, stünde die Braue 5 mm vor.
 */
const AUGE = [.0306, 1.6524, -.076], AUGWEITE = 1.12, AUGBREITE = 1.2, LIDRUHE = .17, AUGAPFEL = [.031, 1.652, -.0475];
const stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const buckel = (a, b, c, d, v) => stufe(a, b, v) * stufe(d, c, v);
function zuege([x, y, z], ball = false) {
  const m = Math.sign(x) || 1, s = Math.abs(x), a = ball ? 1 : stufe(.036, .018, Math.hypot(s - AUGE[0], y - AUGE[1])) * stufe(0, -.03, z) * stufe(.002, .015, s), f = 1 + (AUGWEITE - 1) * a;
  let X = AUGE[0] + (s - AUGE[0]) * (1 + ((ball ? AUGWEITE : AUGBREITE) - 1) * a), Y = AUGE[1] + (y - AUGE[1]) * f; const Z = AUGE[2] + (z - AUGE[2]) * f; if (ball) return [m * X, Y, Z];
  X *= 1 - .09 * buckel(1.588, 1.6, 1.618, 1.636, y) * stufe(.034, .018, s) * stufe(-.07, -.085, z);
  X *= 1 + .045 * buckel(1.555, 1.57, 1.588, 1.598, y) * stufe(.044, .026, s) * stufe(-.05, -.07, z);
  X += .0042 * buckel(1.55, 1.582, 1.602, 1.645, y) * stufe(.022, .046, s) * stufe(.035, .0, z);
  const braue = buckel(1.652, 1.662, 1.674, 1.692, y) * stufe(0, -.03, z), innen = stufe(0, .006, s) * stufe(.03, .014, s) * braue; X += .0047 * innen; Y -= .0006 * innen; // ohne zusammengezogene Stirn
  Y -= .0022 * stufe(.036, .052, s) * braue; // Brauenende fällt ab
  assert(X >= 0, 'Gesichtshälften überlappen'); return [m * X, Y, Z];
}
/** Ruhelage des Oberlids: Im Zielbild deckt es den oberen Rand der Iris. Das Lid gleitet dabei auf der Kugel, gerade verschoben schnitte es in den Augapfel. */
function senkeLid(n) {
  for (let i = 0; i < n.pos.length; i += 3) {
    const l = n.lid.slice(i, i + 3); if (Math.hypot(...l) < 1e-6) continue;
    const p = n.pos.slice(i, i + 3), c = [Math.sign(p[0]) * AUGAPFEL[0], AUGAPFEL[1], AUGAPFEL[2]], zu = p.map((v, k) => v + l[k]), r = Math.hypot(...sub(p, c)) * (1 - LIDRUHE) + Math.hypot(...sub(zu, c)) * LIDRUHE, d = eins(sub(p.map((v, k) => v + LIDRUHE * l[k]), c));
    for (let k = 0; k < 3; k++) { n.pos[i + k] = c[k] + d[k] * r; n.lid[i + k] = zu[k] - n.pos[i + k]; }
  }
}
/** Mittellinie der Brauen je 2 mm Abstand von der Gesichtsmitte. `schlanke` zieht sie auf die gemessene Dicke zusammen (Zielbild 28 statt 37 Punkte). */
const BRAUENFELD = .002; let brauenlinie;
const istBraue = ([x, y, z]) => y > 1.6595 && y < 1.6925 && z < -.045 && Math.abs(x) > .006 && Math.abs(x) < .058;
function schlanke(n) {
  const f = new Map(); for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3); if (!istBraue(p)) continue; const k = Math.floor(Math.abs(p[0]) / BRAUENFELD), g = f.get(k) ?? [0, 0]; g[0] += p[1]; g[1]++; f.set(k, g); }
  brauenlinie = x => { const t = Math.abs(x) / BRAUENFELD - .5, k = Math.floor(t); let s = 0, w = 0; for (let j = -2; j <= 3; j++) { const g = f.get(k + j); if (!g || g[1] < 40) continue; const q = Math.exp(-((t - k - j) ** 2) / 3); s += q * g[0] / g[1]; w += q; } return w > .4 ? s / w : null; };
  for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3); if (!istBraue(p)) continue; const m = brauenlinie(p[0]); if (m !== null) n.pos[i + 1] = m + (p[1] - m) * .72; }
}
function forme(n, ball) {
  if (n.lid) senkeLid(n);
  if (n.lid) for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3), a = zuege(p, ball), b = zuege(p.map((v, k) => v + n.lid[i + k]), ball); for (let k = 0; k < 3; k++) n.lid[i + k] = b[k] - a[k]; }
  schneide(n, p => zuege(p, ball));
}
const teile = new Map(), protokoll = []; let kopfroh, grundroh, knotenroh, hell = 0;
for (const k of studie.getRoot().listNodes()) for (const p of k.getMesh()?.listPrimitives() ?? []) {
  const mat = p.getMaterial(), name = k.getName(), roh = lies(p, k.getMesh(), mat.getBaseColorFactor());
  const vorher = roh.idx.length / 3;
  if (/^(Kopf|Augapfel_|Brauen)/.test(name)) forme(roh, name.startsWith('Augapfel_')); if (name === 'Brauen und Wimpern') schlanke(roh);
  if (name === 'Kopf') kopfroh = roh.pos; if (name === 'Haargrund') grundroh = roh.pos; if (name === 'Knoten') { hebeKnoten(roh.pos); knotenroh = roh.pos; }
  if (name === 'Haar_Long') hell = roh.far.reduce((a, b) => a + b, 0) / roh.far.length;
  if (ERSETZT.includes(name)) { protokoll.push([name, mat.getName(), vorher, 0]); continue; }
  let n;
  if (STRAEHNEN[name]) n = baender(roh, STRAEHNEN[name], name === 'Brauen und Wimpern' ? [0, 1.65, 0] : [0, 1.66, .02]);
  else n = raeume(verringere(roh, ZIEL[name + '/' + mat.getName()] ?? ZIEL[name] ?? Infinity));
  // Die Eckfarbe der Studie halbiert das Jackenbild ein zweites Mal, im Spiellicht blieb davon Schwarz.
  if (name === 'BL_Jacke') n.far = n.far.map((v, i) => Math.min(1, v * [1.32, 1.36, 1.36][i % 3]));
  // Dunkler als in der Studie, sonst steht der Schulterbesatz hellgrau im Licht. Rot : Grün : Blau wie am Kragen (1 : 1,04 : 0,58).
  if (name === 'BL_Kapuze') n.far = n.far.map((_, i) => [.62, .6, .58][i % 3]);
  if (name.startsWith('BL_')) schneide(n);
  if (/_Legs$|_Feet$/.test(name)) beschmutze(n, name.endsWith('Feet'));
  protokoll.push([name, mat.getName(), vorher, n.idx.length / 3]);
  teile.set(name + '/' + mat.getName(), { n, mat });
}

// ---- Offener Kragen nach dem Zielbild: Die Studie trägt die Jacke bis an den Hals geschlossen.
const hol = name => { const t = [...teile].filter(([k]) => k.startsWith(name + '/')); assert.equal(t.length, 1, name); return t[0][1]; };
/** Vorderste Fläche des Netzes an der Stelle (x, y) mit den Gewichten der nächsten Ecke, sonst `null`. Vorn ist −z. */
function vorderseite(n, x, y) {
  let z = Infinity, ecke = -1;
  for (let t = 0; t < n.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => 3 * n.idx[t + k]), P = n.pos, D = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(D) < 1e-12) continue;
    const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / D, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / D; if (u < 0 || v < 0 || u + v > 1) continue;
    const q = P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]); if (q < z) { z = q; ecke = (u > v ? (u > 1 - u - v ? b : a) : v > 1 - u - v ? c : a) / 3; }
  }
  return ecke < 0 ? null : { z, ecke };
}
/** Normalen aus den Dreiecken, über Nähte im Bild hinweg gemittelt; nur für die markierten Ecken. */
function glaette(n, welche) {
  const ort = i => [0, 1, 2].map(k => Math.round(n.pos[3 * i + k] * 2e4)).join(), summe = new Map();
  for (let t = 0; t < n.idx.length; t += 3) { const e = [0, 1, 2].map(k => n.idx[t + k]), P = e.map(i => n.pos.slice(3 * i, 3 * i + 3)), N = kreuz(sub(P[1], P[0]), sub(P[2], P[0])); for (const i of e) { const o = ort(i), a = summe.get(o) ?? [0, 0, 0]; summe.set(o, a.map((v, k) => v + N[k])); } }
  for (const i of welche) { const N = eins(summe.get(ort(i))); for (let k = 0; k < 3; k++) n.nor[3 * i + k] = N[k]; }
}
/** Schneidet weg, wo `feld` negativ ist, mit neuen Ecken genau auf der Schnittlinie. Liefert die Schnittkanten. */
function trenne(n, feld) {
  const f = []; for (let i = 0; i < n.pos.length; i += 3) f.push(feld(n.pos.slice(i, i + 3)));
  const neu = new Map(), idx = [], kanten = [];
  const mitte = (a, b) => { const s = a < b ? a + ',' + b : b + ',' + a; if (neu.has(s)) return neu.get(s); const t = f[a] / (f[a] - f[b]), i = n.pos.length / 3; for (const [k, w] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3]]) for (let j = 0; j < w; j++) n[k].push(n[k][a * w + j] * (1 - t) + n[k][b * w + j] * t); const g = t < .5 ? a : b; for (const k of ['gel', 'gew']) for (let j = 0; j < 4; j++) n[k].push(n[k][g * 4 + j]); neu.set(s, i); return i; };
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], drin = e.filter(i => f[i] >= 0).length;
    if (drin === 3) idx.push(...e); if (drin === 3 || !drin) continue;
    while ((f[e[0]] >= 0) !== (drin === 1) || (f[e[1]] >= 0) === (f[e[0]] >= 0)|| (f[e[2]] >= 0) === (f[e[0]] >= 0)) e.push(e.shift());
    const p = mitte(e[0], e[1]), q = mitte(e[0], e[2]);
    if (drin === 1) { idx.push(e[0], p, q); kanten.push([p, q]); } else { idx.push(p, e[1], e[2], p, e[2], q); kanten.push([q, p]); }
  }
  n.idx = idx; return kanten;
}
/** Glättet ein Netz `runden` Mal über seine Kanten (gleiche Orte gelten als eine Ecke) und trägt es um `dicke` · `wo(p)` nach aussen auf. */
function bausche(n, runden, dicke, wo) {
  const ort = new Map(), zu = [], P = []; for (let i = 0; i < n.pos.length / 3; i++) { const p = n.pos.slice(3 * i, 3 * i + 3), k = p.map(v => Math.round(v * 2e4)).join(); if (!ort.has(k)) { ort.set(k, P.length); P.push(p); } zu.push(ort.get(k)); }
  const nachbar = P.map(() => new Set()); for (let t = 0; t < n.idx.length; t += 3) for (let j = 0; j < 3; j++) { const a = zu[n.idx[t + j]], b = zu[n.idx[t + (j + 1) % 3]]; if (a !== b) { nachbar[a].add(b); nachbar[b].add(a); } }
  let Q = P; for (let r = 0; r < runden; r++) for (const w of [.5, -.42]) Q = Q.map((p, i) => { const g = [...nachbar[i]]; if (!g.length) return p; const m = [0, 1, 2].map(k => g.reduce((a, b) => a + Q[b][k], 0) / g.length); return p.map((v, k) => v + w * (m[k] - v)); }); // Taubin: glättet ohne zu schrumpfen
  const N = P.map(() => [0, 0, 0]); for (let i = 0; i < zu.length; i++) for (let k = 0; k < 3; k++) N[zu[i]][k] += n.nor[3 * i + k];
  Q = Q.map((p, i) => { const e = eins(N[i]), d = dicke * wo(p); return p.map((v, k) => v + d * e[k]); }); for (let i = 0; i < zu.length; i++) for (let k = 0; k < 3; k++) n.pos[3 * i + k] = Q[zu[i]][k];
}
const TIEF = 1.425, OFFEN = .8; // V-Spitze unter der Halsgrube, halbe Breite je Meter Höhe
{
  const jacke = hol('BL_Jacke').n, kopf = hol('Kopf').n, bewegt = [];
  // Unter dem Stoff wich die Haut bis 6 cm zurück. Das Brustbein fällt nach vorn ab, also folgt sie der Jacke mit 9 mm Abstand und trägt deren Gewichte.
  for (let i = 0; i < kopf.pos.length / 3; i++) {
    const [x, y, z] = kopf.pos.slice(3 * i, 3 * i + 3); if (y > 1.505 || z > .05 || kopf.nor[3 * i + 2] > -.05) continue;
    const j = vorderseite(jacke, x, Math.min(y, 1.485)); if (!j) continue;
    const w = stufe(1.505, 1.44, y) * stufe(.05, .4, -kopf.nor[3 * i + 2]), dz = w * Math.min(0, j.z + .009 - z); if (!w) continue;
    kopf.pos[3 * i + 2] += dz; bewegt.push(i);
    const g = new Map(); for (let k = 0; k < 4; k++) { for (const [n, e, a] of [[kopf, i, 1 - w], [jacke, j.ecke, w]]) g.set(n.gel[4 * e + k], (g.get(n.gel[4 * e + k]) ?? 0) + a * n.gew[4 * e + k]); }
    const v = [...g].sort((a, b) => b[1] - a[1]).slice(0, 4), s = v.reduce((a, b) => a + b[1], 0); for (let k = 0; k < 4; k++) { kopf.gel[4 * i + k] = v[k]?.[0] ?? 0; kopf.gew[4 * i + k] = (v[k]?.[1] ?? 0) / s; }
  }
  glaette(kopf, bewegt);
  const v = ([x, y, z]) => z > .03 || y < TIEF - .02 ? 1 : Math.abs(x) - OFFEN * Math.max(0, y - TIEF) + (y < TIEF ? .001 : 0);
  trenne(hol('BL_Halsbeleg').n, v);
  for (const [a, b] of trenne(jacke, v)) { // Stoffkante: 7 mm nach innen umgeschlagen, sonst wirkt die Jacke wie Papier.
    const i = jacke.pos.length / 3; for (const e of [a, b, a, b]) { for (const [k, w] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3], ['gel', 4], ['gew', 4]]) for (let j = 0; j < w; j++) jacke[k].push(jacke[k][e * w + j]); }
    for (let k = 0; k < 4; k++) { const o = 3 * (i + k), innen = -Math.sign(jacke.pos[o]) || 1; if (k > 1) jacke.pos[o + 2] += .007; jacke.nor.splice(o, 3, ...eins([innen, .5, -.3])); for (let c = 0; c < 3; c++) jacke.far[o + c] *= .8; }
    jacke.idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
  // Der Schlauchkragen gibt vorn nach, darunter liegt eine zweite, braune Kapuze.
  const kragen = hol('Kragen'), k = kragen.n, vorn = (x, z) => stufe(-.03, -.09, z) * stufe(.12, .03, Math.abs(x));
  for (let i = 0; i < k.pos.length; i += 3) { const g = vorn(k.pos[i], k.pos[i + 2]); k.pos[i + 1] -= .032 * g; k.pos[i + 2] -= .014 * g; }
  // Dicker Wollstoff wirft wenige runde Wülste. Die Studie faltet ihn wie ein dünnes Tuch: erst glätten, dann 7 mm auftragen, unten hängt er schwerer durch.
  bausche(k, 5, .007, ([x, y, z]) => .55 + .45 * stufe(1.55, 1.43, y));
  { // Das innere Kapuzenblatt liegt auf der Jacke auf: Wo es in ihr steckt, rückt es davor, Aussenseite 6 mm über der Innenseite.
    const j = hol('BL_Jacke').n, Z = .012, feld = new Map(), f = (a, b) => a * 1000 + b;
    for (let t = 0; t < j.idx.length; t += 3) { const P = [0, 1, 2].map(q => j.pos.slice(3 * j.idx[t + q], 3 * j.idx[t + q] + 3)); if (P.some(p => p[2] < .04 || p[1] < 1.28 || Math.abs(p[0]) > .24)) continue;
      for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) { const q = [0, 1, 2].map(k => P[0][k] + (P[1][k] - P[0][k]) * u / 6 + (P[2][k] - P[0][k]) * v / 6), k = f(Math.floor(q[0] / Z), Math.floor(q[1] / Z)); feld.set(k, Math.max(feld.get(k) ?? -9, q[2])); } }
    const n = hol('BL_Kapuze').n; let gehoben = 0; for (let i = 0; i < n.pos.length; i += 3) { const [x, y, z] = n.pos.slice(i, i + 3); if (z < .05 || y > 1.47) continue; let m = -9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) m = Math.max(m, feld.get(f(Math.floor(x / Z) + a, Math.floor(y / Z) + b)) ?? -9); const auf = n.nor[i + 2] > 0 ? .011 : .005; if (m > 0 && z < m + auf && z > m - .05) { n.pos[i + 2] = m + auf; gehoben++; } }
    console.log('Kapuze auf die Jacke gelegt:', gehoben, 'Ecken'); }
  { const h = hol('BL_Kapuze').n, voll = ([x, y, z]) => stufe(.168, .2, z) * stufe(.15, .06, Math.abs(x)) * buckel(1.335, 1.385, 1.44, 1.5, y); // Hängender Kapuzensack am Rücken: 2,5 cm Volumen, nur das äussere Blatt. Mit dem inneren hob er vom Rücken ab.
    for (const n of [h, hol('BL_Kapuzenfutter').n, hol('BL_Kapuzenfalz_und_Naht').n]) { for (let i = 0; i < n.pos.length; i += 3) { const v = voll(n.pos.slice(i, i + 3)); n.pos[i + 2] += .025 * v; n.pos[i + 1] -= .01 * v; } glaette(n, n.pos.keys().filter(i => i % 3 === 0).map(i => i / 3)); } }
  glaette(k, k.pos.keys().filter(i => i % 3 === 0).map(i => i / 3));
  const roh = verringere(Object.fromEntries(Object.entries(k).map(([n, w]) => [n, Array.isArray(w) ? [...w] : w])), 2100);
  // Nur der Teil am Hals: Weiter aussen kreuzten sich die Falten beider Lagen und Braun schlug fleckig durch.
  const fern = (x, z) => Math.hypot(x, (z - .03) * (z > .03 ? .8 : 1)); trenne(roh, ([x, , z]) => .118 + .06 * stufe(-.03, -.09, z) - fern(x, z));
  const innen = raeume(roh);
  for (let i = 0; i < innen.pos.length; i += 3) {
    const [x, y, z] = innen.pos.slice(i, i + 3), g = vorn(x, z); innen.pos[i] = x * .88; innen.pos[i + 1] = y + .007 - .012 * g - .03 * stufe(.085, .118, fern(x, z)) * (1 - g); innen.pos[i + 2] = .03 + (z - .03) * .9;
    const ton = .75 + .5 * krume([x, y, z], .03, 5); [.105, .062, .038].forEach((c, q) => { innen.far[i + q] = c * ton; });
  }
  teile.set('Innenkapuze/Köper', { n: innen, mat: kragen.mat }); protokoll.push(['Innenkapuze', 'Köper', 0, innen.idx.length / 3]);
}
/**
 * Umgebungsverschattung aus der echten Geometrie in die Eckfarbe: Ohrmuschel, Lider, Nase, Hals unter Kinn und Kragen, Falten.
 * Ohne sie war der Hals 35 % heller als im Zielbild und die Kapuze wirkte wie Papier. Strahlen enden nach `WEIT`.
 */
const WEIT = .09, STRAHLEN = 56;
function verschatte() {
  const D = [], ZELLE = .012, gitter = new Map(), schluessel = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512;
  for (const [k, { n }] of teile) { if (/^Brauen/.test(k)) continue; for (let t = 0; t < n.idx.length; t += 3) {
    const P = [0, 1, 2].map(j => n.pos.slice(3 * n.idx[t + j], 3 * n.idx[t + j] + 3)), u = [0, 1, 2].map(j => Math.floor(Math.min(P[0][j], P[1][j], P[2][j]) / ZELLE)), o = [0, 1, 2].map(j => Math.floor(Math.max(P[0][j], P[1][j], P[2][j]) / ZELLE)), nr = D.length / 9;
    D.push(...P[0], ...sub(P[1], P[0]), ...sub(P[2], P[0])); for (let a = u[0]; a <= o[0]; a++) for (let b = u[1]; b <= o[1]; b++) for (let c = u[2]; c <= o[2]; c++) { const q = schluessel(a, b, c); (gitter.get(q) ?? gitter.set(q, []).get(q)).push(nr); }
  } }
  const F = Float64Array.from(D), marke = new Int32Array(F.length / 9).fill(-1); let lauf = 0;
  const treffer = (o, d) => { // Abstand zum nächsten Dreieck, sonst WEIT. Gang durch die Zellen in halben Zellschritten.
    lauf++; let best = WEIT, alt = -1; for (let s = 0; s < WEIT; s += ZELLE * .5) { if (best < s - ZELLE) break; const q = schluessel(Math.floor((o[0] + d[0] * s) / ZELLE), Math.floor((o[1] + d[1] * s) / ZELLE), Math.floor((o[2] + d[2] * s) / ZELLE)); if (q === alt) continue; alt = q;
      for (const t of gitter.get(q) ?? []) { if (marke[t] === lauf) continue; marke[t] = lauf; const i = 9 * t, e1x = F[i + 3], e1y = F[i + 4], e1z = F[i + 5], e2x = F[i + 6], e2y = F[i + 7], e2z = F[i + 8], px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
        const tx = o[0] - F[i], ty = o[1] - F[i + 1], tz = o[2] - F[i + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue; const w = (e2x * qx + e2y * qy + e2z * qz) / det; if (w > 1e-5 && w < best) best = w; } }
    return best; };
  const R = Array.from({ length: STRAHLEN }, (_, i) => { const z = Math.sqrt(1 - (i + .5) / STRAHLEN), a = i * 2.399963, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });
  for (const [k, { n }] of teile) {
    if (/^(Brauen|Haargrund|Knoten)/.test(k)) continue; const z = n.pos.length / 3, w = new Float32Array(z), haut = /^Kopf|MI_Regular/.test(k), auge = k.startsWith('Augapfel');
    for (let i = 0; i < z; i++) { const N = eins(n.nor.slice(3 * i, 3 * i + 3)), a = eins(Math.abs(N[1]) < .9 ? kreuz(N, [0, 1, 0]) : kreuz(N, [1, 0, 0])), b = kreuz(N, a), o = [0, 1, 2].map(j => n.pos[3 * i + j] + N[j] * .0012); let s = 0;
      for (const r of R) { const t = treffer(o, [0, 1, 2].map(j => a[j] * r[0] + b[j] * r[1] + N[j] * r[2])); s += t < WEIT ? (1 - t / WEIT) ** .6 : 0; } w[i] = 1 - s / STRAHLEN; }
    // Einmal über die Nachbarn mitteln, sonst zeichnet das Netz sich ab.
    const s = Float32Array.from(w), m = new Float32Array(z).fill(1); for (let t = 0; t < n.idx.length; t += 3) for (let j = 0; j < 3; j++) { const a = n.idx[t + j], b = n.idx[t + (j + 1) % 3]; s[a] += .35 * w[b]; m[a] += .35; s[b] += .35 * w[a]; m[b] += .35; }
    // Licht, das in der Haut streut, färbt Vertiefungen rot statt grau.
    for (let i = 0; i < z; i++) { const v = Math.max(auge ? .3 : .06, s[i] / m[i]); [haut ? .72 : auge ? .45 : 1.05, haut ? 1.02 : auge ? .5 : 1.05, haut ? 1.12 : auge ? .5 : 1.05].forEach((e, q) => { n.far[3 * i + q] = (haut ? 1 : n.far[3 * i + q]) * v ** e; }); }
  }
}
verschatte();
const gruppe = (...schluessel) => {
  const aus = leer(); let mat;
  for (const s of schluessel) {
    const t = [...teile].filter(([k]) => k === s || k.startsWith(s + '/'));
    assert(t.length, 'Teil fehlt: ' + s);
    for (const [k, w] of t) { dazu(aus, w.n); mat ??= w.mat; teile.delete(k); }
  }
  return { n: aus, mat };
};

// ---- Texturen
basis.createExtension(EXTTextureWebP).setRequired(true);
const bilder = new Map();
async function bild(t, breite, guete, wandel) {
  if (!t) return null;
  if (!bilder.has(t)) {
    let s = sharp(Buffer.from(t.getImage())).removeAlpha();
    const { width } = await s.metadata();
    if (wandel) s = await wandel(s);
    if (width > breite) s = s.resize({ width: breite });
    bilder.set(t, basis.createTexture(t.getName()).setMimeType('image/webp').setImage(new Uint8Array(await s.webp({ quality: guete, smartSubsample: true }).toBuffer())));
  }
  return bilder.get(t);
}
const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const srgb = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
/**
 * `held.ts` legt den gewählten Hautton über die Zeichnung. Das Hautbild der Studie trägt aber schon die richtige Farbe samt
 * Sommersprossen und Rötungen. Deshalb wird die Formel des Shaders hier umgekehrt: Beim Vorgabeton 0,4 kommt genau das Bild
 * der Studie heraus, andere Töne verschieben es. `ziel` = mittlere Farbe (linear), auf die das Bild vorher gebracht wird.
 */
const HAUTTON = ['#e8bda0', '#4e3224'].map(h => [1, 3, 5].map(i => linear(parseInt(h.slice(i, i + 2), 16)))).reduce((a, b) => a.map((v, k) => v * .6 + b[k] * .4));
const WL = [.2126, .7152, .0722], ZK = [1.7, .85, .46], hell3 = c => dot(c, WL);
function mittelfarbe(data) { const m = [0, 0, 0]; for (let i = 0; i < data.length; i++) m[i % 3] += linear(data[i]) / (data.length / 3); return m; }
function hautbild(data, ziel) {
  const f = ziel ? mittelfarbe(data).map((v, k) => ziel[k] / v) : [1, 1, 1], tl = hell3(HAUTTON);
  for (let i = 0; i < data.length; i += 3) {
    const c = f.map((v, k) => Math.min(1, linear(data[i + k]) * v)), l = hell3(c), q = c.map((v, k) => v / HAUTTON[k]);
    const s = (.8 + .2 * dot(WL, ZK)) / (dot(WL.map((w, k) => w * ZK[k]), q) || 1), z = q.map((v, k) => ZK[k] * (v * s - .2) / .8), hl = .22 * l / tl;
    for (let k = 0; k < 3; k++) data[i + k] = srgb(klemme(Math.max(0, z[k]) * hl));
  }
  return data;
}
/**
 * Leder und Köper der Studie tragen eine schräge, holzartige Maserung. Eigene Kacheln statt dessen: Leder mit
 * richtungsloser Narbung, Köper mit feinem Grat, beide mit weichen Wolken. Alle Perioden sind ganzzahlig, die Kachel schliesst.
 */
function stoffkachel(art, b) {
  const hoehe = new Float32Array(b * b), farbe = Buffer.alloc(b * b * 3), normale = Buffer.alloc(b * b * 3), rau = Buffer.alloc(b * b * 3), leder = art === 'Fettleder';
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b;
    // Narbung: Furchen, wo zwei versetzte Felder sich schneiden. Köper: Grat schräg über Kette und Schuss.
    hoehe[y * b + x] = leder ? .55 * Math.min(1, Math.abs(wolken(u, v, 11, 16)) * 5) + .45 * Math.min(1, Math.abs(wolken(u, v, 23, 8)) * 6)
      : .5 + .3 * Math.sin(2 * Math.PI * 64 * (u + v)) + .14 * wolken(u, v, 5, 10) + .08 * wolken(u, v, 6, 3);
  }
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const i = (y * b + x) * 3, h = (a, c) => hoehe[((y + c + b) % b) * b + (x + a + b) % b], k = leder ? .5 : .34, n = eins([(h(-1, 0) - h(1, 0)) * k, (h(0, 1) - h(0, -1)) * k, 1]), wolke = wolken(x / b, y / b, leder ? 3 : 7), t = hoehe[y * b + x] - .6;
    for (let q = 0; q < 3; q++) { farbe[i + q] = Math.max(0, Math.min(255, 205 + (leder ? 30 : 18) * wolke + (leder ? 20 : 14) * t)); normale[i + q] = Math.round((n[q] + 1) * 127.5); }
    rau.set([255, Math.round(255 * klemme((leder ? .66 : .9) + .1 * wolke - (leder ? .1 : .04) * t)), 0], i);
  }
  return { farbe, normale, rau };
}
/** Gitterrauschen mit Perioden 3, 6 und 12 je Kachel (mal `fein`), Werte um −1 … 1. */
function wolken(u, v, saat, fein = 1) {
  let s = 0; const zufall = (x, y, p) => { const h = Math.sin(((x % p) + p) % p * 127.1 + ((y % p) + p) % p * 311.7 + p * 74.7 + saat) * 43758.5453; return h - Math.floor(h); }, weich = t => t * t * (3 - 2 * t);
  for (const [stufe, g] of [[3, .5], [6, .32], [12, .18]]) { const p = stufe * fein, x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), a = weich(x - i), c = weich(y - j); s += g * ((zufall(i, j, p) * (1 - a) + zufall(i + 1, j, p) * a) * (1 - c) + (zufall(i, j + 1, p) * (1 - a) + zufall(i + 1, j + 1, p) * a) * c); }
  return s * 2 - 1;
}

// ---- Alte sichtbare Netze der Grundlage entfernen, andere Frisuren behalten
const held = wurzel.listNodes().find(k => k.getName() === 'Held');
for (const k of wurzel.listNodes()) if (k.getMesh() && (!/^Haar_/.test(k.getName()) || k.getName() === 'Haar_Long')) { k.getMesh().dispose(); k.dispose(); }

const puffer = wurzel.listBuffers()[0];
async function lege(name, matName, { n, mat }, { breite = 1024, guete = 82, wandel, beidseitig = mat.getDoubleSided(), rau, bilder: eigene, maske, web } = {}) {
  const m = basis.createMaterial(matName).setDoubleSided(beidseitig).setMetallicFactor(mat.getMetallicFactor()).setRoughnessFactor(rau ?? mat.getRoughnessFactor());
  if (eigene) m.setBaseColorTexture(eigene.farbe).setNormalTexture(eigene.normale).setMetallicRoughnessTexture(eigene.rau);
  else m.setBaseColorTexture(await bild(mat.getBaseColorTexture(), breite, guete, wandel));
  if (!eigene) m.setNormalTexture(await bild(mat.getNormalTexture(), breite, 86)).setNormalScale(mat.getNormalScale());
  if (!eigene) m.setMetallicRoughnessTexture(await bild(mat.getMetallicRoughnessTexture(), breite, guete));
  if (web) { // Gewebekachel im AO-Platz, `src/spieler/webstoff.ts` liest sie auf der zweiten UV-Spur.
    m.setOcclusionTexture(web); m.getOcclusionTextureInfo().setTexCoord(1).setExtension('KHR_texture_transform', basis.createExtension(KHRTextureTransform).createTransform().setScale([RASTER, RASTER]));
  }
  if (maske) m.setAlphaMode('MASK').setAlphaCutoff(maske);
  const acc = (typ, feld) => basis.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
  const p = basis.createPrimitive().setMaterial(m).setIndices(acc('SCALAR', n.pos.length / 3 < 65535 ? Uint16Array.from(n.idx) : Uint32Array.from(n.idx)));
  p.setAttribute('POSITION', acc('VEC3', Float32Array.from(n.pos)));
  p.setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.nor)));
  if (m.getBaseColorTexture() || m.getNormalTexture()) p.setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(n.uv)));
  if (web) { const [w, h] = m.getBaseColorTexture().getSize(); p.setAttribute('TEXCOORD_1', acc('VEC2', Float32Array.from(massspur(n, w, h)))); }
  if (n.art) { // Deckkraft der Eckfarbe: 1 Haut, 0,5 Bildfarbe, 0 Haarfarbe
    const f = new Uint16Array(n.art.length * 4); n.art.forEach((a, i) => { for (let k = 0; k < 3; k++) f[4 * i + k] = Math.round(65535 * Math.min(1, n.far[3 * i + k])); f[4 * i + 3] = Math.round(65535 * a); });
    p.setAttribute('COLOR_0', acc('VEC4', f).setNormalized(true));
  } else if (n.far.some(v => v < .999)) p.setAttribute('COLOR_0', acc('VEC3', Uint16Array.from(n.far, v => Math.round(65535 * Math.min(1, v)))).setNormalized(true));
  if (n.lage) p.setAttribute('_LAGE', acc('SCALAR', Float32Array.from(n.lage)));
  p.setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(n.gel)));
  p.setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(n.gew)));
  const netz = basis.createMesh(name).addPrimitive(p);
  if (n.lid) {
    p.addTarget(basis.createPrimitiveTarget('Lidschluss').setAttribute('POSITION', acc('VEC3', Float32Array.from(n.lid)))
      .setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.lidn))));
    netz.setExtras({ targetNames: ['Lidschluss'] }).setWeights([0]);
  }
  held.addChild(basis.createNode(name).setMesh(netz).setSkin(haut));
  return n.idx.length / 3;
}

/** Jackenbild heller, der blaugraue Besatz wird das Oliv des Zielbilds. Seine hellen Stiche standen auf der Schulter als weisse Punkte und gehen auf Fadenton. */
async function oliv(b) {
  const { data, info } = await b.modulate({ brightness: 1.25, saturation: .85 }).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) { const [r, g, bl] = data.subarray(i, i + 3), x = i / 3 % info.width / info.width, y = Math.floor(i / 3 / info.width) / info.height, besatz = GRUEN.some(([u0, v0, u1, v1]) => x >= u0 && x < u1 && y >= v0 && y < v1), a = besatz ? 1 : klemme((g - r + 1) / 7); if (!a) continue; const l = .3 * r + .59 * g + .11 * bl; [.96, .97, .67].forEach((t, k) => { data[i + k] = Math.min(255, data[i + k] * (1 - a) + (l > 62 ? 62 + (l - 62) * .3 : l) * t * .88 * a); }); }
  const weich = await sharp(Buffer.from(data), { raw: info }).blur(info.width / 90).raw().toBuffer(), hell = (d, i) => .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  for (const [u0, v0, u1, v1] of GRUEN) for (let y = Math.floor(v0 * info.height); y < v1 * info.height; y++) for (let x = Math.floor(u0 * info.width); x < u1 * info.width; x++) {
    const i = (y * info.width + x) * 3, l = hell(data, i), m = hell(weich, i) * 1.06; if (l > m) for (let k = 0; k < 3; k++) data[i + k] = Math.round(weich[i + k] * (m + (l - m) * .2) / hell(weich, i));
    // Der glatte Rest bekommt Flecken, der Schulterbesatz ist wie im Zielbild ausgeblichener als die Kapuze.
    const f = 1 + .22 * wolken(x / info.width, y / info.height, 31, 4) + .12 * wolken(x / info.width, y / info.height, 37, 14), bleich = y > .375 * info.height && u0 === .75 ? [1.34, 1.26, 1.2] : [1.04, 1, 1]; for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round(data[i + k] * f * bleich[k]));
  }
  return sharp(data, { raw: info });
}
/** Grüne Felder im Jackenbild (Anteile): Kapuze und Schulterbesatz, Saumstreifen. */
const GRUEN = [[.75, 0, 1, .5625], [.3, .5625, .55, .6875]];
/** Leinwandbindung mit ungleich dicken Fäden, nahtlos. Rot = Fadenhöhe (Mittel 0,5), Grün = Wolken der Verwitterung. */
const FADENBILD = 512, KACHEL = .12, FAEDEN = 96;
function gewebe(b, faeden) {
  const hoehe = new Float32Array(b * b), wolke = new Float32Array(b * b), wurf = (i, q) => { const x = Math.sin((((i % faeden) + faeden) % faeden) * 127.1 + q * 311.7) * 43758.5453; return x - Math.floor(x); };
  let m = 0;
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b, U = u * faeden + .32 * wolken(u, v, 41, 4), V = v * faeden + .32 * wolken(u, v, 43, 4), i = Math.floor(U), j = Math.floor(V), kette = (i + j) % 2 === 0;
    const dicke = (k, q, s) => .72 + .3 * wurf(k, q) + .22 * Math.max(0, wolken(u, v, q + 7, 2) * s), rund = (t, d) => Math.sqrt(Math.max(0, 1 - ((t - .5) * 2 / d) ** 2)), bogen = t => .62 + .38 * Math.sin(Math.PI * t);
    const a = rund(U - i, dicke(i, 1, 1)) * (kette ? bogen(V - j) : .42), c = rund(V - j, dicke(j, 2, 1)) * (kette ? .42 : bogen(U - i));
    hoehe[y * b + x] = Math.max(a, c) * (.86 + .28 * (kette ? wurf(i, 3) : wurf(j, 4))); m += hoehe[y * b + x] / (b * b);
    wolke[y * b + x] = klemme(.5 + .42 * wolken(u, v, 17) + .2 * wolken(u, v, 19, 4));
  }
  for (let i = 0; i < hoehe.length; i++) hoehe[i] = klemme(.5 + (hoehe[i] - m) * .8);
  return { hoehe, wolke };
}
/** Zweite UV-Spur in echter Grösse: je Bildinsel ein Massstab, sonst wäre der Faden an der Kapuze dreimal so fein wie am Rücken. `RASTER` hält die Werte für die Packung unter 1. */
const RASTER = 16;
function massspur(n, w, h) {
  const eltern = Uint32Array.from({ length: n.pos.length / 3 }, (_, i) => i), wurzelVon = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; }, insel = new Map(), aus = new Array(eltern.length * 2);
  for (let t = 0; t < n.idx.length; t += 3) for (const k of [1, 2]) eltern[wurzelVon(n.idx[t])] = wurzelVon(n.idx[t + k]);
  const p = i => n.pos.slice(3 * i, 3 * i + 3), q = i => [n.uv[2 * i] * w, n.uv[2 * i + 1] * h];
  for (let t = 0; t < n.idx.length; t += 3) {
    const [a, b, c] = n.idx.slice(t, t + 3), k = wurzelVon(a), g = insel.get(k) ?? { raum: 0, bild: 0, u: Infinity, v: Infinity }, [A, B, C] = [q(a), q(b), q(c)]; insel.set(k, g);
    g.raum += Math.hypot(...kreuz(sub(p(b), p(a)), sub(p(c), p(a)))); g.bild += Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])); g.u = Math.min(g.u, A[0], B[0], C[0]); g.v = Math.min(g.v, A[1], B[1], C[1]);
  }
  for (let i = 0; i < eltern.length; i++) { const g = insel.get(wurzelVon(i)), [u, v] = q(i), m = g?.bild ? Math.sqrt(g.raum / g.bild) / KACHEL / RASTER : 0; aus[2 * i] = m ? (u - g.u) * m : 0; aus[2 * i + 1] = m ? (v - g.v) * m : 0; }
  assert(aus.every(v => v >= 0 && v <= 1), 'Massspur ausserhalb des Rasters: ' + Math.max(...aus)); return aus;
}

// ---- Schattenhülle aus den noch getrennten Teilen: grob je Körperteil, Gewichte der Studie (Vorgabe `renderer`: höchstens 4.000)
const HUELLE = { Kopf: 260, Haargrund: 0, Knoten: 0, BL_Jacke: 760, BL_Kapuze: 260, Kragen: 200, Female_Ranger_Legs: 760, Female_Ranger_Feet: 700, 'Female_Ranger_Arms/MI_Ranger': 200, 'Female_Ranger_Arms/MI_Regular_Female': 300, 'BL_Taschenklappe/Brachland · gewalktes Leder': 180, 'BL_Taschenklappe/Brachland · Wollköper': 160 };
const huelle = leer();
/** Schnürung, Nähte und Knöpfe werfen keinen erkennbaren Schatten: Inseln unter 4 % der Fläche fallen vor dem Vereinfachen weg. */
function grossteile(idx, pos) {
  const v = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), wurz = i => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; }, mass = new Map(); let ganz = 0;
  for (let i = 0; i < idx.length; i += 3) { v[wurz(idx[i])] = wurz(idx[i + 1]); v[wurz(idx[i + 1])] = wurz(idx[i + 2]); }
  const p = i => pos.subarray(3 * i, 3 * i + 3);
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [p(idx[i]), p(idx[i + 1]), p(idx[i + 2])], u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - a[k]), f = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]), q = wurz(idx[i]); mass.set(q, (mass.get(q) ?? 0) + f); ganz += f; }
  return idx.filter((_, i) => mass.get(wurz(idx[i - i % 3])) > .04 * ganz);
}
for (const [teil, sollzahl] of Object.entries(HUELLE)) for (const [k, t] of teile) {
  if (k !== teil && !k.startsWith(teil + '/') ) continue;
  if (!sollzahl) { // Kugel um Haarkappe und Knoten, vereinfacht fielen beide zusammen
    const lo = [9, 9, 9], hi = [-9, -9, -9], ab = huelle.pos.length / 3; for (let i = 0; i < t.n.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], t.n.pos[i]); hi[i % 3] = Math.max(hi[i % 3], t.n.pos[i]); }
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 8; j++) { const w = i / 5 * Math.PI, v = j / 8 * 2 * Math.PI, d = [Math.sin(w) * Math.cos(v), Math.cos(w), Math.sin(w) * Math.sin(v)]; huelle.pos.push(...d.map((x, q) => (lo[q] + hi[q]) / 2 + x * (hi[q] - lo[q]) / 2)); huelle.nor.push(...d); huelle.uv.push(0, 0); huelle.far.push(1, 1, 1); huelle.gel.push(...t.n.gel.slice(0, 4)); huelle.gew.push(...t.n.gew.slice(0, 4)); if (i && j) { const q = ab + i * 9 + j; huelle.idx.push(q, q - 1, q - 9, q - 1, q - 10, q - 9); } }
    continue;
  }
  // Gleiche Orte verschweissen, sonst hält jede UV-Naht das Netz fest.
  const orte = new Map(), z = t.n.pos.length / 3, vertritt = new Uint32Array(z); for (let i = 0; i < z; i++) { const s = t.n.pos.slice(3 * i, 3 * i + 3).map(v => Math.round(v * 1e4)).join(); if (!orte.has(s)) orte.set(s, i); vertritt[i] = orte.get(s); }
  const pos = Float32Array.from(t.n.pos), idx = grossteile(Uint32Array.from(t.n.idx, i => vertritt[i]), pos); let [aus] = MeshoptSimplifier.simplify(idx, pos, 3, sollzahl * 3, .2, ['Prune']);
  const grob = aus.length > sollzahl * 3.6; if (grob) [aus] = MeshoptSimplifier.simplifySloppy(aus, pos, 3, null, sollzahl * 3, .2);
  if (process.env.HUELLE) console.log('Hülle', k, t.n.idx.length / 3, '→', aus.length / 3, grob ? 'grob' : '');
  dazu(huelle, { ...raeume({ ...t.n, lid: undefined, lidn: undefined, idx: [...aus] }) });
}
console.log('Schattenhülle', huelle.idx.length / 3, 'Dreiecke'); assert(huelle.idx.length / 3 <= 4000);
// ---- Haar: Eckfarbe relativ zur gewählten Haarfarbe (`legeWahlAn` setzt sie als Materialfarbe), leicht entsättigt gegen Kupfer im Licht.
const TON = [.5, .73, 1.09], straehnen = gruppe('Haargrund', 'Knoten');
{
  const n = straehnen.n, { n: k, zahl } = baueHaar(kopfroh, grundroh, knotenroh), z = k.pos.length / 3; console.log('Haarkarten', zahl);
  for (let i = 0; i < n.pos.length / 3; i++) { // Kappe und Knoten tragen Strähnen entlang der Höhe, dunkler als die Karten darüber.
    n.uv[2 * i] = (VOLL + .04 + .92 * (Math.atan2(n.pos[3 * i], -n.pos[3 * i + 2]) / Math.PI * 2.5 + 5) % 1 * .92) / FELDER; n.uv[2 * i + 1] = Math.min(.99, Math.max(.01, (n.pos[3 * i + 1] - 1.55) / .24)); n.far.fill(.5, 3 * i, 3 * i + 3);
  }
  dazu(n, { ...k, gel: Array.from({ length: 4 * z }, (_, i) => n.gel[i % 4]), gew: Array.from({ length: 4 * z }, (_, i) => n.gew[i % 4]) });
  for (let i = 0; i < n.far.length; i++) n.far[i] = Math.min(1, n.far[i] * TON[i % 3]);
}

// ---- Kopfbild: Haut, Hände, Augen und zwei Farbfelder in einem Atlas 1536 × 2048. `art` sagt dem Shader, was es ist.
const rohbild = async (t, w, h, aus, ton) => { let s = sharp(Buffer.from(t.getImage())).removeAlpha().toColourspace('srgb'); if (aus) s = s.extract(aus); if (ton) s = s.modulate(ton); return s.resize(w, h, { fit: 'fill' }).raw().toBuffer(); };
const AB = 1536, AH = 2048, felder = { farbe: Buffer.alloc(AB * AH * 3, 255), normale: Buffer.alloc(AB * AH * 3), rau: Buffer.alloc(AB * AH * 3) };
for (let i = 0; i < AB * AH; i++) { felder.normale.set([128, 128, 255], i * 3); felder.rau.set([255, 200, 0], i * 3); }
const setze = (feld, daten, x, y, w, h) => { for (let j = 0; j < h; j++) daten.copy(felder[feld], ((y + j) * AB + x) * 3, j * w * 3, (j + 1) * w * 3); };
const teil = k => { const t = [...teile].filter(([n]) => n === k || n.startsWith(k + '/')); assert.equal(t.length, 1, k); teile.delete(t[0][0]); return t[0][1]; };
const lagen = { farbe: 'getBaseColorTexture', normale: 'getNormalTexture', rau: 'getMetallicRoughnessTexture' };
const kopfnetz = leer(); kopfnetz.lid = []; kopfnetz.lidn = []; kopfnetz.art = [];
/** Inseln des Kopfs: Gesicht, Hals, Lidtaschen, Mund. Links Ausschnitt im Hautbild der Studie, rechts Platz im Atlas (ohne Rand). */
const INSELN = [[[.6412, .1824, .9935, .8513], [16, 16, 1000, 1899]], [[.196, .0261, .565, .2396], [1048, 16, 472, 273]], [[.0118, .3671, .1512, .4526], [1048, 321, 240, 147]], [[.7576, .8636, .9237, .9881], [1320, 321, 200, 150]]];
/** Setzt einen Bildausschnitt samt 14 Punkten Rand gegen Ausbluten in den Verkleinerungsstufen. */
async function ausschnitt(feld, t, [u0, v0, u1, v1], [x, y, w, h], ziel) {
  const [gb, gh] = t.getSize(), rand = 14, pu = (u1 - u0) * gb / w, pv = (v1 - v0) * gh / h, links = Math.max(0, Math.round(u0 * gb - rand * pu)), oben = Math.max(0, Math.round(v0 * gh - rand * pv));
  const b = await rohbild(t, w + 2 * rand, h + 2 * rand, { left: links, top: oben, width: Math.min(gb - links, Math.round((w + 2 * rand) * pu)), height: Math.min(gh - oben, Math.round((h + 2 * rand) * pv)) });
  setze(feld, feld === 'farbe' ? hautbild(b, ziel) : b, x - rand, y - rand, w + 2 * rand, h + 2 * rand);
}
function kopfinseln(n) {
  for (let i = 0; i < n.uv.length; i += 2) {
    const [u, v] = [n.uv[i], n.uv[i + 1]], insel = INSELN.find(([[a, b, c, d]]) => u > a - .001 && u < c + .001 && v > b - .001 && v < d + .001);
    if (!insel) { n.uv[i] = 1420 / AB; n.uv[i + 1] = 400 / AH; continue; } // zwei verdeckte Tränenpunkte
    const [[a, b, c, d], [x, y, w, h]] = insel; n.uv[i] = (x + (u - a) / (c - a) * w) / AB; n.uv[i + 1] = (y + (v - b) / (d - b) * h) / AH;
  }
}
/**
 * Das Hautbild der Studie trägt vor beiden Ohren gemalte Haarsträhnen, die ohne Haar darüber wie Narben aussehen. Das Feld wird
 * vom Rand her aufgefüllt (Ausgleich mit den vier Nachbarn), darüber liegt die feine Zeichnung der Wange daneben.
 */
function entstraehne(n) {
  const FELD = [[508, 700], [508, 648], [560, 628], [596, 600], [630, 566], [664, 520], [735, 470], [830, 462], [870, 560], [770, 590], [712, 650], [640, 676], [570, 700]], SPIEGEL = 2 * 965.5;
  const x0 = 500, x1 = 880, y0 = 440, y1 = 720, w = x1 - x0, h = y1 - y0;
  for (const unten of [false, true]) {
    const oy = y => unten ? Math.round(SPIEGEL - y) : y, insel = new Uint8Array(w * h), innen = new Uint8Array(w * h), F = felder.farbe, ort = (x, y) => 3 * (oy(y + y0) * AB + x + x0);
    for (let t = 0; t < n.idx.length; t += 3) {
      const U = [0, 1, 2].map(k => [n.uv[2 * n.idx[t + k]] * AB - x0, (unten ? SPIEGEL - n.uv[2 * n.idx[t + k] + 1] * AH : n.uv[2 * n.idx[t + k] + 1] * AH) - y0]), A = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (!A) continue;
      for (let y = Math.max(0, Math.floor(Math.min(...U.map(u => u[1])))); y < Math.min(h, Math.max(...U.map(u => u[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(...U.map(u => u[0])))); x < Math.min(w, Math.max(...U.map(u => u[0]))); x++) {
        const b = ((x + .5 - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (y + .5 - U[0][1])) / A, c = ((U[1][0] - U[0][0]) * (y + .5 - U[0][1]) - (x + .5 - U[0][0]) * (U[1][1] - U[0][1])) / A; if (b >= 0 && c >= 0 && b + c <= 1) insel[y * w + x] = 1;
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let d = false; for (let a = 0, b = FELD.length - 1; a < FELD.length; b = a++) { const [xa, ya] = FELD[a], [xb, yb] = FELD[b]; if ((ya > y + y0) !== (yb > y + y0) && x + x0 < (xb - xa) * (y + y0 - ya) / (yb - ya) + xa) d = !d; } innen[y * w + x] = d ? 1 : 0; }
    for (let n = 0; n < 3; n++) { const v = insel.slice(); for (let o = w + 1; o < w * h - w - 1; o++) if (innen[o] && (v[o - 1] || v[o + 1] || v[o - w] || v[o + w])) insel[o] = 1; } // Naht mitnehmen
    const alt = new Float32Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) alt[3 * (y * w + x) + k] = F[ort(x, y) + k];
    const neu = Float32Array.from(alt), RAND = 3; // Randwert als Mittel über 7 Punkte, sonst zieht jede Pore einen Streifen.
    for (let y = RAND; y < h - RAND; y++) for (let x = RAND; x < w - RAND; x++) if (!innen[y * w + x]) for (let k = 0; k < 3; k++) { let s = 0, m = 0; for (let j = -RAND; j <= RAND; j++) for (let i = -RAND; i <= RAND; i++) { const o = (y + j) * w + x + i; if (insel[o] && !innen[o]) { s += alt[3 * o + k]; m++; } } if (m) neu[3 * (y * w + x) + k] = s / m; }
    for (let lauf = 0; lauf < 900; lauf++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (!innen[o] || !insel[o]) continue; for (let k = 0; k < 3; k++) { let s = 0, m = 0; for (const q of [o - 1, o + 1, o - w, o + w]) if (insel[q]) { s += neu[3 * q + k]; m++; } if (m) neu[3 * o + k] += 1.8 * (s / m - neu[3 * o + k]); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (!innen[o] || !insel[o]) continue; // Zeichnung aus der Wange: 90 × 60 Punkte gespiegelt wiederholt, gekappt, damit kein Fleck ein Muster bildet.
      const falte = (v, l) => { const q = v % (2 * l); return q < l ? q : 2 * l - 1 - q; }, qx = 640 + falte(x, 90), qy = 730 + falte(y, 60);
      for (let k = 0; k < 3; k++) { let s = 0; for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) s += F[3 * (oy(qy + j) * AB + qx + i) + k] / 25; F[ort(x, y) + k] = Math.max(0, Math.min(255, Math.round(neu[3 * o + k] + Math.max(-5, Math.min(5, F[3 * (oy(qy) * AB + qx) + k] - s))))); } }
  }
}
/** Kehle und Unterkiefer liegen auf einer eigenen Bildinsel mit aufgemaltem Schatten. Neben der helleren Wange stand die Naht am Hals wie eine Narbe. */
async function glaetteKehle(n) {
  const [x0, y0, w, h] = INSELN[1][1], F = felder.farbe, R = 14, ort = (x, y) => 3 * ((y + y0) * AB + x + x0), T = [0, 0, 0]; let polygone = '';
  // Grundton: der Kiefer auf der Bildinsel des Gesichts. Die Wange ist röter, damit wurde der Hals rosa.
  const kiefer = []; for (let i = 0; i < n.pos.length / 3; i++) { const [x, y, z] = n.pos.slice(3 * i, 3 * i + 3), u = Math.round(n.uv[2 * i] * AB), v = Math.round(n.uv[2 * i + 1] * AH); if (y > 1.55 && y < 1.578 && Math.abs(x) > .035 && z < 0 && u < 1016) kiefer.push(3 * (v * AB + u)); }
  assert(kiefer.length > 20, 'Kieferton fehlt'); for (const o of kiefer) for (let k = 0; k < 3; k++) T[k] += F[o + k] / kiefer.length;
  for (let t = 0; t < n.idx.length; t += 3) { const e = [0, 1, 2].map(k => [n.uv[2 * n.idx[t + k]] * AB - x0, n.uv[2 * n.idx[t + k] + 1] * AH - y0]); if (e.every(([x, y]) => x > -4 && x < w + 4 && y > -4 && y < h + 4)) polygone += `<polygon points="${e.map(v => v.join()).join(' ')}"/>`; }
  assert(polygone, 'Insel der Kehle fehlt');
  const maske = await sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#000"/><g fill="#fff">${polygone}</g></svg>`)).removeAlpha().extractChannel(0).raw().toBuffer(), alt = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) alt[3 * (y * w + x) + k] = F[ort(x, y) + k];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = [0, 0, 0]; let m = 0; for (let j = -R; j <= R; j += 2) for (let i = -R; i <= R; i += 2) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= w || v >= h || maske[v * w + u] < 128) continue; m++; for (let k = 0; k < 3; k++) s[k] += alt[3 * (v * w + u) + k]; }
    const drin = maske[y * w + x] >= 128; for (let k = 0; k < 3; k++) { const grund = m ? s[k] / m : T[k]; F[ort(x, y) + k] = Math.max(0, Math.min(255, Math.round(T[k] + .4 * (grund - T[k]) + (drin ? Math.max(-7, Math.min(7, alt[3 * (y * w + x) + k] - grund)) : 0)))); }
  }
}
/** Sommersprossen und leichte Röte auf Nase und Wangen, wie im Zielbild. Verteilt im Raum statt im Bild, deshalb ohne Naht und Verzerrung. */
function sprenkle(n) {
  const zufall = (x, y, z, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453; return h - Math.floor(h); }, fertig = new Uint8Array(AB * AH);
  const dichte = ([x, y, z]) => z > -.02 ? 0 : Math.max(Math.exp(-(((Math.abs(x) - .034) / .022) ** 2) - ((y - 1.624) / .017) ** 2), .8 * Math.exp(-((x / .016) ** 2) - ((y - 1.632) / .02) ** 2), .16 * Math.exp(-((x / .06) ** 2) - ((y - 1.655) / .06) ** 2));
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], P = e.map(i => n.pos.slice(3 * i, 3 * i + 3)), U = e.map(i => [n.uv[2 * i] * AB, n.uv[2 * i + 1] * AH]), A = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]);
    if (!A || U.some(u => u[0] > 1030) || Math.max(...P.map(dichte)) < .01) continue;
    for (let y = Math.floor(Math.min(...U.map(u => u[1]))); y <= Math.max(...U.map(u => u[1])); y++) for (let x = Math.floor(Math.min(...U.map(u => u[0]))); x <= Math.max(...U.map(u => u[0])); x++) {
      const px = x + .5, py = y + .5, b = ((px - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (py - U[0][1])) / A, c = ((U[1][0] - U[0][0]) * (py - U[0][1]) - (px - U[0][0]) * (U[1][1] - U[0][1])) / A, a = 1 - b - c, o = y * AB + x;
      if (a < -.001 || b < -.001 || c < -.001 || fertig[o]) continue; fertig[o] = 1;
      const p = [0, 1, 2].map(k => a * P[0][k] + b * P[1][k] + c * P[2][k]), d = dichte(p); let fleck = 0;
      for (const [zelle, anteil, gross] of [[.0024, .62, .00062], [.0055, .3, .00115]]) { const g = p.map(v => Math.floor(v / zelle)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
        const z = [g[0] + i, g[1] + j, g[2] + k]; if (zufall(...z, 1) > anteil * Math.sqrt(d)) continue;
        const r = Math.hypot(...z.map((v, q) => (v + zufall(...z, 2 + q)) * zelle - p[q])), rad = gross * (.55 + .7 * zufall(...z, 6)); fleck = Math.max(fleck, 1.15 * klemme(1.5 * (1 - r / rad)) * (.35 + .65 * zufall(...z, 7)) * Math.min(1, .35 + d)); } }
      const roet = .12 * d; [1 - .2 * fleck, (1 - .42 * fleck) * (1 - .07 * roet), (1 - .5 * fleck) * (1 - .09 * roet)].forEach((f, k) => { felder.farbe[3 * o + k] = Math.round(felder.farbe[3 * o + k] * f); });
    }
  }
}
/** Gemalte Übergänge im Raum: Schatten unter den Brauen, Ansatzhaar auf der Stirn, Lippenrot, zwei Male auf der Wange. `f(p, farbe)` liefert je Bildpunkt drei Faktoren oder `null`. */
function bemale(n, f) {
  const fertig = new Uint8Array(AB * AH);
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], P = e.map(i => n.pos.slice(3 * i, 3 * i + 3)); if (P[0][1] < 1.5) continue;
    const U = e.map(i => [n.uv[2 * i] * AB, n.uv[2 * i + 1] * AH]), A = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (!A || U.some(u => u[0] > 1030)) continue;
    for (let y = Math.floor(Math.min(...U.map(u => u[1]))); y <= Math.max(...U.map(u => u[1])); y++) for (let x = Math.floor(Math.min(...U.map(u => u[0]))); x <= Math.max(...U.map(u => u[0])); x++) {
      const px = x + .5, py = y + .5, b = ((px - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (py - U[0][1])) / A, c = ((U[1][0] - U[0][0]) * (py - U[0][1]) - (px - U[0][0]) * (U[1][1] - U[0][1])) / A, a = 1 - b - c, o = y * AB + x;
      if (a < -.001 || b < -.001 || c < -.001 || fertig[o]) continue; fertig[o] = 1; const w = f([0, 1, 2].map(k => a * P[0][k] + b * P[1][k] + c * P[2][k]), felder.farbe.subarray(3 * o, 3 * o + 3)); if (w) for (let k = 0; k < 3; k++) felder.farbe[3 * o + k] = Math.min(255, Math.round(felder.farbe[3 * o + k] * w[k]));
    }
  }
}
const ansatzfeld = (() => { const Z = .006, m = new Map(), s = (a, b, c) => a + ',' + b + ',' + c; for (let i = 0; i < grundroh.length; i += 3) { const p = grundroh.slice(i, i + 3), k = s(...p.map(v => Math.floor(v / Z))); (m.get(k) ?? m.set(k, []).get(k)).push(p); }
  return p => { const g = p.map(v => Math.floor(v / Z)); let d = 9; for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) for (let k = -3; k < 4; k++) for (const q of m.get(s(g[0] + i, g[1] + j, g[2] + k)) ?? []) d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); return d; }; })();
const MALE = [[.0468, 1.615, .0011, .0021], [.0488, 1.589, .0009, .001]]; // Lage nach dem Zielbild, Halbachsen
function hautuebergang([x, y, z], c) {
  let w = [1, 1, 1]; const mal = (t, a) => { w = w.map((v, k) => v * (1 - a + a * t[k])); };
  if (z < -.03 && Math.abs(x) < .06) { const m = brauenlinie(x); if (m !== null && Math.abs(y - m) < .012) mal([.5, .45, .42], .8 * Math.exp(-(((y - m) / .0027) ** 2)) * stufe(.007, .014, Math.abs(x)) * stufe(.057, .046, Math.abs(x))); }
  const d = ansatzfeld([x, y, z]); if (d < .014) mal([.4, .34, .31], .88 * stufe(.013, .001, d) * (.62 + .38 * krume([x * 3, y, z * 3], .0016, 3)));
  if (z < -.06 && Math.abs(x) < .03 && y > 1.568 && y < 1.6) { // Umriss der Lippen aus der Messung: Mundlinie 68,5 mm unter den Pupillen, 8,5 mm hoch, 10,5 mm tief
    const dy = y - 1.5839, q = Math.max(0, 1 - (x / .0262) ** 2), rand = dy > 0 ? .0085 * q ** .7 : .0105 * q ** .6; mal([.9, .77, .81], stufe(rand + .0004, rand - .0012, Math.abs(dy)));
  }
  for (const [mx, my, a, b] of MALE) if (z < 0) { const d = Math.hypot((x - mx) / a, (y - my) / b); if (d < 1.4) mal([.5, .4, .38], stufe(1.3, .6, d)); }
  return w;
}
function kopfteil(t, art, [x, y, w, h], [u0, v0, u1, v1], farbe = true) {
  const z = t.n.pos.length / 3; for (let i = 0; i < z; i++) { const u = klemme((t.n.uv[2 * i] - u0) / (u1 - u0)), v = klemme((t.n.uv[2 * i + 1] - v0) / (v1 - v0)); t.n.uv[2 * i] = (x + u * w) / AB; t.n.uv[2 * i + 1] = (y + v * h) / AH; }
  if (!farbe) t.n.far.fill(1); dazu(kopfnetz, { ...t.n, lid: t.n.lid ?? new Array(3 * z).fill(0), lidn: t.n.lidn ?? new Array(3 * z).fill(0), art: new Array(z).fill(art) });
}
{
  const kopf = teil('Kopf'), hand = teil('Female_Ranger_Arms/MI_Regular_Female'), HU = [.32, .03, .56, .31], HF = [1048, 500, 246, 287];
  // Die Hand bekommt die mittlere Farbe der Wangen, sonst sitzt am Ärmel eine fremde Haut.
  const [gb, gh] = kopf.mat.getBaseColorTexture().getSize(), wange = mittelfarbe(await rohbild(kopf.mat.getBaseColorTexture(), 64, 64, { left: Math.round(.86 * gb), top: Math.round(.4 * gh), width: Math.round(.06 * gb), height: Math.round(.05 * gh) }));
  for (const [feld, hole] of Object.entries(lagen)) {
    for (const [von, nach] of INSELN) await ausschnitt(feld, kopf.mat[hole](), von, nach);
    await ausschnitt(feld, hand.mat[hole](), HU, HF, wange);
  }
  const stark = kopf.mat.getNormalScale(); if (stark !== 1) for (let i = 0; i < felder.normale.length; i++) if (i % 3 < 2) felder.normale[i] = Math.max(0, Math.min(255, Math.round(128 + (felder.normale[i] - 128) * stark)));
  kopfinseln(kopf.n); kopfteil(kopf, 1, [0, 0, AB, AH], [0, 0, 1, 1]); kopfteil(hand, 1, HF, HU);
  entstraehne(kopf.n); await glaetteKehle(kopf.n); sprenkle(kopf.n); bemale(kopf.n, hautuebergang);
  const augeL = teil('Augapfel_L'), augeR = teil('Augapfel_R');
  // Das Augenbild zeigt beide Augen und ihre Rückseiten, die Iris misst darin nur 38 Punkte. Ausschnitt um die rechte Iris, beide Augen legen ihre eigene Mitte darauf.
  const IRIS = { L: [.266, .264], R: [.2915, .7365] }, HALB = .2, fenster = ([u, v]) => [u - HALB, v - HALB, u + HALB, v + HALB], [ab0, ah0] = augeR.mat.getBaseColorTexture().getSize();
  const augbild = await rohbild(augeR.mat.getBaseColorTexture(), 440, 440, { left: Math.round((IRIS.R[0] - HALB) * ab0), top: Math.round((IRIS.R[1] - HALB) * ah0), width: Math.round(2 * HALB * ab0), height: Math.round(2 * HALB * ah0) });
  { // Weiches Himmelslicht über der Pupille wie im Zielbild. Das Richtungslicht des Spiels trifft die Hornhaut selten genau dort.
    const n = augeR.n, um = []; for (let i = 0; i < n.pos.length / 3; i++) { const du = n.uv[2 * i] - IRIS.R[0], dv = n.uv[2 * i + 1] - IRIS.R[1]; if (Math.hypot(du, dv) < .06 && n.pos[3 * i + 2] < -.06) um.push([n.pos[3 * i], n.pos[3 * i + 1], du, dv]); }
    const m = [0, 1, 2, 3].map(k => um.reduce((a, b) => a + b[k], 0) / um.length); let yy = 0, yv = 0, yu = 0; for (const u of um) { const d = u.map((v, k) => v - m[k]); yy += d[1] * d[1]; yv += d[1] * d[3]; yu += d[1] * d[2]; }
    const mm = Math.abs(yv / yy) / 1000 * 440 / (2 * HALB), hoch = Math.sign(yv); console.log('Auge:', um.length, 'Ecken, Punkte je mm', mm.toFixed(2), 'hoch', hoch, 'schräg', (yu / yv).toFixed(2));
    for (let y = 0; y < 440; y++) for (let x = 0; x < 440; x++) {
      const i = 3 * (y * 440 + x), dx = (x + .5 - 220) / mm, dy = hoch * (y + .5 - 220) / mm, l = Math.hypot(dx, dy), glanz = .92 * stufe(1, .4, Math.hypot(dx / 1.5, (dy - 1.9) / 1)), innen = stufe(6.4, 5.8, l);
      // Iris braun-oliv und nach oben dunkler, Lederhaut elfenbein statt rosa; der rote Ring der Vorlage liegt unter dem Lid nicht verdeckt.
      const ton = innen * (.66 + .3 * stufe(2.5, -4, dy)), grau = .3 * augbild[i] + .59 * augbild[i + 1] + .11 * augbild[i + 2], leder = [1.0, .95, .89];
      for (let k = 0; k < 3; k++) augbild[i + k] = Math.round((augbild[i + k] * ton + (1 - innen) * .84 * (.45 * augbild[i + k] + .55 * grau * leder[k])) * (1 - glanz) + [206, 212, 218][k] * glanz);
    }
  }
  setze('farbe', augbild, 1064, 840, 440, 440);
  const fuelle = (x, y, w, h, rau) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) felder.rau.set([255, Math.round(rau * 255), 0], (j * AB + i) * 3); };
  fuelle(1050, 826, 468, 468, .16); fuelle(1050, 1320, 200, 400, .6);
  for (const [a, k] of [[augeL, 'L'], [augeR, 'R']]) kopfteil(a, .5, [1064, 840, 440, 440], fenster(IRIS[k]));
  const brauen = teil('Brauen und Wimpern'); for (let i = 0; i < brauen.n.far.length; i += 3) { const l = (brauen.n.far[i] + brauen.n.far[i + 1] + brauen.n.far[i + 2]) / 3 / hell; [.8, 1.05, 1.25].forEach((ton, q) => { brauen.n.far[i + q] = .5 * Math.min(1, l * ton); }); } kopfteil(brauen, 0, [1150, 1500, 1, 1], [0, 0, 1, 1]);
}
const fertig = async (daten, w, h, name, guete) => basis.createTexture(name).setMimeType('image/webp').setImage(new Uint8Array(await sharp(daten, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: guete, smartSubsample: true }).toBuffer()));
const kopfbild = { farbe: await fertig(felder.farbe, AB, AH, 'Kopf Farbe', 90), normale: await fertig(felder.normale, AB, AH, 'Kopf Normale', 80), rau: await fertig(felder.rau, AB, AH, 'Kopf Rauheit', 78) };

// ---- Kleidung: gekachelte Stoffe vertragen keinen Atlas. Sie liegen als Stapel 512 × (512 · Lagen) in der Datei,
// `src/spieler/lagenstoff.ts` macht daraus eine Bildreihe mit eigener Wiederholung je Lage.
const LG = 512, kleid = leer(), stapel = { farbe: [], normale: [], rau: [] }; kleid.lage = [];
for (const [schluessel, ...namen] of [['Köper', 'Female_Ranger_Legs', 'BL_Taschenklappe/Brachland · Wollköper', 'Innenkapuze'], ['Fettleder', 'Female_Ranger_Feet', 'BL_Taschenklappe/Brachland · gewalktes Leder'], ['Leinen', 'Kragen'], ['Ranger', 'Female_Ranger_Arms/MI_Ranger'], ['Holz', 'BL_Faltmass'], ['Messing', 'BL_Taschenklappe/Brachland · mattes Messing']]) {
  const lage = stapel.farbe.length; let mat;
  for (const n of namen) { const t = teil(n); mat ??= t.mat; dazu(kleid, { ...t.n, lid: undefined, lidn: undefined, lage: new Array(t.n.pos.length / 3).fill(lage) }); }
  const ft = mat.getBaseColorTexture(), nt = mat.getNormalTexture(), rt = mat.getMetallicRoughnessTexture(), k = mat.getNormalScale();
  if (schluessel === 'Köper' || schluessel === 'Fettleder') { for (const [k, b] of Object.entries(stoffkachel(schluessel, LG))) stapel[k].push(b); continue; }
  const fb = ft ? await rohbild(ft, LG, LG, null, schluessel === 'Ranger' ? { saturation: .55, brightness: .85 } : null) : Buffer.alloc(LG * LG * 3, 255);
  if (schluessel === 'Leinen') { // Gewachster Faden im Stoffton: Helle Stiche zeichneten sonst jede Falte nach. Das Relief bleibt.
    const h = i => .3 * fb[i] + .59 * fb[i + 1] + .11 * fb[i + 2]; let m = 0; for (let i = 0; i < fb.length; i += 3) m += h(i) / (fb.length / 3);
    for (let i = 0; i < fb.length; i += 3) { const l = h(i), z = m * 1.12; if (l > z) for (let q = 0; q < 3; q++) fb[i + q] = Math.round(fb[i + q] * (z + (l - z) * .15) / l); }
  }
  // Der Kragen trägt dasselbe Gewebe wie die Jacke, in seine Kachel (rund 25 cm) gerechnet: Fäden 2 mm, gröber als echt, damit ein Bildpunkt sie noch trennt.
  const tuch = schluessel === 'Leinen' ? gewebe(LG, 128) : null;
  if (tuch) for (let i = 0; i < LG * LG; i++) {
    const alt = stufe(.42, .7, tuch.wolke[i]), h = tuch.hoehe[i], f = (.72 + .56 * h) * (.84 + .3 * alt), ab = .5 * alt * stufe(.5, .85, h), l = (.3 * fb[3 * i] + .59 * fb[3 * i + 1] + .11 * fb[3 * i + 2]) * f * 1.22;
    [1.07, 1, .86].forEach((t, q) => { fb[3 * i + q] = Math.min(255, Math.round(fb[3 * i + q] * f * (1 - ab) + l * t * ab)); });
  }
  stapel.farbe.push(fb);
  const nb = nt ? await rohbild(nt, LG, LG) : Buffer.alloc(LG * LG * 3); for (let i = 0; i < nb.length; i += 3) { const v = nt ? [(nb[i] / 127.5 - 1) * k, (nb[i + 1] / 127.5 - 1) * k, nb[i + 2] / 127.5 - 1] : [0, 0, 1], l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) nb[i + q] = Math.round((v[q] / l + 1) * 127.5); }
  if (tuch) for (let y = 0; y < LG; y++) for (let x = 0; x < LG; x++) {
    const h = (a, c) => tuch.hoehe[((y + c + LG) % LG) * LG + (x + a + LG) % LG], i = 3 * (y * LG + x), z = nb[i + 2] / 127.5 - 1, v = eins([nb[i] / 127.5 - 1 + z * .55 * (h(-1, 0) - h(1, 0)), nb[i + 1] / 127.5 - 1 + z * .55 * (h(0, 1) - h(0, -1)), z]); for (let q = 0; q < 3; q++) nb[i + q] = Math.round((v[q] + 1) * 127.5);
  }
  stapel.normale.push(nb);
  const rb = rt ? await rohbild(rt, LG, LG) : Buffer.alloc(LG * LG * 3, 255); for (let i = 0; i < rb.length; i += 3) { rb[i + 1] = Math.round(rb[i + 1] * mat.getRoughnessFactor()); rb[i + 2] = Math.round(rb[i + 2] * mat.getMetallicFactor()); }
  stapel.rau.push(rb);
}
gruppe('BL_Faltmassgelenk');
const stapelhoehe = LG * stapel.farbe.length, stoffbild = {}; for (const [k, guete] of [['farbe', 84], ['normale', 86], ['rau', 80]]) stoffbild[k] = await fertig(Buffer.concat(stapel[k]), LG, stapelhoehe, 'Lagen ' + k, guete);

const webbild = async () => { const { hoehe, wolke } = gewebe(FADENBILD, FAEDEN), d = Buffer.alloc(FADENBILD ** 2 * 3); for (let i = 0; i < hoehe.length; i++) d.set([255 * hoehe[i], 255 * wolke[i], 128], 3 * i); return fertig(d, FADENBILD, FADENBILD, 'Gewebe', 62); };
const haarkarte = async () => { const { d, b, h } = await haarbild(); return basis.createTexture('Haarkarte').setMimeType('image/webp').setImage(new Uint8Array(await sharp(d, { raw: { width: b, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toBuffer())); };
const vorlage = (rau, metall = 0) => ({ getDoubleSided: () => true, getMetallicFactor: () => metall, getRoughnessFactor: () => rau, getNormalScale: () => 1, getBaseColorTexture: () => null, getNormalTexture: () => null, getMetallicRoughnessTexture: () => null });
const soll = [
  ['Kopf', 'MI_Superhero_Kopfatlas', { n: kopfnetz, mat: vorlage(1) }, { bilder: kopfbild }],
  ['Haar_Long', 'MI_Hair_Straehnen', straehnen, { beidseitig: true, rau: .62, bilder: { farbe: await haarkarte(), normale: null, rau: null }, maske: .4 }],
  ['Female_Ranger_Body', 'Brachland Segeltuch und Loden', gruppe('BL_Jacke', 'BL_Kapuze', 'BL_Kapuzenfutter', 'BL_Kapuzenfalz_und_Naht', 'BL_Halsbeleg', 'BL_Ellenbogenflicken', 'BL_Flickstiche'), { breite: 1536, wandel: oliv, web: await webbild() }],
  ['Female_Ranger_Feet', 'Brachland Lagenstoff', { n: kleid, mat: vorlage(1, 1) }, { bilder: stoffbild }],
];
assert.equal(teile.size, 0, 'Nicht übernommen: ' + [...teile.keys()]);
let summe = 0;
for (const [name, mat, g, wie] of soll) summe += await lege(name, mat, g, wie);
const schatten = await lege('Schattenhuelle', 'Schattenhuelle', { n: huelle, mat: vorlage(1) }, {});

// ---- Aufräumen, Ecken für den Grafikspeicher ordnen, Normalen und Gewichte packen
await basis.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ pattern: /^(NORMAL|TEXCOORD_[01]|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
basis.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(AUSGABE, basis);
console.table(protokoll.map(([teil, material, vorher, nachher]) => ({ teil, material, vorher, nachher })));
console.log(`${AUSGABE}: ${summe} sichtbare Dreiecke in ${soll.length} Netzen, Schattenhülle ${schatten}, ${((await stat(AUSGABE)).size / 1024).toFixed(0)} KB`);
