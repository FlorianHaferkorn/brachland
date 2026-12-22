/** D569. Für den Wechsel zur Fernform darf sich kein sichtbarer Stein
 * verabschieden oder seine Eckdaten am Umschaltpunkt ändern. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { InstancedMesh, Matrix4, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?ziel=stauwehr'),configurable:true});
const {entpackeWelt} = await import('../src/world/osm.js');
const {baueHoehenfeld} = await import('../src/world/lod.js');
const {zerlegeBaender} = await import('../src/world/baender.js');
const {baueSteinsaum} = await import('../src/world/lesesteine.js');
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
const feld = baueHoehenfeld(welt), {baeche} = zerlegeBaender(welt,feld);
const material = new MeshStandardMaterial();
const saum = baueSteinsaum([],feld,material,baeche);
const kamera = new PerspectiveCamera(42.55,16/9,.1,1000);
const nah = saum.gruppe.children[0], fern = saum.gruppe.children[3];
assert(nah instanceof InstancedMesh && fern instanceof InstancedMesh);
const netze: InstancedMesh[] = [nah,fern];
const a = nah.geometry, b = fern.geometry;
assert.equal(a.getAttribute('position').count,81*3);
assert.equal(b.index?.count,30*3);
assert.equal(a.getAttribute('aKiesOrt'),b.getAttribute('position'));
assert.equal(a.getAttribute('aKiesNormale'),b.getAttribute('normal'));
for (const name of ['uv','color']) assert.equal(a.getAttribute(name),b.getAttribute(name));
const ecken = new Set(b.index!.array);
const v = new Vector3(), w = new Vector3(), q = new Vector3();
for (let i=0;i<81*3;i+=3) {
  const pos = b.getAttribute('position');
  v.fromBufferAttribute(pos,i);
  w.fromBufferAttribute(pos,i+1).sub(v);
  q.fromBufferAttribute(pos,i+2).sub(v);
  assert.equal(w.cross(q).lengthSq()>0,ecken.has(i));
}
const m = new Matrix4();
function ort(netz: InstancedMesh, i: number) {
  netz.getMatrixAt(i,m);
  return m.elements.join(',');
}
saum.aktualisiere(1045,885);
const vorher = Array.from({length:nah.count},(_,i)=>ort(nah,i));
assert(vorher.length>500);
for (const fov of [42.55,56,30]) {
  kamera.fov = fov;
  kamera.updateProjectionMatrix();
  const mass = 360*kamera.projectionMatrix.elements[5];
  for (const x of [1068,1068.97,1069.1,1100,1136,1090,1045,1045.4,1046.4]) {
    kamera.position.set(x,48,867);
    saum.aktualisiere(1045,885,kamera,720);
    const sichtbar = new Set<string>();
    for (const netz of netze) for (let i=0;i<netz.count;i++) {
      const key = ort(netz,i);
      assert(!sichtbar.has(key));
      sichtbar.add(key);
      if (netz===fern) {
        const d = Math.hypot(m.elements[12]-x,m.elements[14]-867);
        assert(mass*v.setFromMatrixColumn(m,0).length()<=6*d);
      }
    }
    for (const key of vorher) {
      if (sichtbar.has(key)) continue;
      const e = key.split(',').map(Number);
      assert(Math.hypot(e[12]-x,e[14]-867)>61);
    }
    if (x===1068 && fov===42.55) {
      const alt = 81*vorher.length, neu: number = 81*nah.count+30*fern.count;
      assert(neu<alt*.7);
      console.log('Wehrkamera Kies',alt,'→',neu,'Dreiecke, nah/fern',nah.count,fern.count);
    }
  }
}
saum.entsorge();
material.dispose();
