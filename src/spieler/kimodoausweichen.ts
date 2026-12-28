/** D1462. Die Spielregel führt die Gruppe, der Aufsatz stammt aus dem
 * jeweiligen CMU-Schnitt. Die Beine arbeiten im selben Raum wie beim Lauf. */
import * as T from 'three';
import { BEWEGUNG } from './tempo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { blickWinkel } from '../figur/fortbewegung.js';
import { geraetAmGurt, MASS, ROHR } from '../kampf/abflammgeraet.js';
import { waffenkoerper } from '../kampf/gewicht.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import { beinebene, schuhbindung, gelenkfolge } from './kimodogelenke.js';
import { zweiKnochen } from './fussik.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';

const w = FIGUR.kimodo.ausweichschritt;
const hoch = new T.Vector3(0,1,0), quer = new T.Vector3(1,0,0);
const bodenNull = () => 0;

export function schrittwahl(sektor:number) {
  const d = Math.abs(sektor);
  const clip = d===1 ? 'Schraeg' : d===2 ? 'Seite' : 'Zurueck';
  const spiegel = d===1 ? sektor>0 : d===2 && sektor<0;
  const marken = d===1 ? w.schraeg : d===2 ? w.seite : w.zurueck;
  return { clip:'Kim_Schritt'+clip, spiegel, marken,
    drehung:d===3 ? -Math.sign(sektor)*Math.PI/4 : 0 };
}

export function schrittgier(sektor:number, zeit:number) {
  const gewicht=T.MathUtils.smoothstep(Math.min(zeit,BEWEGUNG.schritt.dauer-zeit),0,w.ein);
  if(Math.abs(sektor)===2) return Math.sign(sektor)*w.seitGrad*GRAD*gewicht*(1-T.MathUtils.smoothstep(zeit*60,20,36));
  return schrittwahl(sektor).drehung*gewicht;
}

/** Beim Spiegeln die Waffenseite der Spielerin beibehalten. Die
 * Kampfhaltung liefert auch die Finger beider Hände am langen Schaft. */
export function schrittclip(quelle:T.AnimationClip, sektor:number, hut?:T.AnimationClip, waffe?:WaffenArt) {
  const {spiegel} = schrittwahl(sektor);
  const spuren = quelle.tracks.map(t=>{
    if(!spiegel) return t;
    const s=t.clone();
    s.name=t.name.replace(/_([lr])\./,(_,k)=>k==='l'?'_r.':'_l.');
    const n=s.getValueSize();
    for(let i=0;i<s.values.length;i+=n) {
      if(n===3) s.values[i]*=-1;
      else { s.values[i+1]*=-1; s.values[i+2]*=-1; }
    }
    return s;
  });
  const arm=(s:T.KeyframeTrack)=>/^(clavicle|upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)_/.test(s.name)
    && (waffe!=='klinge' || s.name.includes('_r.'));
  const name=quelle.name+'_'+sektor+'_'+(waffe??'frei');
  if(!hut) return new T.AnimationClip(name,quelle.duration,spuren);
  // Bei vorgebeugter Brust bliebe ein lokal kopierter Schaft nach unten
  // gerichtet. Die Hut in den Raum des bewegten Schlüsselbeins übertragen.
  const spur=(reihe:T.KeyframeTrack[],k:string)=>{
    const t=reihe.find(s=>s.name===k+'.quaternion')!;
    const lese=t.InterpolantFactoryMethodLinear(new Float32Array(4));
    return (zeit:number)=>new T.Quaternion().fromArray(lese.evaluate(zeit)).normalize();
  };
  const brust=(reihe:T.KeyframeTrack[])=>{
    const wirbel=['pelvis','spine_01','spine_02','spine_03'].map(k=>spur(reihe,k));
    return (zeit:number)=>wirbel.reduce((q,f)=>q.multiply(f(zeit)),new T.Quaternion());
  };
  const von=brust(hut.tracks), nach=brust(spuren);
  const zeiten=Array.from({length:Math.round(quelle.duration*60)+1},(_,i)=>i/60);
  const waffenarm=hut.tracks.filter(arm).map(t=>{
    if(!t.name.startsWith('upperarm_')) return t;
    const c=spur(hut.tracks,t.name.replace('upperarm','clavicle').split('.')[0]);
    const o=spur(hut.tracks,t.name.split('.')[0]);
    return new T.QuaternionKeyframeTrack(t.name,zeiten,zeiten.flatMap(z=>
      nach(z).multiply(c(z)).invert().multiply(von(z)).multiply(c(z)).multiply(o(z)).toArray()));
  });
  return new T.AnimationClip(name,quelle.duration,[...spuren.filter(t=>!arm(t)),...waffenarm]);
}

