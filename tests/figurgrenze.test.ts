/** D735: Hüllkugel und Ruhe für Figuren außerhalb des Bildes. */
import assert from 'node:assert/strict';
import { BoxGeometry, Frustum, Group, Matrix4, Mesh, PerspectiveCamera, type Sphere, Vector3 } from 'three';
import { begrenzeFigur } from '../src/world/figurgrenze.js';

const welt = new Group(), figur = new Group(), teil: Mesh & { boundingSphere?: Sphere } = new Mesh(new BoxGeometry(1, 1, 1));
welt.position.set(100, 5, -40); welt.rotation.y = 1.1;
// Meshopt legt Körperteile in eigene, verkleinerte Zahlenbereiche.
teil.scale.setScalar(.01); teil.position.set(.2, 1.4, 0); teil.frustumCulled = false;
welt.add(figur); figur.add(teil);
const grenze = begrenzeFigur(figur, new Vector3(0, 1, 0), 2.4);
welt.updateMatrixWorld(true);

const kugel = teil.boundingSphere!.clone().applyMatrix4(teil.matrixWorld);
assert.ok(kugel.center.distanceTo(new Vector3(100, 6, -40)) < 1e-6, 'Mitte liegt einen Meter über den Füßen');
assert.ok(Math.abs(kugel.radius - 2.4) < 1e-6, 'Radius gilt in Metern der Welt');

const sieht = (von: Vector3, nach: Vector3) => {
  const k = new PerspectiveCamera(50, 1.6, .1, 2000); k.position.copy(von); k.lookAt(nach); k.updateMatrixWorld(true);
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse)).intersectsObject(teil);
};
assert.equal(sieht(new Vector3(100, 6, 0), new Vector3(100, 6, -40)), true, 'im Bild wird gezeichnet');
assert.equal(sieht(new Vector3(100, 6, 0), new Vector3(100, 6, 40)), false, 'hinter der Kamera nicht');

grenze.ruhe(true); welt.position.x = 200; welt.updateMatrixWorld(true);
assert.ok(Math.abs(teil.matrixWorld.elements[12] - 200) > 50, 'ruhend bleiben die Lagen stehen');
grenze.ruhe(false); welt.updateMatrixWorld(true);
assert.ok(Math.abs(teil.matrixWorld.elements[12] - 200) < 1, 'wach folgen sie wieder');

grenze.loese();
assert.equal(teil.frustumCulled, false); assert.equal('boundingSphere' in teil, false, 'danach gilt der alte Stand');
console.log('figurgrenze: ok');
