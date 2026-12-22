// G-150, ebene Studiobühne. Für Stand und Gehen die tatsächlichen Sohlen
// abtasten. Bei Sprint und Rolle nur ein Eindringen in den Boden verhindern.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO, Accessor } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const [quelle, ausgabe] = process.argv.slice(2);
assert(quelle && ausgabe,'Aufruf: node tools/mess/werkstatt-stand.mjs Brachgaengerin.glb Stand.glb');
const bytes = await readFile(quelle);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(bytes);
const wurzel = doc.getRoot(), figur = wurzel.listNodes().find(n=>n.getName()==='Held');
// Der Tausch der Kleidung kann Datenfelder der abgelegten Stücke hinterlassen.
// Nur solche entfernen, die außer dem Verzeichnis keinen Verweis mehr haben.
for (const feld of wurzel.listAccessors()) {
  if (feld.listParents().every(p=>p===wurzel)) feld.dispose();
}
assert(figur && figur.getTranslation().every(x=>x===0));
const puffer = wurzel.listBuffers()[0];
// Drei benötigt beim Laden einen Bilddecoder. Ausschließlich die Skelett- und
// Positionsdaten werden gemessen, alle Bilder bleiben im Originaldokument.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
const stiefel=scene.getObjectByName('Female_Ranger_Feet');
assert(stiefel?.isSkinnedMesh);
const punkt=new Vector3();
function hoehe() {
  scene.updateMatrixWorld(true);
  let min=Infinity;
  for(let i=0;i<stiefel.geometry.attributes.position.count;i++) {
    stiefel.getVertexPosition(i,punkt).applyMatrix4(stiefel.matrixWorld);
    min=Math.min(min,punkt.y);
  }
  assert(Number.isFinite(min) && min>-.10);
  return min;
}
figur.setTranslation([0,-hoehe(),0]);
const feld=(art,werte)=>doc.createAccessor().setType(art).setBuffer(puffer).setArray(Float32Array.from(werte));
for (const animation of wurzel.listAnimations()) {
  const name=animation.getName();
  const clip=animations.find(c=>c.name===name);
  assert(clip && clip.duration>0 && !animation.listChannels().some(k=>k.getTargetNode()===figur));
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(clip).setLoop(LoopOnce,1).play().clampWhenFinished=true;
  const bodenbindung=['Idle','Walk'].includes(name);
  const n=Math.ceil(clip.duration*120);
  const zeit=[],lage=[];
  for(let i=0;i<=n;i++) {
    const t=i/n*clip.duration;
    mixer.setTime(t);
    zeit.push(t);
    const abstand=hoehe();
    if(bodenbindung) assert(Math.abs(abstand)<.09);
    lage.push(0,bodenbindung?-abstand:Math.max(0,-abstand),0);
  }
  mixer.stopAllAction();
  const bahn=doc.createAnimationSampler().setInput(feld(Accessor.Type.SCALAR,zeit))
    .setOutput(feld(Accessor.Type.VEC3,lage)).setInterpolation('LINEAR');
  animation.addSampler(bahn).addChannel(doc.createAnimationChannel()
    .setTargetNode(figur).setTargetPath('translation').setSampler(bahn));
}
await writeFile(ausgabe,await io.writeBinary(doc),{flag:'wx'});
