/** D1338/1339 · Der Gang führt den ganzen Körper. Nur der rechte Arm
 * trägt die Last. Die Hand am Stiel bestimmt weiterhin D1327/D1329. */
import * as T from 'three';
import { federSchritt, neueFeder } from '../figur/feder.js';
import { neueTraegheit, starteUebergang, wendeAn } from '../figur/inertial.js';
import { kimodoRueckkehr } from '../figur/kimodo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { schwung, waffenkoerper } from '../kampf/gewicht.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import type { Bewegungsart } from '../figur/kette.js';
import { zweiKnochen } from './fussik.js';
import { schuhbindung } from './kimodogelenke.js';

const w = FIGUR.kimodo.bereit;
const hoch = new T.Vector3(0,1,0), quer = new T.Vector3(1,0,0);
const p = new T.Vector3(), ziel = new T.Vector3(), hinten = new T.Vector3();
const q = new T.Quaternion(), kurs = new T.Quaternion(), rahmen = new T.Quaternion();

export class Kimodowaffe {
  private readonly becken: T.Object3D;
  private readonly arm: T.Object3D;
  private readonly elle: T.Object3D;
  private readonly hand: T.Object3D;
  private readonly frei: T.Object3D;
  private readonly links: T.Object3D;
  private readonly last = neueFeder();
  private readonly koerper = { klinge:waffenkoerper('klinge'), axt:waffenkoerper('axt'), speer:waffenkoerper('speer') };
  private readonly bremszeit = schwung(this.koerper.klinge).bremszeit;

  constructor(figur:T.Object3D) {
    this.becken = figur.getObjectByName('pelvis')!;
    this.arm = figur.getObjectByName('upperarm_r')!;
    this.frei = figur.getObjectByName('upperarm_l')!;
    this.links = figur.getObjectByName('lowerarm_l')!;
    this.elle = figur.getObjectByName('lowerarm_r')!;
    this.hand = figur.getObjectByName('hand_r')!;
  }

  /** Das angenommene Bremsmoment liefert die Verzögerung bis zum
   * Aufrichten. Der Weg ist eine gesetzte Pose, keine Kraftsimulation. */
  auslauf(zeit:number) {
    return T.MathUtils.smoothstep(zeit,this.bremszeit,this.bremszeit+w.auslauf);
  }

  schritt(dt:number, art:WaffenArt|undefined, halter:T.Object3D|undefined, gier:number,
    gang:boolean, boden?: (x:number,z:number)=>number, ausschwingen?:number, sprint=0, fokus=false) {
    if (!art || !halter) {
      this.last.x = this.last.v = 0;
      return;
    }
    kurs.setFromAxisAngle(hoch,gier);
    hinten.set(0,0,1).applyQuaternion(kurs);
    // Am freien Arm wirkt der Gegenschwung der getragenen Last. In
    // der Sprintaufnahme ist der Schulterweg schon voll ausgeschöpft.
    if (gang && sprint<1) {
      const weg = this.becken.getWorldPosition(p).sub(this.links.getWorldPosition(ziel)).dot(hinten);
      const winkel = T.MathUtils.clamp(weg*w.gegenarm,-.3,.3)*(1-sprint);
      const achse = ziel.copy(quer).applyQuaternion(kurs).applyQuaternion(this.frei.parent!.getWorldQuaternion(q).invert());
      this.frei.quaternion.premultiply(q.setFromAxisAngle(achse,winkel));
    }
    const schulter = this.arm.getWorldPosition(p);
    const weg = -this.hand.getWorldPosition(ziel).sub(schulter).dot(hinten);
    const hub = federSchritt(this.last,gang ? w.weg*weg : 0,w.halbwert*Math.sqrt(this.koerper[art].masse),dt);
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

/** Erst nach Stiefeln und Griff kennt man die tatsächliche Gelenkbahn.
 * Die Clipträgheit arbeitet davor. Bei zu großem Restschritt nur so
 * weit auf den Drehbögen gehen, wie die Kette in dt schafft. Die Längen
 * der Glieder bleiben gleich. Die Gruppe darf sich dabei weiterdrehen. */
export class Kimodowechsel {
  private readonly glieder;
  private readonly schuhe;
  private aufstehen = false;
  private readonly becken:T.Object3D;
  private readonly lage = new T.Quaternion();
  // Der Mixer kennt die Arme vor dem Griff. Die zweite Blende erfasst
  // nur dessen Restversatz und übernimmt das Tempo aus zwei Endposen.
  private readonly arme;
  private readonly versatz = neueTraegheit(6);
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

  constructor(figur:T.Object3D) {
    this.becken = figur.getObjectByName('pelvis')!;
    this.schuhe = schuhbindung(figur);
    const namen = ['pelvis','spine_01','spine_02','spine_03','neck_01','Head',
      ...['l','r'].flatMap(s=>['clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'].map(n=>n+'_'+s))];
    this.glieder = namen.map(n=>({ b:figur.getObjectByName(n)!, alt:new T.Quaternion(),
      soll:new T.Quaternion(), zwischen:new T.Quaternion(), punkt:new T.Vector3() }));
    this.arme = this.glieder.filter(g=>/^(upperarm|lowerarm|hand)_/.test(g.b.name));
  }

  /** Vor Griff.loese, damit dieser seine eigene Endpose wiederfindet. */
  loese() {
    if (this.korrigiert) for (const g of this.glieder) g.b.quaternion.copy(g.soll);
    this.korrigiert = false;
  }

  schritt(dt:number, art:Bewegungsart, waffe:WaffenArt|undefined, aktiv:boolean, bremst=false) {
    const von = this.art;
    const wechsel = this.vorher!==waffe || von!==art && (von==='block' || art==='block'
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
    const pruefen = (this.bereit || ausRolle) && !aktiv && art!=='rolle' && this.nachlauf>0;
    this.aufstehen = ausRolle || this.aufstehen && pruefen && art==='gang';
    this.bereit = art!=='rolle';
    const mitte = this.becken.getWorldPosition(p);
    const grenze = w.grenze*dt;
    if (!pruefen) this.versatz.laeuft = false;
    else {
      for (const g of this.glieder) g.soll.copy(g.b.quaternion);
      if (wechsel || this.versatz.laeuft) {
        this.arme.forEach((g,i)=>g.soll.toArray(this.ziel,4*i));
        if (wechsel) starteUebergang(this.versatz,this.zuletzt,this.davor,this.ziel,this.dt,
          art==='hieb' ? FIGUR.uebergang.hutHieb : von==='hieb' ? w.auslauf : w.wechsel);
        if (wendeAn(this.versatz,this.ziel,dt)) {
          this.korrigiert = true;
          this.arme.forEach((g,i)=>g.b.quaternion.fromArray(this.ziel,4*i));
        }
      }
      const sprung = () => {
        let max = 0;
        for (const g of this.glieder)
          max = Math.max(max,g.b.getWorldPosition(ziel).sub(mitte).distanceToSquared(g.punkt));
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
      let weg = sprung();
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
          for (const g of this.glieder) g.b.quaternion.slerpQuaternions(g.alt,g.zwischen,f);
          weg = sprung();
        } while (weg>grenze && f>1e-5);
      }
      // Eine Kugelinterpolation zwischen zwei zulässigen Fußlagen
      // kann die Grenze der Auswärtsdrehung kurz unterschreiten.
      if (this.aufstehen) {
        this.korrigiert=true;
        this.schuhe(0); this.schuhe(1);
      }
    }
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
