/** D1338/1339 · Der Gang führt den ganzen Körper. Nur der rechte Arm
 * trägt die Last. Die Hand am Stiel bestimmt weiterhin D1327/D1329. */
import * as T from 'three';
import A from '../../content/anatomie.json';
import { GEHEN } from './tempo.js';
import { Traglast } from '../figur/nachschwung.js';
import { federSchritt, neueFeder } from '../figur/feder.js';
import { neueTraegheit, starteUebergang, wendeAn } from '../figur/inertial.js';
import { kimodoRueckkehr } from '../figur/kimodo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { schwung, waffenkoerper } from '../kampf/gewicht.js';
import { KIMODO_SPIELERIN, type WaffenArt } from '../kampf/echtzeit.js';
import { SPEERTRAGE } from '../kampf/speertragepose.js';
import type { Bewegungsart } from '../figur/kette.js';
import { zweiKnochen } from './fussik.js';
import { schuhbindung } from './kimodogelenke.js';

const w = FIGUR.kimodo.bereit;
const hoch = new T.Vector3(0,1,0), quer = new T.Vector3(1,0,0);
const ellbogen = new T.Vector3();
const p = new T.Vector3(), ziel = new T.Vector3(), hinten = new T.Vector3();
const q = new T.Quaternion(), kurs = new T.Quaternion(), rahmen = new T.Quaternion();

/** Die drei Inseln der Gürteltasche (Stoff, Leder, Beschlag) sind im
 * gepackten Waldläufer zusammen mit der Jacke abgelegt. Wie beim Bau
 * eine gemeinsame Bindung für die ganze Tasche, hier am hinteren Bund. */
export function tascheAmGurt(figur: T.Object3D) {
  const netz = figur.getObjectByName('Female_Ranger_Feet');
  if (!(netz instanceof T.SkinnedMesh) || netz.geometry.attributes.position.count !== 19127) return;
  const original = netz.geometry, instanz = original.clone();
  const { position, normal, skinIndex, skinWeight } = instanz.attributes;
  const kasten = new T.Box3(), punkt = new T.Vector3();
  const inseln = [[12764,13401], [17215,17808], [18970,19127]];
  for (const [von,bis] of inseln) for (let i=von;i<bis;i++)
    kasten.expandByPoint(punkt.fromBufferAttribute(position,i).applyMatrix4(netz.bindMatrix));
  const lage = FIGUR.kimodo.tragen.tasche;
  const mitte=kasten.getCenter(new T.Vector3());
  // Die gepackte Tasche wurde in gaengerkleid.mjs um 0,62 rad
  // ausgerichtet. Ihr weicher Rücken liegt am gewölbten Bund an.
  const querfaden=new T.Vector3(Math.cos(.62),0,-Math.sin(.62));
  const auswaerts=new T.Vector3(0,0,1).applyAxisAngle(hoch,lage.drehGrad*GRAD+.62-Math.PI);
  const versatz = new T.Matrix4().makeTranslation(...lage.mitte)
    .multiply(new T.Matrix4().makeRotationY(lage.drehGrad*GRAD))
    .multiply(new T.Matrix4().makeRotationX(lage.neigung*GRAD))
    .multiply(new T.Matrix4().makeTranslation(punkt.copy(mitte).negate()))
    .premultiply(netz.bindMatrix.clone().invert()).multiply(netz.bindMatrix);
  for (const [von,bis] of inseln) for (let i=von;i<bis;i++) {
    punkt.fromBufferAttribute(position,i);
    const x=punkt.dot(querfaden)-mitte.dot(querfaden);
    const druck=1-T.MathUtils.smoothstep(Math.abs(x),0,lage.woelbung.breite);
    punkt.applyMatrix4(versatz).addScaledVector(auswaerts,lage.woelbung.tiefe*druck);
    position.setXYZ(i,punkt.x,punkt.y,punkt.z);
    punkt.fromBufferAttribute(normal,i).transformDirection(versatz);
    normal.setXYZ(i,punkt.x,punkt.y,punkt.z);
    skinIndex.copyAt(i,skinIndex,lage.jacke);
    skinWeight.copyAt(i,skinWeight,lage.jacke);
  }
  netz.geometry = instanz;
  return () => {
    netz.geometry = original;
    instanz.dispose();
  };
}

/** Am Riemen in der Bindepose anlegen. +Y des Modells zeigt zum Griffende.
 * Auch wenn vorher ein anderes Modell am gleichen Knoten hing, gelten Meter. */
function einhaengen(last:T.Object3D, figur:T.Object3D, knochen:T.Object3D,
  lage:typeof FIGUR.kimodo.tragen.axt, auf:number, drall=0) {
  const dir = new T.Vector3(...lage.dir).normalize();
  last.scale.setScalar(1);
  last.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),dir);
  last.rotateY(drall*GRAD);
  last.position.fromArray(lage.mitte).addScaledVector(dir,-auf);
  figur.add(last);
  knochen.attach(last);
}

