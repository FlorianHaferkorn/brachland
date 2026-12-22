/** Bündelt nur identisch gebundene Geschwister mit gleichem Material. */
import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, joinPrimitives, prune } from '@gltf-transform/functions';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const [quelle, ausgabe, bericht] = process.argv.slice(2);
if (!quelle || !ausgabe || !bericht) throw Error('Aufruf: node hautpaket.mjs quelle.glb neue-datei.glb messung.json');
await writeFile(ausgabe, await readFile(quelle), {flag:'wx'});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d=await io.read(quelle);
const root=d.getRoot();
const meshknoten=root.listNodes().filter(n=>n.getMesh());
assert(meshknoten.length);
const skin=meshknoten[0].getSkin(), eltern=meshknoten[0].getParentNode();
assert(skin && eltern && meshknoten.every(n=>n.getSkin()===skin && n.getParentNode()===eltern &&
  n.getTranslation().every(v=>v===0) && n.getRotation().join(',')==='0,0,0,1' &&
  n.getScale().every(v=>v===1)), 'Gemeinsamer Skin und identische Bindetransformation erwartet');
const animierteKnoten=new Set(root.listAnimations().flatMap(a=>a.listChannels().map(c=>c.getTargetNode())));
const gruppen=new Map();
// Ein Hautnetz kann mehrere Materialien tragen. Erst alle Flächen nach Material
// sammeln, dann die identisch gebundenen Originalknoten gemeinsam ersetzen.
for(const n of meshknoten) {
  assert(!animierteKnoten.has(n) && !n.listChildren().length);
  for(const p of n.getMesh().listPrimitives()) {
    assert(p.getMode()===4 && !p.listTargets().length);
    const mat=p.getMaterial();
    if(!gruppen.has(mat))gruppen.set(mat,[]);
    gruppen.get(mat).push(p);
  }
}
for(const [mat,gruppe] of gruppen) {
  const mesh=d.createMesh(mat.getName());
  mesh.addPrimitive(compactPrimitive(gruppe.length===1 ? gruppe[0] : joinPrimitives(gruppe)));
  if(gruppe.length>1)for(const teil of gruppe)teil.dispose();
  eltern.addChild(d.createNode(mat.getName()).setSkin(skin).setMesh(mesh));
}
for(const n of meshknoten)n.dispose();
await d.transform(prune({propertyTypes:[PropertyType.ACCESSOR,PropertyType.MESH],keepAttributes:true,keepIndices:true,keepLeaves:true}));
await io.write(ausgabe,d);

async function lade(p) {
  const b=await readFile(p);
  return new GLTFLoader().parseAsync(new Uint8Array(b).buffer,'');
}
const [a,b]=await Promise.all([lade(quelle),lade(ausgabe)]);
function materialwerte(szene) {
  const mats = new Map();
  szene.traverse(n=>{
    if(!n.isMesh)return;
    const m=n.material;
    mats.set(m.name,{color:m.color.toArray(),opacity:m.opacity,roughness:m.roughness,metalness:m.metalness,
      clearcoat:m.clearcoat,clearcoatRoughness:m.clearcoatRoughness,side:m.side,vertexColors:m.vertexColors});
  });
  return [...mats].sort((a,b)=>a[0].localeCompare(b[0]));
}
assert.deepEqual(materialwerte(a.scene),materialwerte(b.scene),'Materialeigenschaften verändert');

const messung=[];
const punkt=new Vector3();

function puffer(szene) {
  const gruppen=new Map();
  szene.traverse(n=>{
    if(!n.isMesh)return;
    n.skeleton.update();
    const g=n.geometry;
    const c=g.getAttribute('color');
    const material=n.material.name;
    if(!gruppen.has(material))gruppen.set(material,[]);
    const z=gruppen.get(material);
    for(let i=0;i<g.index.count;i++) {
      const v=g.index.getX(i);
      n.getVertexPosition(v,punkt).applyMatrix4(n.matrixWorld);
      z.push(punkt.x,punkt.y,punkt.z);
      if(c)z.push(c.getX(v),c.getY(v),c.getZ(v),c.itemSize===4?c.getW(v):1);
    }
  });
  return gruppen;
}
for(const [name,frame] of [['Schritt',0],['Wende_Gefaelle',26],['Absprung_Landung_Gefaelle',49]]) {
  const p=(m)=>{
    const x=new AnimationMixer(m.scene);
    const clip=m.animations.find(c=>c.name===name);
    const k=x.clipAction(clip).setLoop(LoopOnce,1);
    k.play();
    x.setTime(frame/60);
    m.scene.updateMatrixWorld(true);
    const z=puffer(m.scene);
    k.stop();
    return z;
  };
  const vorher=p(a),nachher=p(b);
  assert.equal(vorher.size,nachher.size);
  let max=0;
  let werte=0;
  for(const [n,p] of vorher) {
    const q=nachher.get(n);
    assert(q && p.length===q.length,n);
    max=p.reduce((m,w,i)=>Math.max(m,Math.abs(w-q[i])),max);
    werte+=p.length;
  }
  assert(max<1e-6,name+' Skin- oder Farbdaten abweichend: '+max);
  messung.push({name,frame,werte,max_abstand:max});
}
const kosten={netze_vorher:meshknoten.length,netze_nachher:gruppen.size,
  bytes_vorher:(await stat(quelle)).size,bytes_nachher:(await stat(ausgabe)).size,
  unveraenderte_materialien:materialwerte(b.scene).length,messung};
await writeFile(bericht,JSON.stringify(kosten,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(kosten));
