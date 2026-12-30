/** D1721. Der echte Export und der GLTFLoader im Speicher. Runde 8 prüft den gepackten Satz aus public. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import blatt from '../content/hausblaetter/foersterhaus.json';
import ort from '../content/orte/dorf-foerster.json';
import bewohner from '../content/bewohner/dorf-foerster.json';
import zuschnitt from '../content/hausblaetter/zuschnitte/siedlung-1018.json';
import { Reihenende, Hausblatt } from '../src/data/schema.js';
import { hausauflage, ladeMusterhaeuser } from '../src/scenes/Hausmodell.js';
import { musterhausRunde } from '../src/spiel/region.js';
import { TUERAKTION, waehleAktion } from '../src/spieler/aktionsblick.js';
import { baueKollision, SPIELER_RADIUS } from '../src/spieler/kollision.js';
import { Kameradach } from '../src/spieler/kameradach.js';
import { zerlegeBaender } from '../src/world/baender.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { himmelsfenster, SCHATTENANTEIL, STREUFAKTOR, streulichtAmHaus } from '../src/world/hauslicht.js';
import { GLAS_F0, spiegelbaeume } from '../src/world/hausglas.js';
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
  const r = Reihenende.parse(zuschnitt);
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
  assert.deepEqual(['','?musterhaus=0','?musterhaus=1','?musterhaus=2','?musterhaus=3'].map(musterhausRunde),[0,0,0,2,0]);
  assert(!Hausblatt.safeParse({...blatt,spiel:{...b.spiel,stufenM:[10,5,50,100]}}).success);
  assert.throws(()=>pruefeHausdaten(blatt,[]));
  assert.throws(()=>pruefeHausdaten(blatt,['nah','mittel','fern'].map(stufe=>({stufe,blatt:{...blatt,saat:1}}))),/passen/);
  const anfragen = t.mock.method(globalThis,'fetch',async()=>new Response('<html></html>'));
  t.mock.method(console,'warn',()=>{});
  for (const suche of ['','?musterhaus=0','?musterhaus=1','?musterhaus=3'])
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

test('Reihenende 1018 · gepackte Wände, Dielen und freier Gang durch beide Türöffnungen',async()=>{
  const roh=JSON.parse(readFileSync('public/hausbau/reihe-1018.json','utf8'));
  const {Reihenblatt}=await import('../src/data/schema.js');
  const {hauslage}=await import('../src/world/hauslage.js');
  const blatt=Reihenblatt.parse(roh);
  const stufen=['nah','mittel','fern'].map(art=>{
    const d=readFileSync('public/hausbau/reihe-1018-r8-'+art+'.glb');
    return JSON.parse(d.toString('utf8',20,20+d.readUInt32LE(12))).scenes[0].extras;
  });
  const {teile,tritt}=pruefeHausdaten(roh,stufen);
  assert(tritt.some((v,i)=>i%3===1 && Math.abs(v-roh.holz.schalung)<1e-6));
  const ring=welt.gebaeude[1018].punkte.map(meter);
  const [x,z]=ring[3], dx=x-ring[0][0], dz=z-ring[0][1];
  const l=hauslage(blatt,[(ring[0][0]+ring[2][0])/2,(ring[0][1]+ring[2][1])/2],Math.atan2(-dx,dz),ring[3],0,teile,true);
  const k=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false,[],new Map([[1018,l.koerper]]));
  for(let v=blatt.breite/2+1;v>=-blatt.breite/2+1;v-=.03) {
    const p=l.welt(blatt.tuer.x,v);
    assert.deepEqual(k.schiebeRaus(...p,0),p,'Durchgang bei '+v);
  }
  const [wx,wz]=l.welt(1,blatt.breite/2-.1);
  assert(k.trifftKugel(wx,1,wz,.1,0));
});
