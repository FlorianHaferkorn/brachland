/** D1721. Der echte Export und der GLTFLoader im Speicher. Keine Vorbedingung unter public/hausbau. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import blatt from '../content/hausblaetter/foersterhaus.json';
import ort from '../content/orte/dorf-foerster.json';
import bewohner from '../content/bewohner/dorf-foerster.json';
import { Hausblatt } from '../src/data/schema.js';
import { hausauflage, ladeMusterhaeuser } from '../src/scenes/Hausmodell.js';
import { schalterAn } from '../src/spiel/region.js';
import { TUERAKTION, waehleAktion } from '../src/spieler/aktionsblick.js';
import { baueKollision, SPIELER_RADIUS } from '../src/spieler/kollision.js';
import { Kameradach } from '../src/spieler/kameradach.js';
import { zerlegeBaender } from '../src/world/baender.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { pruefeHausdaten, stufenanteil } from '../src/world/hauslage.js';
import { baueHoehenfeld, hoeheAufFlaeche, LOD_STUFEN } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { Regenschutz } from '../src/world/regenschutz.js';
import { indiziere } from '../src/world/trittflaeche.js';

const b = Hausblatt.parse(blatt), nr = b.spiel.gebaeude;
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
const feld = baueHoehenfeld(welt);
feld.feldwegrelief = baueFeldwegrelief(welt,feld);
const [s,w,n,o] = welt.bbox;
const meter = ([lat,lon]: number[]): [number,number] => [
  ((lon-w)/(o-w)-.5)*feld.breiteMeter, ((n-lat)/(n-s)-.5)*feld.tiefeMeter,
];
const stand = meter(bewohner.plaetze.haus.ort);
const ortslage = (id: string) => id===ort.id ? meter(ort.ort) : undefined;
const quelle = { blatt };

test('Nur mit Schalter und vollständigem, aktuellem Satz', async t=>{
  assert(!schalterAn('musterhaus',''));
  assert(!schalterAn('musterhaus','?musterhaus=0'));
  assert(schalterAn('musterhaus','?musterhaus=1'));
  assert(!Hausblatt.safeParse({...blatt,spiel:{...b.spiel,stufenM:[10,5,50,100]}}).success);
  assert.throws(()=>pruefeHausdaten(blatt,[]));
  assert.throws(()=>pruefeHausdaten(blatt,['nah','mittel','fern'].map(stufe=>({stufe,blatt:{...blatt,saat:1}}))),/passen/);
  const anfragen = t.mock.method(globalThis,'fetch',async()=>new Response('<html></html>'));
  t.mock.method(console,'warn',()=>{});
  assert.equal(await ladeMusterhaeuser('fahlmoos',ortslage,quelle),undefined);
  assert.equal(anfragen.mock.callCount(),0);
  assert.equal(await ladeMusterhaeuser(b.spiel.region,ortslage,quelle),undefined);
  assert.equal(anfragen.mock.callCount(),1);
});

test('Überblendung bleibt stetig und monoton',()=>{
  let vorher = 0;
  for(let m=0;m<=b.spiel.stufenM[3]+1;m+=.01) {
    const st = stufenanteil(m,b.spiel.stufenM);
    assert(st>=vorher && st-vorher<.002);
    vorher=st;
  }
  assert.equal(vorher,2);
});

test('Försterhaus im Œntal mit echten Netzen, Kollision, Tritt, Zutritt, Regenschutz und Kameradach', async t=>{
  assert.equal(b.spiel.ort,ort.id);
  assert.equal(ort.innen,'stube');
  const bytes = execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,'tools/hausbau')
import haus,spiel
b = json.loads(haus.BLATT.read_text(encoding='utf8'))
for daten in spiel.ausgabe(haus.baue(b,0))[0].values():
    sys.stdout.buffer.write(daten)
`],{maxBuffer:3_000_000});
  const dateien = new Map<string,Uint8Array>();
  let i = 0;
  for(const name of ['nah','mittel','fern']) {
    const ende = i+bytes.readUInt32LE(i+8);
    dateien.set('/hausbau/'+b.spiel.name+'-'+name+'.glb',bytes.subarray(i,ende));
    i=ende;
  }
  assert.equal(i,bytes.length);
  t.mock.method(globalThis,'fetch',async(url:string)=>new Response(Uint8Array.from(dateien.get(url)!)));
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({width:2048,height:2048}));
  });
  const paket = await ladeMusterhaeuser(b.spiel.region,ortslage,quelle);
  assert(paket);
  t.after(()=>paket.entsorge());
  const bau = paket.aufstellen(welt,feld)!;
  assert.equal(bau.haeuser.length,1);
  const haus = bau.haeuser[0], l = haus.lage, stufen = haus.modell.stufen;
  const farne = bau.pflanzen(bau.haeuser,[],bau.feld);
  assert.equal(farne.length,b.spiel.saum.farn);
  assert(farne.every(p=>p.art==='farn' && Math.abs(p.position[1]-l.y)<.001));
  const [u,v] = l.lokal(...stand);
  assert(Math.abs(u-b.tuer.x)<1 && v>b.breite/2);
  assert(Math.hypot(...l.welt(b.laenge/2,0).map((a,i)=>a-[l.mx,l.mz][i]))<1e-8);
  assert.equal(bau.koerper.size,1);
  const k = baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false,[],bau.koerper);
  const frei = (p:[number,number])=>assert.deepEqual(k.schiebeRaus(...p,l.y),p);
  frei([406.65,-808.67]); // Absetzpunkt vor dem Haus
  frei(stand);
  frei(meter(ort.ort));
  for (let d=SPIELER_RADIUS;d<=4;d+=.05) frei(l.welt(b.tuer.x,b.breite/2+d));
  assert(k.trifftKugel(l.mx,l.y+1,l.mz,.02,l.y));
  // Mitten auf jeder festen Hülle greift der Körper. Über der Lehne kann man hinwegsehen.
  for(const teil of l.teile) {
    const [x,z] = l.welt((teil.x0+teil.x1)/2,(teil.z0+teil.z1)/2);
    assert(k.trifftKugel(x,l.y+teil.hoehe/2,z,.02,l.y),teil.art);
    assert(!k.trifftKugel(x,l.y+teil.hoehe+.1,z,.02,l.y),teil.art);
    assert.notDeepEqual(k.schiebeRaus(x,z,l.y),[x,z],teil.art);
  }
  const boden = (x:number,z:number)=>hoeheAufFlaeche(bau.feld,x,z);
  for(const {ring} of l.koerper) for(const [x,z] of ring) {
    assert(Math.abs(boden(x,z)-l.y)<.001);
    for(const {schritt} of LOD_STUFEN.slice(0,4))
      assert(hoeheAufFlaeche(bau.feld,x,z,schritt)>=l.y-b.spiel.fundamentM);
  }
  const {matrix,tritt,dach} = hausauflage(haus);
  const [tx,ty,tz] = bau.tueren.get(ort.id)!;
  const schritt = indiziere(tritt)(tx,tz,l.y);
  assert(schritt>l.y && schritt<=ty+.001);
  const [x,z] = l.welt(b.tuer.x,b.breite/2+1.6);
  const blick = Math.atan2(x-tx,z-tz);
  const situation = {spieler:{x,y:l.y,z},augenTiefer:0,kamera:{x,y:l.y+1.7,z},figurblick:blick,kamerablick:blick,
    kollision:k,boden,orte:[{id:ort.id,tuer:l.tuer,position:[stand[0],l.y,stand[1]] as const,tag:true}],
    ortAb:7,figuren:new Map([[ort.id,{x:stand[0],z:stand[1]}]]),unterwegs:new Map(),
    funde:[],bodensachen:new Set<string>(),gelesen:new Set<string>()};
  assert.equal(waehleAktion(situation,null),TUERAKTION+ort.id);
  const zumMann = Math.atan2(x-stand[0],z-stand[1]);
  assert.equal(waehleAktion({...situation,figurblick:zumMann,kamerablick:zumMann},null),ort.id);
  const schutz = new Regenschutz(), kamera = new Kameradach();
  schutz.erfasse(dach,'haus');
  schutz.aktualisiere(l.mx,l.mz,null);
  assert(schutz.dach(tx,tz)>l.y+b.geschoss);
  assert(schutz.traufen.length>0);
  kamera.erfasse(dach,-1,nr);
  const rollen = dach.getAttribute('rolle').array;
  assert(rollen.some((art,i)=>art===5 && dach.getAttribute('zustand').getY(i)<b.geschoss));
  const punkt = new THREE.Vector3().fromBufferAttribute(dach.getAttribute('position'),rollen.indexOf(2));
  assert(kamera.trifft(punkt.x,punkt.y,punkt.z,.1));
  assert(Math.abs(new THREE.Vector3(b.laenge/2,0,0).applyMatrix4(matrix).x-l.mx)<1e-7);
  const satz = zerlegeBaender(welt,bau.feld,undefined,undefined,false,false,bau.koerper);
  assert(![...satz.gebaeude.values()].flat().includes(nr));
  const aufrufe = stufen.map(stufe=>{
    let zahl = 0, licht = 0;
    stufe.gruppe.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return;
      zahl++;
      const farbe = o.geometry.getAttribute('color');
      for (let i=0;i<farbe.count;i++) {
        const art = Math.round(farbe.getX(i)*255);
        if ((art===20 || art===21) && farbe.getZ(i)===1) licht++;
      }
    });
    assert(licht>0);
    return zahl;
  });
  // Triebe, Blätter und Grashorste dazu, eine Farnvariante im Weltpuffer.
  assert(aufrufe[0]+aufrufe[1]+4<=14 && aufrufe[2]<=4);
  assert.equal(stufen[0].stoffe.filter(m=>m.transparent).length,1);
  const masken = new Set();
  for(const stufe of stufen) for(const stoff of stufe.stoffe) {
    assert.equal(stoff.map?.colorSpace,THREE.SRGBColorSpace);
    assert.equal(stoff.roughnessMap?.colorSpace,THREE.NoColorSpace);
    assert.equal(stoff.normalMap?.colorSpace,THREE.NoColorSpace);
    masken.add(stoff.userData.hausmaske);
  }
  assert.equal(masken.size,1);
  schutz.dispose(); dach.dispose(); tritt.dispose();
});
