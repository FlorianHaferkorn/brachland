/**
 * D760: Kopf der Codex-Studie vom 20.12.2026 („Scantransfer“, Stand 21:14 Uhr) an das Skelett der Brachgängerin binden.
 *
 *   node tools/kopfstudie.mjs <Standmodell.glb> [ausgabe.glb]
 *
 * Das Standmodell hat kein Skelett, es steht in der Ruhepose der Knochen von `duo02`. Kleidung ohne Änderung stimmt mit der
 * dort verrechneten `duo02` auf 0,00 mm überein; mit denselben Matrizen lässt sich der neue Kopf exakt in die Bindepose
 * zurückrechnen. Gewichte: gleiche Eckfolge → gleiche Ecke, sonst Mittel der nächsten Ecken des alten Kopfs, Haar am Kopf.
 * Nicht verwenden: die spätere Fassung `meta/` derselben Studie. Ihr Kopfnetz stammt aus MetaHuman-Testdaten ohne Freigabe
 * zur Auslieferung (`assets/HERKUNFT.md`).
 */
import assert from 'node:assert/strict';
import { mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [EIN, AUS = 'assets/referenz/duo03/brachgaengerin.glb'] = process.argv.slice(2);
assert(EIN, 'Aufruf: node tools/kopfstudie.mjs <Standmodell.glb> [ausgabe.glb]');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [stand, ziel] = await Promise.all([io.read(EIN), io.read('assets/referenz/duo02/brachgaengerin.glb')]);
const wz = ziel.getRoot(), haut = wz.listSkins()[0], puffer = wz.listBuffers()[0];
assert(!/metahuman/i.test(JSON.stringify(stand.getRoot().getAsset())), 'MetaHuman-Fassung');

// ---- Ruhepose: Knochen in der Welt mal Bindungsumkehr, spaltenweise 4 × 4
const mal = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const pose = haut.listJoints().map((g, i) => mal(g.getWorldMatrix(), haut.getInverseBindMatrices().getElement(i, [])));
const kopfknochen = haut.listJoints().findIndex(g => g.getName() === 'Head');
const mische = (gel, gew) => { const m = new Array(16).fill(0), s = gew.reduce((a, b) => a + b, 0) || 1; gel.forEach((g, k) => { for (let q = 0; q < 16; q++) m[q] += pose[g][q] * gew[k] / s; }); return m; };
/** Umkehrung des 3 × 3-Teils, zeilenweise. */
const umkehr = m => { const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map(v => v / D); };
const drehe = (u, v) => [0, 3, 6].map(z => u[z] * v[0] + u[z + 1] * v[1] + u[z + 2] * v[2]);

const netze = d => d.getRoot().listNodes().filter(k => k.getMesh()).flatMap(k => k.getMesh().listPrimitives().map(p => ({ name: k.getName(), k, p, netz: k.getMesh(), mat: p.getMaterial() })));
const alle = a => { const o = [], e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); o.push(...e.slice(0, a.getElementSize())); } return o; };
const alt = netze(ziel), neu = netze(stand);

{ // Beleg für die Voraussetzung
  const a = alt.find(t => t.name === 'Female_Ranger_Feet').p, b = neu.find(t => t.name === 'Female_Ranger_Feet').p, e = [], g = [], w = [], f = [];
  for (let i = 0; i < a.getAttribute('POSITION').getCount(); i += 37) {
    a.getAttribute('POSITION').getElement(i, e); a.getAttribute('JOINTS_0').getElement(i, g); a.getAttribute('WEIGHTS_0').getElement(i, w); b.getAttribute('POSITION').getElement(i, f);
    const m = mische(g, w); for (let k = 0; k < 3; k++) assert(Math.abs(m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k] - f[k]) < 5e-5, 'Standmodell steht nicht in der Ruhepose');
  }
}

