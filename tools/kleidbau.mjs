/**
 * D920: Kleidung der Magd als Stoff statt als Hülle. Schnitt und Startlage entstehen hier aus dem Körper (`koerperbau.mjs`), Blender lässt den
 * Stoff fallen (`kleidbau.py`), danach wandert das Ergebnis aus der Ruhehaltung zurück in die Bindepose des Skeletts.
 *
 *   node tools/kleidbau.mjs vor <ordner>            Schnitt, Startlage und Körperbewegung ablegen
 *   m1-sperre.sh blender -b -P tools/kleidbau.py -- <ordner>
 *   node tools/kleidbau.mjs nach <ordner> <ziel>    Ergebnis in die Bindepose, je Teil eine Datei `<ziel>/<teil>.json.gz`
 *   node tools/kleidbau.mjs uebertrage <teil> <von> <ziel>   Fertiges Teil einer anderen Figur auf diesen Körper ziehen (D929)
 *
 * Der Stoff fällt um die Haltung aus `Idle`: Die Falten entstehen bei hängenden Armen, so wie die Figur im Gespräch steht. Meter, vorn −z.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { baueKoerper, gelenkorte } from './koerperbau.mjs';
import { teile } from './menschkopf.mjs';

/** Körper der Magd: 45 Jahre liegen auf MPFBs Reihe zwischen jung (25) und alt (90) bei 0,31. Ein Viertel kräftiger als der Durchschnitt. */
/** `KRAFT` 0–1 geht zur stärksten Muskelform (D1354, Schmiedin). */
export const koerperform = (ALT, FUELLE, art = 'female', KRAFT = 0) => ({ formen: [['young', 1 - ALT], ['old', ALT]].flatMap(([a, t]) => [[`macrodetails/caucasian-${art}-${a}`, t], [`macrodetails/universal-${art}-${a}-averagemuscle-averageweight`, t * (1 - FUELLE - KRAFT)], [`macrodetails/universal-${art}-${a}-averagemuscle-maxweight`, t * FUELLE], ...(KRAFT ? [[`macrodetails/universal-${art}-${a}-maxmuscle-averageweight`, t * KRAFT]] : [])]) });
export const MAGDKOERPER = koerperform(.31, .25), GAENGERKOERPER = koerperform(.16, .08); // Brachgängerin: Mitte dreissig, drahtig
export const TAILLE = 1.085, BILDER = 24;
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** `datei`: anderes Skelett mit denselben Gelenknamen (D929). Dessen Bindematrizen tragen die Stauchung der Netze, die Ruhelage kommt darum aus den Gelenken selbst. */
export async function ladeSkelett(datei) {
  await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const basis = (await io.read(datei ?? 'assets/referenz/brachgaengerin.glb')).getRoot(), clips = (await io.read('public/figuren/held/held-clips.glb')).getRoot(), haut = basis.listSkins()[0], gelenke = haut.listJoints();
  const eltern = new Map(); for (const n of basis.listNodes()) for (const k of n.listChildren()) eltern.set(k, n);
  const invers = gelenke.map((g, i) => datei ? new THREE.Matrix4().fromArray(g.getWorldMatrix()).invert() : new THREE.Matrix4().fromArray(haut.getInverseBindMatrices().getElement(i, []))), nr = new Map(gelenke.map((g, i) => [g.getName(), i]));
  /** Bewegung gegen die Bindepose. Ohne Zeitangabe wie bisher das erste Bild.
   * D1574: Für den Schnitttest Drehungen des Gehclips zur Zeit in Sekunden. */
  function haltung(clip, anteil, sekunden = 0) {
    const lokal = gelenke.map(g => ({ t: new THREE.Vector3(...g.getTranslation()), r: new THREE.Quaternion(...g.getRotation()), s: new THREE.Vector3(...g.getScale()) })), a = clips.listAnimations().find(x => x.getName() === clip); assert(a, clip);
    for (const k of a.listChannels()) {
      const o = lokal[nr.get(k.getTargetNode().getName())];
      if (!o) continue;
      const spur = k.getSampler(), werte = spur.getOutput();
      let e = werte.getElement(0, []);
      if (sekunden > 0 && werte.getCount() > 1) {
        const art = spur.getInterpolation();
        assert(['LINEAR', 'STEP'].includes(art), 'Unbekannte Interpolation ' + art);
        const zeit = spur.getInput().getArray();
        const Spur = k.getTargetPath() === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
        const interpolation = art === 'STEP' ? THREE.InterpolateDiscrete : THREE.InterpolateLinear;
        e = new Spur(k.getTargetNode().getName(), zeit, werte.getArray(), interpolation).createInterpolant().evaluate(sekunden);
      }
      if (k.getTargetPath() === 'rotation') o.r.slerp(new THREE.Quaternion(...e), anteil);
      if (!datei && k.getTargetPath() === 'translation') o.t.lerp(new THREE.Vector3(...e), anteil);
    }
    const welt = []; const w = i => welt[i] ??= (() => { const m = new THREE.Matrix4().compose(lokal[i].t, lokal[i].r, lokal[i].s), p = nr.get(eltern.get(gelenke[i])?.getName()); return p === undefined ? m : w(p).clone().multiply(m); })();
    return gelenke.map((_, i) => w(i).clone().multiply(invers[i]));
  }
  const ruhe = haltung('Idle', 0), zurueck = ruhe[0].clone().invert(); ruhe.forEach((m, i) => zurueck.clone().multiply(m).elements.forEach((v, k) => assert(Math.abs(v - (k % 5 ? 0 : 1)) < 2e-3, `Bindepose ${gelenke[i].getName()} ${k} ${v}`)));
  return { orte: datei ? new Map(gelenke.map(g => [g.getName(), g.getWorldTranslation()])) : gelenkorte(haut), nr, haltung: (clip, anteil, sekunden) => haltung(clip, anteil, sekunden).map(m => zurueck.clone().multiply(m)) };
}
export const mische = (g, bilder, nr) => { const e = new Array(16).fill(0); for (const [b, w] of g) bilder[nr.get(b)].elements.forEach((v, k) => { e[k] += v * w; }); return new THREE.Matrix4().fromArray(e); };