type Boden = (x:number,z:number)=>number;
type Sohle = NonNullable<ReturnType<typeof baueSohlenkontakt>>;
type Fokus = {x:number;y:number;z:number}|null;

export class Ausweichaufnahme {
  private bank = new Map<string,T.AnimationAction>();
  private readonly becken;
  private readonly kopf;
  private readonly beine;
  private readonly bindung;
  private readonly schulter;
  private readonly achse=new T.Line3();
  private readonly punkt=new T.Vector3();
  private readonly differenz=new T.Vector3();
  private readonly normal=new T.Vector3();
  private readonly last = new T.Quaternion();
  private readonly anker = new T.Vector3();
  private readonly versatz = new T.Vector3();
  private readonly ort = new T.Vector3();
  private readonly vor = new T.Vector3();
  private readonly korrektur = new T.Vector3();
  private readonly knoten;
  private readonly ruhe;
  private readonly glieder;
  private readonly stand=new T.Vector3();
  private readonly mitte=new T.Vector3();
  private readonly dreh=new T.Quaternion();
  private readonly welt=new T.Quaternion();
  private readonly bild:Record<string,T.Quaternion>={};
  private ausklang=0;
  private richtung=0;
  private boden:Boden=bodenNull;
  private neu=false;
  private readonly zuletzt = new Map<T.Object3D,T.Quaternion>();
  private gebunden=false;
  private readonly glocke:T.Vector3[]=[];
  private readonly griffpunkt=new T.Vector3();
  private readonly faust=new T.Vector3();
  private readonly lage = new T.Quaternion();
  private readonly q = new T.Quaternion();
  private fuss = -1;
  private anlauf = -1;
  private zeit = -1;

  constructor(figur:T.Object3D, private sohle:Sohle) {
    const kn=(n:string)=>figur.getObjectByName(n)!;
    this.knoten=Object.fromEntries(['pelvis','spine_01','spine_02','spine_03','neck_01','Head',...['l','r'].flatMap(s=>
      ['thigh','calf','foot','ball','clavicle','upperarm','lowerarm','hand'].map(k=>k+'_'+s))].map(k=>[k,kn(k)]));
    this.ruhe=Object.fromEntries(Object.entries(this.knoten).map(([k,b])=>[k,b.quaternion.clone().normalize()]));
    for(const b of Object.values(this.knoten)) this.zuletzt.set(b,new T.Quaternion());
    this.glieder=Object.values(this.knoten).map(b=>{
      this.bild[b.name]=new T.Quaternion();
      return {b,alt:new T.Quaternion(),ort:new T.Vector3(),soll:new T.Quaternion()};
    });
    this.becken=kn('pelvis');
    this.kopf=kn('Head');
    // Wie die Geräteführung vom Gurt aus rechnen. Deren sichtbares
    // Modell wird erst nach dem Waffengriff an den Körper gesetzt.
    const netz=figur.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh | undefined;
    if(netz && figur.getObjectByName('Abflammgeraet')) {
      const gurt=geraetAmGurt(netz,FIGUR.kimodo.tragen.brenner);
      for(let i=0;i<3;i++) this.glocke.push(new T.Vector3(0,MASS.kopf,0)
        .addScaledVector(ROHR,MASS.muendung-i*MASS.glocke).applyMatrix4(gurt));
    }
    this.schulter=kn('upperarm_r');
    this.bindung=schuhbindung(figur);
    this.beine=['l','r'].map(s=>({oben:kn('thigh_'+s),unten:kn('calf_'+s),f:kn('foot_'+s),ball:kn('ball_'+s)}));
  }

