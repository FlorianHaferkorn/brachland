/** D1338/1339 · node --import tsx tools/kimodowinkel.ts
 * Winkel in Grad, je Seite bei 60 Hz. Die Spielprobe verwendet dieselbe
 * Auswertung nach Mixer, Nachschwung, Übergängen und Stiefelbindung. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { netzpruefung } from './kimodonetz.js';
import { GRAD } from '../src/figur/werte.js';
import { kimodoBank } from '../src/spieler/aufnahmen.js';
import { Kimodostand } from '../src/spieler/kimodostand.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { kimodorolle } from '../src/spieler/kimodorolle.js';
import { menschlicheMasse, haltungFuer } from '../src/spieler/koerpermass.js';
import { bereiteSkelett } from '../src/spieler/held.js';

const x = new T.Vector3(1,0,0), y = new T.Vector3(0,1,0);
const um = (v:T.Vector3,w:number)=>new T.Quaternion().setFromAxisAngle(v,w);
const kurz = (a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const drall = (q:T.Quaternion)=>kurz(2*Math.atan2(q.y,q.w));
const relativ = (q:T.Quaternion,r:T.Quaternion)=>q.clone().multiply(r.clone().invert()).normalize();
const winkel = (q:T.Quaternion)=>new T.Euler().setFromQuaternion(q,'YXZ');
type Werte = Record<string,number>;
type Bereich = Record<string,[number,number]>;
export function winkelprobe(figur:T.Object3D) {
  const seiten = ['l','r'].map((s,i)=>{
    const kn = (k:string)=>figur.getObjectByName(k+'_'+s)!;
    const namen=['thigh','calf','foot','ball','upperarm','lowerarm','hand'];
    const ruhe = Object.fromEntries(namen.map(k=>[k,kn(k).quaternion.clone().normalize()]));
    const seite=i?-1:1;
    // Achse der Ellbogenbeuge in Auf_Lauf aus dem Kreuzprodukt
    // der beiden Armrichtungen, im Oberarmraum. +Y längs aller Glieder.
    const basis=um(y,-seite*30*GRAD);
    let vorher:T.Quaternion|undefined;
    return (anfang:boolean)=>{
      const q=(k:string)=>kn(k).quaternion.clone().normalize();
      const delta=(k:string)=>relativ(q(k),ruhe[k]);
      const quer=x.clone().applyQuaternion(kn('thigh').parent!.quaternion.clone().multiply(q('thigh')));
      const knie=new T.Euler().setFromQuaternion(q('calf'),'XZY'), fuss=winkel(delta('foot')), zehe=winkel(delta('ball'));
      const ellbogen=new T.Euler().setFromQuaternion(basis.clone().invert().multiply(q('lowerarm')).multiply(basis),'XZY');
      const hand=delta('hand'), d=drall(hand);
      const h=winkel(um(y,-d).multiply(hand));
      const arm=ruhe.upperarm.clone().invert().multiply(q('upperarm'));
      const schritt=anfang || !vorher ? 0 : drall(vorher.invert().multiply(arm));
      vorher=arm.clone();
      // Rotation ohne Drall als zwei Komponenten des Rotationsvektors.
      const a=arm.clone().multiply(um(y,-drall(arm)));
      const v=new T.Vector3(a.x,0,a.z).setLength(kurz(2*Math.atan2(Math.hypot(a.x,a.z),a.w)));
      const werte:Werte={
        Beinebene:Math.atan2(quer.y,quer.x),
        // Knie und Ellbogen wie im Auftrag ab Streckung (Bindepose leicht gebeugt).
        Knie:knie.x, KnieSeit:knie.z, KnieDrall:knie.y,
        Fuss:-fuss.x, FussSeit:fuss.z, Spitze:-seite*fuss.y,
        Ballen:-zehe.x, BallenSeit:zehe.z, BallenDrall:zehe.y,
        Hand:-h.z, HandSeit:h.x, Unterarm:d+ellbogen.y,
        Elle:ellbogen.x, ElleSeit:ellbogen.z, ElleDrall:ellbogen.y,
        Oberarm:v.x, OberarmSeit:v.z, OberarmDrall:drall(arm), OberarmSchritt:schritt,
      };
      return Object.fromEntries(Object.entries(werte).map(([k,v])=>[k+'_'+s,v/GRAD]));
    };
  });
  return (anfang=false)=>Object.assign({},...seiten.map(f=>f(anfang))) as Werte;
}

export function erweitere(b:Bereich,werte:Werte) {
  for(const [k,v] of Object.entries(werte)) {
    if(!Number.isFinite(v)) throw Error('Kein Messwert für '+k);
    const r=b[k]??=[Infinity,-Infinity];
    r[0]=Math.min(r[0],v); r[1]=Math.max(r[1],v);
  }
}
export function beide(b:Bereich) {
  const gesamt:Bereich={};
  for(const [k,r] of Object.entries(b)) for(const v of r) erweitere(gesamt,{[k.slice(0,-2)]:v});
  return gesamt;
}

// Unabhängige Sollwerte aus dem Auftrag in Grad. Die gemeinsame Bank
// muss auch bei ausgeschalteten Drehknochen verwendbar sein. Die Schulter
// ist ein zusätzlicher Befund neben dem Schnitt in der Oberarmmitte.
export function gelenkgrenzen(name:string) {
  const soll:Bereich={
    Knie:[0,180], KnieSeit:[0,0], KnieDrall:[0,0],
    Fuss:[-50,25], FussSeit:[-12,12], Spitze:[0,15], Ballen:[0,45],
    Elle:[0,145], ElleSeit:[0,0], ElleDrall:[0,0],
    Hand:[-14.99,14.99], HandSeit:[-14.99,14.99], Unterarm:[-35,35], OberarmSchritt:[-8,8],
  };
  if(!name.includes('Rolle')) soll.Beinebene=[-12,12];
  return soll;
}

export function pruefeGelenke(name:string,b:Bereich) {
  const soll=gelenkgrenzen(name);
  const fehler:string[]=[];
  for(const s of ['l','r']) {
    for(const [k,[min,max]] of Object.entries(soll)) {
      const r=b[k+'_'+s];
      // 0,001 Grad für die Rundung der Quaternionen aus Float32.
      if(!r || r[0]<min-.001 || r[1]>max+.001) fehler.push(k+'_'+s+' '+r);
    }
    for(const k of ['Oberarm','Unterarm','Unterarm_vorn','Manschette','Handgelenk','Knoechel']) {
      const r=b['Netz_'+k+'_'+s];
      if(!r || r[0]<.75) fehler.push(k+'_'+s+' Fläche '+r?.[0]);
    }
  }
  if(fehler.length) throw Error(name+' '+fehler.join(', '));
}

export function netzwerte(schnitte:ReturnType<typeof netzpruefung>) {
  return Object.fromEntries(Object.entries(schnitte()).map(([k,v])=>['Netz_'+k,v]));
}

export function clipprobe(figur:T.Object3D,c:T.AnimationClip,schnitte:ReturnType<typeof netzpruefung>) {
  const lies=winkelprobe(figur), bereich:Bereich={};
  const mixer=new T.AnimationMixer(figur), a=mixer.clipAction(c).setLoop(T.LoopOnce,1).play();
  a.clampWhenFinished=true;
  const n=Math.ceil(c.duration*60-1e-5);
  for(let i=0;i<=n;i++) {
    a.time=i===n ? c.duration : i/60; mixer.update(0);
    erweitere(bereich,lies(!i));
    erweitere(bereich,netzwerte(schnitte));
  }
  mixer.stopAllAction();
  return bereich;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new T.MeshStandardMaterial()}));
  const lade=(name:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/'+name+'.glb')).buffer,'');
  const figur=(await lade('w-waldlaeufer-fein')).scene;
  menschlicheMasse(figur,'w');
  bereiteSkelett(figur,'w');
  const grund=haltungFuer((await lade('held-clips')).animations,figur,'w',true);
  const bestand=[...grund.filter(c=>/^Koerper_(Sprung|Landung)_/.test(c.name)),
    ...(await lade('held-clips-aufnahmen')).animations];
  type Datei=Parameters<typeof kimodoBank>[1];
  const bank=kimodoBank(bestand,await lade('held-clips-kimodo') as unknown as Datei,
    await lade('held-clips-antritt') as unknown as Datei,(await lade('held-clips-sprung')).animations);
  const stand=new Kimodostand(figur,new T.AnimationMixer(figur),bank.find(c=>c.name==='Auf_Stand')!,
    baueSohlenkontakt(figur,true)!.knoechelhoehe);
  const bericht:Record<string,Bereich>={}, schnitte=netzpruefung(figur);
  for(const c of [...bank,stand.aktion.getClip(),stand.bereit.getClip()]) bericht[c.name]=clipprobe(figur,c,schnitte);
  bericht.Kim_RolleSpiel=clipprobe(figur,kimodorolle(figur,bank.find(c=>c.name==='Kim_Rolle')!),schnitte);
  if(process.argv.includes('--json')) console.log(JSON.stringify(bericht));
  else for(const [name,b] of Object.entries(bericht)) console.log(name,Object.entries(beide(b))
    .map(([k,r])=>k+' '+r.map(x=>+x.toFixed(k.startsWith('Netz_')?3:2)).join('…')).join('  '));
  for (const [name,b] of Object.entries(bericht)) if(!name.startsWith('Auf_')) pruefeGelenke(name,b);
}

// D1462. Nur Gelenkorte, unabhängig von IK, Bindepose und Euler-Reihenfolge.
// Horizontale Blickachse wie in gelenkkurven.py, zum Schuh hin orientiert.
export function schrittwinkel(ort:(k:string)=>T.Vector3) {
  const d=(a:string,b:string)=>ort(a).clone().sub(ort(b));
  const achse=d('thigh_r','thigh_l').setY(0).normalize();
  const vor=new T.Vector3(0,1,0).cross(achse);
  if(vor.dot(d('ball_l','foot_l').add(d('ball_r','foot_r')))<0) vor.negate();
  const schulter=d('upperarm_r','upperarm_l').setY(0);
  const rumpf=d('neck_01','pelvis');
  const neigung=(v:T.Vector3)=>Math.atan2(v.dot(vor),-v.y)/GRAD;
  const w:Record<string,number>={
    Vorlage:rumpf.angleTo(new T.Vector3(0,1,0))/GRAD,
    Verdrehung:Math.atan2(schulter.dot(vor),schulter.dot(achse))/GRAD,
  };
  for(const s of ['_l','_r']) {
    const winkel=(a:string,b:string,c:string)=>d(a+s,b+s).angleTo(d(c+s,b+s))/GRAD;
    w['Knie'+s]=180-winkel('thigh','calf','foot');
    w['Knoechel'+s]=winkel('calf','foot','ball');
    w['Huefte'+s]=neigung(d('calf'+s,'thigh'+s));
    w['Elle'+s]=180-winkel('upperarm','lowerarm','hand');
    w['Oberarm'+s]=neigung(d('lowerarm'+s,'upperarm'+s));
    w['Schulter'+s]=w['Oberarm'+s]-neigung(rumpf.clone().negate());
  }
  return w;
}

export function schrittbereiche(teile:Record<string,number>[][]) {
  return Object.fromEntries(Object.keys(teile[0][0]).map(k=>{
    const werte=teile.flat().map(b=>b[k]);
    let sprung=0,bild=0;
    for(const teil of teile) {
      // Zweite Differenz nach gleitendem Dreiermittel. Kein Vergleich
      // über die ausgelassenen Bilder hinweg.
      for(let j=2;j<teil.length-2;j++) {
        const a=Math.abs(teil[j+2][k]-teil[j+1][k]-teil[j-1][k]+teil[j-2][k])/3;
        if(a>sprung) { sprung=a; bild=j; }
      }
    }
    return [k,{min:Math.min(...werte),max:Math.max(...werte),sprung,bild}];
  }));
}

// D1338/1339 · gkv.py und gkpop.py. Nur Gelenkorte, kein Bezug auf
// lokale Knochenachsen. Vorwärts aus Hüftquerachse und beiden Ballen.
export function gelenkbild(p:(name:string)=>T.Vector3) {
  const achse=(n:string)=>p(n+'_r').sub(p(n+'_l'));
  const quer=achse('thigh'), oben=achse('upperarm');
  const hoch=new T.Vector3(0,1,0);
  const vor=hoch.clone().cross(quer).normalize();
  const zehen=p('ball_l').sub(p('foot_l')).add(p('ball_r')).sub(p('foot_r'));
  const winkel:Record<string,number>={richtung:vor.dot(zehen)};
  for(const s of ['l','r']) {
    const d=(a:string,b:string)=>p(a+'_'+s).sub(p(b+'_'+s));
    const bein=d('calf','thigh'), schienbein=d('foot','calf'), arm=d('lowerarm','upperarm');
    winkel['Knie '+s]=bein.angleTo(schienbein)/GRAD;
    winkel['Knöchel '+s]=schienbein.negate().angleTo(d('ball','foot'))/GRAD;
    winkel['Ellbogen '+s]=arm.angleTo(d('hand','lowerarm'))/GRAD;
    winkel['Hüfte '+s]=Math.atan2(bein.dot(vor),-bein.y)/GRAD;
    winkel['Schulter '+s]=Math.atan2(arm.dot(vor),-arm.y)/GRAD;
  }
  winkel.Verdrehung=(Math.atan2(oben.z,oben.x)-Math.atan2(quer.z,quer.x))/GRAD;
  winkel.Beckenkipp=Math.asin(quer.y/quer.length())/GRAD;
  winkel.Schulterkipp=Math.asin(oben.y/oben.length())/GRAD;
  winkel.Rumpf=p('neck_01').sub(p('pelvis')).angleTo(hoch)/GRAD;
  return winkel;
}
