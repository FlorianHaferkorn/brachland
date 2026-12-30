/** D1700. Vergleich an einer unverbauten Rasenfläche, kein M1-Messlauf.
 * Setzung: 10 % Gefälle, Kamera in 1,70 m Höhe, 50° vertikal. */
import assert from 'node:assert/strict';
import * as T from 'three';
import dorf from '../content/dorfheute.json';
import type { Rasenort } from '../src/world/dorfrasen.js';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?region=oental&weltlook=1&dorftempo=1')});
const {baueDorfrasen}=await import('../src/scenes/Rasenstufen.js');
const {rasenzugaenge,rasenvorlagen,EINSTAND}=await import('../src/world/dorfrasen.js');
const {HOFNARBE_GLSL}=await import('../src/world/dorfwiese.js');
const {DORF_GRAS}=await import('../src/world/dorfheute.js');
assert.ok(DORF_GRAS);
const {halme,wechselTempoM}=dorf.muster.wiese.rasen;
const band=(i:number)=>wechselTempoM[i].map(m=>m.toFixed(2)).join(',');
assert.ok(HOFNARBE_GLSL.includes('smoothstep('+band(2)+', hofDistanz)'));

let proben=0;
const ort:Rasenort={
  hoehe:x=>x*.1, biom:()=>{ proben++; return 'siedlung'; }, aufgabe:()=>0,
  belegt:()=>false, wandabstand:()=>Infinity, wegkante:()=>Infinity,
  sonderhof:()=>false, zugaenge:rasenzugaenge(),
};
const kamera=new T.PerspectiveCamera(50,1536/864,.1,80);
kamera.position.set(0,1.7,0);
kamera.lookAt(0,0,-6);
kamera.updateMatrixWorld();

function aufbau(einzeln:boolean) {
  const bau=baueDorfrasen(ort,{value:0},einzeln);
  const netze=bau.gruppe.children as T.InstancedMesh<T.BufferGeometry,T.MeshPhongMaterial>[];
  // Auch bei nur einer 8×8-Gruppe je Bild den ganzen Vorrat laden.
  for(let i=0;i<1000;i++) {
    proben=0;
    bau.sichte(kamera);
    assert.ok(proben<=(einzeln?2:4)*64);
  }
  const zaehlung={dreiecke:0,aufrufe:0,doppelt:0};
  const orte=new Set<string>(), nah=new Set<string>();
  const m=new T.Matrix4(), p=new T.Vector3();
  for(const n of netze) {
    if(!n.visible) continue;
    zaehlung.aufrufe++;
    zaehlung.dreiecke+=n.count*n.geometry.index!.count/3;
    for(let i=0;i<n.count;i++) {
      n.getMatrixAt(i,m);
      p.setFromMatrixPosition(m);
      const id=p.x+','+p.z;
      if(orte.has(id)) zaehlung.doppelt++;
      orte.add(id);
      if(p.distanceTo(kamera.position)<=5) nah.add(id);
      assert.ok(Math.abs(p.y-ort.hoehe(p.x,p.z))<1e-6);
      assert.equal(n.geometry.getAttribute('wuchs').getZ(i),1);
    }
  }
  return {bau,zaehlung,nah,netze};
}

const alt=aufbau(false), neu=aufbau(true);
console.log('D1700 · Dorfrasen, Testfläche vor Rasterung',alt.zaehlung,neu.zaehlung);
assert.ok(alt.zaehlung.doppelt>0);
assert.equal(neu.zaehlung.doppelt,0);
assert.equal(neu.zaehlung.aufrufe,3);
assert.ok(neu.zaehlung.aufrufe<=alt.zaehlung.aufrufe);
assert.ok(neu.zaehlung.dreiecke<alt.zaehlung.dreiecke);
assert.ok(alt.nah.size>10);
assert.deepEqual(alt.nah,neu.nah);
assert.deepEqual(neu.netze[0].geometry.attributes.position.array,alt.netze[0].geometry.attributes.position.array);