  aktion(mixer:T.AnimationMixer, clips:T.AnimationClip[], sektor:number, hut?:T.AnimationClip, waffe?:WaffenArt) {
    const name=sektor+'_'+waffe;
    let a=this.bank.get(name);
    if(!a) {
      const c=clips.find(c=>c.name===schrittwahl(sektor).clip)!;
      a=mixer.clipAction(schrittclip(c,sektor,hut,waffe)).setLoop(T.LoopOnce,1);
      a.clampWhenFinished=true;
      this.bank.set(name,a);
    }
    return a;
  }

  /** Am Ende von Gang und Lauf steht noch der letzte Ballen. Sein
   * Weltort nimmt das Anlauftempo beim Übergang in den Abdruck auf. */
  ausGang() {
    const [l,r]=this.beine;
    this.anlauf=l.ball.getWorldPosition(this.ort).y<r.ball.getWorldPosition(this.vor).y ? 0:1;
    this.beine[this.anlauf].ball.getWorldPosition(this.anker);
  }

  /** Nach dem Mixer und vor der Bindung am Griff. Die Schulter der Hut
   * folgt der Brust verzögert mit der vorhandenen massenabhängigen Halbwertszeit. */
  pose(dt:number, sektor:number, zeit:number, richtung:number, fokus:Fokus, boden:Boden=bodenNull, waffe?:WaffenArt) {
    const {q,ort,lage,becken}=this;
    const neu=this.zeit<0 || zeit<this.zeit;
    this.zeit=zeit;
    this.richtung=richtung;
    this.boden=boden;
    this.neu=neu;
    this.ausklang=w.ein;
    if(waffe) {
      this.schulter.getWorldQuaternion(lage);
      if(neu) this.last.copy(lage);
      const halbwert=FIGUR.kimodo.bereit.halbwert*Math.sqrt(waffenkoerper(waffe).masse);
      this.last.slerp(lage,1-2**(-dt/halbwert));
      this.schulter.quaternion.copy(this.schulter.parent!.getWorldQuaternion(q).invert().multiply(this.last));
    }
    if(fokus) {
      this.kopf.getWorldPosition(ort);
      const b=blickWinkel([ort.x,ort.y,ort.z],[fokus.x,fokus.y,fokus.z],richtung,FIGUR.blick);
      if(b.gilt) {
        lage.setFromAxisAngle(hoch,richtung+b.gier+Math.PI)
          .multiply(q.setFromAxisAngle(quer,FIGUR.kimodo.kopf.vorGrad*GRAD-b.nick));
        this.kopf.quaternion.slerp(this.kopf.parent!.getWorldQuaternion(q).invert().multiply(lage),T.MathUtils.smoothstep(zeit,0,w.ein));
      }
    }
    const bild=zeit*60+1e-6, {marken}=schrittwahl(sektor);
    const rueck=Math.abs(sektor)>=3;
    const druck=rueck ? 0 : sektor>0 ? 1 : 0;
    if(zeit>=w.ein-1e-6) this.anlauf=-1;
    const fuss=this.anlauf>=0 ? this.anlauf : bild<marken[1] ? rueck && bild<marken[0] ? 1 : druck : rueck || bild<marken[2] ? 1-druck : druck;
    const wechsel=neu || fuss!==this.fuss;
    this.fuss=fuss;
    const vor=this.vor;
    this.beinachsen();
    const abstand=(i:number)=>{
      const {f,ball}=this.beine[i];
      f.getWorldPosition(ort);
      return this.sohle.knoechelhoehe(i,ort.x,ort.z,f.getWorldQuaternion(q),ball,boden)-ort.y;
    };
    const schiebe=(v:T.Vector3)=>becken.position.add(v.applyQuaternion(becken.parent!.getWorldQuaternion(q).invert()));
    const b=this.beine[fuss];
    b.ball.getWorldPosition(ort);
    if(wechsel && this.anlauf<0) this.anker.copy(ort).addScaledVector(this.versatz,neu?0:.5);
    const delta=this.korrektur.subVectors(this.anker,ort).setY(0);
    // Im Anschluss teilen sich Hüfte und Stützbein den Unterschied
    // zwischen Aufnahmeweg und Spielweg. Nur das Erreichbare ans Bein.
    const wechselbild=rueck && bild<marken[0] ? marken[0] : bild<marken[1] ? marken[1] : marken[2];
    const anteil=T.MathUtils.smoothstep(zeit,0,w.ein)*(rueck && bild>=marken[1] ? 1 :
      T.MathUtils.smoothstep(wechselbild-bild,0,60*w.ein));
    if(delta.lengthSq()>1e-8) {
      const ziel=b.f.getWorldPosition(ort).addScaledVector(delta,anteil*Math.max(0,1-w.spiel/delta.length()));
      zweiKnochen(b.oben,b.unten,b.f,ziel,vor.set(0,0,-1).applyAxisAngle(hoch,richtung));
      this.bindung(fuss);
    }
    b.ball.getWorldPosition(ort);
    this.versatz.subVectors(this.anker,ort).setY(0);
    schiebe(ort.copy(this.versatz));
    this.versatz.y=abstand(fuss);
    schiebe(ort.set(0,this.versatz.y,0));
    const j=1-fuss, frei=this.beine[j];
    for(let n=0;n<4;n++) {
      const hub=abstand(j);
      if(hub<=0) break;
      ort.y+=hub;
      zweiKnochen(frei.oben,frei.unten,frei.f,ort,vor.set(0,0,-1).applyAxisAngle(hoch,richtung));
      this.bindung(j);
    }
  }

