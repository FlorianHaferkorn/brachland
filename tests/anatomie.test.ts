/** D1463. Der Spielbild-Test läuft auf CPU. --bericht schreibt den
 * Vorher-/Nachher-Vergleich als CSV nach stdout. --abnahme verlangt
 * zusätzlich leere Altlasten und die neuen Handtempi auch mit Waffe. */
import assert from 'node:assert/strict';
import { Euler, Quaternion as Q, Vector3 as V, MathUtils, type Object3D } from 'three';
import altlasten from './anatomie-altlasten.json';
import { Anatomie } from '../src/data/schema.js';
import A from '../content/anatomie.json';
import { GRAD } from '../src/figur/werte.js';
import { blickImRaum, kopfGegenBrust } from '../src/spieler/kimodoblick.js';
import { anatomielauf } from './anatomielauf.js';

assert.ok(Anatomie.safeParse(A).success);
assert.equal(Anatomie.safeParse({...A,tragen:{...A.tragen,schraeg:26}}).success,false);
assert.equal(Anatomie.safeParse({...A,finger:{...A.finger,sprint:[78,80,78]}}).success,false);
assert.equal(Anatomie.safeParse({...A,scharnier:9}).success,false);
assert.equal(Anatomie.safeParse({...A,knie:{...A.knie,beugen:151}}).success,false);
assert.equal(Anatomie.safeParse({...A,finger:{...A.finger,anlegen:[0,0,0]}}).success,false);
assert.doesNotMatch(JSON.stringify(A),/\bFlo\b/);
for(const k of ['schlag','sonst'] as const) {
  const handwechsel={...A.handwechsel,[k]:A.handwechsel[k]+1};
  assert.equal(Anatomie.safeParse({...A,handwechsel}).success,false);
}
const y=new V(0,1,0);
const euler=(q:Q,o:Euler['order']='YXZ')=>new Euler().setFromQuaternion(q,o);
const kurz=(w:number)=>Math.atan2(Math.sin(w),Math.cos(w));
const normal=(w:number)=>MathUtils.clamp(w,-1,1);
const nullpunkt=Object.fromEntries(Object.entries(A.neutral).map(([k,a])=>[k,new Q().fromArray(a).normalize()]));
const haltung=(a:Q,b:Q)=>a.clone().multiply(b.clone().invert()).normalize();
const bericht=process.argv.includes('--bericht');
const abnahme=process.argv.includes('--abnahme');
type Spanne={min:number,max:number,tempo:number,letzt:number,dauer:number};
const fehler=new Map<string,{bild:number,wert:number,grenze:number}>();
const offen=new Map<string,{bild:number,wert:number,grenze:number}>();
// Die neuen Tempogrenzen gelten für die gesamte Drehung. Alte
// Einzelachsen und ihre unveränderten Istwerte separat weiterprüfen.
const wechsel=new Map<string,{bild:number,wert:number,grenze:number}>();
const schlagblick=new Map<string,{bild:number,grad:number}>();
const vorher=new Map<string,Spanne>(), nachher=new Map<string,Spanne>();
async function durchlauf(alt:boolean) {
  const reihen=alt?vorher:nachher;
  let kn:Record<string,Object3D>={},kopfAlt:Q|undefined,weltAlt:Q|undefined;
  const handAlt=new Map<string,Q>();
  let bilder=0;
  await anatomielauf((bewegung,waffe,nr,figur,art,blick,phase,tritt,tempo,clip,handwaffe,ruhe,roh,fokus)=>{
    if(!nr) {
      handAlt.clear();
      kopfAlt=weltAlt=undefined;
      kn={};
      figur.traverse(b=>{if(b.type==='Bone')kn[b.name]=b;});
    }
    bilder++;
    const name=waffe+'/'+bewegung;
    const dauer=!tritt && (art==='stand'||art==='gang'||art==='hut');
    const q=(n:string)=>kn[n].quaternion.clone().normalize();
    const welt=(n:string)=>new Q().setFromRotationMatrix(kn[n].matrixWorld).normalize();
    const ausfall=(g:string,wert:number,grenze:number)=>{
      if(alt) return;
      const liste=handwaffe && /^(Unterarm drehen|Hand beugen|Hand Daumen) /.test(g) ? offen : fehler;
      const id=name+'/'+g;
      const a=liste.get(id);
      if(!a || Math.abs(wert-grenze)>Math.abs(a.wert-a.grenze)) liste.set(id,{bild:nr,wert,grenze});
    };
    function pruefe(g:string,rad:number,min:number,max:number,limit:number,arbeit=true,schnell?:number) {
      const w=rad/GRAD, id=name+'/'+g;
      assert.ok(Number.isFinite(w),id+' Bild '+nr);
      let z=reihen.get(id);
      if(!z) {
        z={min:w,max:w,tempo:0,letzt:w,dauer:0};
        reihen.set(id,z);
      }
      const rate=schnell??Math.abs(kurz(rad-z.letzt*GRAD))/GRAD*60;
      z.min=Math.min(w,z.min); z.max=Math.max(w,z.max); z.tempo=Math.max(rate,z.tempo);
      if(w>max+1e-6) ausfall(g+' +',w,max);
      if(w<min-1e-6) ausfall(g+' −',w,min);
      if(rate>limit+1e-6) ausfall(g+' Tempo',rate,limit);
      const rand=(w>0?max:min)*A.arbeit;
      z.dauer=dauer && arbeit && Math.abs(w)>Math.abs(rand)+1e-6 ? (z.letzt*w>0?z.dauer:0)+1 : 0;
      if(z.dauer>=A.dauer*60) ausfall(g+' Arbeit'+(w>0?' +':' −'),w,rand);
      z.letzt=w;
    }
    const kopf=welt('Head'), brust=welt('spine_03'), gegen=kopfGegenBrust(brust,kopf);
    const r=euler(gegen), d=kopfAlt?kopfAlt.angleTo(gegen)*60/GRAD:0;
    kopfAlt=gegen;
    const k=A.kopf;
    pruefe('Kopf nicken',r.x,-k.heben,k.senken,k.tempo);
    pruefe('Kopf drehen',r.y,-k.drehen,k.drehen,k.tempo);
    pruefe('Kopf neigen',r.z,-k.neigen,k.neigen,k.tempo);
    pruefe('Kopf Raumwinkel',gegen.angleTo(new Q()),0,180,k.tempo,false,d);
    if(tritt) {
      const ziel=new Q().setFromAxisAngle(y,blick);
      if(fokus) {
        const d=fokus.clone().sub(kn.Head.getWorldPosition(new V()));
        ziel.setFromEuler(new Euler(Math.atan2(-d.y,Math.hypot(d.x,d.z)),Math.atan2(-d.x,-d.z),0,'YXZ'));
      }
      const abweichung=ziel.invert().multiply(blickImRaum(kopf));
      const t=euler(abweichung);
      // Auch das erste Bild gegen den letzten Stand prüfen. Ein
      // verlorenes Ziel kann sonst einen Sprung über die Brust auslösen.
      pruefe('Welt Raumwinkel',abweichung.angleTo(new Q()),0,180,k.tempo,false,weltAlt?weltAlt.angleTo(kopf)*60/GRAD:0);
      const a=A.ausweichen;
      pruefe('Welt nicken',t.x,-a.heben,a.senken,Infinity,false);
      pruefe('Welt drehen',t.y,-a.drehen,a.drehen,Infinity,false);
      pruefe('Welt neigen',t.z,-a.neigen,a.neigen,Infinity,false);
    }
    weltAlt=kopf;
    if(art==='hieb' && handwaffe && !fokus) {
      // Abweichung der Blickachse von der Zielrichtung in der Welt.
      // Die Neigung um die Blickachse selbst zählt dabei nicht mit.
      const achse=new V(0,0,-1).applyQuaternion(blickImRaum(kopf));
      const grad=achse.angleTo(new V(0,0,-1).applyAxisAngle(y,blick))/GRAD;
      assert.ok(Number.isFinite(grad));
      if(!alt && grad>(schlagblick.get(name)?.grad??-1)) schlagblick.set(name,{bild:nr,grad});
    }
    if(!alt && handwaffe && art==='hieb') {
      const weg=kn.hand_r.getWorldPosition(new V()).distanceTo(roh.ort);
      const winkel=welt('hand_r').angleTo(roh.lage);
      if(weg>1e-6) ausfall('Waffenhand m',weg,1e-6);
      if(winkel>1e-6) ausfall('Waffenhand rad',winkel,1e-6);
    }
    for(const n of [...A.mitbewegung.rumpf,'neck_01','Head']) {
      const e=euler(nullpunkt[kn[n].parent!.name].clone().multiply(q(n)).multiply(nullpunkt[n].clone().invert()));
      const b=n.startsWith('spine')?A.wirbel:A.hals;
      pruefe(n+' nicken',e.x,-b.strecken,b.beugen,b.tempo);
      pruefe(n+' drehen',e.y,-b.drehen,b.drehen,b.tempo);
      pruefe(n+' neigen',e.z,-b.neigen,b.neigen,b.tempo);
    }
    for(const s of ['l','r']) {
      const vz=s==='l'?1:-1;
      const lokal=(n:string)=>q(n+'_'+s);
      const delta=(n:string)=>haltung(lokal(n),ruhe[n+'_'+s]);
      function wert(n:string,w:number,min:number,max:number,t:number,arbeit=true) {
        pruefe(n+' '+s,w,min,max,t,arbeit);
      }
      function scharnier(n:string,lokal:Q,max:number,t:number,griff=false) {
        const e=euler(lokal,'XZY');
        wert(n,e.x,0,max,t,!griff);
        wert(n+' Rest',2*Math.asin(normal(Math.hypot(lokal.y,lokal.z))),0,A.scharnier,t,false);
      }
      const h=y.clone().applyQuaternion(lokal('thigh')).applyQuaternion(nullpunkt.pelvis);
      wert('Hüfte beugen',Math.atan2(h.z,-h.y),-A.huefte.strecken,A.huefte.beugen,A.huefte.tempo);
      wert('Hüfte ab',Math.asin(normal(h.x*vz)),-A.huefte.an,A.huefte.ab,A.huefte.tempo);
      scharnier('Knie',lokal('calf'),A.knie.beugen,A.knie.tempo);
      wert('Fuß hoch',-euler(delta('foot')).x,-A.fuss.runter,A.fuss.hoch,A.fuss.tempo);
      wert('Ballen',-euler(delta('ball')).x,0,A.ballen.heben,A.ballen.tempo);
      const arm=y.clone().applyQuaternion(lokal('upperarm')).applyQuaternion(lokal('clavicle')).applyQuaternion(nullpunkt.spine_03);
      if(!alt) {
        // Die zusätzliche Rotation um die mitbewegte Schlüsselbeinachse
        // muss zur Armhebung passen, auch nach einer Griffkorrektur.
        const differenz=roh.blatt[s==='l'?0:1].clone().invert().multiply(lokal('clavicle'));
        const achse=kn['upperarm_'+s].position.clone().normalize();
        const anteil=kurz(2*Math.atan2(achse.dot(new V(differenz.x,differenz.y,differenz.z)),differenz.w))*vz/GRAD;
        const soll=Math.max(0,Math.acos(normal(-arm.y))/GRAD-A.mitbewegung.schulterAb)*A.mitbewegung.schulterAnteil;
        if(Math.abs(anteil-soll)>.001) ausfall('Schlüsselbein '+s,anteil,soll);
      }
      wert('Schulter heben',Math.acos(normal(-arm.y)),0,A.schulter.heben,A.schulter.tempo);
      wert('Schulter zurück',Math.max(0,Math.asin(normal(-arm.z))),0,A.schulter.zurueck,A.schulter.tempo);
      const basis=new Q().setFromAxisAngle(y,-vz*A.ellbogen.achse*GRAD);
      const elle=basis.clone().invert().multiply(lokal('lowerarm')).multiply(basis);
      scharnier('Ellbogen',elle,A.ellbogen.beugen,A.ellbogen.tempo);
      // In Streckung bleibt die Scharnierachse definiert. Bei 90°
      // Beugung zeigt der neutrale Daumen zur Schulter, nicht parallel
      // zur Querachse des Ellbogens. Hand gegen das Ende der Speiche.
      const [mitte,ende]=A.mitbewegung.unterarm.map(lokal);
      const drall=2*Math.atan2(ende.y,ende.w);
      wert('Unterarm drehen',kurz(vz*(drall+euler(elle,'XZY').y)+A.ellbogen.achse*GRAD),-A.unterarm.aus,A.unterarm.ein,A.unterarm.tempo);
      wert('Unterarm Mitte',mitte.multiply(mitte.clone()).angleTo(ende),0,A.scharnier,A.unterarm.tempo,false);
      const rest=ende.invert().multiply(delta('hand')).normalize();
      const zuletzt=handAlt.get(s);
      if(!alt && zuletzt) {
        const artTempo=art==='hieb'?'schlag':'sonst';
        const grenze=A.handwechsel[artTempo];
        const wert=zuletzt.angleTo(rest)*60/GRAD;
        const id=name+'/Handgelenk '+s+' '+artTempo;
        assert.ok(Number.isFinite(wert),id);
        if(wert>grenze+1e-6 && wert>(wechsel.get(id)?.wert??0)) wechsel.set(id,{bild:nr,wert,grenze});
      }
      handAlt.set(s,rest);
      wert('Hand Drall',kurz(2*Math.atan2(rest.y,rest.w)),-A.scharnier,A.scharnier,A.hand.tempo,false);
      const richtung=y.clone().applyQuaternion(rest);
      wert('Hand beugen',Math.atan2(vz*richtung.x,richtung.y),-A.hand.strecken,A.hand.beugen,A.hand.tempo);
      wert('Hand Daumen',Math.asin(normal(richtung.z)),-A.hand.kleinfinger,A.hand.daumen,A.hand.tempo);
      // Der aktive Griff bindet die Finger an den vermessenen Stiel.
      // Für ihn prüft anatomielauf zusätzlich jede einzelne Quaternion
      // auf exakte Gleichheit. Die freie Hand unterliegt dem Arbeitsband.
      const gebunden=!!handwaffe && (s==='r' || roh.stielgriff);
      for(const f of ['thumb','index','middle','ring','pinky']) {
        const daumen=f==='thumb', daten=daumen?A.daumen:A.finger, t=daten.tempo;
        const grund=haltung(ruhe[f+'_01_'+s],lokal(f+'_01'));
        const e=euler(ruhe[f+'_01_'+s].clone().invert().multiply(lokal(f+'_01')),'XZY');
        wert(f+' Grund',daumen?grund.angleTo(new Q()):e.x,0,daten.grund,t,!gebunden);
        wert(f+' spreizen',e.z,-daten.spreizen,daten.spreizen,t,!gebunden);
        scharnier(f+' Mitte',lokal(f+'_02'),daten.mitte,t,gebunden);
        scharnier(f+' Ende',lokal(f+'_03'),daten.ende,t,gebunden);
      }
    }
  },alt);
  assert.equal(bilder,14244);
  if(!alt) {
    // CMU 127_24: vom Aufsetzen bis zum Einrollen nimmt die Beugung
    // um 37,31° zu. Die Laufzeit tastet zwischen den 120-Hz-Bildern ab.
    const kinn=reihen.get('ohne/rolle/Kopf nicken')!;
    assert.ok(Math.abs(kinn.max-37.31)<.5,'Kinnweg 127_24 '+kinn.max);
    const stand=['index','middle','ring','pinky'].map(f=>reihen.get('ohne/stand/'+f+' Grund l')!.max);
    assert.ok(stand.every((w,i)=>!i || w>stand[i-1]),'Fingerfolge '+stand);
    // Die Gegenprobe ist die tatsächlich übertragene Auf_Lauf-Spur.
    if(bericht) for(const n of ['nicken','drehen','neigen']) {
      const id='ohne/gehen_laufen/Kopf '+n;
      const a=vorher.get(id)!,b=nachher.get(id)!;
      assert.ok(Math.abs((a.max-a.min)-(b.max-b.min))<.01,id+' Bewegungsumfang');
    }
  }
}
if(bericht)await durchlauf(true);
await durchlauf(false);
assert.equal(schlagblick.size,12,'Hiebe mit und ohne Anschluss je Waffe');
for(const [id,a] of schlagblick) console.error('Schlagblick',id,'Bild',a.bild,a.grad.toFixed(2)+'°');
for(const [id,a] of wechsel) {
  if(bericht || abnahme) console.error(id,'Bild',a.bild,a.wert.toFixed(2)+'°/s, Grenze',a.grenze);
  if(id.startsWith('ohne/')) fehler.set(id,a);
}
console.error('Handgelenk über dem Tempo aus kimodo24 in',wechsel.size,'Prüfpositionen. Details mit --bericht.');
if(bericht) {
  console.log('Waffe;Bewegung;Gelenk;vor min;vor max;vor Grad/s;nach min;nach max;nach Grad/s');
  const zeile=(a:Spanne)=>[a.min,a.max,a.tempo].map(x=>x.toFixed(3));
  for(const [id,n] of nachher)console.log([...id.split('/'),...zeile(vorher.get(id)!),...zeile(n)].join(';'));
}
// Kimodo24: je Waffe, Folge, Seite, Achse und Richtung ein Istwert.
// Keine neue Position, kein größerer Ausschlag, keine Karteileichen.
// Verbesserungen unmittelbar in der Liste nachführen.
const rest=new Map(Object.entries<{bild:number,wert:number,grenze:number}>(altlasten));
for(const [id,a] of offen) {
  const alt=rest.get(id);
  if(!alt || alt.grenze!==a.grenze || Math.abs(a.wert-alt.wert)>1e-6) {
    console.error(id,'Bild',a.bild,'Ist',a.wert,'Grenze',a.grenze,'Altlast bisher',alt?.wert);
    fehler.set(id,a);
  }
  rest.delete(id);
}
for(const [id,a] of fehler) console.error(id,'Bild',a.bild,'Ist',a.wert,'Grenze',a.grenze);
for(const id of rest.keys()) console.error('Erledigte Altlast streichen',id);
assert.equal(fehler.size+rest.size,0);
console.error('Anatomie · 14 244 Bilder bei 60 Hz, vier Ausrüstungen,',offen.size,'bewaffnete Armwerte aus kimodo23 weiterhin offen.');
if(abnahme) assert.deepEqual([offen.size,wechsel.size],[0,0],'Offene Armwerte und Tempoverstöße');
