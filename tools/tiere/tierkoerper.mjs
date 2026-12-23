/**
 * D840/D841: gemeinsamer Körperbau der feinen Tiere. Kein Aufruf für sich.
 *   dehnfeld(paare)        glatte Verformung eines Vorbildkörpers auf fremde Gelenke (Dünnplatten-Feld)
 *   glaette, hebe          Fläche beruhigen oder nach Massgabe des Ortes anheben
 *   kuerze(q, gewicht, …)  dichte Fläche verringern und an das Skelett binden
 *   hautbaum(teile)        Farbe, Flächenart und Verschattung auf der dichten Fläche nachschlagen
 *   stelleUm(d, skin, …)   Haltung und Beinlängen aller Clips ändern und die Bindelage daraus nehmen (nicke, richte)
 *   ausHaltung(d, …)      Ort aus dem Zielbild in die Bindelage zurückrechnen
 *   ruhespuren(wurzel)     Spuren entfernen, die nur die Ruhelage wiederholen; stillespuren kürzt unbewegte
 *   schlanke(datei)        Beschreibungstext der GLB ohne Vorgabewerte schreiben
 */
import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { netz } from './formnetz.mjs';
import { anliegend, quer } from './hautbau.mjs';

/** `bit`: Genauigkeit der Drehungen in den Clips. 12 Bit sind rund 0,05° und sparen ein Viertel der Clipdaten (D857). */
export async function dateien(bit = 16) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  const encoder = { ...MeshoptEncoder, encodeFilterQuat: (werte, n, schritt) => MeshoptEncoder.encodeFilterQuat(werte, n, schritt, bit) };
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': encoder, 'meshopt.decoder': MeshoptDecoder });
}
export function dehnfeld(paare) {
  const n = paare.length, M = Array.from({ length: n + 4 }, () => new Float64Array(n + 7)), r = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] = r(paare[i][0], paare[j][0]) + (i === j ? -.002 : 0); [1, ...paare[i][0]].forEach((v, k) => { M[i][n + k] = v; M[n + k][i] = v; }); for (let k = 0; k < 3; k++) M[i][n + 4 + k] = paare[i][1][k] - paare[i][0][k]; }
  for (let c = 0; c < n + 4; c++) { let p = c; for (let i = c; i < n + 4; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; [M[c], M[p]] = [M[p], M[c]]; for (let i = 0; i < n + 4; i++) if (i !== c) { const f = M[i][c] / M[c][c]; if (f) for (let k = c; k < n + 7; k++) M[i][k] -= f * M[c][k]; } }
  const L = M.map((z, i) => [0, 1, 2].map(k => z[n + 4 + k] / z[i]));
  return p => { const o = [...p]; for (let i = 0; i < n; i++) { const w = r(p, paare[i][0]); for (let k = 0; k < 3; k++) o[k] += w * L[i][k]; } [1, ...p].forEach((v, j) => { for (let k = 0; k < 3; k++) o[k] += v * L[n + j][k]; }); return o; };
}
/** Netz `name` aus einer Datei, Orte durch `lege` geführt. */
export function hole(datei, name, lege) { const p = datei.getRoot().listNodes().find(k => k.getName() === name).getMesh().listPrimitives()[0], P = p.getAttribute('POSITION'), C = p.getAttribute('COLOR_0'), n = P.getCount(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos.set(lege(P.getElement(i, [])), i * 3); col.set(C.getElement(i, []).slice(0, 3), i * 3); } return { pos, col, idx: Uint32Array.from(p.getIndices().getArray()) }; }
export function normalenfeld(pos, idx) { const n = new Float32Array(pos.length); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => idx[t + k] * 3), e = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), f = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), m = quer(e, f); for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i + k] += m[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }
/** Hebt die Haut um `hoehe(p, n)` an. Ecken am selben Ort bekommen dieselbe Normale, sonst reissen Nähte auf. */
export function hebe(q, hoehe) {
  const n = normalenfeld(q.pos, q.idx), eins = new Map(), wort = p => p.map(v => Math.round(v * 1e5)).join(); for (let i = 0; i < q.pos.length; i += 3) { const k = wort([q.pos[i], q.pos[i + 1], q.pos[i + 2]]), e = eins.get(k) ?? [0, 0, 0]; for (let j = 0; j < 3; j++) e[j] += n[i + j]; eins.set(k, e); }
  for (let i = 0; i < q.pos.length; i += 3) { const p = [...q.pos.slice(i, i + 3)], e = eins.get(wort(p)), l = Math.hypot(...e) || 1, m = e.map(v => v / l), h = hoehe(p, m); for (let k = 0; k < 3; k++) q.pos[i + k] += m[k] * h; }
}
/** Glättet die Fläche dort, wo `mass(p)` > 0 ist; Ecken am selben Ort bleiben zusammen. */
export function glaette(q, runden, mass) {
  const nr = new Int32Array(q.pos.length / 3), ort = new Map(), P = []; for (let i = 0; i < nr.length; i++) { const p = [q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]], k = p.map(v => Math.round(v * 1e5)).join(); if (!ort.has(k)) { ort.set(k, P.length); P.push(p); } nr[i] = ort.get(k); }
  const N = P.map(() => new Set()), M = P.map(mass); for (let t = 0; t < q.idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const i = nr[q.idx[t + a]], j = nr[q.idx[t + b]]; if (i !== j) { N[i].add(j); N[j].add(i); } }
  // Taubin: Schrumpfen und Weiten im Wechsel, damit Läufe und Kopf ihre Dicke behalten.
  let A = P; for (let r = 0; r < runden * 2; r++) { const l = r % 2 ? -.53 : .5; A = A.map((p, i) => { if (!M[i] || !N[i].size) return p; const m = [0, 0, 0]; for (const j of N[i]) for (let k = 0; k < 3; k++) m[k] += A[j][k]; return p.map((v, k) => v + (m[k] / N[i].size - v) * l * M[i]); }); }
  for (let i = 0; i < nr.length; i++) q.pos.set(A[nr[i]], i * 3);
}
export function kuerze(q, gewicht, soll, fehler = .02) {
  const n = normalenfeld(q.pos, q.idx), N = q.pos.length / 3, bei = new Float32Array(N * 6); for (let i = 0; i < N; i++) { bei.set(n.subarray(i * 3, i * 3 + 3), i * 6); bei.set(q.col.subarray(i * 3, i * 3 + 3), i * 6 + 3); }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(q.idx, q.pos, 3, bei, 6, [.2, .2, .2, .15, .15, .15], null, soll * 3, fehler, ['Prune']), aus = netz(), neu = new Map();
  for (const i of idx) { if (!neu.has(i)) { neu.set(i, aus.pos.length / 3); const p = [...q.pos.slice(i * 3, i * 3 + 3)], g = gewicht(...p); aus.pos.push(...p); aus.nor.push(...n.slice(i * 3, i * 3 + 3)); aus.col.push(...q.col.slice(i * 3, i * 3 + 3)); aus.jo.push(...g[0]); aus.we.push(...g[1]); } aus.idx.push(neu.get(i)); }
  return aus;
}
/** Gelenkgewichte je Ecke von `q`, `runden`-mal mit den Nachbarn auf der Haut gemittelt. Liefert [Gelenke, Gewichte] mit höchstens vier Einträgen. */
export function glattgewicht(q, gewicht, G, runden) {
  const N = q.pos.length / 3, nr = new Int32Array(N), von = [], buch = new Map(); for (let i = 0; i < N; i++) { const k = [0, 1, 2].map(a => Math.round(q.pos[i * 3 + a] * 1e5)).join(); if (!buch.has(k)) { buch.set(k, von.length); von.push(i); } nr[i] = buch.get(k); }
  const M = von.length, nachbar = Array.from({ length: M }, () => new Set()); for (let t = 0; t < q.idx.length; t += 3) for (let a = 0; a < 3; a++) { const x = nr[q.idx[t + a]], y = nr[q.idx[t + (a + 1) % 3]]; if (x !== y) { nachbar[x].add(y); nachbar[y].add(x); } }
  const liste = nachbar.map(s => [...s]); let w = new Float32Array(M * G), neu = new Float32Array(M * G); von.forEach((i, m) => { const [j, g] = gewicht(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]); j.forEach((x, k) => { w[m * G + x] += g[k]; }); });
  for (let r = 0; r < runden; r++) { for (let m = 0; m < M; m++) { const L = liste[m]; for (let g = 0; g < G; g++) { let s = 0; for (const n of L) s += w[n * G + g]; neu[m * G + g] = L.length ? (w[m * G + g] + s / L.length) / 2 : w[m * G + g]; } } [w, neu] = [neu, w]; }
  const je = von.map((_, m) => { const e = []; for (let g = 0; g < G; g++) if (w[m * G + g] > .004) e.push([g, w[m * G + g]]); e.sort((a, b) => b[1] - a[1]); e.length = Math.min(4, e.length); const s = e.reduce((a, b) => a + b[1], 0); while (e.length < 4) e.push([0, 0]); return [e.map(x => x[0]), e.map(x => x[1] / s)]; });
  return Array.from(nr, m => je[m]);
}
export const haengean = (ziel, n) => { const ab = ziel.pos.length / 3; for (const k of ['pos', 'nor', 'col', 'jo', 'we']) for (const v of n[k]) ziel[k].push(v); for (const i of n.idx) ziel.idx.push(i + ab); };
/** Alle Teile in einem Baum. `naechste(p)` nennt die Farbe, `art()` danach die Nummer des Teils; `ao` ist je `zelle` gemerkt. */
export function hautbaum(teile, { zelle = 125, weit = .12, ab = .003 } = {}) {
  const ecken = [], pos = [], col = [], idx = []; for (const t of teile) { const v = pos.length / 3; for (const x of t.pos) pos.push(x); for (const x of t.col) col.push(x); for (const i of t.idx) idx.push(i + v); ecken.push(pos.length / 3); }
  const P = new Float32Array(pos), C = new Float32Array(col), geo = new BufferGeometry().setAttribute('position', new BufferAttribute(P, 3)); geo.setIndex(new BufferAttribute(new Uint32Array(idx), 1));
  const baum = new MeshBVH(geo), treffer = {}, V0 = new Vector3(), strahl = new Ray(), I = geo.index.array; let art = 0;
  const naechste = p => { baum.closestPointToPoint(V0.set(...p), treffer); const f = treffer.faceIndex * 3, e = [I[f], I[f + 1], I[f + 2]], w = e.map(i => 1 / (1e-6 + Math.hypot(P[i * 3] - p[0], P[i * 3 + 1] - p[1], P[i * 3 + 2] - p[2]))), s = w[0] + w[1] + w[2]; art = ecken.findIndex(g => e[0] < g); return [0, 1, 2].map(k => e.reduce((q, i, m) => q + C[i * 3 + k] * w[m], 0) / s); };
  const RICHT = Array.from({ length: 14 }, (_, i) => { const y = 1 - (i + .5) / 14, r = Math.sqrt(1 - y * y), w = i * 2.39996; return [Math.cos(w) * r, y, Math.sin(w) * r]; });
  function licht(p, n) { const t = anliegend(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n), b = quer(n, t); let s = 0; for (const r of RICHT) { strahl.origin.set(p[0] + n[0] * ab, p[1] + n[1] * ab, p[2] + n[2] * ab); strahl.direction.set(...[0, 1, 2].map(k => t[k] * r[0] + n[k] * r[1] + b[k] * r[2])); const h = baum.raycastFirst(strahl, DoubleSide); s += h && h.distance < weit ? h.distance / weit : 1; } return s / RICHT.length; }
  const merk = new Map(), ao = (p, n) => { const k = p.map(v => Math.round(v * zelle)).join() + ',' + n.map(v => Math.round(v * 1.4)).join(); let v = merk.get(k); if (v === undefined) { v = licht(p, n); merk.set(k, v); } return v; };
  /** Erster Treffer von `von` in Richtung `hin`, Abstand oder undefined. */
  const wurf = (von, hin) => { strahl.origin.set(...von); strahl.direction.set(...hin); return baum.raycastFirst(strahl, DoubleSide)?.distance; };
  /** Nummer der nächsten Ecke über alle Teile, in der Reihenfolge von `teile`. */
  const ecke = p => { baum.closestPointToPoint(V0.set(...p), treffer); const f = treffer.faceIndex * 3; let b = I[f], w = 9; for (let k = 0; k < 3; k++) { const i = I[f + k], q = Math.hypot(P[i * 3] - p[0], P[i * 3 + 1] - p[1], P[i * 3 + 2] - p[2]); if (q < w) { w = q; b = i; } } return b; };
  return { naechste, ecke, art: () => art, ao, wurf };
}
export function ruhespuren(wurzel, behalte = []) { let weg = 0; for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) { const k = c.getTargetNode(), w = c.getTargetPath(), ruhe = w === 'rotation' ? k.getRotation() : w === 'scale' ? k.getScale() : k.getTranslation(), o = c.getSampler().getOutput(), e = []; if (behalte.includes(k.getName())) continue; let ab = 0; for (let i = 0; i < o.getCount(); i++) { o.getElement(i, e); const v = w === 'rotation' ? e.reduce((s, x, j) => s + x * ruhe[j], 0) < 0 ? -1 : 1 : 1; e.forEach((x, j) => { ab = Math.max(ab, Math.abs(x * v - ruhe[j])); }); } if (ab < 2e-5) { const s = c.getSampler(); c.dispose(); s.dispose(); weg++; } } 
  // Abtaster ohne Spur blieben sonst samt Zahlenfeldern in der Datei liegen.
  for (const a of wurzel.listAnimations()) { const da = new Set(a.listChannels().map(c => c.getSampler())); for (const s of a.listSamplers()) if (!da.has(s)) s.dispose(); }
  return weg;
}
/** Lässt im Beschreibungstext einer GLB alles weg, was ohnehin Vorgabe des Formats ist. Verlustfrei. */
export async function schlanke(datei) {
  const b = await readFile(datei), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n));
  for (const a of j.accessors) { if (a.normalized === false) delete a.normalized; if (a.byteOffset === 0) delete a.byteOffset; }
  for (const a of j.animations ?? []) for (const s of a.samplers) if (s.interpolation === 'LINEAR') delete s.interpolation;
  let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const kopf = Buffer.from(b.subarray(0, 20)); kopf.writeUInt32LE(b.length - n + text.length, 8); kopf.writeUInt32LE(text.length, 12); await writeFile(datei, Buffer.concat([kopf, text, b.subarray(20 + n)]));
}
/** Spuren, die sich im Clip nicht rühren, behalten zwei Stützstellen (Anfang und Ende). */
export function stillespuren(wurzel) {
  const d = wurzel.listBuffers()[0], neu = new Map(); let zahl = 0;
  for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) {
    const s = c.getSampler(), o = s.getOutput(), t = s.getInput(), n = o.getCount(), A = o.getElement(0, []), e = []; let ab = 0; if (n < 3) continue;
    for (let i = 1; i < n; i++) { o.getElement(i, e); e.forEach((x, k) => { ab = Math.max(ab, Math.abs(x - A[k])); }); } if (ab > 1e-4) continue;
    const ende = t.getMax([])[0], doc = o.clone().setArray(Float32Array.from([...A, ...A])), zeit = neu.get(ende) ?? t.clone().setArray(Float32Array.from([0, ende])); neu.set(ende, zeit); if (d) { doc.setBuffer(d); zeit.setBuffer(d); } s.setInput(zeit).setOutput(doc); zahl++;
  }
  return zahl;
}
/** Stellt alle Gelenke auf die Zeit `t` eines Clips. */
function leseClip(a, t) {
  const q = new Quaternion(), r = new Quaternion();
  for (const c of a.listChannels()) { const s = c.getSampler(), T = s.getInput().getArray(), O = s.getOutput(); let i = 0; while (i < T.length - 1 && T[i + 1] <= t) i++; const j = Math.min(T.length - 1, i + 1), f = j > i ? Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i]))) : 0, k = c.getTargetNode(), A = O.getElement(i, []), B = O.getElement(j, []); if (c.getTargetPath() === 'rotation') k.setRotation(q.fromArray(A).slerp(r.fromArray(B), f).toArray()); else { const v = A.map((x, n) => x + (B[n] - x) * f); if (c.getTargetPath() === 'scale') k.setScale(v); else k.setTranslation(v); } }
}
/** Ort im Zielbild (Haltung `clip@zeit`, um `schub` versetzt) → Ort in der Bindelage. `gewicht` gilt in der Bindelage, deshalb die Schleife. */
export function ausHaltung(d, skin, clip, zeit, gewicht, schub = [0, 0, 0]) {
  const alle = d.getRoot().listNodes(), ruhe = alle.map(k => [k.getTranslation(), k.getRotation(), k.getScale()]), G = skin.listJoints(), I = skin.getInverseBindMatrices();
  leseClip(d.getRoot().listAnimations().find(a => a.getName() === clip), zeit); const M = G.map((g, i) => new Matrix4().fromArray(g.getWorldMatrix()).multiply(new Matrix4().fromArray(I.getElement(i, []))));
  alle.forEach((k, i) => k.setTranslation(ruhe[i][0]).setRotation(ruhe[i][1]).setScale(ruhe[i][2]));
  return ziel => { const z = new Vector3(...ziel.map((v, k) => v + schub[k])); let p = [...ziel]; for (let n = 0; n < 12; n++) { const [jo, we] = gewicht(...p), e = new Array(16).fill(0); we.forEach((w, k) => { if (w) M[jo[k]].elements.forEach((v, i) => { e[i] += v * w; }); }); const o = z.clone().applyMatrix4(new Matrix4().fromArray(e).invert()); p = p.map((v, k) => (v + [o.x, o.y, o.z][k]) / 2); } return p; };
}
/**
 * Neue Haltung für ein Skelett: rechnet jeden Clip Bild für Bild durch, lässt `aendere(knoten, clip)` die Gelenke versetzen und schreibt
 * die Spuren der Knoten `namen` neu. Danach wird `clip@zeit` die Bindelage: Der Körper entsteht in der Haltung, die man im Spiel sieht.
 * Ohne `ruheclip` bleibt die Bindelage; `nur` beschränkt das auf einen Clip, `aendere` bekommt als Drittes dessen Anteil (0 bis 1).
 * Rückgabe: (gelenknummern, gewichte, ort) → Ort in der neuen Bindelage, für Gewichte aus dem alten Körper.
 */