// Jede übernommene Wurzel hat nach der letzten Interpolation exakt das Zielprofil.
// Zusätzliche Dreiecke haben dann Fläche null. Der Fuß sitzt auch am Hang
// um den Einstand unter der Ebene. Maße in m.
const wurzeln=rasenvorlagen();
const {setzeRegenmaterial}=await import('../src/world/regenmaterial.js');
const {Regenschutz}=await import('../src/world/regenschutz.js');
const {wetterBei,WETTERWERTE}=await import('../src/engine/wetter.js');
const {TAG_SEKUNDEN}=await import('../src/bewohner/uhr.js');
const schutz=new Regenschutz();
assert.ok(setzeRegenmaterial(wetterBei(WETTERWERTE.saat,.4*TAG_SEKUNDEN,500),schutz,1));
for(const [stufe,n] of neu.netze.entries()) {
  const shader={...T.ShaderLib.phong,uniforms:{} as Record<string,T.IUniform>};
  n.material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  assert.ok(shader.vertexShader.includes('smoothstep('+band(stufe)+',distance('));
  assert.ok(shader.vertexShader.includes('knick ='));
  assert.deepEqual(shader.uniforms.uWurzeln.value.image.data,wurzeln);
  const matrix=new T.Matrix4(), farbe=n.instanceColor!;
  for(let i=0;i<n.count;i++) {
    n.getMatrixAt(i,matrix);
    const [x,y,z]=matrix.elements.slice(12,15);
    for(let b=0;b<halme[stufe];b++) {
      const start=(farbe.getX(i)*halme[0]+b)*8;
      const u=wurzeln[start], v=wurzeln[start+2];
      const fuss=y+u*farbe.getY(i)+v*farbe.getZ(i)-EINSTAND;
      assert.ok(Math.abs(ort.hoehe(x+u,z+v)-fuss-.003)<1e-6);
    }
  }
  if(stufe===2) continue;
  assert.ok(shader.vertexShader.includes('mix(position,folge,wechsel)'));
  assert.ok(shader.vertexShader.includes('profil.x / position.x, y = profil.y'));
  const ziel=neu.netze[stufe+1].geometry.attributes.position;
  const folge=n.geometry.attributes.folge;
  const m=folge.count/halme[stufe], k=ziel.count/halme[stufe+1];
  for(let i=0;i<folge.count;i++) {
    const blatt=Math.floor(i/m);
    if(blatt>=halme[stufe+1]) {
      assert.equal(folge.getX(i),0);
      continue;
    }
    const j=blatt*k+Math.min(i%m,k-1);
    assert.deepEqual([folge.getX(i),folge.getY(i),folge.getZ(i)],[ziel.getX(j),ziel.getY(j),ziel.getZ(j)]);
  }
  // Gleiche Eckdaten in zwei Ecken ergeben auch nach Wind und Regen
  // denselben Ort. Nur die echten Dreiecke der Folgestufe bleiben übrig.
  const index=n.geometry.index!;
  let erhalten=0;
  for(let i=0;i<index.count;i+=3) {
    const ecken=new Set([0,1,2].map(j=>{
      const a=index.getX(i+j);
      return [folge.getX(a),folge.getY(a),folge.getZ(a)].join(',');
    }));
    if(ecken.size===3) erhalten++;
  }
  assert.equal(erhalten,neu.netze[stufe+1].geometry.index!.count/3);
}
setzeRegenmaterial(undefined,schutz,1);
schutz.dispose();
const staende=()=>neu.netze.map(n=>n.instanceMatrix.version);
const vorher=staende();
kamera.rotateY(1e-9);
kamera.updateMatrixWorld();
neu.bau.sichte(kamera);
assert.deepEqual(staende(),vorher,'Kleine Drehung ohne neue Auswahl braucht keinen Upload');
// Noch kein Renderer hat die Bereiche des vorigen Schritts abgeholt.
const offen=neu.netze.map(n=>n.instanceMatrix.updateRanges[0].count);
kamera.rotateY(.24);
kamera.updateMatrixWorld();
neu.bau.sichte(kamera);
assert.notDeepEqual(staende(),vorher);
for(const [i,n] of neu.netze.entries()) {
  const bereiche=n.instanceMatrix.updateRanges;
  assert.equal(bereiche.length,1);
  assert.equal(bereiche[0].start,0);
  assert.ok(bereiche[0].count>=offen[i]);
}
alt.bau.entsorge();
neu.bau.entsorge();
