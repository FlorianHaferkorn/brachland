/** D1788: Licht am Wehr. Je Bild gemerkt und zurückgesetzt, sonst schaukelt es sich auf; ohne Wehrstimmung bleibt alles, wie es ist. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { baueWehrlicht, daempfeGischt, wehrwerte, WEHRLICHT } from '../src/world/wehrlicht.js';
import { SPIEGELHIMMEL } from '../src/world/regenlicht.js';
import { setzeWehrsonne, setzeWehrstimmung, STIMMUNGSORT, WEHRSONNE, WEHRSTIMMUNG } from '../src/world/wehrstimmung.js';
import { sonnenbahn } from '../src/world/sonnenlauf.js';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';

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
  // Blau nur im Licht von oben, nicht im Bodenlicht, und bei tiefer Sonne gleich.
  const blau = () => [halb.color.b / halb.color.r / (vorher[3]! / vorher[1]!), halb.groundColor.b / halb.groundColor.r / (vorher[6]! / vorher[4]!)];
  for (const grad of [30, 3]) { licht.setze(1, grad, halb, nebel, fern); const [oben, unten] = blau(); assert.ok(Math.abs(oben! - WEHRLICHT.blau) < 1e-9 && Math.abs(unten! - 1) < 1e-9, `${grad}°: ${oben} ${unten}`); }
  licht.setze(1, 30, halb, nebel, fern);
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

test('Von 06:00 bis 14:24 springt kein Faktor: je Spielsekunde halb und himmel höchstens 1,5 %, der Spalt höchstens 7 Punkte', () => {
  let vorher: number[] | undefined; const groesste = [0, 0, 0];
  for (let s = .25 * TAG_SEKUNDEN; s <= .60 * TAG_SEKUNDEN; s++) {
    const bahn = sonnenbahn(s / TAG_SEKUNDEN), { halb, himmel } = wehrwerte(bahn.hoehe); setzeWehrsonne(bahn, himmel);
    const jetzt = [halb, himmel, WEHRSONNE[2]!];
    if (vorher) jetzt.forEach((v, i) => { groesste[i] = Math.max(groesste[i]!, i === 2 ? Math.abs(v - vorher![i]!) : Math.abs(v / vorher![i]! - 1)); });
    vorher = jetzt;
  }
  assert.ok(groesste[0]! > 0 && groesste[0]! <= .015 && groesste[1]! <= .015 && groesste[2]! <= .07, groesste.join(' '));
});

test('Beim Hineinrennen bei tiefer Sonne wächst das Halbkugellicht je Bild um höchstens 2 %', () => {
  const { halb } = wehrwerte(sonnenbahn(.305).hoehe), { x, z, ende } = STIMMUNGSORT;
  let vorher: number | undefined, groesste = 0;
  for (let d = ende + 30; d >= STIMMUNGSORT.voll - 15; d -= 6.2 / 60) {
    setzeWehrstimmung(x + d, z, 1);
    const staerke = 1 + (halb - 1) * WEHRSTIMMUNG[0]!;
    if (vorher !== undefined) groesste = Math.max(groesste, Math.abs(staerke / vorher - 1));
    vorher = staerke;
  }
  assert.ok(groesste > 0 && groesste <= .02, String(groesste));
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

test('D1847: Sonnenkarte nur bei ganz verdeckter Sonne nach dem ersten Aufbau aussetzen',async()=>{
  const {wehrSonnenkarte}=await import('../src/scenes/sonnenschatten.js');
  const l=new THREE.DirectionalLight();
  l.intensity=0;
  wehrSonnenkarte(l,1,false);
  assert(l.shadow.autoUpdate);
  l.shadow.map=new THREE.WebGLRenderTarget(1,1);
  wehrSonnenkarte(l,1,false);
  assert(!l.shadow.autoUpdate);
  wehrSonnenkarte(l,1,true);
  assert(l.shadow.autoUpdate);
  wehrSonnenkarte(l,0,false);
  assert(l.shadow.autoUpdate);
  l.intensity=.001;
  wehrSonnenkarte(l,1,false);
  assert(l.shadow.autoUpdate);
  l.shadow.map.dispose();
});