/** Suche nach den nächsten Punkten in einem festen Raster. */
export function raster(P, Z = .03) {
  const m = new Map(), s = (a, b, c) => (a + 200) * 160000 + (b + 200) * 400 + c + 200; P.forEach((p, i) => { const k = s(...p.map(v => Math.floor(v / Z))); (m.get(k) ?? m.set(k, []).get(k)).push(i); });
  return (p, wieviele) => { const g = p.map(v => Math.floor(v / Z)); for (let r = 1; r < 9; r++) { const f = []; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const i of m.get(s(g[0] + a, g[1] + b, g[2] + c)) ?? []) f.push([Math.hypot(P[i][0] - p[0], P[i][1] - p[1], P[i][2] - p[2]), i]); if (f.length >= wieviele) return f.sort((x, y) => x[0] - y[0]).slice(0, wieviele); } throw new Error('kein Nachbar bei ' + p); };
}
export function normalen(F, P) { const N = P.map(() => [0, 0, 0]); for (const q of F) { const n = kreuz(sub(P[q[2]], P[q[0]]), sub(P[q[3] ?? q[0]], P[q[1]])); for (const i of q) for (let k = 0; k < 3; k++) N[i][k] += n[k]; } return N.map(eins); }
export function verdichte(F, P) { const m = new Map(), Q = []; return { F: F.map(q => q.map(i => m.get(i) ?? (m.set(i, Q.length), Q.push(P[i]), Q.length - 1))), P: Q, von: [...m.keys()] }; }
function nachbarn(F, z) { const N = Array.from({ length: z }, () => new Set()); for (const q of F) q.forEach((a, j) => { const b = q[(j + 1) % q.length]; N[a].add(b); N[b].add(a); }); return N.map(s => [...s]); }
const rand = F => { const m = new Map(); for (const q of F) q.forEach((a, j) => { const b = q[(j + 1) % q.length], k = Math.min(a, b) * 1e6 + Math.max(a, b); m.set(k, (m.get(k) ?? 0) + 1); }); const r = new Set(); for (const [k, n] of m) if (n === 1) { r.add(Math.floor(k / 1e6)); r.add(k % 1e6); } return r; };

