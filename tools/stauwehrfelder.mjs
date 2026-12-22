/** node tools/stauwehrfelder.mjs — Sichtfelder aus der verlustfrei gepackten Stauwehr-GLB backen. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib';
import { Box3, Vector3 } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const schattenbytes = [];

const basis = new URL('../public/bauten/', import.meta.url);
const quelle = readFileSync(new URL('stauwehr-gruen.glb', basis));
const { scene, parser } = await new GLTFLoader().setMeshoptDecoder(typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder)
  .parseAsync(Uint8Array.from(quelle).buffer, '');
const sha = daten => createHash('sha256').update(daten).digest('hex');
const register = {
  binaer: sha(new Uint8Array(await parser.getDependency('buffer', 0))),
  aufbau: sha(JSON.stringify([parser.json.accessors, parser.json.bufferViews, parser.json.meshes, parser.json.nodes])),
  netze: {},
};
scene.traverse(o => {
  if (!/^(WaldHolz|WaldLaub|WaldNadeln|Schilf)$/.test(o.name)) return;
  const g = o.geometry, pos = g.getAttribute('position'), index = g.getIndex();
  g.computeBoundingBox();
  const min = g.boundingBox.min, groesse = g.boundingBox.getSize(new Vector3());
  const seite = 8, raster = seite * seite;
  const boxen = Array.from({ length: raster }, () => new Box3());
  const ecken = [new Vector3(), new Vector3(), new Vector3()], mitte = new Vector3();
  // Ein Lauf codiert (Dreieckzahl × Rastergröße + Feldnummer). Die Indizes innerhalb eines Felds bleiben geordnet.
  const laeufe = [];
  for (let i = 0; i < index.count; i += 3) {
    mitte.set(0, 0, 0);
    for (let j = 0; j < 3; j++) mitte.add(ecken[j].fromBufferAttribute(pos, index.getX(i + j)));
    mitte.multiplyScalar(1 / 3).sub(min).divide(groesse).multiplyScalar(seite);
    const feld = Math.min(seite-1, Math.floor(mitte.x)) + seite * Math.min(seite-1, Math.floor(mitte.z));
    for (const ecke of ecken) boxen[feld].expandByPoint(ecke);
    if (laeufe.length && laeufe.at(-1) % raster === feld) laeufe[laeufe.length - 1] += raster;
    else laeufe.push(raster + feld);
  }
  register.netze[o.name] = { raster, laeufe, boxen: boxen.map(b => b.isEmpty() ? [] : [...b.min.toArray(), ...b.max.toArray()]) };
  if (o.name === 'WaldHolz' || o.name === 'Schilf') {
    // Dieselben GLB-Positionen dienen auch als Schattenattribute. Nur deren
    // Indizes vereinigen sich über Nähte in Farbe, Normalen oder UV hinweg.
    const nummer = new Map(), vertreter = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const schluessel = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',');
      if (!nummer.has(schluessel)) nummer.set(schluessel, i);
      vertreter[i] = nummer.get(schluessel);
    }
    const anzahl = boxen.map(() => 0);
    for (const lauf of laeufe) anzahl[lauf % raster] += Math.floor(lauf / raster) * 3;
    let summe = 0, von = 0;
    const zeiger = anzahl.map(n => { const beginn = summe; summe += n; return beginn; });
    const indizes = new Uint32Array(index.count);
    for (const lauf of laeufe) {
      const ende = von + Math.floor(lauf / raster) * 3;
      while (von < ende) indizes[zeiger[lauf % raster]++] = vertreter[index.getX(von++)];
    }
    const paket = MeshoptEncoder.encodeIndexSequence(new Uint8Array(indizes.buffer), indizes.length, 4);
    register.netze[o.name].schatten = { ab: schattenbytes.reduce((n, p) => n + p.length, 0), bytes: paket.length, anzahl: indizes.length };
    schattenbytes.push(paket);
  }
});
const schatten = Buffer.concat(schattenbytes);
register.schattenSha = sha(schatten);
writeFileSync(new URL('stauwehr-schattenindex.bin', basis), schatten);
writeFileSync(new URL('stauwehr-sicht.json', basis), JSON.stringify(register) + '\n');