/** Griffmitte im Modellursprung wie in griff.ts. Beim Wegstecken
 * wird dieselbe Körperkopie wieder sichtbar, Schale samt Bügel
 * drehen sich mit dem Griff. Die Feder ist auf die Referenzwaffe
 * abgestimmt, Frequenz in Hz aus Federkonstante und Last. */
export function klingeAmGurt(klinge:T.Object3D, figur:T.Object3D) {
  const lage = FIGUR.kimodo.tragen.klinge, koerper = waffenkoerper('klinge');
  const becken = figur.getObjectByName('pelvis')!, fuss = figur.getObjectByName('foot_l')!;
  einhaengen(klinge,figur,becken,lage,lage.auf,lage.drehGrad);
  const feder = new Traglast(klinge,figur,lage.auf,{
    ...FIGUR.nachschwung.guertel, tiefGrad:lage.spielGrad, hubMax:lage.hubMax,
    hz:Math.sqrt(lage.drehfeder/koerper.traegheit)/(2*Math.PI),
    hubHz:Math.sqrt(lage.hubfeder/koerper.masse)/(2*Math.PI),
  },'guertel');
  const ruhe = klinge.quaternion.clone();
  const anker = new T.Vector3(0,-lage.auf,0).multiply(klinge.scale);
  const auflage = anker.clone().applyQuaternion(ruhe).add(klinge.position);
  const jacke=figur.getObjectByName('Female_Ranger_Feet');
  const netz=jacke instanceof T.SkinnedMesh && jacke.geometry.attributes.position.count===19127 ? jacke : undefined;
  const sitz=new T.Vector3(), versatz=new T.Vector3();
  const griff=new T.Vector3(), druckpunkt=new T.Vector3();
  const querachse=new T.Vector3(1,0,0), ausweich=new T.Quaternion();
  const gewichte=netz?.geometry.attributes.skinIndex;
  // Die Mitte der Jackenkante 2365–2294 trägt die Schlaufen. Nur die
  // daran und am Knauf beteiligten Knochen vor der Netzabfrage stellen.
  const knochen=new Set<T.Bone>();
  if(netz && gewichte) for(const i of [2365,2294,2240]) for(let j=0;j<4;j++)
    knochen.add(netz.skeleton.bones[gewichte.getComponent(i,j)]);
  function gurt() {
    if (!netz) return auflage;
    for (const b of knochen) b.updateWorldMatrix(true,false);
    netz.updateWorldMatrix(true,false);
    netz.updateMatrixWorld(true);
    return becken.worldToLocal(netz.getVertexPosition(2365,sitz).lerp(netz.getVertexPosition(2294,ziel),.5).applyMatrix4(netz.matrixWorld));
  }
  versatz.subVectors(auflage,gurt());
  const achse = new T.Vector3(0,0,-1).applyQuaternion(becken.getWorldQuaternion(new T.Quaternion()).invert()
    .multiply(figur.getWorldQuaternion(new T.Quaternion())));
  const nachVorn = new T.Vector3(), lageBecken = new T.Quaternion();
  // Das unsichtbare Blatt treibt Traglast nicht an. Für die leere
  // Scheide die seitliche Bewegung des Gurts gegen das Weltlot verfolgen.
  const pendel=neueFeder(), lot=new T.Vector3(), rechts=new T.Vector3(), blatt=new T.Vector3();
  const ruhewinkel=Math.atan2(-lage.dir[0],-lage.dir[1]);
  function neigung(drehung:T.Quaternion) {
    blatt.set(0,-1,0).applyQuaternion(drehung);
    return Math.atan2(-blatt.dot(rechts),-blatt.dot(lot));
  }
  function leereScheide(dt:number,anteil:number) {
    if (!(anteil>0 && dt>0)) { pendel.x=pendel.v=0; return; }
    // Achsen der Frontansicht im Beckenraum. Die Gier der Figur folgt
    // der Laufrichtung, die Neigung der Figur darf das Lot nicht kippen.
    becken.getWorldQuaternion(lageBecken).invert();
    lot.copy(hoch).applyQuaternion(lageBecken);
    hinten.set(0,0,1).applyQuaternion(figur.getWorldQuaternion(ausweich)).applyQuaternion(lageBecken);
    rechts.crossVectors(lot,hinten).normalize();
    hinten.crossVectors(rechts,lot);
    const begrenzung=lage.leerBogenGrad*GRAD/2;
    const ziel=begrenzung*Math.tanh((neigung(ruhe)-ruhewinkel)/begrenzung);
    const soll=ruhewinkel+federSchritt(pendel,ziel,w.halbwert,dt);
    const weg=lage.leerGrad*GRAD;
    const drehung=T.MathUtils.clamp(neigung(klinge.quaternion)-soll,-weg,weg);
    const ort=p.copy(anker).applyQuaternion(klinge.quaternion).add(klinge.position);
    klinge.quaternion.premultiply(q.setFromAxisAngle(hinten,drehung*anteil));
    klinge.position.copy(anker).applyQuaternion(klinge.quaternion).negate().add(ort)
      .addScaledVector(hinten,lage.leerHinten*anteil);
  }
  return {
    loese() { feder.loese(); },
    schritt(dt:number,anteil:number) {
      feder.loese();
      // Besonders beim Laufsprung kommt der Unterschenkel von unten
      // zwischen Bein und Blatt. Der Halter kann unter Druck ausdrehen.
      const abstand = becken.getWorldPosition(p).sub(fuss.getWorldPosition(ziel));
      nachVorn.copy(achse).applyQuaternion(becken.getWorldQuaternion(lageBecken));
      const druck = (1-T.MathUtils.smoothstep(abstand.y,lage.knoechelVoll,lage.knoechelAb))
        * T.MathUtils.smoothstep(abstand.dot(nachVorn),0,lage.knoechelHinten);
      const leer=klinge.visible ? 0 : anteil;
      const ausschlag = lage.auslenkungGrad*(1-leer);
      klinge.quaternion.copy(ruhe).premultiply(q.setFromAxisAngle(achse,ausschlag*GRAD*druck));
      klinge.position.copy(anker).applyQuaternion(klinge.quaternion).negate().add(gurt()).add(versatz);
      feder.schritt(dt,anteil);
      if(netz) {
        // Der Knauf drückt bei der Wende gegen die Jacke. Zuerst geben
        // die Schlaufen nach, der restliche Weg kippt um die Auflage.
        griff.set(0,lage.knauf,0).multiply(klinge.scale).applyQuaternion(klinge.quaternion).add(klinge.position);
        becken.worldToLocal(netz.getVertexPosition(2240,druckpunkt).applyMatrix4(netz.matrixWorld));
        figur.getWorldQuaternion(ausweich);
        lageBecken.invert().multiply(ausweich);
        hinten.set(0,0,1).applyQuaternion(lageBecken);
        const luft=griff.sub(druckpunkt).dot(hinten);
        const eng=Math.max(0,lage.radius-luft);
        // Das gestreckte Bein spannt den Gürtel am Rücken. Im anderen
        // Extrem drückt der aufgeworfene Saum gegen die Scheidenkante.
        const stau=T.MathUtils.smoothstep(abstand.y,...lage.stau.bein)*(1-T.MathUtils.smoothstep(luft,...lage.stau.knauf));
        const hub=Math.min(lage.spiel,.5*eng);
        const zug=lage.stau.hub*stau+lage.zug*(1-T.MathUtils.smoothstep(abstand.y,lage.zugVoll,lage.zugAb))
          *(1-T.MathUtils.smoothstep(luft,lage.freiAb,lage.freiVoll))
          +lage.saum.hub*T.MathUtils.smoothstep(luft,...lage.saum.knauf)*(1-T.MathUtils.smoothstep(druck,0,lage.saum.druck));
        const ort=p.copy(anker).applyQuaternion(klinge.quaternion).add(klinge.position);
        querachse.set(1,0,0).applyQuaternion(lageBecken);
        klinge.quaternion.premultiply(ausweich.setFromAxisAngle(querachse,Math.min(lage.kippen,(eng-hub)/(lage.auf+lage.knauf))+lage.stau.kippen*stau));
        klinge.position.copy(anker).applyQuaternion(klinge.quaternion).negate().add(ort).addScaledVector(hinten,hub+zug);
      }
      leereScheide(dt,leer);
    },
  };
}

