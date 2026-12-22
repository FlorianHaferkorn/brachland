// Meshopt ohne Quantisierung. Beim Rücklesen müssen alle Werte erhalten bleiben.
// Manche Encoder drehen den Startpunkt eines Dreiecks bei gleicher Umlaufrichtung.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [eingang, ausgang] = process.argv.slice(2);
assert(eingang && ausgang, 'Aufruf: node tools/mess/werkstatt-packen.mjs Quelle.glb Ausgabe.glb');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder':MeshoptEncoder, 'meshopt.decoder':MeshoptDecoder});
const quelle = await readFile(eingang);
const dokument = await io.readBinary(quelle);
dokument.createExtension(EXTMeshoptCompression).setRequired(true);
const daten = await io.writeBinary(dokument);
const probe = await io.readBinary(daten);
const bytefolge = feld => Buffer.from(feld.buffer, feld.byteOffset, feld.byteLength);
// Meshopt darf Datenfelder z. B. für animierte Lider umsortieren. Maßgeblich
// ist ihre Verwendung an der Geometrie, im Skelett oder im Bewegungskanal.
function zuordnung(root) {
  const gruppen = new Map(root.listAccessors().map(f=>[f,[]]));
  function merke(f, name) {
    if (f) gruppen.get(f).push(name);
  }
  function attribute(p, name) {
    for (const art of p.listSemantics()) merke(p.getAttribute(art),name+'/'+art);
  }
  root.listMeshes().forEach((m,i)=>m.listPrimitives().forEach((p,j)=>{
    const ort = 'Netz/'+i+'/'+j;
    merke(p.getIndices(),ort+'/Indizes');
    attribute(p,ort);
    p.listTargets().forEach((ziel,k)=>attribute(ziel,ort+'/Form/'+k));
  }));
  root.listSkins().forEach((s,i)=>merke(s.getInverseBindMatrices(),'Bindung/'+i));
  const knoten = root.listNodes();
  root.listAnimations().forEach((a,i)=>a.listChannels().forEach(k=>{
    const ort = 'Clip/'+i+'/'+a.getName()+'/'+knoten.indexOf(k.getTargetNode())+'/'+k.getTargetPath();
    const s = k.getSampler();
    merke(s.getInput(),ort+'/Zeit');
    merke(s.getOutput(),ort+'/'+s.getInterpolation());
  }));
  const felder = new Map();
  for (const [feld,orte] of gruppen) {
    assert(orte.length, 'Nicht zugeordnetes Datenfeld');
    const key = JSON.stringify(orte.sort());
    assert(!felder.has(key), 'Doppelte Zuordnung '+key);
    felder.set(key,feld);
  }
  return felder;
}
const original = zuordnung(dokument.getRoot());
const kopie = zuordnung(probe.getRoot());
assert.equal(original.size, kopie.size);
for (const [ort, feld] of original) {
  const test = kopie.get(ort);
  assert(test,'Zuordnung fehlt '+ort);
  const alt = feld.getArray(), neu = test.getArray();
  assert.equal(alt.length, neu.length);
  assert.equal(alt.constructor, neu.constructor);
  assert.equal(feld.getType(), test.getType());
  assert.equal(feld.getNormalized(), test.getNormalized());
  if (bytefolge(alt).equals(bytefolge(neu))) continue;
  assert(feld.listParents().some(p => p.getIndices?.() === feld && p.getMode() === 4));
  for (let j=0; j<alt.length; j+=3) {
    assert([0,1,2].some(k => [0,1,2].every(l => alt[j+l] === neu[j+(k+l)%3])), 'Dreieck geändert');
  }
}
const bilder = dokument.getRoot().listTextures(), nachher = probe.getRoot().listTextures();
assert.equal(bilder.length,nachher.length);
for (const [i,bild] of bilder.entries()) assert(bytefolge(bild.getImage()).equals(bytefolge(nachher[i].getImage())));
await writeFile(ausgang,daten,{flag:'wx'});
console.log(eingang, quelle.length, '→', daten.length, 'Bytes,', original.size, 'Datenfelder,', bilder.length, 'Bilder geprüft.');