  private beinachsen() {
    const {q,lage,becken}=this;
    for(const [i,{oben,unten,f}] of this.beine.entries()) {
      // Scharnier auch in Mischbildern. Die Korrektur um die Beinachse
      // erhält den Knöchel und die Weltlage des Schuhs.
      const o=q.copy(becken.quaternion).multiply(oben.quaternion);
      lage.copy(o).multiply(unten.quaternion).multiply(f.quaternion);
      beinebene(o,unten.quaternion,unten.position.length(),f.position.length());
      oben.quaternion.copy(becken.quaternion).invert().multiply(o);
      f.quaternion.copy(o.multiply(unten.quaternion).invert().multiply(lage));
      this.bindung(i);
    }
  }

  /** Der Schaft darf bei der Rückführung aufs Scharnier nicht in die
   * Jacke kippen. Kürzesten Abstand über die ganze Griffachse prüfen
   * und den Arm um das Schultergelenk nachführen. */
  private freistellen(halter:T.Object3D, art:WaffenArt, nurGlocke=false) {
    const {achse,ort,q,lage,normal,punkt,schulter}=this;
    const [vorne,hinten]=w.schaft[art];
    schulter.getWorldPosition(this.mitte);
    // Bei gebeugtem Knie darf das Stielende nicht auf die Rückseite
    // des Oberschenkels ausweichen. Aus der Hut heraus nach vorne lösen.
    this.vor.set(0,0,-1).applyAxisAngle(hoch,this.richtung);
    for(let n=0;n<5;n++){
      halter.localToWorld(achse.start.set(0,vorne,0));
      halter.localToWorld(achse.end.set(0,hinten,0));
      let tief=0;
      if(!nurGlocke) for(const b of [this.becken,this.knoten.spine_01,this.knoten.spine_02,this.knoten.spine_03,
        this.knoten.thigh_l,this.knoten.thigh_r,this.knoten.calf_l,this.knoten.calf_r]){
        b.getWorldPosition(punkt);
        achse.closestPointToPoint(punkt,true,ort);
        const bein=art!=='klinge' && /^(thigh|calf)/.test(b.name);
        this.differenz.subVectors(ort,punkt);
        const tiefe=this.differenz.dot(this.vor);
        const quer=this.differenz.lengthSq()-tiefe*tiefe;
        const druck=bein
          ? (quer<w.rumpf**2 ? Math.sqrt(w.rumpf**2-quer)-tiefe : 0)*T.MathUtils.smoothstep(this.zeit,0,w.ein)
          : w.rumpf-this.differenz.length();
        if(druck>tief) {
          tief=druck;
          normal.copy(bein?this.vor:this.differenz).setLength(druck);
          this.korrektur.copy(ort);
        }
      }
      // D421, tools/waffenmodelle.py. Schaftradius am hinteren
      // Ende 15,8 mm. Kugeln um die Glocke samt überstehender Lippe.
      if(art==='speer') for(const p of this.glocke) {
        this.becken.localToWorld(punkt.copy(p));
        achse.closestPointToPoint(punkt,true,ort);
        const druck=Math.hypot(MASS.glocke+.0012,MASS.glocke/2)+.0158-ort.distanceTo(punkt);
        if(druck>tief) {
          tief=druck;
          normal.subVectors(ort,punkt).setLength(druck);
          this.korrektur.copy(ort);
        }
      }
      if(tief<.0001) break;
      ort.copy(this.korrektur).sub(this.mitte);
      normal.add(ort);
      q.setFromUnitVectors(ort.normalize(),normal.normalize()).multiply(schulter.getWorldQuaternion(lage));
      schulter.quaternion.copy(schulter.parent!.getWorldQuaternion(lage).invert().multiply(q));
    }
  }

