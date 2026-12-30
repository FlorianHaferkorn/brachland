/** D1463. Die Aufnahmen liefern die Zielorte. Scharnierseite und
 * Arbeitsraum stammen vom Spielrig, auch bei gemischten Aufnahmen. */
import { Euler, Quaternion as Q, Vector3 as V, MathUtils, type Object3D } from 'three';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import { Kimodofuehrung } from './kimodofuehrung.js';
import type { Kimodoarm } from './kimodoarm.js';
import { Kimodojacke } from './kimodojacke.js';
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
  const finger=['index','middle','ring','pinky'].flatMap((n,f)=>[1,2,3].map((j,i)=>({
    ...kn(n+'_0'+j),grund:j===1,max:[A.finger.grund,A.finger.mitte,A.finger.ende][i],
    sprint:A.finger.sprint[f]/A.finger.grund,
    beugen:LAUFHAND[i]*GRAD,anlegen:vz*A.finger.anlegen[f]*grad
  })));
  return {finger,bund:figur.getObjectByName('pelvis')!,mittelfinger:figur.getObjectByName('middle_01_'+s)!,
    daumen:kn('thumb_01'),vz,o:kn('thigh'),u:kn('calf'),f:kn('foot'),
    ball:kn('ball'),blatt:kn('clavicle'),arm:kn('upperarm'),elle:kn('lowerarm'),hand:kn('hand'),
    alt:new Map<string,number>(),dauer:new Map<string,number>()};
}
type Seite=ReturnType<typeof seite>;

