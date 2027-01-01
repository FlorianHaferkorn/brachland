/** D1722–D1724 · node tools/wildscans.mjs
 * Die lokalen Poly-Haven-Dateien bleiben unverändert. Nahnetz mit UV und Normalen
 * aus dem Scan, dahinter rechtwinklige Ansichten desselben Exemplars in 2 bzw.
 * 1 Tiefenschicht. Nur die 156856 Nadeldreiecke der Tanne werden schon in der
 * Nähe durch 5 Schichten je Richtung ersetzt. Maße in m, Auflösungen und
 * Dreiecksziele sind Setzungen. Keine Skalierung einzelner Achsen.
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Box3, Vector3, Quaternion, Triangle } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import sharp from 'sharp';

const {blatt3} = JSON.parse(await readFile('content/wildwuchs.json','utf8'));
const arten = [
  // Name, Quelle, glTF-Exemplar, Ziel nahe Dreiecke, Wuchshöhe nach Auftrag
  ['strauch1', 'shrub_01', 0, 1300, 1.90],
  ['strauch4', 'shrub_04', 0, 1150, 1.25],
  ['nessel', 'nettle_plant', 4, 800, 1.10],
  ['farn', 'fern_02', 0, 640],
  ['keimling', 'weed_plant_02', 0, 300],
  ['tanne', 'fir_sapling', 0, 380],
  ['aeste', 'dry_branches_medium_01', 2, 430],
  ['stamm', 'dead_tree_trunk_02', 0, 1480],
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const paket = new Document(), szene = paket.createScene(), puffer = paket.createBuffer();
const karte = paket.createTexture().setMimeType('image/webp');
const stoff = paket.createMaterial().setBaseColorTexture(karte).setDoubleSided(true)
  .setAlphaMode('MASK').setAlphaCutoff(.35).setMetallicFactor(0).setRoughnessFactor(.93);
paket.createExtension(EXTTextureWebP).setRequired(true);
sharp.concurrency(1);
await MeshoptSimplifier.ready;

const kante = 4096, fach = kante / 4;
const atlas = Buffer.alloc(kante*kante*4);
const roh = (n, daten) => sharp(daten, {raw: {width:n, height:n, channels:4}});
const ort = (i, n) => [i % n, Math.floor(i / n)];
function kachel(i, j=0, zahl=1) {
  const [u,v] = ort(i,4), [x,y] = ort(j,zahl), breite = Math.floor(fach/zahl);
  return {x:u*fach+x*breite+4, y:v*fach+y*breite+4, n:breite-8};
}

async function farbe(basis, alpha) {
  const bild = sharp(basis+'_diff_2k.jpg');
  // Die glTF-Ausgabe verweist nur auf RGB-JPG. Der zugehörige 16-Bit-Kanal
  // für die Blattmasken liegt jeweils daneben.
  if (alpha) bild.joinChannel(await sharp(basis+'_alpha_2k.png').greyscale().raw().toBuffer(),
    {raw:{width:2048,height:2048,channels:1}});
  else bild.ensureAlpha();
  const daten = await bild.raw().toBuffer();
  assert.equal(daten.length,2048*2048*4);
  return daten;
}

/** Auflage wie bei stubenpack.mjs. Näherung für den Schwerpunkt durch das
 * Mittel der Scanpunkte. Seine Lotprojektion liegt im Stützdreieck. */
function auflage(punkte, ast) {
  const mitte = punkte.reduce((s,p)=>s.add(p), new Vector3()).divideScalar(punkte.length);
  const stuetze = new ConvexHull().setFromPoints(punkte).faces
    .filter(f=>f.normal.y<-.6).sort((a,b)=>a.normal.y-b.normal.y)
    .find(f=>new Triangle(...[0,1,2].map(i=>f.getEdge(i).head().point))
      .containsPoint(mitte.clone().addScaledVector(f.normal,-f.distanceToPoint(mitte))));
  assert(stuetze);
  const q = new Quaternion().setFromUnitVectors(stuetze.normal,new Vector3(0,-1,0));
  if (ast) q.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2));
  return q;
}

