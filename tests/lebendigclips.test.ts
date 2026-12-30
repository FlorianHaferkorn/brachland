/** D1711 · Funktionsprüfung ohne Renderer, lokale BVH nur für die separate Vorlagenprobe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { ladeStand } from '../tools/mess/standmasse.js';
import { LAGE } from '../src/bewohner/gang.js';
import { auswahl } from '../src/bewohner/lebendig.js';
import { leseBindung } from '../src/spieler/koerpermass.js';
import { baueAufnahme } from '../src/spieler/bewohneraufnahme.js';
import { lebendigClips, liesClips, platzfest, tischErreichbar } from '../src/spieler/lebendigclips.js';
import { TRESEN, WERKBANK } from '../src/world/stube.js';
import GRIFFE from '../src/kampf/griffe.json';
import PLAN from '../content/lebendig.json';

const bytes = Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin'));
const daten = liesClips(bytes.buffer);
test('Abgeschnittene Pakete dürfen keine unvollständigen Posen liefern', () => {
  assert.throws(() => liesClips(bytes.slice(0, -2).buffer));
});

test('Ruhiger Stand zuerst. Schulter und Arm behalten die BVH-Achsen einschließlich Längsdrehung', async () => {
  const { scene, clips } = await ladeStand('dorf-foerster', true);
  let sk: T.Skeleton | undefined;
  scene.traverse(m => {
    if (!sk && m instanceof T.SkinnedMesh && m.skeleton.bones.some(k => k.name === 'hand_l')) sk = m.skeleton;
  });
  const b = leseBindung(sk!);
  const name = 'ArmsBySide_ID', schnitt = daten.clips[name];
  const [clip] = lebendigClips(daten, scene, clips, [name]);
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const i = Math.floor(schnitt.anzahl / 2);
  mixer.setTime(i / daten.hz);
  for (const s of ['l', 'r']) for (const teil of ['clavicle', 'upperarm', 'lowerarm', 'hand']) {
    const k = teil + '_' + s;
    const start = schnitt.start + i * (9 + daten.namen.length * 4) + 9 + 4 * daten.namen.indexOf(k);
    const soll = new T.Quaternion().fromArray(daten.werte, start).normalize().multiply(b.get(k)!.dreh);
    const ist = scene.getObjectByName(k)!.getWorldQuaternion(new T.Quaternion());
    assert(soll.normalize().angleTo(ist.normalize()) <= 12 * Math.PI / 180, k);
  }
  mixer.stopAllAction();
});

test('Vollständige Bindung, Griff aus D1327, nur erreichbare Tischabschnitte', async () => {
  for (const id of Object.keys(PLAN.bewohner)) {
    const { scene, clips } = await ladeStand(id, true);
    const y = id === 'dorf-wirt' ? TRESEN.hoehe : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
    const bank = lebendigClips(daten, scene, clips, auswahl(id, true), y);
    assert(bank.filter(tischErreichbar).length >= 5);
    for (const c of bank) {
      assert(c.validate());
      assert.equal(c.tracks.length, 1 + 22 + 30);
      for (const t of c.tracks) {
        assert(scene.getObjectByName(t.name.split('.')[0]));
        assert(t.values.every(Number.isFinite));
      }
      const spur = (n: string) => c.tracks.find(t => t.name === n + '.quaternion')!;
      if (/^62_/.test(c.name)) {
        assert.deepEqual(spur('index_01_r').values, Float32Array.from(GRIFFE.griffe['w-waldlaeufer+mass'].axt.r.finger[0]));
      } else {
        // D1736: 6 Grad lockere Hand (D1335), bei angelegten Armen 32 Grad mehr nach Fotos (D1337), beide Hände gleich.
        const ruhe = clips.find(k => k.name === 'Idle')!.tracks.find(t => t.name === 'index_01_l.quaternion')!;
        const q = new T.Quaternion().fromArray(spur('index_01_l').values as unknown as number[]);
        const grad = q.angleTo(new T.Quaternion().fromArray(ruhe.values as unknown as number[])) * 180 / Math.PI;
        const soll = /^Arms(Folded|BehindBack)/.test(c.name) ? 38 : 6;
        assert(Math.abs(grad - soll) < .1, id + ' ' + c.name + ' Finger ' + grad);
        assert.deepEqual([...spur('index_01_r').values], [...Float32Array.from([q.x, -q.y, -q.z, q.w])]);
      }
      if (c.name === '22_18') assert(!tischErreichbar(c), 'Stützphase unterhalb des Tresens');
      else {
        assert(tischErreichbar(c), id + ' ' + c.name);
        assert(platzfest(c), id + ' Platz ' + c.name);
      }
    }
    if (id === 'dorf-schmied') {
      const probe = lebendigClips(daten, scene, clips, ['62_03'], 3);
      assert(!tischErreichbar(probe[0]), 'keine künstliche Armverlängerung');
    }
  }
});

test('Ansprache im Freien und in der Stube, Rückgabe der Pose an den Mixer ohne Aufsummieren', async () => {
  for (const innen of [false, true]) {
    const id = 'dorf-foerster', { scene, clips } = await ladeStand(id, true, !innen);
    const aufnahme = baueAufnahme(daten, scene, clips, id, innen)!;
    const ziel = new T.Vector3(-1, innen ? 1.65 : 0, -2);
    const kopf = scene.getObjectByName('Head')!, becken = scene.getObjectByName('pelvis')!;
    const start = kopf.quaternion.clone(), ort = becken.position.clone();
    try {
      aufnahme.schritt(1, true, ziel);
      aufnahme.loese();
      assert(kopf.quaternion.equals(start) && becken.position.equals(ort));
      LAGE.gespraech = id;
      aufnahme.schritt(2.1, true, ziel);
      const blick = kopf.quaternion.clone(), halt = becken.position.clone();
      assert(!blick.equals(start));
      aufnahme.loese();
      const phase = aufnahme.schritt(.1, true, ziel)!;
      assert.equal(phase.kopf, 1);
      assert.equal(phase.rumpf, 1);
      assert(!becken.position.equals(halt), 'lebendige Aufnahme läuft auch im Gespräch');
      aufnahme.loese();
      assert(kopf.quaternion.equals(start) && becken.position.equals(ort));
    } finally {
      LAGE.gespraech = null;
      aufnahme.loese();
    }
  }
});

test('D1711 · Beide Sohlenkanten halten ihren Platz über die gesamte Kontaktzeit aller Aufnahmen', async () => {
  const { sohlenpunkte } = await import('../src/figur/fortbewegung.js');
  const { FIGUR } = await import('../src/figur/werte.js');
  const { scene, clips } = await ladeStand('dorf-schmied', true);
  const mixer = new T.AnimationMixer(scene), mass = FIGUR.gang.sohle;
  const fuesse = ['l', 'r'].map(s => ({
    knoechel: scene.getObjectByName('foot_' + s)!, ballen: scene.getObjectByName('ball_' + s)!,
  }));
  for (const clip of lebendigClips(daten, scene, clips, Object.keys(daten.clips))) {
    const kontakte = new Map<string, { x: number; z: number }[]>();
    mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play().clampWhenFinished = true;
    for (let i = 0; i < daten.clips[clip.name].anzahl; i++) {
      const t = i / daten.hz;
      mixer.setTime(t);
      const ort = (k: T.Object3D) => ({ ...k.getWorldPosition(new T.Vector3()), t });
      let tief = Infinity;
      for (const { knoechel, ballen } of fuesse) {
        for (const [k, p] of Object.entries(sohlenpunkte(ort(knoechel), ort(ballen), mass))) {
          tief = Math.min(tief, p.y);
          const id = knoechel.name + k;
          if (p.y > mass.toleranz) { kontakte.delete(id); continue; }
          const vorher = kontakte.get(id) ?? [];
          for (const q of vorher) {
            assert((q.x - p.x) ** 2 + (q.z - p.z) ** 2 <= .020 ** 2, clip.name + ' ' + id + ' Schlüssel ' + i);
          }
          vorher.push(p);
          kontakte.set(id, vorher);
        }
      }
      assert(Math.abs(tief) < .0001, clip.name + ' ohne Boden am Schlüssel ' + i);
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
  }
});

test('Die Fußkontakte beider Schuhe bleiben auch in den Überblendungen am Platz', async () => {
  const { sohlenpunkte } = await import('../src/figur/fortbewegung.js');
  const { FIGUR } = await import('../src/figur/werte.js');
  for (const id of Object.keys(PLAN.bewohner)) {
    const { scene, clips } = await ladeStand(id, true);
    const y = id === 'dorf-wirt' ? TRESEN.hoehe : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
    const spiel = baueAufnahme(daten, scene, clips, id, true, y)!;
    const ziel = new T.Vector3(0, 1.65, -2);
    const seiten = ['l', 'r'].map(s => ['foot_', 'ball_'].map(n => scene.getObjectByName(n + s)!));
    const anker = new Map<string, T.Vector3>();
    for (let i = 0; i < 90 * 10; i++) {
      const phase = spiel.schritt(.1, true, ziel)!;
      const ort = (k: T.Object3D) => ({ ...k.getWorldPosition(new T.Vector3()), t: i / 10 });
      for (const [f, z] of seiten) {
        const punkte = sohlenpunkte(ort(f), ort(z), FIGUR.gang.sohle);
        for (const [n, p] of Object.entries(punkte)) {
          const key = f.name + n;
          const q = new T.Vector3(p.x, 0, p.z);
          if (!anker.has(key)) anker.set(key, q);
          assert(q.distanceTo(anker.get(key)!) < .020, id + ' ' + phase.alt + ' → ' + phase.clip + ' ' + key);
        }
      }
      spiel.loese();
    }
  }
});

test('Auch unter Drall bleiben Unterarm, Oberarm und Hand innerhalb 12° der gepackten Aufnahme', async () => {
  const soll = new T.Quaternion(), ist = new T.Quaternion();
  for (const id of Object.keys(PLAN.bewohner)) {
    const { scene, clips } = await ladeStand(id, true);
    let sk: T.Skeleton | undefined;
    scene.traverse(m => {
      if (!sk && m instanceof T.SkinnedMesh && m.skeleton.bones.some(k => k.name === 'hand_l')) sk = m.skeleton;
    });
    const b = leseBindung(sk!);
    const y = id === 'dorf-wirt' ? TRESEN.hoehe : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
    const mixer = new T.AnimationMixer(scene);
    const arme = daten.namen.flatMap((name, j) => /^(upperarm|lowerarm|hand)_/.test(name)
      ? [{ name, j, k: scene.getObjectByName(name)! }] : []);
    for (const clip of lebendigClips(daten, scene, clips, auswahl(id, true), y)) {
      if (!tischErreichbar(clip)) continue;
      const schnitt = daten.clips[clip.name];
      mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play().clampWhenFinished = true;
      for (let i = 0; i < schnitt.anzahl; i++) {
        mixer.setTime(i / daten.hz);
        for (const { name, j, k } of arme) {
          const ab = schnitt.start + i * (9 + daten.namen.length * 4) + 9 + j * 4;
          soll.fromArray(daten.werte, ab).normalize().multiply(b.get(name)!.dreh).normalize();
          k.getWorldQuaternion(ist).normalize();
          assert(soll.angleTo(ist) <= 12 * Math.PI / 180, [id, clip.name, name, i].join(' '));
        }
      }
      mixer.stopAllAction();
      mixer.uncacheClip(clip);
    }
  }
});
