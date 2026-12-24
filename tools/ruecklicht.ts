/** D1087: Rückstrahlung besonnter Mauern und Böden für die wirkliche Sonnenbahn backen.
 * npx tsx tools/ruecklicht.ts <name> [Uhrzeiten als Tagesanteil]
 * `ortlicht.ts` bäckt sie nur für die Sonne des Zielbilds. Hier liegt je Stützzeit ein Feld mit halber Auflösung über
 * demselben Quader. Das Himmelslicht hängt nicht von der Sonne ab und bleibt in der Ortslichtdatei.
 * Der Kronenschatten auf den bestrahlten Flächen kommt aus `pflanzenlicht.ts`. Trägt Prüfsumme ins Register ein. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import sharp from 'sharp';
import { himmelslicht } from '../src/world/sonnenlauf.js';

const [name, ...zeitliste] = process.argv.slice(2);
if (!name || !/^[a-z0-9-]+$/.test(name)) throw Error('Aufruf: ruecklicht.ts <name> [Uhrzeiten]');
const zeiten = zeitliste.length ? zeitliste.map(Number) : [.30, .345, .39, .45, .521, .59, .65, .70, .77];
const sonnen = zeiten.map(z => new THREE.Vector3(...himmelslicht(z).stand).normalize());
const ordner = join('public', 'bauten-ziel'), pfad = (teil: string) => join(ordner, `${name}-${teil}`);

const alt = readFileSync(pfad('ortlicht.bin'));
const [version, gx, gy, gz, x0, y0, z0, schritt] = new Float32Array(alt.buffer.slice(alt.byteOffset, alt.byteOffset + 44));
if (version !== 565) throw Error('Ungültiges Ortslicht');
const start = new THREE.Vector3(x0, y0, z0), feinzahl = gx * gy * gz;

// Kronen: Durchlass zu jeder Sonne und Restlicht zwischen den Blättern, im Raster des Ortslichts.
const werkstatt = mkdtempSync(join('.cache', 'ruecklicht-'));
const gruen = ['pflanzen.glb', 'bueschel.glb'].map(pfad).filter(existsSync);
let streuung: Uint8Array | undefined;
const kronen = sonnen.map((s, i) => {
  if (!gruen.length) return undefined;
  const grund = join(werkstatt, `g${i}.bin`), aus = join(werkstatt, `a${i}.bin`);
  const leer = Buffer.alloc(44 + 8 * feinzahl, 255);
  Buffer.from(new Float32Array([565, gx, gy, gz, x0, y0, z0, schritt, ...s.toArray()]).buffer).copy(leer);
  writeFileSync(grund, leer);
  execFileSync(process.execPath, ['--import', 'tsx', 'tools/pflanzenlicht.ts', grund, aus, ...gruen]);
  const daten = readFileSync(aus);
  streuung ??= Uint8Array.from({ length: feinzahl }, (_, k) => daten[44 + 4 * k + 3]);
  return Uint8Array.from({ length: feinzahl }, (_, k) => daten[44 + 4 * (feinzahl + k) + 3]);
});
rmSync(werkstatt, { recursive: true });
/** Nächste Probe des feinen Rasters; außerhalb steht keine Krone. */
const feinort = (p: THREE.Vector3) => {
  const x = Math.floor((p.x - x0) / schritt), y = Math.floor((p.y - y0) / schritt), z = Math.floor((p.z - z0) / schritt);
  return x < 0 || y < 0 || z < 0 || x >= gx || y >= gy || z >= gz ? -1 : x + gx * (y + gy * z);
};

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const orte: number[][] = [], toene: number[][] = [], p = new THREE.Vector3(), werte: number[] = [], rgb = new THREE.Color();
for (const teil of ['bauten.glb', 'boden.glb']) for (const knoten of (await io.read(pfad(teil))).getRoot().listNodes()) {
  const welt = new THREE.Matrix4().fromArray(knoten.getWorldMatrix());
  if (teil === 'boden.glb') welt.elements[13] += .02; // BauwerkBoden
  for (const prim of knoten.getMesh()?.listPrimitives() ?? []) {
    const material = prim.getMaterial(), f = material?.getBaseColorFactor() ?? [1, 1, 1], uv = prim.getAttribute('TEXCOORD_0');
    const roh = material?.getBaseColorTexture()?.getImage(), bild = roh && uv ? await sharp(roh).removeAlpha().raw().toBuffer({ resolveWithObject: true }) : undefined;
    const pos = prim.getAttribute('POSITION')!, index = prim.getIndices(), netz = new Array<number>((index ?? pos).getCount() * 3), ton: number[] = [];
    const ecke = (i: number) => index ? index.getScalar(i) : i;
    for (let i = 0; i < netz.length / 3; i++) p.fromArray(pos.getElement(ecke(i), werte)).applyMatrix4(welt).toArray(netz, i * 3);
    // Farbe an der Bildstelle des Dreiecks. Ein Mittel über das ganze Bild zählt den schwarzen Leerraum zwischen den Inseln mit.
    for (let i = 0; i < netz.length / 3; i += 3) {
      const farbe = new THREE.Vector3(f[0], f[1], f[2]);
      if (bild) {
        const { data, info } = bild, ecken = [0, 1, 2].map(k => [...uv!.getElement(ecke(i + k), [])]), summe = new THREE.Vector3();
        for (const g of [[1 / 3, 1 / 3, 1 / 3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]]) {
          const [u, v] = [0, 1].map(a => { const w = g[0] * ecken[0][a] + g[1] * ecken[1][a] + g[2] * ecken[2][a]; return w - Math.floor(w); });
          const o = info.channels * (Math.min(info.height - 1, Math.floor(v * info.height)) * info.width + Math.min(info.width - 1, Math.floor(u * info.width)));
          rgb.setRGB(data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, THREE.SRGBColorSpace);
          summe.add(p.set(rgb.r, rgb.g, rgb.b));
        }
        farbe.multiply(summe.multiplyScalar(.25));
      }
      farbe.clampScalar(0, .95); ton.push(farbe.x, farbe.y, farbe.z);
    }
    orte.push(netz); toene.push(ton);
  }
}
const ecken = orte.reduce((n, o) => n + o.length / 3, 0), xyz = new Float32Array(ecken * 3), albedo = new Float32Array(ecken);
let ab = 0;
orte.forEach((o, i) => { xyz.set(o, ab * 3); albedo.set(toene[i], ab); ab += o.length / 3; });
console.log('mittlere Albedo', (albedo.reduce((a, b) => a + b, 0) / albedo.length).toFixed(3));
const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(xyz, 3));
geo.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: ecken }, (_, i) => i), 1));
const bvh = new MeshBVH(geo);

