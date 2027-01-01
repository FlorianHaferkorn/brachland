/** D1463. Die Fotos bestimmen den Tragegriff, die Clipbahn den Hieb.
 * Vor der nächsten Mixerprobe auch die Lage der Waffe zurückgeben. */
import { Mesh, Matrix4, MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import { GREIFT, type Griff } from '../kampf/griff.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import { axtblende, type Kimodowaffe } from './kimodowaffe.js';
import { Kimodokontakt } from './kimodokontakt.js';
import { koerper } from '../kampf/baukasten.js';
import teile from '../../content/waffenteile.json';
import type { Waffenbaukasten } from '../data/schema.js';
import { Kimodoarm } from './kimodoarm.js';
import { zweiKnochen } from './fussik.js';

const x=new V(1,0,0), y=new V(0,1,0), z=new V(0,0,1);
const q=new Q(), lage=new Q(), achse=new V(), quer=new V(), normal=new V(), rahmen=new Matrix4();
const ort=new V(), punkt=new V(), kurs=new Q();
const w=FIGUR.kimodo.bereit;
const schwerpunkt=koerper(teile as unknown as Waffenbaukasten,'speer',teile.familien.speer.referenz).schwerpunkt;
const axt=koerper(teile as unknown as Waffenbaukasten,'axt',teile.familien.axt.referenz);
const schliessen=A.finger.mitte/(A.finger.tempo*Math.cos(A.finger.spreizen*GRAD));
const brust=new Q().fromArray(A.neutral.spine_03).normalize();
const linie=new V(), clipspitze=new V(), clipgriff=new V();
const schaft=new V(), kante=new V();
const ober=new V(),unter=new V(),seite=new V(),ebene=new V();
function schraeg(l:Griff['lagen']['r'],grad:number) {
  // Die Kontaktpunkte werden linear gemischt. Der Winkel der
  // normierten Mischachse ist dabei nicht linear im Mischgewicht.
  const rand=Math.sin(grad*GRAD);
  let von=0,bis=1;
  for(let i=0;i<16;i++) {
    const t=(von+bis)/2;
    if(achse.fromArray(l[0].vorn).lerp(quer.fromArray(l[1].vorn),t).normalize().y>rand) bis=t;
    else von=t;
  }
  return von;
}
const zuHand=(v:V,l:Griff['lagen']['r'],anteil:number)=>v.fromArray(l[0].ort).lerp(quer.fromArray(l[1].ort),anteil);

const griffLage=new Q(),griffOrt=new V(),griffVor=new V(),innen=new V();
const zurHand=new Matrix4(),teilLage=new Matrix4();
const profile=new WeakMap<Object3D,number>();
// An der Axt ragt die Haube, an der Machete der Handschutz über
// den Schaftradius. Die Stützebene in der endgültigen Blattlage
// am gepackten Netz ablesen. Ein Wechsel der Waffe lädt neue Teile.
function innenkante(waffe:Object3D,roll:number,radius:number) {
  innen.set(-Math.sin(roll),0,Math.cos(roll));
  zurHand.copy(waffe.matrixWorld).invert();
  let breite=radius;
  waffe.traverse(o=>{
    if(!(o instanceof Mesh))return;
    let wert=profile.get(o);
    if(wert===undefined) {
      wert=0;
      teilLage.multiplyMatrices(zurHand,o.matrixWorld);
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++) wert=Math.max(wert,-punkt.fromBufferAttribute(p,i).applyMatrix4(teilLage).dot(innen));
      profile.set(o,wert);
    }
    breite=Math.max(breite,wert*waffe.scale.y);
  });
  return breite;
}

// Die Querachse im Unterarmraum steht senkrecht auf der Griffachse.
// Ihr Y-Anteil ist die seitliche Auslage des Unterarms. Die positive
// Lösung hält den Handrücken nach außen.
function handbreite(aus:number) {
  const {x,y,z}=griffVor;
  const r=x*x+z*z;
  const d=Math.sqrt(Math.max(0,r-aus*aus));
  return innen.set((z*d-x*aus*y)/r,aus,(-x*d-z*aus*y)/r).dot(griffOrt);
}

export class Kimodofuehrung {
  private readonly becken;
  private readonly kontakt;
  readonly rechts;
  readonly links;
  private readonly glieder;
  private readonly spur;
  private readonly blick;
  private readonly figur;
  private ausweichspur=false;
  private tritt=false;
  private readonly rumpf=new Q();
  private readonly huefte;
  private readonly wirbel;
  private readonly untenAlt=new Q();
  private readonly obenAlt=new Q();
  private ausgewichen=false;
  private seitenweg=0;
  private trenne=false;
  private gang=false;
  private freiLinks=false;
  private anteil=0;
  private seitenwinkel=0;
  private oeffnen=0;
  private gefasst=false;
  private nachlauf=0;
  private griffzeit=0;
  // Zeit im Holzschlag und das anschließende Lösen der linken Hand.
  private schlagzeit=0;
  private nachschlag=false;
  private amStiel=false;
  // Nach dem Ziehen, bis die Waffe ohne Ausweichen neben dem Bein hängt.
  private zieht=false;
  private zuletzt?:WaffenArt;
  private gesetzt?:Object3D;
  private readonly clipLage=new Q();
  private drall=0;
  private hiebzeit=0;
  private startdrall=0;
  private readonly vorher=new V();
  private readonly drehung=new Q();
  private readonly dreh=new Q();

  constructor(figur:Object3D) {
    this.figur=figur;
    this.kontakt=new Kimodokontakt(figur);
    this.becken=figur.getObjectByName('pelvis')!;
    this.huefte=['l','r'].map(s=>figur.getObjectByName('thigh_'+s)!);
    this.wirbel=A.mitbewegung.rumpf.map(n=>figur.getObjectByName(n)!);
    this.rechts=new Kimodoarm(figur,'r');
    this.links=new Kimodoarm(figur,'l');
    this.glieder=[...this.rechts.glieder,...this.links.glieder];
    this.blick=['neck_01','Head'].map(n=>({b:figur.getObjectByName(n)!,q:new Q(),alt:new Q()}));
    this.spur=this.glieder.map(({b})=>({b,q:new Q()}));
  }