/** Die Wuchshöhe allein würde auch jedes Blatt der kleinen Vorlage 5–8 mal
 * vergrößern. Die UV-Inseln des Holzes sind in jedem der drei Atlanten
 * getrennt. Jedes zusammenhängende Blatt gleichmäßig am Stiel verkleinern,
 * den Ansatz am nächsten Holzpunkt und die Spitze beim Vereinfachen erhalten.
 * Der Durchmesser des Netzes schließt Blattstiel und transparenten Rand ein. */
function blattmass({punkte,index,uv,schutz},name,hoehe) {
  const [min,max]=name==='nessel'?blatt3.nesselM:blatt3.strauchM;
  const inseln=new Map();
  for(let i=0;i<index.length;i+=3) {
    const teile=[...index.subarray(i,i+3)];
    const verbunden=new Set(teile.flatMap(k=>[...(inseln.get(k)??[k])]));
    for(const k of verbunden) inseln.set(k,verbunden);
  }
  const holz=[], blatt=[];
  for(const teil of new Set(inseln.values())) {
    const [i]=teil;
    const stiel=name==='strauch4'?uv[i*2]>.73:uv[i*2+1]>.92 && (name!=='nessel'||uv[i*2]<.45 && uv[i*2+1]>.955);
    if(stiel) holz.push(...teil); else blatt.push([...teil]);
  }
  assert(holz.length>0 && blatt.length>0);
  const wurzel=Math.min(...holz.map(i=>punkte[i].y));
  const mass=hoehe/(Math.max(...holz.map(i=>punkte[i].y))-wurzel);
  for(const teil of blatt) {
    let stamm, fuss, spitze, d=Infinity, laenge=0;
    for(const i of teil) for(const j of holz) {
      const abstand=punkte[i].distanceToSquared(punkte[j]);
      if(abstand<d) { d=abstand; fuss=i; stamm=j; }
    }
    for(const i of teil) for(const j of teil) {
      const l=punkte[i].distanceTo(punkte[j]);
      if(l>laenge) laenge=l;
    }
    spitze=teil.reduce((a,b)=>punkte[a].distanceToSquared(punkte[fuss])>
      punkte[b].distanceToSquared(punkte[fuss])?a:b);
    schutz[fuss]=schutz[spitze]=schutz[stamm]=1;
    // Reserve für die abschließende Normierung der Höhe und die
    // Instanzskala 0,8–1,25. Kleine und große Blätter behalten ihre Abfolge.
    const ziel=min/.8*1.08+(max/1.25-min/.8*1.08)*Math.min(1,laenge*mass/.3);
    const versatz=punkte[fuss].clone();
    for(const i of teil) punkte[i].sub(versatz).multiplyScalar(ziel/(laenge*mass)).add(punkte[stamm]);
  }
  const rahmen=new Box3();
  for(const i of index) rahmen.expandByPoint(punkte[i]);
  assert(Math.abs(rahmen.min.y-wurzel)<1e-6);
  const faktor=hoehe/(rahmen.max.y-rahmen.min.y);
  for(const teil of blatt) {
    let l=0;
    for(const i of teil) for(const j of teil) l=Math.max(l,punkte[i].distanceTo(punkte[j])*faktor);
    assert(l*.8>=min && l*1.25<=max);
  }
  console.log(name,blatt.length,'Blattnetze');
}

