/**
 * D1054: Die Clips aus Bau06 kommen aus einer Zielpunktrechnung in Blender. Steht ein Vorderlauf fast gestreckt, wechselte dort die
 * Beugeseite: Der Oberarm drehte von einem Schlüsselbild zum nächsten bis 140°, das Fell verwand sich. Hier bleibt der Ellbogen in
 * jedem Schlüsselbild hinten. Ort und Drehung der Pfote bleiben. Die Hinterläufe haben den Fehler nicht und bleiben, wie sie sind.
 */
import { AnimationMixer, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, type AnimationClip, type Object3D } from 'three';

/** Schulter, Ellbogen, Pfote. */
export interface Vorderlauf { oben: Object3D; unten: Object3D; zeh: Object3D }

const A = new Vector3(), B = new Vector3(), C = new Vector3(), d = new Vector3(), pol = new Vector3(), n = new Vector3(), quer = new Vector3(), hilf = new Vector3();
const M = new Matrix4(), qo = new Quaternion(), qu = new Quaternion(), qz = new Quaternion(), qe = new Quaternion(), q = new Quaternion();
/** Achsenkreuz aus Knochenrichtung und Beugeachse. */
const kreuz = (richtung: Vector3, achse: Vector3, ziel: Quaternion) => { quer.crossVectors(achse, richtung).normalize(); hilf.crossVectors(richtung, quer).normalize(); return ziel.setFromRotationMatrix(M.makeBasis(richtung, quer, hilf)); };

/** Gibt den Clip mit geordneten Läufen zurück. `modell` steht danach wieder in der Ruhelage. */
export function ordneVorderlaeufe(modell: Object3D, clip: AnimationClip, laeufe: readonly Vorderlauf[], rumpf: Object3D, vorne: Vector3): AnimationClip {
  const knoten: [Object3D, Vector3, Quaternion, Vector3][] = []; modell.traverse(o => { knoten.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  modell.updateMatrixWorld(true);
  const rumpfRuhe = rumpf.getWorldQuaternion(new Quaternion()).invert();
  const ruhe = laeufe.map(l => {
    l.oben.getWorldPosition(A); l.unten.getWorldPosition(B); l.zeh.getWorldPosition(C); d.copy(C).sub(A).normalize();
    pol.copy(vorne).negate(); pol.addScaledVector(d, -pol.dot(d)).normalize(); n.crossVectors(d, pol).normalize();
    const u = B.clone().sub(A), w = C.clone().sub(B);
    // Drehung des Knochens gegen sein Achsenkreuz: Sie gilt in jeder Haltung, damit rollt nichts mehr.
    const o = kreuz(u.normalize(), n, new Quaternion()).invert().multiply(l.oben.getWorldQuaternion(q)), t = kreuz(w.normalize(), n, new Quaternion()).invert().multiply(l.unten.getWorldQuaternion(q));
    return { o, t };
  });
  const mischer = new AnimationMixer(modell), a = mischer.clipAction(clip).play(), neu = clip.clone(), blick = new Vector3();
  laeufe.forEach((l, i) => {
    const spur = neu.tracks.find(t => t.name === l.oben.name + '.quaternion'); if (!spur) return;
    const zeiten = Array.from(spur.times), werte: [number[], number[], number[]] = [[], [], []], r = ruhe[i];
    for (const t of zeiten) {
      a.time = Math.min(t, clip.duration - 1e-5); mischer.update(0); modell.updateMatrixWorld(true);
      l.oben.getWorldPosition(A); l.unten.getWorldPosition(B); l.zeh.getWorldPosition(C); l.zeh.getWorldQuaternion(qz);
      const lu = A.distanceTo(B), lw = B.distanceTo(C);   // Der Mittelfuss dazwischen dreht sich im Clip leicht mit, die Länge gilt deshalb je Schlüsselbild.
      blick.copy(vorne).applyQuaternion(q.copy(rumpfRuhe)).applyQuaternion(rumpf.getWorldQuaternion(qe));
      const weit = A.distanceTo(C); d.copy(C).sub(A).normalize();
      pol.copy(blick).negate(); pol.addScaledVector(d, -pol.dot(d)).normalize(); n.crossVectors(d, pol).normalize();
      const x = (lu ** 2 - lw ** 2 + weit ** 2) / (2 * weit); B.copy(A).addScaledVector(d, x).addScaledVector(pol, Math.sqrt(Math.max(0, lu ** 2 - x * x)));
      kreuz(pol.copy(B).sub(A).normalize(), n, qo).multiply(r.o); kreuz(pol.copy(C).sub(B).normalize(), n, qu).multiply(r.t);
      l.oben.quaternion.copy(l.oben.parent!.getWorldQuaternion(qe).invert().multiply(qo)); l.oben.updateMatrixWorld(true);
      l.unten.quaternion.copy(l.unten.parent!.getWorldQuaternion(qe).invert().multiply(qu)); l.unten.updateMatrixWorld(true);
      // Rest aus der Drehung des Mittelfusses: Der Unterarm zeigt genau auf den Ort der Pfote im Clip.
      l.zeh.getWorldPosition(pol).sub(B).normalize(); qu.premultiply(q.setFromUnitVectors(pol, hilf.copy(C).sub(B).normalize()));
      l.unten.quaternion.copy(l.unten.parent!.getWorldQuaternion(qe).invert().multiply(qu)); l.unten.updateMatrixWorld(true);
      l.zeh.quaternion.copy(l.zeh.parent!.getWorldQuaternion(qe).invert().multiply(qz));
      [l.oben, l.unten, l.zeh].forEach((o, k) => o.quaternion.toArray(werte[k], werte[k].length));
      // Der Mischer schreibt nur, was sich ändert: Bis zum nächsten Schlüssel muss wieder die Haltung des Clips stehen.
      for (const [o, p, dr, s] of knoten) { o.position.copy(p); o.quaternion.copy(dr); o.scale.copy(s); } mischer.stopAllAction(); a.reset().play();
    }
    [l.oben, l.unten, l.zeh].forEach((o, k) => { const name = o.name + '.quaternion'; neu.tracks = neu.tracks.filter(t => t.name !== name); neu.tracks.push(new QuaternionKeyframeTrack(name, zeiten, werte[k])); });
  });
  mischer.stopAllAction(); mischer.uncacheRoot(modell);
  for (const [o, p, dr, s] of knoten) { o.position.copy(p); o.quaternion.copy(dr); o.scale.copy(s); } modell.updateMatrixWorld(true);
  return neu;
}
