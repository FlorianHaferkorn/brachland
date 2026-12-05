/**
 * BRACHLAND — Zielbild-Tier in die Kampfdatei setzen (D576), zweiter Schritt nach `tools/tierspiel.py bau`.
 *
 *   npx tsx tools/tierspiel_pack.ts <tier> <ordner>
 *     liest  public/creatures/kampf/<tier>.glb (Skelett, Clips) und <ordner>/<tier>-{knochen,lod0,lod1}.json + Karten (PNG)
 *     schreibt public/creatures/kampf/<tier>-zb.glb: LOD0 im Knoten des alten Netzes, LOD1 als `<Knoten>_LOD1` mit demselben
 *     Skin und denselben Karten (1024², WebP) — die Clips (≈ 200 KB) stehen nur einmal in der Datei
 *
 * Was bleibt (Byte für Byte bis auf die Meshopt-Neukodierung): Knotennamen, Hierarchie, Drehungen und Skalen der Knochen,
 * alle Drehkanäle der Clips, Clipnamen und -längen. Was sich ändert: die **Lage der Gelenke** (Ruhelage) folgt dem neuen
 * Körper — dazu werden die Ruheverschiebungen der Knochen ersetzt, ihre Verschiebungskanäle um denselben Betrag versetzt
 * (die Bewegung im Clip bleibt dieselbe, nur um das neue Gelenk) und die inversen Bindematrizen neu gerechnet. Das Netz
 * kommt neu, mit UV, Normalen und drei Karten (Farbe, Normale, Rauheit im Grünkanal); der Signalpunkt ist ein zweites
 * Material. Das alte Netz und seine Vertexfarbe fallen weg.
 */
import { Accessor, Document, NodeIO, type Node, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readFileSync, statSync } from 'node:fs';

type M4 = number[];
const mul = (a: M4, b: M4): M4 => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const inv = (m: M4): M4 => {
  // Gauss-Jordan auf 4×4 (spaltenweise gespeichert)
  const a = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => (c === r ? 1 : 0))));
  for (let i = 0; i < 4; i++) {
    let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d;
    for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; }
  }
  const o = new Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4];
  return o;
};
const punkt = (m: M4, p: number[]) => [0, 1, 2].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
/** Blender (z oben) → glTF (y oben). */
const gl = (p: number[]) => [p[0], p[2], -p[1]];

interface Teil { material: string; P: number[][]; N: number[][]; UV: number[][]; J: string[][]; W: number[][]; I: number[] }
const SIGNAL = [0.62, 0.81, 0.89];

