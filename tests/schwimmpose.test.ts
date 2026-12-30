import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Group, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  bindeSchwimmclip, neueSchwimmhaltung, richteSchwimmhaltung, SCHWIMMCLIP, schwimmhaltung, schwimmHub, trockeneWasserbewegung,
} from '../src/spieler/schwimmpose.js';
import { falte } from '../src/figur/feder.js';

const grad = Math.PI / 180;
const tiefgang = 1.15, schwimmenAb = 1.35, tempoSoll = 1.6;
const tief = { ...trockeneWasserbewegung(), tiefe: 2, linie: tiefgang, schwimmt: true };
const waten = { ...trockeneWasserbewegung(), tiefe: 0.85, linie: 0.85 };
type Haltung = ReturnType<typeof neueSchwimmhaltung>;
function bilder(h: Haltung, wasser: typeof tief, zeit: number, tempo: number, hz = 60, blick = 0, frei = true) {
  for (let i = 0; i < Math.round(zeit * hz); i++) {
    schwimmhaltung(h, wasser, 1 / hz, tempo, schwimmenAb, tempoSoll, tiefgang, frei);
    richteSchwimmhaltung(h, wasser, 1 / hz, tempo, blick, blick);
  }
  return h;
}

test('Strömung allein löst keinen Armzug aus, Gegenstrom bei gleicher Eigenfahrt schon', () => {
  const treibt = bilder(neueSchwimmhaltung(), { ...tief, eigeneFahrt: 0, richtung: 1 }, 2, tempoSoll);
  equal(treibt.zug, 0);
  equal(treibt.kurs, 0);
  const dagegen = bilder(neueSchwimmhaltung(), { ...tief, eigeneFahrt: tempoSoll, richtung: 1 }, 2, 0);
  equal(dagegen.zug, 1);
  ok(Math.abs(dagegen.kurs! - 1) < 0.001);
});

test('am Ufer wächst und fällt nur das sichtbare Schwimmgewicht stetig und unabhängig vom Bildtakt', () => {
  const h = bilder(neueSchwimmhaltung(), waten, 1, 1.9);
  equal(h.gewicht, 0);
  equal(schwimmHub(h), 0);
  const kante = { ...tief, tiefe: schwimmenAb };
  bilder(h, kante, 1 / 60, 1.6);
  ok(h.gewicht > 0 && h.gewicht < 0.15);
  bilder(h, kante, 1, 1.6);
  ok(h.gewicht > 0.55 && h.gewicht < 0.65);
  bilder(h, tief, 1, 1.6);
  equal(h.gewicht, 1);
  bilder(h, waten, 1 / 60, 1.9);
  ok(h.gewicht < 1 && h.gewicht > 0.8);
  bilder(h, waten, 1.5, 1.9);
  equal(h.gewicht, 0);

  const halb = (hz: number) => bilder(neueSchwimmhaltung(), tief, 0.2, 1.6, hz).gewicht;
  ok(Math.abs(halb(30) - halb(120)) < 1e-8);
});

test('bei Stillstand bleibt der Körper im Wasser und die Hubkorrektur ist weich und begrenzt', () => {
  const h = bilder(neueSchwimmhaltung(), tief, 2, 0);
  equal(h.gewicht, 1);
  equal(h.zug, 0);
  ok(Math.abs(schwimmHub(h)) <= 0.018);
  const hoheLinie = { ...tief, linie: 2 };
  bilder(h, hoheLinie, 1 / 60, 0);
  ok(h.heben > 0 && h.heben < 0.03);
  bilder(h, hoheLinie, 1, 0);
  ok(Math.abs(schwimmHub(h)) <= 0.179);

  bilder(h, tief, 2, 1.6);
  equal(h.zug, 1);
  bilder(h, tief, 1 / 60, 0);
  ok(h.zug > 0.8 && h.zug < 1);
  bilder(h, tief, 2, 0);
  equal(h.zug, 0);
});

