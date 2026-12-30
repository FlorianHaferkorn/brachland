/** D1463 · Ein vollständiger Doppelschritt CMU 104_53 auf der
 * gemeinsamen Uhr der beiden Doppelschritte von Kim_Lauf. */
import { AnimationClip, MathUtils, type Object3D, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack, Vector3 } from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';

export function sprintzeit(zeit:number,dauer:number,quelle:number) {
  const phase=2*zeit/dauer-FIGUR.kimodo.lauf.mitteKim/24+FIGUR.kimodo.sprint.mitte/quelle;
  return (phase-Math.floor(phase))*quelle;
}

export function kimodosprint(lauf:AnimationClip, aufnahme:AnimationClip,rig:Object3D) {
  const kanal=new Map(aufnahme.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
  const n=Math.round(lauf.duration*60);
  const zeit=Array.from({length:n+1},(_,i)=>lauf.duration*i/n);
  const quelle=zeit.map(t=>sprintzeit(t,lauf.duration,aufnahme.duration));
  const orte=quelle.map(t=>new Vector3().fromArray(kanal.get('pelvis.position')!.evaluate(t)));
  const mitte=orte.slice(0,n).reduce((p,v)=>p.addScaledVector(v,1/n),new Vector3());
  // Die vertikale Bahn berechnet Kimodoschritt aus der Kontaktzeit.
  // Auf beiden Spuren denselben Referenzhub genau einmal abziehen.
  const spuren=lauf.tracks.map(t=>{
    if(t.name==='pelvis.position') return new VectorKeyframeTrack(t.name,zeit,
      orte.flatMap((p,i)=>[p.x-mitte.x,p.y-mitte.y,t.values[3*i+2]]));
    const spur=kanal.get(t.name)!;
    return new QuaternionKeyframeTrack(t.name,zeit,quelle.flatMap(z=>Array.from(spur.evaluate(z))));
  });
  const sprint=new AnimationClip('Kim_Sprint',lauf.duration,spuren);
  lauf.userData.sprintarme=uebertrageArme(sprint,n/2,rig);
  lauf.userData.kipp=sprint.userData.kipp;
  lauf.userData.nick=sprint.userData.nick;
  return sprint;
}

export type Sprintarme=(zeit:number,anteil:number,gier:number,arme:readonly {ober:Object3D;unter:Object3D}[],becken:Object3D,waffenarm:boolean,mehr:number,weiter:number)=>void;

/** Die beiden Schritthälften von 104_53 in derselben Fußphase
 * vergleichen. Nur die Differenz der Vor-/Rückführung umverteilen.
 * Die symmetrische Glättung erhält Minimum und Maximum jeder Spur. */
function uebertrageArme(clip:AnimationClip,n:number,rig:Object3D):Sprintarme {
  const w=FIGUR.kimodo.sprint;
  const kanal=new Map(clip.tracks.map(t=>[t.name,t.values]));
  const winkel=Array.from({length:n},(_,j)=>{
    const lage=(name:string)=>new Quaternion().fromArray(kanal.get(name+'.quaternion')!,4*j).normalize();
    const becken=lage('pelvis');
    const quer=new Vector3(-1,0,0).applyQuaternion(becken).setZ(0).normalize();
    const vor=new Vector3(-quer.y,quer.x,0);
    const brust=becken.multiply(lage('spine_01')).multiply(lage('spine_02')).multiply(lage('spine_03'));
    return ['l','r'].map(s=>{
      const arm=brust.clone().multiply(lage('clavicle_'+s)).multiply(lage('upperarm_'+s));
      const v=new Vector3(0,1,0).applyQuaternion(arm);
      return Math.atan2(v.dot(vor),-v.z);
    });
  });
  const spanne=(b:number[])=>Math.max(...b)-Math.min(...b);
  function glaette(x:number[],anzahl:number) {
    let y=x;
    for(let i=0;i<anzahl;i++) y=y.map((t,j)=>(y[(j+n-1)%n]+2*t+y[(j+1)%n])/4);
    if (!spanne(y)) return x;
    const f=spanne(x)/spanne(y),min=Math.min(...x),ab=Math.min(...y);
    return y.map(t=>(t-ab)*f+min);
  }
  const nick=Array.from({length:n},(_,j)=>{
    const achse=new Vector3(),q=new Quaternion();
    for(const [kn,kind] of [['pelvis','spine_01'],['spine_01','spine_02'],['spine_02','spine_03'],['spine_03','neck_01']]) {
      q.multiply(new Quaternion().fromArray(kanal.get(kn+'.quaternion')!,4*j).normalize());
      achse.add(rig.getObjectByName(kind)!.position.clone().applyQuaternion(q));
    }
    return Math.atan2(-achse.y,achse.z);
  });
  clip.userData.nick=glaette(nick,w.glaettung.nicken).map((x,i)=>x-nick[i]);
  const rollen=Array.from({length:n},(_,j)=>Math.asin(new Vector3(1,0,0).applyQuaternion(
    new Quaternion().fromArray(kanal.get('pelvis.quaternion')!,4*j).normalize()).z));
  const ausgleich=glaette(rollen,w.glaettung.rollen).map((x,i)=>x-rollen[i]);
  clip.userData.kipp=ausgleich;
  const versatz=[0,1].map(i=>{
    const paar=winkel.map((b,j)=>MathUtils.lerp(b[i],winkel[(j+n/2)%n][1-i],w.gegenseite));
    // Eine symmetrische Dreipunktregel verteilt Richtungswechsel auf
    // die Nachbarbilder. Die Extremwerte der Mischung bleiben erhalten.
    const fein=glaette(paar,w.glaettung.arme);
    // Bei Höchsttakt nur einen Dreipunktschritt auf die eigene
    // Seite anwenden, damit die kurze Umkehrbewegung erhalten bleibt.
    const kurz=paar.map((x,j)=>x+(winkel[(j+n-1)%n][i]+winkel[(j+1)%n][i]-2*winkel[j][i])/4);
    const faktor=spanne(paar)/spanne(kurz),min=Math.min(...paar),ab=Math.min(...kurz);
    return fein.map((x,j)=>[x-winkel[j][i],min+(kurz[j]-ab)*faktor-winkel[j][i]]);
  });
  const elle=['l','r'].map(s=>{
    const beugung=Array.from({length:n},(_,j)=>{
      const q=new Quaternion().fromArray(kanal.get('lowerarm_'+s+'.quaternion')!,4*j).normalize();
      return Math.acos(1-2*(q.x*q.x+q.z*q.z));
    });
    return glaette(beugung,w.glaettung.ellen).map((x,i)=>x-beugung[i]);
  });
  const ziel=[new Quaternion(),new Quaternion()],q=new Quaternion();
  const quer=new Vector3(),seite=new Vector3(),u=new Vector3(),v=new Vector3(),achse=new Vector3();
  const normal=new Vector3(0,0,1).applyQuaternion(new Quaternion().fromArray(A.neutral.spine_03).normalize().invert());
  const brustVor=new Vector3(),anschlag=Math.PI/2+A.schulter.zurueck*GRAD;
  return (zeit,anteil,gier,arme,becken,waffenarm,mehr,weiter)=>{
    const t=zeit*2*n/clip.duration,j=Math.floor(t);
    quer.set(-1,0,0).applyQuaternion(becken.getWorldQuaternion(q)).setY(0).normalize();
    seite.set(Math.cos(gier),0,-Math.sin(gier));
    const brust=arme[0].ober.parent!.parent!;
    brustVor.copy(normal).applyQuaternion(brust.getWorldQuaternion(q));
    let kipp=0;
    for(let i=0;i<2;i++) {
      const a=versatz[i];
      const p=a[j%n],folge=a[(j+1)%n];
      const delta=MathUtils.lerp(MathUtils.lerp(p[0],p[1],mehr),MathUtils.lerp(folge[0],folge[1],mehr),t-j)*anteil;
      const arm=arme[i].ober.getWorldQuaternion(ziel[i]).premultiply(q.setFromAxisAngle(quer,delta));
      u.set(0,1,0).applyQuaternion(arm);
      const ab=Math.asin(u.dot(seite)),ueber=Math.sign(ab)*Math.max(0,Math.abs(ab)-w.armAbGrad*GRAD);
      if(ueber) {
        arm.premultiply(q.setFromAxisAngle(v.crossVectors(u,seite).normalize(),-ueber));
        u.set(0,1,0).applyQuaternion(arm);
      }
      // Im Sonderlauf gerät die rechte Faust im Rückschwung an
      // Tasche und Brenner. Nur die Beugeebene um den Oberarm
      // drehen, ohne die Schulterbahn oder die Beugung zu ändern.
      if(i && weiter && !waffenarm) {
        const hinten=u.x*Math.sin(gier)+u.z*Math.cos(gier);
        const frei=MathUtils.smoothstep(hinten,-.5,.7)*MathUtils.smoothstep(anteil,0,.7)*weiter;
        arm.premultiply(q.setFromAxisAngle(u,w.schneller.gurtGrad*GRAD*frei));
      }
      // Nach dem Einholen des Ellbogens kann die Schulter am hinteren
      // Anschlag stehen. Wie am Tragegriff den Überschuss mit dem
      // oberen Brustwirbel aufnehmen. Die Schlüsselbeine drehen zurück.
      const rest=brustVor.angleTo(u)-anschlag;
      if(rest>kipp) { kipp=rest; achse.crossVectors(brustVor,u).normalize(); }
    }
    if(kipp>0) {
      achse.applyQuaternion(brust.getWorldQuaternion(q).invert());
      brust.quaternion.multiply(q.setFromAxisAngle(achse,kipp));
      q.invert();
      for(const {ober} of arme) ober.parent!.quaternion.premultiply(q);
    }
    for(let i=0;i<2;i++) {
      const r=elle[i],u=arme[i].unter.quaternion;
      achse.set(u.x,u.y,u.z).normalize();
      // Der Waffenarm hat bereits einen eigenen Nachlauf am Griff.
      // Nur den verbleibenden Anteil des Filters vor dem Griff anwenden.
      const weich=i && waffenarm ? w.glaettung.waffenarm : 1-mehr;
      const beuge=MathUtils.lerp(r[j%n],r[(j+1)%n],t-j)*anteil;
      u.multiply(q.setFromAxisAngle(achse,weich*Math.sign(u.w)*beuge));
      const b=arme[i].ober;
      b.quaternion.copy(b.parent!.getWorldQuaternion(q).invert()).multiply(ziel[i]);
    }
  };
}
