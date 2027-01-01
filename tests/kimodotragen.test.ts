/** D1463, Runde 26. Quelle ist der tatsächliche rechte Mixerarm vor
 * der Waffenführung. Die Vergleiche laufen am fertigen gepackten Rig. */
import assert from 'node:assert/strict';
import { Box3, Euler, Quaternion as Q, Vector3 as V } from 'three';
import A from '../content/anatomie.json';
import { Anatomie } from '../src/data/schema.js';
import { GRAD } from '../src/figur/werte.js';
import { anatomielauf, fingerhaut } from './anatomielauf.js';

for(const a of [{nachlauf:.041},{seitentempo:201},{eindringen:.0011},{pendeln:16},{lauf:[120,100]},{ausschlag:.91},{speer:.49},{schritt:.39},{abGrad:21}])
  assert.equal(Anatomie.safeParse({...A,waffenarm:{...A.waffenarm,...a}}).success,false);
for(const a of [{schwenkLinks:901},{schwenkRechts:601}])
  assert.equal(Anatomie.safeParse({...A,armfreiheit:{...A.armfreiheit,...a}}).success,false);
const fehler:string[]=[];
const spanne=(a:number[])=>Math.max(...a)-Math.min(...a);
const mittel=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length;
// Formtreue und Zeitlage getrennt von der Amplitude prüfen. Sechs
// Bilder entsprechen etwa dem Nachlauf der Axt bei 60 Hz.
function vergleich(clip:number[],arm:number[]) {
  const x=clip.slice(0,-6), a=mittel(x);
  const werte=Array.from({length:7},(_,i)=>{
    const y=arm.slice(i,i+x.length), b=mittel(y);
    const summe=(f:(u:number,v:number)=>number)=>x.reduce((s,u,j)=>s+f(u-a,y[j]-b),0);
    return summe((u,v)=>u*v)/Math.sqrt(summe(u=>u*u)*summe((_,v)=>v*v));
  });
  const r=Math.max(...werte);
  return {r,versatz:werte.indexOf(r)};
}
type Reihe={ober:number;elle:number;rechts:number;links:number;beugung:number;schaft:V};
const reihen=new Map<string,Reihe[]>();
const griffe=new Map<string,{abstand:number;offen:boolean;zu:boolean}[]>();
const handAlt=new Map<string,Q>();
const haut=new Map<string,ReturnType<typeof fingerhaut>>();
// Leichter Axthieb aus dem Stand. Beim Ausholen wandert die linke Hand
// zum Stiel, im Treffer tragen beide. Vorlauf und Trefferzeit kommen
// als Phase aus der Kampfregel, nicht als Bildnummer.
type Griffbild={i:number;phase:string;abstand:number;zu:boolean};
const anlegen:Griffbild[]=[];
function axtgriffe(bilder:Griffbild[]) {
  const sitzt=(b:Griffbild)=>b.zu && b.abstand<.001, ab=bilder.findIndex(b=>b.phase==='aktiv');
  assert.ok(ab>0 && bilder[ab-1]!.phase==='vorlauf','axt nah Trefferzeit fehlt');
  const meldung=bilder.filter((b,j)=>(b.phase==='aktiv' || j===ab-1) && !sitzt(b)).map(b=>'offen '+b.i);
  // Ab Bild 66 kommt die offene Hand nur noch näher.
  for(let j=bilder.findIndex(b=>b.i===66)+1;j<ab;j++)
    if(bilder[j]!.abstand>bilder[j-1]!.abstand+1e-6) meldung.push('zurück '+bilder[j]!.i);
  return meldung;
}
await anatomielauf((name,w,i,figur,art,blick,phase,tritt,tempo,clip,waffe,ruhe,roh)=>{
  const g=roh.griff;
  if(!waffe || !g) return;
  const id=w+' '+name;
  if(name.startsWith('kz_')) {
    // Die Filmfolgen kommen zu den 14 244 Bildern des Anatomietests
    // hinzu. Dasselbe räumliche Handtempo gegen das Unterarmende.
    for(const s of ['l','r']) {
      const key=id+s;
      const rest=figur.getObjectByName('unterarm_ende_'+s)!.quaternion.clone().invert()
        .multiply(figur.getObjectByName('hand_'+s)!.quaternion).multiply(ruhe['hand_'+s].clone().invert()).normalize();
      const alt=handAlt.get(key);
      const grenze=art==='hieb'?A.handwechsel.schlag:A.handwechsel.sonst;
      if(alt) assert.ok(alt.angleTo(rest)*60/GRAD<=grenze+1e-6,key+' Handtempo '+i);
      handAlt.set(key,rest);
    }
    return;
  }
  const hieb=name==='leicht'||name==='schwer'||name==='nah';
  for(const seite of ['r','l'] as const) {
    if(seite==='l' && (w==='klinge'||!hieb)) continue;
    if(!haut.has(seite)) haut.set(seite,fingerhaut(figur,seite));
    const {innen,punkte,abstand}=haut.get(seite)!;
    innen.copy(g.waffe.matrixWorld).invert();
    const tiefe=A.waffenarm.radius[waffe]-abstand(punkte.map(p=>p.ort().setY(0)));
    if(tiefe>.001) fehler.push(id+' '+i+' '+seite+' Schaft '+tiefe*1000+' mm');
  }
  const kn=(n:string)=>figur.getObjectByName(n)!;
  const ort=(n:string)=>kn(n).getWorldPosition(new V());
  const y=new V(0,1,0);
  if(hieb) {
    if(w==='klinge') return;
    const [a,b]=g.kimodoLagen.l!;
    const p=new V().fromArray(a.ort).lerp(new V().fromArray(b.ort),g.schraegLinks);
    g.waffe.worldToLocal(kn('hand_l').localToWorld(p));
    const finger=['index','middle','ring','pinky','thumb'];
    const geschlossen=finger.every((n,j)=>[1,2,3].every(k=>{
      const index=3*j+k-1;
      const ziel=new Q().fromArray(a.finger[index]).normalize().slerp(new Q().fromArray(b.finger[index]).normalize(),g.schraegLinks);
      return ziel.angleTo(kn(n+'_0'+k+'_l').quaternion.clone().normalize())<GRAD;
    }));
    const winkel=finger.slice(0,4).map(n=>
      new Euler().setFromQuaternion(kn(n+'_02_l').quaternion,'XZY').x/GRAD);
    const abstand=Math.hypot(p.x,p.z);
    if(geschlossen && abstand>A.waffenarm.radius[waffe]) fehler.push(id+' Faust neben Schaft '+i);
    if(name==='nah') {
      if(i===66) assert.ok(w==='speer'?geschlossen:Math.max(...winkel)<A.finger.mitte/4,id+' Bild 66');
      if(w==='axt') anlegen.push({i,phase,abstand,zu:geschlossen});
      else if(i===74) assert.ok(geschlossen && abstand<.001,id+' zweiter Griff');
      return;
    }
    if(!i) griffe.set(id,[]);
    griffe.get(id)!.push({abstand,offen:Math.max(...winkel)<A.finger.mitte/4,
      zu:geschlossen});
    return;
  }
  if(w!=='speer')assert.ok(new Box3().setFromObject(g.waffe,true).min.y>0,id+' Boden '+i);
  if(name!=='stand' && i<108) return;
  const oben=(s:string)=>ort('lowerarm_'+s).sub(ort('upperarm_'+s));
  const vor=(v:V)=>Math.atan2(-v.z,-v.y)/GRAD;
  const unten=ort('hand_r').sub(ort('lowerarm_r'));
  const ende=kn('unterarm_ende_r').quaternion.clone().invert();
  const hand=ende.clone().multiply(kn('hand_r').quaternion);
  const schaft=y.clone().applyQuaternion(g.waffe.quaternion).applyQuaternion(hand);
  const richtung=y.applyQuaternion(hand.multiply(ruhe.hand_r.clone().invert()));
  const seit=Math.asin(richtung.z)/GRAD, beuge=Math.atan2(-richtung.x,richtung.y)/GRAD;
  const band=name==='stand'||name==='gehen'?A.arbeit:1;
  if(band===1)assert.ok(Math.max(Math.abs(seit),Math.abs(beuge))<=15.001,id+' Hand neutral '+i);
  if(w==='speer')return;
  assert.ok(seit>=-band*A.hand.kleinfinger && seit<=band*A.hand.daumen &&
    beuge>=-band*A.hand.strecken && beuge<=band*A.hand.beugen,id+' Hand '+i);
  if(!reihen.has(id)) reihen.set(id,[]);
  reihen.get(id)!.push({ober:roh.ober,elle:roh.elle,rechts:vor(oben('r')),links:vor(oben('l')),
    beugung:oben('r').angleTo(unten)/GRAD,schaft});
},false,true);
const griffbefund=axtgriffe(anlegen);
// Gegenproben: dieselbe Hand ein Bild zu spät, im Treffer einmal offen
// und beim Zugreifen einmal 5 mm zurück.
const treffer=anlegen.findIndex(b=>b.phase==='aktiv');
const spaet=(um:number)=>anlegen.map((b,j)=>({...anlegen[Math.max(0,j-um)]!,i:b.i,phase:b.phase}));
const schluss=anlegen.slice(0,treffer).filter(b=>b.zu).length;
assert.ok(axtgriffe(spaet(schluss)).includes('offen '+anlegen[treffer-1]!.i),'Gegenprobe zu später Griff');
assert.ok(axtgriffe(anlegen.map((b,j)=>j===treffer+3?{...b,zu:false}:b)).includes('offen '+anlegen[treffer+3]!.i),'Gegenprobe offene Hand');
const mitte=anlegen.findIndex(b=>b.i===66)+3;
assert.ok(axtgriffe(anlegen.map((b,j)=>j===mitte?{...b,abstand:anlegen[j-1]!.abstand+.005}:b))
  .includes('zurück '+anlegen[mitte]!.i),'Gegenprobe Hand entfernt sich');
