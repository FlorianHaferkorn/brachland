/** D1462. Die Spielregel führt die Gruppe, der Aufsatz stammt aus dem
 * jeweiligen CMU-Schnitt. Die Beine arbeiten im selben Raum wie beim Lauf. */
import * as T from 'three';
import { BEWEGUNG } from './tempo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { blickWinkel } from '../figur/fortbewegung.js';
import { geraetAmGurt, MASS, ROHR } from '../kampf/abflammgeraet.js';
import { waffenkoerper } from '../kampf/gewicht.js';
import { schrittweg, type WaffenArt } from '../kampf/echtzeit.js';
import { beinebene, schuhbindung, gelenkfolge } from './kimodogelenke.js';
import { zweiKnochen } from './fussik.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';

const w = FIGUR.kimodo.ausweichschritt;
const grenzeWelt=w.welt;
// 1 mm wie die Streckreserve in zweiKnochen. Sie lässt auch bei einer
// schrägen Bremsung Platz für die Projektion auf die Beinachsen.
const reserve=.001;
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
  // 1,5 ist die größte Steigung der kubischen Überblendung.
  const winkel=Math.abs(sektor)===2?w.seitGrad:45;
  const dauer=Math.max(w.ein,1.5*winkel/(FIGUR.kimodo.gelenke.schritt*60));
  const gewicht=T.MathUtils.smoothstep(Math.min(zeit,BEWEGUNG.schritt.dauer-zeit),0,dauer);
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