async function lese([name,art,nr,,hoehe]) {
  const basis = '.cache/vorlage/scans/'+art+'/'+art;
  const quelle = await io.read(basis+'_2k.gltf');
  const teile = [];
  for (const p of quelle.getRoot().listMeshes()[nr].listPrimitives()) {
    const pos = p.getAttribute('POSITION').getArray();
    // Beide Strauchdateien enthalten mehrere Exemplare in einer Reihe.
    // In einer Lücke trennen und sicherstellen, dass kein Dreieck zerschnitten ist.
    const passt = x=>name==='strauch1' ? x>-.15 : name!=='strauch4' || (x>-.415 && x<-.25);
    const index = Uint32Array.from(p.getIndices().getArray()).filter((i,j,a)=>{
      assert.equal(passt(pos[3*i]),passt(pos[3*a[j-j%3]]));
      return passt(pos[3*i]);
    });
    const punkte = Array.from({length:pos.length/3},(_,i)=>new Vector3().fromArray(pos,3*i));
    const zusatz = name==='tanne' ? (teile.length ? '_twigs' : '_branches') : '';
    const rgb = await farbe('.cache/vorlage/scans/'+art+'/textures/'+art+zusatz, zusatz==='_twigs' || p.getMaterial().getAlphaMode()==='MASK');
    teile.push({punkte,index,rgb,schutz:new Uint8Array(punkte.length),
      uv:p.getAttribute('TEXCOORD_0').getArray(),normal:p.getAttribute('NORMAL').getArray()});
  }
  if(hoehe) blattmass(teile[0],name,hoehe);
  const holz = name==='stamm' || name==='aeste';
  const drehung = holz ? auflage(teile[0].punkte,name==='aeste') : new Quaternion();
  const rahmen = new Box3();
  for (const teil of teile) {
    for (const p of teil.punkte) p.applyQuaternion(drehung);
    for (const i of teil.index) rahmen.expandByPoint(teil.punkte[i]);
  }
  const mass = hoehe ? hoehe/(rahmen.max.y-rahmen.min.y) : 1;
  const fuss = new Vector3(holz ? rahmen.min.x : name==='strauch4' ? -.34 : 0,
    rahmen.min.y, holz ? (rahmen.min.z+rahmen.max.z)/2 : 0);
  for (const t of teile) {
    t.pos = new Float32Array(t.punkte.length*3);
    const n = new Vector3();
    t.punkte.forEach((p,i)=>{
      p.sub(fuss).multiplyScalar(mass).toArray(t.pos,i*3);
      n.fromArray(t.normal,i*3).applyQuaternion(drehung).normalize().toArray(t.normal,i*3);
    });
  }
  const min = rahmen.min.sub(fuss).multiplyScalar(mass).toArray();
  const max = rahmen.max.sub(fuss).multiplyScalar(mass).toArray();
  return {teile,min,max};
}

function netz() {
  return {pos:[], normal:[], uv:[], index:[]};
}

function schreibe(name, {pos,normal,uv,index}) {
  assert(pos.length/3 < 65536 && pos.every(Number.isFinite));
  assert(uv.every(x=>x>=0 && x<=1) && normal.every(Number.isFinite));
  const attr = (typ,daten)=>paket.createAccessor().setBuffer(puffer).setType(typ).setArray(daten);
  const flaeche = paket.createPrimitive().setMaterial(stoff)
    .setIndices(attr('SCALAR',new Uint16Array(index)))
    .setAttribute('POSITION',attr('VEC3',new Float32Array(pos)))
    .setAttribute('NORMAL',attr('VEC3',new Float32Array(normal)))
    .setAttribute('TEXCOORD_0',attr('VEC2',new Float32Array(uv)));
  szene.addChild(paket.createNode(name).setMesh(paket.createMesh(name).addPrimitive(flaeche)));
  return index.length/3;
}