  // Orientierung der Brust gegen die waagerechte Hüftachse. Die
  // Fußbindung versetzt den Rumpf nach dem Mixer, die aufgenommene
  // Verdrehung und beide Armschwünge im selben Bezugsraum erhalten.
  private brustlage(ziel:Q) {
    this.huefte[1].getWorldPosition(quer).sub(this.huefte[0].getWorldPosition(punkt));
    return ziel.setFromAxisAngle(y,Math.atan2(quer.z,quer.x))
      .multiply(this.rechts.blatt.b.parent!.getWorldQuaternion(lage));
  }

  // Unmittelbar nach dem Mixer bzw. dem Einsetzen der Sprungaufnahme.
  lies(ausweichen:boolean,gang:boolean,tritt=false) {
    this.ausweichspur=ausweichen;
    this.tritt=tritt;
    if(tritt) {
      this.brustlage(this.rumpf);
      for(const g of this.blick) g.q.copy(g.b.quaternion);
    }
    this.gang=gang;
    if(gang || ausweichen) for(const g of this.spur) g.q.copy(g.b.quaternion);
  }

  aufgenommen(links:boolean) {return this.ausweichspur || links && this.freiLinks;}

  loese() {
    if(!this.gesetzt && !this.ausweichspur) return;
    if(this.ausgewichen) {
      this.wirbel[0].quaternion.copy(this.untenAlt);
      this.wirbel[2].quaternion.copy(this.obenAlt);
      this.ausgewichen=false;
    }
    if(this.gesetzt) {
      this.gesetzt.position.copy(this.vorher);
      this.gesetzt.quaternion.copy(this.drehung);
    }
    for(const g of this.glieder) g.b.quaternion.copy(g.alt);
    if(this.tritt) for(const g of this.blick) g.b.quaternion.copy(g.alt);
    this.gesetzt=undefined;
    this.ausweichspur=false;
    this.tritt=false;
  }

  // Wenn der Schritt das Schienbein unter den Griff führt, muss der
  // Schultergürtel mitgehen. Den fehlenden Querweg durch Seitneigung
  // unter der Brust gewinnen. Oben gegenläufig drehen, damit beide
  // Arme und der Kopf ihre Orientierung im Raum behalten.
  ausweichen() {
    const weg=this.seitenweg;
    const [unten,,oben]=this.wirbel;
    // Auch die freie Aufnahme trägt quantisierte Quaternionen.
    // Dieselbe orthogonale Basis vor und nach der Gegenrotation.
    if(this.gang)for(const wirbel of this.wirbel)wirbel.quaternion.normalize();
    if(weg<=0 && !this.trenne)return;
    this.untenAlt.copy(unten.quaternion);
    this.obenAlt.copy(oben.quaternion);
    this.ausgewichen=true;
    if(weg>0)this.neige(weg);
    if(!this.trenne || !this.gesetzt)return;
    this.figur.updateWorldMatrix(true,true);
    const winkel=this.kontakt.brustwinkel(this.rechts,this.gesetzt,seite);
    if(winkel<=0)return;
    achse.copy(y).applyQuaternion(oben.getWorldQuaternion(q).invert());
    lage.setFromAxisAngle(achse,-Math.min(winkel,A.wirbel.drehen*GRAD));
    // Beim Rückschwung links kann die Gegenbewegung den Anschlag
    // erreichen. Nur den Überschuss um die Querachse abtragen.
    // Diese Drehung lässt alle Querabstände unverändert.
    achse.copy(seite).applyQuaternion(q);
    normal.copy(z).negate().applyQuaternion(this.dreh.copy(brust).invert()).applyQuaternion(lage);
    punkt.copy(y).applyQuaternion(this.links.arm.b.quaternion).applyQuaternion(this.links.blatt.b.quaternion).normalize();
    const grenze=Math.sin(A.schulter.zurueck*GRAD);
    if(punkt.dot(normal)>grenze) {
      const mitte=punkt.dot(achse)*normal.dot(achse);
      const cos=punkt.dot(normal)-mitte,sin=punkt.dot(quer.crossVectors(achse,normal));
      const rand=Math.acos(MathUtils.clamp((grenze-mitte)/Math.hypot(cos,sin),-1,1));
      const winkel=Math.atan2(sin,cos)-(sin<0?-rand:rand);
      lage.premultiply(this.dreh.setFromAxisAngle(achse,winkel));
    }
    oben.quaternion.multiply(lage);
    lage.invert();
    // Die Gegenbewegung am Schlüsselbein ohne zusätzlichen Drall.
    // Die Orientierung beider Arme einschließlich Griff bleibt erhalten.
    for(const arm of [this.links,this.rechts]) {
      const c=arm.blatt.b.quaternion,a=arm.arm.b.quaternion;
      q.multiplyQuaternions(lage,c);
      achse.copy(arm.arm.b.position).normalize();
      normal.copy(arm.arm.b.position).applyQuaternion(c);
      // Rechts sitzt die Trennebene am Ansatz des Schlüsselbeins.
      // Links die gemessene Schulterlinie auf den erreichbaren
      // Bereich um den mitgedrehten Ansatz zurückführen.
      quer.subVectors(arm.blatt.b.position,this.rechts.blatt.b.position);
      normal.add(quer).applyQuaternion(lage).sub(quer).normalize();
      c.premultiply(this.dreh.setFromUnitVectors(achse.applyQuaternion(c),normal));
      a.premultiply(this.dreh.copy(c).invert().multiply(q));
    }
  }

  private neige(weg:number) {
    const [unten,mitte,oben]=this.wirbel;
    const hebel=oben.getWorldPosition(ort).sub(unten.getWorldPosition(punkt));
    const alt=hebel.dot(seite);
    const ziel=Math.min(1,(alt+weg)/hebel.length());
    const alpha=Math.asin(ziel)-Math.asin(alt/hebel.length());
    const achse=normal.crossVectors(hebel,seite).normalize();
    lage.copy(unten.quaternion).multiply(mitte.quaternion).multiply(oben.quaternion);
    achse.applyQuaternion(unten.parent!.getWorldQuaternion(q).invert());
    unten.quaternion.premultiply(q.setFromAxisAngle(achse,alpha));
    oben.quaternion.copy(unten.quaternion).multiply(mitte.quaternion).normalize().invert().multiply(lage).normalize();
  }