function streckhoehe(laenge:number,oben:T.Vector3,unten:T.Vector3) {
  return Math.sqrt(Math.max(0,laenge**2-(oben.x-unten.x)**2-(oben.z-unten.z)**2));
}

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
  private readonly lastweg=new T.Vector3();
  private readonly basis=new T.Quaternion();
  private readonly regel=new T.Vector3();
  private readonly regelVor=new T.Vector3();
  private readonly beckenVor=new T.Vector3();
  private readonly tempo=new T.Vector3();
  private readonly schritt=new T.Vector3();
  private readonly ziel=new T.Vector3();
  private readonly bahn=new T.Vector3();
  private fortsetzung=false;
  private ende=0;
  private bremszeit=0;
  private readonly bremsen=new T.Vector3();
  private ab=0;
  private hubFaktor=0;
  private freiheit=0;
  private readonly abdruck=new T.Vector3();
  private readonly wechselort=new T.Vector3();
  private readonly landung=new T.Vector3();
  private readonly aufsaetze=new Map<number,T.Vector3[]>();
  private bereit=false;
  private gruppe?:T.Object3D;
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
      return {b,bein:/^(thigh|calf|foot|ball)_/.test(b.name),alt:new T.Quaternion(),ort:new T.Vector3(),soll:new T.Quaternion()};
    });
    this.becken=kn('pelvis');
    // Nur die Knoten der GLB. Ein bereits gedrehter Darsteller darf
    // den späteren Druckblick nicht ein zweites Mal einrechnen.
    for(let b=this.becken.parent;b && b!==figur.parent;b=b.parent) this.basis.premultiply(b.quaternion);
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
    this.beine=['l','r'].map(s=>({oben:kn('thigh_'+s),unten:kn('calf_'+s),f:kn('foot_'+s),ball:kn('ball_'+s),
      zuvor:new T.Vector3(),geschwindigkeit:new T.Vector3(),schwung:new T.Vector3()}));
  }

  aktion(mixer:T.AnimationMixer, clips:T.AnimationClip[], sektor:number, hut?:T.AnimationClip, waffe?:WaffenArt) {
    const name=sektor+'_'+waffe;
    let a=this.bank.get(name);
    if(!a) {
      const c=clips.find(c=>c.name===schrittwahl(sektor).clip)!;
      a=mixer.clipAction(schrittclip(c,sektor,hut,waffe)).setLoop(T.LoopOnce,1);
      a.clampWhenFinished=true;
      this.bank.set(name,a);
      if(!this.aufsaetze.has(sektor)) this.messeAufsaetze(a.getClip(),sektor);
    }
    return a;
  }

  /** Ballenbahn der gepackten Aufnahme um das Becken. Je Stützphase
   * den Clipweg durch den Weg der Regel ersetzen. Der mittlere Weltort
   * minimiert die Summe der quadratischen Abweichungen zur Aufnahme. */
  private messeAufsaetze(clip:T.AnimationClip,sektor:number) {
    const {marken:m}=schrittwahl(sektor), rueck=Math.abs(sektor)>=3;
    const lesen=new Map(clip.tracks.filter(t=>t.name.endsWith('.quaternion'))
      .map(t=>[t.name.split('.')[0],t.InterpolantFactoryMethodLinear(new Float32Array(4))]));
    const q=new T.Quaternion(), lokal=new T.Quaternion(), punkt=new T.Vector3();
    const auf:T.Vector3[]=[];
    const d=sektor*Math.PI/4;
    const richtung=new T.Vector3(-Math.sin(d),0,-Math.cos(d));
    const ende=Math.round(60*BEWEGUNG.schritt.dauer);
    const zeiten=rueck?[0,m[0],m[1],ende]:[0,m[1],m[2],ende];
    for(let j=0;j<3;j++) {
      const i=rueck || sektor>0 ? 1-j%2:j%2;
      const b=this.beine[i], p=new T.Vector3();
      const kette=[this.becken,b.oben,b.unten,b.f,b.ball];
      for(let f=zeiten[j];f<=zeiten[j+1];f++) {
        const t=f/60;
        q.setFromAxisAngle(hoch,schrittgier(sektor,t)).multiply(this.basis);
        punkt.setScalar(0);
        for(let l=1;l<kette.length;l++) {
          q.multiply(lokal.fromArray(lesen.get(kette[l-1].name)!.evaluate(t)).normalize());
          punkt.add(this.ort.copy(kette[l].position).applyQuaternion(q));
        }
        p.add(punkt).addScaledVector(richtung,schrittweg(BEWEGUNG.schritt,t));
      }
      auf.push(p.setY(0).divideScalar(zeiten[j+1]-zeiten[j]+1));
    }
    this.aufsaetze.set(sektor,auf);
  }

  ausGang() {
    this.anlauf=this.beine[0].zuvor.y<this.beine[1].zuvor.y ? 0:1;
  }

  /** Nach dem Mixer und vor der Bindung am Griff. Die Schulter der Hut
   * folgt der Brust verzögert mit der vorhandenen massenabhängigen Halbwertszeit. */
  pose(dt:number, sektor:number, zeit:number, richtung:number, fokus:Fokus, boden:Boden=bodenNull, waffe?:WaffenArt, gruppe?:T.Object3D, blick=richtung-schrittgier(sektor,zeit)) {
    const {q,ort,lage,becken}=this;
    const neu=this.zeit<0 || zeit<this.zeit;
    this.fortsetzung=zeit<this.zeit;
    if(this.fortsetzung) this.anlauf=this.fuss;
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
    if(zeit>=w.ein-1e-6) this.anlauf=-1;
    const erster=rueck || sektor>0 ? 1:0;
    const phase=bild<marken[rueck?0:1]?0:bild<marken[rueck?1:2]?1:2;
    const fuss=this.anlauf>=0?this.anlauf:phase===1?1-erster:erster;
    this.gruppe=gruppe;
    const wechsel=neu || fuss!==this.fuss;
    this.fuss=fuss;
    const b=this.beine[fuss], frei=this.beine[1-fuss];
    if(wechsel) {
      // Die Weltorte stammen vom fertig gebundenen Rig des letzten
      // Bildes. Die Gruppe ist vor dem Mixer schon weitergelaufen.
      this.anker.copy(b.zuvor);
      this.wechselort.copy(frei.zuvor);
      this.abdruck.copy(frei.geschwindigkeit);
      this.ab=zeit-dt;
    }

    this.bahn.set(0,0,-1).applyAxisAngle(hoch,blick+sektor*Math.PI/4);
    gruppe?.getWorldPosition(this.regel);
    const auf=this.aufsaetze.get(sektor)!;
    const antritt=this.anlauf>=0 && this.anlauf!==erster;
    const bis=antritt?w.ein:phase===0?marken[rueck?0:1]/60:phase===1?marken[rueck?1:2]/60:this.ab+w.ein;
    this.ende=bis;
    const u=T.MathUtils.smoothstep(zeit,this.ab,bis);
    frei.ball.getWorldPosition(this.landung);
    if(phase<2) {
      this.landung.copy(auf[antritt?0:phase+1]).applyAxisAngle(hoch,blick)
        .add(this.regel).addScaledVector(this.bahn,-schrittweg(BEWEGUNG.schritt,zeit));
    }
    // Hermite-Anschluss in Sekunden. Das neue Standbein ruht beim
    // Aufsatz, das abhebende übernimmt seine letzte Geschwindigkeit.
    frei.schwung.lerpVectors(this.wechselort,this.landung,u);
    const t=T.MathUtils.clamp((zeit-this.ab)/(bis-this.ab),0,1);
    frei.schwung.addScaledVector(this.abdruck,(zeit-this.ab)*(1-t)**2);
    // Zwischen Ablösen und Aufsetzen gilt die tatsächliche Schwungbahn.
    this.freiheit=phase===2?u:T.MathUtils.smoothstep(Math.min(zeit-this.ab,bis-zeit),0,w.ein);
    frei.schwung.lerp(frei.ball.getWorldPosition(ort),this.freiheit);
    this.hubFaktor=phase<2?T.MathUtils.smoothstep(bis-zeit,0,w.ein):u;
    this.beinachsen();
    b.ball.getWorldPosition(this.lastweg).sub(becken.getWorldPosition(ort));
  }

  private beinachsen(nur=-1) {
    const {q,lage,becken}=this;
    for(const [i,{oben,unten,f}] of this.beine.entries()) {
      if(nur>=0 && nur!==i) continue;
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
    if(this.zeit<0 && this.ausklang<=0) {
      this.merke(dt);
      return;
    }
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
    if(this.bereit && dt>0) {
      const soll=becken.getWorldQuaternion(this.lage);
      // Neigt sich die Beckenachse, verkürzt sich ihre Projektion
      // im Grundriss. Auch dort die Drehgrenze halten.
      const projektion=Math.sqrt(Math.max(0,1-ort.copy(quer).applyQuaternion(this.welt).y**2));
      this.dreh.copy(this.welt).rotateTowards(soll,FIGUR.kimodo.gelenke.schritt*GRAD*60*dt*projektion);
      becken.quaternion.copy(becken.parent!.getWorldQuaternion(q).invert().multiply(this.dreh));
      glieder[0].alt.copy(becken.parent!.getWorldQuaternion(q).invert()).multiply(this.welt);
      for(const g of glieder) g.soll.copy(g.b.quaternion);
      const grenze=Math.min(FIGUR.kimodo.bereit.grenze,grenzeWelt.glied-grenzeWelt.tempo)*dt;
      let f=1;
      for(let n=0;n<8;n++) {
        becken.getWorldPosition(this.mitte);
        let weg=0;
        for(const g of glieder) {
          // Die Stiefel folgen nach dem Schultergriff ihren eigenen
          // Weltbahnen. Ihre Korrektur darf die Arme nicht zurückhalten.
          if(this.zeit>=0 && g.bein) continue;
          weg=Math.max(weg,g.b.getWorldPosition(ort).sub(this.mitte).distanceTo(g.ort));
        }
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
      this.beinachsen();
    }
    this.uebertrage(dt);
    this.merke(dt);
    this.neu=false;
  }

  private merke(dt:number) {
    const {becken,mitte}=this;
    becken.getWorldPosition(mitte);
    if(this.bereit && dt>0) this.tempo.subVectors(mitte,this.beckenVor).divideScalar(dt);
    this.beckenVor.copy(mitte);
    becken.getWorldQuaternion(this.welt);
    for(const b of this.beine) {
      b.ball.getWorldPosition(this.ort);
      if(this.bereit && dt>0) b.geschwindigkeit.subVectors(this.ort,b.zuvor).divideScalar(dt);
      b.zuvor.copy(this.ort);
    }
    for(const g of this.glieder) {
      g.alt.copy(g.b.quaternion);
      g.b.getWorldPosition(g.ort).sub(mitte);
    }
    this.bereit=true;
  }

  private bodenabstand(i:number) {
    const {f,ball}=this.beine[i], p=f.getWorldPosition(this.ort);
    return p.y-this.sohle.knoechelhoehe(i,p.x,p.z,f.getWorldQuaternion(this.q),ball,this.boden);
  }

  private beckenweg(dt:number,roh:T.Vector3,aktiv:boolean) {
    const {regel,regelVor,beckenVor,tempo,ziel,schritt,ort}=this;
    ziel.copy(aktiv?regel:roh);
    if(this.neu && !this.fortsetzung)
      regelVor.copy(regel).addScaledVector(this.bahn,-schrittweg(BEWEGUNG.schritt,this.zeit));
    if(aktiv) {
      // Gegen Ende des Abdrucks ist der Stützfuß hinter der Hüfte.
      // Den Restweg auf den Aufsatz verteilen, ehe das Knie durchstreckt.
      const last=ort.copy(this.lastweg).add(regel);
      last.subVectors(this.anker,last).setY(0).clampLength(0,w.spiel);
      ziel.addScaledVector(last,T.MathUtils.smoothstep(this.zeit,0,w.ein));
    } else ziel.sub(regel).setY(0).clampLength(0,w.spiel).add(regel);
    schritt.subVectors(regel,regelVor);
    regelVor.copy(regel);
    this.korrektur.subVectors(ziel,beckenVor).sub(schritt);
    const zeitfenster=aktiv?w.ein:Math.min(w.ein,Math.max(dt,this.ausklang));
    schritt.addScaledVector(this.korrektur,dt/zeitfenster).setY(0);
    tempo.setY(0);
    if(this.neu) {
      this.bremszeit=0;
      this.bremsen.setScalar(0);
      // n gleiche Bremsimpulse verändern den Ort um a · dt² · n(n+1)/2.
      // Bei vollem Lauftempo ist der Umkehrweg sonst länger als das Spiel.
      if(tempo.length()>grenzeWelt.tempo) for(let n=1;n<=Math.ceil(w.ein/dt);n++) {
        const d=ort.subVectors(beckenVor,regel).setY(0).addScaledVector(tempo,n*dt)
          .addScaledVector(this.bahn,schrittweg(BEWEGUNG.schritt,this.zeit)-schrittweg(BEWEGUNG.schritt,this.zeit+(n-1)*dt));
        const a=2*(d.length()-w.spiel+reserve)/(n*(n+1)*dt*dt);
        if(a>Math.max(grenzeWelt.beschleunigung,this.bremsen.length())) {
          this.bremsen.copy(d).setLength(a);
          this.bremszeit=n*dt;
        }
      }
    }
    if(this.bremszeit>1e-6) {
      schritt.copy(tempo).addScaledVector(this.bremsen,-dt);
      this.bremszeit-=dt;
    } else schritt.divideScalar(dt).sub(tempo).clampLength(0,grenzeWelt.beschleunigung*dt).add(tempo).clampLength(0,grenzeWelt.tempo);
    ziel.copy(beckenVor).addScaledVector(schritt,dt);
    if(this.neu) ziel.sub(regel).setY(0).clampLength(0,w.spiel).add(regel).setY(beckenVor.y);
  }

  private beckenhoehe(dt:number,roh:T.Vector3,aktiv:boolean) {
    const {ziel,ort}=this;
    let hoehe=roh.y-(aktiv?this.bodenabstand(this.fuss):0);
    if(aktiv) {
      const b=this.beine[this.fuss];
      const rest=Math.max(0,Math.min(w.ein,this.ende-this.zeit));
      const gefaelle=this.boden(this.landung.x,this.landung.z)-this.boden(this.anker.x,this.anker.z);
      hoehe+=Math.min(0,gefaelle)*(1-T.MathUtils.smoothstep(rest,0,w.ein));
      const weg=schrittweg(BEWEGUNG.schritt,this.zeit+rest)-schrittweg(BEWEGUNG.schritt,this.zeit);
      // Bis zum Abheben muss der Ballen in Reichweite bleiben.
      const last=b.oben.getWorldPosition(ort).sub(roh).add(ziel).addScaledVector(this.bahn,weg);
      const knoechel=b.f.getWorldPosition(this.korrektur).sub(b.ball.getWorldPosition(this.differenz)).add(this.anker);
      const laenge=b.unten.position.length()+b.f.position.length()-FIGUR.kimodo.kniereserve;
      const h=this.sohle.knoechelhoehe(this.fuss,knoechel.x,knoechel.z,b.f.getWorldQuaternion(this.q),b.ball,this.boden);
      const spaeter=streckhoehe(laenge,last,knoechel)+rest*grenzeWelt.hub;
      last.addScaledVector(this.bahn,-weg);
      hoehe=Math.min(hoehe,h+Math.min(spaeter,streckhoehe(laenge,last,knoechel))+ziel.y-last.y);
    }
    // Vor der letzten Sohlenprojektion die Streckreserve freihalten.
    const hubMax=Math.max(0,grenzeWelt.hub*dt-(aktiv?reserve:0));
    ziel.y+=T.MathUtils.clamp(hoehe-ziel.y,-hubMax,hubMax);
  }

  private setzeFuesse(dt:number) {
    const {ort,schritt}=this;
    this.vor.set(0,0,-1).applyAxisAngle(hoch,this.richtung);
    for(const i of [this.fuss,1-this.fuss]) {
      const b=this.beine[i], fest=i===this.fuss;
      const punkt=fest?this.anker:b.schwung;
      if(!fest) {
        this.differenz.copy(b.zuvor).addScaledVector(schritt,dt);
        punkt.sub(this.differenz).setY(0).clampLength(0,FIGUR.kimodo.bereit.grenze*dt).add(this.differenz);
        punkt.sub(b.zuvor).setY(0).clampLength(0,FIGUR.kimodo.bereit.grenze*dt).add(b.zuvor);
      }
      let hub=fest?0:Math.max(0,this.bodenabstand(i))*this.hubFaktor;
      if(!fest) {
        const laenge=b.unten.position.length()+b.f.position.length()-FIGUR.kimodo.kniereserve;
        b.oben.getWorldPosition(ort);
        const knoechel=b.f.getWorldPosition(this.korrektur).sub(b.ball.getWorldPosition(this.differenz)).add(punkt);
        const h=this.sohle.knoechelhoehe(i,knoechel.x,knoechel.z,b.f.getWorldQuaternion(this.q),b.ball,this.boden);
        const tiefe=streckhoehe(laenge,ort,knoechel);
        // Vor dem Aufsetzen den Schritt verkürzen, falls die Zielsohle
        // außerhalb der Reichweite läge. Im Stand bleibt der Anker fest.
        const fehlend=ort.y-h-tiefe;
        if(fehlend>0 && this.hubFaktor<1) {
          const radius=Math.sqrt(Math.max(0,laenge**2-(ort.y-h)**2));
          const horizontal=this.differenz.subVectors(knoechel,ort).setY(0);
          punkt.addScaledVector(horizontal,(1-this.hubFaktor)*(Math.min(1,radius/Math.max(1e-8,horizontal.length()))-1));
        }
        hub=Math.max(hub,fehlend*this.hubFaktor);
      }
      for(let n=0;n<24;n++) {
        const dy=hub-this.bodenabstand(i);
        this.korrektur.subVectors(punkt,b.ball.getWorldPosition(ort)).setY(dy);
        if(this.korrektur.lengthSq()<1e-14) break;
        b.f.getWorldPosition(ort).add(this.korrektur);
        zweiKnochen(b.oben,b.unten,b.f,ort,this.vor);
        this.beinachsen(i);
      }
    }
  }

  private uebertrage(dt:number) {
    if(!this.bereit || dt<=0 || !this.gruppe) return;
    const {becken,regel,ziel,ort}=this;
    const aktiv=this.zeit>=0;
    if(!aktiv) this.gruppe.getWorldPosition(regel);
    const roh=becken.getWorldPosition(this.mitte);
    this.beckenweg(dt,roh,aktiv);
    this.beckenhoehe(dt,roh,aktiv);
    const inv=becken.parent!.getWorldQuaternion(this.dreh).invert();
    ort.subVectors(ziel,roh);
    // Im freien Teil des Schwungs bleibt die aufgenommene Lage zum
    // Becken erhalten. Die Weltbindung gilt nur an den beiden Enden.
    if(aktiv) this.beine[1-this.fuss].schwung.addScaledVector(ort,this.freiheit);
    becken.position.add(ort.applyQuaternion(inv));
    if(!aktiv) {
      // Insbesondere der Vorschritt der Klinge kann beim Ablauf der
      // Blende noch außerhalb des Spiels liegen. Erst ohne Sprung lösen.
      if(ziel.distanceTo(roh)>grenzeWelt.beschleunigung*dt*dt)
        this.ausklang=Math.max(this.ausklang,dt*2);
      return;
    }
    this.setzeFuesse(dt);
    const hub=Math.min(this.bodenabstand(0),this.bodenabstand(1));
    if(hub<0) becken.position.add(ort.set(0,-hub,0).applyQuaternion(inv));
  }

  loese() {
    if(!this.gebunden) return;
    for(const [b,q] of this.zuletzt) b.quaternion.copy(q);
    this.becken.position.copy(this.stand);
    this.gebunden=false;
  }

  aus(dt:number, rolle=false, hieb=false) {
    if(hieb && this.ausklang>0) this.ausklang=w.ein+dt;
    this.zeit=-1;
    this.anlauf=-1;
    if(this.ausklang<=0) return;
    this.ausklang=rolle?0:Math.max(0,this.ausklang-dt);
  }
}
