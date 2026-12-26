/**
 * BRACHLAND — Bewegungen aus echten Aufnahmen (D1331), gemessen an der ausgelieferten `held-clips-aufnahmen.glb` mit den
 * Funktionen der Laufzeit: Tempo je Doppelschritt, Bodenhaftung, Übergang der Doppelschritte, Flug nach der Schwerkraft,
 * Naht der Schleife, gestreckte Knie. `BERICHT=1` druckt die Messwerte.
 */
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { gangStufen, neueSchrittrichtung, schrittRichtung } from '../src/figur/fortbewegung.js';
import { Koerperfein, PosenTraegheit, messeGang, sammleKnochen, type FeinEingabe } from '../src/figur/laufzeit.js';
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
// D1332: Laufen am Hang. Der Körper soll ohne Stoss steigen, der Fuss auf dem Boden bleiben.
const amHang = (name: string, tempo: number, steigung: number, hang: boolean, stufe = 0) => {
  const gruppe = new THREE.Group(); gruppe.add(wurzel);
  const m = new THREE.AnimationMixer(wurzel); m.clipAction(clips.get(name)!).play(); m.update(0);
  const ruhe = messeGang(wurzel, clips.get('Idle')!, fuesse, g.standHoehe).tief;
  const fein = new Koerperfein(wurzel, RIG_MENSCH, ruhe), hoehe = (_x: number, z: number) => -steigung * z + stufe * (Math.floor(-z / .7) * 37 % 10) / 10, dt = 1 / 60;
  const e: FeinEingabe = { gier: 0, tempo, rennen: 8.5, straff: 0, fokus: null, steht: false, hoeheAn: hoehe, fuesse: true, halten: true, staerke: 1, weite: 1, hang };
  const y: number[] = []; let tief = 0, luft = 0;
  for (let i = 0; i < 240; i++) {
    m.update(dt); gruppe.position.z = -tempo * i * dt; gruppe.position.y = hoehe(0, gruppe.position.z);
    fein.schritt(dt, e); gruppe.updateMatrixWorld(true); fein.knochen(dt, e); gruppe.updateMatrixWorld(true);
    if (i < 90) continue;
    y.push(holen('pelvis').getWorldPosition(new THREE.Vector3()).y + steigung * gruppe.position.z);
    const sohlen = sohle.ballen.map(b => { const p = b.getWorldPosition(new THREE.Vector3()); return p.y - hoehe(0, p.z); });
    tief = Math.min(tief, ...sohlen); luft = Math.max(luft, Math.min(...sohlen));
  }
  m.stopAllAction(); m.uncacheRoot(wurzel); gruppe.remove(wurzel); wurzel.position.y = 0;
  let ruck = 0; for (let i = 2; i + 2 < y.length; i++) ruck = Math.max(ruck, Math.abs(y[i + 2] - 2 * y[i] + y[i - 2]));
  return { ruck: ruck * 100, weg: (Math.max(...y) - Math.min(...y)) * 100, tief: tief * 100, luft: luft * 100 };
};
for (const [name, tempo] of [['Auf_Lauf', 4.23], ['Koerper_Sprint', 8.47]] as const) for (const [s, stufe] of [[0, 0], [.35, 0], [.6, 0], [-.35, 0], [.35, .12]]) {
  const alt = amHang(name, tempo, s, false, stufe), neu = amHang(name, tempo, s, true, stufe);
  if (process.env.BERICHT) for (const [w, v] of [['alt', alt], ['neu', neu]] as const) console.log(`  ${name} ${(s * 100).toFixed(0)} %${stufe ? ' uneben' : ''} ${w}: Beckenruck ${v.ruck.toFixed(1)} cm, Beckenhub ${v.weg.toFixed(1)} cm, Ballen am tiefsten ${v.tief.toFixed(1)} cm, höchster unterer Ballen ${v.luft.toFixed(1)} cm`);
  const wo = `${name} ${(s * 100).toFixed(0)} %${stufe ? ' uneben' : ''}`;
  if (s === 0) pruefe(`${wo}: in der Ebene ändert sich nichts`, Math.abs(alt.ruck - neu.ruck) < .05 && Math.abs(alt.weg - neu.weg) < .05);
  pruefe(`${wo}: der Schuh sinkt höchstens ${stufe ? 6 : 1.5} cm ein (${neu.tief.toFixed(1)}, vorher ${alt.tief.toFixed(1)})`, neu.tief > (stufe ? -6 : -1.5));
  pruefe(`${wo}: Beckenruck ${neu.ruck.toFixed(1)} cm (vorher ${alt.ruck.toFixed(1)})`, stufe ? neu.ruck < alt.ruck * .75 : neu.ruck < (Math.abs(s) > .5 ? 5.5 : 4));
}
{ // D1333: Beine in Laufrichtung, Blick beim Ziel.
  const w = FIGUR.schrittrichtung, G = Math.PI / 180;
  for (let a = -180; a <= 180; a += 15) {
    const r = schrittRichtung(neueSchrittrichtung(), a * G, w), weg = r.huefte + r.rest + (r.rueck ? Math.PI : 0);
    pruefe(`Schritt ${a}°: Hüfte und Füsse ergeben zusammen die Laufrichtung, die Hüfte höchstens ${w.huefteMaxGrad}°`,
      Math.abs(Math.sin(weg - a * G)) < 1e-6 && Math.cos(weg - a * G) > .999 && Math.abs(r.huefte) <= w.huefteMaxGrad * G + 1e-9 && r.rueck === (Math.abs(a) > w.rueckAbGrad + w.spielGrad));
  }
  const s = neueSchrittrichtung(); let wechsel = 0, vor = false;
  for (let i = 0; i < 200; i++) { schrittRichtung(s, (w.rueckAbGrad + 5 * Math.sin(i)) * G, w); if (s.rueck !== vor) wechsel++; vor = s.rueck; }
  pruefe(`Seitschritt an der Grenze flackert nicht (${wechsel} Wechsel)`, wechsel <= 1);
  // Am Skelett: Der Standfuss bleibt am Boden, wohin auch immer die Figur neben dem Blick her läuft.
  for (const a of [0, 45, 90, -90, 135, 180]) for (const an of [false, true]) {
    const gruppe = new THREE.Group(); gruppe.add(wurzel);
    const c = clips.get('Auf_Lauf')!, m = new THREE.AnimationMixer(wurzel), akt = m.clipAction(c); akt.play(); m.update(0);
    const fein = new Koerperfein(wurzel, RIG_MENSCH, messeGang(wurzel, clips.get('Idle')!, fuesse, g.standHoehe).tief), dt = 1 / 60, v = 4.23;
    const r = an ? schrittRichtung(neueSchrittrichtung(), a * G, w) : null;
    const e: FeinEingabe = { gier: 0, tempo: v, rennen: 8.5, straff: 0, fokus: null, steht: false, hoeheAn: () => 0, fuesse: true, halten: true, staerke: 1, weite: 1, hang: an, schrittHuefte: r?.huefte, schrittQuer: r?.rest };
    const tr = new PosenTraegheit(sammleKnochen(wurzel)), tiefst = Math.min(...orte(c, ['ball_l', 'ball_r']).flatMap(p => p.map(q => q.y))) + .012; akt.play();
    const wege: number[] = []; let vorher: THREE.Vector3[] | null = null, schulter = 0;
    for (let i = 0; i < 240; i++) {
      const zeit = i * dt * (r?.rueck ? -1 : 1); akt.time = ((zeit % c.duration) + c.duration) % c.duration; m.update(0); tr.nachMixer(dt);
      gruppe.position.set(-Math.sin(a * G) * v * i * dt, 0, -Math.cos(a * G) * v * i * dt);
      gruppe.rotation.y = fein.schritt(dt, e).huefte; gruppe.updateMatrixWorld(true); fein.knochen(dt, e); tr.ende(); gruppe.updateMatrixWorld(true);
      const jetzt = sohle.ballen.map(b => b.getWorldPosition(new THREE.Vector3()));
      if (i > 90 && vorher) for (let j = 0; j < 2; j++) if (jetzt[j].y < tiefst && vorher[j].y < tiefst) wege.push(Math.hypot(jetzt[j].x - vorher[j].x, jetzt[j].z - vorher[j].z) / dt);
      vorher = jetzt;
      if (i > 90) { const l = holen('upperarm_l').getWorldPosition(new THREE.Vector3()), q = holen('upperarm_r').getWorldPosition(new THREE.Vector3()); schulter += Math.atan2(-(q.z - l.z), q.x - l.x) / 149; }
    }
    m.stopAllAction(); m.uncacheRoot(wurzel); gruppe.remove(wurzel); wurzel.position.y = 0;
    wege.sort((x, y) => x - y); const mitte = wege[Math.floor(wege.length / 2)] ?? NaN;
    if (process.env.BERICHT) console.log(`  Lauf ${a}° neben dem Blick, ${an ? 'neu' : 'alt'}: Standfuss ${mitte.toFixed(2)} m/s (${wege.length}), Schultern ${(schulter / G).toFixed(0)}° neben dem Ziel`);
    if (an) pruefe(`Lauf ${a}° neben dem Blick: Standfuss rutscht nicht (${mitte.toFixed(2)} m/s)`, mitte < .6);
  }
}
console.log(`Aufnahmeclips: ${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
