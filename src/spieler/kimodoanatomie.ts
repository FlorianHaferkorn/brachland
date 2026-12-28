/** D1463. Die Aufnahmen liefern die Zielorte. Scharnierseite und
 * Arbeitsraum stammen vom Spielrig, auch bei gemischten Aufnahmen. */
import { Euler, Quaternion as Q, Vector3 as V, MathUtils, type Object3D } from 'three';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import A from '../../content/anatomie.json';
import { GRAD } from '../figur/werte.js';
import { Kimodofuehrung } from './kimodofuehrung.js';
import { Kimodoblick } from './kimodoblick.js';
import { BEWEGUNG, GEHEN } from './tempo.js';
import { LAUFHAND } from './leerehaende.js';
import { beinebene } from './kimodogelenke.js';

const x=new V(1,0,0), y=new V(0,1,0);
const {clamp}=MathUtils;
const oben=new Q(), lage=new Q(), q=new Q(), v=new V(), ziel=new V(), e=new Euler(0,0,0,'YXZ');
const becken=new Q().fromArray(A.neutral.pelvis).normalize();
const brust=new Q().fromArray(A.neutral.spine_03).normalize();
// Reserve nach innen für die Rundung der gepackten Spuren.
const grad=GRAD*(1-2**-19);
const begrenze=(a:number,b:number,c:number)=>clamp(a,b*grad,c*grad);
const knoten=(b:Object3D)=>({b,alt:new Q(),ruhe:b.quaternion.clone().normalize()});
function seite(figur:Object3D,s:string,vz:number) {
  const kn=(n:string)=>knoten(figur.getObjectByName(n+'_'+s)!);
  const basis=new Q().setFromAxisAngle(y,-vz*A.ellbogen.achse*GRAD);
  const finger=['index','middle','ring','pinky'].flatMap((n,f)=>[1,2,3].map((j,i)=>({
    ...kn(n+'_0'+j),grund:j===1,max:[A.finger.grund,A.finger.mitte,A.finger.ende][i],
    sprint:A.finger.sprint[f]/A.finger.grund,
    beugen:LAUFHAND[i]*GRAD,anlegen:vz*A.finger.anlegen[f]*grad
  })));
  return {finger,bund:figur.getObjectByName('spine_01')!,daumen:kn('thumb_01'),vz,basis,achse:x.clone().applyQuaternion(basis),o:kn('thigh'),u:kn('calf'),f:kn('foot'),
    ball:kn('ball'),blatt:kn('clavicle'),arm:kn('upperarm'),elle:kn('lowerarm'),hand:kn('hand'),
    alt:new Map<string,number>(),dauer:new Map<string,number>()};
}
type Seite=ReturnType<typeof seite>;

// Kurze Spitzen bleiben erhalten. Hält eine Auslenkung über 60 % an,
// den Überschuss bis zum Ende des Zeitfensters stetig zurücknehmen.
function folge(s:Seite,n:string,a:number,min:number,max:number,tempo:number,dt:number,arbeit=false) {
  const rand=grad*(a>0?max:min)*A.arbeit, vorher=s.alt.get(n);
  const zeit=arbeit && Math.abs(a)>Math.abs(rand) ? dt+(s.dauer.get(n)??0) : 0;
  s.dauer.set(n,zeit);
  let wert=begrenze(a,min,max);
  if(zeit) wert=MathUtils.lerp(wert,rand,MathUtils.smoothstep(zeit,A.dauer/2,A.dauer));
  if(vorher!==undefined) wert=clamp(wert,vorher-tempo*grad*dt,vorher+tempo*grad*dt);
  s.alt.set(n,wert);
  return wert;
}

/** Das Ziel ist die Knöchellage aus Clip, Hang und Stützbindung.
 * Speer_Weit hat schon vor der Bindung die falsche Beugeseite. Die
 * bisherige IK liefert daher nur das Fußziel. Scharnier und Beugung
 * aus der Verbindung Hüfte–Knöchel erneut lösen, wie beim CMU-Schritt.
 * Die Übergangsblende muss ihre unveränderten Zielorte behalten, sonst
 * verschiebt die Beinänderung die Waffe beim folgenden Schlag. */
