/** D1635 · node --import tsx tools/musterexport.ts <lauf> */
import { Document, NodeIO } from '@gltf-transform/core';
import * as T from 'three';
import sharp from 'sharp';
import { mkdirSync,writeFileSync } from 'node:fs';
import { musterprobe } from './musterprobe.js';

const ziel='.cache/muster/'+process.argv[2];
mkdirSync(ziel,{recursive:true});
const {haus,spiel}=await musterprobe();
// Die Standfläche bleibt ein Prüfmittel außerhalb der Spielgeometrie.
const boden=Array.from({length:161},(_,i)=>Array.from({length:161},(_,j)=>
  spiel.boden.oberflaeche!(695+j*.125,-680+i*.125)));
writeFileSync(ziel+'/boden.json',JSON.stringify(boden));
const doc=new Document(),szene=doc.createScene(),puffer=doc.createBuffer();
const bilder=new Map<string,ReturnType<Document['createTexture']>>();
async function bild(tex:T.Texture,deckkraft=0) {
  const key=tex.source.uuid+'-'+deckkraft;
  if(!bilder.has(key)){
    let quelle=sharp((tex.image as {daten:Uint8Array}).daten);
    if(deckkraft) {
      // Der Prüfexport kennt keinen onBeforeCompile-Hook. Den gleichen
      // Anstrich wie im Spiel in linearem RGB in die Holzkarte einrechnen.
      const {data,info}=await quelle.removeAlpha().raw().toBuffer({resolveWithObject:true});
      const kurven=[.68,.65,.59].map(ton=>Uint8Array.from({length:256},(_,i)=>{
        const basis=new T.Color(i/255,0,0).convertSRGBToLinear().r;
        return Math.round(255*new T.Color(T.MathUtils.lerp(basis,ton,deckkraft),0,0).convertLinearToSRGB().r);
      }));
      for(let i=0;i<data.length;i++) data[i]=kurven[i%3][data[i]];
      quelle=sharp(data,{raw:info});
    }
    const daten=await quelle.png().toBuffer();
    bilder.set(key,doc.createTexture().setImage(daten).setMimeType('image/png'));
  }
  return bilder.get(key)!;
}
const materialien=new Map<string,ReturnType<Document['createMaterial']>>();
async function stoff(m:T.MeshStandardMaterial) {
  if(!materialien.has(m.uuid)) {
    const licht=m.emissive.clone().multiplyScalar(m.emissiveIntensity);
    const mat=doc.createMaterial(m.name).setBaseColorFactor([m.color.r,m.color.g,m.color.b,m.opacity])
      .setMetallicFactor(m.metalness).setRoughnessFactor(m.roughness).setDoubleSided(m.side===T.DoubleSide)
      .setEmissiveFactor([licht.r,licht.g,licht.b]);
    if(m.transparent) mat.setAlphaMode('BLEND');
    if(m.map) mat.setBaseColorTexture(await bild(m.map,m.userData.deckkraft));
    if(m.normalMap) mat.setNormalTexture(await bild(m.normalMap)).setNormalScale(m.normalScale.x);
    if(m.roughnessMap) mat.setMetallicRoughnessTexture(await bild(m.roughnessMap));
    if(m.aoMap) mat.setOcclusionTexture(await bild(m.aoMap)).setOcclusionStrength(m.aoMapIntensity);
    materialien.set(m.uuid,mat);
  }
  return materialien.get(m.uuid)!;
}
const netze=new Map<string,ReturnType<Document['createMesh']>>();
const liste:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[];
const licht:number[][]=[];
haus.traverseVisible(o=>{
  if(o instanceof T.Mesh) liste.push(o);
  if(o instanceof T.PointLight) licht.push([...o.getWorldPosition(new T.Vector3()).toArray(),o.intensity,...o.color.toArray()]);
});
let anzahl=0;
const volltoene=new Map<string,T.MeshStandardMaterial>();
for(const o of liste) {
  const g=o.geometry;
  const instanz=o instanceof T.InstancedMesh?o:null;
  for(let i=0;i<(instanz?.count??1);i++){
    let m=o.material;
    if(instanz?.instanceColor){
      const ton=new T.Color();
      instanz.getColorAt(i,ton);
      const farbe=m.uuid+'|'+ton.getHex();
      if(!volltoene.has(farbe)) {
        const farbig=m.clone();
        farbig.color.copy(ton);
        volltoene.set(farbe,farbig);
      }
      m=volltoene.get(farbe)!;
    }
    // Der Prüfexport kennt den UV-Versatz aus dem Instanzshader nicht.
    const kachel=g.getAttribute('kachel');
    const u=kachel?.getX(i)??0, v=kachel?.getY(i)??0;
    const key=g.uuid+m.uuid+'|'+u+'|'+v;
    if(!netze.has(key)){
      const p=doc.createPrimitive().setMaterial(await stoff(m));
      if(g.index) p.setIndices(doc.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Uint32Array.from(g.index.array)));
      for(const [quelle,sem] of [['position','POSITION'],['normal','NORMAL'],['uv','TEXCOORD_0'],['color','COLOR_0']]){
        const a=g.getAttribute(quelle);
        if(!a || quelle==='color'&&!m.vertexColors) continue;
        const werte=new Float32Array(a.count*a.itemSize);
        for(let i=0;i<a.count;i++) for(let j=0;j<a.itemSize;j++) {
          const wert=a.getComponent(i,j)+(quelle==='uv'?(j===0?u:v):0);
          werte[i*a.itemSize+j]=quelle==='uv'&&j===1&&m.map?.flipY?1-wert:wert;
        }
        p.setAttribute(sem,doc.createAccessor().setBuffer(puffer).setType('VEC'+a.itemSize as 'VEC3').setArray(werte));
      }
      netze.set(key,doc.createMesh(o.name).addPrimitive(p));
    }
    const matrix=new T.Matrix4();
    instanz?.getMatrixAt(i,matrix);
    matrix.premultiply(o.matrixWorld);
    szene.addChild(doc.createNode(o.name).setMesh(netze.get(key)!).setMatrix(matrix.toArray()));
    anzahl+=(g.index?.count??g.attributes.position.count)/3;
  }
}
console.log(anzahl,'Dreiecke',liste.length,'Netze',licht);
writeFileSync(ziel+'/licht.json',JSON.stringify(licht));
await new NodeIO().write(ziel+'/halle.glb',doc);
