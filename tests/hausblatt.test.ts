/** D1721. Der echte Export und der GLTFLoader im Speicher. Runde 8 prüft den gepackten Satz aus public. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import blatt from '../content/hausblaetter/foersterhaus.json';
import ort from '../content/orte/dorf-foerster.json';
import bewohner from '../content/bewohner/dorf-foerster.json';
import licht1018 from '../content/hausblaetter/zuschnitte/reihenlicht-1018.json';
import zuschnitt from '../content/hausblaetter/zuschnitte/siedlung-1018.json';
import dach375 from '../content/hausblaetter/zuschnitte/efeudach-1018.json';
import lage348 from '../content/hausblaetter/zuschnitte/trieblage-1018.json';
import gruppen336 from '../content/hausblaetter/zuschnitte/laubgruppen-1018.json';
import inseln from '../content/hausblaetter/zuschnitte/laubinseln-1018.json';
import trauflaub from '../content/hausblaetter/zuschnitte/trauflaub-1018.json';
import kernlaub from '../content/hausblaetter/zuschnitte/kernlaub-1018.json';
import bewuchs16 from '../content/hausblaetter/zuschnitte/bewuchs-1018.json';
import { Reihenlicht, Laubgruppen1018, Laubinseln1018, Reihenende, Hausblatt } from '../src/data/schema.js';
import { hausauflage, ladeMusterhaeuser, pruefeReihenarchiv } from '../src/scenes/Hausmodell.js';
import { foerstervorlageAn, musterhausRunde } from '../src/spiel/region.js';
import { krautMaterial } from '../src/scenes/Hofkraut.js';
import { TUERAKTION, waehleAktion } from '../src/spieler/aktionsblick.js';
import { baueKollision, SPIELER_RADIUS } from '../src/spieler/kollision.js';
import { Kameradach } from '../src/spieler/kameradach.js';
import { zerlegeBaender } from '../src/world/baender.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { himmelsfenster, SCHATTENANTEIL, STREUFAKTOR, streulichtAmHaus } from '../src/world/hauslicht.js';
import { GLAS_F0, GLASPROBE, spiegelbaeume, stelleStubenlicht, STUBENLICHT } from '../src/world/hausglas.js';
import { blenderBaum, type PropInstanz } from '../src/world/props.js';
import { agxMitLook } from '../src/scenes/tonwert.js';
import { mitTallicht } from '../src/world/milbingerlicht.js';
import { mitMittagshimmel } from '../src/world/mittagshimmel.js';
import { tageslicht } from '../src/world/tageslicht.js';
import { pfadabstand } from '../src/world/haussaumplan.js';
import { haussaum } from '../src/world/haussaum.js';
import { pruefeHausdaten, stufenanteil } from '../src/world/hauslage.js';
import { baueHoehenfeld, hoeheAufFlaeche, LOD_STUFEN } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { Regenschutz } from '../src/world/regenschutz.js';
import { indiziere } from '../src/world/trittflaeche.js';

test('Werkstattzuschnitte sind keine Spielhäuser und benötigen freie Glasachsen', () => {
  const licht = Reihenlicht.parse(licht1018);
  assert(!Reihenlicht.safeParse({...licht,jung:[.2,.3,.2]}).success);
  assert(!Reihenlicht.safeParse({...licht,kalk:[.35,.61]}).success);
  const r = Reihenende.parse(zuschnitt);
  Reihenende.parse({...zuschnitt,efeu:bewuchs16});
  Reihenende.parse({...zuschnitt,efeu:kernlaub});
  Reihenende.parse({...zuschnitt,efeu:trauflaub});
  assert(!Reihenende.safeParse({...zuschnitt,efeu:{...kernlaub,
    gruppen:{...kernlaub.gruppen,rohrM:kernlaub.gruppen.rohrM.slice(1)}}}).success);
  assert(!Hausblatt.safeParse(zuschnitt).success);
  assert(!Reihenende.safeParse(blatt).success);
  for (const winkelGrad of [0,90]) {
    assert(!Reihenende.safeParse({...r,raum:{...r.raum,winkelGrad}}).success);
  }
  assert(!Reihenende.safeParse({...r,saum:{...r.saum,staengel:r.saum.staengel.slice(1)}}).success);
  assert(!Reihenende.safeParse({...r,efeu:{...r.efeu,ueberhangM:[]}}).success);
  const d = r.dachbruch;
  for (const reihen of [d.reihen.slice(1), d.reihen.map(()=>'x'.repeat(18)),d.reihen.map(()=>'z'.repeat(19))]) {
    assert(!Reihenende.safeParse({...r,dachbruch:{...d,reihen}}).success);
  }
  assert(!Reihenende.safeParse({...r,giebelbruch:{...r.giebelbruch,rahmenM:[4,3,2,1]}}).success);
  assert(!Hausblatt.safeParse({...blatt,spiel:undefined}).success);
  assert(!Reihenende.safeParse({...r,spiel:blatt.spiel}).success);
  assert(!Reihenende.safeParse({...r,nachbar:r.gebaeude}).success);
  assert(!Reihenende.safeParse({...r,teilesatz:'../fremd.json'}).success);
  for (const sued of [[[1],[]],[[],[1]],[[2,2],[]]]) {
    assert(!Reihenende.safeParse({...r,verglasung:{...r.verglasung,sued}}).success);
  }
  assert(!Reihenende.safeParse({...r,bruch:{...r.bruch,kontur:r.bruch.kontur.slice(1)}}).success);
});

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
  assert.deepEqual(['?musterhaus=0','?musterhaus=1','?musterhaus=2','?musterhaus=3'].map(musterhausRunde),[0,0,2,0]);
  // D1784. Vorgabe ist allein das Försterhaus im Œntal, beide Nullschalter zeigen den Stand davor.
  assert.deepEqual(['','?region=oental','?foerstervorlage=0','?musterhaus=0&foerstervorlage=1','?region=fahlmoos'].map(musterhausRunde),[2,2,0,0,0]);
  assert.deepEqual(['','?musterhaus=2','?musterhaus=2&reihenende=1','?musterhaus=2&foerstervorlage=1'].map(foerstervorlageAn),[true,false,false,true]);
  assert(!Hausblatt.safeParse({...blatt,spiel:{...b.spiel,stufenM:[10,5,50,100]}}).success);
  assert.throws(()=>pruefeHausdaten(blatt,[]));
  assert.throws(()=>pruefeHausdaten(blatt,['nah','mittel','fern'].map(stufe=>({stufe,blatt:{...blatt,saat:1}}))),/passen/);
  const anfragen = t.mock.method(globalThis,'fetch',async()=>new Response('<html></html>'));
  t.mock.method(console,'warn',()=>{});
  for (const suche of ['?foerstervorlage=0','?musterhaus=0','?musterhaus=1','?musterhaus=3'])
    assert.equal(await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,suche),undefined);
  assert.equal(await ladeMusterhaeuser('fahlmoos',ortslage,quelle,'?musterhaus=2'),undefined);
  assert.equal(anfragen.mock.callCount(),0);
  assert.equal(await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,'?musterhaus=2'),undefined);
  assert.equal(anfragen.mock.callCount(),1);
});

test('Überblendung bleibt stetig und monoton',()=>{
  assert.equal(stufenanteil(15,b.spiel.stufenM),0);
  assert.equal(stufenanteil(25,b.spiel.stufenM),1);
  let vorher = 0;
  for(let m=0;m<=b.spiel.stufenM[3]+1;m+=.01) {
    const st = stufenanteil(m,b.spiel.stufenM);
    assert(st>=vorher && st-vorher<.002);
    vorher=st;
  }
  assert.equal(vorher,2);
});

test('Tageslicht am Försterhaus vor Verdeckung und Tonkurve',()=>{
  const zeit=.45;
  const basis=tageslicht(zeit,0,(a,b,f)=>'#'+new THREE.Color(a).lerp(new THREE.Color(b),f).getHexString());
  const s=mitMittagshimmel(mitTallicht(basis),zeit);
  const y=(hex:string)=>{
    const c=new THREE.Color(hex);
    return .2126*c.r+.7152*c.g+.0722*c.b;
  };
  const direkt=y(s.sonne)*s.sonneStaerke, oben=y(s.umgebung)*s.umgebungStaerke;
  const unten=y(s.hemiBoden!)*s.umgebungStaerke;
  const boden=oben+direkt*s.sonnenstand[1]/Math.hypot(...s.sonnenstand);
  const wand=.45*(oben+unten)/2;
  assert.equal(s.schatten,1);
  assert(Math.abs(oben/boden-.24)<.01 && Math.abs(wand/boden-.072)<.01);
  // Neutrale matte Fläche mit 8 % Albedo (Setzung), lineare Ausgabe.
  const ausgabe=(e:number)=>{
    const v=e*.08/Math.PI;
    return agxMitLook([v,v,v],s.belichtung)[0];
  };
  assert(ausgabe(wand)/ausgabe(boden)<.02);
  const streu=direkt*STREUFAKTOR;
  assert(Math.abs(streu/(direkt+streu)-SCHATTENANTEIL)<1e-8);
  assert(SCHATTENANTEIL>=.1 && SCHATTENANTEIL<=.2);
  assert(streu>oben && streu*.6>wand);
  const vergleich=ausgabe(streu)/ausgabe(boden);
  assert(vergleich>=.1 && vergleich<=.2,'Grauprobe im offenen Schatten nach AgX');
  assert.equal(Math.max(0,streu-boden),0,'kein Zuschlag auf besonntem Boden');
});

test('1018 · offener Schatten gegen den Dorfputz 1017 und grünes Laub im Tageslicht',t=>{
  const licht=Reihenlicht.parse(licht1018);
  const zeit=.4, basis=tageslicht(zeit,0,(a,b,f)=>'#'+new THREE.Color(a).lerp(new THREE.Color(b),f).getHexString());
  const s=mitMittagshimmel(mitTallicht(basis),zeit);
  // Lambert, senkrechte freie Wand, DORFLICHT. Kein Ortsfeld,
  // Spiegellicht, Nebel, Relief oder verdeckender Gegenstand im Modell.
  const e=new THREE.Color(s.umgebung).add(new THREE.Color(s.hemiBoden))
    .multiplyScalar(s.umgebungStaerke/(2*Math.PI)).add(new THREE.Color(.132,.118,.10));
  const ausgabe=(a:THREE.Color)=>agxMitLook(a.multiply(e).toArray() as [number,number,number],s.belichtung);
  const y=([r,g,b]:number[])=>.2126*r+.7152*g+.0722*b;
  const front=ausgabe(new THREE.Color(...licht.kalkMittel));
  // 1017 aus terrain.ts, glutHash am Ringmittel. Dorfputz.ts,
  // mittlere Scanproben aus damaged_plaster (KALK_FELD) und worn_plaster_wall.
  const ring=welt.gebaeude[1017].punkte.map(meter);
  const [x,z]=[0,1].map(i=>ring.reduce((a,p)=>a+p[i],0)/ring.length);
  const los=(j:number)=>{const a=Math.sin(x*12.9898+j*78.233+z*37.719)*43758.5453;return a-Math.floor(a);};
  const grund=new THREE.Color('#ccc5b8').lerp(new THREE.Color('#d6c3a6'),los(56.9)).multiplyScalar(.92+.12*los(42.6));
  grund.lerp(new THREE.Color().setScalar(y(grund.toArray())),.5).multiply(new THREE.Color(1.29,1.25,1.07));
  let delta=0, ton=0;
  for(const stufe of [0,1,2]) for(const scan of [.702287*.90,.63561]) for(const fern of [0,.72]) {
    const nachbar=ausgabe(grund.clone().multiplyScalar(THREE.MathUtils.lerp(scan,.55,fern)*(1-.055*stufe)));
    delta=Math.max(delta,Math.abs(y(front)/y(nachbar)-1));
    ton=Math.max(ton,...front.map((x,i)=>Math.abs(x/y(front)*y(nachbar)/nachbar[i]-1)));
  }
  assert(delta<=.15 && ton<=.05);
  const laub=[licht.alt,licht.jung,[.07109,.10960,.03470] as const].map(ton=>{
    const f=ausgabe(new THREE.Color(...ton).multiply(new THREE.Color(1.8,1.95,1.4)));
    assert(f[1]>f[0] && f[1]>f[2] && y(f)>=.05 && y(f)<=.12);
    return y(f);
  });
  t.diagnostic('Nur Rechnung, Y-Differenz '+delta+', Kanal/Y '+ton+', Laub-Y '+laub);
});

test('Schattige Wand unter der Laube und zwei Grenzflächen der Fensterscheibe',()=>{
  assert.equal(himmelsfenster(0,1),0);
  assert.equal(himmelsfenster(1,0),1);
  assert(Math.abs(himmelsfenster(1,1)-Math.SQRT1_2)<1e-12);
  // Unabhängige Integration des kosinusgewichteten Sichtfaktors über
  // den Spalt nach der Integration entlang der unendlichen Kante.
  for (const d of [b.laube.tiefe,b.ueberstand]) {
    const h=b.fenster.hoehe, dy=h/1000;
    let offen=0;
    for(let i=0;i<1000;i++) offen+=dy*d*d/(d*d+((i+.5)*dy)**2)**1.5;
    assert(Math.abs(himmelsfenster(h,d)-offen)<1e-6);
  }
  const licht=(y:number,z=0)=>streulichtAmHaus(b,new THREE.Vector3(b.laenge/2,y,b.breite/2+z),
    b.traufe+b.dach.pfette-b.ueberstand*Math.tan(b.neigung*Math.PI/180));
  assert(licht(b.geschoss)>0 && licht(b.geschoss)<licht(2) && licht(2)<licht(1));
  assert(licht(b.geschoss,.9)>licht(b.geschoss,.2));
  assert(licht(b.traufe)<licht(b.geschoss+b.fenster.oben));
  // n=1,52 aus dem Hausbau. Fresnel bei senkrechtem Einfall und
  // Mehrfachreflexion ohne Absorption, explizit bis zum achten Rücklauf.
  assert(Math.abs(GLAS_F0-(.52/2.52)**2)<1e-12);
  const f=GLAS_F0;
  let spiegel=f, durch=0;
  for(let i=0;i<8;i++) {
    spiegel+=(1-f)**2*f**(2*i+1);
    durch+=(1-f)**2*f**(2*i);
  }
  assert(Math.abs(spiegel-2*f/(1+f))<1e-12 && Math.abs(spiegel+durch-1)<1e-12);
});

test('Försterhaus im Œntal mit Kollision, Tritt, Zutritt, Regenschutz und Kameradach', async t=>{
  const suche = '?musterhaus=2';
  assert.equal(b.spiel.ort,ort.id);
  assert.equal(ort.innen,'stube');
  const bytes = execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,'tools/hausbau')
import haus,spiel
b = json.loads(haus.BLATT.read_text(encoding='utf8'))
b['spiel']['runde']=2
dateien, info = spiel.ausgabe(haus.baue(b,0))
print(json.dumps(info),file=sys.stderr)
for daten in dateien.values():
    sys.stdout.buffer.write(daten)
`],{maxBuffer:3_000_000});
  const dateien = new Map<string,Uint8Array>();
  let i = 0;
  for(const name of ['nah','mittel','fern']) {
    const ende = i+bytes.readUInt32LE(i+8);
    const glb = JSON.parse(bytes.toString('utf8',i+20,i+20+bytes.readUInt32LE(i+12)));
    for (const art of ['EXT_meshopt_compression','KHR_mesh_quantization']) assert(glb.extensionsRequired.includes(art));
    for (const p of glb.meshes[0].primitives) {
      const ort = glb.accessors[p.attributes.POSITION];
      assert(ort.normalized && ort.componentType!==5126);
      assert(glb.bufferViews[ort.bufferView].extensions.EXT_meshopt_compression);
    }
    const pfad='/hausbau/'+b.spiel.name+'-r8-'+name+'.glb';
    const exportiert=bytes.subarray(i,ende);
    const geliefert=readFileSync('public'+pfad);
    assert(geliefert.equals(exportiert),pfad+' weicht vom aktuellen Bau ab');
    dateien.set(pfad,geliefert);
    i=ende;
  }
  assert.equal(i,bytes.length);
  t.mock.method(globalThis,'fetch',async(url:string)=>new Response(Uint8Array.from(dateien.get(url)!)));
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({src:_url,width:2048,height:2048}));
  });
  const paket = await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,suche);
  assert(paket);
  t.after(()=>paket.entsorge());
  const bau = paket.aufstellen(welt,feld)!;
  assert.equal(bau.haeuser.length,1);
  const haus = bau.haeuser[0], l = haus.lage, stufen = haus.modell.stufen;
  const baeume = [10,18,26,34,42,-8,95].map((v):PropInstanz=>{
    const [x,z]=l.welt(b.laenge/2,v);
    return {art:'laubbaum',variante:0,skalierung:1,drehung:0,position:[x,l.y,z]};
  });
  const spiegel=spiegelbaeume(l,baeume);
  assert.deepEqual(spiegel.map(a=>Math.round(a.entfernung)),[34,26,18,10]);
  const buche=blenderBaum('buche',0,'fern')!;
  for(const a of spiegel) {
    const [u,v]=l.lokal(a.ort.x,a.ort.z);
    assert(Math.abs(u-b.laenge/2)<1e-6 && Math.abs(v-a.entfernung)<1e-6);
    assert(Math.abs(a.ort.y-buche.impostor!.unten/a.ort.w-l.y)<1e-6);
    assert(a.ansicht>=0 && a.ansicht<buche.impostor!.ansichten);
  }
  const farne = bau.pflanzen(bau.haeuser,[],bau.feld);
  assert.equal(farne.length,b.spiel.saum.farn);
  bau.pflanzen(bau.haeuser,baeume,bau.feld);
  for (const {art,position:[x,y,z]} of farne) {
    assert.equal(art,'farn');
    assert(Math.abs(y-hoeheAufFlaeche(bau.feld,x,z))<.001,'Farn steht auf dem Hang');
  }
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
      const index = o.geometry.index;
      assert(index && index.count%3===0);
      assert(index.array.every((i:number)=>i<farbe.count),'Index außerhalb der entpackten Geometrie');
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
  assert.deepEqual(aufrufe,[4,3,2],'Zeichenaufrufe des gesicherten Satzes');
  assert.equal(stufen[0].stoffe.filter(m=>m.transparent).length,1);
  const masken = new Set();
  for(const stufe of stufen) for(const stoff of stufe.stoffe) {
    if (!stoff.transparent) {
      assert.equal(stoff.map?.colorSpace,THREE.SRGBColorSpace);
      if (stoff.roughnessMap) assert.equal(stoff.roughnessMap?.colorSpace,THREE.NoColorSpace);
      assert.equal(stoff.normalMap?.colorSpace,THREE.NoColorSpace);
    }
    masken.add(stoff.userData.hausmaske);
  }
  assert.equal(masken.size,1);
  {
    const nah = stufen[0].gruppe;
    const saum = haussaum(l,bau.feld,{value:0},stufen[0].bereich,()=>{},m=>m.clone(),true,true);
    t.after(()=>saum.entsorge());
    let kosten=0;
    for (const gruppe of [nah,saum.gruppe]) gruppe.traverse(o=>{
      if (o instanceof THREE.Mesh) kosten+=o.geometry.index.count/3*(o instanceof THREE.InstancedMesh ? o.count : 1);
    });
    // Auch die D229-Instanzen des Weltpuffers zählen zur Nahansicht.
    const farn = readFileSync('public/props/farn_scan_a.glb');
    const glb = JSON.parse(farn.toString('utf8',20,20+farn.readUInt32LE(12)));
    assert(farne.every(p=>p.variante===1));
    for (const netz of glb.meshes) for (const teil of netz.primitives)
      kosten+=farne.length*glb.accessors[teil.indices].count/3;
    console.log(kosten+' Dreiecke mit Saum und Farnen');
    // D1721 Runde 7, Flo einschließlich der Weltinstanzen.
    assert.equal(saum.gruppe.children.length,4,'Kies, Ranken, Blätter und Horste');
    assert(kosten+5600<=170_000,kosten+' Dreiecke mit Saum und Farnen, 5.600 für das Gelände reserviert');
    pruefeOberflaeche(nah);
    const abdruck=stufen[1].stoffe.find(m=>m.userData.abdruck)?.userData.abdruck as THREE.DataTexture;
    const rgba=abdruck.image.data as Uint8Array;
    assert.equal(rgba.length,1792*112*4);
    for(const [x,z] of [[1.52,.43],[6.88,1.22]]) {
      const stelle=4*(Math.floor(z/b.geschoss*112)*1792+Math.floor(x/(2*b.laenge+2*b.breite)*1792));
      const feld=Array.from({length:21},(_,j)=>{
        const mitte=stelle+(j-10)*1792*4;
        return Array.from(rgba.slice(mitte-4*10,mitte+4*11));
      }).flat();
      assert(feld.filter((v,i)=>i%4===3 && v>=170).length>50,'Steinabdruck in der Mittelstufe fehlt');
      assert(feld.some((v,i)=>i%4===2 && v<240),'Verdeckung fehlt');
      assert(feld.some((v,i)=>i%4<2 && Math.abs(v-128)>10),'Normalen fehlen');
    }
    pruefeBruch(nah,l,bau.feld);
    pruefeAuflager(nah,l,bau.feld,true);
    pruefeAuflager(stufen[1].gruppe,l,bau.feld,false);
    const probe = await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,suche+'&hausrelief=0&hauskarte=maske');
    assert(probe);
    t.after(()=>probe.entsorge());
    for (const m of probe.aufstellen(welt,feld)!.haeuser[0].modell.stufen[0].stoffe) {
      assert(!m.normalMap);
      if (m.transparent) continue;
      const sh = {...THREE.ShaderLib.standard,uniforms:{}};
      m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
      assert(sh.fragmentShader.includes('gl_FragColor.rgb = wand.rga;'));
      assert(!sh.fragmentShader.includes('#define HAUS_RELIEF'));
      assert(!sh.fragmentShader.includes('#define HAUS_NAH'));
      assert(sh.fragmentShader.includes('#include <normal_fragment_begin>'));
    }
    // Die erzwungene Mittelstufe kann im 8-m-Bereich liegen. Ihr Programm
    // darf nicht mit dem der normalen Mittelstufe verwechselt werden.
    const mittel = await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,suche+'&hausdetail=0&hausao=0');
    assert(mittel);
    t.after(()=>mittel.entsorge());
    const stufenProbe=mittel.aufstellen(welt,feld)!.haeuser[0].modell.stufen;
    const putz = (s:typeof stufen[number])=>s.stoffe.find(m=>
      (m.map?.image as HTMLImageElement | undefined)?.src.endsWith('/kalk-farbe.webp'))!;
    assert.notEqual(putz(stufen[0]).customProgramCacheKey(),putz(stufen[2]).customProgramCacheKey());
    for (const [i,s] of [...stufen,stufenProbe[1]].entries()) {
      const m=putz(s), sh={...THREE.ShaderLib.standard,uniforms:{}};
      m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
      assert.equal(sh.fragmentShader.includes('#define HAUS_NAH'),i===0 || i===3);
      assert.equal(sh.fragmentShader.includes('directLight.color *= sonnensicht;'),i===0 || i===3);
      assert.equal(sh.fragmentShader.includes('#define HAUS_ABDRUCK'),i===1 || i===3);
      assert.equal(sh.fragmentShader.includes('#define HAUS_STELLEN '+b.putz.schaeden.length),i===1 || i===3);
      assert.equal(sh.fragmentShader.includes('float kontakt='),i!==3);
    }
    const ohne = await ladeMusterhaeuser(b.spiel.region,ortslage,quelle,
      suche+'&hausstoff=0&hauspflanzen=0&hausrelief=0&hausglas=0&hausschatten=0&hausao=0&hausdetail=0');
    assert(ohne);
    t.after(()=>ohne.entsorge());
    const klein = ohne.aufstellen(welt,feld)!;
    assert.equal(klein.pflanzen(klein.haeuser,[],klein.feld).length,0);
    const modell = klein.haeuser[0].modell;
    assert(Object.values(modell.probe).every(an=>!an));
    modell.stufen[0].gruppe.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return;
      assert(!o.castShadow && !o.material.normalMap);
      assert.equal(o.visible,!o.material.transparent);
    });
  }
  schutz.dispose(); dach.dispose(); tritt.dispose();
});

/** Pro Kante im dekodierten Modell die beiden Umlaufrichtungen zählen.
 * Getrennte UV und Materialrollen dürfen das Netz nicht aufreißen. */
