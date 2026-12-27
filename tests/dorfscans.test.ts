/** D1635. Der Test braucht ausschließlich die ausgelieferten Dateien. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';

const ordner='public/material/dorf11/';
const dateien=readdirSync(ordner);
const bytes=dateien.reduce((s,n)=>s+statSync(ordner+n).size,0);
assert.ok(bytes<=12_000_000);
assert.deepEqual(dateien.filter(n=>n.endsWith('.glb')),['wiese.glb']);
assert.equal(dateien.filter(n=>n.endsWith('.webp')).length,15);
const cpu=readFileSync(ordner+'putz.bin');
assert.equal(cpu.length,2*256*256);
for(const [i,name] of ['damaged_plaster','worn_plaster_wall','red_brick_plaster_patch_02','leafy_grass','wiese'].entries()) {
  for(const art of ['diff','nor',i===4?'arm':'hvr']) {
    const bild=sharp(ordner+name+'-'+art+'.webp');
    const {width,height,format}=await bild.metadata();
    assert.deepEqual([width,height,format],[1024,1024,'webp']);
    if(i<2 && art==='hvr') {
      const kanal=await bild.resize(256).extractChannel(0).raw().toBuffer();
      assert.ok(kanal.every((x,j)=>cpu[2*j+i]===x),'Schnitt und Shader lesen dieselbe Höhe');
    }
  }
}

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?region=oental&weltlook=1&dorfheute=0')});
const abrufe:string[]=[];
globalThis.fetch=async url=>{abrufe.push(String(url)); throw Error(String(url));};
T.ImageLoader.prototype.load=url=>{abrufe.push(url); throw Error(url);};
const {DORFWIESE_AN,SCANARTEN}=await import('../src/world/dorfwiese.js');
const {ladeScanwiese}=await import('../src/scenes/Dorfgras.js');
const {ladePutzhoehen}=await import('../src/scenes/Putzrelief.js');
const {dorfboden}=await import('../src/world/dorfboden.js');
assert.equal(DORFWIESE_AN,false);
assert.equal(await ladeScanwiese([],{value:0}),undefined);
assert.throws(dorfboden);
await assert.rejects(ladePutzhoehen(),/dorfheute=1/);
assert.deepEqual(abrufe,[]);
assert.match(readFileSync('vite.config.ts','utf8'),/globIgnores: \[[^\]]*\*\*\/material\/dorf11\/\*\*/);

const {blattkarte,dorfatlas,HORST_SCHWELLE}=await import('../src/world/grashorst.js');
assert.throws(dorfatlas,/dorfheute=1/);
assert.deepEqual(abrufe,[]);
const data=Uint8Array.from(await sharp(ordner+'wiese-diff.webp').raw().toBuffer());
const t=blattkarte({data,b:1024,h:1024});
assert.ok(t.mipmaps && t.mipmaps.length===6 && !t.generateMipmaps);
for(let feld=0;feld<8;feld++) {
  let soll=0;
  for(const stufe of t.mipmaps) {
    assert.ok('data' in stufe && stufe.data instanceof Uint8Array);
    const b=stufe.width/4, h=stufe.height/2, x0=feld%4*b, y0=Math.floor(feld/4)*h;
    let n=0;
    for(let x=x0;x<x0+b;x++) for(let y=y0;y<y0+h;y++)
      if(stufe.data[4*(x+y*stufe.width)+3]>=255*HORST_SCHWELLE) n++;
    if(stufe.width===1024) soll=n/(b*h);
    assert.ok(n>0 && Math.abs(n/(b*h)-soll)<.012, 'Deckung '+feld+' bei '+stufe.width);
  }
}
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(ordner+'wiese.glb')).buffer,'');
assert.equal(scene.children.length,14);
for(const art of SCANARTEN) for(const zusatz of ['','Fern']) {
  const netz=scene.getObjectByName(art+zusatz);
  assert.ok(netz instanceof T.Mesh && !netz.material.transparent);
  const g=netz.geometry as T.BufferGeometry;
  const {position:p,uv}=g.attributes;
  const nah=new Set<string>(), kanten=new Map<string,Set<string>>();
  const ort=(j:number)=>[p.getX(j),p.getY(j),p.getZ(j)].join('/');
  for(let i=0;i<p.count;i++) {
    const alpha=data[4*(Math.floor(uv.getY(i)*1024)*1024+Math.floor(uv.getX(i)*1024))+3];
    if(ort(i)==='0/0/0' && alpha>=128) nah.add(ort(i));
    kanten.set(ort(i),new Set());
  }
  assert.ok(nah.size>0,art+' sichtbarer Wurzelhals');
  for(let i=0;i<g.index!.count;i+=3) {
    const ecken=[0,1,2].map(k=>ort(g.index!.getX(i+k)));
    assert.equal(new Set(ecken).size,3);
    for(const a of ecken) for(const b of ecken) kanten.get(a)!.add(b);
  }
  for(const a of nah) for(const b of kanten.get(a)!) nah.add(b);
  assert.equal(nah.size,kanten.size,art+' schwebendes Blatt');
}
console.log('Dorfscans',dateien.length,'Dateien,',bytes,'Byte, 14 Netze mit Wurzelanschluss, 0 Abrufe bei Vorgabe');
