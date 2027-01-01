/** D1788: Licht am Wehr. Je Bild gemerkt und zurückgesetzt, sonst schaukelt es sich auf; ohne Wehrstimmung bleibt alles, wie es ist. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { baueWehrlicht, daempfeGischt, wehrwerte, WEHRLICHT } from '../src/world/wehrlicht.js';
import { SPIEGELHIMMEL } from '../src/world/regenlicht.js';
import { setzeWehrsonne, WEHRSONNE } from '../src/world/wehrstimmung.js';

const stand = (halb: THREE.HemisphereLight, nebel: THREE.Fog, fern: THREE.ShaderMaterial['uniforms']) =>
  [halb.intensity, ...halb.color.toArray(), ...halb.groundColor.toArray(), ...nebel.color.toArray(), ...fern.uFernDunst!.value.toArray(), ...fern.uFernUmfeld!.value.toArray(), ...SPIEGELHIMMEL.zenit.toArray(), ...SPIEGELHIMMEL.horizont.toArray()];
const szene = () => {
  SPIEGELHIMMEL.zenit.setRGB(.3, .3, .3); SPIEGELHIMMEL.horizont.setRGB(.2, .2, .2);
  return [new THREE.HemisphereLight(0x8899aa, 0x443322, .6), new THREE.Fog(0x667788, 10, 100), { uFernDunst: { value: new THREE.Color(.4, .4, .4) }, uFernUmfeld: { value: new THREE.Color(.2, .25, .3) } }] as const;
};

test('Volle Wehrstimmung am Tag: Halbkugel mal 2,4 mit weniger Grün, Dunst und Fernwald dunkler, gespiegelter Zenit heller; auch nach 500 Bildern, danach wie vorher', () => {
  const [halb, nebel, fern] = szene(), vorher = stand(halb, nebel, fern), licht = baueWehrlicht(), zenit = SPIEGELHIMMEL.zenit.r, horizont = SPIEGELHIMMEL.horizont.r;
  assert.equal(licht.setze(1, 30, halb, nebel, fern), WEHRLICHT.himmel);
  const einmal = stand(halb, nebel, fern), gruen = halb.color.g / halb.color.r / (vorher[2]! / vorher[1]!);
  assert.ok(Math.abs(halb.intensity - .6 * WEHRLICHT.halb) < 1e-9 && Math.abs(gruen - WEHRLICHT.gruen) < 1e-9, `${halb.intensity} ${gruen}`);
  assert.ok(Math.abs(nebel.color.r - vorher[7]! * WEHRLICHT.himmel) < 1e-9);
  assert.ok(Math.abs(SPIEGELHIMMEL.zenit.r - zenit * WEHRLICHT.glanz) < 1e-9 && Math.abs(SPIEGELHIMMEL.horizont.r - horizont * WEHRLICHT.himmel) < 1e-9);
  for (let i = 0; i < 500; i++) licht.setze(1, 30, halb, nebel, fern);
  assert.deepEqual(stand(halb, nebel, fern), einmal);
  licht.loese(); assert.deepEqual(stand(halb, nebel, fern), vorher);
  licht.setze(0, 5, halb, nebel, fern); assert.deepEqual(stand(halb, nebel, fern), vorher);
});

test('Tiefe Sonne: Halbkugel und Himmel steigen zwischen 20° und 6° weich auf 5,0 und 0,95', () => {
  assert.deepEqual(wehrwerte(30), { halb: WEHRLICHT.halb, himmel: WEHRLICHT.himmel });
  assert.deepEqual(wehrwerte(5), { halb: 5, himmel: .95 });
  assert.deepEqual(wehrwerte(-3), wehrwerte(6));
  const mitte = wehrwerte(13);
  assert.ok(Math.abs(mitte.halb - (WEHRLICHT.halb + 5) / 2) < 1e-9 && Math.abs(mitte.himmel - (.65 + .95) / 2) < 1e-9, JSON.stringify(mitte));
});

test('Der warme Spalt: zur Sonne hin, voll bis 6° Höhe, weg ab 14° und nach der Dämmerung', () => {
  for (const [hoehe, staerke] of [[5, 1], [6, 1], [14, 0], [30, 0], [-1.3, 1], [-7, 0]] as const) { setzeWehrsonne({ azimut: 270, hoehe }, .65); assert.ok(Math.abs(WEHRSONNE[2]! - staerke) < 1e-6, `${hoehe}: ${WEHRSONNE[2]}`); }
  setzeWehrsonne({ azimut: 90, hoehe: 5 }, .95); assert.ok(Math.abs(WEHRSONNE[3]! - .95) < 1e-6); assert.ok(Math.abs(WEHRSONNE[0]! - 1) < 1e-6 && Math.abs(WEHRSONNE[1]!) < 1e-6, 'Osten ist +x');
  const himmel = readFileSync('src/world/himmel.ts', 'utf8'), szenentext = readFileSync('src/scenes/RegionsSzene.tsx', 'utf8');
  assert.match(himmel, /dot\(normalize\(r\.xz \+ 1e-5\), wehrSonne\.xy\)/);
  assert.match(szenentext, /wehrlicht\?\.loese\(\);[\s\S]*regenlicht\.setze\([\s\S]*wehrlicht\.setze\(/);
});

test('Strahlen und Gischt: ohne wehrziel bleibt der Schattierer, wie er war; beide Materialien laufen durch die Dämpfung', () => {
  const bildpunkt = 'a\n#include <alphamap_fragment>\nb';
  assert.equal(daempfeGischt(bildpunkt), bildpunkt);
  for (const datei of ['src/scenes/Wehrbau.tsx', 'src/scenes/Wehrsturz.tsx']) assert.match(readFileSync(datei, 'utf8'), /s\.fragmentShader = daempfeGischt\(s\.fragmentShader\);/);
});