test('Richtung folgt der tatsächlichen Fahrt und eine Versetzung löst die alte Wasserpose', () => {
  const ueber = { ...tief, richtung: -Math.PI + 0.1 };
  const h = bilder(neueSchwimmhaltung(), ueber, 1, 1.6, 60, Math.PI - 0.1);
  ok(Math.abs(falte(h.kurs! - ueber.richtung)) < 0.002);
  const langsamer = bilder(neueSchwimmhaltung(), tief, 1, 0.25);
  ok(langsamer.zug < h.zug);
  bilder(h, { ...waten, versetzung: 1 }, 1 / 60, 0);
  equal(h.gewicht, 0);
  equal(h.kurs, null);
  bilder(h, tief, 1, 1.6);
  bilder(h, tief, 1 / 60, 1.6, 60, 0, false);
  equal(h.gewicht, 0);
  equal(h.zug, 0);
});

test('langsamer Rückwärtszug behält bei einer Kamerawende über die Richtungsnaht seinen Kurs', () => {
  const rueck = { ...tief, richtung: Math.PI };
  const h = bilder(neueSchwimmhaltung(), rueck, 3, 0.72, 60, 0.1);
  ok(h.zug > 0.69 && h.zug < 0.72);
  for (let i = 0; i <= 60; i++) {
    const vorher = h.kurs!;
    bilder(h, rueck, 1 / 60, 0.72, 60, 0.1 - i * 0.2 / 60);
    ok(Math.abs(falte(h.kurs! - vorher)) < 0.1 * grad);
    ok(Math.abs(falte(h.kurs! - rueck.richtung)) < 0.1 * grad);
  }
  ok(Math.abs(h.kopfblick) < 0.07);
});

test('Seitzug nimmt die gezeigte Landhüfte als Ausgangspunkt und gibt sie beim Waten weich zurück', () => {
  const quer = { ...tief, richtung: Math.PI / 2 };
  const h = neueSchwimmhaltung();
  const land = -0.4;
  const bild = (wasser: typeof tief, tempo: number, blick = 0) => {
    schwimmhaltung(h, wasser, 1 / 60, tempo, schwimmenAb, tempoSoll, tiefgang, true);
    return richteSchwimmhaltung(h, wasser, 1 / 60, tempo, blick, land);
  };
  let kurs = bild(quer, 0.72);
  ok(Math.abs(falte(kurs - land)) < 2 * grad);
  for (let i = 0; i < 140; i++) {
    const vorher = kurs;
    kurs = bild(quer, 0.72);
    ok(Math.abs(falte(kurs - vorher)) < 12 * grad);
  }
  ok(Math.abs(falte(kurs - quer.richtung)) < 0.1 * grad);
  ok(h.kopfblick < -0.50 && h.kopfblick >= -0.55);
  for (let i = 0; i < 140; i++) {
    const vorher = kurs;
    kurs = bild(waten, 0.72);
    ok(Math.abs(falte(kurs - vorher)) < 12 * grad);
  }
  equal(kurs, land);
  equal(h.kurs, null);
  equal(h.kopfblick, 0);
});

test('ruhiges Treiben dreht den Körper weich zum Blick, der Hals bleibt begrenzt', () => {
  const h = bilder(neueSchwimmhaltung(), tief, 2, 0);
  const vorher = h.kurs!;
  bilder(h, tief, 1 / 60, 0, 60, Math.PI / 2);
  ok(h.kurs! > vorher && h.kurs! - vorher < 6 * grad);
  ok(h.kopfblick > 0 && h.kopfblick < 0.10);
  bilder(h, tief, 2.5, 0, 60, Math.PI / 2);
  ok(Math.abs(falte(h.kurs! - Math.PI / 2)) < 0.1 * grad);
  equal(h.zug, 0);
  ok(Math.abs(h.kopfblick) < 0.003);
});

async function liesGlb(pfad: string) {
  const roh = readFileSync(pfad);
  const puffer = roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(puffer, '');
}

