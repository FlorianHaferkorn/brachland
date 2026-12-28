/** D1463. Die Fotos bestimmen den Tragegriff, die Clipbahn den Hieb.
 * Vor der nächsten Mixerprobe auch die Lage der Waffe zurückgeben. */
import { Matrix4, MathUtils, Quaternion as Q, Vector3 as V, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { Griff } from '../kampf/griff.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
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
  readonly rechts;
  readonly links;
  private readonly glieder;
  private anteil=0;
  private zuletzt?:WaffenArt;
  private gesetzt?:Object3D;
  private readonly vorher=new V();
  private readonly drehung=new Q();

  constructor(figur:Object3D) {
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

  get aktiv() {return !!this.gesetzt;}

  schritt(griff:Griff|undefined,art:WaffenArt|undefined,tragen:boolean,gier:number,hub:number,links:number,
    dt:number,arbeit:boolean,hieb:boolean,vorlauf:number,aktiv:boolean) {
    if(!griff || !art) {
      this.zuletzt=undefined;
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
    if(art!==this.zuletzt) this.anteil=willTragen?1:0;
    this.zuletzt=art;
    this.anteil=aktiv?0:MathUtils.clamp(this.anteil+(willTragen?dt:-dt)/dauer,0,1);
    const an=MathUtils.smoothstep(this.anteil,0,1);
    const spitze=FIGUR.kimodo.ausweichschritt.schaft[art][0];
    const lagen=griff.lagen;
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
      const t=this.trage(griff,art,gier,hub);
      f=MathUtils.lerp(kampf,t,an);
      stelle=MathUtils.lerp(sitz,art==='axt'?(spitze+A.tragen.kopf+A.tragen.faust/2)*waffe.scale.y:0,an);
      for(const g of R.glieder) g.b.quaternion.slerp(g.alt,1-an);
      waffe.quaternion.slerp(this.drehung,1-an);
      links*=1-an;
    }
    if(an>0 || f!==griff.schraegRechts || Math.abs(schaft.y)>Math.sin(A.tragen.schraeg*GRAD)) {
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
    const gleiten=R.stelle(dt,arbeit,hieb,an<1,art==='speer' && hieb ? FIGUR.kimodo.ausweichschritt.schaft.speer[1]-A.tragen.faust : 0);
    waffe.position.addScaledVector(R.schaft,gleiten);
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
      L.stelle(dt,arbeit,hieb,true);
      // Beim Verlassen der Reichweite öffnen die Finger mit dem
      // Abstand zur Schaftoberfläche und folgen dem freien Clip.
      L.lies();
      const fehler=L.ziel.distanceTo(kontakt);
      links*=1-MathUtils.smoothstep(fehler,0,A.tragen.faust);
      griff.finger(f,linksSchraeg,links);
      return links;
    }
    griff.finger(f,linksSchraeg,0);
    L.spitze.set(0,0,0); L.griff.set(0,0,0);
    L.lies();
    L.stelle(dt,arbeit,hieb,false);
    return links;
  }

  private trage(griff:Griff,art:'axt'|'klinge',gier:number,hub:number) {
    const {waffe,lagen}=griff;
    const {arm,elle,hand}=this.rechts;
    // Foto 2: fast gestreckter Arm. Der gleiche seitliche Freiraum
    // zur Jacke wie bisher, die Länge aus dem Rig. Die Feder liefert
    // den Weg in Laufrichtung, der ganze Arm pendelt um die Schulter.
    kurs.setFromAxisAngle(y,gier);
    const seit=w.seit-arm.b.getWorldPosition(punkt).sub(this.becken.getWorldPosition(ort)).dot(quer.copy(x).applyQuaternion(kurs));
    const a=elle.b.position.length(), b=hand.b.position.length();
    const winkel=2*Math.atan2(Math.abs(elle.ruhe.x),Math.abs(elle.ruhe.w));
    const lang=Math.hypot(a+b*Math.cos(winkel),b*Math.sin(winkel));
    const aus=Math.asin(MathUtils.clamp(seit/lang,-1,1));
    const vor=Math.asin(MathUtils.clamp(hub/lang,-1,1));
    const phase=Math.atan2(b*Math.sin(winkel),a+b*Math.cos(winkel));
    lage.copy(kurs).multiply(q.setFromAxisAngle(z,aus)).multiply(q.setFromAxisAngle(x,Math.PI+vor-phase));
    arm.b.quaternion.copy(arm.b.parent!.getWorldQuaternion(q).invert()).multiply(lage)
      .multiply(q.setFromAxisAngle(y,-A.ellbogen.achse*GRAD));
    const basis=q.setFromAxisAngle(y,A.ellbogen.achse*GRAD);
    elle.b.quaternion.setFromAxisAngle(achse.copy(x).applyQuaternion(basis),winkel);

    // −Y vom Knauf zur Spitze, −X zur Schneide. Die beiden
    // Handflächenachsen stammen aus den an der Haut gelösten Griffen.
    const [flach,schief]=lagen.r;
    const anteil=schraeg(lagen.r,Math.min(A.tragen.schraeg,A.tragen[art]));
    achse.fromArray(flach.vorn).lerp(quer.fromArray(schief.vorn),anteil).normalize().negate();
    quer.copy(y).negate().projectOnPlane(achse).normalize();
    waffe.quaternion.setFromRotationMatrix(rahmen.makeBasis(quer,achse,normal.crossVectors(quer,achse)));
    const neigung=A.tragen[art]*GRAD-Math.asin(-achse.y);
    hand.b.quaternion.copy(basis).multiply(q.setFromAxisAngle(x,-neigung+phase-winkel));
    return anteil;
  }
}