  get legtAn() {return this.oeffnen>0;}

  get aktiv() {return !!this.gesetzt;}

  schritt(griff:Griff|undefined,art:WaffenArt|undefined,tragen:boolean,gier:number,schwung:Kimodowaffe['armschwung'],links:number,
    dt:number,arbeit:boolean,hieb:boolean,vorlauf:number,aktiv:boolean,holzschlag=false) {
    this.seitenweg=0;
    this.trenne=false;
    this.freiLinks=tragen && this.gang;
    const R=this.rechts,L=this.links;
    if(this.ausweichspur || griff && art) {
      for(const g of this.glieder) g.alt.copy(g.b.quaternion);
      for(const g of this.spur)
        if(this.ausweichspur || this.freiLinks && g.b.name.endsWith('_l')) g.b.quaternion.copy(g.q);
      if(this.tritt) {
        // Die Trägheit des Waffenwechsels betrifft nicht die
        // Kopfspur des Ausweichschritts.
        for(const g of this.blick) {
          g.alt.copy(g.b.quaternion);
          g.b.quaternion.copy(g.q);
        }
        this.brustlage(q).invert().multiply(this.rumpf);
        R.blatt.b.quaternion.premultiply(q);
        L.blatt.b.quaternion.premultiply(q);
      }
    }
    if(!griff || !art) {
      this.griffzeit=this.nachlauf=0;
      this.gefasst=false;
      this.rechts.folgt=false;
      this.zuletzt=undefined;
      this.oeffnen=0;
      return links;
    }
    const {waffe}=griff;
    this.gesetzt=waffe;
    this.vorher.copy(waffe.position);
    this.drehung.copy(waffe.quaternion);
    const willTragen=tragen && art!=='speer';
    const dauer=hieb && vorlauf>0?Math.min(w.wechsel,vorlauf):w.wechsel;
    const ziehen=art!==this.zuletzt;
    if(ziehen) {
      this.zieht=true;
      this.drall=this.hiebzeit=this.startdrall=0;
      this.seitenwinkel=this.oeffnen=this.griffzeit=this.nachlauf=0;
      this.anteil=willTragen?1:0;
      this.gefasst=R.folgt=false;
    }
    this.zuletzt=art;
    if(hieb) waffe.getWorldQuaternion(this.clipLage);
    this.anteil=aktiv?0:MathUtils.clamp(this.anteil+(willTragen?dt:-dt)/dauer,0,1);
    const an=MathUtils.smoothstep(this.anteil,0,1);
    const spitze=FIGUR.kimodo.ausweichschritt.schaft[art][0];
    const lagen=griff.kimodoLagen;
    const kampf=Math.min(griff.schraegRechts,schraeg(lagen.r,A.tragen.schraeg));
    const linksSchraeg=lagen.l?Math.min(griff.schraegLinks,schraeg(lagen.l,A.tragen.schraeg)):0;
    if(holzschlag && lagen.l) {
      // Die Griffpunkte wurden mit dem Clip geschlossen. Nur die
      // Gelenkgrenzen der Überblendung und die wirkliche Haut nachführen.
      this.anteil=this.drall=this.hiebzeit=0;
      R.folgt=false;
      this.schlagzeit+=dt;
      this.nachschlag=true;
      const angekommen=this.schlagzeit>=w.wechsel-1e-6;
      R.zweiterGriff=0;
      R.aufnahme(dt,false,true);
      const radius=A.waffenarm.radius.axt;
      // Hieb auf Hieb blenden Arme und Axt getrennt. Die linke Hand bleibt
      // gefasst, Handgelenk und Arm führen den Abstand zum Stiel nach.
      const links=lagen.l!;
      const nachfuehren=(weite:number,ausrichten:boolean)=>{
        const p=waffe.worldToLocal(L.hand.b.localToWorld(zuHand(ort,links,linksSchraeg)));
        const nah=Math.hypot(p.x,p.z)*waffe.scale.y;
        if(nah<=1e-5 || nah>=weite) return;
        normal.set(0,p.y,0);
        waffe.localToWorld(normal);
        if(ausrichten) {
          achse.fromArray(links[0].vorn).lerp(quer.fromArray(links[1].vorn),linksSchraeg).normalize()
            .applyQuaternion(L.hand.b.getWorldQuaternion(lage));
          schaft.copy(y).applyQuaternion(waffe.getWorldQuaternion(q));
          if(achse.dot(schaft)<0)schaft.negate();
          L.hand.b.quaternion.copy(L.elle.b.getWorldQuaternion(kurs).invert())
            .multiply(q.setFromUnitVectors(achse,schaft)).multiply(lage);
          L.hand.b.updateWorldMatrix(false,true);
        }
        normal.sub(L.hand.b.localToWorld(zuHand(ort,links,linksSchraeg)));
        zweiKnochen(L.arm.b,L.elle.b,L.hand.b,L.hand.b.getWorldPosition(ort).add(normal),y);
        L.arm.b.updateWorldMatrix(false,true);
      };
      // Der Arm folgt dem Stiel bis zum Ende, auch wenn die Finger kurz keinen Platz finden. Sonst springt die Hand.
      const haelt=this.amStiel=angekommen && (this.gefasst || this.amStiel);
      if(haelt) nachfuehren(2*A.tragen.faust,true);
      const schief=()=>{
        achse.fromArray(links[0].vorn).lerp(quer.fromArray(links[1].vorn),linksSchraeg).normalize()
          .applyQuaternion(L.hand.b.getWorldQuaternion(lage));
        return Math.acos(Math.min(1,Math.abs(achse.dot(schaft.copy(y).applyQuaternion(waffe.getWorldQuaternion(q))))));
      };
      const kette=[L.blatt.b,L.arm.b,L.elle.b,L.hand.b];
      const vor=haelt ? kette.map(b=>b.quaternion.clone()) : [];
      L.aufnahme(dt,false,true);
      const rest=haelt ? schief() : 0;
      if(rest>1e-3) {
        // Das Handgelenk steht an seiner Grenze. Den Ellbogen um die Linie
        // Schulter-Hand schwenken, so weit wie die Hand noch schief steht.
        let best=rest, beste=kette.map(b=>b.quaternion.clone());
        for(const seite of [-1,1]) {
          kette.forEach((b,i)=>b.quaternion.copy(vor[i]));
          L.blatt.b.updateWorldMatrix(false,true);
          const hand=L.hand.b.getWorldQuaternion(new Q());
          L.arm.b.parent!.getWorldQuaternion(q);
          achse.copy(L.hand.b.getWorldPosition(ort)).sub(L.arm.b.getWorldPosition(punkt)).normalize().applyQuaternion(q.invert());
          L.arm.b.quaternion.premultiply(q.setFromAxisAngle(achse,seite*rest));
          L.arm.b.updateWorldMatrix(false,true);
          L.hand.b.quaternion.copy(L.elle.b.getWorldQuaternion(q).invert()).multiply(hand);
          L.hand.b.updateWorldMatrix(false,true);
          L.aufnahme(dt,false,true);
          const neu=schief();
          if(neu<best) {best=neu; beste=kette.map(b=>b.quaternion.clone());}
        }
        kette.forEach((b,i)=>b.quaternion.copy(beste[i]));
        L.blatt.b.updateWorldMatrix(false,true);
      }
      // Die Gelenkgrenzen verschieben die Faust um ein bis zwei Zentimeter.
      if(haelt) nachfuehren(2*radius,false);
      // Die Blende führt Arme und Axt getrennt, die Faust passt dazu
      // nur in der Schar ihrer Griffschrägen.
      // Im letzten Bild vor dem Treffer sitzt die rechte Faust bereits im Kampfgriff.
      const f=this.schlagzeit+dt>=axtblende(vorlauf)-1e-6?kampf:this.fasse(waffe,lagen.r);
      const p=waffe.worldToLocal(L.hand.b.localToWorld(zuHand(ort,lagen.l,linksSchraeg)));
      const weg=A.finger.tempo*GRAD*dt*Math.cos(A.finger.spreizen*GRAD);
      this.oeffnen=1;
      const nah=Math.hypot(p.x,p.z)*waffe.scale.y;
      // Zwischen Querhieb und Aufnahme verdrehen sich Hand und Stiel um
      // bis zu 36 Grad. Die linke Hand löst sich deshalb am Anfang und
      // fasst nach der Blende einmal neu.
      // Eine geschlossene Faust öffnet nicht wegen einzelner Millimeter und schließt gleich wieder.
      const weite=(haelt ? 1.5 : 1)*radius;
      this.gefasst=angekommen && nah<=weite;
      if(this.gefasst) {
        griff.finger(f,linksSchraeg,1,1,weg,true);
        this.gefasst=this.kontakt.frei(L,waffe,radius,p,weite) || haelt;
      }
      griff.finger(f,linksSchraeg,Number(this.gefasst),1,weg);
      if(!this.gefasst && nah<2*A.tragen.faust)this.kontakt.frei(L,waffe,radius);
      return Number(this.gefasst);
    }
    this.schlagzeit=0;
    this.amStiel=false;
    if(this.ausweichspur) {
      // Die Aufnahme trägt die Arme, nur die Finger an den Griff legen.
      const ort=zuHand(punkt,lagen.r,griff.schraegRechts).sub(waffe.position).dot(kante.copy(y).applyQuaternion(waffe.quaternion));
      achse.fromArray(lagen.r[0].vorn).lerp(quer.fromArray(lagen.r[1].vorn),kampf).normalize().negate();
      waffe.quaternion.premultiply(q.setFromUnitVectors(kante,achse));
      zuHand(waffe.position,lagen.r,kampf).addScaledVector(achse,-ort);
      griff.finger(kampf,0,0);
      this.gefasst=R.folgt=false;
      this.oeffnen=this.griffzeit=0;
      return 0;
    }
    const lauf=tragen?schwung.lauf:0;
    let f=kampf;
    const lesen=()=>{
      R.spitze.set(0,spitze*waffe.scale.y,0).applyQuaternion(waffe.quaternion).add(waffe.position);
      R.griff.copy(waffe.position);
      R.lies();
    };
    lesen();
    clipspitze.copy(R.ziel);
    clipgriff.copy(R.faust);
    // Beim Umgreifen nur um die Schaftachse rollen. Den Punkt im
    // Handteller aus der gleichen Mischung wie die Finger gewinnen.
    schaft.copy(y).applyQuaternion(this.drehung);
    const sitz=zuHand(ort,lagen.r,griff.schraegRechts).sub(this.vorher).dot(schaft);
    let stelle=sitz;
    if(an>0 && art!=='speer') {
      const t=this.trage(griff,art,gier,schwung);
      f=MathUtils.lerp(kampf,t,an);
      stelle=MathUtils.lerp(sitz,art==='axt'?(spitze+A.tragen.kopf+A.tragen.faust/2)*waffe.scale.y:0,an);
      for(const g of R.glieder) g.b.quaternion.slerp(g.alt,1-an);
      waffe.quaternion.slerp(this.drehung,1-an);
      // Der Weg bis zur geschlossenen Faust gehört zum Anlegen.
      links*=hieb && this.anteil<=schliessen/dauer ? 1 : 1-an;
    }
    const anlegenAmGriff=()=>{
      achse.fromArray(lagen.r[0].vorn).lerp(quer.fromArray(lagen.r[1].vorn),f).normalize().negate();
      kante.copy(y).applyQuaternion(waffe.quaternion);
      waffe.quaternion.premultiply(q.setFromUnitVectors(kante,achse));
      zuHand(waffe.position,lagen.r,f).addScaledVector(achse,-stelle);
      lesen();
    };
    const roll=art==='klinge'?A.tragen.schraeg*GRAD:Math.atan(A.waffenarm.eindringen/A.tragen.faust);
    if(lauf>0) {
      kurs.setFromAxisAngle(y,gier);
      const speer=art==='speer';
      // Während des Griffwechsels (etwa nach der Landung) liegt
      // die Axt noch quer vor dem Körper. Erst am Tragegriff gilt
      // die seitliche Trennebene.
      this.trenne=!speer && an===1;
      if(speer && lauf<1) {
        // Die Aufnahme aus der gelösten Gehhaltung einblenden. Ohne
        // diesen Schritt springt der Ellbogen schon beim kleinsten
        // Laufanteil auf die andere Seite des Schulter-Hand-Kreises.
        anlegenAmGriff();
        R.ziel.copy(clipspitze);
        R.faust.copy(clipgriff);
        R.schaft.copy(y).applyQuaternion(waffe.quaternion);
        R.pruefeSeite(false);
        R.stelle(dt,false,hieb,true,0,true);
        // Mit dem Übergang zum Lauf auch das am Speer gebundene
        // Schlüsselbein an die Aufnahme zurückgeben.
        if(this.gang)R.blatt.b.quaternion.slerp(this.spur[0].q,lauf);
      }
      const regeln=A.waffenarm, sprint=schwung.sprint;
      const klinge=art==='klinge';
      const mische=(a:number,b:number)=>MathUtils.lerp(a,b,sprint);
      const min=mische(regeln.lauf[0],regeln.sprint[0]);
      const max=mische(regeln.lauf[1],regeln.sprint[1]);
      // Die aufgenommenen Extremwerte begrenzen die Übertragung.
      // Bei der Klinge höchstens 35° gegenüber der Vorlage öffnen.
      const roh=schwung.beuge/GRAD;
      const klingeOben=Math.max(regeln.klingeMin+(max-min)*regeln.ausschlag,max-regeln.klingeAb);
      const beugung=klinge?Math.max(regeln.klingeMin,klingeOben+(roh-max)*regeln.ausschlag)
        :(speer?FIGUR.kimodo.stand.elleGrad:regeln.axtMin)+(roh-min)*(speer?regeln.speer:regeln.ausschlag);
      const [gangVor,sprintVor]=regeln.versatz[art];
      const vorlage=schwung.vor*(speer?regeln.speer:klinge?regeln.oberarm:regeln.axt)+mische(gangVor,sprintVor)*GRAD;
      const flach=Math.asin(lagen.r[0].vorn[1])/GRAD;
      const schraeggriff=klinge?mische(A.tragen.schraeg,regeln.neutral):A.tragen.schraeg;
      const neutral=2*Math.atan2(R.hand.ruhe.x,R.hand.ruhe.w)/GRAD;
      const tief=speer?flach-neutral-regeln.neutral:klinge?schraeggriff-neutral-sprint*regeln.neutral/2:schraeggriff-regeln.pendeln/2-regeln.stiel;
      const hoch=speer?A.tragen.schraeg-neutral+regeln.neutral:tief+regeln.pendeln+(klinge?regeln.blatt:2*regeln.stiel);
      let beuge=beugung*GRAD;
      // Das Waffennetz muss außerhalb der Jacke und des laufenden
      // Beins bleiben. Maß in Metern aus dem jeweiligen Schaftprofil.
      this.figur.updateWorldMatrix(true,true);
      seite.copy(x).applyQuaternion(kurs);
      const rand=this.kontakt.aussen(seite,R.arm.b.getWorldPosition(punkt));
      const a=R.elle.b.position.length(), b=R.hand.b.position.length();
      const radius=A.waffenarm.radius[art],grenze=A.waffenarm.abGrad*GRAD;
      let frei=Math.min(rand+radius,A.armfreiheit.radius);
      const abstand=(d:number)=>Math.min(grenze,Math.max(Math.asin(MathUtils.clamp((d-b*Math.sin(grenze))/a,-1,1)),
        Math.asin(MathUtils.clamp(d/(a+b),0,1))-(speer?0:beuge*Math.sin(A.tragen.schraeg*GRAD/2)*lauf)));
      const randHand=speer?0:rand+innenkante(waffe,roll,radius)+regeln.eindringen;
      // Bei gleichsinnigem Ausschlag überschreitet der Unterarm die
      // Neigungsgrenze. Erst die Beugung korrigieren, nur den Rest am
      // Oberarm. 1° Reserve für die Projektion, vorn an der Axt 2°.
      const beugeMin=speer?0:klinge?Math.max(roh-regeln.klingeAb,regeln.klingeMin):regeln.axtMin;
      const beugeMax=speer?A.ellbogen.beugen:klinge?Math.max(regeln.klingeMin,roh):regeln.axtMax;
      let t=speer?0:schraeg(lagen.r,schraeggriff);
      const auslegen=()=>{
        let vor=vorlage,winkel=0,rest=0;
        beuge=beugung*GRAD;
        for(let i=0;i<3;i++) {
          const ab=abstand(frei),seit=Math.sin(ab);
          const aus=MathUtils.clamp((frei-a*seit)/b,Math.sin(ab-beuge),Math.sin(Math.min(Math.PI/2,ab+beuge)));
          rest=Math.sqrt(1-aus*aus);
          winkel=vor+Math.acos(MathUtils.clamp((Math.cos(beuge)-seit*aus)/(Math.cos(ab)*rest),-1,1));
          const soll=MathUtils.clamp(winkel,(tief+1)*GRAD,(hoch-(art==='axt'?2:1))*GRAD);
          if(i<2 && winkel!==soll) {
            // Im Sprint würde allein die Beugung den Wechsel aus
            // 104_53 verlieren. Die Reserve des Oberarms für die
            // Neigung mitnutzen. Der Speer bleibt in seiner Führung.
            const ausgleich=soll-winkel;
            const oben=speer?0:ausgleich*sprint*(1-regeln.oberarm);
            vor+=oben;
            beuge=MathUtils.clamp(beuge+ausgleich-oben,beugeMin*GRAD,beugeMax*GRAD);
            continue;
          }
          vor+=soll-winkel;
          winkel=soll;
          ober.set(seit,-Math.cos(ab)*Math.cos(vor),-Math.cos(ab)*Math.sin(vor));
          unter.set(aus,-rest*Math.cos(winkel),-rest*Math.sin(winkel));
          break;
        }
        // Im Unterarmraum bleibt die Achse des Griffs in einem
        // Pendelweg von 15°. Bei seitlicher Auslage zählt die Projektion.
        const weg=(winkel/GRAD-tief)/(hoch-tief);
        const neigung=(speer?0:klinge?weg*regeln.blatt:(2*weg-1)*regeln.stiel)*GRAD;
        const innen=Math.asin(rest*Math.sin(winkel-neigung))/GRAD;
        if(speer)t=schraeg(lagen.r,MathUtils.lerp(flach,A.tragen.schraeg,weg));
        griffVor.fromArray(lagen.r[0].vorn).lerp(quer.fromArray(lagen.r[1].vorn),t).normalize();
        const knick=MathUtils.clamp(Math.asin(griffVor.y)/GRAD-innen-neutral,-regeln.neutral,regeln.neutral);
        if(speer) griffLage.setFromAxisAngle(x,(knick+neutral)*GRAD);
        else {
          const k=knick*GRAD,strecken=regeln.neutral*GRAD;
          normal.set(Math.sin(strecken)*Math.cos(k),Math.cos(strecken)*Math.cos(k),Math.sin(k));
          griffLage.setFromUnitVectors(y,normal).multiply(R.hand.ruhe);
        }
        griffVor.applyQuaternion(griffLage);
        zuHand(griffOrt,lagen.r,t).applyQuaternion(griffLage);
      };
      if(!speer) {
        for(let i=0;i<5;i++) {
          auslegen();
          frei=randHand-handbreite(unter.x);
        }
        frei=MathUtils.lerp(rand+radius+A.tragen.faust/2,frei,lauf);
      }
      auslegen();
      if(lauf===1) {
        this.huefte[1].getWorldPosition(quer).sub(this.huefte[0].getWorldPosition(punkt)).setY(0).normalize();
        const halb=R.arm.b.getWorldPosition(ort).sub(L.arm.b.getWorldPosition(punkt)).multiplyScalar(.5);
        // Nach der Projektion korrigiert die Jacke noch die linke
        // Schulter. Deren Restversatz bei CMU 104_53 einbeziehen.
        const reserve=(2+(klinge?5*sprint:0))*A.waffenarm.eindringen;
        const grenze=A.waffenarm.handweg*halb.length()-halb.dot(quer)-reserve;
        const weg=punkt.copy(ober).multiplyScalar(a).addScaledVector(unter,b).applyQuaternion(kurs).dot(quer)-grenze;
        if(weg>0) {
          frei-=weg/Math.max(.5,quer.dot(seite));
          auslegen();
          if(!speer) this.seitenweg=Math.max(0,randHand-frei-handbreite(unter.x));
        }
      }
      ebene.crossVectors(ober,unter).normalize();
      const basis=lage.setFromAxisAngle(y,A.ellbogen.achse*GRAD);
      const schulter=R.arm.b.parent!.getWorldQuaternion(q).invert().multiply(kurs)
        .multiply(this.dreh.setFromRotationMatrix(rahmen.makeBasis(ebene,ober,normal.crossVectors(ebene,ober))))
        .multiply(this.dreh.copy(basis).invert());
      R.arm.b.quaternion.slerp(schulter,lauf);
      R.elle.b.quaternion.slerp(q.setFromAxisAngle(achse.copy(x).applyQuaternion(basis),beuge),lauf);
      f=MathUtils.lerp(f,t,lauf);
      R.hand.b.quaternion.slerp(basis.multiply(griffLage),lauf);
      if(speer) stelle=MathUtils.lerp(sitz,-schwerpunkt*waffe.scale.y,lauf);
      if(art==='axt') stelle=MathUtils.lerp(stelle,(spitze+axt.spitze-axt.schwerpunkt)*waffe.scale.y,lauf);
      links=0;
    }
    if(lagen!==griff.lagen || an>0 || lauf>0 || f!==griff.schraegRechts || Math.abs(schaft.y)>Math.sin(A.tragen.schraeg*GRAD)) {
      anlegenAmGriff();
      if(tragen && art==='speer' && !lauf) {
        // Auch wenn die Griffschräge an die Grenze kommt, behalten
        // beide Enden des getragenen Speers ihre bisherigen Ziele.
        R.ziel.copy(clipspitze);
        R.faust.copy(clipgriff);
      } else if(!willTragen) {
        // Die Tragehaltung darf nicht in die aktive Bahn hineinragen.
        // Ein Faustabstand bleibt als Reserve für die Gelenkgrenzen.
        R.ziel.sub(clipspitze).clampLength(0,A.tragen.faust).add(clipspitze);
        R.faust.lerp(clipgriff,1-an);
      }
    }
    R.schaft.copy(y).applyQuaternion(waffe.quaternion);
    // Die hintere Hand kann beim Zurücknehmen am glatten Speerschaft
    // bis auf eine Faustbreite zur vorderen (D1329) nachgreifen.
    const beidhaendig=art!=='klinge';
    const linksLage=lagen.l;
    // Auch beim unvermittelten Stoß erst öffnen, dann zugreifen.
    this.griffzeit=links>0?this.griffzeit+dt:0;
    if(linksLage && hieb && !this.gefasst)
      links*=MathUtils.smoothstep(this.griffzeit,0,(1+A.arbeit)*schliessen);
    if(art==='speer' && !tragen) this.nachlauf=w.wechsel;
    else this.nachlauf=Math.max(0,this.nachlauf-dt);
    const fest=tragen && (an===1 || art==='speer' && !this.nachlauf);
    if(linksLage && !tragen) R.ziel.copy(clipspitze);
    // Nach dem Holzschlag ist die linke Hand frei. Beide Arme einzeln
    // zurückführen, der Zweihandlöser würde die Schulter versetzen.
    if(links>0 || hieb || fest) this.nachschlag=false;
    const einzeln=fest || this.nachschlag;
    R.pruefeSeite(false);
    if(einzeln || !linksLage) {
      R.stelle(dt,arbeit && !lauf,hieb,an<1 && !lauf,0,art==='speer' && !lauf);
      this.seitenwinkel=an===1 || lauf ? R.trageEbene(quer.copy(x).applyQuaternion(kurs),this.seitenwinkel,dt) : 0;
      if(this.zieht && willTragen && an===1 && !lauf) {
        this.figur.updateWorldMatrix(true,true);
        this.zieht=this.kontakt.ziehen(R,waffe,seite.copy(x).applyQuaternion(kurs));
      } else this.zieht=false;
      if(linksLage && links>0) R.lies();
    }
    if(lauf && art!=='speer') {
      // Die Schneide bleibt auf der Unterseite des Schafts. Drehen
      // um den Stiel verändert weder Griffachse noch Kontaktpunkt.
      waffe.getWorldQuaternion(lage);
      schaft.copy(y).applyQuaternion(lage);
      kante.copy(x).negate().applyQuaternion(lage);
      normal.copy(y).negate().projectOnPlane(schaft).normalize();
      normal.addScaledVector(seite,Math.tan(roll)).normalize();
      waffe.rotateY(Math.atan2(quer.crossVectors(kante,normal).dot(schaft),kante.dot(normal)));
    }
    if(this.freiLinks && fest) {
      griff.finger(f,0,0);
      this.gefasst=R.folgt=false;
      this.oeffnen=this.griffzeit=0;
      this.blatt(waffe,hieb,vorlauf,dt);
      return 0;
    }
    if(linksLage && (!einzeln || links>0)) {
      zuHand(L.spitze,linksLage,linksSchraeg);
      L.schaft.fromArray(linksLage[0].vorn).lerp(quer.fromArray(linksLage[1].vorn),linksSchraeg).normalize();
      L.griff.copy(L.schaft).multiplyScalar(A.tragen.faust).add(L.spitze);
      L.lies();
      const nah=zuHand(ort,lagen.r,f).sub(R.griff).dot(R.schaft)+(art==='speer'?-1:1)*A.tragen.faust;
      const gleiten=L.gemeinsam(R,dt,arbeit,hieb,aktiv,links,griff.endeLinks*waffe.scale.y,nah,fest,
        art==='speer' && hieb?FIGUR.kimodo.ausweichschritt.schaft.speer[1]-A.tragen.faust:0,tragen && !fest && art==='speer',willTragen?an:0);
      waffe.position.addScaledVector(R.schaft,gleiten);
    } else {
      L.pruefeSeite(beidhaendig,R);
      L.spitze.set(0,0,0); L.griff.set(0,0,0);
      L.lies();
      L.stelle(dt,arbeit,hieb,false);
    }
    if(!linksLage) {
      griff.finger(f,0,0);
      this.blatt(waffe,hieb,vorlauf,dt);
      if(hieb && !aktiv)this.kontakt.klinge(R,waffe);
      return 0;
    }
    // Die unbelegte Schlaghand ist im Clip bereits eine Faust.
    // Zum Anlegen und Lösen die offene Hand aus Foto 3 verwenden.
    // Der nächste Punkt am endlichen Schaft zählt auch beim Gleiten.
    const p=waffe.worldToLocal(L.hand.b.localToWorld(zuHand(ort,linksLage,linksSchraeg)));
    const [anfang,ende]=FIGUR.kimodo.ausweichschritt.schaft[art];
    const abstand=Math.hypot(p.x,p.z,p.y-MathUtils.clamp(p.y,anfang,ende))*waffe.scale.y;
    const anlegen=links>0 || hieb || abstand<GREIFT.los;
    // Die Projektion auf die Beugeachse (XZY) kann beim Spreizen
    // schneller sein als die räumliche Drehung des Grundgelenks.
    const weg=A.finger.tempo*GRAD*dt*Math.cos(A.finger.spreizen*GRAD);
    this.oeffnen=anlegen ? 1 : Math.max(0,this.oeffnen-weg/(A.finger.mitte*GRAD));
    // Beim Lösen kann die Griffmitte noch am Stiel liegen, obwohl
    // dieser am Rand der Faust schon aus der Hand schwenkt.
    const radius=A.waffenarm.radius[art];
    const richtung=linie.subVectors(L.griff,L.spitze).normalize()
      .applyQuaternion(L.hand.b.getWorldQuaternion(q))
      .applyQuaternion(waffe.getWorldQuaternion(q).invert());
    const rand=Math.hypot(richtung.x,richtung.z)*A.tragen.faust/2;
    let schluss=links>0 && abstand<=(this.gefasst?radius:A.waffenarm.eindringen) && rand<=radius ? 1 : 0;
    // Der Ellbogen kann den Ausweg der Finger sperren. Erst schließen,
    // wenn auch nach dem Freiführen der Schaft in der Faust liegt.
    if(schluss) {
      griff.finger(f,linksSchraeg,schluss,this.oeffnen,weg,true);
      if(!this.kontakt.frei(L,waffe,radius,p)) schluss=0;
    }
    griff.finger(f,linksSchraeg,schluss,this.oeffnen,weg);
    if(!schluss && Math.hypot(p.x,p.z)<2*A.tragen.faust) this.kontakt.frei(L,waffe,radius);
    R.folgt=art==='speer' && links>0;
    if(R.folgt) {
      R.blatt.b.parent!.worldToLocal(L.hand.b.localToWorld(R.griffLinks.copy(L.spitze)))
        .sub(R.blatt.b.position).applyQuaternion(brust);
    }
    this.gefasst=!!schluss;
    this.blatt(waffe,hieb,vorlauf,dt);
    return schluss;
  }

