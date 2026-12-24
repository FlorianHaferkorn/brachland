/**
 * D951: Wer fällt, liegt am Boden. Gespielt wird der echte Clip `Death` aus der Datei des Spiels, auf ebenem Boden und
 * auf Hängen in mehreren Richtungen; geprüft werden die Höhen der Knochen über dem Gelände.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { findeLiegende, legeAufBoden } from '../src/figur/niederlage.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene, animations } = await lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/held-clips.glb')).buffer, '');
// D955: `DAZU=<glb>` legt Clips über die alten; Vorgabe sind die nach Aufnahmen, wie im Spiel (D1246). `DAZU=` prüft die alten.
const DAZU = process.env.DAZU ?? 'public/figuren/held/held-clips-video.glb', neu = DAZU ? (await lader.parseAsync(Uint8Array.from(readFileSync(DAZU)).buffer, '')).animations : [];
const clip = [...neu, ...animations].find(c => c.name === 'Death')!, mixer = new THREE.AnimationMixer(scene), tod = mixer.clipAction(clip);
tod.setLoop(THREE.LoopOnce, 1); tod.clampWhenFinished = true; tod.play();
const gruppe = new THREE.Group(), halter = new THREE.Group(); gruppe.add(halter); halter.add(scene);
const liegende = findeLiegende(scene)!; assert(liegende); assert.deepEqual([liegende.oben.length, liegende.mitte.length, liegende.unten.length, liegende.arme.length], [2, 3, 4, 2], 'alle Auflagepunkte gefunden');
assert.equal(findeLiegende(new THREE.Group()), null, 'fremdes Skelett');

const v = new THREE.Vector3(), LEIB = ['pelvis', 'spine_03', 'Head', 'foot_l', 'foot_r', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r'];
type Boden = (x: number, z: number) => number;
const hoehen = (h: Boden) => LEIB.map(n => { scene.getObjectByName(n)!.getWorldPosition(v); return v.y - h(v.x, v.z); });
const pose = (t: number) => { tod.time = t * clip.duration * 0.9999; mixer.update(0); halter.position.set(0, 0, 0); halter.quaternion.identity(); halter.updateWorldMatrix(true, true); };

// Gegenprobe: Ohne die Auflage liegt sie in der Luft. Hält der Clip das Becken eines Tages selbst unten, ist `niederlage.ts` überflüssig.
gruppe.position.set(0, 0, 0); pose(1);
if (DAZU) assert(!animations.includes(clip) && hoehen(() => 0)[0]! < 0.2, 'der Sturz nach der Aufnahme bringt das Becken selbst zu Boden');
else assert(Math.min(...hoehen(() => 0)) > 0.5, 'der Clip allein lässt den Leib in der Luft');

for (const grad of [0, 10, 20, 30]) for (const gier of [0, 1, 2.2, 3.5, 5]) {
  const s = Math.tan(grad * Math.PI / 180), h: Boden = (x, z) => 3 + s * (0.6 * x + 0.8 * z), wo = `${grad}° Hang, Blick ${gier}`;
  gruppe.position.set(4, h(4, -7), -7); gruppe.rotation.y = gier;
  let vor: number | null = null, vorFuss: number | null = null;
  for (let i = 0; i <= 80; i++) {
    pose(i / 80); legeAufBoden(liegende, halter, h);
    const alle = hoehen(h), fuesse = Math.max(alle[3]!, alle[4]!);
    // Kein Sprung: 80 Bilder auf 1,33 s, also 60 Bilder je Sekunde. Freier Fall aus 0,93 m endet bei 4,3 m/s (7 cm je Bild).
    if (vor !== null) assert(Math.abs(alle[0]! - vor) < 0.09, `${wo}, Bild ${i}: Becken springt um ${(alle[0]! - vor).toFixed(3)} m`);
    if (vorFuss !== null) assert(Math.abs(fuesse - vorFuss) < 0.09, `${wo}, Bild ${i}: Fuss springt um ${(fuesse - vorFuss).toFixed(3)} m`);
    vor = alle[0]!; vorFuss = fuesse;
    if (i < 80) continue;
    assert(Math.max(...alle) < 0.3, `${wo}: liegt auf (${alle.map(x => x.toFixed(2))})`);
    assert(Math.min(...alle) > 0.02, `${wo}: nicht in der Erde (${alle.map(x => x.toFixed(2))})`);
  }
}
// Im Stand ändert die Auflage nichts.
gruppe.position.set(0, 0, 0); gruppe.rotation.y = 0; pose(0);
assert(Math.abs(legeAufBoden(liegende, halter, () => 0)) < 0.02, 'im Stand kein Versatz');
// Jedes Bild neu gerechnet, nicht aufaddiert.
pose(1); const a = legeAufBoden(liegende, halter, () => 0); pose(1); assert.equal(legeAufBoden(liegende, halter, () => 0), a);

// D955: Knochenhöhen allein täuschen. Mit einer festen Dicke je Knochen schwebte das Becken 8 cm und die Ferse 11 cm über dem
// Boden. Gemessen wird darum die Haut der ganzen Gestalt, eben und am Hang, für die Spielfigur und einen Gegner.
(globalThis as { self?: unknown }).self ??= globalThis; // der Lader erwartet einen Browser
const warnen = console.warn, fehler = console.error; console.warn = console.error = () => {}; // Bilder kann Node nicht laden, hier zählt nur die Form
const GEGEND = { Schulter: /^(spine_03|Head)$/, Becken: /^(pelvis|thigh_[lr])$/, Fuss: /^(foot|calf)_[lr]$/ };
for (const datei of ['w-waldlaeufer', 'm-waldlaeufer']) {
  const gestalt = (await lader.parseAsync(Uint8Array.from(readFileSync(`public/figuren/held/${datei}.glb`)).buffer, '')).scene;
  const g = new THREE.Group(), ha = new THREE.Group(), netze: THREE.SkinnedMesh[] = []; g.add(ha); ha.add(gestalt);
  gestalt.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !/^Haar_|_fern$/.test(o.name)) netze.push(o as THREE.SkinnedMesh); });
  const lg = findeLiegende(gestalt)!, m = new THREE.AnimationMixer(gestalt), a = m.clipAction(clip); a.play(); a.time = clip.duration * 0.9999;
  assert([...lg.oben, ...lg.mitte, ...lg.unten].every(x => x.haut?.length), `${datei}: jeder tragende Knochen kennt seine Haut`);
  for (const [grad, gier] of [[0, 0], [15, 1.6], [30, 0], [30, 3.1]] as const) {
    const s = Math.tan(grad * Math.PI / 180), h: Boden = (_x, z) => s * z; g.rotation.y = gier;
    m.update(0); ha.position.set(0, 0, 0); ha.quaternion.identity(); legeAufBoden(lg, ha, h); g.updateMatrixWorld(true);
    const tief: Record<string, number> = { Schulter: Infinity, Becken: Infinity, Fuss: Infinity };
    for (const n of netze) { n.skeleton.update(); const { position: p, skinIndex: si, skinWeight: sw } = n.geometry.attributes;
      for (let i = 0; i < p!.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (sw!.getComponent(i, k) > w) { w = sw!.getComponent(i, k); b = si!.getComponent(i, k); }
        const wo = Object.entries(GEGEND).find(([, r]) => r.test(n.skeleton.bones[b]!.name))?.[0]; if (!wo) continue;
        n.getVertexPosition(i, v).applyMatrix4(n.matrixWorld); tief[wo] = Math.min(tief[wo]!, (v.y - h(v.x, v.z)) * Math.cos(grad * Math.PI / 180)); } }
    for (const [wo, y] of Object.entries(tief)) assert(y > -0.03 && y < 0.05, `${datei}, ${grad}° Hang: ${wo} liegt auf (Haut ${(y * 100).toFixed(1)} cm über dem Boden)`);
  }
}
console.warn = warnen; console.error = fehler;
console.log('niederlage: 20 Lagen am Hang, Auflage, Haut zweier Gestalten, kein Sprung, Gegenprobe — ok' + (DAZU ? ` (${DAZU})` : ''));