function pruefeBruch(nah: THREE.Group, l: import('../src/world/hauslage.js').Hauslage,
  feld: import('../src/world/lod.js').HoehenFeld) {
  const kanten = new Map<string,number>(), rollen=new Set<number>();
  let aufstand=0, staub=0;
  nah.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const g:THREE.BufferGeometry=o.geometry;
    const ort=g.getAttribute('position'), farbe=g.getAttribute('color');
    const punkte:string[]=[];
    for (let i=0;i<ort.count;i++) {
      const art=Math.round(farbe.getX(i)*255);
      if ((art===4 || art===9) && farbe.getY(i)===0) staub++;
      if (g.userData.gruppe!=='kalk') continue;
      const p=new THREE.Vector3().fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
      punkte.push(p.toArray().join(','));
      rollen.add(art);
      if (art===31 && farbe.getW(i)===0) {
        const [x,z]=l.welt(p.x,p.z);
        assert(pfadabstand(b,p.x,p.z)>b.spiel.umfeld.pfadM/2);
        for (const k of l.teile)
          assert(p.x<k.x0 || p.x>k.x1 || p.z<k.z0 || p.z>k.z1,'Schutt unter '+k.art);
        const delta=l.y+p.y-hoeheAufFlaeche(feld,x,z);
        assert(Math.abs(delta)<.001,`Kalkbrocken bei ${p.x}, ${p.z} um ${delta} m versetzt`);
        aufstand++;
      }
    }
    if (!punkte.length) return;
    const index=g.index!;
    for(let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
      const a=punkte[index.getX(i+j)], c=punkte[index.getX(i+(j+1)%3)];
      assert.notEqual(a,c,'Kante bei Quantisierung zusammengefallen');
      const k=a<c ? a+'/'+c : c+'/'+a;
      kanten.set(k,(kanten.get(k)??0)+(a<c ? 1 : -1));
    }
  });
  assert([...kanten.values()].every(n=>n===0),'Offene Kanten am gepackten Mauerwerk oder Schutt');
  assert(aufstand>100 && staub>0);
  for (const art of [0,2,27,28,29,30,31]) assert(rollen.has(art));
}

