/** D568. Schräges Wasserfenster und PCF-Raster des Sonnenlichts. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SpiegelEmpfaenger, SPIEGELBILD, SPIEGELSICHT } from '../src/world/spiegelbild.js';
import { begrenzeSonnenwerfer } from '../src/scenes/sonnenschatten.js';

const kamera = new THREE.PerspectiveCamera(54, 16/9, .1, 200);
kamera.position.set(0,5,0);
kamera.updateMatrixWorld();
const reflektiert = kamera.clone();
reflektiert.position.y *= -1;
reflektiert.updateMatrixWorld();
const matrix = new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
  .multiply(reflektiert.projectionMatrix).multiply(reflektiert.matrixWorldInverse);
const wasser = [-1,1].map(s => {
  const netz = new THREE.Mesh(new THREE.PlaneGeometry(1,1));
  netz.rotation.x = -Math.PI / 2;
  netz.position.set(8*s,0,s < 0 ? -12 : -60);
  return netz;
});
const empfang = new SpiegelEmpfaenger(), f = new THREE.Vector4(0,0,1280,720);
empfang.begrenze(kamera,matrix,0,1280,720,wasser,f,.86,.09);
const sicht = empfang.halmsicht(reflektiert,1280,720,f);
const box = new THREE.Box3();
function probe(x: number,y: number) {
  const p = new THREE.Vector3(2*x-1,2*y-1,.98).unproject(reflektiert);
  return sicht.intersectsBox(box.set(p,p));
}
for (const w of wasser) for (const x of [-.5,.5]) for (const z of [-.5,.5]) {
  const p = w.position.clone().add(new THREE.Vector3(x,0,z)).applyMatrix4(matrix);
  for (const dx of [-.09,.09]) for (const dy of [-.09,.09]) {
    const u = p.x + dx, v = p.y + dy;
    if (u>0 && u<1 && v>0 && v<1) assert.ok(probe(u,v));
  }
}
// Diese Ecke im Rechteck liest keines der Gewässer.
assert.equal(probe((f.x+1)/1280,(f.y+1)/720),false);

const sonne = new THREE.DirectionalLight();
const schatten = sonne.shadow, k = schatten.camera;
const groesse = 4096;
k.left = k.bottom = -80; k.right = k.top = 80;
k.updateProjectionMatrix();
schatten.mapSize.set(groesse,groesse);
schatten.map = new THREE.WebGLRenderTarget(groesse,groesse);
const fenster = new THREE.Vector4();
const gl = {
  shadowMap: {type: THREE.PCFShadowMap}, getRenderTarget: () => schatten.map,
  state: {scissor: (v: THREE.Vector4) => fenster.copy(v), setScissorTest: () => {}},
};
const original = schatten.getFrustum;
const loese = begrenzeSonnenwerfer(sonne,gl as unknown as THREE.WebGLRenderer);
let gesamt = 0, proben = 0, bilder = 0;
try {
  SPIEGELSICHT.copy(sicht);
  for (const wasserAn of [0,1]) for (let i=0; i<12; i++) {
    SPIEGELBILD.an.value = wasserAn;
    sonne.position.set(Math.sin(i)*90,120,Math.cos(i)*90);
    sonne.updateMatrixWorld();
    kamera.rotation.y = i*.35;
    kamera.updateMatrixWorld();
    fenster.set(0,0,groesse,groesse);
    (schatten.updateMatrices as (l: THREE.DirectionalLight,k: THREE.Camera)=>void)(sonne,kamera);
    schatten.getFrustum();
    gesamt += fenster.z*fenster.w;
    bilder++;
    for (const blick of wasserAn ? [kamera,reflektiert] : [kamera]) {
      for (let x=-1; x<=1; x+=.125) for (let y=-1; y<=1; y+=.125)
      for (const z of [-1,0,.94,.98,.995,.999,1]) {
        const p = new THREE.Vector3(x,y,z).unproject(blick);
        if (blick===reflektiert && !sicht.containsPoint(p)) continue;
        p.project(k);
        if (Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>=1) continue;
        const u=(p.x+1)*groesse*.5, v=(p.y+1)*groesse*.5;
        assert.ok(fenster.x <= Math.max(0,u-4) && fenster.y <= Math.max(0,v-4));
        assert.ok(fenster.x+fenster.z >= Math.min(groesse,u+4) && fenster.y+fenster.w >= Math.min(groesse,v+4));
        proben++;
      }
    }
  }
  assert.ok(proben > 20000 && gesamt < bilder*groesse**2*.9);
  console.log(`Sonnenfenster: ${proben} Empfänger samt Filterreserve, ${bilder} Blicke, ${(100*gesamt/bilder/groesse**2).toFixed(1)} % der Kartenfläche.`);
} finally {
  loese();
  schatten.map.dispose();
  SPIEGELBILD.an.value = 0;
}
assert.equal(schatten.getFrustum,original);