/** Die gekreuzten Schäfte brauchen zwei getrennte Riemenebenen.
 * Die Rollendiagonale samt ihrer bisherigen Anker bleibt bestehen. */
export function rueckengurt(figur:T.Object3D, ruecken:Partial<Record<'speer'|'axt',T.Object3D>>) {
  const brust = figur.getObjectByName('spine_03')!;
  const schienen = (['speer','axt'] as const).flatMap(art=>{
    const last = ruecken[art];
    if (!last) return [];
    einhaengen(last,figur,brust,FIGUR.kimodo.tragen[art],art==='speer'?SPEERTRAGE.auf:.36);
    return [{last,ort:last.position.clone(),lage:last.quaternion.clone()}];
  });
  const dauer = FIGUR.kimodo.rolle.anlegen;
  let rollt = false;
  return (zeit:number,landung=false)=>{
    // Die Landerolle legt den Speer selbst quer. Zum ersten freien
    // Bild danach aus der alten Lage an den neuen Gurt zurückkehren.
    if (landung) { rollt=true; return; }
    if (!zeit && !rollt) return;
    rollt = zeit>0;
    const an = T.MathUtils.smoothstep(Math.min(zeit,KIMODO_SPIELERIN.rolle.dauer-zeit),0,dauer);
    if (an<1) for (const {last,ort,lage} of schienen) {
      last.position.lerp(ort,1-an);
      last.quaternion.slerp(lage,1-an);
    }
  };
}

