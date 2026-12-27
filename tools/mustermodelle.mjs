/** D1635 · Nur die lokal freigegebenen Teile für Halle 1684. Aufruf im Projektstamm. */
import { mkdir, writeFile } from 'node:fs/promises';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, flatten, join, mergeDocuments, prune, simplify, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const paket = new Document(), szene = paket.createScene('Werkstatt');
const protokoll = new Logger(Logger.Verbosity.ERROR);
paket.setLogger(protokoll);
await MeshoptSimplifier.ready;

// Sauberes Tor auf die lichte Breite bringen. Die Schienen behalten ihren
// Querschnitt. Den ebenen Panzer ersetzen profilierte Lamellen im Spiel.
function tor(p) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices();
  const neu = [], kasten = new Set(), fuss = new Set();
  for(let i=0; i<idx.getCount(); i+=3) {
    const dreieck = [0,1,2].map(j=>idx.getScalar(i+j));
    const punkte = dreieck.map(j=>pos.getElement(j,[]));
    if(punkte.every(([x,y])=>Math.abs(x)<=.501 && y>=.049) && punkte.some(([,y])=>y>.1)) continue;
    if(punkte.every(([,y])=>y>2.099)) dreieck.forEach(j=>kasten.add(j));
    if(punkte.every(([x,y])=>Math.abs(x)<.501 && y<=.051) &&
      (punkte.every(([x])=>Math.abs(x)<.25) || Math.max(...punkte.map(([x])=>x))-Math.min(...punkte.map(([x])=>x))>.95)) dreieck.forEach(j=>fuss.add(j));
    neu.push(...dreieck);
  }
  idx.setArray(new Uint16Array(neu));
  for (let i=0; i<pos.getCount(); i++) {
    const [x,y,z] = pos.getElement(i,[]);
    const breite = Math.abs(x)>.48 ? x+Math.sign(x)*.76 : x;
    const hoehe = fuss.has(i) ? y+1.23 : y<=2.1 ? y*(2.28/2.1) : y+.18;
    // Der Wickelkasten sitzt innen hinter dem 25-cm-Sturz.
    pos.setElement(i,[breite,hoehe,z-(kasten.has(i) ? .263 : 0)]);
  }
}

// Deckel herausschneiden. Die Falz bleibt, innen folgt die Wand bis zum Wasser.
function oeffneFass(p) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices(), neu = [];
  for(let i=0; i<idx.getCount(); i+=3) {
    const drei = [0,1,2].map(j=>idx.getScalar(i+j));
    if(drei.every(j=>pos.getElement(j,[])[1]>.84) && drei.some(j=>{
      const [x,,z] = pos.getElement(j,[]);
      return Math.hypot(x,z)<.171;
    })) continue;
    neu.push(...drei);
  }
  idx.setArray(new Uint16Array(neu));
}

for(const [id,seite,anteil] of [
  ['rollershutter_door',512,1], ['Barrel_02',768,1], ['Shelf_01',512,1],
  ['industrial_wall_lamp',384,.75], ['wooden_crate_01',512,.65],
  ['plastic_crate_02',384,.65], ['metal_toolbox',512,.46], ['cross_pein_hammer',384,.6],
  ['adjustable_wrench',384,.5], ['handsaw_wood',512,.7], ['modular_metal_gutter',768,.7],
]) {
  const d = await io.read(`.cache/modelle-polyhaven/${id}/${id}.gltf`);
  d.setLogger(protokoll);
  const root = d.getRoot(), rinne = id==='modular_metal_gutter';
  for(const n of root.listNodes()) {
    if(n.getName().includes('graffiti') || (rinne && !['section','outlet','bracing'].some(t=>n.getName()===id+'_'+t))) n.dispose();
    else if(id==='rollershutter_door') tor(n.getMesh().listPrimitives()[0]);
    else if(id==='Barrel_02') oeffneFass(n.getMesh().listPrimitives()[0]);
  }
  // Ohne Transmission und eigene Spekular-Parameter in beiden Renderern.
  for(const ext of root.listExtensionsUsed()) ext.dispose();
  for(const m of root.listMaterials()) {
    m.setEmissiveTexture(null);
    if(m.getName().endsWith('_glass')) m.setEmissiveFactor([1,.47,.12]);
    else m.setEmissiveFactor([0,0,0]);
    const hell = id==='rollershutter_door' || id==='Shelf_01' ? .43 : .86;
    m.setBaseColorFactor([hell,hell*.94,hell*.84,1]);
  }
  await d.transform(prune(),flatten(),...(rinne ? [] : [join()]),weld());
  if(anteil<1) await d.transform(simplify({simplifier:MeshoptSimplifier,ratio:anteil,error:.002}));
  await d.transform(prune());
  d.createExtension(EXTTextureWebP).setRequired(true);
  for(const tex of root.listTextures()) {
    const bild = sharp(tex.getImage()).resize(seite,seite,{fit:'inside'});
    if(tex.getURI().includes('graffiti')) throw Error('Falsche Torfassung');
    if(tex.getURI().includes('_diff')) bild.modulate({saturation:id==='Barrel_02' ? .56 : .52});
    tex.setImage(await bild.webp({quality:79}).toBuffer()).setMimeType('image/webp').setURI('');
  }
  const ziel = mergeDocuments(paket,d);
  for(const gruppe of (rinne ? root.listNodes().map(n=>[n]) : [root.listNodes()])) {
    const name=rinne ? gruppe[0].getName() : id;
    const knoten=paket.createNode(name);
    szene.addChild(knoten);
    const grenzen = new Array(3).fill(0).map(()=>[Infinity,-Infinity]);
    let zahl=0;
    for(const n of gruppe) {
      const m = ziel.get(n);
      m.setName(name+'_Teil');
      knoten.addChild(m);
      if(rinne) m.setTranslation([0,0,0]);
      const a=m.getMatrix();
      for(const p of m.getMesh().listPrimitives()) {
        const pos=p.getAttribute('POSITION');
        zahl+=p.getIndices().getCount()/3;
        for(let i=0;i<pos.getCount();i++){
          const v=pos.getElement(i,[]);
          grenzen.forEach((g,c)=>{
            const wert=v[0]*a[c]+v[1]*a[c+4]+v[2]*a[c+8]+a[c+12];
            g[0]=Math.min(g[0],wert);
            g[1]=Math.max(g[1],wert);
          });
        }
      }
    }
    for(const m of knoten.listChildren()) m.setTranslation(m.getTranslation().map((v,c)=>v-(c===1?grenzen[c][0]:(grenzen[c][0]+grenzen[c][1])/2)));
    console.log(name,zahl,grenzen.map(([a,b])=>(b-a).toFixed(4)).join(' × '));
  }
  for(const s of root.listScenes()) ziel.get(s).dispose();
}
await paket.transform(prune(),dedup(),unpartition());
paket.getRoot().setDefaultScene(szene);
const daten = await io.writeBinary(paket);
if(daten.byteLength>8_000_000) throw Error('Modellbudget überschritten');
await mkdir('public/props/muster',{recursive:true});
await writeFile('public/props/muster/werkstatt.glb',daten);
console.log(daten.byteLength,'Byte');
