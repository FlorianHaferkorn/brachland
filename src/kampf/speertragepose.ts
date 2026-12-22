import { Box3, MathUtils, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';

/** Tragepunkt am oberen Rücken. Die Speerspitze zeigt entlang −Y des Modells. */
export const SPEERTRAGE = {
  dir: [-0.60, 0.80, 0],
  mitte: [0, 1.30, 0.29],
  auf: 0.44,
} as const;

type Bodenhoehe = (x: number, z: number) => number;
const ACHSE = new Vector3(0, -1, 0);
const QUER = new Vector3(-0.995, 0.10, 0).normalize();
const LOT = new Vector3(0, 1, 0);
const RAND = 0.012;

/** Die Eckpunkte umfassen auch Metallblatt, Schuh und querstehenden Knebel. */
function speerkontur(speer: Object3D): Vector3[] {
  speer.updateWorldMatrix(true, true);
  const invers = new Matrix4().copy(speer.matrixWorld).invert();
  const rahmen = new Box3();
  const punkte: Vector3[] = [];
  speer.traverse(o => {
    if (!(o instanceof Mesh)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    rahmen.copy(o.geometry.boundingBox);
    const lokal = new Matrix4().multiplyMatrices(invers, o.matrixWorld);
    for (const x of [rahmen.min.x, rahmen.max.x])
      for (const y of [rahmen.min.y, rahmen.max.y])
        for (const z of [rahmen.min.z, rahmen.max.z])
          punkte.push(new Vector3(x, y, z).applyMatrix4(lokal));
  });
  return punkte;
}

/** Der Tragepunkt bleibt an der Brust. Nur die Rollansicht stützt sich auf dem Speer ab. */
export function bindeSpeertragepose(speer: Object3D, figur: Object3D) {
  const brust = speer.parent;
  if (!brust) throw new Error('Der Speer braucht einen Trageknochen.');
  const ruhe = speer.quaternion.clone();
  const quer = brust.getWorldQuaternion(new Quaternion()).invert()
    .multiply(figur.getWorldQuaternion(new Quaternion()))
    .multiply(new Quaternion().setFromUnitVectors(ACHSE, QUER));
  const anker = new Vector3(0, -SPEERTRAGE.auf, 0).multiply(speer.scale);
  const tragepunkt = anker.clone().applyQuaternion(ruhe).add(speer.position);

  const weltTragepunkt = new Vector3(), bodenPunkt = new Vector3(), drehpunkt = new Vector3();
  const n = new Vector3(), achse = new Vector3(), tangent = new Vector3(), punkt = new Vector3();
  const drehachse = new Vector3(), vorn = new Vector3();
  const weltDrehung = new Quaternion(), elternDrehung = new Quaternion(), korrigiere = new Quaternion();
  const kinder: Object3D[] = [];
  let umriss: Vector3[] = [];
  let zuletzt = 0;

  const abstand = () => umriss.reduce((min, ecke) => Math.min(min,
    punkt.copy(ecke).applyMatrix4(speer.matrixWorld).sub(bodenPunkt).dot(n)), Infinity);

  function stelle(anteil: number) {
    const gewicht = MathUtils.smoothstep(anteil, 0.10 / 0.75, 0.23 / 0.75)
      * (1 - MathUtils.smoothstep(anteil, 0.44 / 0.75, 0.55 / 0.75));
    if (gewicht === zuletzt) return;
    zuletzt = gewicht;
    speer.quaternion.copy(ruhe).slerp(quer, gewicht);
    speer.position.copy(anker).applyQuaternion(speer.quaternion).negate().add(tragepunkt);
  }

  /** `ansicht` ist die in diesem Bild noch unverschobene visuelle Gruppe der Figur. */
  const stuetze = (ansicht: Object3D, boden: Bodenhoehe, anteil: number): number => {
    const eltern = ansicht.parent;
    if (!eltern || anteil <= 0) return 0;
    speer.updateWorldMatrix(true, false);
    if (kinder.length !== speer.children.length || kinder.some((o, i) => o !== speer.children[i])) {
      kinder.length = 0;
      kinder.push(...speer.children);
      umriss = speerkontur(speer);
    }
    brust.localToWorld(weltTragepunkt.copy(tragepunkt));
    const { x, z } = weltTragepunkt;
    const h = 0.45;
    const y = boden(x, z), x0 = boden(x - h, z), x1 = boden(x + h, z), z0 = boden(x, z - h), z1 = boden(x, z + h);
    if (![y, x0, x1, z0, z1].every(Number.isFinite)) return 0;
    bodenPunkt.set(x, y, z);
    n.set(x0 - x1, 2 * h, z0 - z1).normalize();
    const rolle = MathUtils.smoothstep(anteil, 0, 0.16) * (1 - MathUtils.smoothstep(anteil, 0.64, 0.90));
    // Erst nach dem Abdruck neigen. Der zweite Fußkontakt übernimmt die
    // Neigung wieder, bevor die Laufzeit in den Gang zurückkehrt.
    const hang = MathUtils.smoothstep(anteil, 0.205, 0.32) * (1 - MathUtils.smoothstep(anteil, 0.49, 0.55));
    eltern.getWorldQuaternion(elternDrehung).invert();
    if (hang > 0) {
      // Während Schulter und Rücken tragen, rollt der Körper mit der Böschung.
      // Einstieg und Aufstehen behalten die Fusslage des Landclips.
      korrigiere.setFromUnitVectors(LOT, n);
      weltDrehung.copy(elternDrehung).invert();
      korrigiere.premultiply(elternDrehung).multiply(weltDrehung);
      ansicht.quaternion.identity().slerp(korrigiere, hang);
      speer.updateWorldMatrix(true, false);
      brust.localToWorld(weltTragepunkt.copy(tragepunkt));
    }
    const frei = abstand();
    const faktor = (1 - MathUtils.smoothstep(frei, RAND, 0.18)) * rolle;
    if (faktor <= 0) return 0;

    speer.getWorldQuaternion(weltDrehung);
    achse.copy(ACHSE).applyQuaternion(weltDrehung);
    tangent.copy(achse).addScaledVector(n, -achse.dot(n));
    const tangenteSichtbar = MathUtils.smoothstep(tangent.lengthSq(), 0.02, 0.10);
    if (tangenteSichtbar > 0) {
      tangent.normalize();
      // Die Figur kippt mit dem fest angeschnallten Speer um ihre Schulter.
      const winkel = Math.min(0.44, achse.angleTo(tangent)) * faktor * tangenteSichtbar;
      drehachse.crossVectors(achse, tangent).normalize().applyQuaternion(elternDrehung);
      korrigiere.setFromAxisAngle(drehachse, winkel);
      drehpunkt.copy(weltTragepunkt);
      eltern.worldToLocal(drehpunkt);
      ansicht.quaternion.premultiply(korrigiere);
      ansicht.position.copy(drehpunkt).applyQuaternion(korrigiere).negate().add(drehpunkt);
      speer.updateWorldMatrix(true, false);
    }

    // Liegt die Schulter schon am Boden, trägt der starre Schaft einen Teil der Rolle.
    const hub = Math.max(0, RAND - abstand()) * rolle;
    vorn.copy(LOT).applyQuaternion(elternDrehung);
    ansicht.position.addScaledVector(vorn, hub / n.y);
    return hub / n.y;
  };

  return { stelle, stuetze };
}