function bein(s:Seite,dt:number,arbeit:boolean) {
  const {o:{b:o},u:{b:u},f,ball,vz}=s;
  const h=o.quaternion,k=u.quaternion,schuh=f.b.quaternion;
  const a=u.position.length(), b=f.b.position.length();
  h.normalize(); k.normalize();
  lage.copy(h).multiply(k).multiply(schuh).normalize();
  oben.copy(becken).multiply(h);
  if(k.x*k.w<0 || Math.abs(k.z)+Math.abs(k.y)>1e-7) beinebene(oben,k,a,b,true);
  // Kosinussatz: der gelöste Winkel bestimmt die erreichbare Distanz.
  // Bei zu engem Anziehen folgt der Knöchel derselben Richtung bis
  // zum Mindestabstand, beide Segmentlängen bleiben erhalten.
  const winkel=2*Math.atan2(Math.abs(k.x),Math.abs(k.w));
  const knie=folge(s,'knie',winkel,0,A.knie.beugen,A.knie.tempo,dt,arbeit);
  const phase=(w:number)=>Math.atan2(b*Math.sin(w),a+b*Math.cos(w));
  oben.multiply(q.setFromAxisAngle(x,phase(winkel)-phase(knie)));
  k.setFromAxisAngle(x,knie);
  v.copy(y).applyQuaternion(oben);
  // Bei der Rolle zeigt das gebeugte Bein kurz zur Beckenhochachse.
  // Über π hinaus auf dem näheren Ast bleiben (kein Wechsel zur Streckung).
  const winkelVor=Math.atan2(v.z,-v.y);
  const vor=folge(s,'vor',winkelVor<(-180+(A.huefte.beugen-A.huefte.strecken)/2)*GRAD ?
    winkelVor+2*Math.PI:winkelVor,-A.huefte.strecken,A.huefte.beugen,A.huefte.tempo,dt,arbeit);
  const ab=vz*folge(s,'ab',Math.asin(clamp(vz*v.x,-1,1)),-A.huefte.an,A.huefte.ab,A.huefte.tempo,dt,arbeit);
  ziel.set(Math.sin(ab),-Math.cos(ab)*Math.cos(vor),Math.cos(ab)*Math.sin(vor));
  oben.premultiply(q.setFromUnitVectors(v,ziel));
  h.copy(becken).invert().multiply(oben);
  schuh.copy(q.copy(h).multiply(k).invert()).multiply(lage);
  e.setFromQuaternion(q.copy(schuh).multiply(oben.copy(f.ruhe).invert()));
  e.x=folge(s,'fuss',e.x,-A.fuss.hoch,A.fuss.runter,A.fuss.tempo,dt,arbeit);
  schuh.setFromEuler(e).multiply(f.ruhe);
  e.setFromQuaternion(q.copy(ball.b.quaternion).multiply(oben.copy(ball.ruhe).invert()));
  e.x=folge(s,'ball',e.x,-A.ballen.heben,0,A.ballen.tempo,dt,arbeit);
  ball.b.quaternion.setFromEuler(e).multiply(ball.ruhe);
}

type Sohle=NonNullable<ReturnType<typeof baueSohlenkontakt>>;
type Boden=(x:number,z:number)=>number;
const huefte=new V(),ort=new V(),welt=new Q(),start=new Q(),ende=new Q();
const beste=[0,0,0], altOrt=new V();

/** Die Stützhöhe des Schuhs erhalten, auch wenn die Hüfte den
 * ursprünglichen Schritt nicht erreicht. Steht das hintere Bein zu weit
 * zurück, beugt es sich beim kürzeren Setzen stärker. Kein Versatz des
 * Beckens, der den Waffengriff aus der bereits gelösten Bahn zieht. */
