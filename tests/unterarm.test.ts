/** D1351 — Der Unterarm dreht sich mit der Hand: Ruhe bleibt Ruhe, die Drehung verteilt sich, nichts schnürt ein. Lauf: `npx tsx tests/unterarm.test.ts`. */
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Drallknochen, anteile, drehtMit } from '../src/spieler/unterarm.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean, mehr = '') => { if (ok) gut++; else { schlecht++; console.error(`FEHLER ${name} ${mehr}`); } };
/** Ein Ärmel als Röhre: Radius 4 cm, 25 cm lang, am Handgelenk zur Hand hin überblendet. */
function arm(s: 'r' | 'l') {
  const g = new THREE.Group(), a = new THREE.Bone(), h = new THREE.Bone(), v = new THREE.Vector3(); a.name = `lowerarm_${s}`; h.name = `hand_${s}`; h.position.y = 0.25; h.quaternion.setFromEuler(new THREE.Euler(0.05, 0.1, -0.08)); a.add(h); g.add(a);
  const geo = new THREE.CylinderGeometry(0.04, 0.04, 0.27, 24, 27, true).translate(0, 0.135, 0), n = geo.attributes.position.count, j = new Uint8Array(n * 4), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = THREE.MathUtils.smoothstep(v.fromBufferAttribute(geo.attributes.position, i).y, 0.21, 0.27); j.set([0, 1, 0, 0], i * 4); w.set([1 - t, t, 0, 0], i * 4); }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  const m = new THREE.SkinnedMesh(geo); g.add(m); g.updateMatrixWorld(true); m.bind(new THREE.Skeleton([a, h]), new THREE.Matrix4());
  return { g, h, m };
}
/** Kleinster Radius der verformten Röhre, Meter. */
const enge = (m: THREE.SkinnedMesh) => { const v = new THREE.Vector3(); let r = 9; m.skeleton.update(); for (let i = 0; i < m.geometry.attributes.position.count; i++) { m.getVertexPosition(i, v); r = Math.min(r, Math.hypot(v.x, v.z)); } return r; };
for (const s of ['r', 'l'] as const) {
  const alt = arm(s), neu = arm(s), v = new THREE.Vector3(), u = new THREE.Vector3(); drehtMit(neu.g); neu.g.updateMatrixWorld(true); neu.m.skeleton.update();
  let ab = 0; for (let i = 0; i < neu.m.geometry.attributes.position.count; i++) ab = Math.max(ab, neu.m.getVertexPosition(i, v).distanceTo(u.fromBufferAttribute(neu.m.geometry.attributes.position, i)));
  pruefe(`${s}: Ruhelage unverändert`, ab < 1e-4, `${ab}`);
  const q = neu.h.quaternion.clone(), v0 = s === 'r' ? 1 : -1;
  for (const grad of [50, 90, 130]) {
    for (const x of [alt, neu]) { x.h.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), v0 * grad * Math.PI / 180).multiply(q); x.g.updateMatrixWorld(true); }
    pruefe(`${s}: ${grad}° schnüren den Ärmel nicht ein`, enge(neu.m) > 0.033 && enge(neu.m) > enge(alt.m), `neu ${(enge(neu.m) * 100).toFixed(1)} alt ${(enge(alt.m) * 100).toFixed(1)} cm`);
  }
  const k = neu.g.getObjectByName(`unterarm_mitte_${s}`) as Drallknochen, w = 2 * Math.acos(Math.min(1, Math.abs(k.quaternion.w))) * 180 / Math.PI;
  pruefe(`${s}: die Mitte trägt die Hälfte`, Math.abs(w - 65) < 2, `${w.toFixed(0)}°`);
  // Hin und her durch alle Lagen, auch über 180°, darf der Ärmel nicht in einem Bild umschlagen.
  let sprung = 0, zuletzt = NaN; for (const g of [...Array(181).keys(), ...[...Array(361).keys()].map(x => 180 - x), ...[...Array(181).keys()].map(x => x - 180)]) { neu.h.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), g * Math.PI / 180).multiply(q); neu.g.updateMatrixWorld(true); const x = 2 * Math.atan2(k.quaternion.y, k.quaternion.w); if (!Number.isNaN(zuletzt)) sprung = Math.max(sprung, Math.abs(Math.atan2(Math.sin(x - zuletzt), Math.cos(x - zuletzt)))); zuletzt = x; }
  pruefe(`${s}: kein Umschlag`, sprung < 0.1, `${(sprung * 57.3).toFixed(1)}° je Grad`);
  const drehe = (g: number) => { neu.h.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), g * Math.PI / 180).multiply(q); neu.g.updateMatrixWorld(true); };
  for (let g = 0; Math.abs(g) <= 200; g += v0 * 5) drehe(g); pruefe(`${s}: 200° bleiben ein Ärmel`, enge(neu.m) > 0.025, `${(enge(neu.m) * 100).toFixed(1)} cm`); drehe(0);
  const zahl = neu.m.skeleton.bones.length; drehtMit(neu.g); pruefe(`${s}: zweiter Aufruf ändert nichts`, neu.m.skeleton.bones.length === zahl && zahl === 4);
  const klon = clone(neu.g); klon.updateMatrixWorld(true); pruefe(`${s}: Klon folgt seiner eigenen Hand`, (klon.getObjectByName(`unterarm_ende_${s}`) as Drallknochen).hand === `hand_${s}`);
}
// Alle Kopien teilen sich das Netz: Ist eine umgebaut, braucht die nächste ihre Knochen vor dem ersten Bild (D1400). Jede Stelle, die kopiert, ruft deshalb gleich `bereiteSkelett`.
{
  const { readFileSync } = await import('node:fs');
  for (const datei of ['src/ui/Stube.tsx', 'src/ui/HeldEditor.tsx', 'src/scenes/RegionsSzene.tsx']) {
    const zeilen = readFileSync(datei, 'utf8').split('\n').filter(z => /klonSkelett\((?!v\.)/.test(z));
    pruefe(`${datei}: Kopie bekommt ihre Knochen sofort`, zeilen.length > 0 && zeilen.every(z => z.includes('bereiteSkelett(')));
  }
}
pruefe('Anteile ergeben immer 1', [-1, 0, 0.1, 0.3, 0.5, 0.8, 1, 2].every(s => Math.abs(anteile(s).reduce((a, b) => a + b, 0) - 1) < 1e-9));
console.log(`${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