export class Kimodowaffe {
  private readonly becken: T.Object3D;
  private readonly arm: T.Object3D;
  private readonly elle: T.Object3D;
  private readonly hand: T.Object3D;
  private readonly last = neueFeder();
  readonly armschwung = {oben:neueFeder(),elle:neueFeder(),pendel:0,lauf:0,sprint:0,vor:0,beuge:0};
  private traegt=false;
  private vorAlt=0;
  private beugeAlt=0;
  private readonly koerper = { klinge:waffenkoerper('klinge'), axt:waffenkoerper('axt'), speer:waffenkoerper('speer') };
  private readonly bremszeit = schwung(this.koerper.klinge).bremszeit;

  constructor(figur:T.Object3D) {
    this.becken = figur.getObjectByName('pelvis')!;
    this.arm = figur.getObjectByName('upperarm_r')!;
    this.elle = figur.getObjectByName('lowerarm_r')!;
    this.hand = figur.getObjectByName('hand_r')!;
  }

  // D1463. Vor der ersten Griffkorrektur lesen. Auch Kim_Trab
  // erhält in laufarme() die rechte Armspur aus Auf_Lauf.
  private uebertrage(dt:number,halbwert:number,gang:boolean,tempo:number,sprint:number,clip:string) {
    const {oben,elle}=this.armschwung;
    const a=A.waffenarm;
    this.elle.getWorldPosition(ellbogen);
    const ober=ziel.subVectors(ellbogen,this.arm.getWorldPosition(p));
    const vor=Math.atan2(-ober.dot(hinten),-ober.y);
    const unten=this.hand.getWorldPosition(p).sub(ellbogen);
    const roh=ober.angleTo(unten)/GRAD;
    const lauf=T.MathUtils.smoothstep(tempo,GEHEN*FIGUR.kimodo.lauf.ab,GEHEN);
    const grenze=(i:number)=>T.MathUtils.lerp(clip==='Auf_Gang'?a.gang[i]:a.trab[i],
      T.MathUtils.lerp(a.lauf[i],a.sprint[i],sprint),lauf);
    // Am gemischten Rig lesen, vor Greifen und Lastfeder. Der
    // Aufnahmeanteil steigt über mindestens einen Schritt an.
    const schwung=this.armschwung;
    const zielAnteil=gang?T.MathUtils.smoothstep(tempo,GEHEN/2,GEHEN):0;
    schwung.lauf+=T.MathUtils.clamp(zielAnteil-schwung.lauf,-dt/a.schritt,dt/a.schritt);
    // Ein Aufnahmeschlüssel Nachlauf. Bei gröberem Spieltakt
    // zwischen zwei echten Proben interpolieren, ohne Nachschwingen.
    const anteilLast=this.traegt && dt>0?Math.min(1,a.nachlauf/dt):0;
    schwung.sprint=sprint;
    schwung.vor=T.MathUtils.lerp(vor,this.vorAlt,anteilLast);
    schwung.beuge=T.MathUtils.lerp(roh*GRAD,this.beugeAlt,anteilLast);
    this.vorAlt=vor;
    this.beugeAlt=roh*GRAD;
    const anteil=T.MathUtils.clamp((roh-grenze(0))/(grenze(1)-grenze(0)),0,1);
    const beugung=(gang ? T.MathUtils.lerp(a.gehen[0],a.gehen[1],anteil)
      : FIGUR.kimodo.stand.elleGrad)*GRAD;
    // Bei ruhender Last liegt der Unterarm lotrecht. Im Lauf
    // den Rückschwung um den halben Standwinkel nach vorn versetzen.
    const schwenk=gang ? vor+FIGUR.kimodo.stand.elleGrad*GRAD/2 : -beugung;
    if(!this.traegt) {
      oben.x=schwenk; elle.x=beugung;
      oben.v=elle.v=0;
    }
    this.traegt=true;
    federSchritt(oben,schwenk,halbwert,dt);
    federSchritt(elle,beugung,halbwert,dt);
    const rand=a.pendeln*GRAD/2;
    this.armschwung.pendel=T.MathUtils.clamp(halbwert*(oben.v+elle.v),-rand,rand);
  }

  /** Das angenommene Bremsmoment liefert die Verzögerung bis zum
   * Aufrichten. Der Weg ist eine gesetzte Pose, keine Kraftsimulation. */
  auslauf(zeit:number) {
    return T.MathUtils.smoothstep(zeit,this.bremszeit,this.bremszeit+w.auslauf);
  }

