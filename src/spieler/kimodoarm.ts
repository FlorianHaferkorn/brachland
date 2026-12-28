/** D1463. Inverse Kinematik im neutralen Brustraum. Die Spitze der
 * Aufnahme führt. Für feste Gelenkwinkel ist der Weg Schulter–Spitze
 * bekannt. Die Schulter liegt auf dem Schnitt zweier Kugeln, der
 * Oberarm darf noch um die Verbindung Schulter–Spitze schwenken. */
import { MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { GRAD } from '../figur/werte.js';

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
const laengsGriff=new V(),laengsZiel=new V();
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
const lot=new V(),ellbogen=new V(),ende=new V(),nullpunkt=new V();
const andereSchulter=new V(),andereElle=new V(),andereHand=new V();
function abstandRechts(s:V,e:V,h:V) {
  return Math.min(abstand(s,e,andereSchulter,andereElle),abstand(s,e,andereElle,andereHand),
    abstand(e,h,andereSchulter,andereElle),abstand(e,h,andereElle,andereHand));
}
const startwinkel=[[1,0],[-1,0],[1,Math.PI/2],[-1,-Math.PI/2]];
const griffsuche=[2,0,1,3,4,5,6];
const ausweichsuche=[7,8,9,10,11,12,...griffsuche];
const verschoben=new V(), elleNeu=new V(), handNeu=new V(), zumBrustraum=new Q();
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
  private readonly beste=new Float64Array(13);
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

  stelle(dt:number,arbeit:boolean,hieb:boolean,gebunden:boolean,gleiten=0,vorschub=0) {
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
    let d=ziel.length();
    const fuehren=gebunden && vz>0;
    if(fuehren) {
      laengsGriff.subVectors(this.griff,this.spitze).normalize();
      laengsZiel.subVectors(faust,ziel).normalize();
    }
    richtung.copy(ziel).normalize();
    pol.copy(schulter).projectOnPlane(richtung).normalize();
    // Gewichte und Suchweiten sind numerische Setzungen. Erst
    // innerhalb der Griffbindung suchen. Bei einer verbleibenden
    // Überschneidung hat die Trennung Vorrang vor dem Griffziel.
    let ast=1, trennen=false;
    let freiheit=0, schnitt=0;
    const reserve=A.waffenarm.eindringen;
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
        if(fuehren) {
          // Längs des Stiels darf die Faust gleiten. Quer dazu
          // müssen Griffmitte und Schaftrichtung zugleich passen.
          ziel.copy(this.ziel).addScaledVector(laengsZiel,t[6]);
          faust.copy(this.faust).addScaledVector(laengsZiel,t[6]);
          d=ziel.length();
          richtung.copy(ziel).normalize();
          pol.copy(schulter).projectOnPlane(richtung).normalize();
        }
        const laengs=clamp((c*c+d*d-hebel.lengthSq())/(2*Math.max(d,1e-8)),-c,c);
        const radius=Math.sqrt(Math.max(0,c*c-laengs*laengs));
        let bogen=t[1];
        if(fuehren && radius>1e-8) {
          // Auf dem Schulterkreis die Projektion des Hebels auf die
          // Stielachse erhalten. Dann genügt eine Drehung um den
          // Hebel, um die Faust auch längs des Stiels auszurichten.
          const quer=radial.crossVectors(richtung,pol);
          const x=pol.dot(laengsZiel), z=quer.dot(laengsZiel);
          const ort=ziel.dot(laengsZiel)-hebel.dot(v.copy(laengsGriff).applyQuaternion(gelenk));
          const soll=(ort-laengs*richtung.dot(laengsZiel))/(radius*Math.max(1e-8,Math.hypot(x,z)));
          const mitte=Math.atan2(z,x);
          bogen+=mitte-ast*Math.sign(mitte||1)*acos(soll);
        }
        punkt.copy(richtung).multiplyScalar(laengs).addScaledVector(pol,radius).applyAxisAngle(richtung,bogen);
        achse.subVectors(ziel,punkt).normalize();
        arm.premultiply(q.setFromUnitVectors(v.copy(hebel).normalize().applyQuaternion(arm),achse));
        // Wähle auf dem Kreis den Ast des vorigen Ellbogens. Die
        // Projektion des relativen Quaternions ist unabhängig von
        // dessen Vorzeichen, auch wenn die Clipspur bei π wechselt.
        let winkel=t[0];
        if(fuehren) {
          v.copy(laengsGriff).applyQuaternion(gelenk).applyQuaternion(arm).projectOnPlane(achse);
          u.copy(laengsZiel).projectOnPlane(achse);
          winkel+=Math.atan2(radial.crossVectors(v,u).dot(achse),v.dot(u));
        } else if(this.bekannt && vz<0) {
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
      if(vz>0 && this.bekannt) arm.copy(q.copy(this.vorher).rotateTowards(arm,A.schulter.tempo*g*dt));
      v.copy(y).applyQuaternion(arm);
      const hub=clamp(hebung(v),min[0],max[0]), seit=Math.sin(hub);
      const tief=Math.min(seit,Math.sin(max[1]));
      const hoch=min[1]>0?-Math.sin(min[1]):seit;
      const hinten=clamp(v.z*seit/Math.max(1e-10,Math.hypot(v.x,v.z)),-tief,hoch);
      u.set((Math.sign(v.x)||vz)*Math.sqrt(Math.max(0,seit*seit-hinten*hinten)),-Math.cos(hub),hinten);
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
      if(trennen) freiheit+=1000*schnitt;
      if(!gebunden) return 1000*freiheit+.001*(t[0]**2+t[1]**2);
      const spitzenfehler=hebel.applyQuaternion(arm).add(punkt).distanceToSquared(ziel);
      const grifffehler=v.copy(this.griff).addScaledVector(this.schaft,t[6]).applyQuaternion(gelenk).add(mitte).applyQuaternion(arm).add(punkt).distanceToSquared(faust);
      const dreh=this.bekannt?arm.angleTo(this.vorher):0;
      // Fehlerquadrate in m². Bei gleicher Spitzenbahn zählt
      // der Weg des Ellbogens über dem Schultertempo am Oberarm.
      if(vz>0) return 1000*freiheit+100*spitzenfehler+grifffehler+.0001*(punkt.distanceToSquared(schulter)+t[6]**2)
        +.000001*((t[2]-beugung)**2+t[0]**2+dreh*dreh);
      return 1000*freiheit+100*spitzenfehler+grifffehler+t[6]**2+punkt.distanceToSquared(schulter)
        +(a*Math.max(0,dreh-A.schulter.tempo*g*dt))**2
        +.002*((t[2]-beugung)**2+t[0]**2+dreh*dreh)+.0001*(t[3]**2+t[4]**2+t[5]**2);
    };
    // Numerische Schrittweite in rad bzw. m. Nur die Winkel und
    // der Schaftversatz variieren. Die Segmentlängen bleiben fest.
    const grenze=fuehren?vorschub:gleiten;
    let preis=versuch();
    const suche=(frei=false)=>{
      for(let schritt=.40;schritt>(vz>0?.0002:.004);schritt/=2) for(const i of frei?ausweichsuche:griffsuche) {
        if(!gebunden && i>=2 && i<=6) continue;
        if(i===6 && !gleiten && !vorschub) continue;
        const vorher=t[i];
        for(const vor of [1,-1]) {
          const wert=vorher+vor*schritt;
          t[i]=i===6?clamp(wert,-gleiten,grenze):i>=2 && i<=5?clamp(wert,min[i],max[i]):wert;
          const p=versuch();
          if(p<preis) {preis=p;break;}
          t[i]=vorher;
        }
      }
    };
    if(preis>1e-6) {
      suche();
      if(fuehren && this.bekannt && preis>A.waffenarm.eindringen**2*100) {
        // Beim Wechsel der Hiebrichtung kann der andere Schnittpunkt
        // näher am vorigen Arm liegen. Von dort noch einmal anlegen.
        let wahl=ast;
        this.beste.set(t);
        let bestpreis=preis;
        // Beide Äste von der letzten Pose und bei Restfehler
        // zusätzlich mit einer Vierteldrehung um den Hebel prüfen.
        for(const [seite,start] of startwinkel) {
          if(bestpreis<reserve**2) break;
          ast=seite;
          t.fill(0);
          for(let i=2;i<=5;i++) t[i]=clamp(alt[i],min[i],max[i]);
          t[0]=start;
          preis=versuch();
          suche();
          if(preis<bestpreis) {
            wahl=ast;
            this.beste.set(t);
            bestpreis=preis;
          }
        }
        t.set(this.beste);
        ast=wahl;
      }
      preis=versuch();
      if(this.beidhaendig && (freiheit>0 || fuehren && preis>reserve**2*100)) {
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