test('D460-Schwimmclip legt das ausgelieferte Rig waagerecht und übernimmt seine Spuren reversibel', async () => {
  const gltf = await liesGlb('public/figuren/held/held-clips.glb');
  const clip = gltf.animations.find(c => c.name === SCHWIMMCLIP);
  const stand = gltf.animations.find(c => c.name === 'Idle');
  ok(clip && stand);
  const mixer = new AnimationMixer(gltf.scene);
  mixer.clipAction(stand).play();
  mixer.update(0.13);
  const lage = (name: string) => {
    const knochen = gltf.scene.getObjectByName(name);
    ok(knochen);
    return knochen.getWorldPosition(new Vector3());
  };
  const kopfTrocken = lage('Head'), fussTrocken = lage('foot_l');
  ok(kopfTrocken.y - fussTrocken.y > 1.4);
  const overlay = bindeSchwimmclip(gltf.scene, clip);
  ok(overlay);
  const h = bilder(neueSchwimmhaltung(), tief, 2, 0);
  for (let i = 0; i < 12; i++) {
    bilder(h, tief, 0.2, 0);
    overlay.anwenden(h);
    const kopf = lage('Head'), fuss = lage('foot_l'), becken = lage('pelvis');
    ok(kopf.y + schwimmHub(h) > tiefgang, 'Der Kopf bleibt beim Treiben über Wasser.');
    ok(fuss.y < tiefgang && becken.y < tiefgang, 'Fuß und Becken liegen unter der Linie.');
    ok(fuss.z - kopf.z > 1.2 && kopf.y - becken.y < 0.4, 'Die Vorderseite liegt in Bewegungsrichtung.');
  }
  overlay.loesen();
  deepStrictEqual(lage('Head').toArray(), kopfTrocken.toArray());
  deepStrictEqual(lage('foot_l').toArray(), fussTrocken.toArray());

  bilder(h, tief, 2, 1.6);
  h.phase = 0.25;
  overlay.anwenden(h);
  const handBeimZug = lage('hand_l');
  h.phase = 0.75;
  overlay.anwenden(h);
  ok(lage('hand_l').distanceTo(handBeimZug) > 0.20);
  overlay.loesen();
  deepStrictEqual(lage('Head').toArray(), kopfTrocken.toArray());
});

test('echtes Rig zeigt beim langsamen Seitzug längs zur Fahrt und der seitliche Blick wahrt die Höhe', async () => {
  const gltf = await liesGlb('public/figuren/held/held-clips.glb');
  const kopf = gltf.scene.getObjectByName('Head'), becken = gltf.scene.getObjectByName('pelvis');
  const overlay = bindeSchwimmclip(gltf.scene, gltf.animations.find(c => c.name === SCHWIMMCLIP));
  ok(kopf && becken && overlay);
  const gruppe = new Group();
  gruppe.add(gltf.scene);
  const quer = { ...tief, richtung: -Math.PI / 2 };
  const h = bilder(neueSchwimmhaltung(), quer, 3, 0.72);
  gruppe.rotation.y = h.kurs!;
  const vorher = kopf.quaternion.clone();

  overlay.anwenden(h);
  const kopfMitBlick = kopf.getWorldQuaternion(new Quaternion());
  const punktMitBlick = kopf.getWorldPosition(new Vector3());
  const rumpfachse = punktMitBlick.clone().sub(becken.getWorldPosition(new Vector3()));
  const kursAmRig = Math.atan2(-rumpfachse.x, -rumpfachse.z);
  ok(Math.abs(falte(kursAmRig - quer.richtung)) < grad);
  ok(punktMitBlick.y + schwimmHub(h) > tiefgang);
  const blickwinkel = h.kopfblick;
  ok(blickwinkel > 0.5 && blickwinkel <= 0.55);

  h.kopfblick = 0;
  overlay.anwenden(h);
  const kopfGerade = kopf.getWorldQuaternion(new Quaternion());
  const nurBlick = kopfMitBlick.clone().multiply(kopfGerade.invert());
  ok(Math.abs(nurBlick.x) < 1e-8 && Math.abs(nurBlick.z) < 1e-8);
  ok(Math.abs(2 * Math.atan2(nurBlick.y, nurBlick.w) - blickwinkel) < 1e-8);
  ok(kopf.getWorldPosition(new Vector3()).distanceTo(punktMitBlick) < 1e-8);
  overlay.loesen();
  deepStrictEqual(kopf.quaternion.toArray(), vorher.toArray());
});

