/**
 * BRACHLAND — Falllaub mit Blattumriss (D742).
 *
 * Der Pflanzenexport kürzt das ausgerechnete Falllaub auf ein bis zwei Dreiecke je Blatt; aus der Nähe lagen dort
 * eckige Splitter. Hier wird jedes Blatt an seiner Stelle durch eine an der Mittelrippe geknickte Fläche ersetzt:
 * gleiche Mitte, Länge, Lage und Farbe, dazu UV (x quer, y vom Stiel zur Spitze). Den Umriss schneidet das Material
 * (`src/world/laubstreu.ts`). Aufruf: npx tsx tools/laubstreu.ts public/bauten-ziel/felsmulde-pflanzen.glb
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Vector3 } from 'three';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Breite zu Länge eines Buchenblatts (Fagus sylvatica: 5–10 cm lang, 3–7 cm breit). */
export const BREITE = .62;
/** So weit stehen die Blattränder über der Mittelrippe, im Verhältnis zur halben Breite. */
const KNICK = .22;

/** Sechs Ecken einer geknickten Blattfläche; `ecken` sind die Punkte des alten Splitters. */
export function blatt(ecken: Vector3[], oben = new Vector3(0, 1, 0)): { punkte: Vector3[]; normalen: Vector3[] } {
  let a = ecken[0]!, b = ecken[1]!, laenge = 0;
  for (const p of ecken) for (const q of ecken) if (p.distanceTo(q) > laenge) { a = p; b = q; laenge = p.distanceTo(q); }
  const achse = b.clone().sub(a).normalize(), mitte = ecken.reduce((s, p) => s.add(p), new Vector3()).divideScalar(ecken.length);
  const n = new Vector3();
  for (const p of ecken) { const k = p.clone().sub(a).cross(b.clone().sub(a)); if (k.length() > n.length()) n.copy(k); }
  if (n.lengthSq() < 1e-12) n.copy(oben).addScaledVector(achse, -oben.dot(achse));
  n.normalize(); if (n.dot(oben) < 0) n.negate();
  const quer = n.clone().cross(achse).normalize(), halb = laenge * BREITE / 2;
  const punkte: Vector3[] = [], normalen: Vector3[] = [];
  for (const y of [-.5, .5]) for (const x of [-1, 0, 1]) {
    punkte.push(mitte.clone().addScaledVector(achse, y * laenge).addScaledVector(quer, x * halb).addScaledVector(n, Math.abs(x) * halb * KNICK));
    normalen.push(n.clone().addScaledVector(quer, -x * KNICK).normalize());
  }
  return { punkte, normalen };
}
export const FLAECHEN = [0, 4, 1, 0, 3, 4, 1, 5, 2, 1, 4, 5];

async function wandle(datei: string) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(datei), puffer = doc.getRoot().listBuffers()[0]!;
  let blaetter = 0, material = doc.getRoot().listMaterials().find(m => m.getName() === 'Laubstreu');
  if (material) { console.log(`${datei}: Laub ist schon umgebaut.`); return; }
  for (const knoten of doc.getRoot().listNodes()) {
    if (!knoten.getName().startsWith('Laubstreu') || !knoten.getMesh()) continue;
    for (const p of knoten.getMesh()!.listPrimitives()) {
      material ??= p.getMaterial()!.clone().setName('Laubstreu').setDoubleSided(true);
      const P = p.getAttribute('POSITION')!, C = p.getAttribute('COLOR_0')!, I = p.getIndices()!, n = P.getCount(), e: number[] = [];
      const vater = Array.from({ length: n }, (_, i) => i);
      const wurzel = (i: number) => { while (vater[i] !== i) i = vater[i] = vater[vater[i]!]!; return i; };
      const orte = new Map<string, number>(), punkt = Array.from({ length: n }, (_, i) => new Vector3().fromArray(P.getElement(i, e)));
      punkt.forEach((q, i) => { const k = q.toArray().join(); const alt = orte.get(k); if (alt === undefined) orte.set(k, i); else vater[wurzel(i)] = wurzel(alt); });
      for (let i = 0; i < I.getCount(); i += 3) for (const j of [1, 2]) vater[wurzel(I.getScalar(i + j))] = wurzel(I.getScalar(i));
      const teile = new Map<number, number[]>();
      for (let i = 0; i < n; i++) { const w = wurzel(i); (teile.get(w) ?? teile.set(w, []).get(w)!).push(i); }
      const z = teile.size * 6, Feld = P.getArray()!.constructor as new (l: number) => Int16Array<ArrayBuffer>;
      const pos = doc.createAccessor().setType('VEC3').setArray(new Feld(z * 3)).setNormalized(P.getNormalized()).setBuffer(puffer);
      const nor = doc.createAccessor().setType('VEC3').setArray(new Int8Array(z * 3)).setNormalized(true).setBuffer(puffer);
      const uv = doc.createAccessor().setType('VEC2').setArray(new Uint8Array(z * 2)).setNormalized(true).setBuffer(puffer);
      const farbe = doc.createAccessor().setType(C.getType()).setArray(new (C.getArray()!.constructor as new (l: number) => Uint8Array<ArrayBuffer>)(z * C.getElementSize())).setNormalized(C.getNormalized()).setBuffer(puffer);
      const index = new Uint32Array(teile.size * FLAECHEN.length);
      let k = 0;
      for (const liste of teile.values()) {
        const b = blatt(liste.map(i => punkt[i]!)), ton = C.getElement(liste[0]!, []);
        for (let j = 0; j < 6; j++) {
          const q = b.punkte[j]!.toArray();
          pos.setElement(k * 6 + j, P.getArray() instanceof Float32Array || P.getNormalized() ? q : q.map(Math.round));
          nor.setElement(k * 6 + j, b.normalen[j]!.toArray());
          uv.setElement(k * 6 + j, [(j % 3) / 2, Math.floor(j / 3)]);
          farbe.setElement(k * 6 + j, ton);
        }
        FLAECHEN.forEach((f, j) => { index[k * FLAECHEN.length + j] = k * 6 + f; });
        k++;
      }
      p.setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setAttribute('TEXCOORD_0', uv).setAttribute('COLOR_0', farbe)
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(index).setBuffer(puffer)).setMaterial(material);
      blaetter += teile.size;
    }
  }
  if (!blaetter) throw Error('Kein Falllaub gefunden.');
  await doc.transform(prune({ keepAttributes: true, keepExtras: true, keepLeaves: true }));
  await io.write(datei, doc);
  console.log(`${datei}: ${blaetter} Blätter, ${blaetter * 4} Dreiecke`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) for (const d of process.argv.slice(2)) await wandle(d);