function pruefeOberflaeche(nah: THREE.Group) {
  const netze = new Set<string>();
  let glasEG=0, glasOG=0, front=0, dunkel=1, hell=0, grat=0, rahmen=0, innen=0, gardine=0;
  const bretter=new Set<number>(), koepfe=new Set<number>();
  const laube=blatt.laube, unten=b.geschoss+laube.diele+laube.holm, oben=unten+laube.bruestung-2*laube.holm;
  nah.updateMatrixWorld(true);
  nah.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const m: THREE.MeshStandardMaterial = o.material;
    const g: THREE.BufferGeometry = o.geometry, gruppe=g.userData.gruppe;
    netze.add(gruppe);
    const shader = {...THREE.ShaderLib.standard,uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms)};
    m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    assert(shader.fragmentShader.includes('reflectedLight.indirectDiffuse = max('));
    assert(!shader.fragmentShader.includes('reflectedLight.directDiffuse *= ao'));
    if (!m.transparent) {
      assert(!shader.fragmentShader.includes('#include <normal_fragment_begin>'));
      assert.equal(shader.fragmentShader.match(/vec3 nonPerturbedNormal =/g)?.length,1);
      const licht=shader.fragmentShader.indexOf('vec3 streuHaus');
      assert(licht>shader.fragmentShader.indexOf('#include <aomap_fragment>'));
      assert(licht<shader.fragmentShader.indexOf('vec3 totalDiffuse ='));
      assert(shader.fragmentShader.includes(STREUFAKTOR.toFixed(8)));
      assert(shader.fragmentShader.includes('hemisphereLights[0].skyColor'));
      assert(shader.fragmentShader.includes('vHausLicht.x * ao'));
    } else {
      assert.equal(gruppe,'glas');
      assert(!m.depthWrite && !o.castShadow);
      assert(shader.fragmentShader.includes(GLAS_F0.toFixed(9)));
      assert(shader.fragmentShader.includes('diffuseColor.a = 2.*fGlas/(1.+fGlas)'));
      assert(shader.fragmentShader.includes('getIBLRadiance(blickGlas,normal,roughnessFactor)'));
      assert(shader.fragmentShader.includes('reflect(-blickGlas,normal)'));
      assert(shader.fragmentShader.indexOf('vec2 welleGlas')<shader.fragmentShader.indexOf('vec3 strahlGlas'));
      assert.equal(shader.uniforms.uHausBuche.value.image.src,'/material/baum-buche-0-fern-farbe.webp');
      assert(shader.uniforms.uHausBaum.value.every((p:THREE.Vector4)=>p.w>0));
    }
    const lage: THREE.Matrix4=shader.uniforms.uHausLage.value;
    assert(lage.equals(o.matrixWorld) && !lage.equals(new THREE.Matrix4()));
    const ort = g.getAttribute('position'), regen = g.getAttribute('zustand'), uv = g.getAttribute('uv');
    const himmel = g.getAttribute('_himmel'), farbe = g.getAttribute('color');
    const fuellung = g.getAttribute('hausLicht');
    const p = new THREE.Vector3();
    const kalk = gruppe==='kalk';
    if (kalk) {
      assert.equal((m.map?.image as HTMLImageElement).src,'/material/haus6/kalk-farbe.webp');
      assert.equal((m.normalMap?.image as HTMLImageElement).src,'/material/haus6/kalk-relief.webp');
      assert.equal(m.map?.wrapS,THREE.RepeatWrapping);
      assert(m.normalMap?.flipY && m.map.flipY && m.normalScale.y===1);
      const f=shader.fragmentShader;
      const kalkStart=f.indexOf('if (schicht<1.)'), grundStart=f.indexOf('if (schicht>0. && schicht<2.)');
      const steinStart=f.indexOf('if (schicht>1.)');
      assert(0<kalkStart && kalkStart<grundStart && grundStart<steinStart);
      assert(!f.slice(grundStart).includes('textureGrad(uKalkrelief'));
      assert(!f.slice(steinStart).includes('textureGrad(uBruch'));
      assert(f.slice(steinStart).includes('textureGrad(uRestfarbe,fels,fx,fy)'));
      assert(f.slice(steinStart).includes('textureGrad(uRestrelief,fels,fx,fy)'));
      assert.equal(shader.uniforms.uRestfarbe.value.image.src,'/material/haus8/mauer-farbe.webp');
      assert.equal(shader.uniforms.uRestrelief.value.image.src,'/material/haus8/mauer-relief.webp');
      assert.equal(shader.uniforms.uRestfarbe.value.wrapT,THREE.ClampToEdgeWrapping);
      assert.equal(shader.uniforms.uRestrelief.value.wrapS,THREE.ClampToEdgeWrapping);
      assert(shader.uniforms.uRestfarbe.value.flipY && shader.uniforms.uRestrelief.value.flipY);
      assert(f.includes('vec2 fels=ort, fx=dx, fy=dy;') && !f.includes('vec3 moertel'));
      assert.equal(shader.uniforms.uRestfarbe.value.colorSpace,THREE.SRGBColorSpace);
      assert.equal(shader.uniforms.uRestrelief.value.colorSpace,THREE.NoColorSpace);
      assert.equal(shader.uniforms.uSchicht.value.z,.0024);
      assert.equal(f.match(/textureGrad\(uKalkrelief,\(ort\+/g)?.length,2);
      assert(shader.fragmentShader.includes('textureGrad(uKalkrelief,ort/1.80'));
      assert(shader.fragmentShader.includes('textureGrad(uBruchrelief,ort/1.85'));
      assert(shader.fragmentShader.includes('art==2 ? 1. : art==29'));
      assert(shader.fragmentShader.includes('distanz<8. && art==0'));
      assert(shader.fragmentShader.includes('1.-smoothstep(6.,8.,distanz)'));
      assert(shader.fragmentShader.includes('directLight.color *= sonnensicht;'));
      assert.deepEqual(shader.uniforms.uBruch.value,blatt.oberflaechen.bruch);
      assert(shader.fragmentShader.includes('relief.xy*faceDirection,relief.z'));
      // Kontrolltexel aus der oberen Bildhälfte. sRGB 128 entspricht 0,21586 linear.
      // OpenGL-Normale (0,0.6,0.8) zeigt an der Südwand nach oben.
      assert(Math.abs(new THREE.Color().setRGB(128/255,0,0,m.map.colorSpace).r-.21586)<.00001);
      assert.deepEqual(m.normalMap.transformUv(new THREE.Vector2(.25,.75)).toArray(),[.25,.25]);
      const n = new THREE.Vector3(.5,204/255,.9).multiplyScalar(2).subScalar(1);
      assert(Math.abs(n.y*m.normalScale.y-.6)<1e-6 && Math.abs(n.z-.8)<1e-6);
      const maske = shader.uniforms.uHausmaske.value as THREE.DataTexture;
      assert.equal(maske.colorSpace,THREE.NoColorSpace);
      assert(!maske.flipY);
      const kanal = (x:number,y:number,k:number) => Number((maske.image.data as Uint8Array)[
        4*(Math.floor(128*y/b.traufe)*512+Math.floor(256*x/b.laenge))+k]);
      assert.equal(shader.uniforms.uBruchfarbe.value.image.src,'/material/haus6/bruch-farbe.webp');
      const bank=b.raster[0]-b.fenster.breite/2;
      assert(kanal(bank,.74,0)>48 && kanal(bank,1.1,0)===0);
      assert(kanal(bank,.74,1)>200 && kanal(bank,1.1,1)<50);
      assert(kanal(.05,1.5,1)>230 && kanal(4,1.5,1)<50);
      assert(kanal(bank,.01,3)>240 && kanal(bank,1.1,3)===0);
      assert(kanal(4,1.5+b.traufe,2)>150 && kanal(4,1.5,2)===0);
    }
    if (gruppe==='fest') {
      assert(!shader.fragmentShader.includes('float spalt =') && !shader.fragmentShader.includes('float scholle ='));
      assert(!shader.fragmentShader.includes('distanz<12.'));
      assert.equal(shader.uniforms.uHolzrelief.value.colorSpace,THREE.NoColorSpace);
      assert.equal(shader.uniforms.uHolzfarbe.value.image.src,'/material/haus6/holz-farbe.webp');
      assert.equal(shader.uniforms.uRestrelief.value.image.src,'/material/haus6/rest-relief.webp');
    }
    for (let i=0;i<ort.count;i++) {
      p.fromBufferAttribute(ort,i).applyMatrix4(lage);
      assert(Math.abs(p.y-regen.getY(i))<1e-5);
      const art=Math.round(farbe.getX(i)*255);
      if (art===20) {
        assert(m.transparent && shader.fragmentShader.includes('rasenGlas'));
        if (p.y<b.geschoss) glasEG++; else glasOG++;
      }
      if ((art>=8 && art<=13) || art===26) {
        const u=uv.getX(i)*65535/1024;
        assert(u>=0 && u<=1.00001,'Brett außerhalb des fugenfreien Ausschnitts');
      }
      if (fuellung.getY(i)>0) {
        assert.equal(art,9);
        assert(p.z<=b.breite/2-b.fenster.ruecksprung+.001);
        rahmen++;
      }
      if (fuellung.getZ(i)<.1) innen++;
      if (art===24) {
        assert.equal(fuellung.getZ(i),1);
        gardine++;
      }
      if (art===9 && p.y>unten+.05 && p.y<oben-.05 && p.z>b.breite/2+laube.tiefe-laube.pfosten) {
        bretter.add(Math.round(farbe.getZ(i)*255));
        assert(Math.abs(farbe.getW(i)-(p.y-unten)/(oben-unten))<.003,'Brettlänge über den Zwischenringen');
      }
      if (art===14 && p.y<b.geschoss && p.y>b.geschoss-laube.balken && p.z>b.breite/2+laube.tiefe+.02)
        koepfe.add(Math.round(farbe.getZ(i)*255));
      if (art===5 && Math.abs(farbe.getW(i)*.0255-blatt.dach.falz)<.00001) grat++;
      if (art===29 || art===30) {
        const distanz=([x,z]:number[])=>Math.hypot(x-p.x,z-p.y);
        const {ortM:[x,z]}=b.putz.schaeden.reduce((a,c)=>distanz(a.ortM)<distanz(c.ortM)?a:c);
        const u=uv.getX(i)*65535/1024-4, v=uv.getY(i)*65535/1024-4;
        assert(u>0 && u<1 && v>0 && v<1);
        assert(Math.abs(u-(p.x+.5-Math.round(4*x)/4))<.0008);
        assert(Math.abs(v-(p.y+.5-Math.round(4*z)/4))<.0008);
      }
      if (!kalk || art!==0 || p.z<b.breite/2-.005 || p.y<.03 || p.y>b.geschoss-.03) continue;
      // An der Südwand ist U = x, V = Höhe. Toleranz aus 1/1024 m UV + 16-Bit-Ortsraster.
      // Am Feldstoß gehören zwei verschiedene UV zum selben Ort.
      const v=b.oberflaechen.verteilung;
      const passt = (meter:number,w:number,i:number,feld:number)=>
        Math.abs(meter+4+(feld*v.versatzM[i])%3.7-w*65535/1024)<.0008;
      for (let feld=Math.max(0,Math.floor((p.x-.0008)/v.feldM));feld<=(p.x+.0008)/v.feldM;feld++)
        if (passt(p.x,uv.getX(i),0,feld) && passt(p.y,uv.getY(i),1,feld)) front++;
      dunkel=Math.min(dunkel,himmel.getX(i));
      hell=Math.max(hell,himmel.getX(i));
    }
  });
  assert.deepEqual(netze,new Set(['fest','kalk','glas']));
  assert(glasEG && glasOG,'Beide Geschosse tragen die Spiegelung');
  assert(front>500,'Zusammenhängende Kalkfläche mit aufrechter UV in Metern');
  assert(rahmen>0 && innen>0 && gardine>0,'Rahmen, dunkle Rückwände und belichtete Gardinen im gepackten Haus');
  assert(hell-dunkel>.35);
  assert(bretter.size>40 && koepfe.size>=10,'Eigenständige Brett- und Kopfzuschnitte nach Meshopt');
  assert(grat>0,'18-mm-Falz im gepackten Farbattribut');
}

