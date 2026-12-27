/** D1338 · Nur für die Probe. Auf_Lauf enthält zwei Doppelschritte von
 * CMU 16_45 und 16_46. Die gemeinsame GLB bleibt auch für D1331 erhalten. */
import { type KeyframeTrack, type Object3D, MathUtils, AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { FIGUR, G } from '../figur/werte.js';
import { GEHEN } from './tempo.js';
import { spiegle } from './leerehaende.js';

const gegenueber = (name: string) => name.replace(/_[lr]\./, s => s === '_l.' ? '_r.' : '_l.');
const spuren = (c: AnimationClip) => new Map(c.tracks.map(t =>
  [t.name, t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
const kreis = (t: number, n: number) => t - n*Math.floor(t/n);

/** Die CMU-Schnitte liegen bei 60 Hz. Mittel über die vier Stützphasen,
 * jede zweite gespiegelt. Die linke und rechte Hüfte bleiben dadurch
 * exakt einen halben Zyklus versetzt, auch über die Naht hinweg. */
export function kimodolauf(aufnahme: AnimationClip, trab: AnimationClip, rig: Object3D) {
  const cmu = spuren(aufnahme), kim = spuren(trab), w = FIGUR.kimodo.lauf;
  const n = Math.round(aufnahme.duration * 60 / 2), dauer = n / 60;
  const zeiten = Array.from({length: n+1}, (_,i) => i/60);
  const links = w.mitteKim / 24;
  // Nicht jeder Doppelschritt dauert gleich lang. Zwischen den
  // Tiefpunkten linear auf die gemeinsame Schrittzeit umrechnen.
  function zeit(i: number,j: number) {
    const u = kreis((i/n-links)*2+j,4), k = Math.floor(u);
    const a = w.mitten[k], b = w.mitten[(k+1)%4] + (k === 3 ? 2*n : 0);
    return kreis(a+(b-a)*(u-k),2*n)/60;
  }
  const dreh = (name: string, t: number) => new Quaternion().fromArray(cmu.get(name)!.evaluate(t)).normalize();
  const oben = (name: string, t: number) => new Quaternion().fromArray(kim.get(name)!.evaluate(t)).normalize();
  function mittel(name: string, i: number) {
    const q = new Quaternion();
    w.mitten.forEach((m,j) => {
      const t = zeit(i,j);
      q.slerp(j%2 ? spiegle(dreh(gegenueber(name),t)) : dreh(name,t), 1/(j+1));
    });
    return q;
  }
  const lage = (i: number) => {
    const p = new Vector3();
    w.mitten.forEach((m,j) => {
      const t = zeit(i,j);
      const v = new Vector3().fromArray(cmu.get('pelvis.position')!.evaluate(t));
      if (j%2) v.x *= -1;
      p.addScaledVector(v,1/4);
    });
    return p;
  };
  // Die BVH kennt weder den Stiefel noch seine Sohlendicke. Den tiefsten
  // Punkt aus der Aufnahme beibehalten, auf das Netz umrechnen. Zwischen
  // den Stützphasen freier Fall, im Stand konstanter mittlerer Bodendruck
  // mit gleichem Impuls. Lage und Geschwindigkeit schließen stetig.
  const tief = lage(links*n).z - w.sohle;
  const schritt = dauer/2, stand = w.stand, flug = schritt - stand;
  const hub = (i: number) => {
    const t = Math.abs(kreis(i/60 - links*dauer + schritt/2,schritt)-schritt/2);
    return t < stand/2 ? G*flug/stand*t*t/2 : G*flug*schritt/8 - G*(schritt/2-t)**2/2;
  };
  // Kurze, symmetrische Glättung um den Abtastzeitpunkt, ohne Phasenverzug.
  const roh = zeiten.map((_,i) => mittel('pelvis.quaternion',i));
  const becken = roh.map((q,i) => {
    const p = q.clone().slerp(roh[(i+n-1)%n].clone().slerp(roh[(i+1)%n],.5),.5);
    // Im CMU-Schnitt schwingt die Hüftlinie gleichsinnig zur Schulter.
    // Nur ihre Gier für Kimodos Gegenschwung umkehren (lokal Z oben).
    // Die Beine behalten unten ihre Richtung im Raum.
    const x = new Vector3(1,0,0).applyQuaternion(p);
    return p.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-2*Math.atan2(x.y,x.x)));
  });
  const orte = zeiten.map((_,i) => lage(i));
  const glatt = orte.map((p,i) => p.clone().lerp(orte[(i+n-1)%n].clone().lerp(orte[(i+1)%n],.5),.5));
  const versatz = orte.slice(0,n).reduce((s,p)=>s+p.y/n,0);
  // Beim Mitteln von Drehungen bleibt ein ruhender Punkt im Allgemeinen
  // nicht stehen. Die Stützbahn daher im Raum wiederherstellen, um die
  // Hüfte schwenken und die aufgezeichnete Kniebeugung dabei erhalten.
  const bein = (seite: string, mitte: number) => {
    const ort = (k: string) => rig.getObjectByName(k+'_'+seite)!.position.clone();
    const winkel = (k: string,i: number) => mittel(k+'_'+seite+'.quaternion',i);
    const bilder = zeiten.map((_,i) => {
      const q = roh[i].clone().multiply(winkel('thigh',i));
      const unten = q.clone().multiply(winkel('calf',i));
      const fuss = unten.clone().multiply(winkel('foot',i));
      const huefte = ort('thigh').applyQuaternion(becken[i]).add(glatt[i]);
      const v = ort('calf').applyQuaternion(q).add(ort('foot').applyQuaternion(unten));
      const zehe = ort('ball').applyQuaternion(fuss);
      const d = kreis(i/n-mitte+.5,1)-.5;
      const punkt = huefte.clone().add(v).add(zehe);
      punkt.y -= GEHEN*d*dauer;
      return {q,unten,v,d,punkt};
    });
    const anker = bilder[Math.round(mitte*n)].punkt;
    return bilder.map(({q,unten,v,d,punkt},i) => {
      const gewicht = 1-MathUtils.smoothstep(Math.abs(d*dauer),stand/2-1/60,stand/2+.05);
      const ziel = anker.clone().sub(punkt).setZ(0).multiplyScalar(gewicht).add(v);
      ziel.z = -Math.sqrt(Math.max(0,v.lengthSq()-ziel.x**2-ziel.y**2));
      const a = new Quaternion().setFromUnitVectors(v.normalize(),ziel.normalize());
      return {oben: q.premultiply(a).premultiply(becken[i].clone().invert()),
        fuss: unten.clone().premultiply(a).invert().multiply(unten).multiply(winkel('foot',i))};
    });
  };
  const beine = [bein('l',links),bein('r',links-.5)];
  const tracks: KeyframeTrack[] = [new VectorKeyframeTrack('pelvis.position',zeiten,
    glatt.flatMap((p,i) => [p.x,p.y-versatz,tief+hub(i)]))];
  for (const name of kim.keys()) {
    if (name === 'pelvis.position') continue;
    const werte = zeiten.flatMap((_,i) => {
      if (name === 'pelvis.quaternion') return becken[i].toArray();
      if (/^(thigh_|calf_|foot_|ball_)/.test(name)) {
        const b = beine[name.includes('_l.') ? 0 : 1][i];
        if (name.startsWith('thigh_')) return b.oben.toArray();
        if (name.startsWith('foot_')) return b.fuss.toArray();
        return mittel(name,i).toArray();
      }
      const t = i/n * trab.duration;
      const q = oben(name,t);
      // Brust in Kimodos Weltlage lassen, obwohl das Becken aus CMU kommt.
      if (name === 'spine_01.quaternion') q.premultiply(oben('pelvis.quaternion',t)).premultiply(becken[i].clone().invert());
      return q.toArray();
    });
    tracks.push(new QuaternionKeyframeTrack(name,zeiten,werte));
  }
  const clip = new AnimationClip('Kim_Lauf',dauer,tracks);
  // Dieselbe Phasenachse wie Kimodo, aber gleichförmiger Weg. 2,94 m bei
  // 4,2 m/s statt 2,968 m bei 4,24 m/s, unveränderte Aufnahmefrequenz.
  clip.userData.bahn = zeiten.map((t,i) => {
    const d = kreis(i/n-links+.25,.5)-.25;
    const seite = Math.abs(i/n-links) < .25 ? 0 : 2;
    const kontakt = Math.abs(d*dauer) < stand/2-1/120 ? (d < -1/n ? 3 : 2) << seite : 0;
    return [t*GEHEN, i/n + 1-links+stand/(2*dauer), kontakt, 0, 0];
  });
  clip.userData.cmu = true;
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