const nx = Math.ceil(gx / 2), ny = Math.ceil(gy / 2), nz = Math.ceil(gz / 2), zahl = nx * ny * nz, proben = 64;
const zelle = new THREE.Vector3(gx / nx, gy / ny, gz / nz).multiplyScalar(schritt);
const richtungen = Array.from({ length: proben }, (_, i) => {
  const y = 1 - (2 * i + 1) / proben, r = Math.sqrt(1 - y * y), phi = i * Math.PI * (3 - Math.sqrt(5));
  return new THREE.Vector3(r * Math.cos(phi), y, r * Math.sin(phi));
});
console.log(name, ecken / 3, 'Dreiecke, Raster', nx, ny, nz, 'Sonnen', zeiten.length);
const licht = new Float32Array(sonnen.length * zahl * 3), innen = new Uint8Array(zahl);
const strahl = new THREE.Ray(), schatten = new THREE.Ray(), g = new THREE.Vector3(), nn = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), dreh = new THREE.Quaternion(), ort = new THREE.Vector3();
for (let i = 0; i < zahl; i++) {
  ort.set(i % nx + .5, Math.floor(i / nx) % ny + .5, Math.floor(i / (nx * ny)) + .5).multiply(zelle).add(start);
  let seed = i + 1, rueckseiten = 0;
  const zufall = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const k = feinort(ort), rest = streuung && k >= 0 ? streuung[k] / 255 : 1;
  for (const richtung of richtungen) {
    strahl.set(ort, richtung); g.setScalar(rest);
    for (let sprung = 0; sprung < 2; sprung++) {
      const treffer = bvh.raycastFirst(strahl, THREE.DoubleSide, .004, 40);
      if (!treffer) break;
      nn.copy(treffer.face!.normal);
      if (nn.dot(strahl.direction) > 0) { nn.negate(); if (!sprung) rueckseiten++; }
      const d = 3 * Math.floor(treffer.face!.a / 3);
      g.x *= albedo[d]; g.y *= albedo[d + 1]; g.z *= albedo[d + 2];
      schatten.origin.copy(strahl.origin.copy(treffer.point).addScaledVector(nn, .008));
      const krone = feinort(schatten.origin);
      sonnen.forEach((sonne, s) => {
        const einfall = nn.dot(sonne);
        if (einfall <= 0) return;
        const durch = krone >= 0 && kronen[s] ? 1 - kronen[s]![krone] / 255 : 1;
        schatten.direction.copy(sonne);
        if (durch < .02 || bvh.raycastFirst(schatten, THREE.DoubleSide, .002, 60)) return;
        const j = 3 * (s * zahl + i);
        licht[j] += g.x * einfall * durch; licht[j + 1] += g.y * einfall * durch; licht[j + 2] += g.z * einfall * durch;
      });
      const u = zufall(), phi = zufall() * 2 * Math.PI;
      dreh.setFromUnitVectors(z, nn);
      strahl.direction.set(Math.sqrt(u) * Math.cos(phi), Math.sqrt(u) * Math.sin(phi), Math.sqrt(1 - u)).applyQuaternion(dreh);
    }
  }
  if (rueckseiten > proben * .5) innen[i] = 1;
}
// Proben im Mauerkern sehen nur Rückseiten. Sie bekommen den Mittelwert ihrer freien Nachbarn, sonst dunkeln sie die Wand ab.
for (let i = 0; i < zahl; i++) if (innen[i]) {
  const x = i % nx, y = Math.floor(i / nx) % ny, zz = Math.floor(i / (nx * ny)), nachbarn: number[] = [];
  for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const u = x + a, v = y + b, w = zz + c, j = u + nx * (v + ny * w);
    if (u >= 0 && v >= 0 && w >= 0 && u < nx && v < ny && w < nz && !innen[j]) nachbarn.push(j);
  }
  for (let s = 0; s < sonnen.length; s++) for (let f = 0; f < 3; f++)
    licht[3 * (s * zahl + i) + f] = nachbarn.length ? nachbarn.reduce((m, j) => m + licht[3 * (s * zahl + j) + f], 0) / nachbarn.length : 0;
}
const kopf = new Float32Array([1087, nx, ny, nz, sonnen.length, ...sonnen.flatMap(s => s.toArray())]);
// Gleiche Skala wie im Ortslicht: Mittel über alle Richtungen, vierfach.
const bytes = Uint8Array.from(licht, v => Math.min(255, Math.round(v * 4 * 255 / proben)));
const datei = Buffer.concat([new Uint8Array(kopf.buffer), bytes]);
writeFileSync(pfad('rueckstrahl.bin'), datei);
const register = readFileSync(join(ordner, 'register.json'), 'utf8'), summe = createHash('sha256').update(datei).digest('hex').slice(0, 16);
// Nur diese Zeile einsetzen: Ein neu geschriebenes JSON verlöre die Schreibweise der übrigen Zahlen.
const licht565 = (JSON.parse(register) as { bauwerke: { name: string; ortlicht?: string }[] }).bauwerke.find(b => b.name === name)?.ortlicht;
if (!licht565) throw Error(name + ' hat im Register kein Ortslicht');
writeFileSync(join(ordner, 'register.json'), register.replace(new RegExp(`(\\n *)"ortlicht": "${licht565}"(,\\n *"rueckstrahl": "[0-9a-f]+")?`),
  (_, einzug: string) => `${einzug}"ortlicht": "${licht565}",${einzug}"rueckstrahl": "${summe}"`));
zeiten.forEach((t, s) => { let m = 0; for (let i = 0; i < zahl * 3; i++) m += bytes[3 * s * zahl + i]; console.log('Zeit', t, 'Mittel', (m / zahl / 3 / 1020).toFixed(4)); });
console.log(innen.reduce((a, b) => a + b, 0), 'von', zahl, 'Proben im Mauerkern;', datei.length, 'Bytes', summe);
