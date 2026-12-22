/** Vergleicht die archivierten 1103-Körperclips mit dem 1125-GLB auf der CPU. */
import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, PropertyBinding } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const [gesundPfad, altPfad, neuPfad, bericht] = process.argv.slice(2);
if (!gesundPfad || !altPfad || !neuPfad || !bericht) {
  throw Error('Aufruf: node grundspuren_pruefen.mjs Gesund.glb 1103.glb 1125.glb ausgabe.json');
}
const lader=new GLTFLoader();

async function lade(pfad) {
  const b=await readFile(pfad);
  const m=await lader.parseAsync(new Uint8Array(b).buffer,'');
  m.scene=clone(m.scene);
  m.scene.updateMatrixWorld(true);
  return {...m,mixer:new AnimationMixer(m.scene),bytes:(await stat(pfad)).size};
}

const [gesund, alt, neu] = await Promise.all([lade(gesundPfad),lade(altPfad),lade(neuPfad)]);
const knochen=new Set();
gesund.scene.traverse(n=>{if(n.isBone && !n.name.startsWith('Faden'))knochen.add(n.name);});
assert.equal(knochen.size,30);

function grund(track) {
  return knochen.has(PropertyBinding.parseTrackName(track.name).nodeName);
}

function kosten(model) {
  const materialien=new Set();
  const ids=new Set();
  let dreiecke=0,netze=0,primitiven=0;
  model.scene.traverse(n=>{
    if(!n.isMesh || !n.visible)return;
    const g=n.geometry;
    dreiecke+=(g.index?.count??g.getAttribute('position').count)/3;
    netze++;
    primitiven+=g.groups.length||1;
    for(const m of Array.isArray(n.material)?n.material:[n.material])materialien.add(m.uuid);
    if(n.isSkinnedMesh)for(const b of n.skeleton.bones)ids.add(b.uuid);
  });
  return {bytes:model.bytes,dreiecke,netze,primitiven,materialien:materialien.size,gelenke:ids.size};
}

const clips={};
assert.deepEqual(neu.animations.map(c=>c.name).sort(),alt.animations.map(c=>c.name).sort());
for(const a of alt.animations) {
  const b=neu.animations.find(c=>c.name===a.name);
  const c=gesund.animations.find(c=>c.name===a.name);
  assert(b&&c && Math.abs(a.duration-b.duration)<1e-7 && Math.abs(a.duration-c.duration)<1e-7,a.name);
  const alte=new Map(a.tracks.filter(grund).map(t=>[t.name,t]));
  const neue=b.tracks.filter(grund);
  assert.equal(alte.size,90);
  assert.equal(neue.length,90);
  let wertdiff=0, zeitdiff=0;
  for(const n of neue) {
    const o=alte.get(n.name);
    assert(o && o.values.length===n.values.length && o.times.length===n.times.length,n.name);
    wertdiff=n.values.reduce((max,w,i)=>Math.max(max,Math.abs(w-o.values[i])),wertdiff);
    zeitdiff=n.times.reduce((max,w,i)=>Math.max(max,Math.abs(w-o.times[i])),zeitdiff);
  }
  assert(wertdiff<.000003 && zeitdiff===0,a.name+' Grundspuren verändert: '+wertdiff);
  for(const spur of b.tracks) {
    assert(PropertyBinding.findNode(neu.scene,PropertyBinding.parseTrackName(spur.name).nodeName),spur.name);
  }
  const paare=[[gesund,c],[alt,a],[neu,b]];
  const aktionen=paare.map(([m,d])=>{
    const s=m.mixer.clipAction(d).setLoop(LoopOnce,1);
    s.clampWhenFinished=true;
    return s.play();
  });
  let matrixdiff=0;
  for(let i=0;i<=Math.ceil(b.duration*60);i++) {
    const t=Math.min(b.duration,i/60);
    for(const [m] of paare) {
      m.mixer.setTime(t);
      m.scene.updateMatrixWorld(true);
    }
    for(const n of knochen) {
      const o=alt.scene.getObjectByName(n);
      const v=neu.scene.getObjectByName(n);
      const g=gesund.scene.getObjectByName(n);
      matrixdiff=v.matrixWorld.elements.reduce((m,w,j)=>Math.max(m,Math.abs(w-o.matrixWorld.elements[j]),
        Math.abs(w-g.matrixWorld.elements[j])),matrixdiff);
    }
  }
  assert(matrixdiff<.00001,a.name+' Körpermatrizen verändert: '+matrixdiff);
  aktionen.forEach(s=>s.stop());
  clips[a.name]={dauer_s:a.duration,grundspuren:neue.length,zusatzspuren:b.tracks.length-neue.length,
    wert_max_abs:wertdiff,zeit_max_abs:zeitdiff,weltmatrix_max_abs:matrixdiff};
}
const p={kosten:{gesund:kosten(gesund),runde1103:kosten(alt),runde1125:kosten(neu)},clips};
await writeFile(bericht,JSON.stringify(p,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(p));
