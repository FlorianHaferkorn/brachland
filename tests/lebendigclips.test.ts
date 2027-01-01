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
    const bank = lebendigClips(daten, scene, clips, auswahl(id, true), y, (PLAN.bewohner as Record<string, { handanlage?: Parameters<typeof lebendigClips>[5] }>)[id].handanlage);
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
      } else if (/^(Arms(Folded|BySide)|HandsInPockets|40_10e$)/.test(c.name) && id === 'dorf-wirt') {
        // D1820: Am Tresen liegen beide Hände auf der Platte, geprüft weiter unten.
        assert(spur('upperarm_r').times.length > 60, 'Arm gleicht die Atmung aus');
        assert.equal(spur('index_01_r').times.length, 1);
      } else if (/^ArmsFolded/.test(c.name)) {
        // D1739: Arme und Finger liegen fest wie in der geprüften Haltung des Försters.
        const ruhe = clips.find(k => k.name === 'Idle_Ruhig')!;
        for (const n of ['clavicle_l', 'upperarm_r', 'hand_r', 'index_01_r', 'pinky_03_r', 'lowerarm_l', 'hand_l', 'index_01_l'])
          assert.deepEqual([...spur(n).values], [...ruhe.tracks.find(t => t.name === n + '.quaternion')!.values.slice(0, 4)], id + ' ' + n);
        assert(spur('spine_03').times.length > 60, 'Rumpf bleibt Aufnahme');
      } else {
        // D1736: 6 Grad lockere Hand (D1335), beide Hände gleich.
        const ruhe = clips.find(k => k.name === 'Idle')!.tracks.find(t => t.name === 'index_01_l.quaternion')!;
        const q = new T.Quaternion().fromArray(spur('index_01_l').values as unknown as number[]);
        const grad = q.angleTo(new T.Quaternion().fromArray(ruhe.values as unknown as number[])) * 180 / Math.PI;
        assert(Math.abs(grad - 6) < .1, id + ' ' + c.name + ' Finger ' + grad);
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
      // Verschränkte Arme kommen seit D1739 nicht aus der Aufnahme.
      if (!tischErreichbar(clip) || /^ArmsFolded/.test(clip.name)) continue;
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

test('Hängende Hände liegen neben Schürze, Rock und Hose statt darin (D1739)', async () => {
  for (const id of ['dorf-magd', 'dorf-alte', 'dorf-schmied']) {
    const { scene, clips } = await ladeStand(id, true), mixer = new T.AnimationMixer(scene);
    const [clip] = lebendigClips(daten, scene, clips, ['ArmsBySide_ID']);
    mixer.clipAction(clip).play();
    mixer.setTime(3);
    scene.updateMatrixWorld(true);
    // Breite der Kleidung am Bein auf Höhe der Grundknöchel, ohne die Arme.
    for (const s of ['l', 'r']) {
      const hand = scene.getObjectByName('middle_01_' + s)!.getWorldPosition(new T.Vector3());
      const seite = Math.sign(hand.x), p = new T.Vector3();
      let breit = 0;
      scene.traverse(m => {
        if (!(m instanceof T.SkinnedMesh) || /Schatten|Haar|Fern/.test(m.name)) return;
        const { position, skinIndex, skinWeight } = m.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          let bein = 0;
          for (let k = 0; k < 4; k++) if (/^(pelvis|thigh)/.test(m.skeleton.bones[skinIndex.getComponent(i, k)].name)) bein += skinWeight.getComponent(i, k);
          if (bein < .8) continue;
          m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
          if (Math.abs(p.y - hand.y) < .015 && Math.abs(p.z - hand.z) < .02) breit = Math.max(breit, seite * p.x);
        }
      });
      assert(seite * hand.x > breit, `${id} ${s}: Hand ${(1000 * (breit - seite * hand.x)).toFixed(0)} mm in der Kleidung`);
    }
  }
});