/** Glatter Träger der Kleidung: die Hilfsfläche `helper-tights` von MPFB, einmal unterteilt. */
export function traeger(orte, form = MAGDKOERPER) {
  const k = baueKoerper(form, orte), F = k.F.filter((_, i) => k.gruppe[i] === 'helper-tights'), v = verdichte(F, k.P), t = teile(v.F, v.P), nah = raster(v.P, .05);
  return { koerper: k, F: t.F, P: t.X, N: normalen(t.F, t.X), G: t.X.map(p => gewichte(nah(p, 4), v.von.map(i => k.G[i]))) };
}
export function gewichte(nah, G) { const s = new Map(); for (const [d, i] of nah) for (const [b, w] of G[i]) s.set(b, (s.get(b) ?? 0) + w / (d + .004)); const l = [...s].sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); return l.map(([b, w]) => [b, w / n]); }

/** Halbmesser der gespannten Hülle um den Querschnitt in Höhe `y`, je Winkel (0 = vorn): So überspannt Stoff Gesäss und Schritt. */
export function spannweite(P) {
  const merk = new Map(); return (y, w) => { const s = Math.round(y / .01); if (!merk.has(s)) {
    const Q = P.filter(p => Math.abs(p[1] - s * .01) < .014 && Math.abs(p[0]) < .25).map(p => [p[0], p[2] - .02]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), halb = L => { const h = []; for (const q of L) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); }; merk.set(s, [...halb(Q), ...halb([...Q].reverse())]); }
    const H = merk.get(s), d = [Math.sin(w), -Math.cos(w)]; let r = 0; H.forEach((a, i) => { const b = H[(i + 1) % H.length], e = [b[0] - a[0], b[1] - a[1]], D = d[0] * e[1] - d[1] * e[0]; if (Math.abs(D) < 1e-12) return; const t = (a[0] * e[1] - a[1] * e[0]) / D, u = (a[0] * d[1] - a[1] * d[0]) / D; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) r = Math.max(r, t); }); return r; };
}
const ARM = { y: 1.418, z: .055 }, ELLE = .37, ENDE = .625, SITZ = .485; // Ärmel: Ellenbogen, volle Länge, hochgeschobener Bund
const schub = s => s < ELLE ? s : ELLE + (s - ELLE) * (SITZ - ELLE) / (ENDE - ELLE);
/**
 * Strickjacke: volle Ärmellänge im Schnitt, zusammengeschoben in der Startlage. Den Rest macht der Stoff.
 * Maschenweite rund 15 mm: Mit 7 mm knitterte die Wolle wie Krepp. `nach` unterteilt das Ergebnis einmal glatt.
 */
