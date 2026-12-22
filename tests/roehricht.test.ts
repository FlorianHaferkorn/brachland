/** D569. Die Halme aus den alten Standorten stehen auf dem gezeichneten Netz. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?ziel=stauwehr')});
const {entpackeWelt} = await import('../src/world/osm.js');
const {baueHoehenfeld,hoeheAufFlaeche} = await import('../src/world/lod.js');
const {BAUWERKE} = await import('../src/world/bauwerke.js');
const {baueRoehricht} = await import('../src/world/roehricht.js');
const feld = baueHoehenfeld(entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt));
const bau = BAUWERKE.find(o=>o.name==='stauwehr')!;
const loader = new GLTFLoader().setMeshoptDecoder(typeof MeshoptDecoder==='function' ? MeshoptDecoder() : MeshoptDecoder);
const {scene} = await loader.parseAsync(Uint8Array.from(readFileSync('public/bauten/stauwehr-gruen.glb')).buffer,'');
scene.updateMatrixWorld(true);
const alt = scene.getObjectByName('Schilf');
assert(alt instanceof Mesh);
const rohr = baueRoehricht(alt,bau,feld);
let halme = 0, amBach = 0;
const m = new Matrix4(), punkt = new Vector3();
for (const netz of rohr.gruppe.children) {
  assert(netz instanceof InstancedMesh);
  assert(netz.castShadow && netz.receiveShadow && netz.customDepthMaterial);
  assert.equal(netz.material.onBeforeCompile,netz.customDepthMaterial.onBeforeCompile);
  for (let i=0;i<netz.count;i++) {
    netz.getMatrixAt(i,m);
    punkt.setFromMatrixPosition(m);
    const x = punkt.x+bau.ursprung.x, z = punkt.z+bau.ursprung.z;
    assert(Math.abs(hoeheAufFlaeche(feld,x,z)-punkt.y-bau.h0)<.002);
    assert(feld.wasserTiefe(x,z)<.291);
    if(feld.wehrbett?.profil(x,z)) amBach++;
    halme++;
  }
}
assert(amBach>40 && halme>500);
console.log({halme,amBach});
rohr.entsorge();
