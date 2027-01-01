/** D1711 · Bindung der Originalmodelle an die Schmiedin ohne Browser oder Bilddecoder. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import PLAN from '../content/lebendig.json';
import GRIFFE from '../src/kampf/griffe.json';
import { lebendigClips, liesClips } from '../src/spieler/lebendigclips.js';
import { baueAufnahme } from '../src/spieler/bewohneraufnahme.js';
import { ladeWerkstatt } from '../src/spieler/werkstattaufnahme.js';
import { FEILE, WERKBANK, feilenteile } from '../src/world/stube.js';
import { ladeStand } from '../tools/mess/standmasse.js';

const lader = new GLTFLoader();
lader.register(parser => {
  parser.loadTextureImage = async () => new T.Texture();
  return { name: 'Werkstattprobe' };
});
const lade = async (art: string) => (await lader.parseAsync(
  Uint8Array.from(readFileSync('public/stuben/' + art + '.glb')).buffer, '')).scene;

test('Nur verfügbare Werkzeuge, fester Griff aus D1327, Werkstück auf der Bank und Rückgabe', async () => {
  const { scene, clips } = await ladeStand('dorf-schmied', true);
  scene.rotation.y = Math.PI;
  const daten = liesClips(Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin')).buffer);
  const werk = await ladeWerkstatt(lade);
  const teile = [
    ['62_03', 'feile', new T.Vector3(-FEILE.x, WERKBANK.hoehe + FEILE.hoehe / 2, FEILE.z),
      new T.Vector3(feilenteile[1].x, WERKBANK.hoehe, FEILE.z)],
    ['62_07', 'hammer', new T.Vector3(0, -.057, .002), new T.Vector3(-.044, .164, .002)],
    ['62_11', 'saege', new T.Vector3(0, 0, -.057), new T.Vector3(0, -.053, .111)],
  ] as const;
  const arbeit = lebendigClips(daten, scene, clips, teile.map(([name]) => name), WERKBANK.hoehe);
  const hand = scene.getObjectByName('hand_r')!;
  const griff = new T.Vector3().fromArray(GRIFFE.griffe['w-waldlaeufer+mass'].axt.r.ort);
  const phase = (clip: string) => ({ clip, alt: clip, anteil: 1, zeit: 0, altzeit: 0, rumpf: 0, kopf: 0 });
  assert(!werk.erlaubt('62_05') && !werk.erlaubt('62_99') && werk.erlaubt('ArmsBySide_ID'));
  werk.binde(scene, arbeit);
  const mixer = new T.AnimationMixer(scene);
  for (const [clip, art, ort, spitze] of teile) {
    assert(werk.erlaubt(clip), clip);
    const objekt = scene.getObjectByName('Werkzeug-' + art)!;
    const tisch = objekt.parent!, ruhe = objekt.matrix.clone();
    werk.schritt({ ...phase(clip), alt: 'ArmsBySide_ID', anteil: .9 });
    assert.equal(objekt.parent, tisch);
    werk.schritt(phase(clip));
    assert.equal(objekt.parent, hand);
    scene.updateMatrixWorld(true);
    const heft = objekt.getObjectByName('Auflage') ?? objekt;
    const punkt = hand.worldToLocal(heft.localToWorld(ort.clone()));
    assert(punkt.distanceTo(griff) < 1e-6, 'Griff ' + art);
    const rohling = scene.getObjectByName('Werkstück')!;
    const lage = new T.Box3().setFromObject(rohling);
    assert(Math.abs(lage.min.y - WERKBANK.hoehe) < 1e-6);
    assert(lage.min.z >= WERKBANK.mitte - WERKBANK.tiefe / 2 - 1e-6);
    assert(lage.min.x >= -.320001 && lage.max.x <= .320001 && lage.max.z <= .640001);
    const arbeitsschritt = arbeit.find(c => c.name === clip)!;
    mixer.clipAction(arbeitsschritt).setLoop(T.LoopOnce, 1).play().clampWhenFinished = true;
    let trifft = false;
    for (const t of arbeitsschritt.tracks[0].times) {
      mixer.setTime(t);
      const anfang = t < PLAN.naht, ende = t > arbeitsschritt.duration - PLAN.naht;
      werk.schritt(ende ? { ...phase('ArmsBySide_ID'), alt: clip, anteil: .1 }
        : { ...phase(clip), zeit: t, alt: 'ArmsBySide_ID', anteil: anfang ? .9 : 1 });
      assert.equal(objekt.parent, anfang || ende ? tisch : hand);
      if (objekt.parent === tisch) continue;
      const p = heft.localToWorld(spitze.clone());
      if (p.x < lage.min.x || p.x > lage.max.x || p.z < lage.min.z || p.z > lage.max.z) continue;
      assert(p.y >= lage.max.y - .005, art + ' schneidet den Rohling');
      if (Math.abs(p.y - lage.max.y) < .001) trifft = true;
    }
    mixer.stopAllAction();
    assert(trifft, art + ' erreicht den Rohling');
    werk.schritt(phase('ArmsBySide_ID'));
    assert.equal(objekt.parent, tisch);
    objekt.updateMatrix();
    assert(objekt.matrix.elements.every((wert, i) => Math.abs(wert - ruhe.elements[i]) < 1e-6));
  }
  werk.schritt(phase('62_07'));
  werk.entsorge();
  assert(!scene.getObjectByName('Werkzeug-hammer') && !scene.getObjectByName('Werkstück'));
});

test('Die Standfolge wechselt bei festen Füßen zwischen den drei Arbeiten und Ruhe', async () => {
  const { scene, clips } = await ladeStand('dorf-schmied', true);
  const daten = liesClips(Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin')).buffer);
  const werk = await ladeWerkstatt(lade);
  const spiel = baueAufnahme(daten, scene, clips, 'dorf-schmied', true, WERKBANK.hoehe, werk)!;
  const ziel = new T.Vector3(0, 1.65, -2);
  const fuesse = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map(n => scene.getObjectByName(n)!);
  const anker: T.Vector3[] = [], getan = new Set<string>();
  const hand = scene.getObjectByName('hand_r')!;
  // 120 s: Mit 10 s Ruhe zwischen den Gesten kommt die dritte Arbeit nach rund 95 s.
  for (let i = 0; i < 1200; i++) {
    const phase = spiel.schritt(.1, true, ziel)!;
    const arbeitet = phase.clip.startsWith('62_') && phase.anteil === 1;
    const geraet = hand.children.find(k => k.name.startsWith('Werkzeug-'));
    assert.equal(!!geraet, arbeitet);
    if (geraet) getan.add(geraet.name);
    for (const [j, fuss] of fuesse.entries()) {
      const punkt = fuss.getWorldPosition(new T.Vector3());
      anker[j] ??= punkt;
      assert(punkt.distanceTo(anker[j]) < .020, phase.clip + ' ' + fuss.name);
    }
    spiel.loese();
  }
  assert.deepEqual([...getan].sort(), ['Werkzeug-feile', 'Werkzeug-hammer', 'Werkzeug-saege']);
  werk.entsorge();
});
