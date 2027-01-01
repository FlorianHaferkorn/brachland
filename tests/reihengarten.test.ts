import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Hausrand, Reihenblatt, Vorlagerand, Hausvorlage } from '../src/data/schema.js';
import { strauchHoehe, STRAUCH_BEGINN } from '../src/world/straucharten.js';
import { hauslage, pruefeHausdaten, stufenanteil } from '../src/world/hauslage.js';
import { hausanschluss } from '../src/world/hausanschluss.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { baueHoehenfeld, hoeheAufFlaeche } from '../src/world/lod.js';
import { entpackeWelt, fahrbahnbreite } from '../src/world/osm.js';
import { baueWegabstand, abstandZumRing } from '../src/world/hausplanum.js';
import { hausabstand, pfadabstand } from '../src/world/haussaumplan.js';
import { tageslicht } from '../src/world/tageslicht.js';
import { himmelsanteil, ladeReihengarten, feldanteil, ladeVorlagerand } from '../src/world/reihengarten.js';
import { krautMaterial } from '../src/scenes/Hofkraut.js';
import { SPIELER_RADIUS, baueKollision } from '../src/spieler/kollision.js';

function vorbereiten(t:TestContext) {
  const ordner=process.env.REIHENPROBE ?? 'public/hausbau';
  const roh = JSON.parse(readFileSync(ordner+'/reihe-1018.json','utf8'));
  const b = Reihenblatt.parse(roh);
  const stufen = ['nah','mittel','fern'].map(art=>{
    const d = readFileSync(ordner+'/reihe-1018-r8-'+art+'.glb');
    return JSON.parse(d.toString('utf8',20,20+d.readUInt32LE(12))).scenes[0].extras;
  });
  const {teile} = pruefeHausdaten(roh,stufen);
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
  const feld = baueHoehenfeld(welt);
  feld.feldwegrelief = baueFeldwegrelief(welt,feld);
  const [s,w,n,o] = welt.bbox, ring = welt.gebaeude[1018].punkte;
  const meter = ([lat,lon]:readonly number[]):[number,number]=>[
    ((lon-w)/(o-w)-.5)*feld.breiteMeter,((n-lat)/(n-s)-.5)*feld.tiefeMeter];
  const r = ring.map(meter);
  const weg = baueWegabstand(welt.wege.map(w=>({punkte:w.punkte.map(meter),halb:fahrbahnbreite(w)/2})));
  const mitte:[number,number] = [(r[0][0]+r[2][0])/2,(r[0][1]+r[2][1])/2];
  const y = feld.hausplanum?.platz(ring)?.y ?? hoeheAufFlaeche(feld,...mitte);
  const l = hauslage(b,mitte,Math.atan2(r[0][0]-r[3][0],r[3][1]-r[0][1]),r[3],y,teile,true);
  // Nur den Transport durch einen Dateizugriff ersetzen.
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  t.mock.method(lader,'loadAsync',async (url:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public'+url)).buffer,''));
  if (!('self' in globalThis)) {
    Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
    t.after(()=>{Reflect.deleteProperty(globalThis,'self');});
  }
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({src:_url,width:2048,height:512}));
  });
  return {b,welt,feld,weg,meter,l,lader};
}

