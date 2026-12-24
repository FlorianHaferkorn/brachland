/** D1087: Rückstrahlung folgt der Sonnenbahn und lässt das Feld des Zielbilds in Ruhe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { Rueckstrahlung } from '../src/world/ruecklicht.js';
import { himmelslicht } from '../src/world/sonnenlauf.js';

const r = (zeit: number) => new THREE.Vector3(...himmelslicht(zeit).stand).normalize();
const grund = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1), zielsonne = new THREE.Vector3(-.25, .24, .94).normalize();
function felder(...paare: [number, number][]) {
  const kopf = new Float32Array([1087, 1, 1, 1, paare.length, ...paare.flatMap(([z]) => r(z).toArray())]);
  return Uint8Array.from([...new Uint8Array(kopf.buffer), ...paare.flatMap(([, w]) => [w, w, w])]).buffer;
}

test('Zwischen zwei Stützzeiten wird gemischt, auf der Stützzeit gilt sie selbst', () => {
  const f = new Rueckstrahlung(felder([.39, 40], [.45, 200]), grund, zielsonne);
  f.stelle(r(.39));
  assert.equal(f.karte.value.image.data![0], 40);
  assert.ok(f.sonne.value.dot(r(.39)) > .9999, 'Shader blendet das Feld nicht mehr aus');
  f.stelle(r(.42));
  const mitte = f.karte.value.image.data![0];
  assert.ok(mitte > 100 && mitte < 140, String(mitte));
  f.stelle(r(.45));
  assert.equal(f.karte.value.image.data![0], 200);
});

test('Abseits der Sonnenbahn bleibt das Feld der Messstimmung', () => {
  const f = new Rueckstrahlung(felder([.39, 40], [.45, 200]), grund, zielsonne);
  f.stelle(zielsonne);
  assert.equal(f.karte.value, grund);
  assert.equal(f.sonne.value, zielsonne);
});

test('Kaputte Datei fällt auf', () => assert.throws(() => new Rueckstrahlung(new ArrayBuffer(64), grund, zielsonne)));

test('Die Felder der Felsmulde liegen dicht genug auf der Bahn von Sonnenaufgang bis Sonnenuntergang', () => {
  const daten = Uint8Array.from(readFileSync('public/bauten-ziel/felsmulde-rueckstrahl.bin')).buffer;
  const f = new Rueckstrahlung(daten, grund, zielsonne);
  for (let zeit = .30; zeit <= .77; zeit += .01) {
    f.stelle(r(zeit));
    assert.notEqual(f.karte.value, grund, `keine Rückstrahlung um ${(zeit * 24).toFixed(1)} Uhr`);
  }
});