  private begrenzeDrall(o:T.Quaternion, alt:T.Quaternion, dt:number) {
    if(this.neu) return;
    const d=this.q.copy(alt).invert().multiply(o);
    const t=2*Math.atan2(Math.sign(d.w)*d.y,Math.abs(d.w));
    const grenze=FIGUR.kimodo.gelenke.schritt*GRAD*60*dt;
    o.multiply(d.setFromAxisAngle(hoch,T.MathUtils.clamp(t,-grenze,grenze)-t));
  }

  /** Nach dem Griff auch Mischbilder auf die Achsen von kimodo12
   * zurückführen. Vor dem nächsten Mixer wieder lösen. */
  gelenke(dt:number, halter?:T.Object3D, waffe?:WaffenArt) {
    if(this.zeit<0 && this.ausklang<=0) return;
    const {becken,ort,q,bild,glieder}=this;
    this.stand.copy(becken.position);
    for(const [b,r] of this.zuletzt) r.copy(b.quaternion);
    this.gebunden=true;
    if(this.zeit>=0) {
      if(halter && waffe && waffe!=='klinge') {
        // Den bereits angelegten Griff im Raum der Hand sichern. Beide
        // Arme müssen der Korrektur des Stiels am Knie folgen.
        const hand=this.knoten.hand_l;
        halter.worldToLocal(hand.getWorldPosition(this.griffpunkt));
        this.griffpunkt.x=this.griffpunkt.z=0;
        hand.worldToLocal(halter.localToWorld(this.faust.copy(this.griffpunkt)));
      }
      // Die Griffbindung verdreht die Unterarme. Scharnier und
      // Handdrall erst danach auf dieselben Grenzen wie beim Bau bringen.
      for(const {b} of glieder) bild[b.name].copy(b.quaternion);
      gelenkfolge([bild],k=>this.ruhe[k],k=>this.knoten[k].position.length(),'Kim_Schritt');
      for(const {b,alt} of glieder) {
        const soll=bild[b.name];
        if(b.name.startsWith('upperarm')) this.begrenzeDrall(soll,alt,dt);
        b.quaternion.copy(soll);
      }
      if(halter && waffe) {
        if(waffe!=='klinge') {
          // Erst den Stiel an die linke Faust zurückführen. Die Hand
          // soll nur den Restweg ausgleichen.
          this.schulter.getWorldPosition(this.mitte);
          halter.localToWorld(ort.copy(this.griffpunkt)).sub(this.mitte);
          this.knoten.hand_l.localToWorld(this.vor.copy(this.faust)).sub(this.mitte);
          q.setFromUnitVectors(ort.normalize(),this.vor.normalize()).multiply(this.schulter.getWorldQuaternion(this.lage));
          this.schulter.quaternion.slerp(this.schulter.parent!.getWorldQuaternion(this.lage).invert().multiply(q),T.MathUtils.smoothstep(this.zeit,0,w.ein));
        }
        this.freistellen(halter,waffe);
        // Wie in Kimodowaffe den ganzen Arm um die Schulter anheben.
        // Der Abstand zur Spitze schließt den Griffvorlauf ein.
        const laenge=waffe==='speer'?2:waffe==='klinge'?.93:.55;
        for(let i=0;i<3;i++) {
          halter.localToWorld(ort.set(0,-laenge,0));
          const hub=this.boden(ort.x,ort.z)-ort.y;
          if(hub<=0) break;
          ort.sub(this.schulter.getWorldPosition(this.mitte));
          this.vor.copy(ort); this.vor.y+=hub;
          q.setFromUnitVectors(ort.normalize(),this.vor.normalize()).multiply(this.schulter.getWorldQuaternion(this.lage));
          this.schulter.quaternion.copy(this.schulter.parent!.getWorldQuaternion(this.lage).invert().multiply(q));
        }
      }
    }
    const vorher=glieder.find(g=>g.b===this.schulter)!.alt;
    if(this.zeit>=0) this.begrenzeDrall(this.schulter.quaternion,vorher,dt);
    if(this.zeit>=0 && halter && waffe && waffe!=='klinge') {
      const {upperarm_l:arm,lowerarm_l:elle,hand_l:hand}=this.knoten;
      const ziel=halter.localToWorld(this.punkt.copy(this.griffpunkt));
      ziel.lerp(hand.localToWorld(this.vor.copy(this.faust)),1-T.MathUtils.smoothstep(this.zeit,0,w.ein));
      this.lage.copy(hand.quaternion);
      const alt=glieder.find(g=>g.b===arm)!.alt;
      for(let i=0;i<5;i++) {
        hand.localToWorld(this.vor.copy(this.faust));
        hand.getWorldPosition(ort).add(ziel).sub(this.vor);
        zweiKnochen(arm,elle,hand,ort,this.normal.set(0,-1,0));
        hand.quaternion.copy(this.lage);
        this.begrenzeDrall(arm.quaternion,alt,dt);
      }
    }
    // Wechsel auf einen anderen Standfuß am Hang und aus dem letzten
    // Aufnahmebild heraus. Gleiche Weggrenze wie Kimodowechsel.
    if(!this.neu && dt>0) {
      glieder[0].alt.copy(becken.parent!.getWorldQuaternion(q).invert()).multiply(this.welt);
      for(const g of glieder) g.soll.copy(g.b.quaternion);
      const grenze=FIGUR.kimodo.bereit.grenze*dt;
      let f=1;
      for(let n=0;n<8;n++) {
        becken.getWorldPosition(this.mitte);
        let weg=0;
        for(const g of glieder) weg=Math.max(weg,g.b.getWorldPosition(ort).sub(this.mitte).distanceTo(g.ort));
        if(weg<=grenze) break;
        f*=.97*grenze/weg;
        for(const g of glieder) g.b.quaternion.slerpQuaternions(g.alt,g.soll,f);
        if(this.zeit<0) this.ausklang=Math.max(this.ausklang,dt*2);
      }
    }
    if(this.zeit>=0) {
      // Auch beim Überblenden kann das hintere Speerende den
      // Rand der Brennerglocke durchqueren.
      if(halter && waffe==='speer') {
        this.freistellen(halter,waffe,true);
        this.begrenzeDrall(this.schulter.quaternion,vorher,dt);
      }
      // Die Projektion auf die Gelenkachsen kann die Sohle noch
      // verschieben. Am endgültigen Ballen nachsetzen.
      this.beinachsen();
      const inv=becken.parent!.getWorldQuaternion(this.dreh).invert();
      const rest=this.beine[this.fuss].ball.getWorldPosition(ort).sub(this.anker).setY(0).negate();
      becken.position.add(rest.applyQuaternion(inv));
      let hub=-Infinity;
      for(const [i,{f,ball}] of this.beine.entries()) {
        f.getWorldPosition(ort);
        hub=Math.max(hub,this.sohle.knoechelhoehe(i,ort.x,ort.z,f.getWorldQuaternion(q),ball,this.boden)-ort.y);
      }
      becken.position.add(ort.set(0,hub,0).applyQuaternion(inv));
    }
    becken.getWorldPosition(this.mitte);
    becken.getWorldQuaternion(this.welt);
    for(const g of glieder) {
      g.alt.copy(g.b.quaternion);
      g.b.getWorldPosition(g.ort).sub(this.mitte);
    }
    this.neu=false;
  }

  loese() {
    if(!this.gebunden) return;
    for(const [b,q] of this.zuletzt) b.quaternion.copy(q);
    this.becken.position.copy(this.stand);
    this.gebunden=false;
  }

  aus(dt:number, rolle=false) {
    this.zeit=-1;
    this.anlauf=-1;
    if(this.ausklang<=0) return;
    const rest=this.ausklang;
    this.ausklang=rolle?0:Math.max(0,rest-dt);
    this.versatz.multiplyScalar(this.ausklang/rest);
    this.becken.position.add(this.ort.copy(this.versatz).applyQuaternion(this.becken.parent!.getWorldQuaternion(this.q).invert()));
  }
}
