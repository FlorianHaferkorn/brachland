/** D1463, kimodo30. Die gespielte Mischung und das fertige Bild am
 * selben gepackten Skelett bei 60 Hz. Kein nachträglicher Phasenabgleich. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial, AnimationMixer, Euler, Quaternion as Q, Vector3 as V, type Object3D, type AnimationClip } from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import A from '../content/anatomie.json';
import axt from '../content/waffen/axt.json';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { kopfGegenBrust } from '../src/spieler/kimodoblick.js';
import { Drallknochen, handdrall } from '../src/spieler/unterarm.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { gelenkclip } from '../src/spieler/kimodogelenke.js';
import { anatomielauf } from './anatomielauf.js';

// Je Seite zwei Einheitsvektoren und der Ort des Handgelenks in mm
// vor der Kontaktkorrektur. Dieselbe T-Pose und dieselbe Uhr wie mess.py.
const holz=new Map<string,{referenz:number[][];vorlauf:number;tempo:number;ist:number;grad:number;
  fuss:number;kontakt?:number;vorher:V[];anker:V[]}>();
const aufnahmen=new Map<string,AnimationClip>();
// CMU am übertragenen Aufnahmerig, vor Kimodo, unabhängig vom Spieltempo.
// Segmentmassen und Schwerpunkte nach Winter wie in .cache/bewegung/axt/schwer.py.
// Pro Flug am höchsten Schwerpunkt eine zentrale Differenz über 2/5
// des Schritts. Der Abstand skaliert mit dem Zyklus, die Zeit aus der GLB.
{
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for(const [datei,name,schritte] of [['aufnahmen','Auf_Lauf',4],['sprung','Auf_Sprint',2]] as const) {
    const daten=readFileSync('public/figuren/held/held-clips-'+datei+'.glb');
    const bank=await lader.parseAsync(Uint8Array.from(daten).buffer,'');
    const clip=bank.animations.find(c=>c.name===name)!;
    if(name==='Auf_Sprint') {
      for(const daten of Object.values(axt.kimodo)) {
        const i=bank.animations.findIndex(c=>c.name===daten.clip);
        const quelleHolz=bank.parser.json.animations[i];
        const {hz,referenz,...schnitt}=quelleHolz.extras;
        assert.deepEqual(schnitt,daten);
        assert.equal(hz,120);
        assert.equal(referenz.length,daten.vorlauf+daten.aktiv+daten.erholung+1);
        assert.ok(Math.abs(bank.animations[i].duration*hz+1-referenz.length)<1e-4);
        const index=quelleHolz.channels.find((c:{target:{path:string}})=>c.target.path==='rotation').sampler;
        const spur=bank.parser.json.accessors[quelleHolz.samplers[index].output];
        assert.ok(spur.normalized && spur.componentType===5122);
        let tempo=0;
        for(let j=2;j<referenz.length;j+=2)for(const k of [6,15])tempo=Math.max(tempo,
          new V().fromArray(referenz[j],k).distanceTo(new V().fromArray(referenz[j-2],k))*.06);
        holz.set(daten.clip,{referenz,tempo,vorlauf:daten.vorlauf,grad:0,ist:0,fuss:0,vorher:[],anker:[]});
      }
      const {cmu,von,bis,hz}=bank.parser.json.animations[bank.animations.indexOf(clip)].extras;
      assert.deepEqual([cmu,von,bis,hz],['104_53',209,286,120]);
      assert.ok(Math.abs(clip.duration-(bis-von)/hz)<1e-6);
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
  const hand:Record<string,number>={};
  for(const s of ['l','r']) {
    const vz=s==='l'?1:-1;
    const elle=ort('lowerarm_'+s),h=ort('hand_'+s),oben=elle.clone().sub(ort('upperarm_'+s)).normalize();
    winkel['vor_'+s]=Math.atan2(oben.dot(vor),-oben.y);
    winkel['ab_'+s]=Math.asin(Math.max(-1,Math.min(1,-vz*oben.dot(quer))));
    winkel['Elle_'+s]=oben.angleTo(h.clone().sub(elle));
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
  return {winkel,hand,halb:links.distanceTo(rechts)/2};
}
type Pose=ReturnType<typeof pose>;
type Bild={nr:number;soll:Pose;ist:Pose;neigung?:number};
const folgen=new Map<string,Bild[]>();
// Eigene Uhr für die gepackte Quelle, unabhängig vom fertigen Spielclip.
// Aufsatzmitte links bei 31/120 s. Nur die Scharnierübertragung ist
// gemeinsam. Bis zum Vollsprint bleibt die gemischte Aufnahme der Bezug.
const vergleichslader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
vergleichslader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new MeshStandardMaterial()}));
const rig=(await vergleichslader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/w-waldlaeufer-fein.glb')).buffer,'')).scene;
menschlicheMasse(rig,'w');
bereiteSkelett(rig,'w');
const quelleSprint=aufnahmen.get('Auf_Sprint')!;
const vergleich=new AnimationMixer(rig);
vergleich.clipAction(gelenkclip(quelleSprint,rig)).play();
let verglichen=0;
let quelle:Pose|undefined;
await anatomielauf((name,w,nr,figur,art,blick,phase,tritt,tempo,clip,waffe,ruhe,roh)=>{
  assert.ok(quelle,'Kein gleichzeitiges Mixerbild');
  const h=holz.get(clip);
  if(h && art==='hieb') {
    const zeit=roh.clipzeit!,j=Math.round(zeit*120);
    if(phase==='aktiv')h.kontakt??=j;
    const ort=(n:string)=>figur.getObjectByName(n)!.getWorldPosition(new V());
    const invers=figur.getWorldQuaternion(new Q()).invert();
    for(const [i,s] of ['l','r'].entries()){
      const hand=ort('hand_'+s),elle=ort('lowerarm_'+s),oben=ort('upperarm_'+s);
      if(h.vorher[i])h.ist=Math.max(h.ist,hand.distanceTo(h.vorher[i])*60);
      h.vorher[i]=hand;
      // Erst nach der Eingangsblende ist die gesamte Pose aus der BVH.
      if(zeit<FIGUR.kimodo.bereit.wechsel)continue;
      for(const [k,v] of [elle.clone().sub(oben),hand.clone().sub(elle)].entries()) {
        const soll=new V().fromArray(h.referenz[j],9*i+3*k);
        h.grad=Math.max(h.grad,v.applyQuaternion(invers).angleTo(soll)/GRAD);
      }
      const fuss=ort('foot_'+s).setY(0);
      h.anker[i]??=fuss;
      h.fuss=Math.max(h.fuss,fuss.distanceTo(h.anker[i]));
    }
  }
  let soll=quelle;
  if(name==='sprint_halt' && roh.sprintzeit!==undefined) {
    const phase=2*roh.sprintzeit/aufnahmen.get('Auf_Lauf')!.duration-18.5/24;
    vergleich.setTime((phase+1)*quelleSprint.duration+31/120);
    soll=pose(rig);
    verglichen++;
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
  folgen.get(id)!.push({nr,soll,ist:pose(figur),neigung});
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
const befunde:string[]=[];
for(const [id,h] of holz){
  const wert={kontakt:h.kontakt,grad:h.grad,hand:h.ist,quelle:h.tempo,fuss:h.fuss};
  console.log(id,wert);
  if(h.kontakt===undefined || Math.abs(h.kontakt-h.vorlauf)>1 || h.grad>8 || h.ist>1.2*h.tempo || h.fuss>.02)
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
    if(bewaffnet) {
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
      if(!(min>=50 && max<=135)) befunde.push(zeile);
    }
  }
}
for(const w of ['ohne','klinge','axt','speer'])
  for(const name of ['Antritt','Sprintantritt','Lauf','Sprint','Rolle','Sprung','zielschritt',
    'schritt_seite','schritt_links','schritt_schraeg','schritt_rechts_vor','schritt_zurueck',
    'schritt_links_zurueck','schritt_rechts_zurueck'])
    assert.ok(folgen.has(w+'/'+name),w+'/'+name+' fehlt');
assert.equal(befunde.length,0,befunde.join('\n'));
console.log('D1463 · '+folgen.size+' Folgen am Spielrig phasengleich geprüft.');