test('D1739 · Verschränkte Arme: Die Finger der linken Hand liegen auf dem rechten Ärmel', async () => {
  const { MeshBVH } = await import('three-mesh-bvh');
  for (const id of ['dorf-foerster', 'dorf-wirt'] as const) {
    const { scene, clips } = await ladeStand(id, true), mixer = new T.AnimationMixer(scene);
    const anlage = (PLAN.bewohner as Record<string, { handanlage?: Parameters<typeof lebendigClips>[5] }>)[id].handanlage;
    const [clip] = lebendigClips(daten, scene, clips, ['ArmsFolded_ID'], undefined, anlage);
    mixer.clipAction(clip).play(); mixer.setTime(3); scene.updateMatrixWorld(true);
    const punkte: T.Vector3[] = [], aermel: number[] = [], finger: Record<string, T.Vector3[]> = {};
    scene.traverse(o => {
      if (!(o instanceof T.SkinnedMesh) || /Schatten|Haar|Fern/.test(o.name)) return;
      const { skinIndex, skinWeight, position } = o.geometry.attributes, ab = punkte.length, rechts: boolean[] = [];
      for (let i = 0; i < position.count; i++) {
        const p = o.getVertexPosition(i, new T.Vector3()).applyMatrix4(o.matrixWorld); punkte.push(p);
        const k = [0, 1, 2, 3].reduce((a, c) => skinWeight.getComponent(i, c) > skinWeight.getComponent(i, a) ? c : a), name = o.skeleton.bones[skinIndex.getComponent(i, k)].name;
        const f = /^(thumb|index|middle|ring|pinky)_0\d.*_l$/.exec(name); if (f) (finger[f[1]] ??= []).push(p);
        rechts.push(o.name === 'SchneiderKleid' && /^(aermel|lowerarm|unterarm|upperarm).*_r$/.test(name));
      }
      const I = o.geometry.index!.array;
      for (let k = 0; k < I.length; k += 3) if (rechts[I[k]] && rechts[I[k + 1]] && rechts[I[k + 2]]) aermel.push(ab + I[k], ab + I[k + 1], ab + I[k + 2]);
    });
    assert(aermel.length > 3000, id + ' Ärmel');
    const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(punkte).setIndex(aermel));
    const ort = (n: string) => new T.Vector3().setFromMatrixPosition(scene.getObjectByName(n)!.matrixWorld);
    const achsen = [new T.Line3(ort('upperarm_r'), ort('lowerarm_r')), new T.Line3(ort('lowerarm_r'), ort('hand_r'))];
    // Der Ärmel ist gefaltet und offen, deshalb zählt der Abstand von der Armachse aus: außen positiv, im Stoff negativ.
    for (const [name, ecken] of Object.entries(finger)) {
      let frei = Infinity;
      for (const p of ecken) {
        const c = achsen.map(l => l.closestPointToPoint(p, true, new T.Vector3())).sort((x, y) => x.distanceTo(p) - y.distanceTo(p))[0], d = p.clone().sub(c), r = d.length();
        const t = baum.raycast(new T.Ray(c, d.normalize()), T.DoubleSide).map(h => h.distance).filter(h => h < .12);
        if (t.length) frei = Math.min(frei, r - Math.max(...t));
      }
      assert(frei > -.001 && frei < .002, `${id} ${name} ${(1000 * frei).toFixed(1)} mm`);
    }
  }
});

// Seit D1767 trägt der Wirt den Kragen offen: Der Kragenknopf liegt unter dem Blatt, geprüft wird der oberste Knopf der Leiste im V.
test('D1739 · Der oberste Hemdknopf des Wirts bleibt in jeder Haltung vor Leiste und Hemd', async () => {
  const { MeshBVH } = await import('three-mesh-bvh');
  const { scene, clips } = await ladeStand('dorf-wirt', true), mixer = new T.AnimationMixer(scene);
  let kleid: T.SkinnedMesh | undefined, bahnen: Record<string, [number, number]> | undefined;
  scene.traverse(o => { if (o instanceof T.SkinnedMesh && o.name === 'SchneiderKleid') kleid = o; bahnen ??= o.userData.bahnen; });
  assert(kleid && bahnen);
  const I = kleid.geometry.index!.array, teil = (re: RegExp) => Object.entries(bahnen!).filter(([n]) => re.test(n)).flatMap(([, [ab, l]]) => Array.from(I.slice(ab, ab + l)));
  const stoff = teil(/^hemd-(vorderteil|leistenansatz)/), knoepfe = [...new Set(teil(/^hemd-besatz-knoepfe/))];
  let knopf: number[] = [];
  for (const clip of lebendigClips(daten, scene, clips, auswahl('dorf-wirt', true))) {
    mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(clip.duration / 2); scene.updateMatrixWorld(true);
    const P: T.Vector3[] = Array.from({ length: kleid.geometry.attributes.position.count }, (_, i) => kleid!.getVertexPosition(i, new T.Vector3()).applyMatrix4(kleid!.matrixWorld));
    if (!knopf.length) { const hals = P[I[bahnen!['hemd-leistenansatz'][0]]], reihe = knoepfe.filter(i => Math.hypot(P[i].x - hals.x, P[i].z - hals.z) < .05), oben = Math.max(...reihe.map(i => P[i].y)); knopf = reihe.filter(i => P[i].y > oben - .02); }
    assert(knopf.length > 80, `${knopf.length} Ecken am Knopf`);
    // Von vorn auf die Brust: Kein Stoff darf vor der Knopfmitte liegen.
    const vorn = new T.Vector3(0, 0, -1).applyQuaternion(scene.getWorldQuaternion(new T.Quaternion())), mitte = knopf.reduce((q, i) => q.add(P[i]), new T.Vector3()).divideScalar(knopf.length);
    const t: T.Intersection | null = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(stoff)).raycastFirst(new T.Ray(mitte.clone().addScaledVector(vorn, .05), vorn.clone().negate()), T.DoubleSide);
    assert(t, clip.name); const vor = t.distance - .05;
    assert(vor > .001 && vor < .006, `${clip.name} ${(1000 * vor).toFixed(1)} mm`);
  }
});

