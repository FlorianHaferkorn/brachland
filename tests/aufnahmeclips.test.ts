/**
 * BRACHLAND — Bewegungen aus echten Aufnahmen (D1331), gemessen an der ausgelieferten `held-clips-aufnahmen.glb` mit den
 * Funktionen der Laufzeit: Tempo je Doppelschritt, Bodenhaftung, Übergang der Doppelschritte, Flug nach der Schwerkraft,
 * Naht der Schleife, gestreckte Knie. `BERICHT=1` druckt die Messwerte.
 */
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { gangStufen } from '../src/figur/fortbewegung.js';
import { messeGang } from '../src/figur/laufzeit.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { FIGUR } from '../src/figur/werte.js';
import { ersterZyklus } from '../src/spieler/aufnahmen.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean) => { if (ok) gut++; else { schlecht++; console.log(`  ✗ ${name}`); } };
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const knochen = new Map<string, THREE.Object3D>(), clips = new Map<string, THREE.AnimationClip>(), wurzel = new THREE.Group();
for (const datei of ['held-clips.glb', 'held-clips-aufnahmen.glb']) {
  const d = await io.read(`public/figuren/held/${datei}`), alle = d.getRoot().listNodes();
  if (!knochen.size) {
    for (const n of alle) {
      const o = new THREE.Bone(); o.name = n.getName();
      o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); knochen.set(o.name, o);
    }
    for (const n of alle) for (const c of n.listChildren()) knochen.get(n.getName())!.add(knochen.get(c.getName())!);
    for (const o of knochen.values()) if (!o.parent) wurzel.add(o);
  }
  for (const a of d.getRoot().listAnimations()) {
    const spuren = a.listChannels().map(c => {
      const s = c.getSampler()!, zeit = [...s.getInput()!.getArray()!].map(Number), aus = s.getOutput()!, wert: number[] = [];
      for (let i = 0; i < aus.getCount(); i++) wert.push(...aus.getElement(i, []) as number[]);
      const n = c.getTargetNode()!.getName(), p = c.getTargetPath();
      return p === 'rotation' ? new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, zeit, wert)
        : new THREE.VectorKeyframeTrack(`${n}.${p === 'scale' ? 'scale' : 'position'}`, zeit, wert);
    });
    clips.set(a.getName(), new THREE.AnimationClip(a.getName(), -1, spuren));
  }
}
const g = FIGUR.gang, holen = (n: string) => knochen.get(n)!;
const fuesse = RIG_MENSCH.beine.map(b => holen(b.fuss)), sohle = { ballen: RIG_MENSCH.beine.map(b => holen(b.ballen!)), mass: g.sohle };
/** Gelenkorte über einen Clip, `rate` Bilder/s. */
const orte = (clip: THREE.AnimationClip, namen: string[], rate = 120) => {
  const m = new THREE.AnimationMixer(wurzel); m.clipAction(clip).play();
  const aus = Array.from({ length: Math.round(clip.duration * rate) }, (_, i) => { m.setTime(i / rate); wurzel.updateMatrixWorld(true); return namen.map(n => holen(n).getWorldPosition(new THREE.Vector3())); });
  m.stopAllAction(); m.uncacheRoot(wurzel); return aus;
};

for (const a of g.aufnahmen) pruefe(`${a.clip}: in der Datei`, clips.has(a.clip));
const gaenge = g.aufnahmen.map(a => {
  const c = clips.get(a.clip)!, m = messeGang(wurzel, ersterZyklus(c, a.zyklen), fuesse, g.standHoehe, 64, sohle);
  if (process.env.BERICHT) console.log(`  ${a.clip}: ${m.tempo?.toFixed(2)} m/s, Kontaktmitte ${m.standMitte?.toFixed(2)}, ${(c.duration / a.zyklen).toFixed(2)} s je Doppelschritt`);
  pruefe(`${a.clip}: gemessen ${m.tempo?.toFixed(2)} m/s = ${a.tempo} (±3 %)`, m.tempo !== null && Math.abs(m.tempo / a.tempo - 1) <= .03);
  return { tempo: m.tempo!, dauer: c.duration / a.zyklen };
});
{
  const lauf = gangStufen(BEWEGUNG.laufen.gehen, gaenge, g);
  pruefe('Laufschritt 4,2 m/s: fast nur der aufgenommene Lauf, Rate und Weite auf 3 % bei 1, kein Gleiten',
    lauf.rennen > .97 && Math.abs(lauf.rate * gaenge[1].dauer - 1) < .03 && Math.abs(lauf.weite - 1) < .03 && Math.abs(lauf.gleiten) < 1e-6);
}
for (const name of ['Auf_Gang', 'Auf_Lauf', 'Auf_Stand']) {
  const c = clips.get(name); pruefe(`${name}: in der Datei`, !!c); if (!c) continue;
  pruefe(`${name}: alle Werte endlich`, c.tracks.every(t => t.values.every(Number.isFinite)));
  pruefe(`${name}: Schleife schliesst`, c.tracks.every(t => { const k = t.getValueSize(), e = t.values.length - k; let gl = 0, ge = 0; for (let i = 0; i < k; i++) { gl = Math.max(gl, Math.abs(t.values[i] - t.values[e + i])); ge = Math.max(ge, Math.abs(t.values[i] + t.values[e + i])); } return Math.min(gl, k === 4 ? ge : gl) < 2e-3; }));
  const o = orte(c, ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']);
  const beuge = Math.min(...o.flatMap(p => [0, 3].map(k => p[k + 1].clone().sub(p[k]).angleTo(p[k + 2].clone().sub(p[k + 1])) * 180 / Math.PI)));
  if (process.env.BERICHT) console.log(`  ${name}: kleinste Kniebeugung ${beuge.toFixed(1)}°`);
  pruefe(`${name}: das Knie streckt sich (kleinste Beugung ${beuge.toFixed(1)}°, 0 bis 14°)`, beuge > .5 && beuge < 14);
}
{ // Die Aufnahme muss zur Schwerkraft passen: zu schnell beschriftete Aufnahmen (CMU 141, 143) fallen fast dreimal so schnell.
  const c = clips.get('Auf_Lauf')!, o = orte(c, ['pelvis', 'spine_03', 'Head', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'upperarm_l', 'upperarm_r', 'hand_l', 'hand_r']);
  const G = [.2, .26, .08, .06, .06, .07, .07, .03, .03, .03, .03, .02, .02], s = o.map(p => p.reduce((a, v, i) => a + v.y * G[i], 0)), n = s.length, b = 8;
  const fall = s.map((_, i) => -(s[(i + b) % n] - 2 * s[i] + s[(i - b + n) % n]) / (b / 120) ** 2).sort((x, y) => y - x)[Math.round(n * .05)];
  if (process.env.BERICHT) console.log(`  Auf_Lauf: stärkster Fall ${fall.toFixed(1)} m/s²`);
  pruefe(`Auf_Lauf: fällt in der Flugphase mit ${fall.toFixed(1)} m/s² (7 bis 13)`, fall > 7 && fall < 13);
}
console.log(`Aufnahmeclips: ${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