test('die alte Wanderin besitzt keinen kompatiblen Schwimmclip', async () => {
  const alt = await liesGlb('public/figuren/wanderin.glb');
  equal(alt.animations.some(c => c.name === SCHWIMMCLIP), false);
  const clips = await liesGlb('public/figuren/held/held-clips.glb');
  equal(bindeSchwimmclip(alt.scene, clips.animations.find(c => c.name === SCHWIMMCLIP)), null);
});

test('Beim Abtauchen zieht die Oberflächenkorrektur den Körper nicht zurück nach oben', () => {
  const h = bilder(neueSchwimmhaltung(), tief, 2, 0);
  bilder(h, { ...tief, linie: 1.86, untergetaucht: true }, 2, 0);
  equal(h.heben, 0);
  ok(Math.abs(schwimmHub(h)) <= 0.018);
  bilder(h, { ...tief, linie: 1.31 }, 1, 0);
  ok(h.heben > 0.14);
});

test('An der Wehrfurt bleiben unterhalb der Schwimmgrenze beide Sohlen auf dem Grund', async () => {
  const tiefe = 42.6468757433 - 41.3005070293;
  const furt = { ...waten, tiefe, linie: tiefe };
  ok(tiefe < schwimmenAb && schwimmenAb - tiefe < 0.005);
  const rig = await liesGlb('public/figuren/held/held-clips.glb');
  const mixer = new AnimationMixer(rig.scene);
  mixer.clipAction(rig.animations.find(c => c.name === 'Idle')!).play();
  mixer.update(0.13);
  const clip = bindeSchwimmclip(rig.scene, rig.animations.find(c => c.name === SCHWIMMCLIP));
  ok(clip);
  const stand = () => ['foot_l', 'foot_r', 'pelvis'].map(id =>
    rig.scene.getObjectByName(id)!.getWorldPosition(new Vector3()).toArray());
  const vorher = stand();
  for (const hz of [30, 60, 120]) {
    const h = bilder(neueSchwimmhaltung(), furt, 1, 0, hz);
    equal(h.gewicht, 0);
    equal(schwimmHub(h), 0);
    clip.anwenden(h);
    deepStrictEqual(stand(), vorher);
    clip.loesen();
    bilder(h, tief, 2, 1.6, hz);
    equal(h.gewicht, 1);
    bilder(h, furt, 1 / hz, 1, hz);
    ok(h.gewicht > 0.7 && h.gewicht < 1, 'kein Sprung aus der Schwimmlage');
    bilder(h, furt, 1.5, 1, hz);
    equal(h.gewicht, 0);
    equal(h.zug, 0);
    equal(schwimmHub(h), 0);
  }
});

test('An der Wehrfurt bleiben unterhalb der Schwimmgrenze beide Sohlen auf dem Grund', async () => {
  const tiefe = 42.6468757433 - 41.3005070293;
  const furt = { ...waten, tiefe, linie: tiefe };
  ok(tiefe < schwimmenAb && schwimmenAb - tiefe < 0.005);
  const rig = await liesGlb('public/figuren/held/held-clips.glb');
  const mixer = new AnimationMixer(rig.scene);
  mixer.clipAction(rig.animations.find(c => c.name === 'Idle')!).play();
  mixer.update(0.13);
  const clip = bindeSchwimmclip(rig.scene, rig.animations.find(c => c.name === SCHWIMMCLIP));
  ok(clip);
  const stand = () => ['foot_l', 'foot_r', 'pelvis'].map(id =>
    rig.scene.getObjectByName(id)!.getWorldPosition(new Vector3()).toArray());
  const vorher = stand();
  for (const hz of [30, 60, 120]) {
    const h = bilder(neueSchwimmhaltung(), furt, 1, 0, hz);
    equal(h.gewicht, 0);
    equal(schwimmHub(h), 0);
    clip.anwenden(h);
    deepStrictEqual(stand(), vorher);
    clip.loesen();
    bilder(h, tief, 2, 1.6, hz);
    equal(h.gewicht, 1);
    bilder(h, furt, 1 / hz, 1, hz);
    ok(h.gewicht > 0.7 && h.gewicht < 1, 'kein Sprung aus der Schwimmlage');
    bilder(h, furt, 1.5, 1, hz);
    equal(h.gewicht, 0);
    equal(h.zug, 0);
    equal(schwimmHub(h), 0);
  }
});