test('Reihengarten · echte Kronen, Weg, Giebel und Fuß auf dem angeschlossenen Gelände',async t=>{
  const {b,welt,feld,weg,meter,l,lader}=vorbereiten(t);
  const garten=await ladeReihengarten(lader);
  garten.staemme(l);
  const boden=hausanschluss(welt,feld,[l]);
  const k=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false,[],new Map([[1018,l.koerper]]));
  const grenzen=new Map<THREE.Material,THREE.Vector2>();
  const bau=garten.baue(l,boden,{value:0},true,(m,grenze)=>grenzen.set(m,grenze),krautMaterial);
  t.after(()=>{bau.entsorge();garten.entsorge();});
  const m=new THREE.Matrix4(), p=new THREE.Vector3();
  const buesche:THREE.Box3[]=[];
  let dreiecke=0, aufrufe=0, baeume=0;
  const [heldU,heldV]=l.lokal(1335,-233);
  const anlieger=[1017,1018,1019].map(n=>welt.gebaeude[n].punkte.map(meter));
  for (const n of bau.gruppe.children) {
    assert(n instanceof THREE.InstancedMesh);
    const g:THREE.BufferGeometry=n.geometry, a=g.getAttribute('position');
    const wind=g.getAttribute('aWind');
    dreiecke+=n.count*(g.index?.count ?? a.count)/3;
    if(n.visible) aufrufe+=1+Number(n.castShadow);
    else assert.equal(n.count,0);
    assert(grenzen.has(n.material));
    if(n.castShadow) assert(n.customDepthMaterial && grenzen.has(n.customDepthMaterial));
    for(let i=0;i<n.count;i++) {
      n.getMatrixAt(i,m);
      const [x,y,z]=p.setFromMatrixPosition(m).toArray();
      const [u,v]=l.lokal(x,z);
      const h=hoeheAufFlaeche(boden,x,z);
      if (n.name==='bodenefeu') {
        let luft=Infinity;
        for(let j=0;j<a.count;j++) {
          p.fromBufferAttribute(a,j).applyMatrix4(m);
          luft=Math.min(luft,p.y-hoeheAufFlaeche(boden,p.x,p.z));
        }
        assert(Math.abs(luft)<.001,'Efeu und Streu berühren den Boden');
      } else if(n.name==='brennnessel') {
        assert(Math.abs(y-h+.03)<.001);
        const box=new THREE.Box3();
        for(let j=0;j<a.count;j++) {
          p.fromBufferAttribute(a,j).applyMatrix4(m);
          box.expandByPoint(p);
          const [u,v]=l.lokal(p.x,p.z);
          assert(hausabstand(b,u,v)>0 && pfadabstand(b,u,v)>=b.spiel.umfeld.pfadM/2);
        }
        assert(box.min.y<h && box.max.y-h<=.901 && box.max.y-h>=.599);
      } else if(n.name!=='hartriegel') assert(Math.abs(y-h)<.001);
      assert(weg(x,z)>0,n.name+' Weg '+u+' '+v);
      assert(hausabstand(b,u,v)<15);
      assert(anlieger.every(ring=>abstandZumRing(x,z,ring)>0));
      assert(pfadabstand(b,u,v)>=b.spiel.umfeld.pfadM/2,n.name+' Pfad '+u+' '+v);
      if (n.name==='birke' || n.name==='buche') {
        for (let j=0;j<a.count;j++) {
          p.fromBufferAttribute(a,j).applyMatrix4(m);
          if(p.y-l.y>b.traufe+b.geschoss/2) continue;
          const [u,v]=l.lokal(p.x,p.z);
          const windrand=.55*Math.hypot(1,.5)*wind.getX(j);
          assert(hausabstand(b,u,v)>b.ueberstand+windrand,'Baumkrone ragt ins Dach');
        }
        if(n.name==='birke') {
          assert(u<0 || u>b.laenge || v< -b.breite/2);
          const mass=new THREE.Vector3().setFromMatrixScale(m);
          const bhd=.342*mass.x;
          assert(bhd>=.12 && bhd<=.25);
        }
        baeume++;
        assert.notDeepEqual(k.schiebeRaus(x,z,h),[x,z]);
        g.computeBoundingBox();
        assert(g.boundingBox!.min.y<0 && g.boundingBox!.max.y>b.traufe);
        continue;
      }
      if(n.name!=='hartriegel') continue;
      const krone=new THREE.Box3();
      for(let j=0;j<a.count;j++) {
        p.fromBufferAttribute(a,j).applyMatrix4(m);
        if(!wind.getX(j)) assert(p.y<=hoeheAufFlaeche(boden,p.x,p.z)+.001);
        const [u,v]=l.lokal(p.x,p.z);
        assert(pfadabstand(b,u,v)>=b.spiel.umfeld.pfadM/2,n.name+' Pfad '+u+' '+v);
        assert(Math.hypot(u-heldU,v-heldV)>SPIELER_RADIUS);
        krone.expandByPoint(p.set(u,p.y-l.y,v));
      }
      buesche.push(krone);
    }
    t.diagnostic(n.name+' '+n.count+' Instanzen, '+n.count*(g.index?.count ?? a.count)/3+' Dreiecke');
  }
  assert(baeume>0 && buesche.length>0);
  assert(dreiecke<=120000 && aufrufe<=8);
  t.diagnostic(dreiecke+' Dreiecke, '+aufrufe+' Aufrufe einschließlich Schatten');
  for(const achse of [b.raster[0],b.raster[2]]) {
    const beet=buesche.filter(k=>k.min.x<achse && k.max.x>achse);
    assert(beet.length>=3);
    assert(beet.some(k=>k.max.y>b.fenster.bruestung));
    assert(beet.some(k=>k.max.y<b.fenster.bruestung));
  }
  for(let v=b.breite/2;v<14;v+=.1) {
    const p=l.welt(b.tuer.x-pfadabstand(b,b.tuer.x,v),v);
    assert.deepEqual(k.schiebeRaus(...p,l.y),p);
  }
  const farne=garten.farne(l,boden);
  t.diagnostic('Farnplätze '+farne.length);
  assert(farne.length>0);
  for (const {position:[x,y,z]} of farne) {
    assert.equal(y,hoeheAufFlaeche(boden,x,z));
    assert(weg(x,z)>0 && anlieger.every(ring=>abstandZumRing(x,z,ring)>0));
    assert(pfadabstand(b,...l.lokal(x,z))>b.spiel.umfeld.pfadM/2);
  }
  const [x0,z0]=l.welt(0,0),[x1,z1]=l.welt(0,1);
  const aussen=new THREE.Vector3(x1-x0,0,z1-z0);
  const einfall=(zeit:number)=>aussen.dot(new THREE.Vector3(...tageslicht(zeit,0,a=>a).sonnenstand).normalize());
  t.diagnostic('Kosinus zur Front bei .4 / .6 '+einfall(.4)+' / '+einfall(.6));
  assert(einfall(.4)<0 && einfall(.6)>0);
  const gruppe=bau.gruppe;
  const baum=(name:string)=>gruppe.getObjectByName(name) as THREE.InstancedMesh;
  assert(baum('brennnessel').count>0);
  const karten=baum('horste').geometry.getAttribute('ausschnitt');
  let brombeeren=0;
  for(let i=0;i<karten.count;i++) if (karten.getX(i)<0) {
    assert(karten.getX(i)<-.5 && karten.getX(i)+karten.getZ(i)>-1);
    assert.equal(karten.getY(i),.5);
    assert(Math.abs(karten.getW(i)-.5*.484/.8)<.0001);
    brombeeren++;
  }
  assert(brombeeren>0);
  t.diagnostic('Brombeeren '+brombeeren);
  for(const art of ['birke','buche']) {
    garten.sicht(0,b.spiel.stufenM,{x:l.mx,y:l.y,z:l.mz});
    const n=baum(art), fern=baum(art+'-fern'), anzahl=n.count;
    assert.equal(fern.geometry.index!.count,6);
    const orte:THREE.Vector3[]=[];
    for (let i=0;i<anzahl;i++) {
      n.getMatrixAt(i,m);
      orte.push(new THREE.Vector3().setFromMatrixPosition(m));
    }
    const werfer=()=>{
      const vorher=n.count;
      Reflect.apply(n.onBeforeShadow,n,[]);
      assert.equal(n.count,anzahl);
      assert(n.geometry.drawRange.count>0 && n.geometry.drawRange.count<n.geometry.index!.count/2);
      const zahl=n.geometry.drawRange.count/3;
      Reflect.apply(n.onAfterShadow,n,[]);
      assert.equal(n.count,vorher);
      assert.equal(n.geometry.drawRange.count,Infinity);
      return zahl;
    };
    t.diagnostic(art+' Schatten '+werfer()+' Dreiecke pro Baum');
    for (const abstand of [0,20,22,25,60,10]) {
      const kamera:THREE.Vector3=orte[0].clone();
      kamera.x+=abstand;
      garten.sicht(Math.hypot(kamera.x-l.mx,kamera.z-l.mz),b.spiel.stufenM,kamera);
      const wieViele=(grenze:number,nah:boolean):number=>orte.filter(p=>nah ? p.distanceTo(kamera)<grenze : p.distanceTo(kamera)>grenze).length;
      assert.equal(n.count,wieViele(25,true));
      assert.equal(fern.count,wieViele(20,false));
      assert.equal(fern.visible,fern.count>0);
      werfer();
    }
  }
  // .4 beleuchtet die Rückseite. Am Nachmittag prüfen wir die
  // geometrisch möglichen Strahlen nur bis zu den Gartenbäumen.
  // Ohne Wind, volle Kartenrechtecke und ohne Haus- oder Fremdschatten.
  const baeumeImLicht=[baum('birke'),baum('buche')];
  for (const n of baeumeImLicht) Reflect.apply(n.onBeforeShadow,n,[]);
  const sonne=new THREE.Vector3(...tageslicht(.6,0,a=>a).sonnenstand).normalize();
  const strahl=new THREE.Raycaster(), raster=32;
  let frei=0;
  for(let i=0;i<raster;i++) for(let j=0;j<raster;j++) {
    const [x,z]=l.welt((i+.5)*b.laenge/raster,b.breite/2);
    strahl.set(p.set(x,l.y+(j+.5)*b.traufe/raster,z),sonne);
    if (!strahl.intersectObjects(baeumeImLicht,false).length) frei++;
  }
  for (const n of baeumeImLicht) Reflect.apply(n.onAfterShadow,n,[]);
  t.diagnostic('Freie Strahlen zu .6 gegen den Garten allein '+frei+'/'+raster**2);
  assert(frei>=raster**2/3);
  for(const [d,anteil] of [[15,0],[25,0],[100,0],[120,.5],[140,1]]) {
    garten.sicht(d,b.spiel.stufenM);
    assert.equal(bau.gruppe.visible,d<140);
    for (const [m,v] of grenzen) {
      if(m===baum('brennnessel').material || m===baum('bodenefeu').material) {
        assert.equal(v.x,Math.min(1,stufenanteil(d,b.spiel.stufenM)));
        assert.equal(baum('brennnessel').visible,d<25);
        assert.equal(baum('bodenefeu').visible,d<25);
      } else assert.equal(v.x,anteil);
    }
  }
});

