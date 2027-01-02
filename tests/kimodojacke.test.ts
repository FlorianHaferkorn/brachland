/** D1463 · Zwei Doppelschritte der gepackten Laufaufnahme am Spielnetz.
 * Unterarm und Hand einschließlich Rückschwung, je Seite. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, BufferGeometry, Float32BufferAttribute, Matrix4, MeshStandardMaterial, SkinnedMesh, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { Kimodojacke } from '../src/spieler/kimodojacke.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { tascheAmGurt } from '../src/spieler/kimodowaffe.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';
import { kimodoBank } from '../src/spieler/aufnahmen.js';
import { GRAD } from '../src/figur/werte.js';

const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new MeshStandardMaterial()}));
const lade=(n:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/'+n+'.glb')).buffer,'');
const figur=(await lade('w-waldlaeufer-fein')).scene;
menschlicheMasse(figur,'w');
bereiteSkelett(figur,'w');
type Datei=Parameters<typeof kimodoBank>[1];
const clips=kimodoBank((await lade('held-clips-aufnahmen')).animations,
  await lade('held-clips-kimodo') as unknown as Datei,await lade('held-clips-antritt') as unknown as Datei,(await lade('held-clips-sprung')).animations);
const jacke=new Kimodojacke(figur);
assert.ok(tascheAmGurt(figur));
const stofffall=baueKleiderfall(figur);
assert.ok(stofffall);
const mixer=new AnimationMixer(figur);
// Gegenprobe auf der tatsächlichen Three-Verformung. Die Laufzeit
// hat eigene Knochenkästen und einen Kanten-Dreiecks-Test.
const einheit=new Matrix4(), punkt=new Vector3();
function gegenprobe(teil:'l'|'r'|'jacke') {
  const geo=new BufferGeometry(), ids:number[]=[];
  const ecken:{netz:SkinnedMesh;i:number}[]=[];
  figur.traverse(netz=>{
    if(!(netz instanceof SkinnedMesh)||/Schatten/.test(netz.name)) return;
    const {index,attributes:{skinIndex,skinWeight,position,_saum}}=netz.geometry;
    if(!index) return;
    const nummern=new Map<number,number>();
    for(let i=0;i<position.count;i++) {
      let k=0;
      for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,k)) k=j;
      const name=netz.skeleton.bones[skinIndex.getComponent(i,k)].name;
      const arm=/^(unterarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(name);
      if(teil==='jacke'?(!(_saum?.getX(i)>.99)||arm||name.startsWith('upperarm_')):(!arm||!name.endsWith('_'+teil))) continue;
      nummern.set(i,ecken.length);
      ecken.push({netz,i});
    }
    for(let i=0;i<index.count;i+=3) {
      const a=nummern.get(index.getX(i)),b=nummern.get(index.getX(i+1)),c=nummern.get(index.getX(i+2));
      if(a!==undefined && b!==undefined && c!==undefined) ids.push(a,b,c);
    }
  });
  assert.ok(ids.length>0,teil);
  const position=new Float32BufferAttribute(3*ecken.length,3);
  geo.setAttribute('position',position);
  geo.setIndex(ids);
  function aktualisiere() {
    ecken.forEach(({netz,i},j)=>{
      netz.getVertexPosition(i,punkt).applyMatrix4(netz.matrixWorld);
      position.setXYZ(j,punkt.x,punkt.y,punkt.z);
    });
  }
  aktualisiere();
  const baum=new MeshBVH(geo);
  return ()=>{aktualisiere();baum.refit();return baum;};
}
figur.updateMatrixWorld(true);
const stoff=gegenprobe('jacke'), armnetz={l:gegenprobe('l'),r:gegenprobe('r')};
let mit=0,ohne=0;
for(const s of ['l','r'] as const) {
  const arm=figur.getObjectByName('upperarm_'+s)!;
  const ruhe=arm.quaternion.clone();
  assert.ok(!jacke.schneidet(s) && jacke.frei(s));
  assert.ok(arm.quaternion.equals(ruhe));
  ohne++;
}
const fehler:string[]=[];
for(const name of ['Kim_Lauf','Kim_Sprint','Kim_Antritt']) {
  const clip=clips.find(c=>c.name===name)!;
  const aktion=mixer.clipAction(clip).play();
  for(let i=0;i<clip.duration*60;i++) {
    mixer.setTime(i/60);
    stofffall.schritt(1/60,new Vector3(0,0,-i*4.2/60),0);
    const quer=new Vector3(1,0,0).applyQuaternion(figur.getObjectByName('spine_03')!.getWorldQuaternion(figur.quaternion.clone()));
    for(const s of ['l','r'] as const) {
      const arm=figur.getObjectByName('upperarm_'+s)!;
      const ort=(k:string)=>figur.getObjectByName(k+'_'+s)!.getWorldPosition(new Vector3());
      const unten=figur.getObjectByName('lowerarm_'+s)!;
      const elleAlt=unten.quaternion.clone();
      const blatt=arm.parent!.quaternion.clone(), start=ort('upperarm');
      const ist=arm.quaternion.clone(), hand=ort('hand'), elle=ort('lowerarm');
      const kontakt=jacke.schneidet(s);
      const frei=jacke.frei(s);
      figur.updateMatrixWorld(true);
      const schnitt=armnetz[s]().bvhcast(stoff(),einheit,{intersectsTriangles:(a,b)=>a.intersectsTriangle(b)});
      if(!frei||schnitt) fehler.push(name+' '+i+s);
      if(kontakt) mit++;
      else {
        ohne++;
        assert.ok(arm.quaternion.equals(ist));
      }
      assert.ok(Math.abs(ort('upperarm').sub(start).dot(quer))<=.060001);
      assert.ok(Math.abs(ort('hand').sub(hand).dot(quer))<=.060001);
      assert.ok(Math.abs(ort('lowerarm').sub(elle).dot(quer))<=.060001);
      const schulter=ort('upperarm');
      const a=elle.clone().sub(start), b=ort('lowerarm').sub(schulter);
      assert.ok(Math.abs(Math.asin(a.normalize().dot(quer))-Math.asin(b.normalize().dot(quer)))<=15*GRAD+1e-6);
      assert.ok(a.projectOnPlane(quer).angleTo(b.projectOnPlane(quer))<=15*GRAD+1e-6);
      assert.ok(unten.quaternion.equals(elleAlt));
      arm.quaternion.copy(ist);
      arm.parent!.quaternion.copy(blatt);
    }
  }
  aktion.stop();
}
assert.ok(mit>0 && ohne>0,'Beide Kontaktfälle erreicht '+mit+' '+ohne+' '+fehler.slice(0,20));
assert.deepEqual(fehler,[]);
console.log('D1463 · Lauf, Sprint und Antritt am verformten Jackennetz geprüft.');