// ---- Alter Kopf in der Ruhepose als Quelle der Gewichte, nach Zellen von 1 cm sortiert
const quelle = { pos: [], gel: [], gew: [] }, zellen = new Map(), Z = .01;
for (const t of alt.filter(t => t.name === 'Kopf')) { const P = alle(t.p.getAttribute('POSITION')), G = alle(t.p.getAttribute('JOINTS_0')), W = alle(t.p.getAttribute('WEIGHTS_0')); for (let i = 0; i < P.length / 3; i += 3) { const g = G.slice(4 * i, 4 * i + 4), w = W.slice(4 * i, 4 * i + 4), m = mische(g, w), p = P.slice(3 * i, 3 * i + 3), q = [0, 1, 2].map(k => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]), s = q.map(v => Math.floor(v / Z)).join(); (zellen.get(s) ?? zellen.set(s, []).get(s)).push(quelle.pos.length / 3); quelle.pos.push(...q); quelle.gel.push(...g); quelle.gew.push(...w); } }
function naechste(p) {
  const c = p.map(v => Math.floor(v / Z)); let fund = [];
  for (let r = 1; r < 14 && fund.length < 6; r += r < 3 ? 1 : 3) { fund = []; for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) for (const i of zellen.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) fund.push([Math.hypot(p[0] - quelle.pos[3 * i], p[1] - quelle.pos[3 * i + 1], p[2] - quelle.pos[3 * i + 2]), i]); }
  assert(fund.length, 'Keine Gewichte bei ' + p); const summe = new Map();
  for (const [d, i] of fund.sort((a, b) => a[0] - b[0]).slice(0, 6)) for (let k = 0; k < 4; k++) { const w = quelle.gew[4 * i + k] / (d + .002); if (w) summe.set(quelle.gel[4 * i + k], (summe.get(quelle.gel[4 * i + k]) ?? 0) + w); }
  const beste = [...summe].sort((a, b) => b[1] - a[1]).slice(0, 4), s = beste.reduce((a, b) => a + b[1], 0); while (beste.length < 4) beste.push([0, 0]);
  return [beste.map(b => b[0]), beste.map(b => b[1] / s)];
}

// ---- Bilder: höchstens 4096, verlustarm als WebP
ziel.createExtension(EXTTextureWebP).setRequired(true);
const bilder = new Map();
async function bild(t) {
  if (!t) return null;
  if (!bilder.has(t)) bilder.set(t, ziel.createTexture(t.getName()).setMimeType('image/webp').setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).removeAlpha().webp({ quality: 94, smartSubsample: true }).toBuffer())));
  return bilder.get(t);
}