function aufsetzen(s:Seite,sohle:Sohle,boden:Boden,dt:number,vorher:number[],arbeit:boolean) {
  const {o,u,f,ball,vz}=s;
  const h=o.b.quaternion,k=u.b.quaternion,schuh=f.b.quaternion;
  const i=vz===1?0:1;
  o.b.getWorldPosition(huefte);
  o.b.parent!.getWorldQuaternion(welt).normalize();
  function abstand(a:Q,b:Q,c:Q) {
    oben.copy(welt).multiply(a);
    ort.copy(u.b.position).applyQuaternion(oben).add(huefte);
    ort.add(v.copy(f.b.position).applyQuaternion(oben.multiply(b)));
    return ort.y-sohle.knoechelhoehe(i,ort.x,ort.z,oben.multiply(c).normalize(),ball.b,boden);
  }
  const nun=abstand(h,k,schuh);
  if(nun>=0 && h.angleTo(o.alt)<1e-6 && k.angleTo(u.alt)<1e-6 && schuh.angleTo(f.alt)<1e-6) return;
  q.copy(ball.b.quaternion);
  ball.b.quaternion.copy(ball.alt);
  const soll=Math.max(0,abstand(o.alt,u.alt,f.alt));
  altOrt.copy(ort);
  ball.b.quaternion.copy(q);
  if(Math.abs(nun-soll)<.0001 || nun>0 && soll>0) return;
  // Drehung der Hüfte um die Querachse im Beckenraum. Die Abspreizung
  // bleibt gleich. Die Fußlage auf der Weltbahn mitführen, solange es
  // das Sprunggelenk erlaubt. Alle Schritte innerhalb der Tempogrenzen.
  const vor=s.alt.get('vor')!, knie=s.alt.get('knie')!, fuss=s.alt.get('fuss')!;
  start.copy(becken).multiply(h);
  ende.copy(o.alt).multiply(u.alt).multiply(f.alt).normalize();
  const fenster=(n:string,min:number,max:number,tempo:number,j:number)=>{
    const faktor=n!=='fuss' && arbeit && (s.dauer.get(n)??0)+1e-8>=A.dauer?A.arbeit:1;
    const schritt=tempo*dt*grad;
    return [Math.max(min*grad*faktor,vorher[j]-schritt),Math.min(max*grad*faktor,vorher[j]+schritt)];
  };
  const [v0,v1]=fenster('vor',-A.huefte.strecken,A.huefte.beugen,A.huefte.tempo,0);
  const [k0,k1]=fenster('knie',0,A.knie.beugen,A.knie.tempo,1);
  const [f0,f1]=fenster('fuss',arbeit?Math.min(fuss/grad,-A.fuss.hoch*A.arbeit):-A.fuss.hoch,
    arbeit?Math.max(fuss/grad,A.fuss.runter*A.arbeit):A.fuss.runter,A.fuss.tempo,2);
  function stelle(a:number,b:number) {
    h.copy(becken).invert().multiply(q.setFromAxisAngle(x,vor-a)).multiply(start);
    k.setFromAxisAngle(x,b);
    e.setFromQuaternion(q.copy(h).multiply(k).invert().multiply(ende).multiply(oben.copy(f.ruhe).invert()));
    e.x=clamp(e.x,f0,f1);
    schuh.setFromEuler(e).multiply(f.ruhe);
    return abstand(h,k,schuh)-soll;
  }
  // Gedämpfter Schritt auf die Sohle. Der Abstand zum Ziel im
  // Grundriss entscheidet zwischen den zwei möglichen Beugeseiten
  // der Hüfte. Gerade bei flach aufliegender Sohle kann die Ableitung
  // des tiefsten Punkts mitten in der Rechnung die Seite wechseln.
  let a=vor,b=knie,rest=stelle(a,b);
  const preis=(r:number)=>r*r+(ort.x-altOrt.x)**2/100+(ort.z-altOrt.z)**2/100;
  let fehler=preis(rest);
  beste[0]=vor; beste[1]=knie; beste[2]=e.x;
  for(let n=0;n<10 && Math.abs(rest)>.0001;n++) {
    const eps=.001;
    const dx=ort.x-altOrt.x,dz=ort.z-altOrt.z;
    const da=(stelle(a+eps,b)-rest)/eps;
    const ax=(ort.x-altOrt.x-dx)/eps,az=(ort.z-altOrt.z-dz)/eps;
    const db=(stelle(a,b+eps)-rest)/eps;
    const bx=(ort.x-altOrt.x-dx)/eps,bz=(ort.z-altOrt.z-dz)/eps;
    const aa=da*da+(ax*ax+az*az)/100+.0001,bb=db*db+(bx*bx+bz*bz)/100+.0001;
    const ab=da*db+(ax*bx+az*bz)/100,det=aa*bb-ab*ab;
    const ra=da*rest+(ax*dx+az*dz)/100,rb=db*rest+(bx*dx+bz*dz)/100;
    let u=(ab*rb-bb*ra)/det,t=(ab*ra-aa*rb)/det;
    if(a+u<v0 || a+u>v1) {
      u=clamp(a+u,v0,v1)-a;
      t=(-rb-ab*u)/bb;
    }
    if(b+t<k0 || b+t>k1) {
      t=clamp(b+t,k0,k1)-b;
      u=(-ra-ab*t)/aa;
    }
    let f=1;
    for(;f>=1/16;f/=2) {
      const an=clamp(a+u*f,v0,v1),bn=clamp(b+t*f,k0,k1);
      const r=stelle(an,bn);
      if(preis(r)>=fehler) continue;
      beste[0]=a=an; beste[1]=b=bn; beste[2]=e.x;
      fehler=preis(r); rest=r;
      break;
    }
    if(f<1/16)break;
  }
  stelle(beste[0],beste[1]);
  s.alt.set('vor',beste[0]); s.alt.set('knie',beste[1]); s.alt.set('fuss',beste[2]);
}

