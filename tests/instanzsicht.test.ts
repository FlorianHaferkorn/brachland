/** D736: Gekürzte Bündel zeigen genau die Pflanzen, die im Bild stehen. */
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Color, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { pruefeFeld, sichteInstanzen } from '../src/world/instanzsicht.js';

const N = 400, netz = new InstancedMesh(new BoxGeometry(.5, .5, .5), new MeshBasicMaterial(), N + 20), m = new Matrix4(), orte: Vector3[] = [];
for (let i = 0; i < N; i++) {
  const a = i * 2.399, r = 2 + 40 * Math.sqrt(i / N), ort = new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  orte.push(ort); netz.setMatrixAt(i, m.makeTranslation(ort)); netz.setColorAt(i, new Color(i, 0, 0));
}
netz.count = N; netz.frustumCulled = false;
const vorher = netz.instanceMatrix.array.slice(), loese = sichteInstanzen(netz);
const kamera = new PerspectiveCamera(50, 1.6, .1, 500), sicht = (grad: number) => {
  kamera.rotation.set(0, grad * Math.PI / 180, 0); kamera.position.y = 1.6; kamera.updateMatrixWorld(true);
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
};
let packungen = 0, zuletzt = netz.instanceMatrix.version;
for (let grad = 0; grad < 360; grad += 1) {
  const f = sicht(grad);
  assert.equal(netz.intersectsFrustum(f), true);
  if (netz.instanceMatrix.version !== zuletzt) { packungen++; zuletzt = netz.instanceMatrix.version; }
  const da = new Set<number>();
  for (let i = 0; i < netz.count; i++) {
    const nummer = netz.instanceColor!.getX(i); da.add(nummer); netz.getMatrixAt(i, m);
    assert.ok(new Vector3().setFromMatrixPosition(m).distanceTo(orte[nummer]) < 1e-4, 'Ort und Farbe bleiben zusammen');
  }
  orte.forEach((o, i) => { if (f.intersectsSphere(new Sphere(o, .45))) assert.ok(da.has(i), `Pflanze ${i} fehlt bei ${grad}°`); });
  assert.ok(netz.count < N * .75, 'der Rest bleibt weg');
}
assert.ok(packungen < 120, `kleine Drehungen brauchen selten einen neuen Puffer (${packungen})`);
// Spiegel und Hauptbild wechseln sich ab: Nach dem ersten Paar bleibt der Puffer liegen.
const eins = sicht(10), zwei = sicht(200);
for (let i = 0; i < 4; i++) { netz.intersectsFrustum(eins); netz.intersectsFrustum(zwei); }
zuletzt = netz.instanceMatrix.version;
for (let i = 0; i < 200; i++) { netz.intersectsFrustum(eins); netz.intersectsFrustum(zwei); }
assert.ok(netz.instanceMatrix.version - zuletzt <= 1, 'zwei Kameras packen nicht abwechselnd um');
kamera.position.set(0, 500, 0); kamera.rotation.set(Math.PI / 2, 0, 0); kamera.updateMatrixWorld(true);
assert.equal(netz.intersectsFrustum(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))), false, 'nichts im Bild');
loese();
assert.equal(netz.count, N); assert.equal(netz.frustumCulled, false); assert.deepEqual(netz.instanceMatrix.array, vorher);
assert.ok(!Object.hasOwn(netz, 'intersectsFrustum'), 'danach gilt der alte Stand');

// D737: Feld mit verschobener, gedrehter Gruppe; Vergleich gegen die Prüfung jeder einzelnen Pflanze.
const gruppe = new Group(), feld = new InstancedMesh(new BoxGeometry(.3, .8, .3), new MeshBasicMaterial(), 12);
gruppe.position.set(30, 2, -12); gruppe.rotation.y = .7; gruppe.add(feld);
for (let i = 0; i < 12; i++) feld.setMatrixAt(i, m.makeScale(1.5, 1.5, 1.5).setPosition((i * 5.3) % 12, 0, (i * 7.7) % 12));
feld.computeBoundingSphere(); pruefeFeld(feld); gruppe.updateMatrixWorld(true);
let grob = 0, fein = 0;
for (let i = 0; i < 720; i++) {
  kamera.position.set(30 + 14 * Math.sin(i), 3, -12 + 14 * Math.cos(i * 1.7)); kamera.rotation.set(-.2, i * .5 * Math.PI / 180, 0); kamera.updateMatrixWorld(true);
  const f = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
  feld.count = i % 3 ? 12 : 4;
  let eine = false;
  for (let k = 0; k < feld.count; k++) { feld.getMatrixAt(k, m); if (f.intersectsBox(new Box3(new Vector3(-.15, -.4, -.15), new Vector3(.15, .4, .15)).applyMatrix4(m.premultiply(feld.matrixWorld)))) eine = true; }
  const zeigt = feld.intersectsFrustum(f);
  if (eine) assert.ok(zeigt, 'sichtbare Pflanze fehlt');
  if (f.intersectsObject(feld)) grob++; if (zeigt) fein++;
}
assert.ok(fein < grob, 'leere Felder fallen weg');
console.log('instanzsicht: ok,', packungen, 'Packungen je Umdrehung');