if(process.argv.includes('--bericht')) console.log('Axtgriff',anlegen.slice(mitte-3,treffer+2).map(b=>b.i+' '+b.phase+' '+(1000*b.abstand).toFixed(1)+(b.zu?' zu':'')).join(', '),'Trefferbilder',anlegen.filter(b=>b.phase==='aktiv').length,'vorher zu',schluss);
assert.equal(reihen.size,8);
for(const [id,bilder] of reihen) {
  const stand=id.endsWith('stand'), gehen=id.endsWith('gehen');
  const axt=id.startsWith('axt');
  const [min,max,wechsel]=stand?[10,25,0]:gehen?[10,35,10]:axt?[25,65,0]:[60,A.ellbogen.beugen,0];
  const winkel=bilder.map(b=>b.beugung);
  const rechts=bilder.map(b=>b.rechts), links=bilder.map(b=>b.links);
  if(Math.min(...winkel)<min || Math.max(...winkel)>max || spanne(winkel)<wechsel)
    fehler.push(id+' Ellbogen '+Math.min(...winkel)+' bis '+Math.max(...winkel));
  if(!stand) {
    if(spanne(rechts)<spanne(links)/2) fehler.push(id+' Schwung '+spanne(rechts)+' zu '+spanne(links));
    for(const [gelenk,folge] of [['ober',rechts],['elle',winkel]] as const) {
      const {r,versatz}=vergleich(bilder.map(b=>b[gelenk]),folge);
      // Nur korrespondierende Schlüssel vergleichen. Sonst kann
      // der Umkehrpunkt am Fensterrand nur in einer Spur liegen.
      const anteil=spanne(folge.slice(versatz))*GRAD/spanne(bilder.slice(0,bilder.length-versatz).map(b=>b[gelenk]));
      const passt=axt && gelenk==='ober'?anteil>=.6 && anteil<=.8:anteil>=.8 && anteil<=.9;
      if(!gehen && !axt && gelenk==='elle') {
        const bild=Math.round(A.waffenarm.nachlauf*60);
        for(let i=bild;i<bilder.length;i++)
          assert.ok(bilder[i-bild].elle/GRAD-folge[i]<=35.001,id+' Öffnung gegenüber der Aufnahme '+i);
      }
      if(process.argv.includes('--bericht'))console.log(id,gelenk,Math.min(...folge),Math.max(...folge),anteil,r,versatz);
      if(!(r>.8 && (gehen?versatz>=1:versatz/60<=.04 && passt))) fehler.push(id+' '+gelenk+' Korrelation '+r+' Versatz '+versatz+' Ausschlag '+anteil);
    }
  }
  const pendeln=Math.max(...bilder.flatMap(a=>bilder.map(b=>a.schaft.angleTo(b.schaft))))/GRAD;
  if(pendeln>15) fehler.push(id+' Pendeln '+pendeln.toFixed(2)+'°');
}
assert.equal(griffe.size,4);
for(const [id,bilder] of griffe) {
  const amStiel=bilder.map(b=>b.abstand<.01 && b.zu);
  const an=amStiel.indexOf(true), los=amStiel.lastIndexOf(true);
  if(an<1 || los<=an) fehler.push(id+' kein Griff');
  for(const [weg,richtung] of [[bilder.slice(6,an),'hin'],[bilder.slice(los+1),'zurück']] as const) {
    const nah=weg.filter(b=>b.abstand>.02 && b.abstand<.34);
    if(!nah.some(b=>b.offen) || nah.some(b=>b.zu)) fehler.push(id+' '+richtung+' Hand neben Schaft');
  }
}
assert.deepEqual(griffbefund,[],'axt nah zweiter Griff');
assert.deepEqual(fehler,[]);
console.log('D1463 · acht Tragefolgen, Axt und Speer leicht, schwer und wie in nah.png sowie die Folgen aus kz2.png und la2.png geprüft.');
