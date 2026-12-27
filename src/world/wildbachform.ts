/** D1636. Szene und Trittnetz benutzen dieselben geschlossenen Körper. */
import * as THREE from 'three';
import type { uferlagen } from './wildbachufer.js';
import { steinform } from './lesesteine.js';

/** Kleine Steine bekommen das leichte Geschiebe aus D569, auch für den Tritt.
 * Die drei größeren Varianten teilen die Findlingskarte. */
export function felsart(breite: number, i: number) {
  return breite < .43 ? 3 : i % 3;
}
export function wildbachgeschiebe() {
  const form = steinform(0);
  form.computeBoundingBox();
  const box = form.boundingBox!, mass = box.getSize(new THREE.Vector3());
  return form.translate(0,-box.max.y,0).scale(1/mass.x, 1/mass.y, 1/mass.z);
}

/** Die drei Findlinge teilen den Textursatz fels-moos-2 (D230).
 * Die Hüllbox wird in die gesetzten Blockmaße eingepasst. Das Lot
 * durch die Mitte bleibt für die Trittprobe im Stein. */
export function wildbachfels(quelle: THREE.BufferGeometry) {
  const form = quelle.clone();
  form.computeBoundingBox();
  const box = form.boundingBox!, mitte = box.getCenter(new THREE.Vector3()), mass = box.getSize(new THREE.Vector3());
  return form.translate(-mitte.x, -box.max.y, -mitte.z).scale(1/mass.x, 1/mass.y, 1/mass.z);
}

/** Bruchstamm aus D1367. Der Scan liegt entlang X. Sein gegabeltes Ende
 * versetzt die Mitte der Hüllbox weit neben das Mark. Die Astansätze und
 * beide Auflager müssen aber im Schaft sitzen. Nur die Kopie ausrichten. */
export function wildbachstamm(quelle: THREE.BufferGeometry) {
  const form = quelle.clone();
  const p = form.getAttribute('position'), n = form.getAttribute('normal');
  // Mark in (Y,Z) aus Querschnitten von totholz_bruchstamm.glb in m,
  // X von −2 bis +2 alle 0,4 m. Ein Teil der Krümmung bleibt erhalten.
  const mark = new THREE.CatmullRomCurve3([
    [.19, .37], [.10, .24], [.12, .04], [.21, -.13], [.31, -.07], [.34, .03],
    [.31, .08], [.26, .12], [.23, .11], [.21, .14], [.12, .15],
  ].map(([y, z], i) => new THREE.Vector3(i * .4 - 2, y, z)), false, 'catmullrom');
  // Setzung am Scan: feste Auflager knapp hinter den aufgerissenen Enden
  // bei X = −1,55 und 1,85 m, Schaftradius 0,18 m.
  const laenge = 3.4, radius = .18;
  const mitte = new THREE.Vector3(), richtung = new THREE.Vector3(), normale = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = THREE.MathUtils.clamp((x + 2) / 4, 0, 1);
    mark.getPoint(t, mitte);
    mark.getTangent(t, richtung);
    const y = p.getY(i) - (.8 * mitte.y + .2 * .22);
    const z = p.getZ(i) - (.8 * mitte.z + .2 * .08);
    p.setXYZ(i, -y / radius, (x - .15) / laenge, z / radius);
    // Invers transponierte Scherung und Skalierung erhalten die geglätteten
    // Scan-Normalen auch an den Nähten der Rindenkarte.
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const schub = .8 * (ny * richtung.y + nz * richtung.z) / richtung.x;
    normale.set(-radius * ny, laenge * (nx + schub), radius * nz).normalize();
    n.setXYZ(i, normale.x, normale.y, normale.z);
  }
  form.computeBoundingBox();
  form.computeBoundingSphere();
  return form;
}

/** Aststümpfe und Wurzeln. Der leichte Bogen endet wieder auf der
 * Verbindungslinie, beide Auflager bleiben am gesetzten Ort. */
export function bruchholz() {
  const form = new THREE.CylinderGeometry(.43, 1, 1, 10, 7);
  const p = form.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const winkel = Math.atan2(x, z);
    const r = 1 + .072 * Math.sin(5 * winkel + y) + .043 * Math.sin(18 * y + winkel);
    const bogen = 1 - 4*y*y;
    p.setXYZ(i, x * r + .71*bogen, y, z * r + .29*bogen*Math.sin(8*y));
  }
  form.computeVertexNormals();
  return form;
}

/** Fuß des Farnscans in m relativ zur Mitte der Hüllbox. */
export function wildbachfarn(quelle: THREE.BufferGeometry) {
  return quelle.clone().translate(-.044, 0, .055);
}

/** Die Nessel hat drei Stängel, der Seggenhorst mehrere Blattfächer.
 * Nach Neigung und Skalierung jeden Ansatz mindestens 8 mm einbetten.
 * Nur beim Aufbau, ohne spätere Bodenabfragen im Wind. */
export function verankereUferpflanzen(netz: THREE.InstancedMesh, liste: ReturnType<typeof uferlagen>['farn'],
  wurzelBis: number, boden: (x: number, z: number) => number) {
  const punkte = netz.geometry.getAttribute('position'), fuesse: THREE.Vector3[] = [];
  const o = new THREE.Object3D(), ort = new THREE.Vector3(), achse = new THREE.Vector3();
  const dreh = new THREE.Quaternion(), oben = new THREE.Vector3(0,1,0);
  for (let j = 0; j < punkte.count; j++) {
    if (punkte.getY(j) <= wurzelBis) fuesse.push(new THREE.Vector3().fromBufferAttribute(punkte,j));
  }
  liste.forEach((f, i) => {
    o.position.set(f.x, f.y, f.z);
    o.quaternion.setFromAxisAngle(achse.set(f.nz,0,-f.nx),f.neigung)
      .multiply(dreh.setFromAxisAngle(oben,f.dreh));
    o.scale.setScalar(f.mass);
    o.updateMatrix();
    let senke = 0;
    for (const fuss of fuesse) {
      ort.copy(fuss).applyMatrix4(o.matrix);
      senke = Math.max(senke, ort.y - boden(ort.x,ort.z) + .008);
    }
    o.matrix.elements[13] -= senke;
    netz.setMatrixAt(i, o.matrix);
  });
}
