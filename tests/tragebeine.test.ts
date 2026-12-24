/**
 * D945: In den Trage-Clips stehen die Beinkanäle still. three.js schreibt einen Knochen nur, wenn sich sein Clipwert ändert;
 * die Fusskorrektur am Hang darf sich darum bei der Spielfigur nicht von Bild zu Bild aufaddieren (wie D926 bei der Magd).
 */
import { test } from 'node:test';
import { ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { Koerperfein, PosenTraegheit, type FeinEingabe } from '../src/figur/laufzeit.js';
import { loeseFuesse, neuerFussZustand, setzeFuesse } from '../src/spieler/fussik.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + p)).buffer, '');
const { animations } = await lade('held-clips.glb');

/** Nach dem Einschwingen: grösster Sprung eines Beinknochens von Bild zu Bild (Grad) und höchster Knöchel über dem Hang (m). */
async function steht(clip: string, gefaelle: number, weg: 'fein' | 'alt' | 'ohneLoesen'): Promise<{ sprung: number; hoch: number }> {
  const f = (await lade('w-waldlaeufer-leicht.glb')).scene, gruppe = new THREE.Group(); gruppe.add(f);
  const k = (n: string) => f.getObjectByName(n)!, beine = { ol: k('thigh_l'), ul: k('calf_l'), fl: k('foot_l'), or: k('thigh_r'), ur: k('calf_r'), fr: k('foot_r') };
  const knochen: THREE.Object3D[] = []; f.traverse(o => { if ((o as THREE.Bone).isBone) knochen.push(o); });
  const m = new THREE.AnimationMixer(f), sohle = baueSohlenkontakt(f), hang = (x: number) => gefaelle * x, z = neuerFussZustand(), dt = 1 / 60;
  const fein = new Koerperfein(f, RIG_MENSCH), traegheit = new PosenTraegheit(knochen);
  const e: FeinEingabe = { gier: 0, tempo: 0, rennen: 6, straff: .5, fokus: null, steht: true, hoeheAn: hang, fuesse: true, halten: true, staerke: 1, weite: 1 };
  m.clipAction(animations.find(c => c.name === clip)!).play();
  const alle = Object.values(beine), vor = alle.map(() => new THREE.Quaternion()), q = new THREE.Quaternion(), p = new THREE.Vector3(); let sprung = 0, hoch = 0;
  for (let i = 0; i < 300; i++) {
    if (weg === 'alt') loeseFuesse(beine, z);
    m.update(dt);
    if (weg === 'fein') traegheit.nachMixer(dt);
    sohle?.liesSchritt();
    if (weg === 'fein') { fein.schritt(dt, e); fein.knochen(dt, e); } else setzeFuesse(beine, f, hang, z, dt, true);
    sohle?.setze(hang, dt, true);
    if (weg === 'fein') traegheit.ende();
    alle.forEach((b, j) => { b.getWorldQuaternion(q); if (i > 60) sprung = Math.max(sprung, q.angleTo(vor[j]) * 180 / Math.PI); vor[j].copy(q); });
    if (i > 60) for (const b of [beine.fl, beine.fr]) { b.getWorldPosition(p); hoch = Math.max(hoch, p.y - hang(p.x)); }
  }
  return { sprung, hoch };
}

const CLIPS = ['Axt_Trage', 'Messer_Trage', 'Speer_Trage'];
for (const weg of ['fein', 'alt'] as const) test(`Beine stehen am Hang: ${weg === 'fein' ? 'Vorgabe' : '?figurfein=0'}`, async () => {
  for (const clip of [...CLIPS, 'Idle']) for (const g of [.1, .3]) {
    const s = await steht(clip, g, weg); ok(s.sprung < 1 && s.hoch < .15, `${clip} auf ${g * 100} %: ${s.sprung.toFixed(1)} Grad, Knöchel ${s.hoch.toFixed(2)} m`);
  }
});
test('Ohne Rücksetzung klappt das Bein hoch: die Prüfung greift', async () => {
  for (const clip of CLIPS) ok((await steht(clip, .3, 'ohneLoesen')).hoch > 1, clip);
});
test('Der alte Weg im Spiel setzt vor dem Mixer zurück', () => {
  ok(/loeseFuesse\(beine, fuss\.current\);\s*mixer\.update\(Math\.min\(dt, 0\.1\) \* ZEITLUPE\)/.test(readFileSync('src/scenes/RegionsSzene.tsx', 'utf8')));
});

test('D957: Das Becken sinkt um `tiefer`, die Füsse bleiben stehen und die Knie beugen', async () => {
  const lage = async (tiefer: number) => {
    const f = (await lade('w-waldlaeufer-leicht.glb')).scene, m = new THREE.AnimationMixer(f), dt = 1 / 60;
    const knochen: THREE.Object3D[] = []; f.traverse(o => { if ((o as THREE.Bone).isBone) knochen.push(o); });
    new THREE.Group().add(f); const fein = new Koerperfein(f, RIG_MENSCH), traegheit = new PosenTraegheit(knochen);
    const e: FeinEingabe = { gier: 0, tempo: 0, rennen: 6, straff: .5, fokus: null, steht: true, hoeheAn: () => 0, fuesse: true, halten: true, staerke: 1, weite: 1, tiefer };
    m.clipAction(animations.find(c => c.name === 'Klinge_Stand')!).play();
    const ort = (n: string) => f.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 120; i++) { m.update(dt); traegheit.nachMixer(dt); fein.schritt(dt, e); fein.knochen(dt, e); if (i < 119) traegheit.ende(); }
    f.updateMatrixWorld(true);
    return { becken: ort('pelvis').y, fuesse: [ort('foot_l'), ort('foot_r')] };
  };
  const hoch = await lage(0), tief = await lage(.1), weg = hoch.fuesse.map((a, i) => a.distanceTo(tief.fuesse[i]));
  ok(Math.abs(hoch.becken - tief.becken - .1) < .01, `Becken ${(hoch.becken - tief.becken).toFixed(3)} m tiefer`);
  ok(Math.max(...weg) < .015, `Füsse wandern ${weg.map(w => w.toFixed(3)).join(' / ')} m`);
});