async function nahnetz(ziel, daten, budget, feld, tanne) {
  const {pos,normal,index,uv,rgb} = daten.teile[0];
  const schutz = daten.teile[0].schutz;
  for (const i of index) {
    if (pos[3*i+1]<1e-6 || pos[3*i+1]>=daten.max[1]-1e-6) schutz[i]=1;
  }
  const [wahl] = MeshoptSimplifier.simplifyWithAttributes(index,pos,3,uv,2,[.05,.05],
    schutz,budget*3,1,['Sparse','Permissive','Prune']);
  const {x,y,n} = feld;
  const l = tanne ? Math.ceil(n/3) : n;
  const basis = await roh(2048,rgb).resize(l,l).raw().toBuffer();
  for (let j=0;j<n;j++) for (let i=0;i<n;i++)
    atlas.writeUInt32LE(basis.readUInt32LE(4*(j%l*l+i%l)),4*((y+j)*kante+x+i));
  const neu = new Map();
  for (const i of wahl) {
    if (!neu.has(i)) {
      neu.set(i,neu.size);
      ziel.pos.push(...pos.subarray(3*i,3*i+3));
      ziel.normal.push(...normal.subarray(3*i,3*i+3));
      // Nur die Tannenrinde ist im Original gekachelt.
      const ort = v=>tanne ? (v+1)*l/n : v;
      ziel.uv.push((x+n*ort(uv[i*2]))/kante,(y+n*ort(uv[i*2+1]))/kante);
    }
    ziel.index.push(neu.get(i));
  }

}

/** Orthografische Projektion, die zwei Bildachsen haben denselben Maßstab.
 * Zerlegung nach Tiefe pro Pixel, auch an Grenzen zwischen zwei Schichten. */
function ansicht(ziel,{teile,min,max},[u,v,w],zahl,felder) {
  const n = felder[0].n, b = 2*n;
  const breite = max[u]-min[u], hoehe = max[v]-min[v], tiefe = max[w]-min[w];
  const mass = (b-2)/Math.max(breite,hoehe);
  const x = t=>(t-min[u])*mass+1, y = t=>(t-min[v])*mass+1;
  const z = t=>(t-min[w])/tiefe;
  const farben = felder.map(()=>Buffer.alloc(4*b*b));
  const tiefen = felder.map(()=>new Float32Array(b*b).fill(-1));
  for (const {pos,index,rgb,uv} of teile) {
    for (let j=0;j<index.length;j+=3) {
      const a=index[j], d=index[j+1], e=index[j+2];
      const ax=x(pos[3*a+u]), ay=y(pos[3*a+v]), az=z(pos[3*a+w]);
      const dx=x(pos[3*d+u]), dy=y(pos[3*d+v]), dz=z(pos[3*d+w]);
      const ex=x(pos[3*e+u]), ey=y(pos[3*e+v]), ez=z(pos[3*e+w]);
      const q = (dx-ax)*(ey-ay)-(ex-ax)*(dy-ay);
      if (Math.abs(q)<1e-8) continue;
      const i0=Math.floor(Math.min(ax,dx,ex)), i1=Math.ceil(Math.max(ax,dx,ex));
      const k0=Math.floor(Math.min(ay,dy,ey)), k1=Math.ceil(Math.max(ay,dy,ey));
      for (let k=k0;k<k1;k++) for (let i=i0;i<i1;i++) {
        const s=((i+.5-ax)*(ey-ay)-(k+.5-ay)*(ex-ax))/q;
        const t=((k+.5-ay)*(dx-ax)-(i+.5-ax)*(dy-ay))/q;
        if (s<0 || t<0 || s+t>1) continue;
        const r=1-s-t, h=r*az+s*dz+t*ez;
        const schicht = Math.max(0, Math.min(zahl-1,Math.floor(h*zahl)));
        const ort = k*b+i;
        if (h<=tiefen[schicht][ort]) continue;
        const kanal = m=>Math.floor(2048*(r*uv[2*a+m]+s*uv[2*d+m]+t*uv[2*e+m]))&2047;
        const pixel = 4*(kanal(0)+2048*kanal(1));
        if (rgb[pixel+3]<128) continue;
        tiefen[schicht][ort]=h;
        farben[schicht].writeUInt32LE(rgb.readUInt32LE(pixel),4*ort);
      }
    }
  }
  for (let l=0;l<zahl;l++) {
    const bild=farben[l], feld=felder[l];
    let gewicht=0, summe=0;
    for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
      let r=0,g=0,blau=0,anzahl=0;
      for (let k=0;k<4;k++) {
        const ort=(j*2+(k>>1))*b+i*2+(k&1);
        if (!bild[4*ort+3]) continue;
        r+=bild[4*ort]; g+=bild[4*ort+1]; blau+=bild[4*ort+2];
        summe+=tiefen[l][ort];
        gewicht++; anzahl++;
      }
      if (!anzahl) continue;
      const pixel=4*((feld.y+j)*kante+feld.x+i);
      atlas[pixel]=r/anzahl; atlas[pixel+1]=g/anzahl; atlas[pixel+2]=blau/anzahl;
      atlas[pixel+3]=Math.round(255*anzahl/4);
    }
    assert(gewicht>0);
    const start=ziel.pos.length/3, p=[0,0,0], norm=[0,0,0];
    norm[w]=1;
    p[w]=min[w]+tiefe*summe/gewicht;
    for (let j=0;j<=1;j++) for (let i=0;i<=1;i++) {
      p[u]=i ? max[u] : min[u];
      p[v]=j ? max[v] : min[v];
      ziel.pos.push(...p);
      ziel.normal.push(...norm);
      ziel.uv.push((feld.x+x(p[u])/2)/kante,(feld.y+y(p[v])/2)/kante);
    }
    const ecken = w===2 ? [0,1,2,2,1,3] : [0,2,1,2,3,1];
    ziel.index.push(...ecken.map(i=>start+i));
    const a=2*start, uv=ziel.uv;
    assert(Math.abs((uv[a+2]-uv[a])/breite-(uv[a+5]-uv[a+1])/hoehe)<1e-10);
  }
}