  schritt(dt:number, art:WaffenArt|undefined, halter:T.Object3D|undefined, gier:number,
    gang:boolean, boden?: (x:number,z:number)=>number, ausschwingen?:number, sprint=0, fokus=false, tempo=0, clip='') {
    if (!art || !halter) {
      this.armschwung.lauf=0;
      this.traegt=false;
      this.last.x = this.last.v = 0;
      return;
    }
    kurs.setFromAxisAngle(hoch,gier);
    hinten.set(0,0,1).applyQuaternion(kurs);
    const halbwert=w.halbwert*Math.sqrt(this.koerper[art].masse);
    this.uebertrage(dt,halbwert,gang,tempo,sprint,clip);
    if(this.armschwung.lauf===1 && ausschwingen===undefined) return;
    const schulter = this.arm.getWorldPosition(p);
    const weg = -this.hand.getWorldPosition(ziel).sub(schulter).dot(hinten);
    const hub = federSchritt(this.last,gang ? w.weg*weg : 0,halbwert,dt);
    const vor = w.vor+hub;
    ziel.copy(schulter).addScaledVector(hinten,-vor);
    ziel.y -= Math.sqrt(Math.max(0,w.tief**2+w.vor**2-vor**2));
    const rechts = this.becken.getWorldPosition(p).sub(ziel).applyAxisAngle(hoch,-gier).x+w.seit;
    ziel.x += Math.cos(gier)*rechts;
    ziel.z -= Math.sin(gier)*rechts;
    let neigung = w.neigung[art]*GRAD;
    // Schaft oder Spitze vor einer Steigung anheben. Längen in m
    // einschließlich Griffvorlauf, aus den feinen Waffen mit Reserve.
    if (boden) {
      const laenge = art==='speer' ? 2 : art==='klinge' ? .93 : .55;
      for (let i=1;i<=4;i++) {
        const d = laenge*i/4;
        const h = boden(ziel.x-d*hinten.x,ziel.z-d*hinten.z);
        neigung = Math.min(neigung,Math.asin(T.MathUtils.clamp((ziel.y-h-.16)/d,-1,1)));
      }
    }
    // −Y ist die Spitze. Die Klinge fängt den schweren Hieb links
    // neben dem Körper ab und kehrt vor der Brust nach rechts zurück.
    let richtung = gier;
    let anteil = 1;
    if (ausschwingen !== undefined) {
      const u = this.auslauf(ausschwingen);
      anteil = T.MathUtils.smoothstep(ausschwingen,0,this.bremszeit+.06)*(fokus ? 1-u : 1);
      richtung += (1-u)*Math.PI/2;
      neigung *= .65+.35*u;
      ziel.addScaledVector(hinten,-.23*(1-u))
        .addScaledVector(p.copy(quer).applyQuaternion(kurs),-(1-u)*.58);
      ziel.lerp(this.hand.getWorldPosition(p),1-anteil);
    }
    zweiKnochen(this.arm,this.elle,this.hand,ziel,hinten);
    rahmen.setFromAxisAngle(hoch,richtung).multiply(q.setFromAxisAngle(quer,Math.PI/2-neigung))
      .multiply(q.setFromAxisAngle(hoch,-Math.PI/2)).multiply(q.copy(halter.quaternion).invert());
    this.hand.quaternion.slerp(this.elle.getWorldQuaternion(q).invert().multiply(rahmen),anteil);
  }
}

interface Griffpose { lage:Float64Array; ort:Float64Array }
const neueGriffpose = ():Griffpose=>({ lage:new Float64Array(36), ort:new Float64Array(27) });

/** Erst nach Stiefeln und Griff kennt man die tatsächliche Gelenkbahn.
 * Die Clipträgheit arbeitet davor. Bei zu großem Restschritt nur so
 * weit auf den Drehbögen gehen, wie die Kette in dt schafft. Die Längen
 * der Glieder bleiben gleich. Die Gruppe darf sich dabei weiterdrehen. */
/** Dauer der Blende in den Axthieb. Am Ende des Vorlaufs müssen Körper und Axt auf der Bahn der Aufnahme sein. */
export const axtblende = (vorlauf:number) => Math.min(vorlauf,w.wechselAxt);
export class Kimodowechsel {
  private readonly glieder;
  private readonly schuhe;
  private aufstehen = false;
  private readonly becken:T.Object3D;
  private readonly lage = new T.Quaternion();
  // Der Mixer kennt die Arme vor dem Griff. Die zweite Blende erfasst
  // nur dessen Restversatz und übernimmt das Tempo aus zwei Endposen.
  private readonly arme;
  private readonly beine;
  private readonly versatz = neueTraegheit(6);
  // Ein- und Ausstieg am Holzschlag. Tragehaltung und Zweihandgriff
  // entstehen erst nach dieser Blende. Sie beginnt deshalb an der
  // zuletzt gezeigten Pose beider Arme ab Schlüsselbein und nimmt den
  // Schaft in der Faust mit. Neunter Eintrag ist die Waffe.
  private readonly griffarme;
  private readonly griffweg = neueTraegheit(9);
  private gezeigt = neueGriffpose();
  private gezeigtVor = neueGriffpose();
  private readonly griffziel = neueGriffpose();
  private readonly waffenort = new T.Vector3();
  private readonly waffenlage = new T.Quaternion();
  private gehalten?:T.Object3D;
  private holz = false;
  private readonly ziel = new Float64Array(24);
  private readonly zuletzt = new Float64Array(24);
  private readonly davor = new Float64Array(24);
  private dt = 0;
  private bereit = false;
  private korrigiert = false;
  private nachlauf = 0;
  private gelandet = false;
  private vorher?:WaffenArt;
  private art?:Bewegungsart;