export function stelleUm(d, skin, namen, aendere, [ruheclip, ruhezeit], messe, takt = 24, nur) {
  const wurzel = d.getRoot(), K = Object.fromEntries(wurzel.listNodes().map(k => [k.getName(), k])), puffer = wurzel.listBuffers()[0], gelenke = skin.listJoints(), q = new Quaternion(), r = new Quaternion();
  const ruhe = new Map(Object.values(K).map(k => [k, [k.getTranslation(), k.getRotation(), k.getScale()]])), zurueck = () => { for (const [k, [t, o, s]] of ruhe) k.setTranslation(t).setRotation(o).setScale(s); };
  const lies = (a, t) => { zurueck(); leseClip(a, t); };
  if (ruheclip) lies(wurzel.listAnimations().find(a => a.getName() === ruheclip), ruhezeit); messe?.(K);
  const neu = []; let bind;
  for (const a of wurzel.listAnimations().filter(a => !nur || a.getName() === nur)) {
    const ende = Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0])), N = Math.max(1, Math.round(ende * takt)), spur = Object.fromEntries(namen.map(n => [n, { t: [], o: [] }]));
    for (let i = 0; i <= N; i++) { lies(a, ende * i / N); aendere(K, a.getName(), i / N); for (const n of namen) { spur[n].t.push(...K[n].getTranslation()); const o = K[n].getRotation(), v = spur[n].o; if (v.length && v.slice(-4).reduce((s, x, j) => s + x * o[j], 0) < 0) o.forEach((x, j) => { o[j] = -x; }); v.push(...o); } }
    neu.push([a, Float32Array.from({ length: N + 1 }, (_, i) => ende * i / N), spur]);
    if (a.getName() === ruheclip) { lies(a, ruhezeit); aendere(K, ruheclip); bind = new Map(Object.values(K).map(k => [k, [k.getTranslation(), k.getRotation(), k.getScale()]])); }
  }
  for (const [a, zeiten, spur] of neu) { const T = d.createAccessor().setType('SCALAR').setArray(zeiten).setBuffer(puffer); for (const c of a.listChannels()) if (namen.includes(c.getTargetNode()?.getName())) c.dispose(); for (const [n, s] of Object.entries(spur)) for (const [weg, art, feld] of [['translation', 'VEC3', s.t], ['rotation', 'VEC4', s.o]]) { const p = d.createAnimationSampler().setInput(T).setOutput(d.createAccessor().setType(art).setArray(new Float32Array(feld)).setBuffer(puffer)).setInterpolation('LINEAR'); a.addSampler(p).addChannel(d.createAnimationChannel().setTargetNode(K[n]).setTargetPath(weg).setSampler(p)); } }
  if (!ruheclip) return zurueck();   // Bindelage bleibt, nur die Clips sind neu
  for (const [k, [t, o, s]] of bind) k.setTranslation(t).setRotation(o).setScale(s);
  const I = skin.getInverseBindMatrices(), alt = gelenke.map((g, i) => new Matrix4().fromArray(g.getWorldMatrix()).multiply(new Matrix4().fromArray(I.getElement(i, [])))), frisch = new Float32Array(gelenke.length * 16);
  gelenke.forEach((g, i) => new Matrix4().fromArray(g.getWorldMatrix()).invert().toArray(frisch, i * 16)); skin.setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(frisch).setBuffer(puffer));
  const v = new Vector3(); return (jo, we, p) => { const o = [0, 0, 0]; we.forEach((w, k) => { if (!w) return; v.fromArray(p).applyMatrix4(alt[jo[k]]); o[0] += v.x * w; o[1] += v.y * w; o[2] += v.z * w; }); return o; };
}
/** Dreht einen Knoten um die Querachse der Welt (Bogenmass, positiv hebt den Kopf und senkt die Rute). */
export function nicke(k, w) { const p = new Quaternion().fromArray(k.getParentNode().getWorldRotation()), a = new Vector3(1, 0, 0).applyQuaternion(p.invert()); k.setRotation(new Quaternion().setFromAxisAngle(a, w).multiply(new Quaternion().fromArray(k.getRotation())).normalize().toArray()); }
/** Dreht einen Knoten so, dass die Weltrichtung `von` auf `nach` fällt. */
export function richte(k, von, nach) { const p = new Quaternion().fromArray(k.getParentNode().getWorldRotation()), w = new Quaternion().fromArray(k.getWorldRotation()), z = new Quaternion().setFromUnitVectors(new Vector3(...von).normalize(), new Vector3(...nach).normalize()); k.setRotation(p.invert().multiply(z.multiply(w)).normalize().toArray()); }