test('D1767 · Knöpfe, Knopflöcher und Taschen der Weste bleiben in jeder Haltung vor dem Stoff', async () => {
  const { MeshBVH } = await import('three-mesh-bvh');
  const { scene, clips } = await ladeStand('dorf-wirt', true), mixer = new T.AnimationMixer(scene);
  let kleid: T.SkinnedMesh | undefined, bahnen: Record<string, [number, number]> | undefined;
  scene.traverse(o => { if (o instanceof T.SkinnedMesh && o.name === 'SchneiderKleid') kleid = o; bahnen ??= o.userData.bahnen; });
  assert(kleid && bahnen);
  const I = kleid.geometry.index!.array, teil = (re: RegExp) => Object.entries(bahnen!).filter(([n]) => re.test(n)).flatMap(([, [ab, l]]) => Array.from(I.slice(ab, ab + l)));
  const weste = teil(/^weste-vorderteil/), auflage = teil(/^weste-besatz-(taschen|knoepfe|knopfloecher)/);
  for (const clip of lebendigClips(daten, scene, clips, auswahl('dorf-wirt', true))) {
    mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(clip.duration / 2); scene.updateMatrixWorld(true);
    const P: T.Vector3[] = Array.from({ length: kleid.geometry.attributes.position.count }, (_, i) => kleid!.getVertexPosition(i, new T.Vector3()).applyMatrix4(kleid!.matrixWorld));
    const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(weste)), t = new T.Triangle(), n = new T.Vector3(); let zu = 0, alle = 0;
    for (let k = 0; k < auflage.length; k += 3) {
      const m = t.set(P[auflage[k]], P[auflage[k + 1]], P[auflage[k + 2]]).getMidpoint(new T.Vector3()), treffer = baum.closestPointToPoint(m)!;
      if (treffer.distance < .0004) continue; // Fuß im Stoff
      // Die Vorderteile sind einheitlich gewickelt, die Bindelage gibt vor, welche Seite außen ist.
      t.set(...([0, 1, 2].map(j => P[baum.geometry.index!.getX(3 * treffer.faceIndex + j)]) as [T.Vector3, T.Vector3, T.Vector3])).getNormal(n);
      alle++; if (n.dot(m.sub(treffer.point)) < 0) zu++;
    }
    assert(alle > 1500 && zu / alle < .05, `${clip.name}: ${zu} von ${alle} Dreiecken unter dem Stoff`);
  }
});