// Nach der Stoffkorrektur den freien Teil des Kreisbogens um
// den Oberarm nutzen. Erst bei Restkontakt das Scharnier mitnehmen.
const quer=new V(), schulter=new V(), achse=new V(), elle=new V(), beugung=new Q(), scharnier=new V(), stofflage=new Q();
function handabstand(s:Seite,andere:Seite,jacke:Kimodojacke,blatt:Q,tempo:number,arm:Kimodoarm) {
  quer.subVectors(s.o.b.getWorldPosition(v),andere.o.b.getWorldPosition(ziel)).setY(0).normalize();
  const a=s.arm.b;
  // Die Schulterbreite vor der Waffenführung verwenden. Eine
  // Griffkorrektur rechts darf die freie Hand links nie verschieben.
  ziel.copy(andere.arm.b.position).applyQuaternion(blatt).add(andere.blatt.b.position);
  andere.blatt.b.parent!.localToWorld(ziel);
  schulter.subVectors(a.getWorldPosition(v),ziel).multiplyScalar(.5);
  // Dieselben inneren und äußeren Grenzen wie beim Übertragen der
  // BVH in aufnahmeclips.mjs. Innen genügt der Drall um den Oberarm.
  const breite=schulter.length(), reserve=2*A.waffenarm.eindringen;
  const ort=s.hand.b.getWorldPosition(ziel).sub(v).dot(quer)+schulter.dot(quer);
  const grenze=clamp(ort,breite/2+reserve,A.waffenarm.handweg*breite-reserve);
  if(ort===grenze) return;
  const innen=ort<grenze, rand=grenze-schulter.dot(quer);
  stofflage.copy(a.quaternion);
  lage.copy(innen?stofflage:s.arm.alt);
  const seite=s.vz>0?'l':'r';
  quer.applyQuaternion(s.blatt.b.getWorldQuaternion(q).invert());
  // Die Beugeebene um den Oberarm drehen. Bei Restkontakt auch
  // den Ellbogen in kleinen Schritten verschieben. Immer den
  // kürzesten freien Bogen innerhalb der Schultergrenze wählen.
  const seit=FIGUR.kimodo.jacke.medianGrad;
  beugung.copy(s.elle.b.quaternion);
  scharnier.set(beugung.x,beugung.y,beugung.z).normalize();
  // In der Sprintmischung den Vorgriff zum Ausweichen enger führen.
  // Ab der mittleren Toleranz zuerst alle seitlichen Lösungen der
  // Aufnahme prüfen, bevor der Arm ein weiteres Grad nach vorn geht.
  const sprint=MathUtils.smoothstep(tempo,GEHEN,BEWEGUNG.laufen.rennen.kimodo);
  const max=innen?0:FIGUR.kimodo.jacke.drehGrad-1;
  const start=innen?0:Math.round(MathUtils.lerp(max,seit,sprint));
  // Vor dem vollen seitlichen Ausweichen auch die kleineren
  // Kombinationen mit einer Beugung im Ellbogen prüfen.
  const fein=[0,seit/6,-seit/6,seit/3,-seit/3,seit/2,-seit/2,2*seit/3,-2*seit/3];
  for(let bis=start;bis<=max;bis++) for(const weit of [false,true])
    for(const delta of [0,seit/2,-seit/2,2*seit/3,-2*seit/3])
    for(const ab of weit ? [seit-1,1-seit,seit,-seit] : fein) {
    if(innen && (ab||delta)) continue;
    s.elle.b.quaternion.copy(beugung).multiply(q.setFromAxisAngle(scharnier,delta*grad));
    achse.copy(y).applyQuaternion(lage);
    ziel.copy(achse).projectOnPlane(quer).normalize();
    const winkel=ab*GRAD+Math.asin(clamp(achse.dot(quer),-1,1));
    ziel.multiplyScalar(Math.cos(winkel)).addScaledVector(quer,Math.sin(winkel));
    oben.copy(lage).premultiply(q.setFromUnitVectors(achse,ziel));
    v.copy(s.hand.b.position).applyQuaternion(s.elle.b.quaternion).applyQuaternion(oben);
    const mitte=v.dot(ziel)*ziel.dot(quer), cos=v.dot(quer)-mitte, sin=elle.crossVectors(ziel,v).dot(quer);
    const phase=Math.atan2(sin,cos);
    const rest=rand-s.elle.b.position.length()*ziel.dot(quer);
    const drall=phase-(phase<0?-1:1)*acos((rest-mitte)/Math.max(1e-9,Math.hypot(sin,cos)));
    oben.multiply(q.setFromAxisAngle(y,drall));
    for(let i=bis===start?0:bis;i<=bis;i++) for(const vor of [1,-1]) {
      a.quaternion.copy(oben).premultiply(q.setFromAxisAngle(quer,s.vz*vor*i*GRAD));
      v.copy(y).applyQuaternion(a.quaternion).applyQuaternion(s.blatt.b.quaternion).applyQuaternion(brust);
      if(arm.imFenster(v,s.elle.b.quaternion) && !jacke.schneidet(seite)) return;
      if(!i) break;
    }
  }
  a.quaternion.copy(stofflage);
  s.elle.b.quaternion.copy(beugung);
}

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
function bein(s:Seite,dt:number) {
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
  const knie=folge(s,'knie',winkel,0,A.knie.beugen,A.knie.tempo,dt);
  const phase=(w:number)=>Math.atan2(b*Math.sin(w),a+b*Math.cos(w));
  oben.multiply(q.setFromAxisAngle(x,phase(winkel)-phase(knie)));
  k.setFromAxisAngle(x,knie);
  v.copy(y).applyQuaternion(oben);
  // Bei der Rolle zeigt das gebeugte Bein kurz zur Beckenhochachse.
  // Über π hinaus auf dem näheren Ast bleiben (kein Wechsel zur Streckung).
  const winkelVor=Math.atan2(v.z,-v.y);
  const vor=folge(s,'vor',winkelVor<(-180+(A.huefte.beugen-A.huefte.strecken)/2)*GRAD ?
    winkelVor+2*Math.PI:winkelVor,-A.huefte.strecken,A.huefte.beugen,A.huefte.tempo,dt);
  const ab=vz*folge(s,'ab',Math.asin(clamp(vz*v.x,-1,1)),-A.huefte.an,A.huefte.ab,A.huefte.tempo,dt);
  ziel.set(Math.sin(ab),-Math.cos(ab)*Math.cos(vor),Math.cos(ab)*Math.sin(vor));
  oben.premultiply(q.setFromUnitVectors(v,ziel));
  h.copy(becken).invert().multiply(oben);
  schuh.copy(q.copy(h).multiply(k).invert()).multiply(lage);
  e.setFromQuaternion(q.copy(schuh).multiply(oben.copy(f.ruhe).invert()));
  e.x=folge(s,'fuss',e.x,-A.fuss.hoch,A.fuss.runter,A.fuss.tempo,dt);
  schuh.setFromEuler(e).multiply(f.ruhe);
  e.setFromQuaternion(q.copy(ball.b.quaternion).multiply(oben.copy(ball.ruhe).invert()));
  e.x=folge(s,'ball',e.x,-A.ballen.heben,0,A.ballen.tempo,dt);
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
function aufsetzen(s:Seite,sohle:Sohle,boden:Boden,dt:number,vorher:number[]) {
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
  const vor=s.alt.get('vor')!, knie=s.alt.get('knie')!;
  start.copy(becken).multiply(h);
  ende.copy(o.alt).multiply(u.alt).multiply(f.alt).normalize();
  const fenster=(min:number,max:number,tempo:number,j:number)=>{
    const schritt=tempo*dt*grad;
    return [Math.max(min*grad,vorher[j]-schritt),Math.min(max*grad,vorher[j]+schritt)];
  };
  const [v0,v1]=fenster(-A.huefte.strecken,A.huefte.beugen,A.huefte.tempo,0);
  const [k0,k1]=fenster(0,A.knie.beugen,A.knie.tempo,1);
  const [f0,f1]=fenster(-A.fuss.hoch,A.fuss.runter,A.fuss.tempo,2);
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

const acos=(x:number)=>Math.acos(clamp(x,-1,1));

// Blatt 1 Nr. 35 halb offen, Blatt 2 Nr. 39/52 Finger beieinander.
// Vom entspannten Stand über die halbe Faust im Lauf zum festeren
// Sprintgriff. Die Querwinkel folgen den Fingerbreiten am Waldläufer-Rig.
// Der sofortige Wechsel in den Klingenhalt braucht am rechten Ringfinger
// eine Vorbeugung von mindestens Griffwinkel minus einem 60-Hz-Schritt.
function freieFinger(s:Seite,schluss:number,dt:number) {
  const lauf=Math.min(1,2*schluss), sprintanteil=Math.max(0,2*schluss-1);
  // Blatt 1 Nr. 23 und 35 zeigen die Höhe der Handmitte über
  // dem Bund. Am Rig liegt sie zwischen dem Handgelenk und dem
  // Grundgelenk des Mittelfingers, unabhängig von dessen Beugung.
  let faust=0;
  if(schluss>.5) {
    const bund=s.bund.getWorldPosition(v).y;
    const mitte=(s.hand.b.getWorldPosition(v).y+s.mittelfinger.getWorldPosition(v).y)/2;
    const hoehe=(mitte-bund)/Math.max(1e-6,s.arm.b.getWorldPosition(v).y-bund);
    const [unten,oben]=A.finger.handhoehe;
    faust=sprintanteil*(1-MathUtils.smoothstep(hoehe,unten,oben));
  }
  for(const {b,ruhe,max,grund,beugen,anlegen,sprint} of s.finger) {
    const min=b.name==='ring_01_r' ? A.finger.ringGriff-A.finger.tempo/60 : 0;
    const k=b.quaternion;
    e.setFromQuaternion(grund ? q.copy(ruhe).invert().multiply(k).normalize() : k,'XZY');
    e.x=clamp(e.x+beugen*schluss,min*GRAD,max*A.arbeit*grad);
    if(grund || b.name.includes('_02_')) {
      const halb=MathUtils.lerp(e.x,A.finger.halbfaust*GRAD,lauf);
      const soll=MathUtils.lerp(MathUtils.lerp(halb,e.x,sprintanteil),max*sprint*grad,faust);
      e.x=folge(s,b.name,soll,0,max,A.finger.tempo,dt,true);
    }
    if(grund) e.z=anlegen;
    k.setFromEuler(e);
    if(grund) k.premultiply(ruhe);
  }
  const {b,ruhe}=s.daumen;
  e.setFromQuaternion(q.copy(ruhe).invert().multiply(b.quaternion).normalize(),'XZY');
  e.x=MathUtils.lerp(MathUtils.lerp(e.x,A.finger.daumenLauf*GRAD,lauf),A.finger.daumenAuf*GRAD,sprintanteil);
  b.quaternion.setFromEuler(e).premultiply(ruhe);
  e.order='YXZ';
}

export class Kimodoanatomie {
  readonly fuehrung;
  private readonly blick;
  readonly jacke;
  private readonly seiten;
  private readonly glieder;
  private gesetzt=false;
  constructor(figur:Object3D,private readonly sohle:Sohle) {
    this.fuehrung=new Kimodofuehrung(figur);
    this.blick=new Kimodoblick(figur);
    this.jacke=new Kimodojacke(figur,true);
    this.seiten=[seite(figur,'l',1),seite(figur,'r',-1)];
    this.glieder=this.seiten.flatMap(s=>[s.o,s.u,s.f,s.ball,s.blatt,s.arm,s.elle,s.hand,s.daumen,...s.finger]);
  }
  loese() {
    this.blick.loese();
    this.jacke.loese();
    if(this.gesetzt) for(const {b,alt} of this.glieder) b.quaternion.copy(alt);
    this.fuehrung.loese();
    this.gesetzt=false;
  }
  schritt(waffe:WaffenArt|undefined,stielgriff:number,boden:Boden|undefined,tempo:number,...werte:Parameters<Kimodoblick['schritt']>) {
    const [dt,art,,,tritt]=werte;
    this.jacke.bewegung=tritt?'tritt':art==='rolle'?'rolle':art==='gang'?'gang':undefined;
    this.jacke.sprint=art==='gang' && tempo>=BEWEGUNG.laufen.rennen.kimodo-1e-6;
    const fingerhaltung=!tritt && (art==='stand'||art==='gang'||art==='hut');
    const schluss=art==='gang' ? (MathUtils.smoothstep(tempo,0,GEHEN)
      +MathUtils.smoothstep(tempo,GEHEN,BEWEGUNG.laufen.rennen.kimodo))/2 : 0;
    for(const {b,alt} of this.glieder) alt.copy(b.quaternion);
    this.gesetzt=true;
    for(const s of this.seiten) {
      if(fingerhaltung && (s.vz===1 ? !stielgriff && !this.fuehrung.legtAn : !waffe)) freieFinger(s,schluss,dt);
      const vorher=[s.alt.get('vor')??0,s.alt.get('knie')??0,s.alt.get('fuss')??0];
      bein(s,dt);
      if(boden && art!=='luft') aufsetzen(s,this.sohle,boden,dt,vorher);
      const links=s.vz>0;
      const arm=links?this.fuehrung.links:this.fuehrung.rechts;
      if(!this.fuehrung.aktiv || this.fuehrung.aufgenommen(links)) {
        this.jacke.seitenweg=0;
        arm.aufnahme(dt,this.jacke.bewegung==='gang'?this.jacke:false);
        // Die Netzkorrektur kann die Schulter bis zur Rückführgrenze
        // bewegen. Auch dann gelten Tempo und voller Gelenkumfang.
        q.copy(s.arm.b.quaternion);
        this.jacke.frei(links?'l':'r');
        if(!q.equals(s.arm.b.quaternion)) arm.aufnahme(dt,false);
        if(links && tritt && (waffe==='axt'||waffe==='speer')) arm.loesen(this.fuehrung.rechts,dt);
        if(art==='gang' && tempo>GEHEN) handabstand(s,this.seiten[Number(links)],this.jacke,
          links && this.fuehrung.aktiv ? this.fuehrung.rechts.blatt.alt : this.seiten[Number(links)].blatt.b.quaternion,tempo,arm);
      }
      // Die Gegenrotation erhält die erreichte Arm- und Handbahn.
      const c=s.blatt.b.quaternion,a=s.arm.b.quaternion;
      oben.copy(brust).multiply(c).multiply(a);
      const hub=acos(-v.copy(y).applyQuaternion(oben).y);
      const anteil=Math.max(0,hub-A.mitbewegung.schulterAb*GRAD)*A.mitbewegung.schulterAnteil;
      if(anteil>0) {
        q.setFromAxisAngle(v.copy(s.arm.b.position).normalize(),s.vz*anteil);
        c.multiply(q);
        a.premultiply(q.invert());
      }
      arm.merke();
    }
    // Die freie Hand führt dieselbe Jackenkorrektur wie ohne Last.
    this.fuehrung.ausweichen();
    this.blick.schritt(...werte);
  }
}