const ober=new V(),unter=new V(),schulter=new V(),griff=new V(),hebel=new V(),richtung=new V();
const querarm=new V(), richtungAlt=new V();
const armwelt=new Q(),basis=new Q(),rest=new Q();
const acos=(x:number)=>Math.acos(clamp(x,-1,1));

/** Der Ellbogen liegt auf dem Kreis um Schulter–Griff. Bei Änderung der
 * Beugung liegt auch die Schulter auf einem Kreis um Schlüsselbein–Griff.
 * Jeweils die der Aufnahme nächstliegende Lage wählen. */
function arm(s:Seite,dt:number,arbeit:boolean,waffe?:WaffenArt) {
  const {vz,blatt,arm,elle,hand,achse}=s;
  const c=blatt.b.quaternion,a=arm.b.quaternion,l=elle.b.quaternion,r=hand.b.quaternion;
  const la=elle.b.position.length(),lb=hand.b.position.length(),lc=arm.b.position.length();
  basis.copy(brust).multiply(c).normalize();
  schulter.copy(arm.b.position).applyQuaternion(basis);
  armwelt.copy(basis).multiply(a).normalize();
  ober.copy(y).applyQuaternion(armwelt);
  unter.copy(y).applyQuaternion(l).applyQuaternion(armwelt).normalize();
  lage.copy(armwelt).multiply(l).multiply(r).normalize();
  griff.copy(schulter).addScaledVector(ober,la).addScaledVector(unter,lb);
  const beuge=acos(ober.dot(unter));
  // Beim Tragen führt Kimodowaffe die Waffe einhändig rechts.
  // Im Hieb bleiben bei Stangenwaffen beide Handziele im Raum.
  const bewaffnet=!!waffe && (vz<0 || waffe!=='klinge' && !arbeit);
  const alt=s.alt.get('elle')??beuge, hAlt=s.alt.get('heben')??acos(-ober.y);
  const rAlt=s.alt.get('hinten')??Math.max(0,Math.asin(-ober.z));
  const weg=A.schulter.tempo*grad*dt;
  let winkel=folge(s,'elle',beuge,0,A.ellbogen.beugen,A.ellbogen.tempo,dt,arbeit && (!bewaffnet || vz>0));
  const heben=folge(s,'heben',acos(-ober.y),0,A.schulter.heben,A.schulter.tempo,dt,arbeit);
  const hinten=folge(s,'hinten',Math.max(0,Math.asin(clamp(-ober.z,-1,1))),0,A.schulter.zurueck,A.schulter.tempo,dt,arbeit && ober.z<0);
  // Schnitt von zwei Kugeln. Für eine Oberarmrichtung bleibt vom
  // Griffweg P = Griff − Oberarm. P ist die Summe aus Schlüsselbein
  // und Unterarm. Der Kosinussatz liefert beide möglichen Ellbogenlagen.
  const maxRueck=Math.min(A.schulter.zurueck*grad,rAlt+weg);
  const minRueck=Math.max(0,rAlt-weg);
  const minElle=Math.max(0,alt-A.ellbogen.tempo*grad*dt);
  const maxElle=Math.min(A.ellbogen.beugen*grad,alt+A.ellbogen.tempo*grad*dt);
  const wunsch=winkel;
  let kosten=Infinity;
  function versuch(hub:number,z:number,seite:number) {
    const seit=Math.sin(hub);
    if(seit+1e-10<Math.abs(z))return;
    v.set(seite*Math.sqrt(Math.max(0,seit*seit-z*z)),-Math.cos(hub),z);
    const abstand=v.distanceToSquared(ober);
    if(abstand>kosten) return;
    if(!bewaffnet) { ziel.copy(v); kosten=abstand; return; }
    hebel.copy(griff).addScaledVector(v,-la);
    const d=hebel.length();
    if(d>lb+lc || d<Math.abs(lb-lc)) return;
    hebel.divideScalar(d);
    const alpha=acos(hebel.dot(v)), beta=acos((d*d+lb*lb-lc*lc)/(2*d*lb));
    const lo=Math.max(Math.abs(alpha-beta),minElle);
    const hi=Math.min(Math.PI-Math.abs(Math.PI-alpha-beta),maxElle);
    if(hi<lo) return;
    const w=clamp(wunsch,lo,hi);
    const preis=abstand+(w-wunsch)**2;
    if(preis>=kosten)return;
    const u=Math.cos(w), f=(Math.cos(beta)-Math.cos(alpha)*u)/Math.max(1e-12,Math.sin(alpha));
    richtung.copy(hebel).projectOnPlane(v).normalize();
    const quer=querarm.crossVectors(v,richtung);
    quer.multiplyScalar((quer.dot(richtungAlt)<0?-1:1)*Math.sqrt(Math.max(0,1-u*u-f*f)));
    unter.copy(quer).addScaledVector(v,u).addScaledVector(richtung,f).normalize();
    ziel.copy(v);
    winkel=w;
    kosten=preis;
  }
  richtungAlt.copy(unter);
  const seit=Math.sin(heben);
  const z=ober.z>=0 && !minRueck ? ober.z*seit/Math.max(1e-12,Math.hypot(ober.x,ober.z)) : -Math.min(seit,Math.sin(hinten));
  versuch(heben,z,Math.sign(ober.x)||vz);
  if(kosten>1e-10 && bewaffnet) {
    // Nur an einer Grenze: im erreichbaren Kegel die nächstliegende
    // Richtung suchen. Das Raster ist eine numerische Auflösung.
    const von=Math.max(0,hAlt-weg), bis=Math.min(Math.PI,hAlt+weg);
    for(let i=0;i<=24;i++) {
      const an=von+(bis-von)*i/24;
      const r=Math.sin(an), tief=-Math.min(r,Math.sin(maxRueck)), hoch=minRueck?-Math.sin(minRueck):r;
      if(hoch<tief)continue;
      for(let j=0;j<=32;j++) {
        const w=tief+(hoch-tief)*j/32;
        versuch(an,w,1); versuch(an,w,-1);
      }
    }
  }
  if(kosten===Infinity) {
    // Unvereinbare Ziele: Griff erhalten, nächsten erreichbaren
    // Gelenkwinkel im Tor als Fehler ausweisen.
    ziel.copy(ober); winkel=beuge;
  }
  if(bewaffnet) {
    schulter.copy(griff).addScaledVector(ziel,-la).addScaledVector(unter,-lb);
    v.copy(arm.b.position).applyQuaternion(basis).normalize();
    basis.premultiply(q.setFromUnitVectors(v,richtung.copy(schulter).normalize()));
  }
  s.alt.set('elle',winkel); s.alt.set('heben',acos(-ziel.y));
  s.alt.set('hinten',Math.max(0,Math.asin(clamp(-ziel.z,-1,1))));
  // Den Oberarm um seine eigene Achse ausrichten. Aus der Unterarmbahn
  // folgt die Beugeseite. Die Gegenrotation hält die Hand im Raum.
  armwelt.premultiply(q.setFromUnitVectors(ober,ziel));
  v.copy(unter).applyQuaternion(q.copy(armwelt).invert()).applyQuaternion(q.copy(s.basis).invert());
  if(Math.hypot(v.x,v.z)>1e-7) armwelt.multiply(q.setFromAxisAngle(y,Math.atan2(v.x,v.z)));
  // Das Rig hat kein separates Schulterblatt. Die rotatorische Kopplung
  // auf dem Schlüsselbein um dessen Längsachse abbilden. Die Gegenrotation
  // im Oberarm erhält Schulterort und Waffenbahn.
  const anteil=Math.max(0,acos(-ziel.y)-A.mitbewegung.schulterAb*GRAD)*A.mitbewegung.schulterAnteil;
  basis.multiply(q.setFromAxisAngle(v.copy(arm.b.position).normalize(),vz*anteil));
  c.copy(brust).invert().multiply(basis);
  a.copy(basis).invert().multiply(armwelt);
  l.setFromAxisAngle(achse,winkel);
  if(bewaffnet) r.copy(q.copy(armwelt).multiply(l).invert()).multiply(lage).normalize();
  if(!bewaffnet) {
    // Der Daumen liegt bei neutraler Pronation in der Beugeebene.
    rest.copy(r).multiply(q.copy(hand.ruhe).invert());
    const drall=2*Math.atan2(rest.y,rest.w);
    const t=vz*drall+A.ellbogen.achse*GRAD;
    const soll=folge(s,'drall',Math.atan2(Math.sin(t),Math.cos(t)),-A.unterarm.aus,A.unterarm.ein,A.unterarm.tempo,dt,arbeit);
    r.premultiply(q.setFromAxisAngle(y,vz*(soll-t)));
  }
}

