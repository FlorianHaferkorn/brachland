/**
 * D1646–D1655 · node tools/stubenpack.mjs im Repo. Lokale Poly-Haven-Quellen
 * (CC0, assets/HERKUNFT.md). Maße in m aus glTF, Ursprung mittig am Boden.
 * Keine Skalierung. Alle Kantenlängen in Pixeln und Packparameter sind Setzungen.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { center, dedup, flatten, getBounds, join, quantize, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix4, Quaternion, Triangle, Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

const ziel = 'public/stuben';
const modelle = [
  ['regal', 'Shelf_01', 1024],
  ['kiste', 'wooden_crate_01', 1024],
  ['hammer', 'cross_pein_hammer', 512, 'stiel'],
  ['schluessel', 'adjustable_wrench', 512, 'stiel'],
  ['saege', 'handsaw_wood', 512, 'blatt'],
  ['werkzeugkasten', 'metal_toolbox', 768],
  ['eimer', 'wooden_bucket_01', 512],
  ['fass', 'Barrel_02', 768],
  ['leiter', 'wooden_ladder', 768],
];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const paket = new Map();
await MeshoptSimplifier.ready;
sharp.concurrency(1);

/** Griff und Kopf sind verschieden dick. Werkzeuge auf die Stützebene der
 * konvexen Hülle legen, die der flachen Lage am nächsten kommt und den
 * geschätzten Schwerpunkt trägt (Setzung: Mitte des umschließenden Quaders). */
function hinlegen(dokument, art) {
  const drehung = art === 'blatt' ? new Quaternion(.5, .5, .5, .5)
    : new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  const halter = dokument.createNode('Auflage');
  const szene = dokument.getRoot().listScenes()[0];
  for (const kind of szene.listChildren()) halter.addChild(kind);
  szene.addChild(halter);
  halter.setRotation(drehung.toArray());
  const punkte = [];
  halter.traverse(knoten => {
    const welt = new Matrix4().fromArray(knoten.getWorldMatrix());
    for (const flaeche of knoten.getMesh()?.listPrimitives() ?? []) {
      const ort = flaeche.getAttribute('POSITION');
      for (let i = 0; i < ort.getCount(); i++) punkte.push(new Vector3(...ort.getElement(i, [])).applyMatrix4(welt));
    }
  });
  const { min, max } = getBounds(szene);
  const mitte = new Vector3(...min).lerp(new Vector3(...max), .5);
  // Das Lot muss im Stützdreieck enden, sonst kippt das Werkzeug weiter.
  const auflage = new ConvexHull().setFromPoints(punkte).faces
    .filter(f => f.normal.y < -.95)
    .sort((a, b) => a.normal.y - b.normal.y)
    .find(f => {
      const ecken = [0, 1, 2].map(i => f.getEdge(i).head().point);
      const lot = mitte.clone().addScaledVector(f.normal, -f.distanceToPoint(mitte));
      return new Triangle(...ecken).containsPoint(lot);
    });
  assert(auflage, 'Keine stabile Lage für das Werkzeug');
  const kippung = new Quaternion().setFromUnitVectors(auflage.normal, new Vector3(0, -1, 0));
  halter.setRotation(kippung.multiply(drehung).toArray());
}

function anzahl(dokument) {
  return dokument.getRoot().listMeshes().flatMap(m => m.listPrimitives())
    .reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
}

for (const [name, quelle, kante, lage] of modelle) {
  const d = await io.read(`.cache/modelle-polyhaven/${quelle}/${quelle}.gltf`);
  const vorher = anzahl(d);
  await d.transform(flatten(), dedup(), join(), weld());
  // Das Regal hat bereits nur 182 Dreiecke. Seine waagrechten Fachböden erhalten.
  if (name !== 'regal') await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: .55, error: .002 }));
  await d.transform(quantize({ quantizePosition: 16, quantizeTexcoord: 14 }));
  if (lage) hinlegen(d, lage);
  await d.transform(center({ pivot: 'below' }));
  for (const bild of d.getRoot().listTextures()) {
    const farbe = bild.getURI().includes('_diff_');
    const pixel = farbe ? kante : Math.min(kante, 512);
    const webp = await sharp(bild.getImage()).resize(pixel, pixel, { fit: 'inside' }).webp({ quality: farbe ? 87 : 90 }).toBuffer();
    bild.setImage(webp).setMimeType('image/webp').setURI('');
  }
  d.createExtension(EXTTextureWebP).setRequired(true);
  const daten = await io.writeBinary(d);
  const zurueck = await io.readBinary(daten);
  const { min, max } = getBounds(zurueck.getRoot().listScenes()[0]);
  const masse = max.map((x, i) => x - min[i]);
  assert(masse.every(x => x > 0 && x < 3));
  assert(Math.abs(min[1]) < 1e-6 && [0, 2].every(i => Math.abs(max[i] + min[i]) < 1e-6));
  assert(zurueck.getRoot().listTextures().every(t => t.getMimeType() === 'image/webp' && t.getImage()?.length));
  console.log(name, vorher, '→', anzahl(zurueck), 'Dreiecke, m', masse.map(x => x.toFixed(5)), daten.byteLength, 'Byte');
  paket.set(name + '.glb', daten);
}
for (const [name, quelle] of [['putz', 'Diffuse'], ['putz-normal', 'nor_gl']]) {
  const bild = sharp(`.cache/material-polyhaven/grey_plaster_02_${quelle}.jpg`);
  paket.set(name + '.webp', await bild.resize(1024, 1024).webp({ quality: 90 }).toBuffer());
}

const groesse = [...paket.values()].reduce((summe, daten) => summe + daten.byteLength, 0);
assert(groesse <= 8_000_000, `Stuben über 8 MB: ${groesse} Byte`);
await mkdir(ziel, { recursive: true });
for (const [name, daten] of paket) await writeFile(ziel + '/' + name, daten);
console.log('Stuben gesamt', groesse, 'Byte');
