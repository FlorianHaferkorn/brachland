/** D566. Blattfläche aus dem tatsächlichen Pflanzenexport ins Raster von ortlicht.ts
 * integrieren. Das unveränderte Grundlicht ist stets die Eingabe, nie ein früheres Ergebnis. */
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, type InstancedMesh } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';

const [grund, ausgabe, ...dateien] = process.argv.slice(2);
if (!dateien.length) throw Error('Grundlicht, Ausgabe und Pflanzen-GLBs angeben');
const bin = readFileSync(grund);
const [version, nx, ny, nz, x0, y0, z0, schritt, sx, sy, sz] = new Float32Array(bin.buffer, bin.byteOffset, 11);
const anzahl = nx * ny * nz;
if (version !== 565 || bin.length !== 44 + 8 * anzahl) throw Error('Ungültiges Grundlicht');
const dichte = new Float32Array(anzahl);
const rand = new THREE.Vector3(x0, y0, z0);
const kante = new THREE.Vector3(), quer = new THREE.Vector3();
const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
const punkt = a.clone(), winkel = new THREE.Quaternion(), mass = a.clone();
const matrize = new THREE.Matrix4();
const masken = new Map<Texture, Uint8Array>();
const groesse = 512;
async function alpha(tex: Texture) {
  const alt = masken.get(tex);
  if (alt) return alt;
  const kanal = await sharp(tex.getImage()!).ensureAlpha().resize(groesse, groesse, { fit: 'fill' })
    .extractChannel('alpha').raw().toBuffer();
  masken.set(tex, kanal);
  return kanal;
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const datei of dateien) {
  const doc = await io.read(datei);
  let flaeche = 0;
  for (const knoten of doc.getRoot().listNodes()) {
    const welt = new THREE.Matrix4().fromArray(knoten.getWorldMatrix());
    const inst = knoten.getExtension<InstancedMesh>('EXT_mesh_gpu_instancing');
    const orte = inst?.getAttribute('TRANSLATION'), rot = inst?.getAttribute('ROTATION'), skal = inst?.getAttribute('SCALE');
    const lagen = (orte ?? rot ?? skal)?.getCount() ?? 1;
    for (const teil of knoten.getMesh()?.listPrimitives() ?? []) {
      const pos = teil.getAttribute('POSITION')!, idx = teil.getIndices(), uv = teil.getAttribute('TEXCOORD_0');
      const tex = teil.getMaterial()?.getBaseColorTexture();
      const maske = tex && uv ? await alpha(tex) : null;
      const ecken = Array.from({ length: pos.getCount() }, (_, i) => new THREE.Vector3().fromArray(pos.getElement(i, [])));
      const bild = uv ? Array.from({ length: uv.getCount() }, (_, i) => uv.getElement(i, [])) : [];
      const werte: number[] = [];
      for (let l = 0; l < lagen; l++) {
        punkt.setScalar(0); winkel.identity(); mass.setScalar(1);
        if (orte) punkt.fromArray(orte.getElement(l, werte));
        if (rot) winkel.fromArray(rot.getElement(l, werte));
        if (skal) mass.fromArray(skal.getElement(l, werte));
        matrize.compose(punkt, winkel, mass).premultiply(welt);
        for (let j = 0; j < (idx ?? pos).getCount(); j += 3) {
          const ia = idx ? idx.getScalar(j) : j, ib = idx ? idx.getScalar(j+1) : j+1, ic = idx ? idx.getScalar(j+2) : j+2;
          a.copy(ecken[ia]).applyMatrix4(matrize).sub(rand).divideScalar(schritt);
          b.copy(ecken[ib]).applyMatrix4(matrize).sub(rand).divideScalar(schritt);
          c.copy(ecken[ic]).applyMatrix4(matrize).sub(rand).divideScalar(schritt);
          const gross = .5 * kante.subVectors(b, a).cross(quer.subVectors(c, a)).length();
          // Große Kronenkarten über ihre ganze Fläche abtasten, durchsichtige Stellen freilassen.
          const n = Math.min(256, Math.ceil(gross * 8));
          for (let t = 0; t < n; t++) {
            const r = n === 1 ? 2/3 : Math.sqrt((t+.5)/n);
            const u = n === 1 ? 1/3 : r * ((.5 + t * .61803398875) % 1), v = r-u, w = 1-r;
            const x = Math.floor(w*a.x + u*b.x + v*c.x), y = Math.floor(w*a.y + u*b.y + v*c.y), z = Math.floor(w*a.z + u*b.z + v*c.z);
            if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
            if (maske) {
              const s = w*bild[ia][0] + u*bild[ib][0] + v*bild[ic][0], h = w*bild[ia][1] + u*bild[ib][1] + v*bild[ic][1];
              if (maske[Math.floor((h-Math.floor(h))*groesse)*groesse + Math.floor((s-Math.floor(s))*groesse)] < 128) continue;
            }
            dichte[x+nx*(y+ny*z)] += gross/n;
            flaeche += gross/n;
          }
        }
      }
    }
  }
  console.log(datei, Math.round(flaeche * schritt**2), 'm² im Raster');
}

// Näherung für gemischte Blattrichtungen und Lichtdurchlass. Die statische
// Dichte bleibt bei Wind gleich und erzeugt keine zeitlich wechselnden Löcher.
function durchlass(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  let summe = .5 * dichte[x + nx*(y+ny*z)];
  for (let t = 1; t < 2*Math.max(nx,ny,nz) && summe < 16; t++) {
    const i = x+Math.round(dx*t), j = y+Math.round(dy*t), k = z+Math.round(dz*t);
    if (i<0 || j<0 || k<0 || i>=nx || j>=ny || k>=nz) break;
    summe += dichte[i+nx*(j+ny*k)];
  }
  return Math.exp(-.32 * summe);
}
const strahlen = Array.from({length: 32}, (_, i) => {
  const y = (i+.5)/32, r = Math.sqrt(1-y*y), phi = i*2.39996323;
  return new THREE.Vector3(r*Math.cos(phi), y, r*Math.sin(phi));
});
let beschattet = 0;
for (let i=0; i<anzahl; i++) {
  const x = i%nx, y = Math.floor(i/nx)%ny, z = Math.floor(i/(nx*ny));
  let frei = 0;
  for (const d of strahlen) frei += durchlass(x,y,z,d.x,d.y,d.z);
  frei /= strahlen.length;
  const k = 44 + i*4, reflex = k + 4*anzahl;
  // Das Grundlicht enthält bereits Mauern und Felsen. Eine weiche Restfüllung
  // berücksichtigt mehrfach gestreutes Licht zwischen den Blättern.
  const faktor = .32 + .68*frei;
  if (faktor < .9) beschattet++;
  bin[k+3] = Math.round(bin[k+3]*faktor);
  for (let j=0; j<3; j++) bin[reflex+j] = Math.round(bin[reflex+j]*faktor);
  // Freier Kanal für den Gegenlichtanteil in der Krone. Null bedeutet freie Sicht.
  bin[reflex+3] = Math.round(255*(1-durchlass(x,y,z,sx,sy,sz)));
}
writeFileSync(ausgabe, bin, {flag: 'wx'});
console.log(beschattet, 'von', anzahl, 'Proben um mindestens 10 % beschattet');