// Blatt 1 Nr. 35 halb offen, Blatt 2 Nr. 39/52 Finger beieinander.
// Die Beugung aus D1335 nach dem tatsächlichen Tempo ergänzen. Der
// Sprintclip allein hat bei 6,5 m/s nur rund 24 % Gewicht (Runde 21).
// Die Spur liefert auch die Nachbewegung. Die Querwinkel passen die
// Finger an die Breiten der Haut am Waldläufer-Rig an.
// Der sofortige Wechsel in den Klingenhalt braucht am rechten Ringfinger
// eine Vorbeugung von mindestens Griffwinkel minus einem 60-Hz-Schritt.
function freieFinger(s:Seite,schluss:number,dt:number) {
  // Blatt 1 Nr. 23 und 35. Die Höhe kommt aus dem jeweiligen
  // Armschwung, auch ohne eine eigene Fingerspur im Sprintclip.
  let faust=0;
  if(schluss>.5) {
    const bund=s.bund.getWorldPosition(v).y;
    const hoehe=(s.hand.b.getWorldPosition(v).y-bund)/Math.max(1e-6,s.arm.b.getWorldPosition(v).y-bund);
    const [unten,oben]=A.finger.handhoehe;
    faust=(2*schluss-1)*(1-MathUtils.smoothstep(hoehe,unten,oben));
  }
  for(const {b,ruhe,max,grund,beugen,anlegen,sprint} of s.finger) {
    const min=b.name==='ring_01_r' ? A.finger.ringGriff-A.finger.tempo/60 : 0;
    const k=b.quaternion;
    e.setFromQuaternion(grund ? q.copy(ruhe).invert().multiply(k).normalize() : k,'XZY');
    e.x=clamp(e.x+beugen*schluss,min*GRAD,max*A.arbeit*grad);
    if(grund || b.name.includes('_02_')) {
      const soll=MathUtils.lerp(e.x,max*sprint*grad,faust);
      e.x=folge(s,b.name,soll,0,max,A.finger.tempo,dt,true);
    }
    if(grund) e.z=anlegen;
    k.setFromEuler(e);
    if(grund) k.premultiply(ruhe);
  }
  const {b,ruhe}=s.daumen;
  e.setFromQuaternion(q.copy(ruhe).invert().multiply(b.quaternion).normalize(),'XZY');
  e.x=MathUtils.lerp(e.x,A.finger.daumenAuf*GRAD,schluss);
  b.quaternion.setFromEuler(e).premultiply(ruhe);
  e.order='YXZ';
}

