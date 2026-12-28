/** D1462. Die Spielregel führt die Gruppe, der Aufsatz stammt aus dem
 * jeweiligen CMU-Schnitt. Die Beine arbeiten im selben Raum wie beim Lauf. */
import * as T from 'three';
import { BEWEGUNG } from './tempo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { blickWinkel } from '../figur/fortbewegung.js';
import { geraetAmGurt, MASS, ROHR } from '../kampf/abflammgeraet.js';
import { waffenkoerper } from '../kampf/gewicht.js';
import { schrittBahn, schritttempo, schrittweg, type WaffenArt } from '../kampf/echtzeit.js';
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
  const winkel=45;
  const dauer=Math.max(w.bindung.drehzeit,1.5*winkel/(FIGUR.kimodo.gelenke.schritt*60));
  const gewicht=T.MathUtils.smoothstep(Math.min(zeit,schrittBahn(sektor).dauer-zeit),0,dauer);
  return (Math.abs(sektor)===2?Math.sign(sektor)*w.seitGrad*GRAD:schrittwahl(sektor).drehung)*gewicht;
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

type Stuetzspur = { b:T.Object3D; spur:T.Interpolant; ort:boolean };
type Boden = (x:number,z:number)=>number;
type Sohle = NonNullable<ReturnType<typeof baueSohlenkontakt>>;
type Fokus = {x:number;y:number;z:number}|null;

function hubInMetern(hub:number[],bild:number) {
  const t=T.MathUtils.clamp(bild,0,hub.length-1), i=Math.min(hub.length-2,Math.floor(t));
  return T.MathUtils.lerp(hub[i],hub[i+1],t-i)*.001;
}

function streckhoehe(laenge:number,oben:T.Vector3,unten:T.Vector3) {
  return Math.sqrt(Math.max(0,laenge**2-(oben.x-unten.x)**2-(oben.z-unten.z)**2));
}

export class Ausweichaufnahme {
  private bank = new Map<string,T.AnimationAction>();
  private readonly stuetzen = new Map<string,Stuetzspur[]>();
  private stuetze?: Stuetzspur[];
  private readonly winkel=new Map<string,number[]>();
  private rumpf:number[]=[];
  private neigung=0;
  private passend=false;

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
  private resttempo=0;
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
  private readonly weich=new T.Vector3();
  private flug=0;
  private bodenfreiheit=0;
  private schliesst=false;
  private ausStand=false;
  private schluss=w.schliessen.seite;
  private fuss = -1;
  private anlauf = -1;
  private zeit = -1;
  private profil=schrittBahn(4);

  get aktiv() { return this.zeit>=0; }