/** Tragkette nach Meshopt und Knotentransformation. Das Gelände wird auf
 * den Dreiecken des Œntals unter den einzelnen Steinecken abgefragt. */
function pruefeAuflager(gruppe: THREE.Group, l: import('../src/world/hauslage.js').Hauslage,
  feld: import('../src/world/lod.js').HoehenFeld, nah: boolean) {
  gruppe.updateMatrixWorld(true);
  const teile = l.teile.filter(t=>t.art==='Laubenständer' || (nah && t.art==='Regentonne'));
  assert.equal(teile.length,nah ? 4 : 3);
  for (const t of teile) {
    const tonne = t.art==='Regentonne', stein = tonne ? b.stein.tiefe/2 : b.stein.hoehe;
    const unten = new Set<string>(), oben = new Set<string>();
    let holz = Infinity, auslauf = Infinity, deckel = -Infinity;
    gruppe.traverse(o=>{
      if (!(o instanceof THREE.Mesh) || o.geometry.userData.gruppe!=='fest') return;
      const ort = o.geometry.getAttribute('position'), farbe = o.geometry.getAttribute('color');
      const p = new THREE.Vector3();
      for (let i=0;i<ort.count;i++) {
        p.fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
        if (p.x<t.x0-.001 || p.x>t.x1+.001 || p.z<t.z0-.001 || p.z>t.z1+.001) continue;
        const art = Math.round(farbe.getX(i)*255);
        if (art===(tonne ? 12 : 8)) holz=Math.min(holz,p.y);
        if (tonne && (art===18 || art===16)) {
          auslauf=Math.min(auslauf,p.y);
          if (p.y<t.hoehe+3*blatt.rinne.rohr)
            assert(Math.hypot(p.x-blatt.rinne.x,p.z-b.breite/2-blatt.vorplatz.fassstand)<blatt.vorplatz.fass[0]);
        }
        if (art!==4) continue;
        const schluessel = p.x+','+p.z;
        if (p.y<-.001) {
          unten.add(schluessel);
          const [x,z] = l.welt(p.x,p.z);
          for (const {schritt} of LOD_STUFEN.slice(0,2))
            assert(l.y+p.y<hoeheAufFlaeche(feld,x,z,schritt),'Stein reicht nicht ins Gelände');
        }
        if (Math.abs(p.y-stein)<.001) {
          oben.add(schluessel);
          deckel=Math.max(deckel,p.y);
        }
      }
    });
    assert.equal(unten.size,tonne ? 14 : 4);
    assert(oben.size>=4 && Math.abs(holz-deckel)<.001,'Holz liegt auf dem Stein');
    if (tonne) assert(auslauf>t.hoehe && auslauf<t.hoehe+2*blatt.rinne.rohr,'Freier Einlauf über der Tonne');
  }
}