for (const [i,art] of arten.entries()) {
  const [name,,,budget] = art, daten=await lese(art), tanne=name==='tanne';
  const nah=netz(), mittel=netz(), fern=netz();
  await nahnetz(nah,daten,budget,kachel(i,0,tanne?4:1),tanne);
  for (const [r,achsen] of [[0,1,2],[2,1,0],[0,2,1]].entries()) {
    const felder=(k,zahl,ab,n)=>Array.from({length:zahl},(_,j)=>kachel(k,ab+r*zahl+j,n));
    if (tanne) ansicht(nah,{...daten,teile:daten.teile.slice(1)},achsen,5,felder(i,5,1,4));
    ansicht(mittel,daten,achsen,2,felder(8+i,2,0,3));
    ansicht(fern,daten,achsen,1,felder(8+i,1,6,3));
  }
  const zahlen=[nah,mittel,fern].map((netz,l)=>schreibe(name+'_'+l,netz));
  const masse=daten.max.map((x,j)=>+(x-daten.min[j]).toFixed(6));
  console.log(name,zahlen,'Dreiecke, m',masse);
  assert(zahlen[0]<=1500 && zahlen[1]===12 && zahlen[2]===6);
}

// RGB bis vier Pixel unter den Rand ziehen. Alpha 1/255 statt 0 verhindert,
// dass WebP diese Farbe vor dem Filtern in den Mip-Stufen verwirft.
for (let schritt=0;schritt<4;schritt++) {
  for (let i=4*kante;i<atlas.length-4*kante;i+=4) {
    if (atlas[i+3]) continue;
    for (const delta of [4,-4,4*kante,-4*kante]) {
      const j=i+delta;
      if (atlas[j+3] <= (schritt ? 1 : 64)) continue;
      atlas.writeUInt32LE(atlas.readUInt32LE(j),i);
      atlas[i+3]=1;
      break;
    }
  }
  if (schritt<3) for (let i=3;i<atlas.length;i+=4) if (atlas[i]===1) atlas[i]=2;
}
karte.setImage(await roh(kante,atlas).webp({quality:87}).toBuffer());
const daten=await io.writeBinary(paket);
assert(daten.byteLength<6000000);
const geladen=(await io.readBinary(daten)).getRoot();
assert.equal(geladen.listMeshes().length,24);
assert.equal(geladen.listTextures().length,1);
await writeFile('public/wildwuchs-blatt.glb',daten);
console.log('public/wildwuchs-blatt.glb',daten.byteLength,'Byte');
