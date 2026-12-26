/** D1400 — Menschliche Maße und Haltung: Längen, Winkel, Sohlen am Boden, Kleid folgt den Knochen, zweimal anlegen ändert nichts. Lauf: `npx tsx tests/koerpermass.test.ts`. */
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BAUTEN, haltungFuer, koerperGewaehlt, leseBindung, MASSE, menschlicheMasse, STAND, type Koerperart } from '../src/spieler/koerpermass.js';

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
for (const [datei, art] of [['m-waldlaeufer-fein.glb', 'm'], ['w-waldlaeufer-fein.glb', 'w'], ['m-foerster-fern.glb', 'm'], ['w-schmiedin-fern.glb', 'w']] as [string, Koerperart][]) {
  const { figur, netz, je, knochen } = await lade(datei), M = MASSE[art], P = (n: string) => new T.Vector3().setFromMatrixPosition(je.get(n)!.matrixWorld), weit = (a: string, b: string) => P(a).distanceTo(P(b));
  const huellen = new Map([['pelvis', await lade(datei)], ['thigh_l', await lade(datei)]]);
  assert.equal(haltungFuer(bank, figur, art, false), bank, 'ohne Schalter bleibt die Bank dieselbe');
  const clips = haltungFuer(bank, figur, art, true); assert.equal(haltungFuer(bank, figur, art, true), clips, 'je Körperart nur einmal gerechnet');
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
