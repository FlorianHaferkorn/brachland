/** D1463. Foto 4, Cane knife. Daumenkuppe außen auf dem Zeigefinger,
 * alle Glieder vor der Schaftoberfläche, auch zwischen beiden Griffen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three-stdlib';
import { Group, MeshStandardMaterial, Vector3 as V } from 'three';
import { fingerhaut } from './anatomielauf.js';
import { baueGriff } from '../src/kampf/griff.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';

const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new MeshStandardMaterial()}));
const datei='w-waldlaeufer-fein';
const {scene}=await lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/'+datei+'.glb')).buffer,'');
menschlicheMasse(scene,'w');
bereiteSkelett(scene,'w');
const waffe=new Group();
scene.getObjectByName('hand_r')!.add(waffe);
const fehler:string[]=[];
let faelle=0;
for(const s of ['r','l'] as const) {
  const hand=scene.getObjectByName('hand_'+s)!;
  const {innen,punkte,abstand}=fingerhaut(scene,s);
  // Hüllradien der Griffe in mm aus waffenentwurf.py, rippen() mit
  // 1,6 mm Hub, Spalthammer unter dem Kopf auf den Schellen.
  for(const [art,radius] of [['klinge',15.6],['axt',18.4],['speer',18.8]] as const) {
    if(s==='l' && art==='klinge') continue;
    const griff=baueGriff(scene,waffe,art,datei+'+mass')!;
    const [a,b]=griff.kimodoLagen[s]!;
    for(let i=0;i<=10;i++) {
      const t=i/10;
      griff.finger(t,t,1);
      scene.updateMatrixWorld(true);
      innen.copy(hand.matrixWorld).invert();
      const achse=new V().fromArray(a.vorn).lerp(new V().fromArray(b.vorn),t).normalize();
      const mitte=new V().fromArray(a.ort).lerp(new V().fromArray(b.ort),t);
      const radial=(v:V)=>v.clone().sub(mitte).projectOnPlane(achse);
      const haut=punkte.map(p=>({n:p.name,v:p.ort()}));
      const daumen=haut.filter(p=>/^thumb_0[34]/.test(p.n));
      const zeige=haut.filter(p=>/^index_0[234]/.test(p.n));
      let luecke=Infinity;
      for(const d of daumen) for(const z of zeige) luecke=Math.min(luecke,d.v.distanceTo(z.v)*1000);
      const tiefe=radius-abstand(haut.map(p=>radial(p.v)))*1000;
      const ort=(n:string)=>scene.getObjectByName(n+'_'+s)!.getWorldPosition(new V()).applyMatrix4(innen);
      const spitze=radial(ort('thumb_04_leaf'));
      const gegen=spitze.clone().normalize().dot(radial(new V()).normalize());
      const aussen=spitze.length()-radial(ort('index_03')).length();
      assert.ok(ort('thumb_03').sub(ort('thumb_02')).angleTo(ort('thumb_04_leaf').sub(ort('thumb_03'))) > 25*Math.PI/180,
        art+' '+s+' '+t+' Daumen gestreckt');
      faelle++;
      if(!(tiefe<=1 && luecke<=3 && gegen<0 && aussen>0))
        fehler.push([art,s,t,tiefe.toFixed(2),luecke.toFixed(2),gegen.toFixed(2),(aussen*1000).toFixed(2)].join(' '));
    }
    griff.weg();
  }
}
assert.equal(fehler.length,0,'Griff, Seite, Schräge, Tiefe mm, Lücke mm, Kosinus zur Hand, Überstand mm\n'+fehler.join('\n'));
assert.equal(faelle,55);
console.log('D1463 · 55 Griffstellungen mit Daumenschluss und Fingerabstand geprüft.');