function jacke(t) {
  const fein = { F: t.F, X: t.P }, halsrand = ([x, y, z]) => 1.487 - .012 * stufe(.02, .09, z) - .088 * stufe(.035, .005, z) * Math.max(0, 1 - Math.abs(x) / .066) - y; // V-Ausschnitt: Der Hemdkragen liegt offen darüber.
  let F = fein.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((s, i) => s + fein.X[i][k], 0) / 4), s = Math.abs(m[0]); return s > .165 && m[1] > 1.25 ? s < ENDE : s < .3 && m[1] > .9 && halsrand(m) > 0; });
  const v = verdichte(F, fein.X); F = v.F; const P = v.P.map(p => [...p]), N = nachbarn(F, P.length), kante = rand(F);
  const radius = Array.from({ length: 34 }, () => [0, 0]); for (const p of t.P) if (Math.abs(p[0]) > .17 && p[1] > 1.25) { const r = radius[Math.floor(Math.abs(p[0]) / .02)]; r[0] += Math.hypot(p[1] - ARM.y, p[2] - ARM.z); r[1]++; }
  const arm = s => { const i = s / .02 - .5, a = Math.floor(i), w = q => { const r = radius[klemme(q, 8, 33)]; return r[1] ? r[0] / r[1] : .035; }; return w(a) * (1 - i + a) + w(a + 1) * (i - a); };
  // Wolle spannt sich über Mulden, statt ihnen zu folgen.
  for (let r = 0; r < 8; r++) { const Q = P.map((p, i) => { const g = N[i].filter(j => !kante.has(i) || kante.has(j)), w = .5 * (p[1] < 1.25 ? 1 : stufe(.24, .15, Math.abs(p[0]))) + (kante.has(i) ? .3 : 0); return p.map((a, k) => a + w * (g.reduce((s, j) => s + P[j][k], 0) / g.length - a)); }); Q.forEach((p, i) => { P[i] = p; }); }
  const spann = spannweite(t.P); P.forEach(p => { const w = stufe(1.1, 1.02, p[1]); if (!w) return; const a = Math.atan2(p[0], -(p[2] - .02)), r = Math.hypot(p[0], p[2] - .02), z = r + w * Math.max(0, spann(p[1], a) - r); p[0] = Math.sin(a) * z; p[2] = .02 - Math.cos(a) * z; });
  const nah = raster(t.P), n0 = normalen(F, P), schnitt = [], start = [], halt = [];
  P.forEach((p, i) => {
    const s = Math.abs(p[0]), armteil = stufe(.15, .21, s) * stufe(1.2, 1.28, p[1]), luft = .012 - .004 * armteil, [, b] = nah(p, 1)[0], tief = dot(sub(p, t.P[b]), t.N[b]); let q = p.map((v, k) => v + t.N[b][k] * Math.max(0, luft - tief) * .8 + n0[i][k] * luft * .3);
    const taille = Math.exp(-(((p[1] - TAILLE) / .02) ** 2)) * (1 - armteil), bund = p[1] > 1.25 ? stufe(ENDE - .025, ENDE - .012, s) : 0, saumrand = stufe(.94, .915, p[1]) * (1 - armteil);
    // Schnitt: weiter als der Körper, am Bund und am Saum gerippt und enger.
    const weit = 1.09 - .09 * bund - .06 * saumrand; schnitt.push(armteil > .5 ? [p[0], ARM.y + (q[1] - ARM.y) * weit, ARM.z + (q[2] - ARM.z) * weit] : [q[0] * weit, TAILLE + (q[1] - TAILLE) * 1.05, .02 + (q[2] - .02) * weit]);
    if (s > .2 && p[1] > 1.25) { const x = schub(s), r = Math.hypot(q[1] - ARM.y, q[2] - ARM.z) || 1, w = stufe(ELLE, ELLE + .05, s) * (1 - bund), neu = r - arm(s) + arm(x) + w * .007 * (1 + Math.sin(2 * Math.PI * (s - ELLE) / .037)) - bund * .003; q = [Math.sign(q[0]) * x, ARM.y + (q[1] - ARM.y) * neu / r, ARM.z + (q[2] - ARM.z) * neu / r]; }
    if (taille > .01) q = q.map((v, k) => v - t.N[b][k] * .006 * taille); start.push(q); halt.push(Math.max(bund, taille > .75 ? 1 : 0, (1 - armteil) * stufe(.06, .025, halsrand(p)))); // Der Ausschnitt ruht auf den Schultern.
  });
  // Bildkarte in Metern: Rumpf nach Winkel und Höhe, Ärmel nach Winkel und Länge. Die Naht liegt am Armloch und hinten.
  const karte = F.map(q => { const m = q.reduce((s, i) => s + (P[i][1] > 1.25 ? Math.abs(P[i][0]) : 0), 0) / 4 > .178, w = q.map(i => m ? Math.atan2(P[i][1] - ARM.y, ARM.z - P[i][2]) : Math.atan2(P[i][0], -(P[i][2] - .02))), a = w[0]; return q.map((i, j) => { let d = w[j]; if (d - a > Math.PI) d -= 2 * Math.PI; if (a - d > Math.PI) d += 2 * Math.PI; return m ? [2 + Math.sign(P[i][0]) + d * .055, Math.abs(P[i][0])] : [d * .155, P[i][1]]; }); });
  return { F, start, schnitt, halt, G: start.map(p => gewichte(nah(p, 6), t.G)), karte };
}

