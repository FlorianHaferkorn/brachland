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
const schliessen=A.finger.mitte/(A.finger.tempo*Math.cos(A.finger.spreizen*GRAD));
const brust=new Q().fromArray(A.neutral.spine_03).normalize();
const linie=new V(), clipspitze=new V(), clipgriff=new V();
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
  private gefasst=false;
  private nachlauf=0;
  private griffzeit=0;
  private zuletzt?:WaffenArt;
  private gesetzt?:Object3D;
  private readonly clipLage=new Q();
  private drall=0;
  private hiebzeit=0;
  private startdrall=0;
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
    for(const g of this.glieder) g.alt.copy(g.b.quaternion);
    const R=this.rechts,L=this.links;
    const willTragen=tragen && art!=='speer';
    const dauer=hieb && vorlauf>0?Math.min(w.wechsel,vorlauf):w.wechsel;
    if(art!==this.zuletzt) {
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
    const linksLage=lagen.l;
    // Auch beim unvermittelten Stoß erst öffnen, dann zugreifen.
    this.griffzeit=links>0?this.griffzeit+dt:0;
    if(art==='speer' && hieb && !this.gefasst)
      links*=MathUtils.smoothstep(this.griffzeit,0,(1+A.arbeit)*schliessen);
    if(art==='speer' && !tragen) this.nachlauf=w.wechsel;
    else this.nachlauf=Math.max(0,this.nachlauf-dt);
    const fest=tragen && (an===1 || art==='speer' && !this.nachlauf);
    if(linksLage && !tragen) R.ziel.copy(clipspitze);
    R.pruefeSeite(false);
    if(fest || !linksLage) {
      R.stelle(dt,arbeit,hieb,an<1,0,art==='speer');
      this.seitenwinkel=an===1 ? R.trageEbene(quer.copy(x).applyQuaternion(kurs),this.seitenwinkel,dt) : 0;
      if(linksLage && links>0) R.lies();
    }
    if(linksLage && (!fest || links>0)) {
      zuHand(L.spitze,linksLage,linksSchraeg);
      L.schaft.fromArray(linksLage[0].vorn).lerp(quer.fromArray(linksLage[1].vorn),linksSchraeg).normalize();
      L.griff.copy(L.schaft).multiplyScalar(A.tragen.faust).add(L.spitze);
      L.lies();
      const nah=zuHand(ort,lagen.r,f).sub(R.griff).dot(R.schaft)+(art==='speer'?-1:1)*A.tragen.faust;
      const gleiten=L.gemeinsam(R,dt,arbeit,hieb,aktiv,links,griff.endeLinks*waffe.scale.y,nah,fest,
        art==='speer' && hieb?FIGUR.kimodo.ausweichschritt.schaft.speer[1]-A.tragen.faust:0,tragen && !fest && art==='speer');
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