test('Siedlungsrand · Originalnetze und Tritte an den übernommenen Standorten',async t=>{
  const {b,welt,feld,weg,l,lader}=vorbereiten(t);
  const vorlage=Vorlagerand.parse(JSON.parse(readFileSync('content/hausblaetter/zuschnitte/vorlagerand-1018.json','utf8')));
  const daten=readFileSync('public/hausbau/vorlage-blueten.glb');
  const kopf=JSON.parse(daten.toString('utf8',20,20+daten.readUInt32LE(12)));
  for(const name of ['EXT_meshopt_compression','KHR_mesh_quantization'])
    assert(kopf.extensionsRequired.includes(name));
  const stoffwerte=Hausvorlage.parse(JSON.parse(readFileSync('content/hausblaetter/zuschnitte/vorlage-1018.json','utf8')));
  const garten=await ladeVorlagerand(lader,b.spiel.gebaeude,stoffwerte.rand);
  const waende=l.koerper.length;
  garten.staemme(l,welt,feld);
  const boden=hausanschluss(welt,feld,[l]);
  const bau=garten.baue(l,boden,{value:0},true,()=>{},krautMaterial);
  t.after(()=>{bau.entsorge();garten.entsorge();});
  const [x,z]=l.welt(2.35,25.5);
  const kamera=new THREE.Vector3(x,l.y+1.58,z);
  garten.sicht(25.5,b.spiel.stufenM,kamera);
  const m=new THREE.Matrix4(), p=new THREE.Vector3();
  const anzahl=new Map<string,number>(), dreiecke=new Map<string,number>();
  const gruppen=bau.gruppe.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh);
  const bewegung=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false,[],new Map([[1018,l.koerper]]));
  const orte=vorlage.orte;
  orte.gruen=orte.weiss=vorlage.horste.map(([u,v,w])=>[u,v,0,w,1]);
  // Auf demselben 32-Bit-Raster wie die GPU vergleichen, einschließlich
  // Mehrfachbelegung. Abweichungen bei Winkel und Maß fallen getrennt auf.
  const key=(x:number,z:number)=>Math.fround(x)+'/'+Math.fround(z);
  const unbenutzt=new Map(Object.entries(orte).map(([art,orte])=>[
    art,new Map(orte.map(ort=>[key(...l.welt(ort[0],ort[1])),ort])),
  ]));
  const luft=new Map<string,number>();
  const bestand=new Map<string,{anzahl:number;frei:number;dreiecke:number}>();
  let aufWegen=0,aufGrundriss=0;
  for(const n of gruppen) {
    const art=n.name, k=art.split(/[-_0-9]/)[0], g=n.geometry;
    const erwartet=unbenutzt.get(art)!;
    const zeile=bestand.get(art)??{anzahl:orte[art].length,frei:0,dreiecke:(g.index?.count??g.getAttribute('position').count)/3};
    zeile.frei+=n.instanceMatrix.count;
    bestand.set(art,zeile);
    anzahl.set(k,(anzahl.get(k)??0)+n.instanceMatrix.count);
    dreiecke.set(k,(dreiecke.get(k)??0)+n.count*(g.index?.count??g.getAttribute('position').count)/3);
    for(let i=0;i<n.instanceMatrix.count;i++) {
      n.getMatrixAt(i,m);
      const [x,y,z]=p.setFromMatrixPosition(m).toArray();
      const ort=erwartet.get(key(x,z));
      assert(ort,art+' am falschen Ort');
      erwartet.delete(key(x,z));
      const [u,v,h,w,faktor]=ort;
      const mass=faktor*(k==='strauch'?strauchHoehe(STRAUCH_BEGINN+Number(art.at(-1))):1);
      const [sx,sz]=l.welt(u,v);
      assert(weg(sx,sz)>0);
      if(k==='strauch') assert(y<=hoeheAufFlaeche(boden,sx,sz)+.00001);
      else assert(Math.abs(y-hoeheAufFlaeche(boden,sx,sz)-h)<.00001);
      assert(Math.abs(p.setFromMatrixScale(m).x-mass)<.00001);
      assert(Math.abs(m.elements[0]-mass*Math.cos(w+l.drehung))<.00001);
      assert(Math.abs(m.elements[2]+mass*Math.sin(w+l.drehung))<.00001);
      if(k==='baum') assert.notDeepEqual(bewegung.schiebeRaus(x,z,y),[x,z]);
      const a=g.getAttribute('position');
      let abstand=Infinity;
      for(let j=0;j<a.count && abstand>.0001;j++) {
        p.fromBufferAttribute(a,j).applyMatrix4(m);
        abstand=Math.min(abstand,p.y-hoeheAufFlaeche(boden,p.x,p.z));
      }
      if(abstand>.0001 && art!=='weiss') luft.set(art,Math.max(luft.get(art)??0,abstand));
    }
  }
  assert.deepEqual(Object.fromEntries(luft),{});
  for(const stellen of unbenutzt.values()) for(const [u,v] of stellen.values()) {
    const p=l.welt(u,v);
    if((feld.hausplanum?.wandabstand(...p)??Infinity)===0) aufGrundriss++;
    else if(weg(...p)===0) aufWegen++;
    else assert.fail('Freier Standort fehlt '+u+'/'+v);
  }
  t.diagnostic('Ausschluss '+aufGrundriss+' Grundriss, '+aufWegen+' Weg');
  t.diagnostic(JSON.stringify(Object.fromEntries(bestand)));
  const gruen=gruppen.filter(n=>n.name==='gruen'), weiss=gruppen.filter(n=>n.name==='weiss');
  assert.deepEqual(gruen.map(n=>n.instanceMatrix.array),weiss.map(n=>n.instanceMatrix.array),'Körbchen müssen auf ihren Stängeln sitzen');
  assert.equal(anzahl.get('baum'),36);
  assert.equal(anzahl.get('strauch'),198);
  assert.equal(anzahl.get('farn'),92);
  assert.equal(anzahl.get('totholz'),9);
  for(const platte of vorlage.platten) {
    const x=platte.reduce((summe,[u])=>summe+u,0)/platte.length;
    const z=platte.reduce((summe,[,v])=>summe-v,0)/platte.length;
    const stand=l.welt(x,z);
    assert.deepEqual(bewegung.schiebeRaus(...stand,hoeheAufFlaeche(boden,...stand)),stand);
  }
  assert.equal(anzahl.get('baum'),l.koerper.length-waende);
  assert.equal(anzahl.get('gruen'),13);
  assert.equal(anzahl.get('weiss'),13);
  assert.equal((dreiecke.get('gruen')??0)+(dreiecke.get('weiss')??0),78156);
  assert.equal(bau.platten.index!.count/3,384);
  t.diagnostic(JSON.stringify({instanzen:Object.fromEntries(anzahl),dreiecke:Object.fromEntries(dreiecke)}));
  const nah=gruppen.reduce((s,n)=>s+n.count,0);
  garten.sicht(90,b.spiel.stufenM,new THREE.Vector3(l.mx+90,l.y,l.mz));
  const fern=gruppen.reduce((s,n)=>s+n.count,0);
  assert(fern<nah/2);
});

