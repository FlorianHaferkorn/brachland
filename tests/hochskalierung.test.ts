/** D721: Vorzeichen des Teilbildversatzes und Umlauf der Stellungen. Ein falsches Vorzeichen fällt im Standbild
 * nur als leichte Unschärfe auf, deshalb gegen die echte Projektion geprüft. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { haengeMipVersatzEin, HOCH_FRAGMENT, liesSkala, mipVersatz, versatzfolge, versetzeKamera } from '../src/world/hochskalierung.js';

const B = 1440, H = 900;
const k = new THREE.PerspectiveCamera(55, B / H, 0.2, 1000);
k.position.set(3, 5, 9); k.lookAt(0, 1, 0); k.updateMatrixWorld(true);
const pixel = (p: THREE.Vector3) => { const v = p.clone().project(k); return [(v.x * .5 + .5) * B, (v.y * .5 + .5) * H]; };
const punkte = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(-4, 2, -30), new THREE.Vector3(2, 0, 3)];
const mitte = [0, 0], zahl = versatzfolge(0.5);
for (let nr = 0; nr < zahl; nr++) for (const p of punkte) {
  k.clearViewOffset();
  const ohne = pixel(p), versatz = versetzeKamera(k, B, H, nr), mit = pixel(p);
  assert(Math.abs(ohne[0] - versatz[0] - mit[0]) < 1e-3 && Math.abs(ohne[1] - versatz[1] - mit[1]) < 1e-3, `Versatz ${nr} hat das falsche Vorzeichen`);
  assert(versatz.every(v => Math.abs(v) <= .5));
  if (p === punkte[0]) { mitte[0] += versatz[0] / zahl; mitte[1] += versatz[1] / zahl; }
}
assert(mitte.every(v => Math.abs(v) < .05), 'Ein Umlauf verschiebt das Bild');

// Bei halber Kantenlänge muss jedes der vier Ausgabepixel eines kleinen Pixels eigene Proben bekommen.
const viertel = [0, 0, 0, 0];
for (let nr = 0; nr < zahl; nr++) { const [x, y] = versetzeKamera(k, B, H, nr); viertel[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)]++; }
assert(Math.min(...viertel) >= zahl / 8, 'Teilbildstellungen ungleich verteilt: ' + viertel);

assert.equal(liesSkala(null, 1), 1);
assert.equal(liesSkala('0.5', 1), .5);
assert.equal(liesSkala('0', 1), 1);
assert.equal(liesSkala('quatsch', .6), .6);
assert.equal(mipVersatz(.5), -1);
assert.equal(mipVersatz(1), 0);
const vorher = THREE.ShaderChunk.common;
haengeMipVersatzEin(0);
assert.equal(THREE.ShaderChunk.common, vorher, 'Ohne Skala bleiben die Programme unverändert');
haengeMipVersatzEin(-.737);
assert(THREE.ShaderChunk.common.includes('texture( karte, ort, -0.737 )') && THREE.ShaderChunk.common.endsWith(vorher));
assert(!/__\w+__/.test(HOCH_FRAGMENT('', '')));
console.log('Hochskalierung: Versatz, Umlauf und Schalter stimmen.');
