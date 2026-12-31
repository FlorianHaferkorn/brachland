/** D1057 · Die beiden Walk-Zeiten von Tiere22 am gepackten K7.
 * Gerade auf Ebene bei Skala 1, keine Rekonstruktion des Spielgeländes. */
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3, type SkinnedMesh } from 'three';
import { krallenfreiAusAdresse } from '../src/world/gangprobe.js';
import { baueGelenktier } from '../src/world/gelenktier.js';
import { WOLF_K7 } from '../src/world/wolf-bewegung.js';
import { krallenKontakt } from '../src/world/wolfkontakt.js';
import { lade } from './tierlader.js';

for (const s of ['', '?krallenfrei=1', '?gangprobe=1', '?gangprobe=1&krallenfrei=0',
  '?gangprobe=hoehe&krallenfrei=1', '?gangprobe=rig&krallenfrei=1', '?gangprobe=vergleich&krallenfrei=1']) {
  assert.equal(krallenfreiAusAdresse(s), false);
}
assert.equal(krallenfreiAusAdresse('?gangprobe=1&krallenfrei=1'), true);

const k7 = await lade('k7-wolf-gelenk');
const walk = k7.animations.find(c => c.name === 'Walk')!;
const mischer = new AnimationMixer(k7.scene);
const glanz = k7.scene.getObjectByName('Glanz') as SkinnedMesh;
const spitze = (netz: SkinnedMesh) => netz.getVertexPosition(551, new Vector3()).applyMatrix4(netz.matrixWorld);
const { skinIndex, skinWeight } = glanz.geometry.attributes;
assert.equal(glanz.skeleton.bones[skinIndex.getX(551)].name, 'FFR');
assert.equal(skinWeight.getX(551), 1);
// .cache/belege/wolf22/1-takt1-spur.json, bilder[312..313].clips[0].zeit
const zeiten = [.30940000446771276, .32045000458480116];
mischer.clipAction(walk).play();
const roh = zeiten.map(t => {
  mischer.setTime(t);
  k7.scene.updateMatrixWorld(true);
  return spitze(glanz);
});
assert.ok(roh[0].y < roh[1].y && roh[1].y < 0, 'Glanz 551 steigt im Walk noch unter der Ebene');
mischer.stopAllAction();

const band = .0001; // D859 in m
function paar(frei: boolean) {
  const tier = baueGelenktier(WOLF_K7, k7, () => 0);
  const spur = tier.pruefeGang('1', frei)!;
  const netz = tier.objekt.getObjectByName('Glanz') as SkinnedMesh;
  const lage = { x: 0, y: 0, z: 0, kurs: 0 };
  tier.zeichne(lage, 1 / 60);
  // 0,5 m/s wie gangprobe.test.ts. Die Zielzeiten direkt anfahren.
  let weg = 0;
  const schritt = (ziel: number) => {
    lage.z = -ziel;
    tier.zeichne(lage, (ziel - weg) / .5);
    weg = ziel;
  };
  const folge = zeiten.map((t, i) => {
    const ziel = WOLF_K7.schritt * t / walk.duration;
    while (!i && ziel - weg > .5 / 60) schritt(weg + .5 / 60);
    schritt(ziel);
    tier.objekt.updateMatrixWorld(true);
    const b = spur.bilder.at(-1)!;
    assert.equal(b.clips.length, 1);
    assert.ok(Math.abs(b.clips[0].zeit - t) < 1e-8);
    assert.ok(!b.stand[2] && !b.fest[2]);
    return { ort: spitze(netz), sohle: b.sohlen![2] };
  });
  tier.loese();
  return folge;
}
const a = paar(false), b = paar(true);
for (const [i, { ort, sohle }] of a.entries()) {
  assert.ok(sohle.ballen > band && Math.abs(sohle.kralle) <= band);
  assert.ok(Math.abs(ort.y) <= band);
  assert.ok(b[i].ort.y > band && b[i].sohle.kralle > band);
  assert.ok(Math.hypot(b[i].ort.x - ort.x, b[i].ort.z - ort.z) < 1e-6);
}
assert.ok(krallenKontakt(a[0].sohle, a[1].sohle));
assert.ok(!krallenKontakt(b[0].sohle, b[1].sohle));
// Eine andere aufliegende Spitze genügt nicht, auch kein tieferer Schnitt.
assert.ok(!krallenKontakt(a[0].sohle, { ...a[1].sohle, abstandFolge: 2 * band }));
assert.ok(!krallenKontakt(a[0].sohle, { ...a[1].sohle, ballen: -2 * band }));