// Schnittgrenzen in m aus ecklaub34.py, freistellen. Grundlage bleibt der
// vollständige Traufzuschnitt. Nur der Stamm trägt die neuen Züge bis oben.
function ecklaubSoll(kennung: 'ecklaub34' | 'ranklaub303' | 'laubinseln307' | 'blattkarte312') {
  const {gruppen,aussenlaub}=trauflaub;
  const grenze=2.42;
  const bleibt=([x,z]:number[])=>x>4 || z<=grenze;
  const triebeM:number[][][]=[];
  const besatz:string[]=[];
  trauflaub.triebeM.forEach((trieb,i)=>{
    if (i && trieb[0][1]>=grenze) return;
    const rest=i===0 ? trieb : trieb.filter(([,z])=>z<=grenze);
    triebeM.push(rest);
    besatz.push(rest.slice(1).map(([,z],j)=>z<=grenze ? gruppen.triebeM[i][j] : '-').join(''));
  });
  return {...trauflaub,[kennung]:kennung==='laubinseln307' || kennung==='blattkarte312' ? Laubinseln1018.parse(inseln) : true,triebeM,
    gruppen:{...gruppen,triebeM:besatz,faecherM:gruppen.faecherM.filter(bleibt),
      kreuzungenM:gruppen.kreuzungenM.filter(bleibt)},
    aussenlaub:{...aussenlaub,polsterM:[],wechselM:[],
      zweigeM:aussenlaub.zweigeM.filter(p=>p[3]<=2.41)}};
}

