/** D565: diffusen Lichttransport aus den gepackten Spielflächen eines Orts backen.
 * npx tsx tools/ortlicht.ts <ort> <bauten.glb> <boden.glb> <ausgabe.bin>
 * Himmelslicht und gerichtete Sonne getrennt, damit ein anderer Sonnenstand
 * die gebackene Reflexion ausblenden kann. Keine Lichtquelle in der Textur. */
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import sharp from 'sharp';
import { Akte, sonnenstand } from './ortlogik.js';

const [name, bauten, boden, ausgabe] = process.argv.slice(2);
if (!ausgabe || !/^[a-z0-9-]+$/.test(name)) throw Error('Aufruf: ortlicht.ts <ort> <bauten.glb> <boden.glb> <ausgabe.bin>');
const akte = Akte.parse(JSON.parse(readFileSync('tools/ort/' + name + '.json', 'utf8')));
const sonne = new THREE.Vector3(...sonnenstand(akte.sonne.azimut, akte.sonne.hoehe)).normalize();
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const teile = [];
// Haus-GLBs bleiben in Hausmetern. Das Ortslicht liegt wie die Sonnenbahn
// in Weltachsen. Die Verschiebung zum Planum übernimmt useOrtlicht.
const ohneBoden = boden==='-' && akte.export?.boden===false;
for (const pfad of ohneBoden ? [bauten] : [bauten, boden]) {
  const dokument = await io.read(pfad);
  for (const knoten of dokument.getRoot().listNodes()) {
    const netz = knoten.getMesh();
    if (!netz) continue;
    const welt = new THREE.Matrix4().fromArray(knoten.getWorldMatrix());
    if (akte.hausbau) welt.premultiply(new THREE.Matrix4().makeRotationY(akte.hausbau.drehung));
    if (pfad === boden) welt.elements[13] += .02; // BauwerkBoden
    for (const prim of netz.listPrimitives()) {
      if (akte.hausbau && prim.getMaterial()?.getName().endsWith('_Glas')) continue;
      const position = prim.getAttribute('POSITION')!;
      teile.push({ position, index: prim.getIndices(), material: prim.getMaterial(), welt, grund: pfad === boden });
    }
  }
}
const ecken = teile.reduce((n, t) => n + t.position.getCount(), 0);
const indices = teile.reduce((n, t) => n + (t.index ?? t.position).getCount(), 0);
if (!indices) throw Error('Keine Geometrie im Ortsmodell');
const xyz = new Float32Array(ecken * 3);
const index = new Uint32Array(indices);
const albedo = new Uint16Array(ecken);
const farben: THREE.Vector3[] = [];
const grenzen = new THREE.Box3();
let ecke = 0, zeiger = 0;
const punkt = new THREE.Vector3();
const werte: number[] = [];
for (const teil of teile) {
  const material = teil.material;
  const faktor = material?.getBaseColorFactor() ?? [1, 1, 1];
  const farbe = new THREE.Vector3(faktor[0], faktor[1], faktor[2]);
  const bild = material?.getBaseColorTexture()?.getImage();
  if (bild) {
    // Mittlere diffuse Reflexion je Teil, transparente UV-Ränder auslassen.
    const probe = await sharp(bild).resize(64, 64).ensureAlpha().raw().toBuffer();
    const summe = new THREE.Vector3();
    const rgb = new THREE.Color();
    let gewicht = 0;
    for (let i = 0; i < probe.length; i += 4) {
      rgb.setRGB(probe[i] / 255, probe[i+1] / 255, probe[i+2] / 255, THREE.SRGBColorSpace);
      const a = probe[i+3] / 255;
      summe.x += a * rgb.r; summe.y += a * rgb.g; summe.z += a * rgb.b;
      gewicht += a;
    }
    if (gewicht) farbe.multiply(summe.divideScalar(gewicht));
  }
  for (let i = 0; i < teil.position.getCount(); i++) {
    punkt.fromArray(teil.position.getElement(i, werte)).applyMatrix4(teil.welt);
    punkt.toArray(xyz, (ecke + i) * 3);
    if (!teil.grund) grenzen.expandByPoint(punkt);
    albedo[ecke + i] = farben.length;
  }
  farben.push(farbe.clampScalar(0, .95));
  for (let i = 0; i < (teil.index ?? teil.position).getCount(); i++) {
    index[zeiger++] = ecke + (teil.index ? teil.index.getScalar(i) : i);
  }
  ecke += teil.position.getCount();
}
if (grenzen.isEmpty()) throw Error('Keine Bauten im Ortsmodell');
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
geo.setIndex(new THREE.BufferAttribute(index, 1));
const bvh = new MeshBVH(geo);
const mitte = grenzen.getCenter(new THREE.Vector3());
const schritt = Math.max(.45, ...grenzen.getSize(new THREE.Vector3()).toArray().map(n => n / 72));
grenzen.expandByScalar(3 * schritt);
const masse = grenzen.getSize(new THREE.Vector3()).toArray().map(n => Math.ceil(n / schritt));
const [nx, ny, nz] = masse;
const anzahl = nx * ny * nz;
const start = mitte.addScaledVector(new THREE.Vector3(nx, ny, nz), -.5 * schritt);
const kopf = new Float32Array([565, nx, ny, nz, ...start.toArray(), schritt, ...sonne.toArray()]);
const daten = new Uint8Array(anzahl * 8);
const strahl = new THREE.Ray();
const sonnenstrahl = new THREE.Ray(new THREE.Vector3(), sonne);
const gewicht = new THREE.Vector3();
const himmel = new THREE.Vector3(), ruecklicht = new THREE.Vector3();
const normal = new THREE.Vector3(), achse = new THREE.Vector3(0, 0, 1);
const drehung = new THREE.Quaternion();
const proben = 64;
const richtungen = Array.from({ length: proben }, (_, i) => {
  const y = 1 - (2 * i + 1) / proben;
  const radius = Math.sqrt(1 - y * y), phi = i * Math.PI * (3 - Math.sqrt(5));
  return new THREE.Vector3(radius * Math.cos(phi), y, radius * Math.sin(phi));
});
console.log(name, indices / 3, 'Dreiecke, Raster', masse, 'Abstand', schritt, 'm');
for (let i = 0; i < anzahl; i++) {
  punkt.set(i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny)));
  punkt.addScalar(.5).multiplyScalar(schritt).add(start);
  himmel.setScalar(0); ruecklicht.setScalar(0);
  let offen = 0;
  let seed = i + 1;
  function zufall() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (const richtung of richtungen) {
    strahl.set(punkt, richtung);
    gewicht.setScalar(1);
    for (let sprung = 0; sprung <= 2; sprung++) {
      const treffer = bvh.raycastFirst(strahl, THREE.DoubleSide, .004, 40);
      if (!treffer) {
        if (strahl.direction.y > 0) {
          if (sprung === 0) offen++;
          else himmel.add(gewicht);
        }
        break;
      }
      if (sprung === 2) break;
      normal.copy(treffer.face!.normal);
      if (normal.dot(strahl.direction) > 0) normal.negate();
      gewicht.multiply(farben[albedo[treffer.face!.a]]);
      strahl.origin.copy(treffer.point).addScaledVector(normal, .008);
      sonnenstrahl.origin.copy(strahl.origin);
      const einfall = normal.dot(sonne);
      if (einfall > 0 && !bvh.raycastFirst(sonnenstrahl, THREE.DoubleSide, .002, 60)) {
        ruecklicht.addScaledVector(gewicht, einfall);
      }
      // Cosinusverteilte Streuung an der getroffenen Fläche.
      const u = zufall(), phi = zufall() * 2 * Math.PI;
      drehung.setFromUnitVectors(achse, normal);
      strahl.direction.set(Math.sqrt(u) * Math.cos(phi), Math.sqrt(u) * Math.sin(phi), Math.sqrt(1-u)).applyQuaternion(drehung);
    }
  }
  // Das obere Halbrund entspricht vollem Himmelslicht. Reflexionen mit
  // vierfacher Präzision speichern, beide Felder linear interpolierbar.
  const kodieren = (v: number) => Math.min(255, Math.round(v * 4 * 255 / proben));
  daten.set(himmel.toArray().map(kodieren), i * 4);
  daten[i * 4 + 3] = Math.round(offen * 510 / proben);
  daten.set(ruecklicht.toArray().map(kodieren), (anzahl + i) * 4);
}
writeFileSync(ausgabe, Buffer.concat([new Uint8Array(kopf.buffer), daten]), { flag: 'wx' });
console.log('Ortslicht:', anzahl, 'Proben,', daten.length + kopf.byteLength, 'Bytes');