  constructor(figur:T.Object3D, private sohle:Sohle) {
    const kn=(n:string)=>figur.getObjectByName(n)!;
    this.knoten=Object.fromEntries(['pelvis','spine_01','spine_02','spine_03','neck_01','Head',...['l','r'].flatMap(s=>
      ['thigh','calf','foot','ball','clavicle','upperarm','lowerarm','hand'].map(k=>k+'_'+s))].map(k=>[k,kn(k)]));
    this.ruhe=Object.fromEntries(Object.entries(this.knoten).map(([k,b])=>[k,b.quaternion.clone().normalize()]));
    for(const b of Object.values(this.knoten)) {
      this.zuletzt.set(b,new T.Quaternion());
    }
    this.glieder=Object.values(this.knoten).map(b=>{
      this.bild[b.name]=new T.Quaternion();
      return {b,start:new T.Quaternion(),ende:new T.Quaternion(),schwung:new T.Quaternion(),bein:/^(thigh|calf|foot|ball)_/.test(b.name),alt:new T.Quaternion(),davor:new T.Quaternion(),ort:new T.Vector3(),soll:new T.Quaternion()};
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
      zuvor:new T.Vector3(),geschwindigkeit:new T.Vector3(),start:new T.Vector3(),stand:new T.Vector3(),hoehe:0,rest:0,schwung:new T.Vector3()}));
  }

  aktion(mixer:T.AnimationMixer, clips:T.AnimationClip[], sektor:number, hut?:T.AnimationClip, waffe?:WaffenArt) {
    const name=sektor+'_'+waffe;
    let a=this.bank.get(name);
    if(!a) {
      const c=clips.find(c=>c.name===schrittwahl(sektor).clip)!;
      a=mixer.clipAction(schrittclip(c,sektor,hut,waffe)).setLoop(T.LoopOnce,1);
      a.clampWhenFinished=true;
      this.bank.set(name,a);
      // Zusatzspuren der gleichen Aufnahme berücksichtigen den unterschiedlichen
      // Fußabstand in Stand und Hut. Die Neigung am gepackten Rig ablesen.
      const weg=clips.find(c=>c.name==='Bindung_'+sektor+'_'+(waffe??'frei'));
      if(weg)this.stuetzen.set(name,schrittclip(weg,sektor).tracks.map(t=>({
        b:this.knoten[t.name.split('.')[0]],spur:t.InterpolantFactoryMethodLinear(new Float32Array(4)),ort:t.name.endsWith('.position')
      })));
      const lage=this.stuetzen.get(name);
      if(lage){
        const spur=['pelvis','spine_01','spine_02','spine_03'].map(k=>lage.find(v=>v.b.name===k && !v.ort)!.spur);
        const stuecke=['spine_01','spine_02','spine_03','neck_01'].map(k=>this.knoten[k].position);
        const q=new T.Quaternion(),r=new T.Quaternion(),p=new T.Vector3(),v=new T.Vector3();
        const winkel=Array.from({length:Math.round(c.duration*60)+1},(_,i)=>{
          q.copy(this.basis);p.setScalar(0);
          for(let j=0;j<4;j++){
            q.multiply(r.fromArray(spur[j].evaluate(i/60)).normalize());
            p.add(v.copy(stuecke[j]).applyQuaternion(q));
          }
          return p.angleTo(hoch);
        });
        this.winkel.set(name,winkel);
      }
      if(!this.aufsaetze.has(sektor)) this.messeAufsaetze(a.getClip(),sektor);
    }
    this.stuetze=this.stuetzen.get(name);
    this.rumpf=this.winkel.get(name)??[];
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
    const ende=Math.round(60*schrittBahn(sektor).dauer);
    const zeiten=[0,m[0],rueck?m[1]:m[2],ende];
    for(let j=0;j<3;j++) {
      const i=rueck || sektor>0 ? 1-j%2:j%2;
      const b=this.beine[i], p=new T.Vector3();
      const kette=[this.becken,b.oben,b.unten,b.f,b.ball];
      const bis=!rueck && j===1?m[1]:zeiten[j+1];
      for(let f=zeiten[j];f<=bis;f++) {
        const t=f/60;
        q.setFromAxisAngle(hoch,schrittgier(sektor,t)).multiply(this.basis);
        punkt.setScalar(0);
        for(let l=1;l<kette.length;l++) {
          q.multiply(lokal.fromArray(lesen.get(kette[l-1].name)!.evaluate(t)).normalize());
          punkt.add(this.ort.copy(kette[l].position).applyQuaternion(q));
        }
        p.add(punkt).addScaledVector(richtung,schrittweg(schrittBahn(sektor),t));
      }
      auf.push(p.setY(0).divideScalar(bis-zeiten[j]+1));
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
    if(neu) this.resttempo=this.fortsetzung ? schritttempo(this.profil,this.zeit):0;
    if(this.fortsetzung) this.anlauf=this.fuss;
    this.zeit=zeit;
    this.profil=schrittBahn(sektor);
    this.schliesst=false;
    this.schluss=Math.abs(sektor)===1?w.schliessen.schraeg:Math.abs(sektor)===2?w.schliessen.seite:w.schliessen.zurueck;
    this.richtung=richtung;
    this.boden=boden;
    this.neu=neu;
    this.ausklang=w.aus;
    if(neu) {
      this.ausStand=this.anlauf<0 && !this.fortsetzung;
      const links=this.beine[0].zuvor,rechts=this.beine[1].zuvor;
      const offen=this.ort.subVectors(links,rechts).applyAxisAngle(hoch,-blick);
      // Am Hang, aus dem Lauf oder nach einem Wechsel der Auslage
      // braucht die Bindung die aktuellen Weltorte beider Füße.
      this.passend=this.ausStand && this.bereit && !!gruppe && !!this.stuetze &&
        Math.abs(this.boden(links.x,links.z)-this.boden(rechts.x,rechts.z))<reserve &&
        (waffe ? offen.z<0 : Math.abs(offen.z)<w.spiel);
      for(const g of this.glieder) {
        g.start.copy(g.alt);
        if(g.b===this.knoten.neck_01)this.neigung=g.ort.angleTo(hoch);
      }
    }
    if(this.passend && this.stuetze){
      const zurueck=Math.abs(sektor)>=3;
      const {rumpf,vorgriff}=w.bindung;
      const fenster=zurueck?rumpf.zurueck:Math.abs(sektor)===2?rumpf.seite:rumpf.schraeg;
      const anteil=T.MathUtils.smoothstep(zeit,0,fenster);
      const probe=zeit+(zurueck?0:fenster*vorgriff*(1-anteil));
      for(const {b,spur,ort} of this.stuetze) {
        if(ort || !/^(pelvis|spine_|neck_)/.test(b.name))continue;
        const start=this.glieder.find(g=>g.b===b)!.start;
        b.quaternion.slerpQuaternions(start,q.fromArray(spur.evaluate(probe)).normalize(),anteil);
      }
    }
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
    const phase=bild<marken[0]?0:bild<marken[rueck?1:2]?1:2;
    // Die Rundungsreserve der Phasenwahl darf die Bindung im letzten
    // Kontaktbild noch nicht lösen. Auch ein winziges Gewicht öffnet sie.
    this.flug=rueck || phase!==1 || zeit*60<=marken[1]+1e-6?0:T.MathUtils.smoothstep(bild,marken[1],marken[1]+w.ein*60);
    this.bodenfreiheit=0;
    if(this.flug>0){
      const hub=Math.abs(sektor)===2?w.bindung.flug.seite:w.bindung.flug.schraeg;
      this.bodenfreiheit=hubInMetern(hub,zeit*60-marken[1]);
    }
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
    if(neu) {
      for(const b of this.beine) b.stand.subVectors(b.zuvor,this.beckenVor);
    }
    const auf=this.aufsaetze.get(sektor)!;
    const antritt=this.anlauf>=0 && this.anlauf!==erster;
    const bis=antritt?w.ein:phase===0?marken[0]/60:phase===1?marken[rueck?1:2]/60:this.ab+w.ein;
    this.ende=phase===1 && !rueck?marken[1]/60:bis;
    const u=T.MathUtils.smoothstep(zeit,this.ab,bis);
    frei.ball.getWorldPosition(this.landung);
    if(phase<2) {
      this.landung.copy(auf[antritt?0:phase+1]).applyAxisAngle(hoch,blick)
        .add(this.regel).addScaledVector(this.bahn,-schrittweg(this.profil,zeit));
    }
    // Hermite-Anschluss in Sekunden. Das neue Standbein ruht beim
    // Aufsatz, das abhebende übernimmt seine letzte Geschwindigkeit.
    frei.schwung.lerpVectors(this.wechselort,this.landung,u);
    const t=T.MathUtils.clamp((zeit-this.ab)/(bis-this.ab),0,1);
    frei.schwung.addScaledVector(this.abdruck,(zeit-this.ab)*(1-t)**2);
    // Zwischen Ablösen und Aufsetzen gilt die tatsächliche Schwungbahn.
    // 102_25 hat nur sechs Bilder zwischen Aufsatz und Ablösung.
    // Das letzte davon gehört schon der aufgenommenen Schwungbahn.
    const kurz=phase===0?w.ein:(marken[1]-marken[0]-1)/60;
    const fenster=rueck?2*w.ein:Math.abs(sektor)===1?kurz:1.5*w.ein;
    this.freiheit=phase===2?u:T.MathUtils.smoothstep(Math.min(zeit-this.ab,bis-zeit),0,fenster);
    frei.schwung.lerp(frei.ball.getWorldPosition(ort),this.freiheit);
    this.hubFaktor=phase<2?T.MathUtils.smoothstep(bis-zeit,0,fenster):1;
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
      const grenze=Math.max(0,Math.min(FIGUR.kimodo.bereit.grenze,grenzeWelt.glied-grenzeWelt.tempo)*dt-2*reserve);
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
      if(halter && waffe && waffe!=='klinge') {
        // Nach der Griff-IK auch Rundungsfehler quer zum Scharnier entfernen.
        const elle=this.knoten.lowerarm_l.quaternion;
        const achse=this.normal.set(1,0,0).applyAxisAngle(hoch,-30*GRAD);
        elle.setFromAxisAngle(achse,2*Math.acos(Math.min(1,Math.abs(elle.normalize().w))));
      }
    }
    if(this.schliesst && this.passend && dt>0) {
      // Drehimpuls des letzten Bildes auslaufen lassen und die
      // fortlaufende Zielpose im letzten Viertel übernehmen.
      const t=1-this.ausklang/w.aus, u=t<.5?2*t*t:1-2*(1-t)*(1-t);
      for(const g of glieder){
        if(g.bein && this.schluss!==w.schliessen.zurueck)continue;
        this.lage.copy(g.start).slerp(g.b.quaternion,T.MathUtils.smoothstep(t,.75,1));
        const v=q.identity().slerp(g.schwung,t*(1-t)**3*w.aus/dt);
        g.b.quaternion.copy(g.ende).multiply(v).slerp(this.lage,u);
      }
    }
    if(this.zeit>=0 && this.stuetze && this.passend){
      this.standbindung(dt,this.stuetze);
    }else this.uebertrage(dt);
    this.merke(dt);
    this.neu=false;
  }

  /** Beckenquerachse und beide Beine gemeinsam übernehmen. Dabei bleibt
   * die Vorneigung unabhängig von der Gier der Hüftachse. */
  private standbindung(dt:number,spuren:Stuetzspur[]) {
    const {becken,ort,q}=this;
    const alt=this.lastweg.copy(quer).applyQuaternion(becken.quaternion);
    const brust=this.lage.copy(becken.quaternion);
    for(const {b,spur,ort} of spuren){
      if(ort) becken.position.fromArray(spur.evaluate(this.zeit));
      else if(b===becken || /^(thigh|calf|foot|ball)/.test(b.name))b.quaternion.fromArray(spur.evaluate(this.zeit)).normalize();
    }
    const dreh=this.q.setFromUnitVectors(alt,this.vor.copy(quer).applyQuaternion(becken.quaternion));
    const korr=this.dreh.copy(brust).premultiply(dreh);
    q.copy(korr).invert().multiply(becken.quaternion);
    for(const b of this.beine)b.oben.quaternion.premultiply(q);
    becken.quaternion.copy(korr);
    if(this.schluss!==w.schliessen.zurueck) this.richteBrust();
    this.beinachsen();
    const hub=Math.min(this.bodenabstand(0),this.bodenabstand(1));
    becken.getWorldPosition(this.mitte);
    const y=Math.max(this.beckenVor.y-grenzeWelt.hub*dt,this.mitte.y-hub+this.bodenfreiheit);
    this.ziel.copy(this.mitte).sub(this.beckenVor).setY(0);
    this.tempo.setY(0);
    this.ziel.addScaledVector(this.tempo,-dt).clampLength(0,grenzeWelt.beschleunigung*dt*dt)
      .addScaledVector(this.tempo,dt).clampLength(0,grenzeWelt.tempo*dt).add(this.beckenVor).setY(y);
    becken.position.add(ort.subVectors(this.ziel,this.mitte).applyQuaternion(becken.parent!.getWorldQuaternion(q).invert()));
    const rest=Math.min(this.bodenabstand(0),this.bodenabstand(1));
    if(rest<0)becken.position.add(ort.set(0,-rest,0).applyQuaternion(becken.parent!.getWorldQuaternion(q).invert()));
    this.gruppe?.getWorldPosition(this.regelVor);
  }

  /** Den Strahl von der Hüftmitte zum Hals mit der Kugel um den ersten
   * Wirbel schneiden. So bleibt die gemessene Halsentfernung erhalten. */
  private richteBrust(){
    const {q,becken,mitte,vor,lage,ort}=this;
    const t=this.zeit*60,n=this.rumpf.length-1;
    const {seite,schraeg,radius}=w.bindung.neigung;
    const fenster=this.schluss===w.schliessen.seite?seite:schraeg;
    let ziel=0;
    for(let i=-radius;i<=radius;i++){
      const u=T.MathUtils.clamp(t+i,0,n),j=Math.min(n-1,Math.floor(u));
      ziel+=T.MathUtils.lerp(this.neigung,T.MathUtils.lerp(this.rumpf[j],this.rumpf[j+1],u-j),T.MathUtils.smoothstep(u,0,fenster))/(2*radius+1);
    }
    const b=this.knoten.spine_01;
    becken.getWorldPosition(mitte);
    const ursprung=b.getWorldPosition(this.punkt).sub(mitte);
    const hals=this.knoten.neck_01.getWorldPosition(ort).sub(mitte).sub(ursprung);
    const achse=vor.copy(hals).add(ursprung).setY(0).setLength(Math.sin(ziel)).setY(Math.cos(ziel));
    const lot=ursprung.dot(achse);
    achse.multiplyScalar(lot+Math.sqrt(hals.lengthSq()-ursprung.lengthSq()+lot*lot)).sub(ursprung);
    q.setFromUnitVectors(hals.normalize(),achse.normalize()).multiply(b.getWorldQuaternion(lage));
    b.quaternion.copy(becken.getWorldQuaternion(lage).invert().multiply(q));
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
      g.davor.copy(g.alt);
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
      regelVor.copy(regel).addScaledVector(this.bahn,-schrittweg(this.profil,this.zeit));
    if(aktiv) {
      // Gegen Ende des Abdrucks ist der Stützfuß hinter der Hüfte.
      // Den Restweg auf den Aufsatz verteilen, ehe das Knie durchstreckt.
      const last=ort.copy(this.lastweg).add(regel);
      last.subVectors(this.anker,last).setY(0).clampLength(0,w.spiel-reserve);
      ziel.addScaledVector(last,(1-this.flug)*T.MathUtils.smoothstep(this.zeit,0,w.ein));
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
          .addScaledVector(this.bahn,schrittweg(this.profil,this.zeit)-schrittweg(this.profil,this.zeit+(n-1)*dt));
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
    if(this.neu || this.resttempo>0) ziel.sub(regel).setY(0).clampLength(0,w.spiel).add(regel).setY(beckenVor.y);
  }

  private get reserve() {
    return T.MathUtils.lerp(reserve,FIGUR.kimodo.kniereserve,T.MathUtils.smoothstep(this.zeit,0,w.ein));
  }

  private beckenhoehe(dt:number,roh:T.Vector3,aktiv:boolean) {
    const {ziel,ort}=this;
    let hoehe=roh.y-(aktiv?Math.min(this.bodenabstand(0),this.bodenabstand(1)):0);
    if(aktiv && !this.flug) {
      const b=this.beine[this.fuss];
      const rest=Math.max(0,Math.min(w.ein,this.ende-this.zeit));
      const gefaelle=this.boden(this.landung.x,this.landung.z)-this.boden(this.anker.x,this.anker.z);
      hoehe+=Math.min(0,gefaelle)*(1-T.MathUtils.smoothstep(rest,0,w.ein));
      const weg=schrittweg(this.profil,this.zeit+rest)-schrittweg(this.profil,this.zeit);
      // Bei einem zweiten Schritt reicht die Regelbahn allein nicht.
      // Auch den Restimpuls bis zum Lösen des Ballens vorausschauen.
      const zusatz=Math.max(0,this.resttempo-BEWEGUNG.schritt.bremsen*this.zeit)*rest;
      // Bis zum Abheben muss der Ballen in Reichweite bleiben.
      const last=b.oben.getWorldPosition(ort).sub(roh).add(ziel).addScaledVector(this.bahn,weg+zusatz);
      const knoechel=b.f.getWorldPosition(this.korrektur).sub(b.ball.getWorldPosition(this.differenz)).add(this.anker);
      const laenge=b.unten.position.length()+b.f.position.length()-this.reserve;
      const h=this.sohle.knoechelhoehe(this.fuss,knoechel.x,knoechel.z,b.f.getWorldQuaternion(this.q),b.ball,this.boden);
      const spaeter=streckhoehe(laenge,last,knoechel)+rest*grenzeWelt.hub;
      last.addScaledVector(this.bahn,-weg-zusatz);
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
      const punkt=fest?this.weich.copy(this.anker):b.schwung;
      if(fest && this.flug) punkt.lerp(b.ball.getWorldPosition(ort),this.flug);
      if(!fest || this.flug>0) {
        this.differenz.copy(b.zuvor).addScaledVector(schritt,dt);
        punkt.sub(this.differenz).setY(0).clampLength(0,FIGUR.kimodo.bereit.grenze*dt).add(this.differenz);
        punkt.sub(b.zuvor).setY(0).clampLength(0,FIGUR.kimodo.bereit.grenze*dt).add(b.zuvor);
      }
      let hub=Math.max(0,this.bodenabstand(i))*(fest?this.flug:this.hubFaktor);
      if(!fest || this.flug>0) {
        const laenge=b.unten.position.length()+b.f.position.length()-this.reserve;
        b.oben.getWorldPosition(ort);
        const knoechel=b.f.getWorldPosition(this.korrektur).sub(b.ball.getWorldPosition(this.differenz)).add(punkt);
        const h=this.sohle.knoechelhoehe(i,knoechel.x,knoechel.z,b.f.getWorldQuaternion(this.q),b.ball,this.boden);
        const tiefe=streckhoehe(laenge,ort,knoechel);
        // Vor dem Aufsetzen den Schritt verkürzen, falls die Zielsohle
        // außerhalb der Reichweite läge. Im Stand bleibt der Anker fest.
        const fehlend=ort.y-h-tiefe;
        if(fehlend>0 && this.hubFaktor<1 && !this.flug) {
          const radius=Math.sqrt(Math.max(0,laenge**2-(ort.y-h)**2));
          const horizontal=this.differenz.subVectors(knoechel,ort).setY(0);
          punkt.addScaledVector(horizontal,(1-this.hubFaktor)*(Math.min(1,radius/Math.max(1e-8,horizontal.length()))-1));
        }
        hub=Math.max(hub,fehlend*(this.flug?1:this.hubFaktor));
        // Am Hang die Schwunghöhe vom letzten Weltort aus erreichen.
        // Ein Wechsel der tragenden Seite darf die freie Sohle nicht
        // in einem Bild bis zum tieferen Boden herunterziehen.
        const vorher=b.zuvor.y-b.ball.getWorldPosition(ort).y+this.bodenabstand(i);
        if(this.hubFaktor===1) {
          const max=grenzeWelt.tempo*dt;
          hub=Math.max(0,T.MathUtils.clamp(hub,vorher-max,vorher+max));
        }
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

  /** 76_11 kommt rechts auf. Das linke Bein ist bereits in der Luft.
   * Beim Lastwechsel den rechten Schuh um das Knie zurücknehmen.
   * Die Gegenrotation am Knöchel bewahrt seine aufgenommene Lage. */
  private rueckschluss(dt:number) {
    const {becken,mitte,ort,q,beine,korrektur}=this;
    const t=1-this.ausklang/w.aus;
    const [links,rechts]=beine;
    const {hub,weg}=this.schluss;
    const u=Math.min(1,t*w.bindung.schlussfaktor)*(hub.length-1);
    let hoehe=0;
    // Symmetrisches Fenster von zwei Stützstellen ohne Zeitversatz.
    for(let i=-2;i<=2;i++) hoehe+=hubInMetern(hub,u+i/2)/5;
    const ziel=this.punkt.copy(rechts.stand).add(this.regel);
    const laenge=ort.subVectors(ziel,rechts.start).setY(0).length();
    const h=hoehe*Math.min(1,laenge/weg);
    const winkel=Math.asin(Math.min(1,h/(w.bindung.hebel*rechts.f.position.length())));
    rechts.unten.quaternion.multiply(q.setFromAxisAngle(quer,winkel));
    rechts.f.quaternion.premultiply(q.invert());

    // Das Gewicht wechselt mit dem Hub vom letzten Aufsatz auf den
    // vorderen Fuß. Die Hüfte führt die Füße bis zur Standbreite.
    const anteil=T.MathUtils.smoothstep(t,0,.5);
    korrektur.subVectors(rechts.start,rechts.ball.getWorldPosition(ort));
    ziel.copy(links.stand).add(this.regel).sub(links.ball.getWorldPosition(ort));
    korrektur.lerp(ziel,anteil).setY(0);
    const frei=T.MathUtils.smoothstep(t,.5,1);
    becken.getWorldPosition(mitte);
    korrektur.add(mitte).sub(this.regel).setY(0).clampLength(0,Math.max(0,w.spiel-grenzeWelt.beschleunigung*dt*dt))
      .add(this.regel).sub(mitte).setY(0).multiplyScalar(1-frei);
    const dy=-Math.min(this.bodenabstand(0),this.bodenabstand(1))*(1-frei);
    korrektur.add(mitte).sub(this.beckenVor).setY(0);
    this.tempo.setY(0);
    korrektur.addScaledVector(this.tempo,-dt).clampLength(0,grenzeWelt.beschleunigung*dt*dt)
      .addScaledVector(this.tempo,dt).clampLength(0,grenzeWelt.tempo*dt).add(this.beckenVor).sub(mitte)
      .setY(Math.max(this.beckenVor.y-mitte.y-grenzeWelt.hub*dt,dy));
    becken.position.add(korrektur.applyQuaternion(becken.parent!.getWorldQuaternion(q).invert()));
  }

  /** Stand oder Hut liefern das Ziel, der letzte Aufsatz den Start.
   * Hub in mm aus derselben BVH. Erst anheben, dann horizontal versetzen.
   * Die laufende Standpose trägt am Ende ihr eigenes Tempo weiter. */
  private schliesse(dt:number) {
    const {ort,vor}=this;
    const t=Math.min(1,(1-this.ausklang/w.aus)*(this.passend?w.bindung.schlussfaktor:1.25));
    vor.set(0,0,-1).applyAxisAngle(hoch,this.richtung);
    const {weg:fussweg,hub:hoehen}=this.schluss;
    // 76_11 landet rechts. Wie in der Aufnahme bleibt die rechte
    // Seite belastet, während der linke Fuß nachzieht.
    const zuerst=this.schluss===w.schliessen.zurueck?1-this.fuss:this.fuss;
    const p=this.becken.getWorldPosition(this.mitte);
    let senken=0;
    for(const [i,b] of this.beine.entries()) {
      // Das zweite Bein trägt bis zum neuen Aufsatz des ersten.
      const wechsel=.5;
      const u=i===zuerst ? Math.min(1,t/wechsel):Math.max(0,(t-wechsel)/(1-wechsel));
        const f=T.MathUtils.smootherstep(u,0,1);
      const ziel=b.ball.getWorldPosition(ort);
      const ruhe=this.punkt.copy(b.stand).add(this.regel);
      if(this.ausStand) ziel.lerp(ruhe,1-T.MathUtils.smoothstep(t,.5,1));
      const weg=this.differenz.subVectors(ziel,b.start).setY(0).length();
      const hub=hubInMetern(hoehen,(hoehen.length-1)*u)*Math.min(1,weg/fussweg);
      b.schwung.lerpVectors(b.start,ziel,f);
      b.rest=hub+b.hoehe*(1-f)+Math.max(0,this.bodenabstand(i))*f;
      const knoechel=b.f.getWorldPosition(this.korrektur).sub(b.ball.getWorldPosition(ort)).add(b.schwung);
      const h=this.sohle.knoechelhoehe(i,knoechel.x,knoechel.z,b.f.getWorldQuaternion(this.q),b.ball,this.boden);
      const oben=b.oben.getWorldPosition(ort);
      const spiel=T.MathUtils.lerp(FIGUR.kimodo.kniereserve,reserve,T.MathUtils.smoothstep(t,.5,1));
      const laenge=b.unten.position.length()+b.f.position.length()-spiel;
      senken=Math.max(senken,oben.y-h-b.rest-streckhoehe(laenge,oben,knoechel));
    }
    const dy=Math.max(-senken,this.beckenVor.y-p.y-grenzeWelt.hub*dt);
    this.becken.position.add(ort.set(0,dy,0).applyQuaternion(this.becken.parent!.getWorldQuaternion(this.q).invert()));
    for(const [i,b] of this.beine.entries()) {
      for(let n=0;n<8;n++) {
        const d=this.korrektur.subVectors(b.schwung,b.ball.getWorldPosition(ort)).setY(b.rest-this.bodenabstand(i));
        if(d.lengthSq()<1e-12) break;
        b.f.getWorldPosition(ort).add(d);
        zweiKnochen(b.oben,b.unten,b.f,ort,vor);
        if(this.schluss===w.schliessen.zurueck && i===zuerst) this.bindung(i);
      }
    }
  }

  private nachlauf(dt:number) {
    const {q,lage}=this;
    const ruhe=this.zeit<0;
    if(!ruhe && (!this.flug || this.resttempo>0)) return;
    const n=w.nachlauf;
    const staerke=ruhe?n.ruhe+n.zuwachs*(1-T.MathUtils.smoothstep(this.ausklang,0,n.ende)):n.flug;
    const f=1-Math.exp(-dt*60*staerke);
    for(const g of this.glieder) {
      if(!g.bein) continue;
      const v=q.copy(g.davor).invert().multiply(g.alt);
      lage.copy(g.alt).multiply(v);
      lage.slerp(g.alt,2*f/(1+f)).slerp(g.b.quaternion,f*f);
      g.b.quaternion.copy(lage);
    }
    if(!ruhe) this.beinachsen();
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
      if(this.schliesst) {
        if(this.passend && this.schluss===w.schliessen.zurueck){
          this.rueckschluss(dt);
        }else{
          this.schliesse(dt);
          this.nachlauf(dt);
        }
        const hub=Math.min(this.bodenabstand(0),this.bodenabstand(1));
        if(hub<0) becken.position.add(ort.set(0,-hub,0).applyQuaternion(inv));
      }
      // Insbesondere der Vorschritt der Klinge kann beim Ablauf der
      // Blende noch außerhalb des Spiels liegen. Erst ohne Sprung lösen.
      if(ziel.distanceTo(roh)>grenzeWelt.beschleunigung*dt*dt)
        this.ausklang=Math.max(this.ausklang,dt*2);
      return;
    }
    this.setzeFuesse(dt);
    this.nachlauf(dt);
    for(const [i,b] of this.beine.entries()) b.hoehe=Math.max(0,this.bodenabstand(i));
    const hub=Math.min(this.bodenabstand(0),this.bodenabstand(1));
    if(hub<0) becken.position.add(ort.set(0,-hub,0).applyQuaternion(inv));
  }

  loese() {
    if(!this.gebunden) return;
    for(const [b,q] of this.zuletzt) b.quaternion.copy(q);
    this.becken.position.copy(this.stand);
    this.gebunden=false;
  }

  aus(dt:number, rolle=false, hieb=false, ruhe=true) {
    if(this.zeit>=0 && ruhe && !rolle && !hieb) {
      this.schliesst=true;
      for(const g of this.glieder) {
        g.ende.copy(g.alt);
        g.schwung.copy(g.davor).invert().multiply(g.alt);
      }
      for(const b of this.beine) b.start.copy(b.zuvor);
    }
    if(!ruhe || rolle || hieb) this.schliesst=false;
    if(hieb && this.ausklang>0) this.ausklang=w.ein+dt;
    this.zeit=-1;
    this.flug=0;
    this.anlauf=-1;
    if(this.ausklang<=0) return;
    this.ausklang=rolle?0:Math.max(0,this.ausklang-dt);
  }
}
