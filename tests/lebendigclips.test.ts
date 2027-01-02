/** D1711 · Funktionsprüfung ohne Renderer, lokale BVH nur für die separate Vorlagenprobe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { ladePaket, ladeStand } from '../tools/mess/standmasse.js';
import { LAGE } from '../src/bewohner/gang.js';
import { auswahl } from '../src/bewohner/lebendig.js';
import { leseBindung } from '../src/spieler/koerpermass.js';
import { baueAufnahme } from '../src/spieler/bewohneraufnahme.js';
import { legeTresenkleidAn, TRESENKLEID } from '../src/spieler/tresenkleid.js';
import { lebendigClips, liesClips, platzfest, tischErreichbar } from '../src/spieler/lebendigclips.js';
import { TRESEN, TRESENHOEHE, WERKBANK } from '../src/world/stube.js';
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
    const y = id === 'dorf-wirt' ? TRESENHOEHE : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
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
    const y = id === 'dorf-wirt' ? TRESENHOEHE : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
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
    const y = id === 'dorf-wirt' ? TRESENHOEHE : id === 'dorf-schmied' ? WERKBANK.hoehe : undefined;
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

// Die Prüfung aus D1820 (beide Hände auf der 1,07-m-Platte) ist mit D1844 durch die folgende ersetzt: Der neue Wirt steht nur noch an der 0,94-m-Platte.
test('D1844 · Der Wirt steht am Tresen wie in haltung-wirt.jpg, Unterarm und Hände liegen auf', async () => {
  const { VORLAGEN } = await import('../tools/mess/koerperbild.js'), { stelleStubenkamera } = await import('../src/world/stubenbild.js'), ZB = VORLAGEN.wirt!.haltung!;
  const { scene, clips } = await ladeStand('dorf-wirt', true), mixer = new T.AnimationMixer(scene), a = baueAufnahme(daten, scene, clips, 'dorf-wirt', true, TRESENHOEHE)!, kante = TRESEN.mitte - TRESEN.tiefe / 2;
  const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new T.Vector3()), fest: Record<string, T.Vector3> = {}, kopf = new T.Box3(), knie = new T.Box3();
  mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')!).play();
  const kamera = new T.PerspectiveCamera(); stelleStubenkamera(kamera, 'dorf-wirt', ZB.groesse[0] / ZB.groesse[1], 1, true); kamera.updateMatrixWorld(true);
  for (let i = 0; i < 1800; i++) {
    a.loese(); mixer.update(1 / 30); a.schritt(1 / 30, true, new T.Vector3(-.9, 1.5, -2.2)); if (i % 15) continue; scene.updateMatrixWorld(true);
    for (const n of ['hand_l', 'hand_r', 'middle_03_l', 'middle_03_r']) { fest[n] ??= ort(n); assert(ort(n).distanceTo(fest[n]!) < .002, `${i / 30} s: ${n} wandert`); }
    kopf.expandByPoint(ort('Head')); knie.expandByPoint(ort('calf_r')); if (i % 450) continue;
    // Im Raum ist die Figur um 180° gedreht.
    // Schulter und Ellbogen liegen unter Stoff. Die Fingeransätze sind im Bild als Knöchel abgelesen, rund 12 mm über dem Gelenk.
    for (const [n, [x, y]] of Object.entries(ZB.gelenke)) {
      const q = ort(n); q.set(-q.x, q.y, -q.z).project(kamera); const weg = Math.hypot((q.x + 1) / 2 * ZB.groesse[0] - x, (1 - q.y) / 2 * ZB.groesse[1] - y);
      assert(weg < (/^(upperarm|lowerarm)/.test(n) ? 70 : /_01_/.test(n) ? 44 : 36), `${i / 30} s: ${n} liegt ${weg.toFixed(0)} Bildpunkte neben dem Zielbild`);
    }
    // Der rechte Daumen ist im Zielbild verdeckt. Er darf nicht durch die Hand stoßen.
    for (const s of ['r', 'l']) for (const d of [`thumb_03_${s}`, `thumb_04_leaf_${s}`]) for (const f of ['index', 'middle']) {
      const t = ort(d), g = new T.Line3(ort(`${f}_01_${s}`), ort(`${f}_02_${s}`)).closestPointToPoint(t, true, new T.Vector3()).distanceTo(t);
      assert(g > .019, `${i / 30} s: ${d} nur ${(1000 * g).toFixed(0)} mm von ${f}`);
    }
    let haut = Infinity, aermel = Infinity; const u = ort('lowerarm_r'), h = ort('hand_r'), achse = new T.Line3(u, h), p = new T.Vector3(), q = new T.Vector3();
    scene.traverse(o => {
      if (!(o instanceof T.SkinnedMesh) || !/^(Kopf|SchneiderKleid)/.test(o.name)) return;
      const { skinIndex, position } = o.geometry.attributes, kleid = o.name === 'SchneiderKleid';
      for (let k = 0; k < position.count; k++) {
        if (!kleid && !/^(hand|index|middle|ring|pinky|thumb).*_r$/.test(o.skeleton.bones[skinIndex.getX(k)]!.name)) continue;
        o.getVertexPosition(k, p).applyMatrix4(o.matrixWorld); if (-p.z < kante) continue;
        if (!kleid) haut = Math.min(haut, p.y); else if (achse.closestPointToPoint(p, true, q).distanceTo(p) < .09 && p.y > TRESENHOEHE - .05) aermel = Math.min(aermel, p.y);
      }
    });
    for (const [n, y] of [['Hand', haut], ['Ärmel', aermel]] as const) assert(Math.abs(y - TRESENHOEHE) < .012, `${i / 30} s: ${n} ${(1000 * (y - TRESENHOEHE)).toFixed(1)} mm über der Platte`);
  }
  const k = kopf.getSize(new T.Vector3()).length(), n = knie.getSize(new T.Vector3()).length(); assert(k > .008 && k < .07, `Kopf bewegt sich ${(1000 * k).toFixed(0)} mm`); assert(n < .03, `Knie springt ${(1000 * n).toFixed(0)} mm`);
});

test('D1844 · Schlüsselbeine begrenzt, Ausgleich nur in Tresenhaltung, Flächenzuwachs in der Schlüsselstellung höchstens 8 %', async () => {
  const d = PLAN.bewohner['dorf-wirt'].handanlage.vorbild.dreh;
  const ruecken = new T.Quaternion().fromArray(d.spine_03).normalize().invert();
  for (const q of [d.clavicle_r, d.clavicle_l]) {
    const winkel = new T.Euler().setFromQuaternion(new T.Quaternion().fromArray(q).normalize().premultiply(ruecken), 'YXZ');
    // Die Datei speichert die Quaternionen auf sieben Nachkommastellen.
    assert(Math.abs(winkel.y) <= Math.PI / 18 + 1e-6 && Math.abs(winkel.z) <= Math.PI / 36 + 1e-6);
  }
  const { scene, clips } = await ladeStand('dorf-wirt', true);
  const a = baueAufnahme(daten, scene, clips, 'dorf-wirt', true, TRESENHOEHE)!;
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')!).play();
  mixer.update(1 / 30); a.schritt(1 / 30, true, new T.Vector3(-.9, 1.5, -2.2)); scene.updateMatrixWorld(true);
  const kleid = scene.getObjectByName('SchneiderKleid') as T.SkinnedMesh, g = kleid.geometry, I = g.index!.array;
  const nr = g.userData.tresenform, formen = kleid.morphTargetInfluences!;
  assert.equal(formen[nr], 1);
  const lage = () => Array.from({ length: g.attributes.position.count }, (_, i) =>
    kleid.getVertexPosition(i, new T.Vector3()).applyMatrix4(kleid.matrixWorld));
  const neu = lage();
  formen[nr] = 0;
  const alt = lage(), x = new T.Vector3(), y = new T.Vector3();
  assert(neu.some((p, i) => p.distanceTo(alt[i]) > .01));
  const doppelt = (p: T.Vector3[], i: number) => x.subVectors(p[I[i + 1]], p[I[i]]).cross(y.subVectors(p[I[i + 2]], p[I[i]])).length();
  // Gemessen wird, was zu sehen ist: Hemd und Weste ersetzt am Tresen das eigens geschnittene Tresenkleid, vom alten Kleid bleibt die Hose.
  let bahnen: Record<string, [number, number]> | undefined; scene.traverse(o => { bahnen ??= o.userData.bahnen; });
  const hose = Object.entries(bahnen!).filter(([n]) => n.startsWith('hose')).flatMap(([, [ab, zahl]]) => Array.from({ length: zahl / 3 }, (_, i) => ab + 3 * i));
  assert(hose.length > 5000, 'Hose fehlt');
  for (const i of hose) {
    const flaeche = doppelt(alt, i);
    if (flaeche) assert(doppelt(neu, i) <= 1.08 * flaeche, 'Dehnung bei Dreieck ' + i / 3);
  }
  formen[nr] = 1;
  a.loese();
  assert.equal(formen[nr], 0);
});

test('D1844 · Hals und Gesicht sind eine Haut: selber Ort, selbe Normale und selbes Material an der Naht, auch beim Atmen', async () => {
  const { scene, clips } = await ladeStand('dorf-wirt', true), zieheAus = legeTresenkleidAn(scene, await ladePaket(`public${TRESENKLEID}`));
  assert(zieheAus);
  const kopf = scene.getObjectByName('Kopf') as T.SkinnedMesh, hals = scene.getObjectByName('TresenHals') as T.SkinnedMesh; assert.equal(hals.material, kopf.material);
  const a = baueAufnahme(daten, scene, clips, 'dorf-wirt', true, TRESENHOEHE)!, mixer = new T.AnimationMixer(scene), p = new T.Vector3();
  mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')!).play();
  const lage = (o: T.SkinnedMesh, i: number) => o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).clone();
  let naht: [number, number][] | undefined;
  for (let i = 0; i < 90; i++) {
    a.loese(); mixer.update(1 / 30); a.schritt(1 / 30, true, new T.Vector3(-.9, 1.5, -2.2)); if (i % 15) continue;
    scene.updateMatrixWorld(true);
    // Die Naht einmal suchen, dann dieselben Eckenpaare über die Bewegung verfolgen.
    if (!naht) { const K = Array.from({ length: kopf.geometry.attributes.position.count }, (_, k) => lage(kopf, k)); naht = []; for (let h = 0; h < hals.geometry.attributes.position.count; h++) { const q = lage(hals, h), k = K.findIndex(r => r.distanceTo(q) < .0002); if (k >= 0) naht.push([h, k]); } assert(naht.length >= 60, `nur ${naht.length} Ecken an der Naht`); }
    for (const [h, k] of naht) { const d = lage(hals, h).distanceTo(lage(kopf, k)); assert(d < .0005, `Spalt ${(1000 * d).toFixed(2)} mm am Halsansatz nach ${i / 30} s`); }
  }
  const N = (o: T.SkinnedMesh, i: number) => new T.Vector3().fromBufferAttribute(o.geometry.attributes.normal, i).normalize();
  for (const [h, k] of naht!) assert(N(hals, h).dot(N(kopf, k)) > .99, 'Lichtkante am Halsansatz');
  zieheAus(); assert(!scene.getObjectByName('TresenHals') && !scene.getObjectByName('TresenKleid'));
});
