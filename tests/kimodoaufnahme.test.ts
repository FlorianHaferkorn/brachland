/** D1463, kimodo33. Die gespielte Mischung und das fertige Bild am
 * selben gepackten Skelett bei 60 Hz. Kein nachträglicher Phasenabgleich. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial, AnimationMixer, Euler, Quaternion as Q, Vector3 as V, type Object3D, type AnimationClip } from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import A from '../content/anatomie.json';
import axt from '../content/waffen/axt.json';
import griffe from '../src/kampf/griffe.json';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { axtblende } from '../src/spieler/kimodowaffe.js';
import { kopfGegenBrust } from '../src/spieler/kimodoblick.js';
import { Drallknochen, handdrall } from '../src/spieler/unterarm.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { gelenkclip } from '../src/spieler/kimodogelenke.js';
import { kimodolauf } from '../src/spieler/kimodolauf.js';
import { anatomielauf } from './anatomielauf.js';

// Je Seite zwei Einheitsvektoren und der Ort des Handgelenks in mm
// vor der Kontaktkorrektur. Dieselbe T-Pose und dieselbe Uhr wie mess.py.
// Feste Zeit eines Spielbilds, nicht die laufende Bildrate.
const SPIELBILD=1/60;
const handtempo=(bahn:V[],schritt:number)=>Math.max(...bahn.map((v,j)=>j&&j%schritt===0?v.distanceTo(bahn[j-schritt])/(schritt/120):0));
const kontakt=(zeiten:[string,number][])=>zeiten.find(([p])=>p==='aktiv')?.[1];
const imTreffer=(k:number|undefined,h:{vorlauf:number;bildweg:number})=>k!==undefined && k>=h.vorlauf-1e-3 && k<=h.vorlauf+h.bildweg+1e-3;
const handInTakt=(ist:number,tempo:number)=>ist<=1.2*tempo;
const holz=new Map<string,{ausholen:number;handbahn:V[][];zeiten:[string,number][];referenz:number[][];auf:number[][];vorlauf:number;tempo:number;ist:number;grad:number;
  fuss:number;wo?:string;quer:number;ende:number;bildweg:number;bilder:number;letzte:number;kontakt?:number;vorher:V[];anker:(V|undefined)[]}>();
// Mitte der linken Faust im Schräggriff 0,6, wie die Übertragung im Bau.
const linksAxt=griffe.kimodo['w-waldlaeufer-fein+mass'].axt.l;
const faustLinks=new V().fromArray(linksAxt.quer.ort).lerp(new V().fromArray(linksAxt.ort),.6);
const aufnahmen=new Map<string,AnimationClip>();
// CMU am übertragenen Aufnahmerig, vor Kimodo, unabhängig vom Spieltempo.
// Segmentmassen und Schwerpunkte nach Winter wie in .cache/bewegung/axt/schwer.py.
// Pro Flug am höchsten Schwerpunkt eine zentrale Differenz über 2/5
// des Schritts. Der Abstand skaliert mit dem Zyklus, die Zeit aus der GLB.
{
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const daten=readFileSync('public/figuren/held/held-clips-sprung.glb');
  const bank=await lader.parseAsync(Uint8Array.from(daten).buffer,'');
  assert.ok(bank.parser.json.extensionsRequired.includes('EXT_meshopt_compression'));
  for(const [name,schritte] of [['Auf_Lauf09',4],['Auf_Sprint',2]] as const) {
    const clip=bank.animations.find(c=>c.name===name)!;
    const quelle=bank.parser.json.animations[bank.animations.indexOf(clip)];
    for(const kanal of quelle.channels) if(kanal.target.path==='rotation') {
      const spur=bank.parser.json.accessors[quelle.samplers[kanal.sampler].output];
      assert.ok(spur.normalized && spur.componentType===5122);
    }
    if(name==='Auf_Sprint') {
      for(const [nr,daten] of [...axt.kimodo.leicht,axt.kimodo.schwer].entries()) {
        const i=bank.animations.findIndex(c=>c.name===daten.clip);
        const quelleHolz=bank.parser.json.animations[i];
        const {hz,referenz,boden:auf,...schnitt}=quelleHolz.extras;
        assert.deepEqual(schnitt,daten);
        assert.equal(hz,120);
        assert.equal(referenz.length,daten.vorlauf+daten.aktiv+daten.erholung+1);
        assert.ok(Math.abs(bank.animations[i].duration*hz+1-referenz.length)<1e-4);
        const index=quelleHolz.channels.find((c:{target:{path:string}})=>c.target.path==='rotation').sampler;
        const spur=bank.parser.json.accessors[quelleHolz.samplers[index].output];
        assert.ok(spur.normalized && spur.componentType===5122);
        // Handweg der Aufnahme in der Welt. Der Clip steht um den Vorschritt der Regel zurück,
        // mit ihm liegt das Becken wieder auf dem gemessenen Weg der Aufnahme.
        const ab=('schrittAb' in daten?daten.schrittAb:undefined)??2/3;
        const regelweg=(j:number)=>daten.schritt*Math.max(0,Math.min(1,(j-daten.vorlauf*ab)/(daten.vorlauf*(1-ab)+daten.aktiv)));
        const handbahn=[6,15].map(k=>referenz.map((r:number[],j:number)=>new V().fromArray(r,k).divideScalar(1000).sub(new V(0,0,regelweg(j)))));
        const tempo=Math.max(...handbahn.map(b=>handtempo(b,2)));
        assert.equal(auf.length,referenz.length);
        holz.set(daten.clip,{handbahn,zeiten:[],referenz,auf,tempo,vorlauf:daten.vorlauf,grad:0,ist:0,fuss:0,quer:0,ende:0,
          // Clipschlüssel je Spielbild in der Aktivzeit
          ausholen:(axt.leicht[nr]??axt.schwer).vorlauf,bildweg:daten.aktiv*SPIELBILD/(axt.leicht[nr]??axt.schwer).aktiv,bilder:0,letzte:Infinity,vorher:[],anker:[]});
      }
      const {cmu,von,bis,hz}=quelle.extras;
      assert.deepEqual([cmu,von,bis,hz],['104_53',209,286,120]);
      assert.ok(Math.abs(clip.duration-(bis-von)/hz)<1e-6);
    } else {
      assert.equal(clip.tracks[0].times.length,89);
      assert.ok(Math.abs(clip.duration-1.4)<1e-6);
    }
    aufnahmen.set(name,clip);
    const mixer=new AnimationMixer(bank.scene);
    mixer.clipAction(clip).play();
    const n=Math.round(clip.duration*120),d=Math.round(n/(5*schritte));
    const y=(k:string)=>bank.scene.getObjectByName(k)!.getWorldPosition(new V()).y;
    const teil=(a:string,b:string,u:number)=>y(a)*(1-u)+y(b)*u;
    const folge=Array.from({length:n},(_,i)=>{
      mixer.setTime(i*clip.duration/n);
      let h=.497*teil('pelvis','neck_01',.5)+.081*y('Head');
      for(const s of ['_l','_r']) h+=.028*teil('upperarm'+s,'lowerarm'+s,.436)
        +.022*teil('lowerarm'+s,'hand'+s,.43)+.1*teil('thigh'+s,'calf'+s,.433)
        +.0465*teil('calf'+s,'foot'+s,.433)+.0145*teil('foot'+s,'ball'+s,.5);
      return {h,ballen:Math.min(y('ball_l'),y('ball_r'))};
    });
    const boden=Math.min(...folge.map(b=>b.ballen));
    const hoehe=(i:number)=>folge[(i+n)%n].h;
    const flug=folge.flatMap(({h,ballen},i)=>{
      if(ballen<=boden+.03 || h<hoehe(i-1) || h<=hoehe(i+1))return [];
      return [(2*h-hoehe(i-d)-hoehe(i+d))/(d*clip.duration/n)**2];
    });
    assert.equal(flug.length,schritte,name+' Zahl der Flugphasen');
    const richtig=(g:number)=>g>=7 && g<=18;
    for(const g of flug) {
      assert.ok(richtig(g),name+' Fallbeschleunigung '+g+' m/s²');
      assert.ok(!richtig(4*g),name+' doppelte Bildrate übersehen');
    }
    console.log(name,'Fallbeschleunigung je Flug in m/s²',flug.map(g=>g.toFixed(2)));
  }
}

const kurz=(w:number)=>Math.atan2(Math.sin(w),Math.cos(w));
const hoch=new V(0,1,0);
function pose(figur:Object3D) {
  const kn=(n:string)=>figur.getObjectByName(n)!;
  const ort=(n:string)=>kn(n).getWorldPosition(new V());
  const welt=(n:string)=>kn(n).getWorldQuaternion(new Q()).normalize();
  const richtung=(n:string)=>ort(n+'_r').sub(ort(n+'_l')).setY(0).normalize();
  const quer=richtung('thigh'),vor=hoch.clone().cross(quer);
  const links=ort('upperarm_l'),rechts=ort('upperarm_r');
  const mitte=links.clone().lerp(rechts,.5);
  const g=kopfGegenBrust(welt('spine_03'),welt('Head'));
  const e=new Euler().setFromQuaternion(g,'YXZ');
  const winkel:Record<string,number>={
    Nicken:e.x,Neigen:e.z,Drehen:e.y,
    Schulter:Math.atan2(richtung('upperarm').dot(vor),richtung('upperarm').dot(quer)),
  };
  // Für die zweite Differenz im geraden Lauf gilt wie im Film die
  // feste Laufrichtung −Z. Das Becken dreht sich dabei mit jedem Schritt.
  const schulter=richtung('upperarm');
  const gang:Record<string,number>={Schulter:Math.atan2(-schulter.z,schulter.x)};
  const hand:Record<string,number>={};
  for(const s of ['l','r']) {
    const vz=s==='l'?1:-1;
    const elle=ort('lowerarm_'+s),h=ort('hand_'+s),oben=elle.clone().sub(ort('upperarm_'+s)).normalize();
    winkel['vor_'+s]=Math.atan2(oben.dot(vor),-oben.y);
    winkel['ab_'+s]=Math.asin(Math.max(-1,Math.min(1,-vz*oben.dot(quer))));
    winkel['Elle_'+s]=oben.angleTo(h.clone().sub(elle));
    gang['vor_'+s]=Math.atan2(-oben.z,-oben.y);
    gang['ab_'+s]=Math.asin(Math.max(-1,Math.min(1,-vz*oben.x)));
    gang['Elle_'+s]=winkel['Elle_'+s];
    // D1351. Drallknochen folgt der Hand beim Aktualisieren der Matrix.
    const ende=kn('unterarm_ende_'+s);
    assert.ok(ende instanceof Drallknochen);
    const drall=handdrall(kn(ende.hand).quaternion,ende.ruheInvers,ende.achse,0);
    const basis=new Q().setFromAxisAngle(hoch,-vz*A.ellbogen.achse*GRAD);
    const scharnier=basis.clone().invert().multiply(kn('lowerarm_'+s).quaternion).multiply(basis);
    const rest=new Euler().setFromQuaternion(scharnier,'XZY').y;
    winkel['Drall_'+s]=kurz(vz*(drall+rest)+A.ellbogen.achse*GRAD);
    hand[s]=-vz*h.sub(mitte).dot(quer);
  }
  // In der Welt prüfen. Der Kopf relativ zur Brust allein würde
  // eine seitliche Neigung der gesamten Wirbelsäule übersehen.
  const koerper:Record<string,number>={};
  for(const [name,von,bis] of [['Rumpf','pelvis','neck_01'],['Kopf','neck_01','Head']]) {
    const achse=ort(bis).sub(ort(von));
    koerper[name+' seitlich']=Math.atan2(achse.x,achse.y);
    koerper[name+' vorn']=Math.atan2(-achse.z,achse.y);
    koerper[name+' Drehung']=new Euler().setFromQuaternion(welt(name==='Rumpf'?'spine_03':bis),'YXZ').y;
  }
  return {winkel,hand,halb:links.distanceTo(rechts)/2,koerper,gang};
}
type Pose=ReturnType<typeof pose>;
type Bild={nr:number;soll:Pose;ist:Pose;neigung?:number;eingeschwungen:boolean};
const folgen=new Map<string,Bild[]>();
// Gepackte Aufnahme auf dem Vergleichsrig vor der Laufzeitkorrektur.
// 09_04/06 mit den gleichen Scharnieren, Spiegelung und Blickkorrektur.
// Ab Vollsprint nur die Arme direkt aus 104_53 in derselben Fußphase.
const vergleichslader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
vergleichslader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new MeshStandardMaterial()}));
const rig=(await vergleichslader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/w-waldlaeufer-fein.glb')).buffer,'')).scene;
menschlicheMasse(rig,'w');
bereiteSkelett(rig,'w');
const quelleSprint=aufnahmen.get('Auf_Sprint')!;
const quelleLauf=aufnahmen.get('Auf_Lauf09')!;
assert.deepEqual(FIGUR.kimodo.lauf.haltung.spiegeln,[.22,.70]);
assert.deepEqual(FIGUR.kimodo.lauf.haltung.blickGrad,[0,21]);
const vergleich=new AnimationMixer(rig);
const lauf=gelenkclip(kimodolauf(quelleLauf,quelleLauf,rig),rig);
vergleich.clipAction(lauf).play();
const arme=gelenkclip(quelleSprint,rig);
arme.tracks=arme.tracks.filter(t=>/^(clavicle|upperarm|lowerarm|hand)_/.test(t.name));
const sprint=new AnimationMixer(rig);
sprint.clipAction(arme).play();
let verglichen=0;
let quelle:Pose|undefined;
await anatomielauf((name,w,nr,figur,art,blick,phase,tritt,tempo,clip,waffe,ruhe,roh)=>{
  assert.ok(quelle,'Kein gleichzeitiges Mixerbild');
  const h=holz.get(clip);
  if(h && art==='hieb') {
    const zeit=roh.clipzeit!,j=Math.round(zeit*120),j0=Math.floor(zeit*120+1e-6);
    // Die Marke liegt genau auf dem Beginn der Aktivzeit, gezeigt wird das erste Bild danach.
    if(h.kontakt===undefined){h.zeiten.push([phase,zeit*120]);h.kontakt=kontakt(h.zeiten);}
    const ort=(n:string)=>figur.getObjectByName(n)!.getWorldPosition(new V());
    const invers=figur.getWorldQuaternion(new Q()).invert();
    // Nach der Blende hält die linke Faust das Stielende, 58 cm hinter dem Griffpunkt.
    // Die Blende läuft in Spielzeit, der Clip eilt ihr durch den Bremsanteil voraus.
    // Jeder neue Hieb beginnt an anderer Stelle der Probefolge.
    if(zeit<h.letzte)h.vorher=[];
    h.bilder=zeit<h.letzte?1:h.bilder+1;
    h.letzte=zeit;
    // Die Blende endet spätestens mit dem Vorlauf der Regel.
    const frei=h.bilder>axtblende(h.ausholen)*60+1;
    if(frei){
      const stiel=roh.griff!.waffe;
      const p=stiel.worldToLocal(figur.getObjectByName('hand_l')!.localToWorld(faustLinks.clone()));
      h.quer=Math.max(h.quer,Math.hypot(p.x,p.z)*stiel.scale.x);
      h.ende=Math.max(h.ende,Math.abs(p.y-roh.griff!.endeLinks)*stiel.scale.y);
    }
    for(const [i,s] of ['l','r'].entries()){
      const hand=ort('hand_'+s),elle=ort('lowerarm_'+s),oben=ort('upperarm_'+s);
      if(h.vorher[i])h.ist=Math.max(h.ist,hand.distanceTo(h.vorher[i])/SPIELBILD);
      h.vorher[i]=hand;
      // Erst nach der Eingangsblende ist die gesamte Pose aus der BVH.
      if(!frei){h.anker[i]=undefined;continue;}
      for(const [k,v] of [elle.clone().sub(oben),hand.clone().sub(elle)].entries()) {
        const soll=new V().fromArray(h.referenz[j0],9*i+3*k);
        // Zwischen den Quellbildern steht das Spielbild auch dazwischen.
        soll.lerp(new V().fromArray(h.referenz[Math.min(j0+1,h.referenz.length-1)],9*i+3*k),zeit*120-j0);
        const grad=v.applyQuaternion(invers).angleTo(soll)/GRAD;
        if(process.env.DETAIL && grad>8)console.log(clip,name,nr,s,k,j,phase,grad.toFixed(1),'rutsch');
        h.grad=Math.max(h.grad,grad);
      }
      // Ein tragender Ballen bleibt in der Welt stehen, auch während der
      // Vorschritt der Regel die Figur trägt. Beim Abheben neuer Anker.
      if(!h.auf[j0][i] || !h.auf[Math.min(j0+1,h.auf.length-1)][i]){h.anker[i]=undefined;continue;}
      const fuss=ort('ball_'+s).setY(0);
      h.anker[i]??=fuss;
      const rutsch=fuss.distanceTo(h.anker[i]!);
      if(process.env.DETAIL && rutsch>.02)console.log(clip,name,nr,s,j,phase,'Fuß',rutsch.toFixed(3));
      if(rutsch>h.fuss){h.fuss=rutsch;h.wo=s+' '+j+' '+phase;}
    }
  }
  let soll=quelle;
  const eingeschwungen=nr>=108 && clip==='Kim_Lauf' &&
    (name==='laufen'||name==='sprint_halt' && roh.sprintzeit!==undefined);
  if(eingeschwungen) {
    vergleich.setTime(roh.clipzeit!);
    if(name==='sprint_halt' && roh.sprintzeit!==undefined) {
      const phase=2*roh.sprintzeit/lauf.duration-18.5/24;
      sprint.setTime((phase+1)*quelleSprint.duration+31/120);
      verglichen++;
    }
    soll=pose(rig);
  }
  quelle=undefined;
  const abschnitt=name==='laufen'||name==='sprint_halt'
    ? clip.startsWith('Kim_Antritt')?(name==='laufen'?'Antritt':'Sprintantritt'):nr>=108?name==='laufen'?'Lauf':'Sprint':null
    : tritt?name:phase==='rolle'?'Rolle':art==='luft'?'Sprung':null;
  if(!abschnitt) return;
  const id=w+'/'+abschnitt;
  if(!folgen.has(id)) folgen.set(id,[]);
  const neigung=waffe && roh.griff?Math.asin(new V(0,-1,0).applyQuaternion(
    roh.griff.waffe.getWorldQuaternion(new Q())).y)/GRAD:undefined;
  folgen.get(id)!.push({nr,soll,ist:pose(figur),neigung,eingeschwungen});
},false,false,figur=>{quelle=pose(figur);});

assert.ok(verglichen>=4*90,'Zu wenige Vollsprintbilder gegen 104_53');
const spanne=(a:number[])=>Math.max(...a)-Math.min(...a);
const mittel=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length;
const median=(a:number[])=>{
  const sortiert=a.slice().sort((x,y)=>x-y);
  return (sortiert[Math.floor((a.length-1)/2)]+sortiert[Math.floor(a.length/2)])/2;
};
function stetig(a:number[]) {
  const b=[a[0]/GRAD];
  for(let i=1;i<a.length;i++) b.push(b[i-1]+kurz(a[i]-a[i-1])/GRAD);
  return b;
}
function klemme(ist:number[],soll:number[]) {
  for(let i=0;i<ist.length;i++) {
    for(let j=i+10;j<ist.length;j++) {
      if(spanne(ist.slice(i,j+1))>.5) break;
      if(spanne(soll.slice(i,j+1))>5) return i;
    }
  }
  return -1;
}
// Der Ausschlag allein erfasst keinen Zeitversatz.
// Deswegen zusätzlich die Phasenverschiebung des ganzen Verlaufs prüfen.
// Pearson über identische Zeitfenster, in 1/5-Bildschritten interpoliert,
// damit 40 ms genau darstellbar sind. Vorlauf ist ebenfalls ein Fehler.
function nachlauf(ist:number[],soll:number[]) {
  const vorlage=soll.slice(6,-6);
  const zentriere=(reihe:number[])=>{
    const m=mittel(reihe);
    return reihe.map(v=>v-m);
  };
  const x=zentriere(vorlage);
  const skalar=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
  let beste=-Infinity,ms=NaN;
  for(let n=-30;n<=30;n++) {
    const versatz=6+n/5;
    const y=zentriere(x.map((_,i)=>{
      const t=i+versatz;
      return ist[Math.floor(t)]+(ist[Math.ceil(t)]-ist[Math.floor(t)])*(t-Math.floor(t));
    }));
    const r=skalar(x,y)/Math.sqrt(skalar(x,x)*skalar(y,y));
    if(r>beste) {beste=r;ms=n*1000/(5*60);}
  }
  return {r:beste,ms};
}
assert.equal(klemme(Array(10).fill(90),Array.from({length:10},(_,i)=>i)),-1);
assert.equal(klemme(Array(11).fill(90),Array.from({length:11},(_,i)=>i)),0);
const befunde:string[]=[],offen:string[]=[];
// Zweite Differenz in Grad/Bild² bei 60 Hz. Für jede Achse die Spitze
// der gleich getakteten Aufnahme plus 1°/Bild² für Griff und Stoff.
// Prüfsetzung: 1° entspricht am längeren Oberarm von CMU 09 knapp 6 mm.
const achsen=['vor_l','ab_l','Elle_l','vor_r','ab_r','Elle_r',
  'Rumpf vorn','Rumpf seitlich','Kopf vorn','Kopf seitlich','Schulter'];
function fluessigkeit(id:string,folge:Bild[]) {
  const b=folge.filter(b=>b.eingeschwungen);
  assert.ok(b.length>=90,id+' zu kurz für beide Doppelschritte');
  b.forEach((bild,i)=>assert.equal(bild.nr,b[0].nr+i,id+' Lücke im Gleichlauf'));
  const spitzen=(art:'soll'|'ist')=>achsen.map(k=>{
    const reihe=stetig(b.map(b=>b[art].gang[k]??b[art].koerper[k]));
    const a=reihe.slice(2).map((w,i)=>Math.abs(w-2*reihe[i+1]+reihe[i]));
    const max=Math.max(...a);
    return {max,bild:b[a.indexOf(max)+1].nr};
  });
  const roh=spitzen('soll'),spiel=spitzen('ist');
  if(id.startsWith('ohne/')) console.log(id.split('/')[1],'Rohaufnahme',roh.map(p=>p.max.toFixed(2)).join(' '));
  console.log(id,spiel.map(p=>p.max.toFixed(2)).join(' '));
  spiel.forEach(({max,bild},i)=>{
    if(!(max<=roh[i].max+1)) befunde.push(id+' '+achsen[i]+' @'+bild+' '+max.toFixed(3)+
      '°/Bild² über '+roh[i].max.toFixed(3)+' + 1');
  });
}
console.log('Spitzen in °/Bild² bei 60 Hz',achsen.join(' | '));
for(const [id,h] of holz){
  // Gegenproben. Dieselbe Folge zwei Spielbilder später und die Handbahn der
  // Aufnahme mit 1,3-fachem Tempo müssen durchfallen, die Aufnahme selbst nicht.
  const spaet=h.zeiten.map(([p,z])=>[p,z+2*h.bildweg] as [string,number]);
  assert.ok(!imTreffer(kontakt(spaet),h),id+' später Kontakt übersehen');
  const eilig=(u:number)=>Math.max(...h.handbahn.map(b=>handtempo(Array.from({length:Math.floor((b.length-1)/u)+1},(_,j)=>{
    const t=j*u,i=Math.min(Math.floor(t),b.length-2);return b[i].clone().lerp(b[i+1],t-i);
  }),2)));
  assert.ok(handInTakt(eilig(1),h.tempo) && !handInTakt(eilig(1.3),h.tempo),id+' zu schnelle Hand übersehen '+eilig(1.3)/h.tempo);
  const wert={kontakt:h.kontakt,grad:h.grad,hand:h.ist,quelle:h.tempo,fuss:h.fuss,wo:h.wo,quer:h.quer,ende:h.ende};
  console.log(id,wert);
  if(!imTreffer(h.kontakt,h) || h.grad>8 || !handInTakt(h.ist,h.tempo) || h.fuss>.02 || h.quer>.01 || h.ende>.01)
    befunde.push(id+' '+JSON.stringify(wert));
}
for(const [id,bilder] of folgen) {
  const [w,bewegung]=id.split('/');
  const lauf=bewegung==='Lauf'||bewegung==='Sprint';
  const antritt=bewegung==='Antritt'||bewegung==='Sprintantritt';
  const bewaffnet=w!=='ohne';
  assert.ok(bilder.length>=11,id);
  bilder.forEach((b,i)=>assert.equal(b.nr,bilder[0].nr+i,id+' Lücke'));
  for(const k of Object.keys(bilder[0].soll.winkel)) {
    if(bewegung==='Sprung' && !['Nicken','Neigen','Drehen'].includes(k)) continue;
    const rechts=k.endsWith('_r') && bewaffnet;
    const soll=stetig(bilder.map(b=>b.soll.winkel[k]));
    const ist=stetig(bilder.map(b=>b.ist.winkel[k]));
    const fehler=bilder.map(b=>Math.abs(kurz(b.ist.winkel[k]-b.soll.winkel[k]))/GRAD);
    const m=median(fehler),max=Math.max(...fehler),anteil=spanne(ist)/spanne(soll);
    const nr=klemme(ist,soll);
    const zeile=id+' '+k+' '+m.toFixed(2)+'° / '+max.toFixed(2)+'° @'+bilder[fehler.indexOf(max)].nr+' / '+(anteil*100).toFixed(1)+' % ('+
      spanne(ist).toFixed(2)+'° zu '+spanne(soll).toFixed(2)+'°)'+(nr<0?'':' Klemme ab '+bilder[nr].nr);
    if(process.argv.includes('--bericht')) console.log(zeile);
    if(bewegung.includes('schritt') && k==='Neigen') {
      const seitlich=(a:number[])=>Math.max(...a.map(Math.abs));
      if(seitlich(ist)>seitlich(soll)+1e-6)
        befunde.push(id+' Kopfneigung '+seitlich(ist).toFixed(3)+'° über '+seitlich(soll).toFixed(3)+'°');
    }
    if(rechts && (lauf||antritt)) {
      // Im Antritt wechselt der Griff aus der Foto- in die Laufhaltung.
      if(lauf && (k==='vor_r'||k==='Elle_r')) {
        const {r,ms}=nachlauf(ist,soll);
        const schwung= w==='speer' ? k==='Elle_r'?spanne(ist)>=12:anteil>=.50 && anteil<=.70
          : w==='axt' && k==='vor_r'?anteil>=.60 && anteil<=.80:anteil>=.80 && anteil<=.90;
        const zeileArm=zeile+' r='+r.toFixed(3)+' '+ms.toFixed(2)+' ms';
        if(process.argv.includes('--bericht')) console.log(zeileArm);
        if(!schwung || nr>=0 || !(r>.8) || (w!=='speer' && !(ms>=0 && ms<=40))) befunde.push(zeileArm);
      }
      if(lauf && w==='speer' && k==='ab_r' && Math.max(...ist)>20)
        befunde.push(id+' abgespreizt '+Math.max(...ist).toFixed(2)+'°');
      continue;
    }
    if(lauf && bewaffnet && k.endsWith('_l')) {
      const frei=folgen.get('ohne/'+bewegung)!;
      const unterschied=Math.max(...bilder.map((b,i)=>Math.abs(kurz(b.ist.winkel[k]-frei[i].ist.winkel[k]))/GRAD));
      if(unterschied>1e-6) befunde.push(id+' '+k+' gegen frei '+unterschied.toFixed(6)+'°');
    }
    if(!(m<=6 && max<=15 && (spanne(soll)<1e-6 ? spanne(ist)<1e-6 : anteil>=.85 && anteil<=1.15)) || nr>=0) befunde.push(zeile);
  }
  if(lauf) {
    fluessigkeit(id,bilder);
    if(bewaffnet) {
      const frei=folgen.get('ohne/'+bewegung)!;
      assert.deepEqual(bilder.map(b=>b.nr),frei.map(b=>b.nr),id+' andere Phase');
      for(const k of Object.keys(frei[0].ist.koerper)) {
        const werte=bilder.map((b,i)=>Math.abs(kurz(b.ist.koerper[k]-frei[i].ist.koerper[k]))/GRAD);
        const max=Math.max(...werte);
        const zeile=id+' '+k+' gegen frei '+max.toFixed(3)+'° @'+bilder[werte.indexOf(max)]?.nr;
        if(process.argv.includes('--bericht')) console.log(zeile);
        if(!(max<=1.5)) befunde.push(zeile);
      }
      const zugabe=bilder.map(b=>kurz(b.ist.winkel.ab_r-b.soll.winkel.ab_r)/GRAD);
      const rand=Math.max(...zugabe);
      const auslage=id+' Abspreizung über Aufnahme '+rand.toFixed(3)+'° @'+bilder[zugabe.indexOf(rand)]?.nr;
      // Ohne Aufnahme mit Waffe keine belegte Grenze. Messwert, offen.
      offen.push(auslage);
      const grad=bilder.map(b=>b.neigung!);
      assert.ok(grad.every(Number.isFinite),id+' Griff fehlt');
      const min=Math.min(...grad),max=Math.max(...grad);
      const zeile=id+' Waffenneigung '+min.toFixed(2)+'…'+max.toFixed(2)+'° @'+bilder[grad.indexOf(max)].nr;
      if(process.argv.includes('--bericht')) console.log(zeile);
      if(w==='speer'?Math.max(-min,max)>3:w==='axt'?Math.max(-min,max)>20:min<0 || max>55) befunde.push(zeile);
    }
    const halb=mittel(bilder.map(b=>b.ist.halb));
    for(const s of ['l','r']) {
      const quer=bilder.map(b=>100*b.ist.hand[s]/halb);
      const min=Math.min(...quer),max=Math.max(...quer);
      const zeile=id+' Hand '+s+' '+min.toFixed(1)+'…'+max.toFixed(1)+' % @'+bilder[quer.indexOf(max)].nr;
      if(process.argv.includes('--bericht')) console.log(zeile);
      if(s==='r' && bewaffnet) offen.push(zeile);
      else if(!(min>=50 && max<=(s==='r'?100*A.waffenarm.handweg:135))) befunde.push(zeile);
    }
  }
}
for(const w of ['ohne','klinge','axt','speer'])
  for(const name of ['Antritt','Sprintantritt','Lauf','Sprint','Rolle','Sprung','zielschritt',
    'schritt_seite','schritt_links','schritt_schraeg','schritt_rechts_vor','schritt_zurueck',
    'schritt_links_zurueck','schritt_rechts_zurueck'])
    assert.ok(folgen.has(w+'/'+name),w+'/'+name+' fehlt');
console.log('Ohne Aufnahme mit Waffe, offen:\n'+offen.join('\n'));
assert.equal(befunde.length,0,befunde.join('\n'));
console.log('D1463 · '+folgen.size+' Folgen am Spielrig phasengleich geprüft.');