export class Kimodoanatomie {
  readonly fuehrung;
  private readonly blick;
  private readonly seiten;
  private readonly glieder;
  private gesetzt=false;
  constructor(figur:Object3D,private readonly sohle:Sohle) {
    this.fuehrung=new Kimodofuehrung(figur);
    this.blick=new Kimodoblick(figur);
    this.seiten=[seite(figur,'l',1),seite(figur,'r',-1)];
    this.glieder=this.seiten.flatMap(s=>[s.o,s.u,s.f,s.ball,s.blatt,s.arm,s.elle,s.hand,s.daumen,...s.finger]);
  }
  loese() {
    this.blick.loese();
    if(this.gesetzt) for(const {b,alt} of this.glieder) b.quaternion.copy(alt);
    this.fuehrung.loese();
    this.gesetzt=false;
  }
  schritt(waffe:WaffenArt|undefined,stielgriff:number,boden:Boden|undefined,tempo:number,...werte:Parameters<Kimodoblick['schritt']>) {
    const [dt,art,,,tritt]=werte;
    const arbeit=!tritt && (art==='stand'||art==='gang'||art==='hut');
    const schluss=art==='gang' ? (MathUtils.smoothstep(tempo,0,GEHEN)
      +MathUtils.smoothstep(tempo,GEHEN,BEWEGUNG.laufen.rennen.kimodo))/2 : 0;
    for(const {b,alt} of this.glieder) alt.copy(b.quaternion);
    this.gesetzt=true;
    for(const s of this.seiten) {
      if(arbeit && (s.vz===1 ? !stielgriff && !this.fuehrung.legtAn : !waffe)) freieFinger(s,schluss,dt);
      const vorher=[s.alt.get('vor')??0,s.alt.get('knie')??0,s.alt.get('fuss')??0];
      bein(s,dt,arbeit);
      if(boden && art!=='luft') aufsetzen(s,this.sohle,boden,dt,vorher,arbeit);
      if(this.fuehrung.aktiv) {
        // Das Schlüsselbein trägt die D1463-Mitbewegung zusätzlich
        // zur bereits gelösten Schulterlage. Die Hand bleibt im Raum.
        const c=s.blatt.b.quaternion,a=s.arm.b.quaternion;
        oben.copy(brust).multiply(c).multiply(a);
        const hub=acos(-v.copy(y).applyQuaternion(oben).y);
        const anteil=Math.max(0,hub-A.mitbewegung.schulterAb*GRAD)*A.mitbewegung.schulterAnteil;
        q.setFromAxisAngle(v.copy(s.arm.b.position).normalize(),s.vz*anteil);
        c.multiply(q);
        a.premultiply(q.invert());
      } else arm(s,dt,arbeit,waffe);
      (s.vz>0?this.fuehrung.links:this.fuehrung.rechts).merke();
    }
    this.blick.schritt(...werte);
  }
}
