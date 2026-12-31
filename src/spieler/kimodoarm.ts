/** D1463. Inverse Kinematik im neutralen Brustraum. Die Spitze der
 * Aufnahme führt. Für feste Gelenkwinkel ist der Weg Schulter–Spitze
 * bekannt. Die Schulter liegt auf dem Schnitt zweier Kugeln, der
 * Oberarm darf noch um die Verbindung Schulter–Spitze schwenken. */
import { MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import { Nachlauf } from './kimodonachlauf.js';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import { Kimodojacke } from './kimodojacke.js';

const {clamp}=MathUtils;
const g=GRAD*(1-2**-18);
const x=new V(1,0,0), y=new V(0,1,0), z=new V(0,0,1);
const brust=new Q().fromArray(A.neutral.spine_03).normalize();
const acos=(v:number)=>Math.acos(clamp(v,-1,1));
const kurz=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
const q=new Q(), r=new Q(), v=new V(), u=new V();
const arm=new Q(), elle=new Q(), hand=new Q(), gelenk=new Q(), blatt=new Q();
const ziel=new V(), faust=new V(), achse=new V(), pol=new V();
const ausgang=new Q(), delta=new Q();
const hebel=new V(), mitte=new V(), punkt=new V(), radial=new V(), richtung=new V();
const hebung=(v:V)=>acos(-v.y);
const rueck=(v:V)=>Math.max(0,Math.asin(clamp(-v.z,-1,1)));
const rest=new Q(), zuletzt=new Q();
function schwenke(q:Q,vz:number,f:number,k:number) {
  v.set(vz*Math.sin(f)*Math.cos(k),Math.cos(f)*Math.cos(k),Math.sin(k));
  return q.setFromUnitVectors(y,v);
}
const knoten=(b:Object3D)=>({b,alt:new Q(),ruhe:b.quaternion.clone().normalize()});

// Abstand zweier endlicher Knochenabschnitte. Wenn
// das gemeinsame Lot außerhalb liegt, den Rand neu projizieren.
const ab=new V(), cd=new V(), ac=new V();
function abstand(a:V,b:V,c:V,d:V) {
  ab.subVectors(b,a); cd.subVectors(d,c); ac.subVectors(c,a);
  const u=ab.lengthSq(),v=cd.lengthSq(),w=ab.dot(cd),e=ac.dot(ab),f=ac.dot(cd);
  const det=u*v-w*w;
  let t=det>1e-14?clamp((e*v-f*w)/det,0,1):0;
  const s=clamp((t*w-f)/v,0,1);
  t=clamp((e+s*w)/u,0,1);
  return ac.addScaledVector(cd,s).addScaledVector(ab,-t).length();
}
const seitlich=x.clone().applyQuaternion(brust), vorn=z.clone().applyQuaternion(brust);
const rumpfachse=new V(),lot=new V(),ellbogen=new V(),ende=new V(),nullpunkt=new V();
const andereSchulter=new V(),andereElle=new V(),andereHand=new V();
function abstandRechts(s:V,e:V,h:V) {
  return Math.min(abstand(s,e,andereSchulter,andereElle),abstand(s,e,andereElle,andereHand),
    abstand(e,h,andereSchulter,andereElle),abstand(e,h,andereElle,andereHand));
}
const griffsuche=[2,0,1,3,4,5,6];
const ausweichsuche=[7,8,9,10,11,12,...griffsuche];
const verschoben=new V(), elleNeu=new V(), handNeu=new V(), zumBrustraum=new Q();
const jacken=new WeakMap<Object3D,Kimodojacke>();
function jackeAmRig(figur:Object3D) {
  let jacke=jacken.get(figur);
  if(!jacke) jacken.set(figur,jacke=new Kimodojacke(figur));
  return jacke;
}
export class Kimodoarm {
  private beidhaendig=false;
  zweiterGriff=0;
  readonly griffLinks=new V();
  folgt=false;

  // Die Suche rechnet ab Schlüsselbein im neutralen Brustraum.
  // Den schon gelösten rechten Arm genau in diesen Raum holen.
  pruefeSeite(aktiv:boolean,rechts?:Kimodoarm) {
    this.beidhaendig=aktiv;
    if(!aktiv) return;
    const blatt=this.blatt.b, rumpf=blatt.parent!;
    lot.copy(y).applyQuaternion(rumpf.getWorldQuaternion(q).invert()).applyQuaternion(brust);
    nullpunkt.copy(blatt.position).applyQuaternion(brust);
    if(!rechts) return;
    const lies=(b:Object3D,p:V)=>rumpf.worldToLocal(b.getWorldPosition(p)).sub(blatt.position).applyQuaternion(brust);
    lies(rechts.arm.b,andereSchulter);
    const altMitte=pol.addVectors(this.altSchulter,rechts.altSchulter).multiplyScalar(.5);
    this.raum.copy(brust).multiply(rumpf.getWorldQuaternion(q).invert()).multiply(this.altBrust);
    this.schritt.subVectors(this.altElle,altMitte).applyQuaternion(this.raum);
    this.weg.subVectors(this.altHand,altMitte).applyQuaternion(this.raum);
    lies(rechts.elle.b,andereElle);
    lies(rechts.hand.b,andereHand);
    andereHand.addScaledVector(v.subVectors(andereElle,andereHand).normalize(),A.armfreiheit.radius);
  }

  // Beim Freiführen der Finger verschiebt sich der gesamte linke Arm.
  // Auch dann darf der neue Ort keinen Ärmel in den anderen drücken.
  private massstab=1;
  kontaktRaum(waffe:Object3D) {
    this.massstab=waffe.scale.y;
    zumBrustraum.copy(brust).multiply(this.blatt.b.parent!.getWorldQuaternion(q).invert())
      .multiply(waffe.getWorldQuaternion(q));
  }

  schnitt(dx:number,dy:number,dz:number) {
    if(!this.beidhaendig) return 0;
    verschoben.set(dx,dy,dz).multiplyScalar(this.massstab).applyQuaternion(zumBrustraum);
    handNeu.addVectors(ende,verschoben);
    elleNeu.addVectors(ellbogen,verschoben);
    const seite=v.addVectors(elleNeu,nullpunkt).dot(seitlich);
    const frei=abstandRechts(verschoben.add(punkt),elleNeu,handNeu);
    return Math.max(0,2*A.armfreiheit.radius+A.waffenarm.eindringen/2-frei,-seite);
  }

  /** Erst am fertigen Unterarm steht die Beugeebene fest. Auch
   * beim Ziehen und an den Schultergrenzen gilt das Tempofenster.
   * Eine Drehung um Y ändert den Drall, nicht den Handgelenkknick. */
  trageEbene(quer:V,vorher:number,dt:number) {
    const n=quer.applyQuaternion(this.elle.b.getWorldQuaternion(q).invert());
    const m=v.copy(this.schaft).applyQuaternion(this.hand.b.quaternion);
    const weg=A.waffenarm.seitentempo*dt*g;
    const soll=Math.sin(vorher-clamp(vorher,-weg,weg));
    // n · Ry(w) m = a cos(w) + b sin(w) + n.y m.y
    const a=n.x*m.x+n.z*m.z, b=n.x*m.z-n.z*m.x;
    const mitte=Math.atan2(b,a), winkel=acos((soll-n.y*m.y)/Math.max(1e-10,Math.hypot(a,b)));
    const links=kurz(mitte-winkel), rechts=kurz(mitte+winkel);
    const drall=this.werte[3];
    const d=clamp(Math.abs(links)<Math.abs(rechts)?links:rechts,drall-this.max[3],drall-this.min[3]);
    this.hand.b.quaternion.premultiply(q.setFromAxisAngle(y,d));
    return Math.asin(clamp(n.dot(m.applyQuaternion(q)),-1,1));
  }

  readonly glieder;
  readonly blatt;
  readonly arm;
  readonly elle;
  readonly hand;
  private readonly vz;
  private readonly scharnier;
  private readonly basis=new Q();
  private readonly vorlage=new Q();
  private readonly lage=new Q();
  private readonly ort=new V();
  private readonly schulter=new V();
  private readonly vorher=new Q();
  private bekannt=false;
  // Grenzen in rad für Hub, Rückführen, Ellbogen, Pronation,
  // Handbeugung und Seitneigung. In der Suche sind die ersten
  // beiden Variablen die Kreiswinkel von Arm und Schulter, die
  // siebte ist die Verschiebung am Schaft in m. Nur bei Restkontakt
  // kommen zwei räumliche Drehungen für Oberarm und Schlüsselbein dazu.
  private readonly alt=new Float64Array(6);
  private readonly min=new Float64Array(6);
  private readonly max=new Float64Array(6);
  private readonly werte=new Float64Array(13);
  readonly schaft=new V();
  private dauer=0;

  constructor(private readonly figur:Object3D,seite:'l'|'r') {
    const kn=(n:string)=>knoten(figur.getObjectByName(n+'_'+seite)!);
    this.blatt=kn('clavicle');
    this.arm=kn('upperarm');
    this.elle=kn('lowerarm');
    this.hand=kn('hand');
    this.glieder=[this.blatt,this.arm,this.elle,this.hand];
    this.vz=seite==='l'?1:-1;
    this.scharnier=x.clone().applyAxisAngle(y,-this.vz*A.ellbogen.achse*GRAD);
  }

  /** Auch beim Ziehen zählt das letzte freie Handgelenk. */
  merke() {
    const {arm,elle,hand,blatt,vz,alt}=this;
    this.vorher.copy(brust).multiply(blatt.b.quaternion).multiply(arm.b.quaternion).normalize();
    v.copy(y).applyQuaternion(this.vorher);
    alt[0]=hebung(v); alt[1]=rueck(v);
    alt[2]=acos(u.copy(y).applyQuaternion(elle.b.quaternion).y);
    q.copy(hand.b.quaternion).multiply(r.copy(hand.ruhe).invert()).normalize();
    const drall=2*Math.atan2(q.y,q.w);
    alt[3]=kurz(vz*drall+A.ellbogen.achse*GRAD);
    v.copy(y).applyQuaternion(q).applyAxisAngle(y,-drall);
    alt[4]=Math.atan2(vz*v.x,v.y);
    alt[5]=Math.asin(clamp(v.z,-1,1));
    this.altBrust.copy(blatt.b.parent!.getWorldQuaternion(q)).multiply(r.copy(brust).invert());
    this.altSchulter.copy(arm.b.position).applyQuaternion(blatt.b.quaternion).add(blatt.b.position).applyQuaternion(brust);
    this.altElle.copy(elle.b.position).applyQuaternion(this.vorher).add(this.altSchulter);
    this.altHand.copy(hand.b.position).applyQuaternion(elle.b.quaternion).applyQuaternion(this.vorher).add(this.altElle);
    this.altLage.copy(this.vorher).multiply(elle.b.quaternion).multiply(hand.b.quaternion);
    this.bekannt=true;
  }

  /** Lokaler Messpunkt am Griff und zweiter Punkt auf der Achse.
   * Beim Führen rechts ist der erste Punkt die Spitze. */
  readonly spitze=new V();
  readonly griff=new V();
  readonly ziel=new V();
  readonly faust=new V();

  lies() {
    const {basis,vorlage,lage,ort,schulter}=this;
    basis.copy(brust).multiply(this.blatt.b.quaternion).normalize();
    vorlage.copy(basis).multiply(this.arm.b.quaternion).normalize();
    schulter.copy(this.arm.b.position).applyQuaternion(basis);
    lage.copy(vorlage).multiply(this.elle.b.quaternion).normalize();
    ort.copy(schulter).add(v.copy(this.elle.b.position).applyQuaternion(vorlage))
      .add(u.copy(this.hand.b.position).applyQuaternion(lage));
    lage.multiply(this.hand.b.quaternion).normalize();
    this.ziel.copy(this.spitze).applyQuaternion(lage).add(ort);
    this.faust.copy(this.griff).applyQuaternion(lage).add(ort);
  }

  private fenster(dt:number,arbeit:boolean) {
    const {alt,min,max}=this;
    this.dauer=arbeit?this.dauer+dt:0;
    const band=1-(1-A.arbeit)*MathUtils.smoothstep(this.dauer,A.dauer/2,A.dauer);
    const fenster=(i:number,unten:number,oben:number,tempo:number)=>{
      const weg=tempo*g*dt;
      min[i]=Math.max(unten*band*g,this.bekannt?alt[i]-weg:-Infinity);
      max[i]=Math.min(oben*band*g,this.bekannt?alt[i]+weg:Infinity);
      if(min[i]>max[i]) {
        if(alt[i]>max[i]) max[i]=min[i]; else min[i]=max[i];
      }
    };
    fenster(0,0,A.schulter.heben,A.schulter.tempo);
    fenster(1,0,A.schulter.zurueck,A.schulter.tempo);
    fenster(2,0,A.ellbogen.beugen,A.ellbogen.tempo);
    fenster(3,-A.unterarm.aus,A.unterarm.ein,A.unterarm.tempo);
    fenster(4,-A.hand.strecken,A.hand.beugen,A.hand.tempo);
    fenster(5,-A.hand.kleinfinger,A.hand.daumen,A.hand.tempo);
  }

  private readonly altSchulter=new V();
  private readonly altElle=new V();
  private readonly altHand=new V();
  private readonly altBrust=new Q();
  private readonly altLage=new Q();
  private readonly ursprung=new V();
  private readonly oben=new V();
  private readonly knick=new V();
  private readonly gelenk=new V();
  private readonly kuerzer=new V();
  private readonly griffpunkt=new V();
  private readonly linie=new V();
  private readonly dreh=new Q();
  private readonly beuge=new Q();
  private readonly knicke=new Q();
  private readonly altAchse=new V();
  private readonly altNormal=new V();
  private readonly handAlt=new Q();
  private readonly handNeu=new Q();
  private handTempo=0;
  private ueberschuss=0;
  private readonly grenze=new V();
  private readonly schritt=new V();
  private readonly weg=new V();

  private readonly raum=new Q();
  private nachlauf?:Nachlauf;

  private vorbereiten(s:Nachlauf,i:number,dt:number) {
    const {t,min,max}=s;
    this.ursprung.copy(this.blatt.b.position).applyQuaternion(brust);
    this.raum.copy(brust).multiply(this.blatt.b.parent!.getWorldQuaternion(q).invert()).multiply(this.altBrust);
    this.altAchse.subVectors(this.altHand,this.altSchulter).normalize();
    this.altNormal.copy(this.scharnier).applyQuaternion(this.vorher);
    schwenke(this.handAlt,this.vz,this.alt[4],this.alt[5]);
    for(let j=2;j<=5;j++) {
      min[i+j]=this.min[j]; max[i+j]=this.max[j];
      t[i+j]=clamp(this.alt[j],this.min[j],this.max[j]);
    }
    max[i+6]=(i?A.armfreiheit.schwenkLinks:A.armfreiheit.schwenkRechts)*dt*g;
    min[i+6]=-max[i+6];
  }

  private lageArm(t:Float64Array,i:number) {
    const {dreh,beuge,knicke,scharnier,oben,knick,gelenk,linie,griffpunkt,ursprung,vz}=this;
    // Das Scharnier mit der Achse Schulter–Hand parallel transportieren.
    // Auf diesem Kreis bleibt nur der begrenzte Schwenk t[6] frei.
    const w=Math.hypot(t[i],t[i+1]),sin=w?Math.sin(w)/w:1;
    achse.copy(this.altAchse).multiplyScalar(Math.cos(w)).addScaledVector(this.altNormal,t[i]*sin)
      .addScaledVector(v.crossVectors(this.altAchse,this.altNormal),t[i+1]*sin);
    beuge.setFromAxisAngle(scharnier,t[i+2]);
    mitte.copy(this.hand.b.position).applyQuaternion(beuge).add(this.elle.b.position);
    dreh.copy(this.vorher).premultiply(q.setFromUnitVectors(
      v.copy(mitte).normalize().applyQuaternion(this.vorher),this.altAchse))
      .premultiply(q.setFromUnitVectors(this.altAchse,achse)).premultiply(q.setFromAxisAngle(achse,t[i+6]));
    // Schlüsselbein auf der Kugel, unveränderte Länge.
    oben.copy(this.altSchulter).sub(ursprung).add(v.fromArray(t,i+7))
      .setLength(this.arm.b.position.length()).add(ursprung);
    knick.copy(this.elle.b.position).applyQuaternion(dreh).add(oben);
    gelenk.copy(mitte).applyQuaternion(dreh).add(oben);
    this.kuerzer.subVectors(knick,gelenk).setLength(A.armfreiheit.radius).add(gelenk);
    schwenke(this.handNeu,vz,t[i+4],t[i+5]);
    this.ueberschuss=Math.max(0,this.handNeu.angleTo(this.handAlt)-this.handTempo);
    if(this.ueberschuss>0) {
      let anteil=1;
      for(let j=0;j<12;j++) {
        const weg=this.handNeu.angleTo(this.handAlt);
        if(weg<=this.handTempo) break;
        anteil*=.999*this.handTempo/weg;
        schwenke(this.handNeu,vz,
          MathUtils.lerp(clamp(this.alt[4],this.min[4],this.max[4]),t[i+4],anteil),
          MathUtils.lerp(clamp(this.alt[5],this.min[5],this.max[5]),t[i+5],anteil));
      }
    }
    knicke.setFromAxisAngle(y,vz*(t[i+3]-A.ellbogen.achse*GRAD)).multiply(this.handNeu).multiply(this.hand.ruhe);
    q.copy(dreh).multiply(beuge).multiply(knicke);
    linie.copy(this.schaft).applyQuaternion(q);
    griffpunkt.copy(this.spitze).applyQuaternion(q).add(gelenk);
    this.grenze.copy(y).applyQuaternion(dreh);
  }

  private uebernehme() {
    // Grenzen auch bei vorzeitigem Ende der Iteration einhalten.
    const {min,max,grenze:n}=this;
    const hub=clamp(hebung(n),min[0],max[0]),seit=Math.sin(hub);
    const hinten=clamp(n.z*seit/Math.max(1e-10,Math.hypot(n.x,n.z)),-Math.min(seit,Math.sin(max[1])),min[1]>0?-Math.sin(min[1]):seit);
    u.set((Math.sign(n.x)||this.vz)*Math.sqrt(Math.max(0,seit*seit-hinten*hinten)),-Math.cos(hub),hinten);
    this.dreh.premultiply(q.setFromUnitVectors(n,u)).normalize();
    blatt.copy(this.basis).premultiply(q.setFromUnitVectors(v.copy(this.schulter).normalize(),u.subVectors(this.oben,this.ursprung).normalize()));
    this.blatt.b.quaternion.copy(brust).invert().multiply(blatt);
    this.arm.b.quaternion.copy(blatt).invert().multiply(this.dreh);
    this.elle.b.quaternion.copy(this.beuge);
    this.hand.b.quaternion.copy(this.knicke);
  }

  /** Eine gemeinsame Korrektur ab der letzten fertigen Pose, ohne
   * zweite Lösung für links. Je Arm zehn Variablen, rechts ab 0,
   * links ab 10. Die ersten beiden kippen die Achse Schulter–Hand.
   * Es folgen vier Gelenkwinkel wie in fenster(), der Schwenk um
   * diese Achse (alles rad) und der Schulterversatz in Metern.
   * Bei festem Tragegriff dürfen nur die linken Variablen mitgehen. */
  gemeinsam(R:Kimodoarm,dt:number,arbeit:boolean,hieb:boolean,aktiv:boolean,bindung:number,
    stiel:number,nahgriff:number,fest:boolean,gleiten:number,rueckkehr:boolean,tragen:number) {
    const L=this,s=this.nachlauf??=new Nachlauf(),{t,min,max}=s;
    // Beim Einstieg mitten in der Bewegung gibt es noch kein Vorgängerbild.
    for(const arm of [R,L]) if(!arm.bekannt) {
      arm.merke();
      arm.bekannt=false;
    }
    const a=A.armfreiheit;
    t.fill(0); min.fill(-Infinity); max.fill(Infinity);
    L.fenster(dt,arbeit);
    // Bei großem Spitzenweg zuerst die bisherige rechte Lösung
    // auf dem Schulterkreis als Startwert für die gemeinsame Suche.
    const sprung=!rueckkehr && !fest && v.copy(R.spitze).applyQuaternion(R.altLage).add(R.altHand)
      .sub(u.copy(R.blatt.b.position).applyQuaternion(brust)).distanceTo(R.ziel)>(hieb ? .55:.26);
    if(sprung) {
      R.pruefeSeite(true);
      R.zweiterGriff=stiel;
      R.stelle(dt,arbeit,hieb,true,gleiten);
    } else if(!fest) R.fenster(dt,arbeit);
    L.vorbereiten(s,10,dt); R.vorbereiten(s,0,dt);
    const tempo=(hieb?A.handwechsel.schlag:A.handwechsel.sonst)*dt*g*(1-1e-4);
    R.handTempo=L.handTempo=tempo;
    if(!hieb) {
      max[6]=max[16]=A.schulter.tempo*g*dt;
      min[6]=min[16]=-max[6];
    } else {
      // Beim Anlegen den Arm nicht in einem Schritt vom Saum bis
      // zum Schaft versetzen. Das Schultertempo gilt auch im Raum.
      min[10]=min[11]=-A.schulter.tempo*g*dt;
      max[10]=max[11]=-min[10];
    }
    if(rueckkehr) {
      // Der Speer kehrt in die Hut zurück. Auch bei einer sprunghaften
      // Zieländerung bleibt der rechte Arm im Schulterfenster.
      max[0]=max[1]=max[10]=max[11]=A.schulter.tempo*g*dt;
      min[0]=min[1]=min[10]=min[11]=-max[0];
    }
    if(sprung) {
      for(let j=2;j<=5;j++) t[j]=R.werte[j];
      v.subVectors(punkt,R.altSchulter).add(R.ursprung).toArray(t,7);
      achse.copy(R.hand.b.position).applyQuaternion(elle).add(R.elle.b.position).applyQuaternion(arm).normalize();
      const winkel=achse.angleTo(R.altAchse);
      v.copy(achse).projectOnPlane(R.altAchse).setLength(winkel);
      t[0]=v.dot(R.altNormal);
      t[1]=v.dot(u.crossVectors(R.altAchse,R.altNormal));
      u.copy(R.altNormal).applyQuaternion(q.setFromUnitVectors(R.altAchse,achse));
      v.copy(R.scharnier).applyQuaternion(arm);
      t[6]=clamp(Math.atan2(radial.crossVectors(u,v).dot(achse),u.dot(v)),min[6],max[6]);
    }
    if(fest) {
      R.oben.copy(R.schulter).add(R.ursprung);
      R.knick.copy(R.elle.b.position).applyQuaternion(R.vorlage).add(R.oben);
      R.gelenk.copy(R.ort).add(R.ursprung);
      R.kuerzer.subVectors(R.knick,R.gelenk).setLength(a.radius).add(R.gelenk);
      R.griffpunkt.copy(R.spitze).applyQuaternion(R.lage).add(R.gelenk);
      R.linie.copy(R.schaft).applyQuaternion(R.lage);
    }
    const altMitte=pol.addVectors(R.altSchulter,L.altSchulter).multiplyScalar(.5);
    for(const arm of [R,L]) {
      arm.schritt.subVectors(arm.altElle,altMitte).applyQuaternion(arm.raum);
      arm.weg.subVectors(arm.altHand,altMitte).applyQuaternion(arm.raum);
    }
    lot.copy(y).applyQuaternion(L.blatt.b.parent!.getWorldQuaternion(q).invert()).applyQuaternion(brust);
    const spitze=ziel.copy(R.ziel).add(R.ursprung);
    const stielziel=faust.copy(R.faust).add(R.ursprung);
    const laenge=R.spitze.distanceTo(R.griff);
    let schub=0;
    const hoch=L.blatt.b.parent!.parent!;
    const oben=hoch.worldToLocal(hoch.getObjectByName('neck_01')!.getWorldPosition(rumpfachse)).normalize()
      .applyQuaternion(q.copy(L.blatt.b.parent!.quaternion).invert()).applyQuaternion(brust);
    // Fehler in m bzw. rad. Gewichte und Reserven sind numerische
    // Setzungen. Zunächst die Aufnahme nachführen, bei Restfehler
    // die Nebenbedingungen für die Pose zurücknehmen. Griff, Tempo,
    // Gelenkgrenzen und Kapseln laufen in derselben Rechnung weiter.
    let genau=false,fehler=false;
    const messe=(f:Float64Array,spalte:number)=>{
      // Differenzenquotienten nur am bewegten Arm bilden.
      // Bei Spalte 10 rechts zur Ausgangsstellung zurückkehren.
      if(!fest && spalte<=10) R.lageArm(t,0);
      if(spalte<0 || spalte>=10) L.lageArm(t,10);
      fehler=false;
      let j=0;
      const vektor=(v:V,w:number)=>{f[j++]=w*v.x; f[j++]=w*v.y; f[j++]=w*v.z;};
      mitte.addVectors(R.oben,L.oben).multiplyScalar(.5);
      const pruefe=(arm:Kimodoarm,i:number)=>{
        const {knick,oben,gelenk,grenze:n,vz}=arm;
        const seite=knick.dot(seitlich)*vz, hub=v.subVectors(knick,oben).dot(lot);
        f[j++]=12*Math.min(0,seite-(i && !bindung ? .17:.035));
        f[j++]=12*Math.max(0,hub-a.hub+.02);
        f[j++]=6*Math.max(0,Math.min(.16-seite,hub-.02));
        const e=v.subVectors(knick,mitte).distanceTo(arm.schritt);
        const h=u.subVectors(gelenk,mitte).distanceTo(arm.weg);
        f[j++]=6*Math.max(0,e-1.08*h-(rueckkehr ? .6:1.25)*dt);
        if(seite<(i && !bindung ? .12:.015) || hub>a.hub-.004 || e>1.15*h+1.75*dt) fehler=true;
        const start=j;
        vektor(v.sub(arm.schritt),.12);
        vektor(u.sub(arm.weg),.06);
        vektor(v.subVectors(oben,arm.altSchulter),.14);
        vektor(v.subVectors(oben,arm.ursprung).sub(arm.schulter),.04);
        const gelenkgrenzen=j;
        const hoch=hebung(n), rueckwaerts=rueck(n);
        f[j++]=5*(hoch-clamp(hoch,arm.min[0],arm.max[0]));
        f[j++]=5*(rueckwaerts-clamp(rueckwaerts,arm.min[1],arm.max[1]));
        f[j++]=.08*arm.ueberschuss;
        f[j++]=(i ? .08:hieb ? .16:.035)*t[i+6];
        // Foto 6, nach unten und zur eigenen Seite des Brustkorbs.
        f[j++]=.025*(n.y-vz*n.x);
        f[j++]=.5*Math.min(0,seite-.14);
        // Ruhelage im Schwenkkreis, auch bei fast gestrecktem Arm.
        const radial=v.subVectors(gelenk,oben).normalize();
        u.copy(arm.scharnier).applyQuaternion(arm.dreh).cross(radial);
        f[j++]=.013*(1-u.y+vz*u.x);
        f[j++]=.006*(t[i+2]-arm.alt[2]);
        f[j++]=.006*t[i+3];
        f[j++]=(i ? .006:.035)*t[i+4];
        f[j++]=(i ? .006:.035)*t[i+5];
        if(genau) {
          for(let k=start;k<gelenkgrenzen;k++) f[k]*=.03;
          for(let k=gelenkgrenzen+2;k<j;k++) f[k]*=.03;
        }
      };
      if(!fest) pruefe(R,0);
      pruefe(L,10);
      const quer=v.subVectors(L.oben,R.oben).normalize();
      const links=u.subVectors(L.knick,mitte).dot(quer);
      const hoehe=u.subVectors(L.knick,L.oben).dot(radial.copy(oben).projectOnPlane(quer).normalize());
      f[j++]=10*Math.max(0,Math.min((bindung ? .15:.18)-links,bindung?hoehe-.01:1));
      if(stiel<0 && !fest) {
        // Speer (vorderer Griff bei negativem Y), Foto 5 und rechts.py.
        // Beim Vorbeugen zählt die Höhe im Raum und am Schultergürtel.
        const arm=u.subVectors(R.knick,R.oben);
        const hub=arm.dot(lot), relativerHub=arm.dot(radial);
        f[j++]=12*Math.max(0,hub+.02);
        f[j++]=12*Math.max(0,relativerHub+.02);
        if(hub>-.005 || relativerHub>-.005) fehler=true;
        const aussen=u.subVectors(R.gelenk,R.knick).dot(quer);
        f[j++]=2*Math.min(0,aussen-.02);
        f[j++]=(genau ? .01:.3)*Math.max(0,relativerHub+a.speertiefe);
      }
      if(L.knick.dot(seitlich)<.14 && v.subVectors(L.knick,L.oben).dot(lot)>.04) fehler=true;
      const luft=Math.min(abstand(R.oben,R.knick,L.oben,L.knick),abstand(R.knick,R.kuerzer,L.oben,L.knick),
        abstand(R.oben,R.knick,L.knick,L.kuerzer),abstand(R.knick,R.kuerzer,L.knick,L.kuerzer));
      f[j++]=10*Math.max(0,2*a.radius+.008-luft);
      if(luft<2*a.radius+.003 || links<.14 && hoehe>.03) fehler=true;
      // Beide Hände dürfen am Stiel gleiten. Die Bahn der Spitze bleibt
      // auch beim Nachgreifen der hinteren Hand an die Aufnahme gebunden.
      schub=clamp(v.subVectors(spitze,R.griffpunkt).dot(R.linie),-gleiten,gleiten);
      punkt.copy(R.griffpunkt).addScaledVector(R.linie,schub);
      if(!fest) {
        const abweichung=v.subVectors(punkt,spitze).length();
        if(abweichung>(aktiv ? .03:.19)) fehler=true;
        vektor(v,rueckkehr ? .24:genau?(aktiv?2:.45):aktiv?3:sprung?2:.85);
        vektor(v.copy(punkt).addScaledVector(R.linie,laenge).sub(stielziel),genau ? .015:.18);
        f[j++]=(genau ? .003:.08)*schub;
        // Nach dem Lösen der zweiten Hand den Ellbogen in dieselbe
        // Tragestellung überführen wie die Faust. Die Spitze allein
        // lässt die Schwenkebene im letzten Mischbild unbestimmt.
        if(tragen>0 && !bindung) {
          vektor(v.copy(y).applyQuaternion(R.vorlage).sub(R.grenze),tragen*R.elle.b.position.length());
          vektor(v.subVectors(R.oben,R.ursprung).sub(R.schulter),tragen);
        }
      }
      if(bindung>0) {
        const ort=v.subVectors(L.griffpunkt,punkt).dot(R.linie)-laenge;
        const nah=nahgriff-schub;
        const platz=stiel>0?Math.max(nah,Math.min(ort,stiel)):Math.min(nah,Math.max(ort,stiel));
        const gewicht=hieb && bindung===1?(genau?10:2):bindung*(genau ? .05:1);
        f[j++]=(genau ? .01:.45)*Math.min(0,L.griffpunkt.dot(seitlich));
        f[j++]=(genau ? .01:.35)*Math.min(0,L.griffpunkt.dot(vorn)-.20);
        vektor(v.subVectors(L.griffpunkt,punkt).addScaledVector(R.linie,-laenge-platz),gewicht);
        vektor(u.addVectors(L.linie,R.linie),gewicht*.075);
        if(bindung===1 && hieb && (v.length()>.0004 || u.length()>.01)) fehler=true;
      }
      if(bindung<1) {
        vektor(v.subVectors(L.gelenk,L.ursprung).sub(L.ort),(1-bindung)*(genau ? .1:1));
        vektor(u.copy(y).applyQuaternion(L.vorlage).sub(L.grenze),.1*(1-bindung));
      }
      return j;
    };
    s.loese(messe,fest?10:0,sprung?6:3);
    if(fehler) {
      genau=true;
      s.loese(messe,fest?10:0,hieb?7:10);
    }
    if(!fest) R.uebernehme();
    L.uebernehme();
    L.pruefeSeite(true,R);
    punkt.copy(L.oben).sub(L.ursprung);
    ellbogen.copy(L.knick).sub(L.ursprung);
    ende.copy(L.kuerzer).sub(L.ursprung);
    return schub;
  }

  /** Freie Spur. Kein Griffziel, keine Abstands- oder Haltungsvorgabe. */
  aufnahme(dt:number,jacke:Kimodojacke|false=jackeAmRig(this.figur),hieb=false) {
    this.pruefeSeite(false);
    this.spitze.setScalar(0);
    this.griff.setScalar(0);
    this.lies();
    this.stelle(dt,false,hieb,false);
    if(jacke) this.stoff(jacke);
  }

  /** Auch beim Ausweichen vor der Jacke gilt das Bewegungsfenster
   * der gerade gelösten Aufnahme, insbesondere nach der Landung. */
  imFenster(oben:V,ellbogen:Q) {
    const hub=hebung(oben), hinten=rueck(oben), beuge=acos(1-2*(ellbogen.x**2+ellbogen.z**2));
    const {min,max}=this;
    return hub>=min[0] && hub<=max[0] && hinten>=min[1] && hinten<=max[1]
      && beuge>=min[2] && beuge<=max[2];
  }

  /** Beim Lösen der zweiten Hand in den Ausweichschritt darf der
   * Ellbogen der Hand nicht vorauseilen. Wie beim Zweihandgriff beide
   * Wege im Raum ab Schultermitte messen. Nur den überzähligen Weg
   * auf dem Oberarmbogen kürzen, der Ellbogenwinkel bleibt erhalten. */
  loesen(rechts:Kimodoarm,dt:number) {
    if(!this.bekannt || !rechts.bekannt)return;
    mitte.addVectors(this.altSchulter,rechts.altSchulter).multiplyScalar(.5);
    this.schritt.subVectors(this.altElle,mitte).applyQuaternion(this.altBrust);
    this.weg.subVectors(this.altHand,mitte).applyQuaternion(this.altBrust);
    this.arm.b.getWorldPosition(punkt);
    mitte.addVectors(punkt,rechts.arm.b.getWorldPosition(v)).multiplyScalar(.5);
    this.hand.b.getWorldPosition(ende).sub(mitte);
    this.elle.b.getWorldPosition(ellbogen).sub(mitte);
    const weg=ellbogen.distanceTo(this.schritt);
    const rand=A.armfreiheit.handanteil*ende.distanceTo(this.weg)+dt*A.armfreiheit.vorlauf;
    if(weg<=rand)return;
    punkt.sub(mitte);
    ziel.copy(ellbogen).lerp(this.schritt,1-rand/weg).sub(punkt).normalize();
    delta.setFromUnitVectors(ellbogen.sub(punkt).normalize(),ziel);
    this.blatt.b.getWorldQuaternion(q);
    this.arm.b.quaternion.premultiply(delta.multiply(q).premultiply(q.invert()));
  }

  /** Beim Durchschwingen des Unterarms den Punkt der größten Annäherung
   * an die Brustachse suchen. Die Schulterbreite liefert nur den Suchraum.
   * Erst ein tatsächlicher Schnitt mit dem Stoff löst eine Drehung aus. */
  private stoff(jacke:Kimodojacke) {
    jacke.seitenweg=0;
    const b=this.blatt.b,a=this.arm.b,seite=this.vz>0?'l':'r';
    const achse=arm.copy(b.quaternion).multiply(a.quaternion);
    punkt.copy(a.position).applyQuaternion(b.quaternion).add(b.position);
    elleNeu.copy(this.elle.b.position).applyQuaternion(achse).add(punkt);
    handNeu.copy(this.hand.b.position).applyQuaternion(achse.multiply(this.elle.b.quaternion)).add(elleNeu);
    v.subVectors(handNeu,elleNeu).setY(0);
    const t=clamp(-elleNeu.dot(v)/Math.max(1e-10,v.lengthSq()),0,1);
    const nah=radial.copy(elleNeu).lerp(handNeu,t);
    const r=Math.hypot(nah.x,nah.z),tiefe=Math.abs(punkt.x)-r;
    if(tiefe<=0 || !jacke.schneidet(seite)) return;
    // Nach vorn ausweichen, seitlich nur so weit, wie der Abstand
    // zum Rumpf noch fehlt. Der Netztest übernimmt den letzten Rest.
    const laenge=punkt.y-nah.y;
    if(laenge<=0) return;
    const max=FIGUR.kimodo.jacke;
    const alpha=Math.min(max.medianGrad*GRAD,Math.atan2(tiefe,laenge));
    const vor=clamp(nah.z/Math.max(1e-10,r),0,1);
    const seit=this.vz*Math.sqrt(1-vor*vor);
    q.setFromAxisAngle(v.set(-vor,0,seit),alpha);
    // Ist der Ellbogen schon außen, kann die Beugeebene um den
    // Oberarm drehen, ohne diesen noch weiter nach außen zu führen.
    const frei=MathUtils.smoothstep(this.vz*(elleNeu.x-punkt.x),0,A.armfreiheit.radius);
    if(frei) {
      v.subVectors(elleNeu,punkt).normalize();
      const hebel=u.subVectors(handNeu,elleNeu).cross(v).x;
      q.slerp(rest.setFromAxisAngle(v,-Math.sign(hebel*this.vz)*alpha),frei);
    }
    const weg=(p:V)=>Math.abs(u.subVectors(p,punkt).applyQuaternion(q).add(punkt).x-p.x);
    jacke.seitenweg=Math.max(weg(elleNeu),weg(handNeu));
    a.quaternion.premultiply(q.multiply(b.quaternion).premultiply(rest.copy(b.quaternion).invert()));
  }

  stelle(dt:number,arbeit:boolean,hieb:boolean,gebunden:boolean,gleiten=0,tragen=false) {
    const {basis,vorlage,lage,ort,schulter}=this;
    const {vz,alt,min,max,werte:t,scharnier}=this;
    this.fenster(dt,arbeit);
    // Numerische Reserve für die Zerlegung am Unterarmende.
    const tempo=(hieb?A.handwechsel.schlag:A.handwechsel.sonst)*dt*g*(1-1e-4);
    schwenke(zuletzt,vz,alt[4],alt[5]);
    const a=this.elle.b.position.length(), b=this.hand.b.position.length(), c=schulter.length();
    // Oberarm auf die Beugeebene der Aufnahme drehen. An der
    // Streckgrenze ist deren Normale unbestimmt. Das vorige Scharnier
    // parallel zur neuen Schulter-Hand-Achse mitführen.
    v.copy(y).applyQuaternion(vorlage);
    u.copy(y).applyQuaternion(this.elle.b.quaternion).applyQuaternion(vorlage);
    const beugung=acos(v.dot(u));
    achse.subVectors(ort,schulter).normalize();
    ausgang.copy(vorlage);
    const normal=pol.crossVectors(v,u);
    if(normal.lengthSq()>1e-12) {
      normal.normalize();
      radial.copy(scharnier).applyQuaternion(vorlage);
      ausgang.premultiply(q.setFromAxisAngle(v,Math.atan2(u.crossVectors(radial,normal).dot(v),radial.dot(normal))));
    }
    if(this.bekannt) {
      radial.copy(scharnier).applyQuaternion(this.vorher).projectOnPlane(achse).normalize();
      normal.copy(scharnier).applyQuaternion(ausgang);
      const winkel=Math.atan2(u.crossVectors(normal,radial).dot(achse),normal.dot(radial));
      ausgang.premultiply(q.setFromAxisAngle(achse,winkel*(1-MathUtils.smoothstep(beugung,0,A.scharnier*GRAD))));
    }
    elle.setFromAxisAngle(scharnier,beugung);
    delta.copy(ausgang).multiply(elle).invert().multiply(lage).multiply(r.copy(this.hand.ruhe).invert());
    const drall=2*Math.atan2(delta.y,delta.w);
    v.copy(y).applyQuaternion(delta).applyAxisAngle(y,-drall);
    t.fill(0);
    t[2]=clamp(beugung,min[2],max[2]);
    t[3]=clamp(kurz(vz*drall+A.ellbogen.achse*GRAD),min[3],max[3]);
    t[4]=clamp(Math.atan2(vz*v.x,v.y),min[4],max[4]);
    t[5]=clamp(Math.asin(clamp(v.z,-1,1)),min[5],max[5]);
    // Die räumliche Restdrehung prüfen, auch wenn Beugen und
    // seitliches Abwinkeln gleichzeitig an ihre Grenzen kommen.
    // Vom nächsten zulässigen Punkt aus kürzen. Beim Einengen
    // des Arbeitsbereichs liegt alt bereits außerhalb des Fensters.
    const startF=clamp(alt[4],min[4],max[4]), startK=clamp(alt[5],min[5],max[5]);
    if(this.bekannt) for(let i=0;i<12;i++) {
      const weg=schwenke(rest,vz,t[4],t[5]).angleTo(zuletzt);
      if(weg<=tempo+1e-9) break;
      t[4]=MathUtils.lerp(startF,t[4],.999*tempo/weg);
      t[5]=MathUtils.lerp(startK,t[5],.999*tempo/weg);
    }
    ziel.copy(this.ziel); faust.copy(this.faust);
    const d=ziel.length();
    richtung.copy(ziel).normalize();
    pol.copy(schulter).projectOnPlane(richtung).normalize();
    // Einzelarm für Tragen, freie Hand oder rechten Startwert.
    // Die gebundene linke Hand läuft ausschließlich über gemeinsam().
    let trennen=false;
    let freiheit=0, schnitt=0;
    const reserve=A.waffenarm.eindringen;
    const auslauf=vz>0 && this.beidhaendig && this.bekannt;
    if(tragen) {
      nullpunkt.copy(this.blatt.b.position).applyQuaternion(brust);
      this.schritt.subVectors(this.altElle,this.altSchulter).add(schulter);
      this.weg.subVectors(this.altHand,this.altSchulter).add(schulter);
    }
    const versuch=()=>{
      schwenke(rest,vz,t[4],t[5]);
      if(this.bekannt && rest.angleTo(zuletzt)>tempo+1e-8) return Infinity;
      elle.setFromAxisAngle(scharnier,t[2]);
      hand.setFromAxisAngle(y,vz*(t[3]-A.ellbogen.achse*GRAD)).multiply(rest).multiply(this.hand.ruhe);
      gelenk.copy(elle).multiply(hand);
      mitte.copy(y).multiplyScalar(b).applyQuaternion(elle).addScaledVector(y,a);
      hebel.copy(this.spitze).addScaledVector(this.schaft,t[6]).applyQuaternion(gelenk).add(mitte);
      punkt.copy(schulter);
      arm.copy(ausgang);
      if(gebunden) {
        const laengs=clamp((c*c+d*d-hebel.lengthSq())/(2*Math.max(d,1e-8)),-c,c);
        const radius=Math.sqrt(Math.max(0,c*c-laengs*laengs));
        punkt.copy(richtung).multiplyScalar(laengs).addScaledVector(pol,radius).applyAxisAngle(richtung,t[1]);
        achse.subVectors(ziel,punkt).normalize();
        arm.premultiply(q.setFromUnitVectors(v.copy(hebel).normalize().applyQuaternion(arm),achse));
        // Wähle auf dem Kreis den Ast des vorigen Ellbogens. Die
        // Projektion des relativen Quaternions ist unabhängig von
        // dessen Vorzeichen, auch wenn die Clipspur bei π wechselt.
        let winkel=t[0];
        if(this.bekannt && vz<0) {
          r.copy(this.vorher).multiply(q.copy(arm).invert());
          winkel+=2*Math.atan2(achse.dot(v.set(r.x,r.y,r.z)),r.w);
        }
        arm.premultiply(q.setFromAxisAngle(achse,winkel));
      }
      if(!gebunden && this.beidhaendig) {
        arm.premultiply(q.setFromAxisAngle(x,t[0])).premultiply(q.setFromAxisAngle(z,t[1]));
      }
      // Ist der freie Schwenk um die Griffachse erschöpft, kann
      // sich der Oberarm zur Entflechtung vom Griffziel lösen.
      if(t[7] || t[8] || t[9]) {
        arm.premultiply(q.setFromAxisAngle(x,t[7])).premultiply(q.setFromAxisAngle(y,t[8]))
          .premultiply(q.setFromAxisAngle(z,t[9]));
      }
      if(t[10] || t[11] || t[12]) {
        punkt.applyAxisAngle(x,t[10]).applyAxisAngle(y,t[11]).applyAxisAngle(z,t[12]);
      }
      // Am vorderen Griff gilt die Schultergrenze auch für den
      // Ellbogenschwenk um die Schulter-Hand-Achse beim Loslassen.
      if(vz>0 && this.beidhaendig && this.bekannt) arm.copy(q.copy(this.vorher).rotateTowards(arm,A.schulter.tempo*g*dt));
      v.copy(y).applyQuaternion(arm);
      const hub=clamp(hebung(v),min[0],max[0]), seit=Math.sin(hub);
      const tief=Math.min(seit,Math.sin(max[1]));
      const hoch=min[1]>0?-Math.sin(min[1]):seit;
      const hinten=clamp(v.z*seit/Math.max(1e-10,Math.hypot(v.x,v.z)),-tief,hoch);
      u.set((Math.sign(v.x)||vz)*Math.sqrt(Math.max(0,seit*seit-hinten*hinten)),-Math.cos(hub),hinten);
      // Rückführgrenze auf dem kürzesten Bogen erreichen. Bei
      // unveränderter Hebung würde der Ellbogen seitwärts ausbrechen.
      if(!gebunden && !this.beidhaendig && -v.z>tief && hub===hebung(v))
        u.set(v.x,v.y,0).setLength(Math.sqrt(1-tief*tief)).setZ(-tief);
      arm.premultiply(q.setFromUnitVectors(v,u)).normalize();
      freiheit=0;
      if(this.beidhaendig) {
        // Foto 6. Neben der Griffachse auch die Seite des Ellbogens
        // und den freien Weg bis zur anderen Hand berücksichtigen.
        const {radius,hub}=A.armfreiheit;
        ellbogen.copy(punkt).addScaledVector(u,a);
        const seite=v.addVectors(ellbogen,nullpunkt).dot(seitlich)*vz;
        const hoch=a*u.dot(lot);
        schnitt=Math.max(0,reserve-seite)**2+Math.max(0,hoch-hub+reserve)**2;
        freiheit=Math.max(0,radius-seite)**2+Math.max(0,hoch-hub+radius/2)**2;
        if(vz<0 && this.zweiterGriff) {
          // Die Spitze bleibt geführt. Den Schaft der linken Hand
          // so weit entgegenbringen, dass sie ihn von ihrer Seite
          // erreichen kann, ohne über den rechten Arm zu greifen.
          let ort=this.zweiterGriff+t[6];
          // Am Speer zählt der nächste erreichbare Schaftpunkt
          // zum letzten Griff im mitbewegten Brustraum.
          if(this.zweiterGriff<0 && this.folgt) {
            const laengs=radial.copy(this.schaft).applyQuaternion(gelenk).applyQuaternion(arm);
            v.copy(this.griff).applyQuaternion(gelenk).add(mitte).applyQuaternion(arm).add(punkt);
            ort=clamp(u.subVectors(this.griffLinks,v).dot(laengs),ort,-A.tragen.faust);
            freiheit+=.015*v.addScaledVector(laengs,ort).distanceToSquared(this.griffLinks);
          }
          v.copy(this.griff).addScaledVector(this.schaft,ort)
            .applyQuaternion(gelenk).add(mitte).applyQuaternion(arm).add(punkt).add(nullpunkt);
          freiheit+=.04*Math.max(0,-v.dot(seitlich))**2;
          if(this.zweiterGriff<0) freiheit+=.04*Math.max(0,A.tragen.faust-v.dot(vorn))**2;
        }
        if(vz>0) {
          ende.copy(y).applyQuaternion(elle).applyQuaternion(arm).multiplyScalar(b-radius).add(ellbogen);
          const platz=abstandRechts(punkt,ellbogen,ende);
          schnitt+=Math.max(0,2*radius+reserve-platz)**2;
          freiheit+=Math.max(0,2*radius+reserve-platz)**2;
        }
      }
      if(auslauf) {
        const zentrum=radial.addVectors(punkt,andereSchulter).multiplyScalar(.5);
        const e=v.subVectors(ellbogen,zentrum).distanceTo(this.schritt);
        const h=u.copy(mitte).applyQuaternion(arm).add(punkt).sub(zentrum).distanceTo(this.weg);
        freiheit+=.02*Math.max(0,e-1.18*h-1.8*dt)**2;
      }
      if(tragen) {
        const e=v.copy(y).applyQuaternion(arm).multiplyScalar(a).add(punkt).distanceTo(this.schritt);
        const h=u.copy(mitte).applyQuaternion(arm).add(punkt).distanceTo(this.weg);
        freiheit+=Math.max(0,v.add(nullpunkt).dot(seitlich)+.015)**2;
        freiheit+=.02*Math.max(0,e-h-dt)**2;
      }
      if(trennen) freiheit+=1000*schnitt;
      if(!gebunden) return 1000*freiheit+.001*(t[0]**2+t[1]**2);
      const spitzenfehler=hebel.applyQuaternion(arm).add(punkt).distanceToSquared(ziel);
      const grifffehler=v.copy(this.griff).addScaledVector(this.schaft,t[6]).applyQuaternion(gelenk).add(mitte).applyQuaternion(arm).add(punkt).distanceToSquared(faust);
      const dreh=this.bekannt?arm.angleTo(this.vorher):0;
      // Fehlerquadrate in m². Bei gleicher Spitzenbahn zählt
      // der Weg des Ellbogens über dem Schultertempo am Oberarm.
      return 1000*freiheit+100*spitzenfehler+grifffehler+t[6]**2+punkt.distanceToSquared(schulter)
        +(a*Math.max(0,dreh-A.schulter.tempo*g*dt))**2
        +.002*((t[2]-beugung)**2+t[0]**2+dreh*dreh)+.0001*(t[3]**2+t[4]**2+t[5]**2);
    };
    // Numerische Schrittweite in rad bzw. m. Nur die Winkel und
    // der Schaftversatz variieren. Die Segmentlängen bleiben fest.
    let preis=versuch();
    const suche=(frei=false)=>{
      for(let schritt=.40;schritt>(vz>0 ? .0002:.004);schritt/=2) for(const i of frei?ausweichsuche:griffsuche) {
        if(!gebunden && i>=2 && i<=6) continue;
        if(i===6 && !gleiten) continue;
        const vorher=t[i];
        for(const vor of [1,-1]) {
          const wert=vorher+vor*schritt;
          t[i]=i===6?clamp(wert,-gleiten,gleiten):i>=2 && i<=5?clamp(wert,min[i],max[i]):wert;
          const p=versuch();
          if(p<preis) {preis=p;break;}
          t[i]=vorher;
        }
      }
    };
    if(preis>1e-6) {
      suche();
      preis=versuch();
      if(this.beidhaendig && freiheit>0) {
        suche();
        versuch();
      }
    }
    if(this.beidhaendig && schnitt>0) {
      trennen=true;
      preis=versuch();
      for(let i=0;i<3 && schnitt>0;i++) {
        suche(true);
        preis=versuch();
      }
    }
    blatt.copy(basis).premultiply(q.setFromUnitVectors(v.copy(schulter).normalize(),u.copy(punkt).normalize()));
    this.blatt.b.quaternion.copy(brust).invert().multiply(blatt);
    this.arm.b.quaternion.copy(blatt).invert().multiply(arm);
    this.elle.b.quaternion.copy(elle);
    this.hand.b.quaternion.copy(hand);
    return t[6];
  }
}