/** Einmal glatt unterteilt, Gewichte und Bildkarte aus den Ecken der alten Fläche. */
/** `masche`: neue Ecken mischen nur die Gewichte ihrer Masche. Die Suche im Raum greift am Innenbein auf das andere Bein über; Magd und Brachgängerin sind noch mit ihr gerechnet. */
export function verfeinere(k, P, masche = false) {
  const t = teile(k.F, P), nah = raster(P, .05), mitte = (...q) => [0, 1].map(a => q.reduce((s, e) => s + e[a], 0) / q.length), karte = [];
  assert.equal(t.F.length, 4 * k.F.length); k.karte.forEach((q, f) => { const m = mitte(...q); q.forEach((e, j) => { // Das Teilviereck j liegt an der Ecke j; seine Ecken folgen der Reihenfolge von `teile`.
    const alt = t.F[4 * f + j], orte = new Map([[0, e], [1, mitte(e, q[(j + 1) % 4])], [2, m], [3, mitte(q[(j + 3) % 4], e)]]); assert.equal(alt.length, 4); karte.push([0, 1, 2, 3].map(n => orte.get(n))); }); });
  if (masche) { const G = [], misch = (...e) => gewichte(e.map(i => [0, i]), k.G); k.F.forEach((q, f) => q.forEach((e, j) => { const [a, b, c, d] = t.F[4 * f + j]; G[a] = k.G[e]; G[b] ??= misch(e, q[(j + 1) % 4]); G[c] ??= misch(...q); G[d] ??= misch(q[(j + 3) % 4], e); })); assert(t.X.every((_, i) => G[i])); return { F: t.F, P: t.X.map(p => p.map(v => Math.round(v * 1e5) / 1e5)), G, karte }; }
  return { F: t.F, P: t.X.map(p => p.map(v => Math.round(v * 1e5) / 1e5)), G: t.X.map(p => gewichte(nah(p, 5), k.G)), karte };
}

/** Latzschürze: ein Tuch, an der Taille gerafft, Latz an zwei Ecken gehalten. */
const MASCHE = .0095, HALB = 31, LATZ = 14, HOCH = 24, LANG = 66;
function schuerze(t, jacke) {
  const ueber = [...t.P.map((p, i) => p.map((v, k) => v + t.N[i][k] * (p[1] < .98 ? .021 : .012))), ...jacke.start].filter(p => Math.abs(p[0]) < .27 && p[1] < 1.36), nah = raster(t.P), M = .02, halbmesser = (y, w) => { let r = .05; for (const p of ueber) { if (Math.abs(p[1] - y) > .02) continue; const a = Math.atan2(p[0], -(p[2] - M)), d = Math.abs(a - w); if (d < .12) r = Math.max(r, Math.hypot(p[0], p[2] - M)); } return r; };
  const nr = new Map(), start = [], schnitt = [], halt = [], F = [], karte = [], winkel = Array.from({ length: 2 * HALB + 1 }, () => 0);
  { const r0 = halbmesser(TAILLE, 0); let w = 0; for (let i = 1; i <= HALB; i++) { w += MASCHE / (halbmesser(TAILLE, w) + .006 || r0); winkel[HALB + i] = w; winkel[HALB - i] = -w; } }
  const weit = winkel.map(() => 0), da = (i, j) => j <= 0 || Math.abs(i - HALB) <= LATZ;
  for (let j = 0; j >= -LANG; j--) for (let i = 0; i <= 2 * HALB; i++) { const y = TAILLE + j * MASCHE, r = halbmesser(y, winkel[i]) + .006 + .012 * stufe(0, -8, j); weit[i] = Math.max(weit[i], r); lege(i, j, weit[i], y); if (i === 2 * HALB) for (let n = 0; n < 3; n++) { const g = weit.map((r, k) => Math.max(r, ((weit[k - 1] ?? r) + 2 * r + (weit[k + 1] ?? r)) / 4)); g.forEach((r, k) => { weit[k] = r; }); } }
  const latz = winkel.map((w, i) => Math.max(...Array.from({ length: HOCH + 1 }, (_, j) => halbmesser(TAILLE + j * MASCHE, w))) + .012);
  for (let j = 1; j <= HOCH; j++) for (let i = HALB - LATZ; i <= HALB + LATZ; i++) lege(i, j, latz[i] * stufe(0, 7, j) + (halbmesser(TAILLE, winkel[i]) + .006) * (1 - stufe(0, 7, j)), TAILLE + j * MASCHE);
  function lege(i, j, r, y) {
    const w = winkel[i], falte = j < 0 ? .004 * Math.sin(i * 1.9) * stufe(0, -4, j) : 0; nr.set(i + ',' + j, start.length); start.push([Math.sin(w) * (r + falte), y, M - Math.cos(w) * (r + falte)]);
    schnitt.push([(i - HALB) * MASCHE * (j < 0 ? 1.4 : 1), y, -.5]); halt.push(!j || j === HOCH && Math.abs(i - HALB) >= LATZ - 2 ? 1 : 0);
  }
  for (let j = -LANG; j < HOCH; j++) for (let i = 0; i < 2 * HALB; i++) if (da(i, j) && da(i + 1, j) && da(i, j + 1) && da(i + 1, j + 1)) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(e => nr.get(e.join())); F.push(q); karte.push(q.map(e => [schnitt[e][0], schnitt[e][1]])); }
  const G = start.map(p => { // Unter der Hüfte folgt die linke Hälfte dem linken Bein, die rechte dem rechten, in der Mitte beide halb. Der Saum hängt am Oberschenkel, nicht an der Wade.
    if (p[1] > .97) return gewichte(nah(p, 8), t.G); const bein = stufe(.97, .72, p[1]) * .85, r = stufe(-.09, .09, p[0]); return [['pelvis', 1 - bein], ['thigh_l', bein * (1 - r)], ['thigh_r', bein * r]].filter(e => e[1] > 1e-3); });
  return { F, start, schnitt, halt, G, karte };
}