test('Reihenende 1018 · gepackte Wände, Dielen und freier Gang durch beide Türöffnungen',async t=>{
  Laubgruppen1018.parse(gruppen336);
  Laubgruppen1018.parse(lage348);
  Laubgruppen1018.parse(dach375);
  const ordner=process.env.REIHENPROBE ?? 'public/hausbau';
  const roh=JSON.parse(readFileSync(ordner+'/reihe-1018.json','utf8'));
  const fassung=process.env.REIHENFASSUNG;
  if (fassung!==undefined) {
    assert(process.env.REIHENPROBE && (fassung==='trauflaub' || fassung==='ecklaub34' || fassung==='ranklaub303' || fassung==='laubinseln307' || fassung==='blattkarte312'),
      'REIHENFASSUNG braucht trauflaub, ecklaub34, ranklaub303, laubinseln307 oder blattkarte312 und einen eigenen REIHENPROBE-Ordner');
    assert(roh.efeu?.gruppen && roh.efeu.aussenlaub,'Traufzuschnitt fehlt');
  }
  assert.equal(roh.efeu?.ecklaub34,fassung==='ecklaub34' ? true : undefined,
    'Ecklaub nur mit REIHENFASSUNG=ecklaub34 und passendem Export prüfen');
  assert.equal(roh.efeu?.ranklaub303,fassung==='ranklaub303' ? true : undefined,
    'Ranklaub nur mit REIHENFASSUNG=ranklaub303 und passendem Export prüfen');
  assert.deepEqual(roh.efeu?.laubinseln307,fassung==='laubinseln307' ? inseln : undefined);
  assert.deepEqual(roh.efeu?.blattkarte312,fassung==='blattkarte312' ? inseln : undefined);
  const ecke=fassung==='ecklaub34' || fassung==='ranklaub303' || fassung==='laubinseln307' || fassung==='blattkarte312' ? ecklaubSoll(fassung) : undefined;
  const {Reihenblatt}=await import('../src/data/schema.js');
  const {hauslage}=await import('../src/world/hauslage.js');
  const blatt=Reihenblatt.parse(roh);
  const satz=['nah','mittel','fern'].map(art=>readFileSync(ordner+'/reihe-1018-r8-'+art+'.glb'));
  assert(satz.reduce((summe,d)=>summe+d.length,0)<=3_000_000);
  const stufen=satz.map((d,i)=>{
    const datei=JSON.parse(d.toString('utf8',20,20+d.readUInt32LE(12)));
    if (roh.reihenbau) {
      for(const art of ['EXT_meshopt_compression','KHR_mesh_quantization']) assert(datei.extensionsRequired.includes(art));
      assert.equal(datei.extensionsRequired.includes('EXT_mesh_gpu_instancing'),i===0);
      for(const netz of datei.meshes) for(const teil of netz.primitives) {
        const ort=datei.accessors[teil.attributes.POSITION];
        assert(ort.normalized && ort.componentType!==5126);
        assert(datei.bufferViews[ort.bufferView].extensions.EXT_meshopt_compression);
      }
    }
    return datei.scenes[0].extras;
  });
  const {teile,tritt}=pruefeHausdaten(roh,stufen);
  assert(tritt.some((v,i)=>i%3===1 && Math.abs(v-roh.holz.schalung)<1e-6));
  const ring=welt.gebaeude[1018].punkte.map(meter);
  const [x,z]=ring[3], dx=x-ring[0][0], dz=z-ring[0][1];
  const mitte:[number,number]=[(ring[0][0]+ring[2][0])/2,(ring[0][1]+ring[2][1])/2];
  const y=feld.hausplanum?.platz(welt.gebaeude[1018].punkte)?.y ?? hoeheAufFlaeche(feld,...mitte);
  const lage=hauslage(blatt,mitte,Math.atan2(-dx,dz),ring[3],y,teile,true);
  const {hausanschluss}=await import('../src/world/hausanschluss.js');
  const boden=hausanschluss(welt,feld,[lage]);
  const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
  const {MeshoptDecoder}=await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const aufstand:number[][]=[];
  const kosten:number[]=[];
  let laub=0, karten=0;
  let bruch: THREE.Box3 | undefined;
  if (roh.reihenbau) {
    assert.deepEqual(blatt.reihenlicht,licht1018);
    const sicht=Buffer.from(stufen[0].frontsicht,'base64');
    assert.equal(sicht.length,256**2);
    const probe=(x:number,y:number)=>sicht[Math.floor(y*256/blatt.traufe)*256+Math.floor(x*256/blatt.laenge)];
    // Himmelsanteil an Traufe, Vordach und unter dem Efeu gegen freie Wand.
    for(const [x,y] of [[4.3,6.54],[3.1,2.4],[1,6]]) assert(probe(x,y)<probe(2.2,3.2));
    // Gleicher Lader wie im Spiel, nur die Daten kommen aus dem Probeordner.
    t.mock.method(globalThis,'fetch',async(url:string)=>new Response(Uint8Array.from(
      readFileSync(url.replace('/hausbau/',ordner+'/')))));
    t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
      queueMicrotask(()=>fertig({src:_url,width:2048,height:2048}));
    });
    if (!('self' in globalThis)) {
      Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
      t.after(()=>{Reflect.deleteProperty(globalThis,'self');});
    }
    const parse = lader.parseAsync.bind(lader);
    t.mock.method(GLTFLoader.prototype,'loadAsync',async(url:string)=>parse(Uint8Array.from(readFileSync('public'+url)).buffer,''));
    const paket=await pruefeReihenarchiv(ortslage);
    assert(paket);
    t.after(()=>paket.entsorge());
    const bau=paket.aufstellen(welt,feld)!;
    const modell=bau.haeuser[0].modell;
    assert(modell.garten && modell.laub?.castShadow && modell.laub.receiveShadow);
    assert.equal(modell.laub.parent,null);
    assert(modell.efeu?.karten.castShadow && modell.efeu.karten.receiveShadow);
    const tiefe=modell.efeu.karten.customDepthMaterial;
    assert(tiefe instanceof THREE.MeshDepthMaterial);
    assert.equal(tiefe.map,modell.efeu.karten.material.map);
    for(const n of [modell.efeu.netz,modell.efeu.karten]) {
      const sh={...THREE.ShaderLib.standard,uniforms:{}};
      n.material.onBeforeCompile(sh,{} as THREE.WebGLRenderer);
      assert(sh.fragmentShader.includes('#define GEGENLICHT'));
      assert(sh.fragmentShader.includes('irradiance+=.30*(hinten-vorn)'));
      assert(!sh.fragmentShader.includes('indirectDiffuse *= vColor.g'));
    }
    for(const stufe of modell.stufen) {
      assert.equal(stufe.stoffe.length,3);
      // Ein Prüfstrahl senkrecht zur Wand trifft hinter den leeren
      // Stöcken erst die Querwand. Rechts versetzt, neben der Sprosse.
      for (const [x,y,offen] of [[1.15,1.56,1],[3.1,4.86,1],[5.30,1.56,0]]) {
        const strahl=new THREE.Raycaster(new THREE.Vector3(x,y,blatt.breite/2+1),new THREE.Vector3(0,0,-1));
        const treffer=strahl.intersectObject(stufe.gruppe)[0];
        assert(treffer);
        if (offen) assert(treffer.distance>1+roh.raum.tiefeM,'Offene Laibung bis zum Zimmer');
        else assert(treffer.object instanceof THREE.Mesh && treffer.object.material.transparent);
      }
      for(const m of stufe.stoffe) {
        const sh={...THREE.ShaderLib.standard,uniforms:{}};
        m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
        assert(!sh.fragmentShader.includes('#define HAUS_ABDRUCK'));
        if(!m.transparent) {
          assert(sh.fragmentShader.includes('streuHaus * ao * raumlicht'));
          assert(sh.fragmentShader.includes('fensterblick*offen'));
          assert(sh.fragmentShader.includes('.45 * hausUmgebung) * raumlicht'));
          assert(sh.fragmentShader.includes('kalk+=uKalkVersatz') || sh.fragmentShader.includes('mix(uHolzY.'));
          assert(!sh.fragmentShader.includes('y/(y+.234)'));
        }
      }
    }
    const {tritt,dach}=hausauflage(bau.haeuser[0]);
    tritt.dispose(); dach.dispose();
  }
  for (const [stufe,d] of satz.entries()) {
    const {scene}=await lader.parseAsync(Uint8Array.from(d).buffer,'');
    scene.updateMatrixWorld(true);
    const kern=new THREE.Box3();
    const fuss=[new Set<string>(),new Set<string>()];
    let dreiecke=0, aufrufe=0, tiefe=0;
    let traufe=false, bank=false, gabel=false;
    let blattdreiecke=0;
    scene.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return;
      const g:THREE.BufferGeometry=o.geometry;
      if (o.name==='Efeukarten') {
        assert(!stufe && !karten);
        const uv=g.getAttribute('uv'), ort=g.getAttribute('position');
        karten=g.index!.count/3;
        const p=new THREE.Vector3();
        for(let i=0;i<ort.count;i++) {
          p.fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
          assert(p.z>blatt.breite/2+.03 && p.z<blatt.breite/2+.10);
          assert(p.x>=-.001 && p.x<=blatt.laenge+.001 && p.y>=-.001 && p.y<=blatt.traufe);
          assert(uv.getX(i)>=0 && uv.getY(i)>=0 && uv.getX(i)<=1 && uv.getY(i)<=1);
        }
        return;
      }
      if (o instanceof THREE.InstancedMesh) {
        assert(roh.reihenbau && !stufe && !laub && o.instanceColor);
        const ort=g.getAttribute('position'), m=new THREE.Matrix4(), p=new THREE.Vector3();
        laub=o.count*(g.index?.count ?? ort.count)/3;
        assert(o.count>0 && o.instanceColor.count===o.count);
        let jung=0;
        for(let i=0;i<o.count;i++) {
          o.getMatrixAt(i,m);
          m.premultiply(o.matrixWorld);
          const rahmen=new THREE.Box3();
          for(let j=0;j<ort.count;j++) {
            p.fromBufferAttribute(ort,j).applyMatrix4(m);
            assert(p.z-blatt.breite/2>=.03 && p.z-blatt.breite/2<=.20);
            rahmen.expandByPoint(p);
          }
          jung+=o.instanceColor.getX(i);
          const mass=new THREE.Vector3().setFromMatrixScale(m).x;
          // Der Knotenmaßstab enthält die Meshopt-Entquantisierung.
          const uv=g.getAttribute('uv');
          let oben=0,unten=0;
          for(let j=1;j<ort.count;j++) {
            if(uv.getY(j)>uv.getY(oben)) oben=j;
            if(uv.getY(j)<uv.getY(unten)) unten=j;
          }
          const spitze=p.fromBufferAttribute(ort,unten).applyMatrix4(m);
          const grund=new THREE.Vector3().fromBufferAttribute(ort,oben).applyMatrix4(m);
          assert(mass>0 && grund.y>spitze.y && grund.z<spitze.z);
          assert(spitze.distanceTo(grund)>=.04999 && spitze.distanceTo(grund)<=.09001);
          assert(rahmen.getSize(p).length()<.09*Math.sqrt(3));
        }
        assert(jung>0 && jung<o.count);
        return;
      }
      dreiecke+=g.index!.count/3;
      aufrufe++;
      const ort=g.getAttribute('position'), farbe=g.getAttribute('color');
      const p=new THREE.Vector3();
      if (fassung==='blattkarte312') {
        const uv=g.getAttribute('uv'), index=g.index!;
        const markiert=(i:number)=>Math.round(255*farbe.getX(i))===7 && farbe.getZ(i)>.999;
        const punkt=(i:number)=>new THREE.Vector3().fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
        for (let j=0;j<index.count;j+=3) {
          const ids=[0,1,2].map(k=>index.getX(j+k));
          if (!ids.some(markiert)) continue;
          assert(ids.every(markiert));
          const [a,b,c]=ids.map(i=>new THREE.Vector2(uv.getX(i),uv.getY(i)).multiplyScalar(65535/1024));
          for (const t of [a,b,c]) assert(t.x>=0 && t.x<=1 && t.y>=0 && t.y<=1);
          assert(Math.abs(b.sub(a).cross(c.sub(a)))>0,'Blatt-UV kollabiert');
          const ring=ids.map(punkt);
          for (let k=0;k<3;k++) assert(ring[k].distanceTo(ring[(k+1)%3])<.121,'Wandkante im Blatt');
          blattdreiecke++;
        }
      }
      for (let i=0;i<ort.count;i++) {
        const rolle=Math.round(255*farbe.getX(i));
        if (roh.reihenbau && rolle===6 && farbe.getW(i)===1) {
          p.fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
          assert(p.x>3.77 && p.x<5.86 && p.y>2.76 && p.y<6.13);
          assert(blatt.breite/2-p.z>.02 && blatt.breite/2-p.z<.0402);
          kern.expandByPoint(p);
        }
        if (rolle!==13 && rolle!==7) continue;
        p.fromBufferAttribute(ort,i).applyMatrix4(o.matrixWorld);
        const abstand=p.z-blatt.breite/2;
        if ((fassung==='ranklaub303' || fassung==='laubinseln307' || fassung==='blattkarte312') && rolle===7 && abstand>.1) {
          // Dach und Vordach tragen echtes Moos in derselben Rolle.
          if (fassung==='blattkarte312' && farbe.getZ(i)<.999) continue;
          traufe ||= p.x>3.4 && p.x<3.8 && p.y>6.3;
          bank ||= p.x>2.8 && p.x<3.1 && p.y>3.8 && p.y<4.195;
          gabel ||= p.x>2.15 && p.x<2.392 && p.y>4.4 && p.y<4.7;
        }
        if (rolle===7 && p.y<2 && p.x<2) tiefe=Math.max(tiefe,abstand);
        if (rolle!==13 || p.y>.001 || abstand<-.001) continue;
        const seite=p.x<blatt.tuer.x ? 0 : 1;
        const grund=hoeheAufFlaeche(boden,...lage.welt(p.x,p.z));
        assert(Math.abs(y+p.y-grund)<.001,'Stammfuß auf Geländedreieck');
        fuss[seite].add(p.x+','+p.z);
      }
    });
    if (roh.reihenbau) {
      assert(laub && aufrufe===3 && !kern.isEmpty());
      bruch ??= kern;
      assert(kern.min.distanceTo(bruch.min)<.001 && kern.max.distanceTo(bruch.max)<.001);
      kosten.push(dreiecke);
      const gesamt=karten+dreiecke+(stufe===2 ? 0 : laub);
      assert(karten>0 && gesamt<=[170000,60000,15000][stufe]);
      assert(karten+laub+dreiecke+(kosten[stufe-1] ?? 0)<=170000,'Haus einschließlich Überblendung');
      t.diagnostic(stufe+' '+gesamt+' Dreiecke, '+(aufrufe+(stufe===2 ? 1 : 2))+' Farbpass-Aufrufe');
    } else assert(aufrufe>0 && aufrufe<=[5,3,2][stufe] && dreiecke<=[60000,12000,1500][stufe]);
    if (roh.efeu?.gruppen) {
      const probe = ecke ?? (roh.efeu.aussenlaub ? trauflaub : kernlaub);
      for (const [feld,wert] of Object.entries(probe)) assert.deepEqual(roh.efeu[feld],wert);
      if (!roh.reihenbau) assert(aufrufe<=[3,3,2][stufe] && dreiecke<=[47517,9583,292][stufe]);
    }
    if (roh.efeu?.quelle===bewuchs16.quelle) {
      assert.deepEqual(roh.efeu.rohrM,bewuchs16.rohrM);
      assert(aufrufe<=[4,3,2][stufe] && dreiecke<=[56183,11549,292][stufe]);
    }
    if (fassung==='ranklaub303' || fassung==='laubinseln307' || fassung==='blattkarte312') {
      if (fassung==='blattkarte312') {
        assert(dreiecke<=[38579,8945,292][stufe]);
        assert.equal(blattdreiecke>0,stufe<2);
      }
      if (fassung==='laubinseln307') assert(dreiecke<=[39313,9124,292][stufe]);
      assert.deepEqual([traufe,bank,gabel],Array(3).fill(stufe<2),'Rankenspitzen im gepackten Netz');
    }
    if (!stufe && !roh.reihenbau) assert(tiefe>.20 && tiefe<.30);
    aufstand.push(fuss.map(f=>f.size));
  }
  // Nur der alte öffentliche Satz mit dreieckigem Fuß hat rechts allein die Nahstufe.
  const alt=!process.env.REIHENPROBE && aufstand[0][0]===3;
  assert.deepEqual(aufstand,roh.reihenbau ? [[8,8],[8,8],[8,8]] : alt ? [[3,3],[3,0],[0,0]] : [[8,8],[8,8],[0,0]]);
  const l=hauslage(blatt,mitte,Math.atan2(-dx,dz),ring[3],0,teile,true);
  const k=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false,[],new Map([[1018,l.koerper]]));
  for(let v=blatt.breite/2+1;v>=-blatt.breite/2+1;v-=.03) {
    const p=l.welt(blatt.tuer.x,v);
    assert.deepEqual(k.schiebeRaus(...p,0),p,'Durchgang bei '+v);
  }
  const [wx,wz]=l.welt(1,blatt.breite/2-.1);
  assert(k.trifftKugel(wx,1,wz,.1,0));
});

