/**
 * D172 (Nachtrag 31.12.2026): Der Anbau sitzt im Kampf dort, wo er in der Welt sitzt, und bleibt in jeder Bewegung an der Haut.
 * Das Gehörn des Grathorns schwebte 44 cm zu hoch und hing am Kopf: Der Ansatz war am Körper samt Gehörn gemessen.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';

Object.assign(globalThis, { location: { search: '?kampf=grathorn' } });
const platz = await import('../src/kampf/Kampfplatz.js');
const { lade } = await import('./tierlader.js');
const { MIT_ANBAU, baueAnbau, kreaturGeometrie, saatAusId, widerristPunkt } = await import('../src/world/kreaturgestalt.js');

/** Kleinster Abstand zwischen zwei Punktmengen. */
const abstand = (a: readonly THREE.Vector3[], b: readonly THREE.Vector3[]) =>
  Math.sqrt(Math.min(...a.map(p => Math.min(...b.map(q => p.distanceToSquared(q))))));
const punkte = (g: THREE.BufferGeometry, m?: THREE.Matrix4) => Array.from({ length: g.getAttribute('position').count }, (_, i) => {
  const p = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), i);
  return m ? p.applyMatrix4(m) : p;
});

// Ohne Skelett (Welt, Reittier): Bei jeder Art und Stufe berührt der Anbau den Körper.
for (const art of MIT_ANBAU) {
  const { scene } = await lade(art), koerper = kreaturGeometrie(scene, art, 0, false)!, haut = punkte(koerper);
  for (const stufe of [0, 1, 2]) {
    const d = abstand(punkte(baueAnbau(art, koerper, stufe, saatAusId(art))!), haut);
    assert.ok(d < 0.06, `${art} Stufe ${stufe}: Anbau ${(d * 100).toFixed(1)} cm neben dem Körper`);
  }
}

// Mit Skelett (Kampf): alle Tiere, die eines haben.
const TIERE = { wolf: 'k7-wolf', grathorn: 'grathorn', fuchs: 'spuerfuchs', gams: 'nebelgams' } as const;
let gemessen = 0, weit = 0;
for (const [art, datei] of Object.entries(TIERE) as [keyof typeof TIERE, string][]) {
  const statisch = await lade(datei), rig = await lade('kampf/' + datei);
  const { puppen: [pu] } = platz.baueKampfzeichnung([art], { [art]: platz.leibAus(statisch.scene, datei) }, { [art]: { scene: rig.scene, clips: rig.animations } }, false);
  let haut: THREE.SkinnedMesh | undefined, anbau: THREE.Mesh | undefined;
  pu.leib.traverse(o => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) haut ??= o as THREE.SkinnedMesh;
    else if ((o as THREE.Mesh).isMesh && (o.parent as THREE.Bone).isBone) anbau = o as THREE.Mesh;
  });
  assert.ok(haut, art);
  assert.equal(!!anbau, MIT_ANBAU.has(datei), `${art}: Anbau im Kampf wie in der Welt`);
  if (!anbau) continue;
  const h = haut, a = anbau;
  pu.gruppe.updateMatrixWorld(true);
  // In der Ruhelage deckt er sich mit dem Anbau in der Welt.
  const welt = new THREE.Box3().setFromBufferAttribute(baueAnbau(datei, kreaturGeometrie(statisch.scene, datei, 1, false)!, 1, saatAusId(datei))!.getAttribute('position') as THREE.BufferAttribute);
  const kampf = new THREE.Box3().setFromObject(a, true);
  assert.ok(kampf.min.distanceTo(welt.min) < 0.01 && kampf.max.distanceTo(welt.max) < 0.01,
    `${art}: Anbau im Kampf bei ${kampf.min.y.toFixed(2)} bis ${kampf.max.y.toFixed(2)} m, in der Welt bei ${welt.min.y.toFixed(2)} bis ${welt.max.y.toFixed(2)} m`);
  // In Bewegung: Am Widerrist, wo das Gehörn aus der Haut tritt, bleiben beide beisammen. 4 cm sind weniger als der halbe Durchmesser des Ansatzes.
  const hautpunkt = (i: number) => h.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(h.matrixWorld);
  const widerrist = widerristPunkt(kreaturGeometrie(statisch.scene, datei, 1, false)!);
  let k = 0, d = Infinity;
  for (let i = 0; i < h.geometry.attributes.position.count; i++) { const e = hautpunkt(i).distanceTo(widerrist); if (e < d) { d = e; k = i; } }
  const am = a.worldToLocal(hautpunkt(k));
  const mixer = new THREE.AnimationMixer(pu.leib.children[0]);
  for (const c of rig.animations) {
    mixer.stopAllAction(); mixer.clipAction(c).play();
    for (let t = 0; t <= c.duration; t += 1 / 24) {
      mixer.setTime(t); pu.gruppe.updateMatrixWorld(true); h.skeleton.update();
      const los = a.localToWorld(am.clone()).distanceTo(hautpunkt(k));
      weit = Math.max(weit, los);
      assert.ok(los < 0.04, `${art} ${c.name} bei ${t.toFixed(2)} s: Ansatz ${(los * 100).toFixed(1)} cm von der Haut gelöst`);
      gemessen++;
    }
  }
}
console.log(`✓ anbausitz: ${MIT_ANBAU.size} Arten in der Welt, ${gemessen} Bilder im Kampf, höchstens ${(weit * 100).toFixed(1)} cm Versatz am Ansatz`);
