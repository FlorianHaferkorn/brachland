/** Prüft beide exportierten Fuchsbewegungen mit dem CPU-AnimationMixer. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AnimationMixer, LoopOnce, PropertyBinding, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const dir = process.argv[2];
if (!dir) throw Error('Aufruf: node fadenwitwe_pruefen.mjs <Ausgabeordner>');
const lader = new GLTFLoader();
const namen = ['Schritt','Trab','Wende_Gefaelle','Halt','Absprung_Landung_Gefaelle'];
const daten = JSON.parse(await readFile(join(dir,'bewegungsmessung.json'),'utf8'));

async function lade(f) {
  const b = await readFile(join(dir,f));
  const m = await lader.parseAsync(new Uint8Array(b).buffer,'');
  m.scene = clone(m.scene);
  m.scene.updateMatrixWorld(true);
  assert.deepEqual(m.animations.map(c=>c.name).sort(),[...namen].sort());
  return { ...m,mixer:new AnimationMixer(m.scene) };
}

const gesund = await lade('spuerfuchs-gesund-bewegung.glb');
const befallen = await lade('spuerfuchs-marionette-bewegung.glb');
const o = [];
gesund.scene.traverse(n=>{if(n.isBone && !n.name.startsWith('Faden'))o.push(n.name);});
assert.equal(o.length,30);
const fertigePose = {};
const p = new Vector3();
for (const name of namen) {
  const a = gesund.animations.find(c=>c.name===name);
  const b = befallen.animations.find(c=>c.name===name);
  assert.equal(a.duration,b.duration);
  const alteSpur = new Map(a.tracks.map(t=>[t.name,t]));
  let trackMax = 0;
  let grundspuren = 0;
  for (const t of b.tracks) {
    const ziel = PropertyBinding.parseTrackName(t.name).nodeName;
    assert(PropertyBinding.findNode(befallen.scene,ziel), t.name);
    if(ziel.startsWith('Faden')) continue;
    const g = alteSpur.get(t.name);
    assert(g && g.values.length===t.values.length && g.times.length===t.times.length,t.name);
    assert(g.times.every((v,i)=>v===t.times[i]),t.name);
    trackMax = t.values.reduce((m,w,i)=>Math.max(m,Math.abs(w-g.values[i])),trackMax);
    grundspuren++;
  }

  const aa = gesund.mixer.clipAction(a).setLoop(LoopOnce,1);
  const bb = befallen.mixer.clipAction(b).setLoop(LoopOnce,1);
  aa.clampWhenFinished = bb.clampWhenFinished = true;
  aa.play();
  bb.play();
  let knochenMax = 0;
  let fußMax = 0;
  let ohneAuflage = 0;
  let standstichproben = 0;
  let lastabstand = 0;
  let phasen = { zug: null, blick: null };
  for (const f of daten[name].bilderwerte) {
    const t = Math.min(f.t_s,a.duration);
    gesund.mixer.setTime(t);
    befallen.mixer.setTime(t);
    gesund.scene.updateMatrixWorld(true);
    befallen.scene.updateMatrixWorld(true);
    for(const n of o) {
      const ga=gesund.scene.getObjectByName(n);
      const gb=befallen.scene.getObjectByName(n);
      assert(ga && gb,n);
      knochenMax=ga.matrixWorld.elements.reduce((m,w,i)=>Math.max(m,Math.abs(w-gb.matrixWorld.elements[i])),knochenMax);
    }
    const stand = Object.entries(f.bodenstand);
    if (!stand.length) ohneAuflage++;
    else {
      const mitte=new Vector3();
      for(const [fuss,ziel] of stand) {
        const [x,y,z] = ziel;
        const k = gesund.scene.getObjectByName((fuss.startsWith('Vorn')?'Vorderzehen':'Hinterzehen')+fuss.at(-1));
        assert(k);
        const plan = new Vector3(-y,z,-x);
        k.getWorldPosition(p);
        fußMax=Math.max(fußMax,p.distanceTo(plan));
        mitte.add(plan);
        standstichproben++;
      }
      mitte.divideScalar(stand.length);
      const becken = gesund.scene.getObjectByName('Becken').getWorldPosition(new Vector3());
      const brust = gesund.scene.getObjectByName('Brust').getWorldPosition(new Vector3());
      const rumpf = becken.lerp(brust,.53);
      lastabstand = Math.max(lastabstand,Math.hypot(mitte.x-rumpf.x,mitte.z-rumpf.z));
    }
    if(f.zug>.07 && phasen.zug===null) phasen.zug=t;
    if(f.blick>.07 && phasen.blick===null) phasen.blick=t;
  }
  aa.stop();
  bb.stop();
  assert(trackMax<1e-6 && knochenMax<5e-6,'Gesunder und befallener Grundkörper laufen unterschiedlich: '+name);
  assert(fußMax<.0002,'Stützpfad im Export abweichend: '+name+' '+fußMax);
  assert((name==='Absprung_Landung_Gefaelle') === (ohneAuflage>0),'Schweben außerhalb des Absprungs');
  fertigePose[name]={dauer_s:a.duration,grundspuren,track_max_abstand:trackMax,
    knochenweltmatrix_max_abstand:knochenMax,standstichproben,max_standanker_abstand_m:fußMax,
    freie_flugrahmen:ohneAuflage,freier_flug_s:ohneAuflage/60,
    max_abstand_rumpfprojektion_zu_stuetzmittelpunkt_m:lastabstand,phasen};
}
await writeFile(join(dir,'exportpruefung.json'),JSON.stringify(fertigePose,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(fertigePose));
