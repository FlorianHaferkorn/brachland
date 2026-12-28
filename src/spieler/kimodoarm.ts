/** D1463. Inverse Kinematik im neutralen Brustraum. Die Spitze der
 * Aufnahme führt. Für feste Gelenkwinkel ist der Weg Schulter–Spitze
 * bekannt. Die Schulter liegt auf dem Schnitt zweier Kugeln, der
 * Oberarm darf noch um die Verbindung Schulter–Spitze schwenken. */
import { MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { GRAD } from '../figur/werte.js';

const {clamp}=MathUtils;
const g=GRAD*(1-2**-18);
const x=new V(1,0,0), y=new V(0,1,0);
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

export class Kimodoarm {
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
  // siebte ist die Verschiebung am Speer in m.
  private readonly alt=new Float64Array(6);
  private readonly min=new Float64Array(6);
  private readonly max=new Float64Array(6);
  private readonly werte=new Float64Array(7);
  readonly schaft=new V();
  private dauer=0;

  constructor(figur:Object3D,seite:'l'|'r') {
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

  stelle(dt:number,arbeit:boolean,hieb:boolean,gebunden:boolean,gleiten=0) {
    const {basis,vorlage,lage,ort,schulter}=this;
    const {vz,alt,min,max,werte:t,scharnier}=this;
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
    const tempo=(hieb?A.handwechsel.schlag:A.handwechsel.sonst)*dt*g;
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
    t[0]=t[1]=t[6]=0;
    t[2]=clamp(beugung,min[2],max[2]);
    t[3]=clamp(kurz(vz*drall+A.ellbogen.achse*GRAD),min[3],max[3]);
    t[4]=clamp(Math.atan2(vz*v.x,v.y),min[4],max[4]);
    t[5]=clamp(Math.asin(clamp(v.z,-1,1)),min[5],max[5]);
    // Die räumliche Restdrehung prüfen, auch wenn Beugen und
    // seitliches Abwinkeln gleichzeitig an ihre Grenzen kommen.
    if(this.bekannt) for(let i=0;i<8;i++) {
      const weg=schwenke(rest,vz,t[4],t[5]).angleTo(zuletzt);
      if(weg<=tempo+1e-9) break;
      for(const j of [4,5]) t[j]=MathUtils.lerp(alt[j],t[j],.999*tempo/weg);
    }
    ziel.copy(this.ziel); faust.copy(this.faust);
    const d=ziel.length();
    richtung.copy(ziel).normalize();
    pol.copy(schulter).projectOnPlane(richtung).normalize();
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
        punkt.copy(richtung).multiplyScalar(laengs).addScaledVector(pol,Math.sqrt(Math.max(0,c*c-laengs*laengs))).applyAxisAngle(richtung,t[1]);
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
      // Am vorderen Griff gilt die Schultergrenze auch für den
      // Ellbogenschwenk um die Schulter-Hand-Achse beim Loslassen.
      if(vz>0 && this.bekannt) arm.copy(q.copy(this.vorher).rotateTowards(arm,A.schulter.tempo*g*dt));
      v.copy(y).applyQuaternion(arm);
      const hub=clamp(hebung(v),min[0],max[0]), seit=Math.sin(hub);
      const tief=Math.min(seit,Math.sin(max[1]));
      const hoch=min[1]>0?-Math.sin(min[1]):seit;
      const hinten=clamp(v.z*seit/Math.max(1e-10,Math.hypot(v.x,v.z)),-tief,hoch);
      u.set((Math.sign(v.x)||vz)*Math.sqrt(Math.max(0,seit*seit-hinten*hinten)),-Math.cos(hub),hinten);
      arm.premultiply(q.setFromUnitVectors(v,u)).normalize();
      if(!gebunden) return 0;
      const spitzenfehler=hebel.applyQuaternion(arm).add(punkt).distanceToSquared(ziel);
      const grifffehler=v.copy(this.griff).addScaledVector(this.schaft,t[6]).applyQuaternion(gelenk).add(mitte).applyQuaternion(arm).add(punkt).distanceToSquared(faust);
      const dreh=this.bekannt?arm.angleTo(this.vorher):0;
      // Fehlerquadrate in m². Bei gleicher Spitzenbahn zählt
      // der Weg des Ellbogens über dem Schultertempo am Oberarm.
      return 100*spitzenfehler+grifffehler+t[6]**2+punkt.distanceToSquared(schulter)
        +(a*Math.max(0,dreh-A.schulter.tempo*g*dt))**2
        +.002*((t[2]-beugung)**2+t[0]**2+dreh*dreh)+.0001*(t[3]**2+t[4]**2+t[5]**2);
    };
    // Numerische Schrittweite in rad bzw. m. Nur die Winkel und
    // der Schaftversatz variieren. Die Segmentlängen bleiben fest.
    let preis=versuch();
    if(gebunden && preis>1e-6) {
      for(let schritt=.40;schritt>.004;schritt/=2) for(const i of [2,0,1,3,4,5,6]) {
        if(i===6 && !gleiten) continue;
        const vorher=t[i];
        for(const vor of [1,-1]) {
          t[i]=i===6?clamp(vorher+vor*schritt,-gleiten,gleiten):i<2?vorher+vor*schritt:clamp(vorher+vor*schritt,min[i],max[i]);
          const p=versuch();
          if(p<preis) {preis=p;break;}
          t[i]=vorher;
        }
      }
      versuch();
    }
    blatt.copy(basis).premultiply(q.setFromUnitVectors(v.copy(schulter).normalize(),u.copy(punkt).normalize()));
    this.blatt.b.quaternion.copy(brust).invert().multiply(blatt);
    this.arm.b.quaternion.copy(blatt).invert().multiply(arm);
    this.elle.b.quaternion.copy(elle);
    this.hand.b.quaternion.copy(hand);
    return t[6];
  }
}
