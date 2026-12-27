/** D1338 · Nur für die Probe. Auf_Lauf enthält zwei Doppelschritte von
 * CMU 16_45 und 16_46. Die gemeinsame GLB bleibt auch für D1331 erhalten. */
import { type KeyframeTrack, type Object3D, MathUtils, AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { FIGUR, G, GRAD } from '../figur/werte.js';
import { GEHEN } from './tempo.js';

const spuren = (c: AnimationClip) => new Map(c.tracks.map(t =>
  [t.name, t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
const kreis = (t: number, n: number) => t - n*Math.floor(t/n);

/** Auf_Lauf enthält pro Take genau einen vollständigen Doppelschritt.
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
  // +Y hinten, +Z oben). Jede Tochter erhält ihre eigene Raumdrehung.
  // Somit drehen Schulterkorrektur und Vorlage weder Arm noch Blick mit.
  const h = w.haltung;
  const um = (achse: Vector3, grad: number) => new Quaternion().setFromAxisAngle(achse,grad*GRAD);
  const x = new Vector3(1,0,0), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const vor = um(x,h.vorGrad), blick = um(z,h.blickGrad[0]).multiply(um(x,h.blickGrad[1]));
  const rumpf = roh.map((q,i) => {
    const spur = (k: string) => dreh(k+'.quaternion',i);
    const unten = q.clone().multiply(spur('spine_01'));
    const brust = unten.clone().multiply(spur('spine_02')).multiply(spur('spine_03'));
    const lokal = (eltern: Quaternion, kind: Quaternion) => eltern.clone().invert().multiply(kind);
    const neu = vor.clone().multiply(brust);
    const lage = new Map([
      ['spine_01.quaternion',lokal(becken[i],unten.premultiply(vor))],
      ['neck_01.quaternion',lokal(neu,blick.clone().multiply(brust).multiply(spur('neck_01')))],
    ]);
    for (const [j,s] of ['l','r'].entries()) {
      const seite = j ? -1 : 1;
      const schulter = brust.clone().multiply(spur('clavicle_'+s));
      const arm = um(y,-seite*h.abGrad[j]).multiply(schulter).multiply(spur('upperarm_'+s));
      schulter.premultiply(um(z,-seite*h.schulterGrad)).premultiply(um(y,seite*h.tiefGrad[j]));
      lage.set('clavicle_'+s+'.quaternion',lokal(neu,schulter));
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
  const clip = new AnimationClip('Kim_Lauf',n/60,tracks);
  // Dieselbe Phasenachse wie Kimodo, aber gleichförmiger Weg. 2,94 m bei
  // 4,2 m/s statt 2,968 m bei 4,24 m/s, unveränderte Aufnahmefrequenz.
  clip.userData.bahn = zeiten.map((t,i) => {
    const d = kreis(i/zyklus-links+.25,.5)-.25;
    const seite = Math.abs(kreis(i/zyklus-links+.5,1)-.5) < .25 ? 0 : 2;
    // Die Ferse darf zwei Bilder vor Stützmitte vom Boden abrollen.
    const kontakt = Math.abs(d*dauer) < stand/2-1/120 ? (d < -2/zyklus ? 3 : 2) << seite : 0;
    return [t*GEHEN, i/zyklus + 1-links+stand/(2*dauer), kontakt, 0, 0];
  });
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
  return neu;
}

/** Ballenorte in der Sagittalebene relativ zum Becken. Nur beim Laden
 * aus den beiden Zielclips für die Beschleunigung zum Sprint abtasten.
 * Symmetrischer Binomialfilter vor der IK, ohne zeitlichen Nachlauf. */
export function ballenbahn(clip: AnimationClip, rig: Object3D) {
  const kanal=spuren(clip), n=Math.round(clip.duration*60);
  return ['l','r'].map(s=>{
    const punkte=Array.from({length:n},(_,i)=>{
      const p=new Vector3(), q=new Quaternion();
      const lese=(name:string)=>new Quaternion().fromArray(kanal.get(name+'.quaternion')!.evaluate(i/60)).normalize();
      q.copy(lese('pelvis'));
      for (const k of ['thigh_','calf_','foot_','ball_']) {
        const name=k+s;
        p.add(rig.getObjectByName(name)!.position.clone().applyQuaternion(q));
        if (k!=='ball_') q.multiply(lese(name));
      }
      return p;
    });
    for(let j=0;j<14;j++){
      const alt=punkte.slice();
      for(let i=0;i<n;i++)punkte[i]=alt[i].clone().multiplyScalar(.5)
        .addScaledVector(alt[(i+n-1)%n],.25).addScaledVector(alt[(i+1)%n],.25);
    }
    return punkte.map(p=>[-p.y,p.z]);
  });
}
