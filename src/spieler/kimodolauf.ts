/** D1338 · Nur für die Probe. Auf_Lauf09 enthält je einen Doppelschritt von
 * CMU 09_04 und 09_06 in der Sprungbank. Auf_Lauf (16_45/46) bleibt für D1331. */
import { type KeyframeTrack, type Object3D, MathUtils, AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { FIGUR, G, GRAD } from '../figur/werte.js';
import { GEHEN } from './tempo.js';
import { MASSE } from './koerpermass.js';

const spuren = (c: AnimationClip) => new Map(c.tracks.map(t =>
  [t.name, t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
const kreis = (t: number, n: number) => t - n*Math.floor(t/n);

/** Auf_Lauf09 enthält pro Take genau einen vollständigen Doppelschritt.
 * Die Schnitte im Quellclip sind schon geschlossen. Alle Gelenke lesen
 * dieselbe Uhr, die Stützmitten bleiben auf Kimodos Fußphase. */
export function kimodolauf(aufnahme: AnimationClip, trab: AnimationClip, rig: Object3D) {
  const cmu = spuren(aufnahme), w = FIGUR.kimodo.lauf;
  const n = Math.round(aufnahme.duration * 60), zyklus = n/2, dauer = zyklus/60;
  const zeiten = Array.from({length: n+1}, (_,i) => i/60);
  const links = w.mitteKim / 24;
  const zeitenCMU = zeiten.map((_,i) => {
    const u = kreis((i/zyklus-links)*2+2,4), k = Math.floor(u);
    const a = w.mitten[k], b = w.mitten[(k+1)%4] + (k === 3 ? n : 0);
    return kreis(a+(b-a)*(u-k),n)/60;
  });
  const dreh = (name: string, i: number) => new Quaternion().fromArray(cmu.get(name)!.evaluate(zeitenCMU[i])).normalize();
  const orte = zeitenCMU.map(t => new Vector3().fromArray(cmu.get('pelvis.position')!.evaluate(t)));
  // Die BVH kennt weder den Stiefel noch seine Sohlendicke. Den tiefsten
  // Punkt aus der Aufnahme beibehalten, auf das Netz umrechnen. Zwischen
  // den Stützphasen freier Fall, im Stand konstanter mittlerer Bodendruck
  // mit gleichem Impuls. Lage und Geschwindigkeit schließen stetig.
  const tief = Math.min(...orte.map(p=>p.z)) - w.sohle;
  const schritt = dauer/2, stand = w.stand, flug = schritt - stand;
  const hub = (i: number) => {
    const t = Math.abs(kreis(i/60 - links*dauer + schritt/2,schritt)-schritt/2);
    return t < stand/2 ? G*flug/stand*t*t/2 : G*flug*schritt/8 - G*(schritt/2-t)**2/2;
  };
  const roh = zeiten.map((_,i) => dreh('pelvis.quaternion',i));
  // Einzelne Messspitzen überschreiten die Winkelbeschleunigung der
  // Beckenbahn. Nur den Überschuss zum Nachbarbogen hin abtragen.
  // Die Raumdrehungen der Wirbel und Gliedmaßen bleiben dabei erhalten.
  const becken = roh.slice(0,n).map(q=>q.clone());
  const rand = FIGUR.kimodo.winkelBeschleunigung/(2*60**2);
  for (let r=0;r<12;r++) {
    for (let i=0;i<n;i++) {
      const mitte = becken[(i+n-1)%n].clone().slerp(becken[(i+1)%n],.5);
      const delta = mitte.angleTo(becken[i]);
      if (delta > rand) becken[i].rotateTowards(mitte,delta-rand);
    }
  }
  becken.push(becken[0]);
  const versatz = orte.slice(0,n).reduce((s,p)=>s+p.y/n,0);
  // Den Stützpunkt für jeden Schritt getrennt auf den Spielweg setzen.
  // Oberschenkel und Unterschenkel gemeinsam um die Hüfte schwenken.
  const bein = (seite: string, mitte: number) => {
    const ort = (k: string) => rig.getObjectByName(k+'_'+seite)!.position.clone();
    const winkel = (k: string,i: number) => dreh(k+'_'+seite+'.quaternion',i);
    const bilder = zeiten.map((_,i) => {
      const q = roh[i].clone().multiply(winkel('thigh',i));
      const unten = q.clone().multiply(winkel('calf',i));
      const fuss = unten.clone().multiply(winkel('foot',i));
      const huefte = ort('thigh').applyQuaternion(becken[i]).add(orte[i]);
      const v = ort('calf').applyQuaternion(q).add(ort('foot').applyQuaternion(unten));
      const zehe = ort('ball').applyQuaternion(fuss);
      const d = kreis(i/zyklus-mitte+.5,1)-.5;
      const punkt = huefte.clone().add(v).add(zehe);
      punkt.y -= GEHEN*d*dauer;
      return {q,unten,v,d,punkt};
    });
    return bilder.map(({q,unten,v,d,punkt},i) => {
      const anker = bilder[kreis(Math.round(i-d*zyklus),n)].punkt;
      const gewicht = 1-MathUtils.smoothstep(Math.abs(d*dauer),stand/2-1/60,stand/2+.05);
      const ziel = anker.clone().sub(punkt).setZ(0).multiplyScalar(gewicht).add(v);
      ziel.z = -Math.sqrt(Math.max(0,v.lengthSq()-ziel.x**2-ziel.y**2));
      const a = new Quaternion().setFromUnitVectors(v.normalize(),ziel.normalize());
      return {oben: q.premultiply(a).premultiply(becken[i].clone().invert()),
        fuss: unten.clone().premultiply(a).invert().multiply(unten).multiply(winkel('foot',i))};
    });
  };
  const beine = [bein('l',links),bein('r',links-.5)];
  // Feste Korrekturen der Mittelhaltung im Raum der Wurzel (+X links,
  // +Y hinten, +Z oben). Die Brust behält die Drehung der Aufnahme.
  const h = w.haltung;
  const um = (achse: Vector3, grad: number) => new Quaternion().setFromAxisAngle(achse,grad*GRAD);
  const x = new Vector3(1,0,0), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const blick = um(z,h.blickGrad[0]).multiply(um(x,h.blickGrad[1]));
  const rumpf = roh.map((q,i) => {
    const spur = (k: string) => dreh(k+'.quaternion',i);
    const unten = q.clone().multiply(spur('spine_01'));
    const brust = unten.clone().multiply(spur('spine_02')).multiply(spur('spine_03'));
    const lokal = (eltern: Quaternion, kind: Quaternion) => eltern.clone().invert().multiply(kind);
    const lage = new Map([
      ['spine_01.quaternion',lokal(becken[i],unten)],
      ['neck_01.quaternion',lokal(brust,blick.clone().multiply(brust).multiply(spur('neck_01')))],
    ]);
    const arme=['l','r'].map((s,j)=>{
      const seite = j ? -1 : 1;
      const schulter = brust.clone().multiply(spur('clavicle_'+s));
      const arm = schulter.clone().multiply(spur('upperarm_'+s));
      schulter.premultiply(um(z,-seite*h.schulterGrad)).premultiply(um(y,seite*h.tiefGrad[j]));
      lage.set('clavicle_'+s+'.quaternion',lokal(brust,schulter));
      const ort=rig.getObjectByName('upperarm_'+s)!.position.clone().applyQuaternion(schulter)
        .add(rig.getObjectByName('clavicle_'+s)!.position.clone().applyQuaternion(brust));
      return {s,seite,schulter,arm,ort};
    });
    // Die Person aus CMU 09 hat breitere Schultern und längere
    // Oberarme als die Läuferin. Den Querweg des Ellbogens in Metern
    // übertragen, den Schwung in der dazu senkrechten Ebene erhalten.
    const versatz=(w.vorlage.schulterbreite-arme[0].ort.distanceTo(arme[1].ort))/2;
    for (const [j,{s,seite,schulter,arm}] of arme.entries()) {
      const alt=y.clone().applyQuaternion(arm);
      // +X ist die Querachse der Aufnahme. Die Verbindung der beiden
      // Schultern dreht und kippt im Schritt. Eine Projektion auf diese
      // Linie verändert auch den aufgenommenen Vor- und Rückschwung.
      const seit=alt.x;
      // Liegt der Arm innerhalb der Schulterbreite, führt der
      // Ellbogen. Sonst den Versatz über den ganzen Arm verteilen.
      const weg=seite*seit*MASSE.w.oberarm;
      const anteil=MathUtils.smoothstep(weg,0,versatz);
      const quer=seit+(seit*(w.vorlage.oberarm[j]-MASSE.w.oberarm)+seite*versatz)/(MASSE.w.oberarm+anteil*MASSE.w.unterarm);
      const ziel=alt.clone().setX(0).setLength(Math.sqrt(1-quer**2)).setX(quer);
      arm.premultiply(new Quaternion().setFromUnitVectors(alt,ziel));
      lage.set('upperarm_'+s+'.quaternion',lokal(schulter,arm));
    }
    return lage;
  });
  const tracks: KeyframeTrack[] = [new VectorKeyframeTrack('pelvis.position',zeiten,
    orte.flatMap((p,i) => [p.x,p.y-versatz,tief+hub(i)]))];
  for (const {name} of trab.tracks) {
    if (name === 'pelvis.position') continue;
    const werte = zeiten.flatMap((_,i) => {
      if (name === 'pelvis.quaternion') return becken[i].toArray();
      if (/^(thigh_|calf_|foot_|ball_)/.test(name)) {
        const b = beine[name.includes('_l.') ? 0 : 1][i];
        if (name.startsWith('thigh_')) return b.oben.toArray();
        if (name.startsWith('foot_')) return b.fuss.toArray();
      }
      return (rumpf[i].get(name) ?? dreh(name,i)).toArray();
    });
    tracks.push(new QuaternionKeyframeTrack(name,zeiten,werte));
  }
  // Person 09 hält den rechten Arm offener als den linken. Die um einen
  // halben Doppelschritt versetzte Gegenseite spiegeln und einmischen,
  // beide Seiten stammen damit weiter aus der Aufnahme.
  for (const k of ['clavicle_','upperarm_','lowerarm_','hand_']) {
    const arme = ['l','r'].map(s=>tracks.find(t=>t.name===k+s+'.quaternion')!), alt = arme.map(t=>t.values.slice());
    for (const [j,t] of arme.entries()) for (let i=0;i<=n;i++) {
      const m = 4*((i%n+zyklus/2)%n), g = alt[1-j];
      new Quaternion().fromArray(alt[j],4*i).slerp(new Quaternion(g[m],-g[m+1],-g[m+2],g[m+3]),h.spiegeln[j]).toArray(t.values,4*i);
    }
  }
  const clip = new AnimationClip('Kim_Lauf',n/60,tracks);
  // Dieselbe Phasenachse wie Kimodo, aber gleichförmiger Weg. 2,94 m bei
  // 4,2 m/s. Die beiden 88-Bild-Folgen bei 120 Hz dauern hier je 0,70 s.
  clip.userData.bahn = zeiten.map((t,i) => {
    const d = kreis(i/zyklus-links+.25,.5)-.25;
    const seite = Math.abs(kreis(i/zyklus-links+.5,1)-.5) < .25 ? 0 : 2;
    // Die Ferse darf zwei Bilder vor Stützmitte vom Boden abrollen.
    const kontakt = Math.abs(d*dauer) < stand/2-1/120 ? (d < -2/zyklus ? 3 : 2) << seite : 0;
    return [t*GEHEN, i/zyklus + 1-links+stand/(2*dauer), kontakt, 0, 0];
  });
  // Die Scharnierübertragung verschiebt den Kniewinkel gegenüber
  // der CMU-Spur. Auch zwischen zwei Schlüsseln die Vorlage abfragen.
  clip.userData.knieQuelle=(zeit:number,seite:number)=>{
    const t=zeit*60, i=Math.max(0,Math.min(n-1,Math.floor(t)));
    let bis=zeitenCMU[i+1];
    if(bis<zeitenCMU[i]) bis+=aufnahme.duration;
    const sekunde=MathUtils.lerp(zeitenCMU[i],bis,t-i)%aufnahme.duration;
    return cmu.get(seite?'calf_r.quaternion':'calf_l.quaternion')!.evaluate(sekunde);
  };
  clip.userData.hub = zeiten.map((_,i)=>hub(i));
  clip.userData.cmuZyklen = n/zyklus;
  return clip;
}

/** Die Wegmarken geben den zurückgelegten Weg an, nicht die Ruhe der
 * Sohle. Diese vor dem Mischen am unveränderten Rig prüfen. Bei einer
 * Wende ist die Rückfahrt ab dem Scheitel negativ. */
export function ruhemarken(clip: AnimationClip, rig: Object3D) {
  const b = clip.userData.bahn as number[][], scheitel = clip.userData.scheitel as number | undefined;
  const kanal = spuren(clip), maske = b.map(()=>0);
  for (const [j,s] of ['l','r'].entries()) {
    const punkte = b.map(([weg,,,gier],i) => {
      const t = i*clip.duration/(b.length-1);
      const p = new Vector3().fromArray(kanal.get('pelvis.position')!.evaluate(t));
      const q = new Quaternion().fromArray(kanal.get('pelvis.quaternion')!.evaluate(t)).normalize();
      for (const k of ['thigh_', 'calf_', 'foot_', 'ball_']) {
        const name = k+s;
        p.add(rig.getObjectByName(name)!.position.clone().applyQuaternion(q));
        if (k!=='ball_') q.multiply(new Quaternion().fromArray(kanal.get(name+'.quaternion')!.evaluate(t)).normalize());
      }
      const z = scheitel && weg > scheitel ? 2*scheitel-weg : weg;
      return new Vector3(-p.x,p.z,p.y).applyAxisAngle(new Vector3(0,1,0),gier).sub(new Vector3(0,0,z));
    });
    const hz = (b.length-1)/clip.duration;
    // Bei einer Drehung liegen die Geschwindigkeitsspitzen des Ballens
    // teils zwischen zwei Schlüsseln. Auch über 1/15 s auf Ruhe prüfen.
    for (let i=0;i<b.length;i++) {
      const p = punkte[i];
      if (p.y > FIGUR.gang.standHoehe) continue;
      for (const d of scheitel ? [-1,1,2] : [-1,1]) {
        const r = punkte[i+d];
        if (r && r.y <= FIGUR.gang.standHoehe && hz*Math.hypot(p.x-r.x,p.z-r.z)/Math.abs(d)<=FIGUR.kimodo.lauf.ruhe)
          maske[i] |= 2 << (2*j);
      }
    }
  }
  return maske;
}

/** Beim Antreten und Bremsen liegt der Doppelschritt auf einer anderen
 * Zeitachse. Den Armschwung an dieselben Aufsätze binden. Am Scheitel
 * der Wende führt die Aufnahme mit den tatsächlich ausbalancierten Armen. */
export function laufarme(wechsel: AnimationClip, lauf: AnimationClip, stand: AnimationClip) {
  const marken = wechsel.userData.bahn as number[][], kanal = spuren(lauf);
  const anfang = (lauf.userData.bahn as number[][])[0][1];
  const wende = !!wechsel.userData.scheitel;
  const zeiten = marken.map((_,i)=>i*wechsel.duration/(marken.length-1));
  const arm = /^(clavicle|upperarm|lowerarm|hand)_/;
  const spurenNeu = wechsel.tracks.map(t => {
    if (!arm.test(t.name)) return t;
    const ruhe = new Quaternion().fromArray(stand.tracks.find(k=>k.name===t.name)!.values).normalize();
    const lese = (phase:number) => new Quaternion().fromArray(
      kanal.get(t.name)!.evaluate(kreis(phase-anfang,2)*lauf.duration/2)).normalize();
    const werte = marken.flatMap(([weg,phase],i)=>{
      const ziel = lese(phase);
      if (wechsel.name==='Kim_Trab') {
        // Der Hangclip hat nur einen Doppelschritt. Die letzten vier
        // Schlüssel an denselben Arm des ersten Bilds anschließen.
        return ziel.slerp(lese(phase-1),MathUtils.smoothstep(i,marken.length-5,marken.length-1)).toArray();
      }
      if (wende) {
        const abstand = Math.abs(weg-Number(wechsel.userData.scheitel));
        const q = new Quaternion().fromArray(t.values,4*i).normalize();
        // Der Einstieg läuft bis zu doppelt so schnell ab wie der Lauf.
        // Bei so rascher Schrittfolge schwingt der Arm kürzer aus.
        const d = FIGUR.kimodo.lauf.haltung.wende;
        ziel.slerp(lese(phase-d).slerp(lese(phase+d),.5),2/3);
        return q.slerp(ziel,MathUtils.smoothstep(abstand,0,GEHEN*lauf.duration/4)).toArray();
      }
      // Schon im ersten Schritt mitnehmen. Beim Anhalten über den
      // letzten Doppelschritt zum freien Stand auspendeln.
      const an = wechsel.name==='Kim_Anlauf';
      const abstand = an ? phase-marken[0][1] : marken.at(-1)![1]-phase;
      const h = FIGUR.kimodo.lauf.haltung;
      return ruhe.clone().slerp(ziel,MathUtils.smoothstep(abstand,0,an ? h.anlauf : h.auslauf)).toArray();
    });
    return new QuaternionKeyframeTrack(t.name,zeiten,werte);
  });
  const neu = new AnimationClip(wechsel.name,wechsel.duration,spurenNeu);
  neu.userData = wechsel.userData;
  if(wende) {
    // Die Wende ist synthetisch und spreizt den äußeren Arm um 41° ab.
    // Den Seitenanteil in der mitdrehenden Laufebene von CMU übernehmen.
    // Vor- und Rückschwung, Beugung und Drall bleiben bei der Wende.
    const wendespur=spuren(neu);
    for(const s of ['l','r']) {
      const name='upperarm_'+s+'.quaternion';
      const armspur=spurenNeu.find(t=>t.name===name)!;
      const schulter=(sp:typeof kanal,t:number)=>{
        const q=new Quaternion();
        for(const k of ['pelvis','spine_01','spine_02','spine_03','clavicle_'+s])
          q.multiply(new Quaternion().fromArray(sp.get(k+'.quaternion')!.evaluate(t)));
        return q.normalize();
      };
      for(const [i,t] of zeiten.entries()) {
        const zeit=kreis(marken[i][1]-anfang,2)*lauf.duration/2;
        const vorlage=schulter(kanal,zeit).multiply(new Quaternion().fromArray(kanal.get(name)!.evaluate(zeit))).normalize();
        const quer=new Vector3(0,1,0).applyQuaternion(vorlage).x;
        const basis=schulter(wendespur,t);
        const q=new Quaternion().fromArray(armspur.values,4*i);
        const alt=new Vector3(0,1,0).applyQuaternion(q).applyQuaternion(basis);
        const ziel=alt.clone().setX(0).setLength(Math.sqrt(1-quer**2)).setX(quer);
        basis.invert();
        q.premultiply(new Quaternion().setFromUnitVectors(alt.applyQuaternion(basis),ziel.applyQuaternion(basis)));
        q.toArray(armspur.values,4*i);
      }
    }
  }
  return neu;
}