// D1721. Die Referenz wird von vorlage.py in Blender-Koordinaten gebildet.
// Die Gegenprobe liest die ausgelieferten Dreiecke samt Knoten- und Instanzmatrizen.
test('Siedlung 14 · Kamera, Sonnenbahn und Umrissdeckung der gepackten Szene',async t=>{
  const { existsSync }=await import('node:fs');
  const { inflateSync }=await import('node:zlib');
  const { GLTFLoader }=await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder }=await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const { orientierteHuelle }=await import('../src/world/terrain.js');
  const { himmelslicht }=await import('../src/world/sonnenlauf.js');
  const { waehleZielort }=await import('../src/spiel/zielort.js');
  const akte=JSON.parse(readFileSync('tools/ort/reihe.json','utf8'));
  const { Akte,ortsexport }=await import('../tools/ortlogik.js');
  const fels=Akte.parse(JSON.parse(readFileSync('tools/ort/felsmulde.json','utf8')));
  assert.deepEqual(ortsexport(fels),['.cache/blender/felsmulde/szene4.blend','felsmulde',
    '.cache/blender/felsmulde/terrain.json','pruefen,bauten,boden,pflanzen,bergruecken,bueschel,schatten','public/bauten-ziel']);
  assert.deepEqual(ortsexport(Akte.parse(akte)),[akte.zielbild.blend,'reihe','-','pruefen,bauten,schatten','public/hausbau']);
  const k=akte.kameras[0];
  const { parameter }=waehleZielort('?ziel=reihe&zielkamera=vorlage');
  for(const [name,wert] of new URLSearchParams('region=oental&held=1&musterhaus=2&reihenende=1&wetter=0&pixel=1.5'))
    assert.equal(parameter.get(name),wert);
  assert(!parameter.has('stimmung'),'Globale Spielbeleuchtung beibehalten');
  const haus=welt.gebaeude[akte.hausbau.haus];
  const ring=haus.punkte.map(meter), h=orientierteHuelle(ring);
  const mitte=h.welt((h.minU+h.maxU)/2,(h.minV+h.maxV)/2);
  const y=feld.hausplanum?.platz(haus.punkte)?.y ?? hoeheAufFlaeche(feld,...mitte);
  const dx=ring[3][0]-ring[0][0], dz=ring[3][1]-ring[0][1];
  const drehung=-Math.atan2(-dx,dz), halb=Math.hypot(dx,dz)/2;
  const laenge=((ring[2][0]-ring[3][0])*dz-(ring[2][1]-ring[3][1])*dx)/(2*halb);
  const ort=new THREE.Vector3(mitte[0]-laenge/2*Math.cos(drehung),y,mitte[1]+laenge/2*Math.sin(drehung));
  assert(ort.distanceTo(new THREE.Vector3(akte.ursprung.x,akte.h0,akte.ursprung.z))<.001);
  assert(Math.abs(drehung-akte.hausbau.drehung)<1e-7);
  const aufstellung=new THREE.Matrix4().makeRotationY(drehung).setPosition(ort);
  const weltpunkt=([x,y,z]:number[])=>new THREE.Vector3(x,z,-y).applyMatrix4(aufstellung);
  const [breite,kante]=k.format;
  const winkel=THREE.MathUtils.radToDeg(2*Math.atan(k.sensor*kante/(2*k.brennweite*breite)));
  const kamera=new THREE.PerspectiveCamera(Number(parameter.get('fov')),1);
  const ziel=parameter.get('kamera')!.split(',').map(Number);
  kamera.position.fromArray(ziel);
  const blick=new THREE.Vector3().fromArray(ziel,3);
  kamera.lookAt(blick);
  kamera.updateMatrixWorld(true);
  assert(Math.abs(kamera.fov-winkel)<1e-6);
  assert(kamera.position.distanceTo(weltpunkt(k.ort))<.001);
  assert(blick.distanceTo(weltpunkt(k.blick))<.001);
  assert(Math.abs(winkel-34.14253810)<1e-6);
  assert(kamera.position.distanceTo(new THREE.Vector3(1319.466453,37.132201,-224.989223))<.001);
  assert(blick.distanceTo(new THREE.Vector3(1337.020321,39.352201,-233.282847))<.001);
  // siedlungslicht: Azimut aus der Hausvorgabe, Höhe aus Pixel 136 der HDR-Karte.
  const [u,v]=blatt.licht.richtung;
  const sonne=new THREE.Vector3(u,Math.hypot(u,v)*Math.tan(Math.PI*(.5-136.5/512)),-v)
    .transformDirection(aufstellung);
  const abweichung=(zeit:number)=>THREE.MathUtils.radToDeg(sonne.angleTo(new THREE.Vector3(...himmelslicht(zeit).stand)));
  const zeit=Number(parameter.get('zeit')), rest=abweichung(zeit);
  assert(Math.abs(rest-2.4661564)<.00001);
  for(let i=0;i<1440;i++){
    const licht=himmelslicht(i/1440);
    if(!licht.mond && licht.staerke>0) assert(abweichung(i/1440)>=rest);
  }
  for(const s of [-1,1]) assert(abweichung(zeit+s/86400)>rest);
  t.diagnostic('Tag 0, '+zeit+' · Sonnenabstand '+rest.toFixed(6)+'°');

  type Maske='Haus'|'Öffnungen'|'Putzbruch'|'Efeu'|'Blätter';
  const vorlage:Record<Maske,string>=JSON.parse(readFileSync('tests/vorlagen/vorlage-masken.json','utf8'));
  const leer=()=>new Uint8Array(kante*kante);
  const ist:Record<Maske,Uint8Array>={Haus:leer(),Öffnungen:leer(),Putzbruch:leer(),Efeu:leer(),Blätter:leer()};
  const projektion=new THREE.Matrix4().multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse).multiply(aufstellung);
  const punkt=(p:THREE.Vector3)=>{
    const q=p.clone().applyMatrix4(projektion);
    return new THREE.Vector2((1+q.x)*kante/2,(1-q.y)*kante/2);
  };
  // Pixelmitten und halb offene Kanten, unabhängig vom Drehsinn der Dreiecke.
  function zeichne(ziel:Uint8Array,d:THREE.Vector2[],wert=1) {
    const y=d.map(p=>p.y);
    for(let j=Math.max(0,Math.ceil(Math.min(...y)-.5));j<Math.min(kante,Math.ceil(Math.max(...y)-.5));j++){
      const h=j+.5;
      let l=Infinity,r=-Infinity;
      for(let i=0;i<d.length;i++){
        const a=d[i],b=d[(i+1)%d.length];
        if((a.y>h)===(b.y>h)) continue;
        const x=a.x+(b.x-a.x)*(h-a.y)/(b.y-a.y);
        l=Math.min(l,x); r=Math.max(r,x);
      }
      if(l<r && r>0 && l<kante) ziel.fill(wert,j*kante+Math.max(0,Math.ceil(l-.5)),j*kante+Math.min(kante,Math.ceil(r-.5)));
    }
  }
  // Die Öffnungen sind die Lücken im äußeren Putz. Einbauten und innere
  // Leibungen zählen nicht zum Rohbaumaß. Den Bruch-Einsatz dabei mitfüllen.
  assert.equal(haus.ebenen,2);
  const traufe=JSON.parse(readFileSync('public/world/oental-lod2.json','utf8'))[akte.hausbau.haus].t;
  const oben=traufe-blatt.dach.schalung;
  zeichne(ist.Öffnungen,[[0,0],[laenge,0],[laenge,oben],[0,oben]].map(([x,y])=>punkt(new THREE.Vector3(x,y,halb))));
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Node braucht für eingebettete WebP einen Bildempfänger. Die Geometrie
  // wird unverändert dekodiert. Diese Probe macht keine Aussage zur Farbe.
  if (!('self' in globalThis)) {
    Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
    t.after(()=>{Reflect.deleteProperty(globalThis,'self');});
  }
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({src:_url,width:1,height:1}));
  });
  const mitHaus=existsSync('public/hausbau/reihe-bauten.glb');
  const anfragen:string[]=[];
  t.mock.method(globalThis,'fetch',async(url:string)=>{
    const pfad='public'+url.split('?')[0];
    anfragen.push(pfad);
    return existsSync(pfad) ? new Response(Uint8Array.from(readFileSync(pfad))) : new Response(null,{status:404});
  });
  const suche='?musterhaus=2&reihenende=1';
  if(!mitHaus) {
    t.mock.method(console,'warn',()=>{});
    assert.equal(await ladeMusterhaeuser('oental',ortslage,quelle,suche),undefined);
    assert.deepEqual(anfragen,['public/hausbau/register.json']);
  } else {
    t.mock.method(GLTFLoader.prototype,'loadAsync',async(url:string)=>
      lader.parseAsync(Uint8Array.from(readFileSync('public'+url.split('?')[0])).buffer,''));
    const paket=await ladeMusterhaeuser('oental',ortslage,quelle,suche);
    assert(paket,'Echte Hausdaten im Spiel laden');
    t.after(()=>paket.entsorge());
    const bau=paket.aufstellen(welt,feld);
    assert(bau && bau.haeuser.length===1);
    const haus=bau.haeuser[0];
    assert.equal(haus.lage.b.spiel.gebaeude,akte.hausbau.haus);
    assert(haus.modell.vorlage && haus.modell.garten && haus.modell.stufen.length===1);
    // Waldbäume vor der Fassade nehmen dem Efeu die Sonne, Büsche dort bleiben stehen.
    const kronen=[[1320.8,-217.5],[1311.9,-203.3]];
    for(const [x,z] of kronen) assert(haus.lage.lokal(x!,z!)[1]!>18,'Probebaum steht nicht vor dem Haus');
    const vorn:PropInstanz[]=kronen.flatMap(([x,z])=>(['laubbaum','busch'] as const).map(art=>
      ({art,position:[x!,0,z!] as [number,number,number],drehung:0,variante:0,skalierung:1})));
    const uebrig=bau.pflanzen(bau.haeuser,vorn,bau.feld).filter(p=>vorn.includes(p));
    assert.deepEqual(uebrig.map(p=>p.art),['busch','busch']);
    assert(haus.modell.teile.some(t=>t.art==='Tuerblatt'));
    // D1752: `transmission` zeichnet die ganze Szene ein zweites Mal. Die Scheiben mischen den Raum dahinter ein.
    const scheiben=haus.modell.stufen[0].stoffe.filter(m=>m.name.endsWith('_Glas'));
    assert.equal(scheiben.length,6);
    for(const m of scheiben) {
      assert(m instanceof THREE.MeshPhysicalMaterial && m.transmission===0 && m.transparent && !m.depthWrite && m.side===THREE.FrontSide);
      const sh={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};
      m.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms,undefined as unknown as THREE.WebGLRenderer);
      const durch=sh.fragmentShader.indexOf('float durchGlas'), deckung=sh.fragmentShader.indexOf('diffuseColor.a = 1.-offenScheibe');
      assert(durch>0 && deckung>durch && deckung<sh.fragmentShader.indexOf('#include <opaque_fragment>'));
      // D1757: Die Scheibe spiegelt die Aufnahme vor dem Haus und kennt die Höhe des Vorplatzes.
      const u=sh.uniforms as Record<string,{value:unknown}>;
      assert(u.uGlasBild===GLASPROBE.karte && u.uGlasOrt===GLASPROBE.mitte && u.uGlasBereit===GLASPROBE.bereit);
      assert.equal(u.uGlasBoden.value,haus.lage.y);
      const spiegel=sh.fragmentShader.indexOf('textureLod(uGlasBild');
      assert(spiegel>durch && spiegel<deckung);
    }
    const {dach,tritt}=hausauflage(haus);
    assert(dach.attributes.position.count>0 && tritt.attributes.position.count>0);
    dach.dispose();
    tritt.dispose();
    assert(!anfragen.some(p=>p.includes('-r8-')));
  }
  if (process.env.REIHENABNAHME==='1') assert(mitHaus,'Gepacktes Haus fehlt. Zuerst die Ortkette ausführen.');
  for(const teil of mitHaus ? ['efeu','bauten'] : ['efeu']){
    const daten=readFileSync('public/hausbau/reihe-'+teil+'.glb');
    const kopf=JSON.parse(daten.toString('utf8',20,20+daten.readUInt32LE(12)));
    for(const art of ['EXT_meshopt_compression','KHR_mesh_quantization']) assert(kopf.extensionsRequired.includes(art));
    const {scene}=await lader.parseAsync(Uint8Array.from(daten).buffer,'');
    scene.updateMatrixWorld(true);
    let zahl=0;
    scene.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return;
      const g:THREE.BufferGeometry=o.geometry, p=g.getAttribute('position');
      assert(p.normalized && !(p.array instanceof Float32Array));
      let teilknoten:THREE.Object3D=o;
      while(teilknoten.parent && teilknoten.parent!==scene) teilknoten=teilknoten.parent;
      const name=teilknoten.userData.name ?? teilknoten.name;
      const rinde=/^(Efeu|Rohrefeu|Seitentriebe)/.test(name);
      const spreite=teil==='efeu';
      if(spreite) assert(o instanceof THREE.InstancedMesh && o.count===4061);
      if(mitHaus){
        if(!spreite) assert(o.material.map && o.material.normalMap && o.material.roughnessMap,'Backkarten fehlen an '+name);
        const ao=o instanceof THREE.InstancedMesh ? o.instanceColor : g.getAttribute('_himmel');
        assert(ao && ao.count===(spreite ? 4061 : p.count),'Verdeckung fehlt an '+name);
        for(let i=0;i<ao.count;i++) assert(ao.getX(i)>=0 && ao.getX(i)<=1,'Verdeckung außerhalb 0…1 an '+name);
      }
      const matrix=new THREE.Matrix4();
      const anzahl=o instanceof THREE.InstancedMesh ? o.count : 1;
      for(let i=0;i<anzahl;i++){
        if(o instanceof THREE.InstancedMesh) o.getMatrixAt(i,matrix);
        matrix.premultiply(o.matrixWorld);
        const ecken=Array.from({length:p.count},(_,j)=>new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(matrix));
        const bild=ecken.map(punkt);
        for(let j=0;j<(g.index?.count ?? p.count);j+=3){
          zahl++;
          const index=[j,j+1,j+2].map(k=>g.index?.getX(k) ?? k);
          const d=index.map(k=>bild[k]);
          zeichne(rinde || spreite ? ist.Efeu : ist.Haus,d);
          if(spreite) zeichne(ist.Blätter,d);
          if((name==='Mauer' || name==='Putzbruch') && index.every(k=>ecken[k].z>halb-blatt.mauer/2)) {
            // Das Lichtraster (D1753) teilt auch die Leibungen. Quer stehende Flächen gehören nicht zum äußeren Putz.
            const [a,b,c]=index.map(k=>ecken[k]), lot=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
            if(name!=='Mauer' || Math.abs(lot.z)>.7) zeichne(ist.Öffnungen,d,0);
            // szenenexport.atlas_zuordnen fasst genau Bruchkante,
            // Unterputz und Ziegelkern zu einer Primitive zusammen.
            if(o.material.name==='Putzbruch_Bruch') zeichne(ist.Putzbruch,d);
          }
        }
      }
    });
    t.diagnostic(teil+' · '+zahl+' Dreiecke');
    assert.equal(zahl,teil==='efeu' ? 4061*6 : akte.hausbau.bestand.dreiecke-akte.hausbau.bestand.doppelt+akte.hausbau.bestand.raster-4061*6);
  }
  const gruppen:Maske[]=mitHaus ? ['Blätter','Efeu','Haus','Öffnungen','Putzbruch'] : ['Blätter'];
  if(!mitHaus) t.diagnostic('Hausexport steht aus. Nur die Einzelblätter sind geprüft.');
  const verfehlt:Maske[]=[];
  for(const name of gruppen){
    const soll=inflateSync(Buffer.from(vorlage[name],'base64'));
    assert.equal(soll.length,ist[name].length);
    let schnitt=0,gesamt=0;
    for(let i=0;i<soll.length;i++){
      schnitt+=soll[i]&ist[name][i];
      gesamt+=soll[i]|ist[name][i];
    }
    t.diagnostic(name+' · '+schnitt+'/'+gesamt+' px · '+(100*schnitt/gesamt).toFixed(4)+' %');
    if(!gesamt || schnitt/gesamt<.97) verfehlt.push(name);
  }
  assert.equal(verfehlt.length,0,'Unter 97 % Deckung bei '+verfehlt.join(', '));
});