test('Vorlagenlaub · Himmelsraster trifft seine Stützstellen und füllt das Haus auf',()=>{
  const {himmel}=Vorlagerand.parse(JSON.parse(readFileSync('content/hausblaetter/zuschnitte/vorlagerand-1018.json','utf8')));
  const [u0,v0]=himmel.von, s=himmel.schrittM;
  for(const [k,j,i] of [[0,0,0],[2,5,9],[6,27,28]]) {
    const wert=himmel.prozent[(k*himmel.zeilen+j)*himmel.spalten+i]/100;
    assert(Math.abs(himmelsanteil(himmel,u0+i*s,v0+j*s,himmel.hoehenM[k])-wert)<1e-9);
  }
  // Außerhalb zählt der Rand, zwischen zwei Punkten das Mittel.
  assert.equal(himmelsanteil(himmel,-99,-99,-1),himmel.prozent[0]/100);
  assert(Math.abs(himmelsanteil(himmel,u0+s/2,v0,.06)-(himmel.prozent[0]+himmel.prozent[1])/200)<1e-9);
  // Im Haus maß der Strahl 0. Ein Strauch an der Wand darf davon nichts abbekommen.
  assert(himmelsanteil(himmel,3,0,.9)>.05);
});

test('Vorlagenlaub · gleiche Standorte, eigene Stoffe, alle Shaderstellen vorhanden',async t=>{
  const {b,welt,feld,l,lader}=vorbereiten(t);
  const rand=Hausvorlage.parse(JSON.parse(readFileSync('content/hausblaetter/zuschnitte/vorlage-1018.json','utf8'))).rand;
  const boden=hausanschluss(welt,feld,[l]);
  const [x,z]=l.welt(2.35,25.5), kamera=new THREE.Vector3(x,l.y+1.58,z);
  const stand=async(treu:boolean)=>{
    const garten=await ladeVorlagerand(lader,b.spiel.gebaeude,rand,treu);
    garten.staemme(l,welt,feld);
    // Die Triebkarte der Kronen entsteht nur mit Dokument. Ein leeres Bildelement genügt, geladen wird nichts.
    const g=globalThis as {document?:unknown};
    g.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
    let bau:ReturnType<typeof garten.baue>;
    try { bau=garten.baue(l,boden,{value:0},true,()=>{},krautMaterial); } finally { delete g.document; }
    t.after(()=>{bau.entsorge();garten.entsorge();});
    const netze=bau.gruppe.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh);
    const voll=netze.map(n=>n.instanceMatrix.array.slice());
    for(let k=0;k<90;k++) garten.sicht(25.5,b.spiel.stufenM,kamera.clone().setY(kamera.y+(k<45?k:90-k)));
    garten.sicht(25.5,b.spiel.stufenM,kamera);
    netze.forEach((n,k)=>{
      const fertig=16*(n.count-1);
      assert.deepEqual(n.instanceMatrix.array.slice(0,fertig),voll[k].slice(0,fertig));
      assert.deepEqual(n.instanceMatrix.array.slice(fertig+16),voll[k].slice(fertig+16));
      n.instanceMatrix.array.set(voll[k]);
    });
    return netze;
  };
  const alt=await stand(false), neu=await stand(true);
  // Ort und Maß bleiben. Nur was Blender als GLB setzt, steht wie in der Vorlage ungedreht zum Haus.
  const a=new THREE.Matrix4(), c=new THREE.Matrix4(), p=new THREE.Vector3(), q=new THREE.Vector3();
  assert.deepEqual(neu.map(n=>n.name),alt.map(n=>n.name));
  neu.forEach((n,k)=>{
    assert.equal(n.instanceMatrix.count,alt[k].instanceMatrix.count);
    const starr=/^(baum|farn|totholz|nessel|kraut_)/.test(n.name);
    for(let i=0;i<n.instanceMatrix.count;i++) {
      n.getMatrixAt(i,a); alt[k].getMatrixAt(i,c);
      if(!starr) { assert.deepEqual(a.elements,c.elements); continue; }
      assert.deepEqual(p.setFromMatrixPosition(a).toArray(),q.setFromMatrixPosition(c).toArray());
      assert(Math.abs(p.setFromMatrixScale(a).x-q.setFromMatrixScale(c).x)<1e-5);
      assert(Math.abs(a.elements[2]+p.x*Math.sin(l.drehung))<1e-5,n.name);
    }
  });
  const zahl=(a:THREE.InstancedMesh[])=>a.reduce((s,n)=>s+n.count*(n.geometry.index?.count??n.geometry.getAttribute('position').count)/3,0);
  t.diagnostic('Stufen '+b.spiel.stufenM);
  t.diagnostic('Dreiecke Hauptbild '+zahl(alt)+' → '+zahl(neu));
  assert(zahl(neu)<zahl(alt));
  assert(alt.every(n=>!n.geometry.getAttribute('aHimmel')));
  // Beim Gehen kommt der Bewuchs stetig dazu, und nur die letzte Pflanze eines Felds ist noch im Wachsen.
  const grenze=b.spiel.stufenM[1];
  for(const wiese of [true,false]) for(let d=0;d<60;d+=.07) {
    const sprung=feldanteil(d,wiese,grenze)-feldanteil(d+.07,wiese,grenze);
    assert(sprung>=0&&sprung<.01,`${wiese} ${d} ${sprung}`);
  }
  const {vertexShader,fragmentShader}=THREE.ShaderLib.standard;
  const stoffe=new Map<THREE.MeshStandardMaterial,string>();
  for(const n of neu) {
    if(n.name.startsWith('totholz_')) continue;
    const offen=n.geometry.getAttribute('aHimmel');
    assert.equal(offen.count,n.instanceMatrix.count);
    for(let i=0;i<offen.count;i++) assert(offen.getX(i)>=0&&offen.getX(i)<=1&&offen.getY(i)<=1&&offen.getZ(i)>0);
    stoffe.set(n.material as THREE.MeshStandardMaterial,n.name);
  }
  for(const [stoff,name] of stoffe) {
    const sh={vertexShader,fragmentShader,uniforms:{}};
    stoff.onBeforeCompile(sh as never,undefined as never);
    assert(sh.vertexShader.includes('attribute vec3 aHimmel'),name);
    assert(sh.fragmentShader.includes('reflectedLight.indirectDiffuse*=vFreierHimmel'),name);
    assert(stoff.customProgramCacheKey().includes('-vorlage-'),name);
    if(name.startsWith('baum')) {
      assert(!sh.fragmentShader.includes('uRindeMoos * ')&&sh.fragmentShader.includes('rWeite<14.'));
      const tiefe=neu.find(n=>n.name===name)!.customDepthMaterial!, schatten={vertexShader:THREE.ShaderLib.depth.vertexShader,fragmentShader:THREE.ShaderLib.depth.fragmentShader,uniforms:{}};
      tiefe.onBeforeCompile(schatten as never,undefined as never);
      for(const s of [sh,schatten]) assert(s.fragmentShader.includes('triebFarbe.a < 0.415'));
    }
  }
});

