/** D1463. Die Fotos bestimmen den Tragegriff, die Clipbahn den Hieb.
 * Vor der nächsten Mixerprobe auch die Lage der Waffe zurückgeben. */
import { Matrix4, MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import { GREIFT, type Griff } from '../kampf/griff.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import type { Kimodowaffe } from './kimodowaffe.js';
import { Kimodokontakt } from './kimodokontakt.js';
import { Kimodoarm } from './kimodoarm.js';

const x=new V(1,0,0), y=new V(0,1,0), z=new V(0,0,1);
const q=new Q(), lage=new Q(), achse=new V(), quer=new V(), normal=new V(), rahmen=new Matrix4();
const ort=new V(), punkt=new V(), kurs=new Q();
const w=FIGUR.kimodo.bereit;
const brust=new Q().fromArray(A.neutral.spine_03).normalize();
const kontakt=new V(), linie=new V(), clipspitze=new V(), clipgriff=new V();
const schaft=new V(), kante=new V();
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

export class Kimodofuehrung {
  private readonly becken;
  private readonly kontakt;
  readonly rechts;
  readonly links;
  private readonly glieder;
  private anteil=0;
  private seitenwinkel=0;
  private oeffnen=0;
  private zuletzt?:WaffenArt;
  private gesetzt?:Object3D;
  private readonly vorher=new V();
  private readonly drehung=new Q();

  constructor(figur:Object3D) {
    this.kontakt=new Kimodokontakt(figur);
    this.becken=figur.getObjectByName('pelvis')!;
    this.rechts=new Kimodoarm(figur,'r');
    this.links=new Kimodoarm(figur,'l');
    this.glieder=[...this.rechts.glieder,...this.links.glieder];
  }

  loese() {
    if(!this.gesetzt) return;
    this.gesetzt.position.copy(this.vorher);
    this.gesetzt.quaternion.copy(this.drehung);
    for(const g of this.glieder) g.b.quaternion.copy(g.alt);
    this.gesetzt=undefined;
  }

  get legtAn() {return this.oeffnen>0;}

  get aktiv() {return !!this.gesetzt;}

  schritt(griff:Griff|undefined,art:WaffenArt|undefined,tragen:boolean,gier:number,schwung:Kimodowaffe['armschwung'],links:number,
    dt:number,arbeit:boolean,hieb:boolean,vorlauf:number,aktiv:boolean) {
    if(!griff || !art) {
      this.rechts.folgt=false;
      this.zuletzt=undefined;
      this.oeffnen=0;
      return links;
    }
    const {waffe}=griff;
    this.gesetzt=waffe;
    this.vorher.copy(waffe.position);
    this.drehung.copy(waffe.quaternion);
    for(const g of this.glieder) g.alt.copy(g.b.quaternion);
    const R=this.rechts,L=this.links;
    const willTragen=tragen && art!=='speer';
    const dauer=hieb && vorlauf>0?Math.min(w.wechsel,vorlauf):w.wechsel;
    if(art!==this.zuletzt) {this.seitenwinkel=0;this.anteil=willTragen?1:0;this.oeffnen=0;}
    this.zuletzt=art;
    this.anteil=aktiv?0:MathUtils.clamp(this.anteil+(willTragen?dt:-dt)/dauer,0,1);
    const an=MathUtils.smoothstep(this.anteil,0,1);
    const spitze=FIGUR.kimodo.ausweichschritt.schaft[art][0];
    const lagen=griff.kimodoLagen;
    const kampf=Math.min(griff.schraegRechts,schraeg(lagen.r,A.tragen.schraeg));
    const linksSchraeg=lagen.l?Math.min(griff.schraegLinks,schraeg(lagen.l,A.tragen.schraeg)):0;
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
      links*=1-an;
    }
    if(lagen!==griff.lagen || an>0 || f!==griff.schraegRechts || Math.abs(schaft.y)>Math.sin(A.tragen.schraeg*GRAD)) {
      achse.fromArray(lagen.r[0].vorn).lerp(quer.fromArray(lagen.r[1].vorn),f).normalize().negate();
      kante.copy(y).applyQuaternion(waffe.quaternion);
      waffe.quaternion.premultiply(q.setFromUnitVectors(kante,achse));
      zuHand(waffe.position,lagen.r,f).addScaledVector(achse,-stelle);
      lesen();
      if(tragen && art==='speer') {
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
    R.pruefeSeite(beidhaendig && (!tragen || an<1 && art==='axt'));
    R.zweiterGriff=links>0 && an<1 ? griff.endeLinks*waffe.scale.y : 0;
    const gleiten=R.stelle(dt,arbeit,hieb,an<1,art==='speer' && hieb ? FIGUR.kimodo.ausweichschritt.schaft.speer[1]-A.tragen.faust : 0);
    this.seitenwinkel=an===1 ? R.trageEbene(quer.copy(x).applyQuaternion(kurs),this.seitenwinkel,dt) : 0;
    waffe.position.addScaledVector(R.schaft,gleiten);
    L.pruefeSeite(beidhaendig,R);
    R.folgt=false;
    const linksLage=lagen.l;
    if(linksLage && links>0) {
      // Der Clip gibt den Ort längs des Schafts vor. Quer dazu gilt
      // der Hautkontakt aus D1327, auch nach der Schulterkorrektur.
      zuHand(L.spitze,linksLage,linksSchraeg);
      L.griff.fromArray(linksLage[0].vorn).lerp(quer.fromArray(linksLage[1].vorn),linksSchraeg).normalize()
        .multiplyScalar(A.tragen.faust).add(L.spitze);
      const rechts=waffe.worldToLocal(R.hand.b.localToWorld(zuHand(ort,lagen.r,f))).y;
      const da=waffe.worldToLocal(L.hand.b.localToWorld(punkt.copy(L.spitze))).y;
      const platz=art==='speer'?Math.min(rechts-A.tragen.faust,Math.max(griff.endeLinks,da))
        :Math.max(rechts+A.tragen.faust,Math.min(griff.endeLinks,da));
      const zumArm=(v:V,stelle:number)=>L.blatt.b.parent!.worldToLocal(waffe.localToWorld(v.set(0,stelle,0)))
        .sub(L.blatt.b.position).applyQuaternion(brust);
      zumArm(kontakt,platz); zumArm(linie,platz-A.tragen.faust);
      L.lies();
      L.ziel.lerp(kontakt,links);
      L.faust.lerp(linie,links);
      const start=art==='speer'?griff.endeLinks:rechts+A.tragen.faust;
      const ende=art==='speer'?rechts-A.tragen.faust:griff.endeLinks;
      L.stelle(dt,arbeit,hieb,true,Math.max(0,ende-platz),Math.max(0,platz-start));
    } else {
      L.spitze.set(0,0,0); L.griff.set(0,0,0);
      L.lies();
      L.stelle(dt,arbeit,hieb,false);
    }
    if(!linksLage) {
      griff.finger(f,0,0);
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
    let schluss=links>0 && abstand<=A.waffenarm.eindringen && rand<=radius ? 1 : 0;
    // Der Ellbogen kann den Ausweg der Finger sperren. Erst schließen,
    // wenn auch nach dem Freiführen der Schaft in der Faust liegt.
    if(schluss) {
      griff.finger(f,linksSchraeg,schluss,this.oeffnen,weg,true);
      if(!this.kontakt.frei(L,waffe,radius,p)) schluss=0;
    }
    griff.finger(f,linksSchraeg,schluss,this.oeffnen,weg);
    if(!schluss && abstand<A.tragen.faust) this.kontakt.frei(L,waffe,radius);
    if(art==='speer' && links>0) {
      R.folgt=true;
      R.blatt.b.parent!.worldToLocal(L.hand.b.localToWorld(R.griffLinks.copy(L.spitze)))
        .sub(R.blatt.b.position).applyQuaternion(brust);
    }
    return schluss;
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