  constructor(private readonly figur:T.Object3D) {
    this.becken = figur.getObjectByName('pelvis')!;
    this.schuhe = schuhbindung(figur);
    const namen = ['pelvis','spine_01','spine_02','spine_03','neck_01','Head',
      ...['l','r'].flatMap(s=>['clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'].map(n=>n+'_'+s))];
    this.glieder = namen.map(n=>({ b:figur.getObjectByName(n)!, alt:new T.Quaternion(),
      soll:new T.Quaternion(), zwischen:new T.Quaternion(), punkt:new T.Vector3() }));
    this.arme = this.glieder.filter(g=>/^(upperarm|lowerarm|hand)_/.test(g.b.name));
    this.griffarme = this.glieder.filter(g=>/^(clavicle|upperarm|lowerarm|hand)_/.test(g.b.name))
      .map(g=>({ g, ort:new T.Vector3(), lage:new T.Quaternion() }));
    this.beine = ['l','r'].map(s=>this.glieder.filter(g=>/^(thigh|calf|foot|ball)_/.test(g.b.name) && g.b.name.endsWith(s)));
  }

  /** Vor Griff.loese, damit dieser seine eigene Endpose wiederfindet. */
  loese() {
    if (this.korrigiert) for (const g of this.glieder) g.b.quaternion.copy(g.soll);
    this.korrigiert = false;
    if (this.gehalten) {
      this.gehalten.position.copy(this.waffenort);
      this.gehalten.quaternion.copy(this.waffenlage);
      this.gehalten = undefined;
    }
  }

  private lies(pose:Griffpose, objekt?:T.Object3D) {
    this.griffarme.forEach(({g},i)=>g.b.quaternion.toArray(pose.lage,4*i));
    objekt?.quaternion.toArray(pose.lage,32);
    objekt?.position.toArray(pose.ort,24);
  }

  /** Nach Griff und Anatomie. Erst jetzt steht die gezeigte Pose fest. */
  merke(objekt?:T.Object3D) {
    this.lies(this.gezeigt,objekt);
    const mitte = this.becken.getWorldPosition(p);
    for (const a of this.griffarme) {
      a.lage.copy(a.g.b.quaternion);
      a.g.b.getWorldPosition(a.ort).sub(mitte);
    }
  }