async function baue(tier: string, ordner: string, io: NodeIO) {
  const quelle = `public/creatures/kampf/${tier}.glb`;
  const ziel = `public/creatures/kampf/${tier}-zb.glb`;
  const doc = await io.read(quelle);
  await doc.transform(dequantize());
  const root = doc.getRoot(), buf = root.listBuffers()[0];
  const skin = root.listSkins()[0], joints = skin.listJoints();
  const knoten = root.listNodes().find(n => n.getSkin() === skin && n.getMesh())!;
  // B: Raum der Eckattribute → Welt; für jedes Gelenk gleich (J_welt · IBM), sonst stimmt die Datei nicht.
  const ibm = skin.getInverseBindMatrices()!.getArray()!;
  const B = mul(joints[0].getWorldMatrix() as unknown as M4, Array.from(ibm.slice(0, 16)));
  let streu = 0;
  joints.forEach((j, k) => { const b = mul(j.getWorldMatrix() as unknown as M4, Array.from(ibm.slice(k * 16, k * 16 + 16))); streu = Math.max(streu, ...b.map((v, i) => Math.abs(v - B[i]))); });
  if (streu > 1e-3) throw new Error(`${quelle}: J·IBM nicht für alle Gelenke gleich (${streu})`);
  const Binv = inv(B);

  // Gelenke: neue Ruhelage in Welt, Eltern vor Kindern.
  const kn = JSON.parse(readFileSync(`${ordner}/${tier}-knochen.json`, 'utf8')).knochen as Record<string, { alt: number[]; neu: number[] }>;
  const tiefe = (n: Node) => { let d = 0; for (let p = n.getParentNode(); p; p = p.getParentNode()) d++; return d; };
  let abweichung = 0;
  const versatz = new Map<Node, number[]>();
  const altWelt = new Map(joints.map(j => [j, j.getWorldMatrix() as unknown as M4]));
  for (const j of [...joints].sort((a, b) => tiefe(a) - tiefe(b))) {
    const e = kn[j.getName()]; if (!e) continue;
    const w = altWelt.get(j)!;
    abweichung = Math.max(abweichung, Math.hypot(...gl(e.alt).map((v, i) => v - w[12 + i])));
    const eltern = j.getParentNode();
    const lokal = eltern ? punkt(inv(eltern.getWorldMatrix() as unknown as M4), gl(e.neu)) : gl(e.neu);
    const t = j.getTranslation();
    versatz.set(j, lokal.map((v, i) => v - t[i]));
    j.setTranslation(lokal as [number, number, number]);
  }
  if (abweichung > 2e-3) throw new Error(`${tier}: Gelenke aus Blender passen nicht zur Datei (${(abweichung * 100).toFixed(2)} cm)`);
  // Verschiebungskanäle um denselben Betrag: die Bewegung im Clip bleibt, nur um das neue Gelenk.
  for (const a of root.listAnimations()) for (const c of a.listChannels()) {
    const d = versatz.get(c.getTargetNode()!); if (!d || c.getTargetPath() !== 'translation') continue;
    const out = c.getSampler()!.getOutput()!; const arr = out.getArray()!.slice();
    const n = c.getSampler()!.getInterpolation() === 'CUBICSPLINE' ? 3 : 1;
    for (let i = 0; i < arr.length / 3; i++) if (n === 1 || i % 3 === 1) for (let k = 0; k < 3; k++) arr[i * 3 + k] += d[k];
    out.setArray(arr);
  }
  const neuIbm = new Float32Array(joints.length * 16);
  joints.forEach((j, k) => neuIbm.set(mul(inv(j.getWorldMatrix() as unknown as M4), B), k * 16));
  skin.getInverseBindMatrices()!.setArray(neuIbm);

  // Netz
  const index = new Map(joints.map((j, k) => [j.getName(), k]));
  const L = [0, 1, 2].map(c => [0, 1, 2].map(r => Binv[c * 4 + r]));   // L[c][r]
  const karte = (art: string, farbraum: string): Texture => {
    const t = doc.createTexture(`${tier}_${art}`).setImage(readFileSync(`${ordner}/${tier}_${art}.png`)).setMimeType('image/png').setURI(`${tier}_${art}.png`);
    void farbraum; return t;
  };
  const koerper = doc.createMaterial(`zielbild_${tier}`).setMetallicFactor(0).setRoughnessFactor(1)
    .setBaseColorTexture(karte('farbe', 'srgb')).setNormalTexture(karte('normale', 'linear')).setMetallicRoughnessTexture(karte('rau', 'linear'));
  const signal = doc.createMaterial('zielbild_signal').setBaseColorFactor([...SIGNAL, 1] as [number, number, number, number])
    .setEmissiveFactor(SIGNAL as [number, number, number]).setRoughnessFactor(0.4).setMetallicFactor(0);
  let dreiecke = 0, ohne = 0;
  const baueNetz = (lod: 0 | 1) => {
    const netz = JSON.parse(readFileSync(`${ordner}/${tier}-lod${lod}.json`, 'utf8')) as { teile: Teil[] };
    const mesh = doc.createMesh(`${tier}_zielbild_lod${lod}`);
    for (const t of netz.teile) {
      const n = t.P.length;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        P.set(punkt(Binv, gl(t.P[i])), i * 3);
        // Normale: inverse Transponierte des linearen Teils von B⁻¹ — B ist eine Ähnlichkeit, also genügt L, dann normieren.
        const g = gl(t.N[i]); const q = [0, 1, 2].map(r => L[0][r] * g[0] + L[1][r] * g[1] + L[2][r] * g[2]); const l = Math.hypot(...q) || 1;
        N.set(q.map(v => v / l), i * 3); UV.set(t.UV[i], i * 2);
        let summe = 0;
        t.J[i].forEach((name, k) => { const x = index.get(name); if (x === undefined) return; J[i * 4 + k] = x; W[i * 4 + k] = t.W[i][k]; summe += t.W[i][k]; });
        if (summe <= 0) { ohne++; J[i * 4] = 0; W[i * 4] = 1; } else for (let k = 0; k < 4; k++) W[i * 4 + k] /= summe;
      }
      const acc = (name: string, typ: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', a: Float32Array | Uint16Array | Uint32Array) => doc.createAccessor(name).setType(typ).setArray(a as never).setBuffer(buf);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', acc('P', 'VEC3', P)).setAttribute('NORMAL', acc('N', 'VEC3', N)).setAttribute('TEXCOORD_0', acc('UV', 'VEC2', UV))
        .setAttribute('JOINTS_0', acc('J', 'VEC4', J)).setAttribute('WEIGHTS_0', acc('W', 'VEC4', W))
        .setIndices(acc('I', 'SCALAR', n > 65535 ? new Uint32Array(t.I) : new Uint16Array(t.I)))
        .setMaterial(t.material === 'tier_signal' ? signal : koerper);
      mesh.addPrimitive(prim); if (lod === 0) dreiecke += t.I.length / 3;
    }
    return mesh;
  };
  if (ohne) console.warn(`  ${ohne} Ecken ohne Gewicht → am ersten Gelenk`);
  // LOD0 im alten Knoten, LOD1 als Geschwister mit demselben Skin (`<Knoten>_LOD1`, die Laufzeit blendet um).
  const alt = knoten.getMesh()!; knoten.setMesh(baueNetz(0)); alt.dispose();
  const lod1 = doc.createNode(`${knoten.getName()}_LOD1`).setMesh(baueNetz(1)).setSkin(skin);
  (knoten.getParentNode() ?? root.listScenes()[0]).addChild(lod1);
  for (const m of root.listMaterials()) if (m !== koerper && m !== signal && !root.listMeshes().some(me => me.listPrimitives().some(p => p.getMaterial() === m))) m.dispose();
  const kante = 1024;
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [kante, kante], quality: 85 }),
    quantize({ pattern: /^(JOINTS_|WEIGHTS_)/, quantizeWeight: 8 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(ziel, doc);
  console.log(`${ziel}: LOD0 ${dreiecke} Dreiecke, LOD1 ${lod1.getMesh()!.listPrimitives().reduce((s, p) => s + p.getIndices()!.getCount() / 3, 0)}, Karten ${kante}², ${(statSync(ziel).size / 1024).toFixed(0)} KB · Gelenke aus Blender ±${(abweichung * 1000).toFixed(2)} mm · ${versatz.size} Gelenke versetzt`);
}

const [tier, ordner] = process.argv.slice(2);
if (!tier || !ordner) { console.error('Aufruf: npx tsx tools/tierspiel_pack.ts <tier> <ordner>'); process.exit(1); }
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await baue(tier, ordner, io);
void Accessor; void Document;