/** Ruhiger Ausdruck nach dem Zielbild: Die Studie steht mit zusammengezogenen Brauen und hängenden Mundwinkeln. */
const AUSDRUCK = { BraueEngL: -.45, BraueEngR: -.45, LachenL: .06, LachenR: .06 };
/** Lage und Normale im Stand samt Ausdruck. Entlang der Gesichtsmitte sind Normalen der Studie falsch (bis 90°): Was mehr als 18° von der Fläche abweicht, wird neu gerechnet. */
function ruhig(t, name) {
  const pos = alle(t.p.getAttribute('POSITION')), nor = alle(t.p.getAttribute('NORMAL')), I = t.p.getIndices().getArray(), e = [];
  (t.netz.getExtras().targetNames ?? []).forEach((f, i) => { if (AUSDRUCK[f]) for (const [sem, feld] of [['POSITION', pos], ['NORMAL', nor]]) { const a = t.p.listTargets()[i].getAttribute(sem); if (a) for (let j = 0; j < a.getCount(); j++) { a.getElement(j, e); for (let k = 0; k < 3; k++) feld[3 * j + k] += AUSDRUCK[f] * e[k]; } } });
  if (name !== 'Kopf') return { pos, nor };
  const orte = new Map(), ort = Array.from({ length: pos.length / 3 }, (_, i) => { const s = pos.slice(3 * i, 3 * i + 3).map(v => Math.round(v * 1e5)).join(); return orte.get(s) ?? (orte.set(s, i), i); }), summe = new Float64Array(pos.length); let neu = 0;
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(v => pos.slice(3 * v, 3 * v + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) summe[3 * ort[I[i + q]] + k] += n[k]; }
  for (let i = 0; i < ort.length; i++) { const g = [...summe.slice(3 * ort[i], 3 * ort[i] + 3)], l = Math.hypot(...g), n = nor.slice(3 * i, 3 * i + 3), m = Math.hypot(...n); if (l && g.reduce((a, v, k) => a + v * n[k], 0) / l / m < Math.cos(18 * Math.PI / 180)) { neu++; g.forEach((v, k) => { nor[3 * i + k] = v / l; }); } }
  console.log('Kopf:', neu, 'von', ort.length, 'Normalen neu gerechnet'); return { pos, nor };
}
const NAMEN = { HeadMesh_HeadMaterial_0: 'Kopf', LeftEyeball_EyeMaterial_0: 'Augapfel_L', RightEyeball_EyeMaterial_0: 'Augapfel_R', 'Brauen, Wimpern und Ansatz': 'Brauen und Wimpern', 'Schläfenlocken': 'Schlaefenlocken' };
const NEU = new Set(['Kopf', 'Augapfel_L', 'Augapfel_R', 'Brauen und Wimpern', 'Schlaefenlocken', 'Deckhaar', 'Seitenhaare', 'Haar_Long', 'Haargrund', 'Knoten', 'Lose Locken', 'Scheitel', 'Schlaefen', 'Kragen', 'BL_Halsbeleg']);
for (const t of alt) if (NEU.has(t.name) || t.name === 'Mundraum') t.k.dispose();
const vater = alt.find(t => t.name === 'BL_Jacke').k.getParentNode();
for (const t of neu) {
  const name = NAMEN[t.name] ?? t.name; if (!NEU.has(name)) continue;
  const gleich = alt.find(a => a.name === name && a.p.getAttribute('POSITION').getCount() === t.p.getAttribute('POSITION').getCount()), idx = [...t.p.getIndices().getArray()];
  // Mehrere Teile teilen sich ein Eckfeld. Benutzte Ecken behalten ihre Reihenfolge, daran hängen die Ringe der Strähnen.
  const wahl = [...new Set(idx)].sort((a, b) => a - b), nummer = new Map(wahl.map((v, i) => [v, i]));
  const still = ruhig(t, name), pos = [], nor = [], gel = [], gew = [], um = [], e = [], n = [];
  for (const i of wahl) {
    for (let k = 0; k < 3; k++) { e[k] = still.pos[3 * i + k]; n[k] = still.nor[3 * i + k]; } let g = [kopfknochen, 0, 0, 0], w = [1, 0, 0, 0];
    if (gleich) { gleich.p.getAttribute('JOINTS_0').getElement(i, g = []); gleich.p.getAttribute('WEIGHTS_0').getElement(i, w = []); } else if (name === 'Kopf') [g, w] = naechste(e);
    const m = mische(g, w), u = umkehr(m); um.push(u); pos.push(...drehe(u, [0, 1, 2].map(k => e[k] - m[12 + k]))); const v = drehe(u, n), l = Math.hypot(...v) || 1; nor.push(...v.map(x => x / l)); gel.push(...g); gew.push(...w);
  }
  const acc = (typ, feld) => ziel.createAccessor().setBuffer(puffer).setType(typ).setArray(feld), p = ziel.createPrimitive().setIndices(acc('SCALAR', Uint32Array.from(idx, i => nummer.get(i))));
  p.setAttribute('POSITION', acc('VEC3', Float32Array.from(pos))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(nor))).setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(gel))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(gew)));
  for (const [sem, typ, b] of [['TEXCOORD_0', 'VEC2', 2], ['COLOR_0', 'VEC3', 3]]) { const a = t.p.getAttribute(sem); if (a) p.setAttribute(sem, acc(typ, Float32Array.from(wahl.flatMap(i => a.getElement(i, []).slice(0, b))))); }
  const m0 = t.mat, m = ziel.createMaterial(m0.getName()).setBaseColorFactor(m0.getBaseColorFactor()).setRoughnessFactor(m0.getRoughnessFactor()).setMetallicFactor(m0.getMetallicFactor()).setNormalScale(m0.getNormalScale()).setDoubleSided(m0.getDoubleSided());
  m.setBaseColorTexture(await bild(m0.getBaseColorTexture())).setNormalTexture(await bild(m0.getNormalTexture())).setMetallicRoughnessTexture(await bild(m0.getMetallicRoughnessTexture()));
  const netz = ziel.createMesh(name).addPrimitive(p.setMaterial(m)), formen = t.netz.getExtras().targetNames ?? [], lid = formen.flatMap((f, i) => /^Lidschluss/.test(f) ? [t.p.listTargets()[i]] : []);
  if (lid.length) {
    const summe = sem => Float32Array.from(wahl.flatMap((i, q) => { const s = [0, 0, 0]; for (const z of lid) { const a = z.getAttribute(sem); if (a) a.getElement(i, e).forEach((v, k) => { s[k] += v; }); } return drehe(um[q], s); }));
    p.addTarget(ziel.createPrimitiveTarget('Lidschluss').setAttribute('POSITION', acc('VEC3', summe('POSITION'))).setAttribute('NORMAL', acc('VEC3', summe('NORMAL'))));
    netz.setExtras({ targetNames: ['Lidschluss'] }).setWeights([0]);
  }
  const knoten = ziel.createNode(name).setMesh(netz).setSkin(haut); if (vater) vater.addChild(knoten); else wz.listScenes()[0].addChild(knoten);
  console.log(name, idx.length / 3, 'Dreiecke', gleich ? 'Gewichte je Ecke' : name === 'Kopf' ? 'Gewichte vom alten Kopf' : 'am Kopfknochen');
}
await ziel.transform(prune({ keepLeaves: true, keepAttributes: true }));
// Kein `reorder`: Umsortieren zerstört die Ringfolge der Strähnen. Verlustfrei packen.
ziel.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await mkdir(dirname(AUS), { recursive: true }); await io.write(AUS, ziel);
console.log(AUS, ((await stat(AUS)).size / 1048576).toFixed(1), 'MB');
