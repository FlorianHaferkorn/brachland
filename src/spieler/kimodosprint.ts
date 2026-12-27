/** D1338 · Zweite Pose auf derselben Uhr wie Kim_Lauf. Nur beim Laden
 * erzeugen. +X links, −Y vorwärts und +Z oben im Raum der Wurzel. */
import { AnimationClip, MathUtils, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { FIGUR, GRAD } from '../figur/werte.js';

const kreis = (t: number) => t-Math.floor(t);

// Periodische kubische Interpolation mit gemeinsamer Tangente am Schnitt.
function beinkurve(t: number, spalte: number) {
  const b = FIGUR.kimodo.sprint.bein, n = b.length;
  let j = n-1;
  while (j && b[j][0]>t) j--;
  const a = b[(j+n-1)%n], p = b[j], q = b[(j+1)%n], r = b[(j+2)%n];
  const d = kreis(q[0]-p[0]), u = (t-p[0])/d;
  const v = (q[spalte]-a[spalte])*d/kreis(q[0]-a[0]);
  const w = (r[spalte]-p[spalte])*d/kreis(r[0]-p[0]);
  return MathUtils.lerp(p[spalte],q[spalte],u*u*(3-2*u))+u*(1-u)*((1-u)*v-u*w);
}

export function kimodosprint(lauf: AnimationClip) {
  const w = FIGUR.kimodo.sprint, n = lauf.tracks[0].times.length-1, zyklus = n/2;
  const kanal = new Map(lauf.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
  const x = new Vector3(1,0,0), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const um = (achse: Vector3, grad: number) => new Quaternion().setFromAxisAngle(achse,grad*GRAD);
  const lokal = (eltern: Quaternion, kind: Quaternion) => eltern.clone().invert().multiply(kind);
  const zeit = Array.from({length:n+1},(_,i)=>i/60);
  const bilder = zeit.map((t,i)=>{
    const phase = i/zyklus-FIGUR.kimodo.lauf.mitteKim/24;
    const lies = (k: string, verzug = 0) => new Quaternion().fromArray(kanal.get(k+'.quaternion')!
      .evaluate(kreis((t-verzug*zyklus/60)/lauf.duration)*lauf.duration)).normalize();
    const lage = new Map<string,Quaternion>();
    const huefte = lies('pelvis');
    // Die Aufnahme hebt die Stützseite. Ihren seitlichen Ausschlag zur
    // Stützmitte hin zentrieren, die Unterschiede beider Takes erhalten.
    const kipp = Math.asin(x.clone().applyQuaternion(huefte).z)/GRAD;
    const becken = um(y,.5*(kipp-w.kippGrad*Math.cos(2*Math.PI*phase))).multiply(huefte);
    lage.set('pelvis',becken);
    const gier = (q: Quaternion) => {
      const quer = x.clone().applyQuaternion(q);
      return Math.atan2(quer.y,quer.x)/GRAD;
    };
    const vorlauf = gier(lies('pelvis',w.verzug[0]))-gier(huefte);
    becken.premultiply(um(z,vorlauf));
    const wirbel = ['spine_01','spine_02','spine_03'];
    const ausrichtung = (j: number) => {
      const basis = lies('pelvis',w.verzug[j]), q = basis.clone();
      for (let k=0;k<Math.min(j,wirbel.length);k++) q.multiply(lies(wirbel[k],w.verzug[j]));
      // Verwringung um die Hochachse relativ zum Becken desselben
      // Aufnahmebilds. Jeder höhere Wirbel liest etwas weiter zurück.
      const dreh = (gier(q)-gier(basis))*(w.verwindung-1);
      return um(z,dreh).multiply(um(x,w.vorGrad)).multiply(q);
    };
    let brust = becken;
    for (let j=1;j<=wirbel.length;j++) {
      const neu = ausrichtung(j);
      lage.set(wirbel[j-1],lokal(brust,neu));
      brust = neu;
    }
    // Der Hals nimmt den Zusatz zurück. halteBlick bekommt dieselbe
    // Kopfbewegung im Raum wie bei 4,2 m/s.
    const alt = huefte.clone();
    for (const k of wirbel) alt.multiply(lies(k));
    lage.set('neck_01',lokal(brust,alt.clone().multiply(lies('neck_01'))));
    const schulterguertel = ausrichtung(4);
    for (const [j,s] of ['l','r'].entries()) {
      const d = kreis(phase-j/2), seite = j ? -1 : 1;
      const oben = um(y,seite*w.beinAbGrad).multiply(um(x,-90-beinkurve(d,1)));
      const knie = um(x,180-beinkurve(d,2));
      lage.set('thigh_'+s,lokal(becken,oben));
      lage.set('calf_'+s,knie);
      lage.set('foot_'+s,lokal(oben.multiply(knie),um(x,180+beinkurve(d,3))));

      const schulter = schulterguertel.clone().multiply(lies('clavicle_'+s,w.verzug[4]));
      lage.set('clavicle_'+s,lokal(brust,schulter));
      // Oberarm und Unterarm in der Ebene der Beugung schwenken.
      // Die Drehung um die Längsachse der Knochen liefert Auf_Lauf.
      const a = alt.clone().multiply(lies('clavicle_'+s)).multiply(lies('upperarm_'+s));
      const b = a.clone().multiply(lies('lowerarm_'+s));
      const schwung = .5+.5*Math.sin(2*Math.PI*d);
      const winkel = MathUtils.lerp(...w.armGrad,schwung);
      const elle = MathUtils.lerp(...w.elleGrad,schwung);
      const richte = (q: Quaternion, grad: number, ab: number) => {
        const ziel = new Vector3(seite*Math.sin(ab*GRAD),-Math.sin(grad*GRAD),-Math.cos(grad*GRAD)).normalize();
        return new Quaternion().setFromUnitVectors(y.clone().applyQuaternion(q),ziel).multiply(q);
      };
      const arm = richte(a,winkel,w.armAbGrad), unter = richte(b,winkel+180-elle,-w.armAbGrad);
      lage.set('upperarm_'+s,lokal(schulter,arm));
      lage.set('lowerarm_'+s,lokal(arm,unter));
    }
    return lage;
  });
  const tracks = lauf.tracks.map(t=>{
    const k = t.name.split('.')[0];
    if (!bilder[0].has(k) || t.name==='pelvis.position') return t;
    return new QuaternionKeyframeTrack(t.name,zeit,bilder.flatMap(b=>b.get(k)!.toArray()));
  });
  return new AnimationClip('Kim_Sprint',lauf.duration,tracks);
}