// Mit `?flut=1` plant die Szene dasselbe Haus zweimal, ehe der erste Garten steht. Der fand dann seine Halmkacheln nicht, und die ganze Welt blieb leer.
test('Hausrand · ein Garten, zweimal geplant: Der erste behält seine Halme',async t=>{
  const {b,welt,feld,l,lader}=vorbereiten(t);
  const rand=Hausrand.parse(JSON.parse(readFileSync('content/hausblaetter/zuschnitte/hausrand-1683.json','utf8')));
  const garten=await ladeVorlagerand(lader,1683,rand.rand,true,{...rand.wiese!,halme:400});
  const zweite={...l,b,koerper:[...l.koerper]};
  garten.staemme(l,welt,feld);
  garten.staemme(zweite,welt,feld);
  const boden=hausanschluss(welt,feld,[l]);
  const g=globalThis as {document?:unknown};
  g.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
  try {
    for(const lage of [l,zweite]) {
      const bau=garten.baue(lage,boden,{value:0},true,()=>{},krautMaterial);
      const halme=bau.gruppe.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh && o.name==='halm');
      assert(halme.length>0);
      for(const n of halme) assert([...n.geometry.getAttribute('aKachel').array].every(Number.isFinite));
      bau.entsorge();
    }
  } finally { delete g.document; }
  garten.entsorge();
});