// D1761. Dieselbe Kette wie am Reihenende, der Anschluss an Tritt und Kollision bleibt der des Hausblatts.
test('Försterhaus aus der Blender-Vorlage steht auf seinem Grundriss, auch neben dem Reihenende', async t=>{
  const { GLTFLoader }=await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder }=await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const { Akte }=await import('../tools/ortlogik.js');
  const akte=Akte.parse(JSON.parse(readFileSync('tools/ort/foersterhaus.json','utf8')));
  if (!('self' in globalThis)) {
    Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
    t.after(()=>{Reflect.deleteProperty(globalThis,'self');});
  }
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({src:_url,width:1,height:1}));
  });
  t.mock.method(globalThis,'fetch',async(url:string)=>new Response(Uint8Array.from(readFileSync('public'+url.split('?')[0]))));
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  t.mock.method(GLTFLoader.prototype,'loadAsync',async(url:string)=>
    lader.parseAsync(Uint8Array.from(readFileSync('public'+url.split('?')[0])).buffer,''));
  const warnungen=t.mock.method(console,'warn',()=>{});
  for (const [suche,nummern] of [['',[1683]],['?musterhaus=2&foerstervorlage=1&reihenende=1',[1683,1018]]] as const) {
    const paket=await ladeMusterhaeuser('oental',ortslage,quelle,suche);
    assert.equal(warnungen.mock.callCount(),0,'Dreieckszahl, Register und Akte passen zusammen');
    assert(paket);
    t.after(()=>paket.entsorge());
    const bau=paket.aufstellen(welt,feld);
    assert.deepEqual(bau?.haeuser.map(h=>h.lage.b.spiel.gebaeude),nummern);
    const {lage,modell}=bau!.haeuser[0]!;
    const [x,z]=lage.welt(0,0);
    assert(Math.hypot(x-akte.ursprung.x,z-akte.ursprung.z,lage.y-akte.h0)<.001);
    assert(Math.abs(lage.drehung-akte.hausbau!.drehung)<1e-7);
    // Eine schwarze Laube hieß: Das Licht wurde an verdeckten Ecken gemessen.
    const laube=modell.stufen[0]!.gruppe.getObjectByName('Laube')!, vorn:number[]=[];
    laube.updateWorldMatrix(true,true);
    laube.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return;
      const g=o.geometry as THREE.BufferGeometry, licht=g.getAttribute('_umlicht'), n=g.getAttribute('normal');
      for(let i=0;i<n.count;i++) if(n.getZ(i)>.7) vorn.push(licht.getY(i));
    });
    vorn.sort((a,b)=>a-b);
    assert(vorn.length>500 && vorn[Math.floor(vorn.length/2)]!>.1,'Laube zu dunkel gebacken');
    // D1816. Hinter jeder Scheibe liegt ein Raum. Licht brennt abends nur in der bewohnten Stube im Erdgeschoss, am Tag nirgends.
    const raum=modell.stufen[0]!.gruppe.getObjectByName('Fensterraum') as THREE.Mesh, lampe=raum.geometry.getAttribute('raumLampe'), ecke=raum.geometry.getAttribute('position');
    assert(ecke.count>=4*8,'Fenster ohne Raum');
    let hell=0;
    for(let i=0;i<ecke.count;i++) if(lampe.getW(i)>0) { hell++; assert(ecke.getY(i)<2.6 && ecke.getX(i)<8,'Lampe in einem unbewohnten Raum'); }
    assert(hell>=8 && hell<=.5*ecke.count);
    for(const [fenster,soll] of [[.12,0],[.20,0],[.45,1],[.86,1]] as const) { stelleStubenlicht(fenster); assert.equal(STUBENLICHT.value,soll); }
    // D1765. Bewuchs aus der Blender-Szene: vollständig geladen, der Antritt zur Tür bleibt frei, Kies und Saum des Hauses bestehen weiter.
    const garten=modell.garten;
    assert(garten && 'staemme' in garten);
    assert(bau!.feld.hausboden);
    const gruen=garten.baue(lage,bau!.feld,{value:0},false,()=>{},krautMaterial);
    t.after(()=>gruen.entsorge());
    const zahl=new Map<string,number>(), m=new THREE.Matrix4(), p=new THREE.Vector3();
    for(const n of gruen.gruppe.children) if(n instanceof THREE.InstancedMesh) {
      const art=n.name.split(/[-_0-9]/)[0]!;
      zahl.set(art,(zahl.get(art)??0)+n.instanceMatrix.count);
      for(let i=0;i<n.instanceMatrix.count;i++) {
        n.getMatrixAt(i,m);
        const [u,v]=lage.lokal(p.setFromMatrixPosition(m).x,p.z);
        assert(Math.abs(u-b.tuer.x)>.7 || v<b.breite/2 || v>b.breite/2+2.3,n.name+' steht vor der Tür');
      }
    }
    t.diagnostic([...zahl].map(z=>z.join(' ')).join(' · '));
    for(const [art,mindest] of [['mittel',5000],['nessel',50],['farn',40],['baum',20],['strauch',60]] as const)
      assert((zahl.get(art)??0)>=mindest,art+' fehlt');
  }
});
