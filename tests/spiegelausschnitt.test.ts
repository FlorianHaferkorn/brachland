import assert from 'node:assert/strict';
import { Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { SpiegelAusschnitt } from '../src/world/spiegelbild.js';

const breite = 960, hoehe = 540;
const ausschnitt = new SpiegelAusschnitt();
const voll = [0, 0, breite, hoehe];

function blick(augenhoehe: number, neigung: number) {
  const kamera = new PerspectiveCamera(60, breite / hoehe, .2, 100);
  kamera.rotation.x = neigung * Math.PI / 180;
  kamera.position.y = augenhoehe;
  kamera.updateMatrixWorld();
  return kamera;
}

function bereich(kamera: PerspectiveCamera) {
  // Die Spiegelebene ist y = 0. Einen Weltpunkt daran spiegeln und mit der
  // ursprünglichen Kamera projizieren; im Spiegelbild kehrt sich die x-Achse um.
  const matrix = new Matrix4().set(-.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
    .multiply(kamera.projectionMatrix).multiply(kamera.matrixWorldInverse)
    .multiply(new Matrix4().makeScale(1,-1,1));
  const fenster = new Vector4();
  ausschnitt.berechne(kamera, matrix, 0, breite, hoehe, fenster);
  return { matrix, fenster };
}

// Die ganze Wasserschicht liegt beim Blick nach oben außerhalb der Sicht.
assert.deepEqual(bereich(blick(4, 65)).fenster.toArray(), [0,0,0,0]);
// Direkt über Wasser können sichtbare Empfänger hinter die Spiegel-Nahgrenze ragen.
assert.deepEqual(bereich(blick(.1, -64)).fenster.toArray(), voll);

const waagerecht = blick(4, 0);
const { matrix, fenster } = bereich(waagerecht);
assert.ok(fenster.w > 0 && fenster.w < hoehe * .6, 'Der Blick entlang des Ufers zählt als Teilsicht.');
function pruefeFilter(punkt: Vector3, m: Matrix4, f: Vector4) {
  const uv = new Vector4(punkt.x, punkt.y, punkt.z, 1).applyMatrix4(m);
  for (const wellenversatz of [-.03, .03]) {
    const y = (uv.y / uv.w + wellenversatz) * hoehe - .5;
    const unteresTexel = Math.max(0, Math.min(hoehe - 1, Math.floor(y)));
    const oberesTexel = Math.max(0, Math.min(hoehe - 1, Math.ceil(y)));
    assert.ok(f.y <= unteresTexel && oberesTexel < f.y + f.w, 'Wellenversatz und beide bilinearen Texel müssen im Spiegel liegen.');
  }
}
pruefeFilter(new Vector3(0, -.599, -99.9), matrix, fenster);

// Knapp am unteren Bildrand: ohne Jitter liegt sogar die unterste Fernecke
// über Wasser. Der Halton-Versatz kann trotzdem einen Wasserpunkt ins Bild holen.
const streifend = blick(0, 29);
streifend.position.y = .62 - new Vector3(0,-1,1).unproject(streifend).y;
streifend.updateMatrixWorld();
const rand = bereich(streifend);
assert.ok(new Vector3(0,-1,1).unproject(streifend).y > .601);
streifend.setViewOffset(breite, hoehe, 0, .49, breite, hoehe);
const randprobe = new Vector3(0,-.9999,.99999).unproject(streifend);
assert.ok(Math.abs(randprobe.y) < .6, 'Die versetzte Kamera muss in der Wasserschicht landen.');
pruefeFilter(randprobe, rand.matrix, rand.fenster);
console.log('Spiegelfenster: Nahgrenze, leere Sicht, Teilsicht und Filter am versetzten Bildrand geprüft.');