  // Den Stiel in die rechte Faust legen, Rückgabe ist deren Schräge.
  private fasse(waffe:Object3D,rechts:Griff['lagen']['r']) {
    kante.copy(y).applyQuaternion(waffe.quaternion);
    const f=schraeg(rechts,Math.min(A.tragen.schraeg,Math.asin(MathUtils.clamp(-kante.y,-1,1))/GRAD));
    zuHand(punkt,rechts,f);
    achse.fromArray(rechts[0].vorn).lerp(quer.fromArray(rechts[1].vorn),f).normalize().negate();
    const stelle=punkt.dot(kante)-waffe.position.dot(kante);
    waffe.quaternion.premultiply(q.setFromUnitVectors(kante,achse));
    waffe.position.copy(punkt).addScaledVector(achse,-stelle);
    waffe.updateMatrixWorld(true);
    return f;
  }

  // Erst nach der Hautprüfung. Die Projektion des relativen Quaternions
  // auf (y,w) lässt nur die Drehung um den Stiel übrig. Damit gleitet
  // die Faust um den Griff, ohne Spitze, Schaft oder Finger zu versetzen.
  private blatt(waffe:Object3D,hieb:boolean,vorlauf:number,dt:number) {
    if(hieb) {
      const d=waffe.getWorldQuaternion(q).invert().multiply(this.clipLage);
      // Bei entgegengesetzten Achsen ist die Kippung nicht eindeutig.
      // In diesem Grenzfall den bisherigen Griffwinkel beibehalten.
      const winkel=d.y*d.y+d.w*d.w<1e-12?this.drall:2*Math.atan2(d.y,d.w);
      if(!this.hiebzeit) this.startdrall=MathUtils.euclideanModulo(this.drall-winkel+Math.PI,2*Math.PI)-Math.PI;
      this.hiebzeit+=dt;
      // Vor dem Scheitel aus dem letzten Griff in die Clipstellung.
      const anteil=vorlauf>0?MathUtils.smoothstep(this.hiebzeit,0,vorlauf/2):1;
      this.drall=winkel+this.startdrall*(1-anteil);
    } else {
      this.hiebzeit=0;
      if(!this.drall) return;
      const rest=Math.atan2(Math.sin(this.drall),Math.cos(this.drall));
      const weg=A.handwechsel.schlag*GRAD*dt;
      this.drall=rest-MathUtils.clamp(rest,-weg,weg);
    }
    waffe.rotateY(this.drall);
  }