if (process.argv[1]?.endsWith('kleidbau.mjs')) (async () => { // Nicht am Modulende warten: `gaengerschnitt.mjs` lädt diese Datei ihrerseits.
  const [, , art, ordner, ziel] = process.argv, GAENGER = process.env.FIGUR === 'brachgaengerin', plan = GAENGER || !process.env.FIGUR || process.env.FIGUR === 'magd' ? null : (await import('./bewohnerschnitt.mjs')).BEWOHNER[process.env.FIGUR]; assert(plan !== undefined, 'Unbekannte Figur ' + process.env.FIGUR);
  const s = await ladeSkelett(plan?.skelett), t = traeger(s.orte, plan?.koerper ?? (GAENGER ? GAENGERKOERPER : MAGDKOERPER)), teileliste = {}; let fallkoerper = t;
  if (plan) { const b = await import('./bewohnerschnitt.mjs'); t.mass = b.masse(s.orte); t.G = b.trenneBeine(t.P, t.G, t.mass); fallkoerper = b.fallkoerper(t); Object.assign(teileliste, plan.baue(t)); } else
  if (GAENGER) { const { AERMELFORM, feldjacke, haengekoerper, kapuze, schultertuch } = await import('./gaengerschnitt.mjs'); fallkoerper = haengekoerper(t); const form = process.env.AERMEL === 'form' ? AERMELFORM : undefined;
    teileliste.feldjacke = feldjacke(t, form);
    teileliste.schultertuch = schultertuch(teileliste.feldjacke, form);
    teileliste.kapuze = kapuze(teileliste.feldjacke, form);
   } else { teileliste.jacke = jacke(t); teileliste.schuerze = schuerze(t, teileliste.jacke); }
  // D929: Mit 24 Bildern bewegt sich der Körper bis 42 mm je Bild. Bei den Bewohnern schlug das rechte Bein so durch die Hose, der Arm durch den Ärmel.
  const B = plan ? 48 : BILDER, bilder = Array.from({ length: B }, (_, i) => s.haltung('Idle', stufe(0, B - 1, i) * +(process.env.SENKEN ?? plan?.senken ?? .92))); // `senken`: wie weit die Arme sinken, 1 = ganz
  /** Die Vorgabe steckt an Schritt und Achsel bis 12 mm im Körper, dort verfängt sich der Stoff. Je Ecke rückt sie 5 mm vor die Haut, am Anfang und am Ende gemessen, dazwischen gemischt. */
  const vorDieHaut = (o, n) => {
    const K = bilder.map((b, f) => f && f < B - 1 ? null : fallkoerper.P.map((p, i) => new THREE.Vector3(...p).applyMatrix4(mische(fallkoerper.G[i], b, s.nr)).toArray())), weg = [0, B - 1].map(f => { const N = normalen(t.F, K[f]), nah = raster(K[f]); return Array.from({ length: n }, (_, i) => { const a = [0, 1, 2].map(k => o[3 * (f * n + i) + k]); let p = a; for (let r = 0; r < 4; r++) { const [d, c] = nah(p, 1)[0], h = p.reduce((x, v, k) => x + (v - K[f][c][k]) * N[c][k], 0); if (d < .05 && h < .005) p = p.map((v, k) => v + N[c][k] * (.005 - h)); } return p.map((v, k) => v - a[k]); }); });
    for (let f = 0; f < B; f++) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[3 * (f * n + i) + k] += weg[0][i][k] * (1 - f / (B - 1)) + weg[1][i][k] * f / (B - 1);
  };
  if (art === 'vor') {
    mkdirSync(ordner, { recursive: true }); const lage = (P, G) => { const o = new Float32Array(B * P.length * 3); bilder.forEach((b, f) => P.forEach((p, i) => { const v = new THREE.Vector3(...p).applyMatrix4(mische(G[i], b, s.nr)); o.set([v.x, v.y, v.z], 3 * (f * P.length + i)); })); return Buffer.from(o.buffer); };
    // Unter der Schürze steckt eine Hose: Beine 13 mm stärker.
    writeFileSync(join(ordner, 'koerper.f32'), lage(fallkoerper.P.map((p, i) => p.map((v, k) => v + (plan ? 0 : .013) * stufe(.97, .88, p[1]) * (i < t.P.length && Math.abs(p[0]) < .25 ? t.N[i][k] : 0))), fallkoerper.G)); writeFileSync(join(ordner, 'koerper.json'), JSON.stringify({ bilder: B, F: fallkoerper.F ?? t.F, z: fallkoerper.P.length, ...(plan ? { guete: 10, kontakt: 4, dauer: 96 } : {}) }));
    for (const [name, k] of Object.entries(teileliste)) { const roh = lage(k.start, k.G); if (plan) vorDieHaut(new Float32Array(roh.buffer), k.start.length); writeFileSync(join(ordner, name + '.f32'), roh); writeFileSync(join(ordner, name + '.json'), JSON.stringify({ F: k.F, z: k.start.length, schnitt: k.schnitt, halt: k.halt })); { // Eine verkehrte Fläche zieht das Teil darüber in dieses hinein (Rock und Strickjacke der Alten).
      let aus = 0, g = 0; if (plan) for (const q of k.F) { const [a, b, c] = q.map(i => k.start[i]), m = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3); if (Math.abs(m[0]) > .17 || m[1] < .92 || m[1] > 1.3) continue; g++; const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); if ((u[1] * w[2] - u[2] * w[1]) * m[0] + (u[0] * w[1] - u[1] * w[0]) * (m[2] - .018) > 0) aus++; }
      assert(!g || aus > .9 * g, `${name}: nur ${aus} von ${g} Flächen zeigen nach aussen`); }
      console.log(name, k.start.length, 'Ecken', k.F.length, 'Flächen', k.halt.filter(h => h > .5).length, 'gehalten'); }
  } else if (art === 'nach') {
    mkdirSync(ziel, { recursive: true }); for (const [name, k] of Object.entries(teileliste)) {
      const roh = readFileSync(join(ordner, name + '-aus.f32')), P = new Float32Array(roh.buffer, roh.byteOffset, roh.length / 4); assert.equal(P.length, 3 * k.start.length, name);
      let ruhe = k.G.map((g, i) => new THREE.Vector3(P[3 * i], P[3 * i + 1], P[3 * i + 2]).applyMatrix4(mische(g, bilder.at(-1), s.nr).invert()).toArray().map(v => Math.round(v * 1e5) / 1e5));
      if (name !== 'schuerze') Object.assign(k, verfeinere(k, ruhe, !!plan)), ruhe = k.P;
      if (existsSync(join(ordner, name + '-fein.f32'))) { // Der zweite Gang von `stofffall.mjs` hat die geteilten Flächen selbst fallen lassen.
        const b = readFileSync(join(ordner, name + '-fein.f32')), Q = new Float32Array(b.buffer, b.byteOffset, b.length / 4); assert.equal(Q.length, 3 * ruhe.length, name + ' fein');
        ruhe = k.G.map((g, i) => new THREE.Vector3(Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]).applyMatrix4(mische(g, bilder.at(-1), s.nr).invert()).toArray().map(v => Math.round(v * 1e5) / 1e5)); }
      const aus = gzipSync(JSON.stringify({ P: ruhe, F: k.F, G: k.G.map(g => g.map(([b, w]) => [b, Math.round(w * 1e4) / 1e4])), karte: k.karte.map(q => q.map(e => e.map(v => Math.round(v * 1e4) / 1e4))) }), { level: 9 }); writeFileSync(join(ziel, name + '.json.gz'), aus); console.log(name, ruhe.length, 'Ecken', (aus.length / 1024).toFixed(0), 'KB');
    }
  } else if (art === 'uebertrage') { // D929: `uebertrage <teil> <von> <ziel>`: Ein gefallenes Teil einer anderen Figur auf diesen Körper ziehen, gespiegelt, damit die Falten nicht gleich sitzen. Beide Körper haben dieselbe Eckenfolge.
    const [, , , teil, von, wohin] = process.argv, b = await import('./bewohnerschnitt.mjs'), q = b.BEWOHNER[von], a = traeger((await ladeSkelett(q.skelett)).orte, q.koerper); assert.equal(a.P.length, t.P.length);
    const h = JSON.parse(gunzipSync(readFileSync(`assets/kleid/${von}/${teil}.json.gz`))), nah = raster(a.P), hier = raster(t.P), seite = n => n.replace(/_([lr])$/, (_, s) => s === 'l' ? '_r' : '_l');
    const P = h.P.map(p => { let g = 0; const d = [0, 0, 0]; for (const [w, i] of nah(p, 32)) { const e = Math.exp(-((w / .035) ** 2)) + 1e-9; g += e; for (let k = 0; k < 3; k++) d[k] += e * (t.P[i][k] - a.P[i][k]); } let o = p.map((v, k) => v + d[k] / g); o[0] *= -1;
      for (let r = 0; r < 4; r++) { const [w, c] = hier(o, 1)[0], tief = o.reduce((s, v, k) => s + (v - t.P[c][k]) * t.N[c][k], 0); if (w < .05 && tief < .005) o = o.map((v, k) => v + t.N[c][k] * (.005 - tief)); } return o.map(v => Math.round(v * 1e5) / 1e5); });
    // Bildkarte wie in `beinkleid`: Rumpf um 0, linkes Bein um 5, rechtes um 3.
    writeFileSync(join(wohin, teil + '.json.gz'), gzipSync(JSON.stringify({ P, F: h.F.map(f => [...f].reverse()), G: h.G.map(g => g.map(([n, w]) => [seite(n), w])), karte: h.karte.map(f => [...f].reverse().map(([u, v]) => [Math.abs(u) > 2 ? 8 - u : -u, v])) }), { level: 9 })); console.log(teil, 'von', von, P.length, 'Ecken');
  } else if (art === 'steif') { // D1354: `steif <teil> <ziel>`: Dickes Leder fällt kaum. Die angepasste Ausgangsform bleibt, dazu wenige flache Falten zum Saum hin; danach rückt das Teil vor Hemd und Hose, die schon im Ziel liegen.
    const [, , , teil, wohin] = process.argv, k = teileliste[teil], b = await import('./bewohnerschnitt.mjs'), oben = b.SCHURZ.taille;
    const unter = ['hemd', 'hose'].map(n => JSON.parse(gunzipSync(readFileSync(join(wohin, n + '.json.gz'))))).map(h => ({ P: h.P, N: normalen(h.F, h.P), nah: raster(h.P) }));
    const falten = p => { const s = stufe(oben - .06, oben - .62, p[1]), x = p[0] + .02 * Math.sin(p[1] * 5.1), w = .5 + .5 * Math.sin(x * 34 + 1.3 + 1.1 * Math.sin(x * 11)); return s * (.004 + .013 * w * (.55 + .45 * Math.sin(x * 9 + .7))); };
    let ruhe = k.start.map(p => { const r = Math.hypot(p[0], p[2] - .018) || 1, f = falten(p); let o = [p[0] + p[0] / r * f, p[1], p[2] + (p[2] - .018) / r * f];
      for (let n = 0; n < 5; n++) for (const u of unter) { if (!u.P.some(q => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) < .06)) continue; const [d, c] = u.nah(o, 1)[0], h = o.reduce((s, v, i) => s + (v - u.P[c][i]) * u.N[c][i], 0); if (d < .06 && h < .007) o = o.map((v, i) => v + (i === 1 ? 0 : u.N[c][i]) * (.007 - h)); } return o; });
    Object.assign(k, verfeinere(k, ruhe, true)); writeFileSync(join(wohin, teil + '.json.gz'), gzipSync(JSON.stringify({ P: k.P.map(p => p.map(v => Math.round(v * 1e5) / 1e5)), F: k.F, G: k.G.map(g => g.map(([n, w]) => [n, Math.round(w * 1e4) / 1e4])), karte: k.karte.map(q => q.map(e => e.map(v => Math.round(v * 1e4) / 1e4))) }), { level: 9 })); console.log(teil, 'steif', k.P.length, 'Ecken');
  } else throw new Error('vor, nach, uebertrage oder steif');
})();
