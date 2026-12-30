/** D1400 — Menschliche Maße und Haltung: Längen, Winkel, Sohlen am Boden, Kleid folgt den Knochen, zweimal anlegen ändert nichts. Lauf: `npx tsx tests/koerpermass.test.ts`. */
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BAUTEN, foersterstoffGewaehlt, foersterstoffStufe, haltungFuer, koerperGewaehlt, leseBindung, MASSE, menschlicheMasse, STAND, type Koerperart } from '../src/spieler/koerpermass.js';

assert.equal(koerperGewaehlt(''), true, 'seit 26.12.2026 Vorgabe'); assert.equal(koerperGewaehlt('?koerper=0'), false);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const bank = (await io.read('public/figuren/held/held-clips.glb')).getRoot().listAnimations().map(a => new T.AnimationClip(a.getName(), -1, a.listChannels().map(c => {
  const dreh = c.getTargetPath() === 'rotation', s = c.getSampler()!, roh: number[] = []; for (let i = 0; i < s.getInput()!.getCount(); i++) roh.push(...s.getOutput()!.getElement(i, []));
  return new (dreh ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack)(c.getTargetNode()!.getName() + (dreh ? '.quaternion' : '.position'), [...s.getInput()!.getArray()!], roh); })));

/** Skelett einer Figur mit je einer Ecke auf jedem Gelenk. */
async function lade(datei: string) {
  const w = (await io.read(`public/figuren/held/${datei}`)).getRoot(), figur = new T.Group(), je = new Map<string, T.Bone>(), haut = w.listSkins()[0]!;
  const baue = (k: ReturnType<typeof w.listNodes>[number], e: T.Object3D): void => { const b = new T.Bone(); b.name = k.getName(); b.position.fromArray(k.getTranslation()); b.quaternion.fromArray(k.getRotation()); b.scale.fromArray(k.getScale()); e.add(b); je.set(b.name, b); k.listChildren().forEach(c => baue(c, b)); };
  w.listScenes()[0]!.listChildren().forEach(k => baue(k, figur));
  const knochen = haut.listJoints().map(j => je.get(j.getName())!), invers = knochen.map((_, i) => new T.Matrix4().fromArray(haut.getInverseBindMatrices()!.getElement(i, []))), g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(invers.flatMap(m => new T.Vector3().setFromMatrixPosition(m.clone().invert()).toArray()), 3));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(knochen.flatMap((_, i) => [i, 0, 0, 0]), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(knochen.flatMap(() => [1, 0, 0, 0]), 4));
  const netz = new T.SkinnedMesh(g); figur.add(netz); netz.bind(new T.Skeleton(knochen, invers), new T.Matrix4()); return { figur, netz, je, knochen };
}
// D1405: Der eigene Bau des Försters senkt die Schultern, lässt Schulterbreite, Armlänge und Beine aber stehen; Ecken bleiben an ihren Gelenken. Ohne Kennzeichen ändert sich nichts.
{
  const B = BAUTEN.foerster!, ohne = await lade('m-foerster-fern.glb'), mit = await lade('m-foerster-fern.glb'); mit.netz.userData.bau = 'foerster';
  const ort = (f: typeof ohne, n: string) => new T.Vector3().setFromMatrixPosition(f.je.get(n)!.matrixWorld), v = new T.Vector3(); for (const f of [ohne, mit]) { menschlicheMasse(f.figur, 'm'); f.figur.updateMatrixWorld(true); }
  const gleich = (a: number, b: number, was: string) => assert(Math.abs(a - b) < .0015, `Bau ${was}: ${a.toFixed(4)} statt ${b.toFixed(4)}`), d = (n: string) => ort(mit, n).sub(ort(ohne, n));
  for (const s of ['l', 'r']) { for (const n of ['upperarm_', 'lowerarm_', 'hand_']) { gleich(d(n + s).y, -B.abfall, n + s + ' Höhe'); gleich(Math.abs(d(n + s).x), (B.arm - 1) * (n === 'upperarm_' ? 0 : MASSE.m.oberarm + (n === 'hand_' ? MASSE.m.unterarm : 0)), n + s + ' Breite'); } assert(d('thigh_' + s).length() < 1e-6 && d('foot_' + s).length() < 1e-6, 'Bau: Beine rücken'); }
  gleich(d('Head').y, B.hals, 'Kopf'); mit.knochen.forEach((b, i) => assert(mit.netz.getVertexPosition(i, v).applyMatrix4(mit.netz.matrixWorld).distanceTo(ort(mit, b.name)) < 1e-4, `Bau: Ecke am Gelenk ${b.name} löst sich`));
}
const grad = (r: number) => r * 180 / Math.PI;
// D1573: Gleiches Skelett, getrennte Standclips für Bestand und Probe.
// Der Abstand enthält den seitlichen Versatz des Spielbeins.
{
  const clip = async (bau: string, abstand: number) => {
    const { figur, netz, je } = await lade('m-foerster-fern.glb');
    netz.userData.bau = bau;
    menschlicheMasse(figur, 'm');
    const clips = haltungFuer(bank, figur, 'm', true);
    const mix = new T.AnimationMixer(figur);
    const ort = (n: string) => je.get(n)!.getWorldPosition(new T.Vector3());
    mix.clipAction(clips.find(c => c.name === 'Idle')!).play();
    mix.setTime(0);
    const l = ort('foot_l'), r = ort('foot_r');
    assert(Math.abs(Math.abs(l.x - r.x) - abstand) < .002, bau + ' Standbreite');
    assert(Math.abs(l.y - r.y) < .004, bau + ' Knöchelhöhen');
    const mitte = ort('middle_01_l');
    return grad(mitte.clone().sub(ort('hand_l')).angleTo(ort('middle_04_leaf_l').sub(mitte)));
  };
  const vorher = await clip('foerster', .27), probe = await clip('foersterSchnitt', .22);
  assert(probe > 15 && probe < vorher, 'Die Finger sollen leicht gebeugt bleiben');
}
// D1575: bewohnerClips übernimmt bei eigenen Tätigkeitsclips die Standfinger
// auch in andere Clips. Der Förster darf hier nur die gemeinsame Bank benutzen.
assert.equal(foersterstoffGewaehlt(''), false);
assert.equal(foersterstoffGewaehlt('?foersterstoff=3'), false);
assert.equal(foersterstoffGewaehlt('?foersterstoff=4'), true);
assert.equal(foersterstoffStufe('?foersterstoff=4'), 4);
assert.equal(foersterstoffStufe('?foersterstoff=5'), 5);
assert.equal(foersterstoffStufe('?foersterstoff=50'), false);
for (const datei of ['m-foerster-fern.glb', 'm-foerster-fein.glb']) {
  const modell = (await io.read('public/figuren/held/' + datei)).getRoot();
  assert.equal(modell.listAnimations().length, 0, datei + ' hat eigene Clips');
  assert(modell.listNodes().some(n => n.getExtras().bau === 'foerster'));
}
for (const bau of ['foerster', 'foersterSchnitt']) {
  const { figur, netz, je } = await lade('m-foerster-fern.glb');
  netz.userData.bau = bau;
  menschlicheMasse(figur, 'm');
  const vor = haltungFuer(bank, figur, 'm', true, false), nach = haltungFuer(bank, figur, 'm', true, true);
  const folge = haltungFuer(bank, figur, 'm', true, 5);
  assert.equal(haltungFuer(bank, figur, 'm', true, false), vor);
  assert.equal(haltungFuer(bank, figur, 'm', true, 4), nach);
  for (const probe of [nach, folge]) for (const [i, clip] of probe.entries()) {
    if (/^(Axt|Klinge|Speer|Messer|Hirsch)_/.test(clip.name)) assert.equal(clip, bank[i]);
    if (clip === vor[i]) continue;
    for (const [j, spur] of clip.tracks.entries()) {
      if (clip.name === 'Idle' && /^(thumb|index|middle|ring|pinky)_/.test(spur.name)) continue;
      assert.deepEqual(spur, vor[i]!.tracks[j], clip.name + ' ' + spur.name);
    }
  }
  const mix = new T.AnimationMixer(figur);
  for (const s of ['l', 'r']) {
    const hand = (clips: T.AnimationClip[]) => {
      mix.stopAllAction();
      mix.clipAction(clips.find(c => c.name === 'Idle')!).reset().play();
      mix.setTime(.5);
      const ort = (n: string) => je.get(n + '_' + s)!.getWorldPosition(new T.Vector3());
      const zeige = ort('index_01'), mitte = ort('middle_01'), daumen = ort('thumb_04_leaf');
      const naechster = new T.Line3(zeige, ort('index_02')).closestPointToPoint(daumen, true, new T.Vector3());
      return {
        daumen: daumen.distanceTo(naechster),
        breite: ort('index_04_leaf').distanceTo(ort('pinky_04_leaf')),
        beugung: grad(mitte.clone().sub(ort('hand')).angleTo(ort('middle_04_leaf').sub(mitte))),
      };
    };
    const alt = hand(vor), neu = hand(nach);
    // Spielraum um die Knochenachsen als Setzung, je Finger rund 9 mm.
    assert(neu.daumen < alt.daumen, bau + ' Daumen weiter anlegen ' + s);
    assert(neu.daumen >= .018, bau + ' Daumen zu eng ' + s);
    assert(neu.daumen < .035, bau + ' Daumen zu weit ' + s);
    assert(neu.breite < alt.breite, bau + ' Fingerfächer ' + s);
    assert(neu.beugung > 15 && neu.beugung < 60, bau + ' Beugung ' + s);
    const angelegt = hand(folge);
    assert(angelegt.daumen >= .018 && angelegt.daumen < Math.min(.030, neu.daumen), bau + ' Abstand zum Zeigefinger ' + s);
    assert(angelegt.breite < neu.breite, bau + ' Spreizung ' + s);
    assert(angelegt.beugung > 15 && angelegt.beugung < 60, bau + ' lockere Hand ' + s);
    // Mindestabstand der benachbarten Kuppenachsen, je 6 mm als Setzung.
    const kuppen = ['index', 'middle', 'ring', 'pinky'].map(n => je.get(n + '_04_leaf_' + s)!.getWorldPosition(new T.Vector3()));
    for (let i = 1; i < kuppen.length; i++) assert(kuppen[i]!.distanceTo(kuppen[i-1]!) >= .012, bau + ' Kuppen zu eng ' + s);
  }
}
for (const [datei, art] of [['m-waldlaeufer-fein.glb', 'm'], ['w-waldlaeufer-fein.glb', 'w'], ['m-foerster-fern.glb', 'm'], ['w-schmiedin-fern.glb', 'w']] as [string, Koerperart][]) {
  const { figur, netz, je, knochen } = await lade(datei), M = MASSE[art], P = (n: string) => new T.Vector3().setFromMatrixPosition(je.get(n)!.matrixWorld), weit = (a: string, b: string) => P(a).distanceTo(P(b));
  const huellen = new Map([['pelvis', await lade(datei)], ['thigh_l', await lade(datei)]]);
  assert.equal(haltungFuer(bank, figur, art, false), bank, 'ohne Schalter bleibt die Bank dieselbe');
  const clips = haltungFuer(bank, figur, art, true); assert.equal(haltungFuer(bank, figur, art, true), clips, 'je Körperart nur einmal gerechnet');
  assert.equal(haltungFuer(bank, figur, art, true, true), clips, 'ohne Försterkennung bleibt die Haltung gleich');
  menschlicheMasse(figur, art); figur.updateMatrixWorld(true);
  const nah = (a: number, b: number, was: string, t = .002) => assert(Math.abs(a - b) < t, `${datei} ${was}: ${a.toFixed(3)} statt ${b}`);
  nah(weit('upperarm_l', 'upperarm_r'), M.schultern, 'Schultern'); nah(weit('thigh_l', 'thigh_r'), M.hueften, 'Hüften');
  for (const s of ['l', 'r']) { nah(weit('upperarm_' + s, 'lowerarm_' + s), M.oberarm, 'Oberarm'); nah(weit('lowerarm_' + s, 'hand_' + s), M.unterarm, 'Unterarm'); }
  const v = new T.Vector3(); knochen.forEach((b, i) => assert(netz.getVertexPosition(i, v).applyMatrix4(netz.matrixWorld).distanceTo(P(b.name)) < 1e-4, `${datei}: Ecke am Gelenk ${b.name} löst sich`));
  // An der Hüfte rücken alle Stoffschichten gleich weit, egal an welchem Knochen sie hängen.
  const stelle = new T.Vector3(.15, leseBindung(netz.skeleton).get('thigh_l')!.ort.y, .02), schicht = ['pelvis', 'thigh_l'].map(n => { const { figur: f, netz: q, knochen: kn } = huellen.get(n)!; stelle.toArray(q.geometry.getAttribute('position').array as Float32Array, 0); (q.geometry.getAttribute('skinIndex').array as Uint16Array)[0] = kn.findIndex(b => b.name === n); menschlicheMasse(f, art); return new T.Vector3().fromBufferAttribute(q.geometry.getAttribute('position'), 0); });
  assert(schicht[0]!.distanceTo(schicht[1]!) < 1e-4, `${datei}: Jacke und Hose rücken verschieden weit`);
  // Klon und Nahmodell laufen ein zweites Mal durch.
  const sk = netz.skeleton, arm = weit('upperarm_l', 'hand_l'); menschlicheMasse(figur, art); assert.equal(netz.skeleton, sk); const k = clone(figur); menschlicheMasse(k, art); k.updateMatrixWorld(true);
  nah(new T.Vector3().setFromMatrixPosition(k.getObjectByName('upperarm_l')!.matrixWorld).distanceTo(new T.Vector3().setFromMatrixPosition(k.getObjectByName('hand_l')!.matrixWorld)), arm, 'Arm im Klon');
  const mix = new T.AnimationMixer(figur), sohle = leseBindung(sk).get('foot_l')!.ort.y, R = (a: string, b: string) => P(b).sub(P(a)).normalize();
  for (const name of ['Idle', 'Idle_Ruhig']) for (const t of [0, .3, .7]) {
    const c = clips.find(q => q.name === name)!; mix.stopAllAction(); mix.clipAction(c).reset().play(); mix.setTime(t * c.duration); figur.updateMatrixWorld(true);
    for (const s of ['l', 'r']) { nah(P('foot_' + s).y, sohle, `${name}: Sohle ${s}`, .004); const knie = grad(R('thigh_' + s, 'calf_' + s).angleTo(R('calf_' + s, 'foot_' + s))); assert(knie < 22, `${datei} ${name}: Knie ${s} ${knie.toFixed(0)}°`); }
    const ab = Math.abs(P('foot_l').x - P('foot_r').x); assert(ab > .12 && ab < .22, `${datei} ${name}: Füsse ${ab.toFixed(2)} m auseinander`);
    if (name === 'Idle') for (const s of ['l', 'r']) { const o = R('upperarm_' + s, 'lowerarm_' + s), faust = grad(R('hand_' + s, 'middle_01_' + s).angleTo(R('middle_01_' + s, 'middle_04_leaf_' + s))); assert(grad(o.angleTo(new T.Vector3(0, -1, 0))) < STAND.armAb[art] + 5, `${datei}: Arm ${s} steht ab`); assert(faust < 60, `${datei}: Hand ${s} geschlossen, ${faust.toFixed(0)}°`); }
  }
  // Gang: Wer trägt (Fuss unter dem Becken, tief), geht fast gestreckt; die Füsse bleiben in ihrer Bahn, das Becken hebt sich höchstens wie beim Menschen.
  for (const name of ['Walk', 'Koerper_Gang']) {
    const c = clips.find(q => q.name === name)!, vor = bank.find(q => q.name === name)!, N = 24, hoch: number[] = []; let traegt = 0;
    for (let i = 0; i < N; i++) {
      const fuss = [vor, c].map(q => { mix.stopAllAction(); mix.clipAction(q).reset().play(); mix.setTime(i / N * q.duration); figur.updateMatrixWorld(true); return ['l', 'r'].map(s => P('foot_' + s)); });
      hoch.push(P('pelvis').y); fuss[0]!.forEach((p, j) => assert(p.distanceTo(fuss[1]![j]!) < .03, `${datei} ${name}: Fuss verschoben um ${p.distanceTo(fuss[1]![j]!).toFixed(3)} m`));
      for (const s of ['l', 'r']) if (Math.abs(P('foot_' + s).z - P('thigh_' + s).z) < .12 && P('foot_' + s).y <= Math.min(P('foot_l').y, P('foot_r').y)) traegt = Math.max(traegt, grad(R('thigh_' + s, 'calf_' + s).angleTo(R('calf_' + s, 'foot_' + s))));
    }
    assert(traegt < 32, `${datei} ${name}: Standbein ${traegt.toFixed(0)}° gebeugt`); assert(Math.max(...hoch) - Math.min(...hoch) < .06, `${datei} ${name}: Becken wippt`);
  }
  // D1401: Ruhende Hand, vom Zeige- zum kleinen Finger zunehmend geschlossen, kein Finger gestreckt oder zur Faust geballt.
  { const c = clips.find(q => q.name === 'Idle')!; mix.stopAllAction(); mix.clipAction(c).reset().play(); mix.setTime(.3); figur.updateMatrixWorld(true); const O = (n: string) => je.get(n)!.getWorldPosition(new T.Vector3());
    for (const s of ['l', 'r']) { const w = ['index', 'middle', 'ring', 'pinky'].map(f => grad(O(`${f}_02_${s}`).sub(O(`${f}_01_${s}`)).angleTo(O(`${f}_03_${s}`).sub(O(`${f}_02_${s}`))))); assert(w[0]! > 15 && w[0]! < w[1]! && w[1]! < w[2]! && Math.max(...w) < 60, `${datei} Hand ${s}: ${w.map(v => v.toFixed(0))}`); } }
  for (const name of ['Run', 'Koerper_Sprint', 'Koerper_Anlauf']) { const c = clips.find(q => q.name === name)!; for (const u of [0, .25, .5, .75]) { mix.stopAllAction(); mix.clipAction(c).reset().play(); mix.setTime(u * c.duration); const h = je.get('hand_r')!, b0 = leseBindung(sk), r = b0.get('lowerarm_r')!.dreh.clone().invert().multiply(b0.get('hand_r')!.dreh); assert(grad(h.quaternion.angleTo(r)) < 5, `${datei} ${name}: rechte Hand verdreht`); } }
  for (const c of clips) if (/^(Axt|Klinge|Speer|Messer|Hirsch)_/.test(c.name)) assert(bank.includes(c), `${c.name} bleibt, wie er ist`);
  console.log(`✓ ${datei}: Schultern ${(100 * M.schultern).toFixed(1)}, Arm bis Handgelenk ${(100 * (M.oberarm + M.unterarm)).toFixed(1)} cm, Stand geprüft`);
}
// D1728: Die gepackten Bewohner standen nach dem Umbau 27 m hoch da, weil ihr Rückweg in den Bindematrizen verloren ging. Hier zählen die echten Ecken, nicht nur die Gelenke.
{
  const netze = async (datei: string) => {
    const w = (await io.read(`public/figuren/held/${datei}`)).getRoot(), figur = new T.Group(), je = new Map<unknown, T.Bone>();
    const baue = (k: ReturnType<typeof w.listNodes>[number], e: T.Object3D): void => {
      const b = new T.Bone(); b.name = k.getName(); b.position.fromArray(k.getTranslation()); b.quaternion.fromArray(k.getRotation()); b.scale.fromArray(k.getScale()); je.set(k, b); e.add(b); k.listChildren().forEach(c => baue(c, b)); };
    w.listScenes()[0]!.listChildren().forEach(k => baue(k, figur));
    const haeute: T.SkinnedMesh[] = [];
    for (const k of w.listNodes()) { const haut = k.getSkin(), netz = k.getMesh(); if (!haut || !netz) continue;
      const sk = new T.Skeleton(haut.listJoints().map(j => je.get(j)!), haut.listJoints().map((_, i) => new T.Matrix4().fromArray(haut.getInverseBindMatrices()!.getElement(i, []))));
      for (const p of netz.listPrimitives()) { const g = new T.BufferGeometry(), feld = (n: string, z: number) => { const a = p.getAttribute(n)!, roh: number[] = []; for (let i = 0; i < a.getCount(); i++) roh.push(...a.getElement(i, [])); return new T.BufferAttribute(new Float32Array(roh), z); };
        g.setAttribute('position', feld('POSITION', 3)); g.setAttribute('skinIndex', feld('JOINTS_0', 4)); g.setAttribute('skinWeight', feld('WEIGHTS_0', 4)); const m = new T.SkinnedMesh(g); figur.add(m); m.bind(sk, new T.Matrix4()); haeute.push(m); } }
    return { figur, haeute };
  };
  const kasten = ({ figur, haeute }: Awaited<ReturnType<typeof netze>>) => { figur.updateMatrixWorld(true); const b = new T.Box3(), v = new T.Vector3(); for (const m of haeute) for (let i = 0; i < m.geometry.getAttribute('position').count; i++) b.expandByPoint(m.getVertexPosition(i, v)); return b; };
  for (const datei of ['m-bauer-leicht.glb', 'm-waldlaeufer-leicht.glb', 'w-bauer-leicht.glb', 'w-waldlaeufer-leicht.glb', 'm-wirt-fern.glb', 'w-magd-fern.glb']) {
    const f = await netze(datei), vor = kasten(f); menschlicheMasse(f.figur, datei[0] as Koerperart); const nach = kasten(f);
    assert(vor.max.y > 1.6 && vor.max.y < 1.95, `${datei}: Datei ${vor.max.y.toFixed(2)} m`);
    assert(Math.abs(nach.max.y - vor.max.y) < .005 && Math.abs(nach.min.y - vor.min.y) < .005, `${datei}: nach dem Körpermaß ${nach.min.y.toFixed(2)} bis ${nach.max.y.toFixed(2)} m`);
    const clone_ = clone(f.figur) as T.Group; menschlicheMasse(clone_, datei[0] as Koerperart); const haeute: T.SkinnedMesh[] = []; clone_.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh) haeute.push(o as T.SkinnedMesh); });
    assert(Math.abs(kasten({ figur: clone_, haeute }).max.y - nach.max.y) < 1e-3, `${datei}: Klon ändert sich noch einmal`);
  }
}