test('D1820 · Am Tresen liegen beide Hände des Wirts auf der Platte, die Ellbogen bleiben frei', async () => {
  const { scene, clips } = await ladeStand('dorf-wirt', true), mixer = new T.AnimationMixer(scene), kante = TRESEN.mitte - TRESEN.tiefe / 2;
  const anlage = (PLAN.bewohner as Record<string, { handanlage?: Parameters<typeof lebendigClips>[5] }>)['dorf-wirt'].handanlage, start = new Map<string, T.Vector3>();
  for (const clip of lebendigClips(daten, scene, clips, ['ArmsFolded_ID', 'ArmsFolded_IDb', 'ArmsFolded_IDc', 'ArmsBySide_ID', 'ArmsBySide_IDb', 'ArmsBySide_IDc', 'HandsInPockets_ID', 'HandsInPockets_IDb', 'HandsInPockets_IDg', 'HandsInPockets_IDh', '40_10e'], TRESEN.hoehe, anlage)) for (const anteil of [0, .3, .7]) {
    mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(anteil * clip.duration); scene.updateMatrixWorld(true);
    const lokal = scene.matrixWorld.clone().invert(), ort = (n: string) => new T.Vector3().setFromMatrixPosition(scene.getObjectByName(n)!.matrixWorld).applyMatrix4(lokal);
    for (const s of ['l', 'r']) {
      let tief = Infinity, hinter = Infinity; const kuppen = new Map<string, number>();
      scene.traverse(o => {
        if (!(o instanceof T.SkinnedMesh) || !/Kopf/.test(o.name)) return;
        const { skinIndex, skinWeight, position } = o.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          const k = [0, 1, 2, 3].reduce((a, c) => skinWeight.getComponent(i, c) > skinWeight.getComponent(i, a) ? c : a);
          const glied = new RegExp('^(thumb|index|middle|ring|pinky)_03_' + s + '$').exec(o.skeleton.bones[skinIndex.getComponent(i, k)].name)?.[1]; if (glied) kuppen.set(glied, Math.min(kuppen.get(glied) ?? 9, o.getVertexPosition(i, new T.Vector3()).applyMatrix4(o.matrixWorld).applyMatrix4(lokal).y));
          if (!new RegExp('^(hand|index_0.|middle_0.|ring_0.|pinky_0.)_' + s + '$').test(o.skeleton.bones[skinIndex.getComponent(i, k)].name)) continue;
          const p = o.getVertexPosition(i, new T.Vector3()).applyMatrix4(o.matrixWorld).applyMatrix4(lokal); if (p.y < tief) tief = p.y; hinter = Math.min(hinter, -p.z - kante);
        }
      });
      const hand = ort('hand_' + s), name = `${clip.name} ${anteil} ${s}`;
      assert(tief > TRESEN.hoehe - .003 && tief < TRESEN.hoehe + .008, `${name}: ${(1000 * (tief - TRESEN.hoehe)).toFixed(1)} mm über der Platte`);
      assert.equal(kuppen.size, 5); for (const [f, y] of kuppen) assert(Math.abs(y - TRESEN.hoehe) < .004, `${name}: Kuppe ${f} ${(1000 * (y - TRESEN.hoehe)).toFixed(1)} mm über der Platte`);
      // Der Ellbogen bleibt vor der Kante, der Arm locker gebeugt: weder durchgedrückt noch angezogen.
      const ell = ort('lowerarm_' + s), beuge = ell.clone().sub(ort('upperarm_' + s)).angleTo(hand.clone().sub(ell)) * 180 / Math.PI;
      assert(-ell.z < kante && beuge > 20 && beuge < 100, `${name} Ellbogen ${beuge.toFixed(0)} Grad`);
      const alt = start.get(s); if (alt) assert(alt.distanceTo(hand) < .06, name + ' Hand wandert'); else start.set(s, hand);
    }
  }
});

test('D1820 · Die Hände des Wirts bleiben auch auf der Platte, wenn er sich dem Spieler zuwendet', async () => {
  const { scene, clips } = await ladeStand('dorf-wirt', true), mixer = new T.AnimationMixer(scene), ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new T.Vector3()), gier = () => new T.Vector3(0, 0, 1).applyQuaternion(scene.getObjectByName('Head')!.getWorldQuaternion(new T.Quaternion()));
  const a = baueAufnahme(daten, scene, clips, 'dorf-wirt', true, TRESEN.hoehe)!, lage: Record<string, T.Vector3> = {}, kopf: T.Vector3[] = []; mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')!).play();
  for (let i = 0; i < 1800; i++) { // Eine Minute, der Spieler steht seitlich.
    a.loese(); mixer.update(1 / 30); a.schritt(1 / 30, true, new T.Vector3(-.9, 1.5, -2.2)); if (i % 15) continue; scene.updateMatrixWorld(true); if (i === 0 || i === 300) kopf.push(gier());
    for (const s of ['l', 'r']) { const h = ort('hand_' + s), m = ort('middle_03_' + s); lage[s] ??= h; assert(h.distanceTo(lage[s]) < .03, `${i / 30} s ${s}: Hand ${(1000 * h.distanceTo(lage[s])).toFixed(0)} mm gewandert`); assert(Math.abs(h.y - TRESEN.hoehe - .036) < .006, `${i / 30} s ${s}: Handgelenk ${(1000 * (h.y - TRESEN.hoehe)).toFixed(0)} mm über der Platte`); assert(m.y > TRESEN.hoehe && m.y < TRESEN.hoehe + .022, `${i / 30} s ${s}: Finger ${(1000 * (m.y - TRESEN.hoehe)).toFixed(0)} mm`); }
  }
  assert(kopf[0].angleTo(kopf[1]) > .05, 'Der Kopf muss sich trotzdem zuwenden');
});
