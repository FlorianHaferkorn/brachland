import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { DataTexture, Mesh, Object3D, ShaderLib, Vector3, type BufferGeometry, type MeshStandardMaterial, type WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import sharp from 'sharp';
import { WILDPAKET, wildlader, wildlaub } from '../src/scenes/wildlader.js';
import daten from '../content/wildwuchs.json';
import { baumgruppe, scanmatrix } from '../src/scenes/Wildwuchs.js';
import { saumnetz, saumstoff } from '../src/scenes/Haussaum.js';
import { HORST_SCHWELLE, type HorstAtlas } from '../src/world/grashorst.js';
import { windAusHoehe } from '../src/world/windmaterial.js';
import { baumgruppen, type Baumform } from '../src/world/baumregister.js';
import { baumdatei, baumvorlage, holzauflage, scanvorlage, type Scan } from '../src/world/wildmodell.js';
import { dreieckeJeNetz, stufen, wildsicht } from '../src/world/wildsicht.js';
import type { Wildpflanze } from '../src/world/wildwuchs.js';

const formen=Object.keys(daten.scan) as Scan[];
const ort={x:3,y:0,z:-2,drehung:.53,neigung:0};
const io=new NodeIO().registerExtensions([EXTTextureWebP,EXTMeshoptCompression])
  .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const pfad='public'+WILDPAKET;
const atlas:HorstAtlas={...JSON.parse(readFileSync('public/material/gras-horste.json','utf8')),textur:new DataTexture()};

// Rohdaten sind lokal, der Test unten prüft das Spielpaket auch in CI.
if(existsSync('.cache/vorlage/scans/shrub_01')) test('Rohscans · dieselben Exemplare und Maße wie in wildscans.mjs',async()=>{
  for(const [art,nr,hoehe,form] of [
    ['shrub_01',0,.372064,'strauch1'],['shrub_04',0,.162341,'strauch4'],
    ['nettle_plant',4,.216775,'nessel'],['fern_02',0,.427695,'farn'],
  ] as const) {
    const quelle=await io.read('.cache/vorlage/scans/'+art+'/'+art+'_2k.gltf');
    let min=Infinity,max=-Infinity;
    for(const g of quelle.getRoot().listMeshes()[nr].listPrimitives()) {
      const position=g.getAttribute('POSITION')!;
      assert.equal(position.getElementSize(),3);
      const punkt:[number,number,number]=[0,0,0];
      for(const i of g.getIndices()!.getArray()!) {
        const [x,y]=position.getElement(i,punkt);
        if(form==='strauch1' && x<=-.15 || form==='strauch4' && (x<=-.415 || x>=-.25)) continue;
        min=Math.min(min,y); max=Math.max(max,y);
      }
    }
    assert(Math.abs(max-min-hoehe)<1e-6,art);
    assert.equal(daten.scan[form][0],{strauch1:1.9,strauch4:1.25,nessel:1.1,farn:hoehe}[form]);
  }
});

test('Haussaum · Scan-ID, Alpha-Hülle und zwei rechtwinklige Flanken im Atlasmaß',async()=>{
  const {data,info}=await sharp('public/material/gras-horste.webp').extractChannel(3).raw().toBuffer({resolveWithObject:true});
  for(const [form,[quelle,mass,grenzen]] of daten.haussaum.horste.entries()) {
    const k=atlas.kacheln.find(t=>t.quelle===quelle);
    assert(k && k.groesse===mass);
    const [u,v,b,h]=k.rect,n=info.width*b;
    assert.equal(n,384);
    const x0=Math.round(u*info.width),y0=Math.round((1-v-h)*info.height);
    let links=n,rechts=0,oben=n,unten=0;
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(data[(y0+y)*info.width+x0+x]>=255*HORST_SCHWELLE) {
      links=Math.min(links,x); rechts=Math.max(rechts,x); oben=Math.min(oben,y); unten=Math.max(unten,y);
    }
    assert.deepEqual(grenzen,[links,rechts,oben,unten]);
    const netz=saumnetz([{...ort,form,radius:1}],new Map(),atlas);
    const {position,uv,saumFuss}=netz.attributes;
    assert.equal(netz.index!.count/3,8);
    const punkt=(i:number)=>new Vector3().fromBufferAttribute(position,i);
    const flanke=(i:number)=>punkt(i+1).sub(punkt(i));
    assert(Math.abs(flanke(0).dot(flanke(6)))<1e-6);
    for(const i of [0,6]) {
      assert.equal(position.getY(i),0);
      assert.equal(saumFuss.getZ(i),0);
      assert(Math.abs(position.getY(i+4)-(unten+1-oben)*mass/n)<1e-6);
      assert(Math.abs(flanke(i).length()-(rechts+1-links)*mass/n)<1e-6);
      assert.equal(Math.round(uv.getX(i)*info.width),x0+links);
      assert.equal(Math.round(uv.getY(i)*info.height),y0+unten+1);
      assert.equal(Math.round(uv.getY(i+4)*info.height),y0+oben);
    }
    netz.dispose();
  }
});

test('Spiel-Lader öffnet alle Wildwuchs-GLB samt WebP und eine Meshopt-Fassung des Spielpakets',async()=>{
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
  // Node hat keine Browser-Bitmap. Nur die WebP-Entpackung übernimmt sharp.
  const bitmap=async(b:Blob)=>{
    const bild=sharp(Buffer.from(await b.arrayBuffer()));
    const {width,height}=await bild.metadata();
    await bild.resize(1,1).raw().toBuffer();
    return {width,height};
  };
  Object.assign(globalThis,{self:globalThis,createImageBitmap:bitmap});
  try {
    const glb=readdirSync('public').filter(n=>/^wildwuchs.*\.glb$/.test(n)).map(n=>'public/'+n);
    assert(glb.includes(pfad));
    const lader=new GLTFLoader();
    wildlader(lader);
    const lade=async(daten:Uint8Array)=>{
      const {scene}=await lader.parseAsync(new Uint8Array(daten).buffer,'');
      for(const form of formen) for(const k of [0,1,2]) {
        const netz=scene.getObjectByName(form+'_'+k);
        assert(netz instanceof Mesh && netz.geometry.index.count>0);
        assert.equal(netz.material.map.image.width,4096);
      }
      return scene;
    };
    for(const datei of glb) await lade(readFileSync(datei));
    const paket=await io.read(pfad);
    paket.createExtension(EXTMeshoptCompression).setRequired(true);
    const gepackt=await io.writeBinary(paket);
    assert(Buffer.from(gepackt).includes('EXT_meshopt_compression'));
    const scene=await lade(gepackt);
    scene.updateMatrixWorld(true);
    const plan=daten.haussaum;
    const netze=new Map<string,BufferGeometry>();
    for(const form of ['strauch1','strauch4','nessel','farn'] as const) {
      const id=form+'_1',m=scene.getObjectByName(id);
      assert(m instanceof Mesh);
      const g=windAusHoehe(m.geometry.clone().applyMatrix4(m.matrixWorld),daten.scan[form][0]);
      netze.set(id,g);
      const teil=saumnetz([{...ort,form,radius:plan.schnittM[form]}],netze,atlas);
      assert.deepEqual([...teil.index!.array],[...g.index!.array]);
      const {position,uv}=teil.attributes;
      let radius=0;
      for(let i=0;i<position.count;i++) {
        const p=new Vector3().fromBufferAttribute(g.attributes.position,i).applyAxisAngle(new Vector3(0,1,0),ort.drehung);
        radius=Math.max(radius,Math.hypot(p.x,p.z));
        p.add(new Vector3(ort.x,ort.y,ort.z));
        assert(p.distanceTo(new Vector3().fromBufferAttribute(position,i))<1e-6);
        assert.equal(uv.getX(i),g.attributes.uv.getX(i));
        assert.equal(uv.getY(i),g.attributes.uv.getY(i));
      }
      assert.equal(Math.ceil(radius*1000)/1000,plan.schnittM[form]);
      teil.dispose();
    }
    const basis=scene.getObjectByName('farn_1') as Mesh<BufferGeometry,MeshStandardMaterial>;
    const stoff=saumstoff(basis.material,atlas,{value:0});
    const s={...ShaderLib.standard,uniforms:{}} as Parameters<typeof stoff.onBeforeCompile>[0];
    stoff.onBeforeCompile(s,{} as WebGLRenderer);
    assert.equal(s.uniforms.uHorste.value,atlas.textur);
    assert(stoff.alphaToCoverage && stoff.alphaTest>0);
    assert(s.fragmentShader.includes('texture2D(uHorste,vMapUv)') && s.fragmentShader.includes('texture2D(map,vMapUv)'));
    stoff.dispose();
  } finally {
    Reflect.deleteProperty(globalThis,'self');
    Reflect.deleteProperty(globalThis,'createImageBitmap');
  }
});

test('Nahnetz der Sträucher und Nessel · Einzelblatt einschließlich Stiel bei beiden Grenzmaßen',async()=>{
  const paket=(await io.read(pfad)).getRoot();
  for(const [form,anzahl] of [['strauch1',39],['strauch4',114],['nessel',38]] as const) {
    const [g]=paket.listNodes().find(n=>n.getName()===form+'_0')!.getMesh()!.listPrimitives();
    const pos=g.getAttribute('POSITION')!, uv=g.getAttribute('TEXCOORD_0')!, idx=g.getIndices()!.getArray()!;
    const insel=Array.from({length:pos.getCount()},(_,i)=>new Set([i]));
    for(let i=0;i<idx.length;i+=3) for(let j=1;j<=2;j++) {
      const a=insel[idx[i]], b=insel[idx[i+j]];
      if(a!==b) for(const k of b) { a.add(k); insel[k]=a; }
    }
    const [min,max]=form==='nessel'?daten.blatt3.nesselM:daten.blatt3.strauchM;
    const holz=new Set<string>(), blaetter:Vector3[][]=[];
    for(const teil of new Set(insel)) {
      const [i]=teil,[u,v]=uv.getElement(i,[0,0]);
      const punkte=[...teil].map(j=>new Vector3().fromArray(pos.getElement(j,[])));
      if(form==='strauch4'?u*4-1>.73:v*4>(form==='nessel'?.95:.92)) {
        for(const p of punkte) holz.add(p.toArray().join(','));
      } else blaetter.push(punkte);
    }
    assert.equal(blaetter.length,anzahl);
    for(const punkte of blaetter) {
      assert(punkte.some(p=>holz.has(p.toArray().join(','))),form+' ohne Kontakt zum Trieb');
      let l=0;
      for(const a of punkte) for(const b of punkte) l=Math.max(l,a.distanceTo(b));
      assert(l*.8>=min && l*1.25<=max,form+' '+l);
    }
  }
});

function pruefeTriebe(g:BufferGeometry,variante:number) {
  const neu=wildlaub(g,variante);
  assert.notEqual(g,neu);
  assert.equal(wildlaub(g,variante),neu);
  const {color,position:p,uv}=g.attributes, ziel=neu.attributes.uv;
  const kante=Math.hypot(...daten.blatt3.referenzPx);
  let zahl=0;
  for(let i=0;i<g.index!.count;i+=3) for(let j=0;j<3;j++) {
    const a=g.index!.getX(i+j),b=g.index!.getX(i+(j+1)%3);
    if(color.getW(a)<.5) {
      assert.equal(ziel.getX(a),uv.getX(a)); assert.equal(ziel.getY(a),uv.getY(a));
      continue;
    }
    assert.equal(Math.floor(ziel.getX(a)*4),Math.floor(uv.getX(a)*4));
    assert.equal(Math.floor(ziel.getY(a)*4),Math.floor(uv.getY(a)*4));
    if(uv.getX(a)!==uv.getX(b) && uv.getY(a)!==uv.getY(b)) continue;
    const meter=Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
    const pixel=2048*Math.hypot(ziel.getX(a)-ziel.getX(b),ziel.getY(a)-ziel.getY(b));
    const l=meter*kante/pixel;
    assert(l*.8>=.04 && l*1.25<=.09,variante+' '+l);
    zahl++;
  }
  assert(zahl>300);
}

test('Baum-GLB im Spiel-Lader und Blattmaß am Atlas der Jungbuchen und Jungbirken', async()=>{
  // Freistehende Blattsilhouette mit dem Alpha-Test der Triebkarte (0,30).
  const alpha=await sharp('public/material/laub-bueschel.webp').extractChannel(3).raw().toBuffer();
  const blatt=new Set([1597*2048+1313]);
  for(const i of blatt) for(const d of [-2049,-2048,-2047,-1,1,2047,2048,2049])
    if(alpha[i+d]>.3*255) blatt.add(i+d);
  assert.equal(blatt.size,133);
  let px=0;
  for(const i of blatt) for(const j of blatt) px=Math.max(px,Math.hypot(i%2048-j%2048,(i>>11)-(j>>11)));
  assert.equal(px,Math.hypot(...daten.blatt3.referenzPx));
  const lader=new GLTFLoader();
  wildlader(lader);
  for(const form of Object.keys(baumgruppen) as Baumform[]) for(const stufe of stufen) {
    const baum=baumdatei(form,stufe);
    if(baum.impostor) continue;
    const glb=readFileSync('public/props/'+baum.datei+'.glb');
    const {scene}=await lader.parseAsync(new Uint8Array(glb).buffer,'');
    const netz=scene.children[0];
    assert(netz instanceof Mesh && netz.geometry.index.count>0);
    if(form==='jungbuche'||form==='jungmoorbirke') pruefeTriebe(netz.geometry,baum.variante);
  }
});

test('D1724 · alle Karten im ausgelieferten Netz haben auf beiden Achsen gleich viele Pixel je Meter',async()=>{
  assert(statSync(pfad).size<=6_000_000);
  const paket=(await io.read(pfad)).getRoot();
  assert.equal(paket.listMeshes().length,24);
  assert.equal(paket.listTextures().length,1);
  let karten=0;
  for(const form of formen) for(const [index,stufe] of stufen.entries()) {
    const netz=paket.listNodes().find(n=>n.getName()===form+'_'+index)!;
    assert.deepEqual(netz.getScale(),[1,1,1]);
    const [g]=netz.getMesh()!.listPrimitives();
    assert.equal(g.getIndices()!.getCount()/3,dreieckeJeNetz(form,stufe));
    assert(g.getMaterial()!.getBaseColorTexture() && g.getMaterial()!.getAlphaMode()==='MASK');
    const pos=g.getAttribute('POSITION')!, uv=g.getAttribute('TEXCOORD_0')!;
    assert.equal(pos.getCount(),g.getAttribute('NORMAL')!.getCount());
    assert(Math.abs(pos.getMin([])[1])<1e-5);
    if(form!=='stamm' && form!=='aeste') assert(Math.abs(pos.getMax([])[1]-daten.scan[form][0])<1e-5);
    const zahl=index===0?(form==='tanne'?15:0):index===1?6:3;
    for(let i=pos.getCount()-4*zahl;i<pos.getCount();i+=4) {
      const meter=(j:number)=>new Vector3().fromArray(pos.getElement(i+j,[])).distanceTo(new Vector3().fromArray(pos.getElement(i,[])));
      const pixel=(j:number)=>Math.hypot(...uv.getElement(i+j,[]).map((w,k)=>w-uv.getElement(i,[])[k]));
      assert(Math.abs(pixel(1)/meter(1)-pixel(2)/meter(2))<1e-5,form);
      karten++;
    }
  }
  assert.equal(karten,87);
});

test('Instanzmaß und Stammradius bleiben vom Nahnetz bis zur Fernansicht erhalten',()=>{
  for(const form of formen) for(const ziel of [.001,1,50]) {
    const p:Wildpflanze={...ort,...scanvorlage(form,ziel),art:'farn'};
    const skala=new Vector3().setFromMatrixScale(scanmatrix(new Object3D(),p));
    assert(skala.distanceTo(new Vector3().setScalar(p.faktor))<1e-9);
    assert(p.faktor>=.8 && p.faktor<=1.25);
  }
  const beispiele=[baumvorlage('weide',5,0),baumvorlage('birke',15,0),baumvorlage('ahorn',7,0),
    baumvorlage('esche',19,0),...[8,25].flatMap(h=>[0,.8].map(t=>baumvorlage('fichte',h,t)))];
  assert.deepEqual(new Set(beispiele.map(p=>p.form)),new Set(Object.keys(baumgruppen)));
  for(const b of beispiele) for(const stufe of stufen) {
    const m=baumdatei(b.form,stufe);
    const c=baumgruppe({form:b.form,stufe,schatten:false,pflanzen:[{...ort,...b,art:'birke'}]});
    const p=c.instanzen[0];
    assert(p.wild && p.skalierung>=.8 && p.skalierung<=1.25);
    assert.equal(c.variante,m.variante);
    assert.equal(b.hoehe,m.hoehe*p.skalierung);
    assert.equal(b.radius,m.bhd!*p.skalierung/2);
    if(stufe==='fern') assert(m.impostor);
  }
});

test('Bruchholz liegt auf drei gescannten Stützpunkten auch bei Quer- und Längsgefälle',()=>{
  const boden=(x:number,z:number)=>.13*x-.09*z;
  for(const form of ['aeste','stamm'] as const) {
    const {x,z,drehung}=ort, y=boden(x,z);
    const neigung=Math.atan(boden(x+Math.cos(drehung),z-Math.sin(drehung))-y);
    const v=scanvorlage(form,4), auflage=holzauflage(form,boden,x,z,drehung,neigung,v.faktor);
    assert(auflage);
    const m=scanmatrix(new Object3D(),{...ort,...v,...auflage,neigung,y,art:'totholz'});
    for(const [u,w] of daten.auflage[form]) {
      const p=new Vector3(u,0,w).applyMatrix4(m);
      assert(Math.abs(p.y-boden(p.x,p.z))<1e-8);
    }
  }
});

test('Alle Arten über drei Entfernungsringe, auch bei vollem Budget bleibt der Bestand erhalten',()=>{
  const gruppe:Wildpflanze[]=[];
  for(const x of [3,20,45]) {
    for(const form of formen) gruppe.push({...ort,x,art:'farn',...scanvorlage(form,1)});
    for(const form of Object.keys(baumgruppen) as Baumform[]) {
      const b=baumdatei(form,'nah');
      for(let j=0;j<20;j++) gruppe.push({...ort,x:x+j*.05,art:'birke',form,faktor:1,hoehe:b.hoehe,radius:b.bhd!/2});
    }
  }
  const hier=wildsicht(gruppe)(0,0);
  assert(hier.aufrufe<=35 && hier.dreiecke<=614000 && !hier.ausgelassen);
  assert.equal(hier.gruppen.reduce((s,g)=>s+g.pflanzen.length,0),gruppe.filter(p=>p.x!==45||!['nessel','farn','keimling'].includes(p.form)).length);
});