  private trage(griff:Griff,art:'axt'|'klinge',gier:number,schwung:Kimodowaffe['armschwung']) {
    const {waffe,kimodoLagen:lagen}=griff;
    const {arm,elle,hand}=this.rechts;
    // Fotos 1 und 3 liefern den Sitz neben der Hüfte. Die
    // Beugeebene um die Querachse schwenken, damit der seitliche
    // Abstand auch beim Vorführen des Unterarms erhalten bleibt.
    kurs.setFromAxisAngle(y,gier);
    const seit=w.seit-arm.b.getWorldPosition(punkt).sub(this.becken.getWorldPosition(ort)).dot(quer.copy(x).applyQuaternion(kurs));
    const a=elle.b.position.length(), b=hand.b.position.length();
    const winkel=schwung.elle.x;
    const aus=Math.asin(MathUtils.clamp(seit/(b+a*Math.cos(winkel)),-1,1));
    lage.copy(kurs).multiply(q.setFromAxisAngle(x,schwung.oben.x+winkel))
      .multiply(q.setFromAxisAngle(z,aus)).multiply(q.setFromAxisAngle(x,Math.PI-winkel));
    arm.b.quaternion.copy(arm.b.parent!.getWorldQuaternion(q).invert()).multiply(lage)
      .multiply(q.setFromAxisAngle(y,-A.ellbogen.achse*GRAD));
    const basis=lage.setFromAxisAngle(y,A.ellbogen.achse*GRAD);
    elle.b.quaternion.setFromAxisAngle(achse.copy(x).applyQuaternion(basis),winkel);

    // −Y vom Knauf zur Spitze, −X zur Schneide. Die beiden
    // Handflächenachsen stammen aus den an der Haut gelösten Griffen.
    const [flach,schief]=lagen.r;
    const anteil=schraeg(lagen.r,Math.min(A.tragen.schraeg,A.tragen[art]));
    achse.fromArray(flach.vorn).lerp(quer.fromArray(schief.vorn),anteil).normalize().negate();
    quer.copy(y).negate().projectOnPlane(achse).normalize();
    waffe.quaternion.setFromRotationMatrix(rahmen.makeBasis(quer,achse,normal.crossVectors(quer,achse)));
    // Bei seitlicher Auslage ist die Projektion der gewünschten
    // Neigung auf den Unterarm um den Faktor cos(aus) kürzer.
    const neigung=A.tragen[art]*GRAD, griffwinkel=Math.asin(-achse.y);
    const soll=griffwinkel-Math.asin(Math.sin(neigung+schwung.pendel)*Math.cos(aus));
    // Auch die Ausgleichsdrehung zählt zum Pendelweg. Das Fenster
    // bleibt relativ zur Fotoneigung in jedem Schritt dasselbe.
    const mitte=griffwinkel-neigung, rand=A.waffenarm.pendeln*GRAD/2;
    const knick=MathUtils.clamp(soll,Math.max(mitte-rand,-A.hand.kleinfinger*A.arbeit*GRAD),
      Math.min(mitte+rand,A.hand.daumen*A.arbeit*GRAD));
    // Fotos 1 und 3. Im Kursrahmen hat die Schaftachse keinen
    // Queranteil. Die Drehung des Unterarms gleicht die seitliche
    // Auslage aus. Der Armschwung um X bleibt dabei frei.
    kante.copy(achse).applyAxisAngle(x,knick);
    const drall=Math.asin(MathUtils.clamp(Math.tan(aus)*kante.y/Math.hypot(kante.x,kante.z),-1,1));
    basis.multiply(q.setFromAxisAngle(y,drall-Math.atan2(-kante.x,-kante.z)));
    hand.b.quaternion.copy(basis).multiply(q.setFromAxisAngle(x,knick));
    return anteil;
  }
}