  /** Linken Arm um die Schulter vom rechten Ellbogen wegdrehen. */
  private weiche(winkel:number) {
    const arm = this.figur.getObjectByName('upperarm_l')!;
    const von = arm.getWorldPosition(new T.Vector3());
    const elle = this.figur.getObjectByName('lowerarm_l')!.getWorldPosition(new T.Vector3());
    const fort = elle.clone().sub(this.figur.getObjectByName('lowerarm_r')!.getWorldPosition(new T.Vector3()));
    const achse = elle.sub(von).cross(fort).normalize();
    const eltern = arm.parent!.getWorldQuaternion(new T.Quaternion()).invert();
    arm.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(achse.applyQuaternion(eltern),winkel));
  }

  schritt(dt:number, art:Bewegungsart, waffe:WaffenArt|undefined, aktiv:boolean, bremst=false, laufsprung=false, holz:number|false=false,
    objekt?:T.Object3D, anschluss=false, halte?:()=>void) {
    const von = this.art;
    // Auch aus Schritt und Rolle. Dort übernimmt der Ausweichanschluss
    // Becken und Beine, die Arme führt nur diese Blende.
    const grenzfall = !!objekt && this.vorher===waffe && !!holz!==this.holz && art!=='rolle';
    this.holz = !!holz;
    const wechsel = grenzfall || this.vorher!==waffe || von!==art && (von==='block' || art==='block'
      || art==='hieb' || von==='hieb' || von==='hut' || art==='hut');
    if (art==='luft') this.gelandet = true;
    else if (art!=='gang' || !this.nachlauf && !bremst) this.gelandet = false;
    // Der erste Schritt aus der tiefen Rollhocke übernimmt auch
    // den Versatz der Bein-IK, insbesondere bergauf.
    const ausRolle=von==='rolle' && art==='gang';
    if (ausRolle || wechsel || art==='landung' || art==='luft' || this.gelandet && bremst || art==='block' || art==='hieb')
      // Das aufgestellte Bein löst am Hang später. Die bestehende
      // Wegblende bis über den ersten Schritt des Gegenbeins halten.
      this.nachlauf = ausRolle ? w.auslauf+FIGUR.uebergang.gang : w.auslauf;
    else this.nachlauf = Math.max(0,this.nachlauf-dt);
    this.vorher = waffe;
    this.art = art;
    // Beim Wechsel aus der Bereitschaft an der geführten Hand beginnen.
    // Nur solange der Griffversatz abklingt, danach führt die Aufnahme.
    // Aus der Rolle übernimmt bereits der Ausweichanschluss.
    const pruefen = (this.bereit || ausRolle || grenzfall) && !aktiv && art!=='rolle' && this.nachlauf>0
      && (!holz || wechsel || this.versatz.laeuft || this.griffweg.laeuft);
    this.aufstehen = ausRolle || this.aufstehen && pruefen && art==='gang';
    this.bereit = art!=='rolle';
    const mitte = this.becken.getWorldPosition(p);
    const grenze = w.grenze*dt;
    if (!pruefen) this.versatz.laeuft = this.griffweg.laeuft = false;
    else {
      for (const g of this.glieder) g.soll.copy(g.b.quaternion);
      const uebergabe = !!objekt && (grenzfall || wechsel && this.griffweg.laeuft);
      if (uebergabe) {
        this.versatz.laeuft = false;
        this.lies(this.griffziel,objekt);
        starteUebergang(this.griffweg,this.gezeigt.lage,this.gezeigtVor.lage,this.griffziel.lage,this.dt,holz || w.auslauf,
          this.gezeigt.ort,this.gezeigtVor.ort,this.griffziel.ort);
        // Auch die Weggrenze zählt ab der gezeigten Hand.
        for (const a of this.griffarme) { a.g.alt.copy(a.lage); a.g.punkt.copy(a.ort); }
      }
      if (objekt && this.griffweg.laeuft) {
        this.lies(this.griffziel,objekt);
        if (wendeAn(this.griffweg,this.griffziel.lage,dt,this.griffziel.ort)) {
          this.korrigiert = true;
          this.griffarme.forEach(({g},i)=>g.b.quaternion.fromArray(this.griffziel.lage,4*i));
          this.gehalten = objekt;
          this.waffenort.copy(objekt.position); this.waffenlage.copy(objekt.quaternion);
          objekt.quaternion.fromArray(this.griffziel.lage,32);
          objekt.position.fromArray(this.griffziel.ort,24);
          // Die linke Hand greift am rechten Unterarm vorbei zum Stiel.
          // Bis zur Mitte der Blende etwas ausweichen, am Ende null.
          if (holz) this.weiche(w.weichGrad*GRAD*Math.sin(Math.PI*Math.min(1,this.griffweg.zeit/holz))**2);
        }
      } else if (wechsel || this.versatz.laeuft) {
        this.arme.forEach((g,i)=>g.soll.toArray(this.ziel,4*i));
        if (wechsel) starteUebergang(this.versatz,this.zuletzt,this.davor,this.ziel,this.dt,
          holz ? holz : art==='hieb' ? FIGUR.uebergang.hutHieb : von==='hieb' ? w.auslauf : w.wechsel);
        if (wendeAn(this.versatz,this.ziel,dt)) {
          this.korrigiert = true;
          this.arme.forEach((g,i)=>g.b.quaternion.fromArray(this.ziel,4*i));
        }
      }
      const sprung = () => {
        // Auch beim Rückweg aus 49_05 in den Lauf kann der Oberarm
        // trotz kurzem Handweg um seine Längsachse schnellen. Nur die
        // Restdrehung um Y mitnehmen, die übrigen Gelenke folgen direkt.
        if (!waffe && (laufsprung && art==='luft' || this.gelandet && art==='gang')) for (const g of this.arme) {
          if (!g.b.name.startsWith('upperarm')) continue;
          q.copy(g.alt).invert().multiply(g.b.quaternion);
          const drall = 2*Math.atan2(q.y*Math.sign(q.w),Math.abs(q.w));
          const rand = FIGUR.kimodo.gelenke.schritt*GRAD*60*dt;
          q.copy(g.alt).invert().multiply(g.soll);
          const soll = 2*Math.atan2(q.y*Math.sign(q.w),Math.abs(q.w));
          // In der Luft muss der Drall den Schlüssel der Aufnahme
          // erreichen. Am Boden genügt es, die fertige Blende zu begrenzen.
          const ziel = T.MathUtils.clamp(art==='luft' ? soll : drall,-rand,rand);
          if (Math.abs(ziel-drall)>1e-8) {
            this.korrigiert=true;
            g.b.quaternion.multiply(q.setFromAxisAngle(hoch,ziel-drall));
          }
        }
        let max = 0;
        for (const g of this.glieder) {
          if(art==='luft' && (g.b.name==='neck_01'||g.b.name==='Head')) continue;
          max = Math.max(max,g.b.getWorldPosition(ziel).sub(mitte).distanceToSquared(g.punkt));
        }
        // Beim Aufstehen kann schon wenig Handweg viel Drall bedeuten.
        // Dieselbe Blende begrenzt beides, bevor die Pose übernommen wird.
        if (this.aufstehen) for (const g of this.arme) {
          if (!g.b.name.startsWith('upperarm')) continue;
          q.copy(g.alt).invert().multiply(g.b.quaternion);
          const drall = 2*Math.atan2(Math.abs(q.y),Math.abs(q.w));
          max = Math.max(max,(w.grenze*drall/(FIGUR.kimodo.gelenke.schritt*GRAD*60))**2);
        }
        return Math.sqrt(max);
      };
      // Am Holzschlag aus dem Ausweichen ersetzt der Anschluss Becken,
      // Rumpf und Beine erst danach und begrenzt dort selbst die Wege.
      // Der Sprung der Rohpose würde hier nur die Arme anhalten.
      let weg = anschluss && holz ? 0 : sprung();
      if (weg>grenze) {
        this.korrigiert = true;
        // Auch am Ende der Blende erst lösen, wenn die nächste Pose
        // ohne Kürzung erreicht wurde.
        this.nachlauf = Math.max(this.nachlauf,2*dt);
        for (const g of this.glieder) g.zwischen.copy(g.b.quaternion);
        this.glieder[0].alt.copy(this.becken.parent!.getWorldQuaternion(q).invert()).multiply(this.lage);
        let f = 1;
        do {
          f *= .97*grenze/weg;
          for (const g of this.glieder) {
            if(art==='luft' && (g.b.name==='neck_01'||g.b.name==='Head')) continue;
            g.b.quaternion.slerpQuaternions(g.alt,g.zwischen,f);
          }
          weg = sprung();
        } while (weg>grenze && f>1e-5);
        // Beim Abdruck kann der lange Weg des Schwungbeins das
        // Standknie bis in den Flug zurückhalten. Mit dem erreichten
        // Becken beide Beine getrennt bis zur selben Weggrenze führen.
        if (laufsprung && art==='luft' && !waffe) for (const bein of this.beine) {
          let a=f,b=1;
          for(let i=0;i<8;i++) {
            const anteil=i ? (a+b)/2 : 1;
            for(const g of bein) g.b.quaternion.slerpQuaternions(g.alt,g.zwischen,anteil);
            ziel.copy(quer).applyQuaternion(bein[0].b.quaternion).applyQuaternion(this.becken.quaternion);
            if(Math.abs(Math.atan2(ziel.y,ziel.x))>FIGUR.kimodo.gelenke.ebene*GRAD ||
              bein.some(g=>g.b.getWorldPosition(ziel).sub(mitte).distanceToSquared(g.punkt)>grenze*grenze))
              b=anteil;
            else a=anteil;
            if(a===1)break;
          }
          if(a<1) for(const g of bein) g.b.quaternion.slerpQuaternions(g.alt,g.zwischen,a);
        }
        // Ein Fuß, der im Axthieb steht, bleibt auch unter dem gebremsten Becken stehen.
        if (holz) halte?.();
      }
      // Eine Kugelinterpolation zwischen zwei zulässigen Fußlagen
      // kann die Grenze der Auswärtsdrehung kurz unterschreiten.
      if (this.aufstehen || this.gelandet && this.korrigiert) {
        this.korrigiert=true;
        this.schuhe(0); this.schuhe(1);
      }
    }
    const altePose = this.gezeigtVor;
    this.gezeigtVor = this.gezeigt; this.gezeigt = altePose;
    this.merke(objekt);
    this.davor.set(this.zuletzt);
    this.arme.forEach((g,i)=>g.b.quaternion.toArray(this.zuletzt,4*i));
    this.dt = dt;
    this.becken.getWorldQuaternion(this.lage);
    for (const g of this.glieder) {
      g.alt.copy(g.b.quaternion);
      g.b.getWorldPosition(g.punkt).sub(mitte);
    }
  }
}

export function kimodoDauer(von:Bewegungsart, nach:Bewegungsart, dauer:number, probe:boolean) {
  if (von==='hieb' && (nach==='stand' || nach==='hut' || nach==='gang')) return w.auslauf;
  if (nach==='block' || von==='block' && (nach==='stand' || nach==='hut' || nach==='gang')) return w.wechsel;
  return probe ? kimodoRueckkehr(von,dauer) : dauer;
}
