/** D1782. Wirtsstube nach dem Zielbild, ohne Browser: Vorgabe aus, unter 80.000 Dreiecken, Tresen auf Griffhöhe, Fensterlicht und Blick auf den Wirt frei, Platz für seinen Gegenstand. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { hatEinblick, WIRTSSTUBE } from '../src/ui/oberflaeche.js';
import { TRESEN, TRESENHOEHE } from '../src/world/stube.js';
import { stelleStubenkamera } from '../src/world/stubenbild.js';
import { amStueck, bautNebenher, inHaeppchen } from '../src/world/stubenbau.js';

const stift: unknown = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : stift, set: () => true, apply: () => stift });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => stift }) };
const { bauschritte, baueWirtsstube, WIRTSDATEIEN, WIRTSRAUM } = await import('../src/world/wirtsstube.js');
const e = baueWirtsstube(.5, 0, false, true); e.bau.gruppe.updateMatrixWorld(true);
const netze: THREE.Mesh[] = []; e.bau.gruppe.traverse(o => { if (o instanceof THREE.Mesh) { const m = o.material as THREE.Material; m.side = THREE.DoubleSide; netze.push(o); } });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Was zwischen zwei Punkten steht; Glas lässt Licht durch. */
const dazwischen = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Raycaster(a, b.clone().sub(a).normalize(), .01, a.distanceTo(b) - .01).intersectObjects(netze.filter(n => !(n.material as THREE.Material).transparent && n.name !== 'Ausblick'), false).map(t => t.object.name || t.object.type);

test('Vorgabe aus: ohne Schalter bleibt der bisherige Raum', () => {
  assert.equal(WIRTSSTUBE, false); assert.equal(hatEinblick('dorf-wirt'), false);
  assert.doesNotMatch(readFileSync('src/ui/Stubenbild.tsx', 'utf8'), /import \{[^}]*\} from '\.\.\/world\/wirtsstube/, 'der Raum darf erst mit dem Schalter laden');
});

test('D1762: Der Bau lässt sich in kleinen Häppchen anhalten und abbrechen', async () => {
  let schritte = 0; for (const _ of bauschritte(.5, 0, false)) schritte++;
  assert.ok(schritte > 2000, `${schritte} Schritte: Eine ganze Wand am Stück hält das Spiel draußen an`);
  const ab = new AbortController(); let weit = 0; const zaehle = function* () { for (; weit < 1e6; weit++) { if (weit === 5) { ab.abort(); const t = performance.now(); while (performance.now() - t < 20); } yield; } return 1; };
  const zurueck = bautNebenher(true); assert.equal(await inHaeppchen(zaehle(), ab.signal), undefined); zurueck();
  assert.ok(weit < 100, `nach dem Abbruch noch ${weit} Schritte`); assert.equal(amStueck((function* () { yield; return 7; })()), 7);
});

test('unter 80.000 Dreiecken, alles mitgezählt', async () => {
  let n = netze.reduce((s, o) => s + (o.geometry.index?.count ?? o.geometry.attributes.position!.count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1), 0);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  for (const [name] of e.plaetze) for (const m of (await io.read(`public/stuben/${name}.glb`)).getRoot().listMeshes()) for (const p of m.listPrimitives()) n += p.getIndices()!.getCount() / 3;
  assert.ok(n > 30_000 && n < 80_000, `${n} Dreiecke`);
});

test('jede Datei ist da und klein', () => {
  for (const d of WIRTSDATEIEN) { assert.ok(existsSync(`public${d}`), d); assert.ok(statSync(`public${d}`).size < 3_000_000, d); }
  for (const [name] of e.plaetze) assert.ok(WIRTSDATEIEN.includes(`/stuben/${name}.glb`), `${name} wird nicht vorgeladen`);
});

test('der Tresen steht, wo die Hände liegen, und dort liegt nichts', () => {
  const platte = netze.find(n => n.name === 'Tresen')!, k = new THREE.Box3().setFromObject(platte);
  assert.ok(Math.abs(k.max.y - TRESEN.hoehe) < .0015, `Oberkante ${k.max.y}`);
  assert.ok(Math.abs(k.min.z - (TRESEN.mitte - TRESEN.tiefe / 2)) < .004, `Hinterkante ${k.min.z}`);
  for (const x of [-.16, .16]) assert.deepEqual(dazwischen(V(x, 1.6, .32), V(x, TRESEN.hoehe + .012, .32)), []);
});

test('Fensterlicht erreicht Gesicht und Hände, der Blick auf den Wirt ist aus beiden Kameras frei', () => {
  const licht = e.bau.gruppe.children.find(o => o instanceof THREE.SpotLight && o.castShadow)!, gesicht = V(0, 1.62, .1);
  for (const ziel of [gesicht, V(-.16, 1.13, .32), V(.16, 1.13, .32)]) assert.deepEqual(dazwischen(licht.position, ziel), [], ziel.toArray().join());
  for (const format of [4 / 3, 16 / 9, 21 / 9]) for (const naehe of [0, .5, 1]) {
    const cam = new THREE.PerspectiveCamera(); stelleStubenkamera(cam, 'dorf-wirt', format, naehe); cam.updateMatrixWorld(true);
    assert.deepEqual(dazwischen(cam.position, gesicht), [], `Format ${format.toFixed(2)}, Nähe ${naehe}`);
    const { links, rechts, vorn, hoch } = WIRTSRAUM, { x, y, z } = cam.position; assert.ok(x > links && x < rechts && z < vorn && y < hoch, `Kamera außerhalb des Raums: ${x}, ${y}, ${z}`);
    const p = gesicht.clone().project(cam); assert.ok(Math.abs(p.x) < .95 && Math.abs(p.y) < .95, `Gesicht außerhalb des Bilds bei ${format.toFixed(2)}`);
  }
});

test('auf dem unteren Bord ist Platz für den Gegenstand des Wirts', () => {
  const frei = new THREE.Box3(V(-.7, 1.86, -.93), V(.7, 2.1, -.76));
  assert.deepEqual(netze.filter(n => n.name !== 'Ausblick' && new THREE.Raycaster(V(-.7, 1.95, -.85), V(1, 0, 0), 0, 1.4).intersectObject(n, false).length).map(n => n.name), [], frei.min.toArray().join());
});

test('D1844: Beim neuen Wirt ist die Platte 0,94 m hoch, darauf liegt der Lappen unter seiner linken Hand', async () => {
  const neu = baueWirtsstube(.5, 0, false, true, true); neu.bau.gruppe.updateMatrixWorld(true);
  const platte = (w: typeof neu) => { let k: THREE.Box3 | undefined; w.bau.gruppe.traverse(o => { if (o.name === 'Tresen') k ??= new THREE.Box3().setFromObject(o); }); return k!; };
  assert.ok(Math.abs(platte(neu).max.y - TRESENHOEHE) < .0015, `Oberkante ${platte(neu).max.y}`); assert.ok(Math.abs(platte(e).max.y - TRESEN.hoehe) < .0015, 'Ohne Schalter bleibt die Höhe');
  // Der Lappen gehört zum Tresenkleid und liegt fest: Seine Ecken hängen nur am Wurzelknochen, die Hand ruht darauf.
  const { ladeStand, ladePaket } = await import('../tools/mess/standmasse.js'), { baueAufnahme } = await import('../src/spieler/bewohneraufnahme.js');
  const { liesClips } = await import('../src/spieler/lebendigclips.js'), { legeTresenkleidAn, TRESENKLEID } = await import('../src/spieler/tresenkleid.js');
  const wirt = await ladeStand('dorf-wirt', true), paket = await ladePaket(`public${TRESENKLEID}`);
  assert.ok(legeTresenkleidAn(wirt.scene, paket), 'Tresenkleid passt nicht');
  const a = baueAufnahme(liesClips(Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin')).buffer), wirt.scene, wirt.clips, 'dorf-wirt', true, TRESENHOEHE)!, mixer = new THREE.AnimationMixer(wirt.scene);
  mixer.clipAction(wirt.clips.find(c => c.name === 'Idle_Ruhig')!).play(); a.loese(); mixer.update(1 / 30); a.schritt(1 / 30, true, V(-.9, 1.5, -2.2)); wirt.scene.updateMatrixWorld(true);
  // Die Figur steht im Modell mit dem Blick nach −Z, in der Stube umgedreht.
  const ecken = (n: string, nur: RegExp) => { const o = wirt.scene.getObjectByName(n) as THREE.SkinnedMesh, g = o.geometry.attributes.skinIndex!; return { o, nr: Array.from({ length: g.count }, (_, i) => i).filter(i => nur.test(o.skeleton.bones[g.getX(i)]!.name)) }; };
  const ort = (o: THREE.SkinnedMesh, i: number) => { const p = o.getVertexPosition(i, V(0, 0, 0)).applyMatrix4(o.matrixWorld); return p.set(-p.x, p.y, -p.z); };
  const tuch = ecken('TresenKleid', /^root$/), T = new Map(tuch.nr.map(i => [i, ort(tuch.o, i)])), k = new THREE.Box3().setFromPoints([...T.values()]);
  assert.ok(T.size > 1000, 'Lappen fehlt'); assert.ok(Math.abs(k.min.y - TRESENHOEHE) < .004 && k.max.y < TRESENHOEHE + .09, `Lappen von ${k.min.y} bis ${k.max.y}`);
  // Ein Zipfel darf hinten höchstens 1 cm überstehen.
  assert.ok(k.min.z > TRESEN.mitte - TRESEN.tiefe / 2 - .01 && k.max.z < TRESEN.mitte + TRESEN.tiefe / 2, `Lappen z ${k.min.z} bis ${k.max.z}, Platte ${TRESEN.mitte - TRESEN.tiefe / 2} bis ${TRESEN.mitte + TRESEN.tiefe / 2}`);
  const I = tuch.o.geometry.index!.array, flaeche = new THREE.BufferGeometry(), P: number[] = []; for (let i = 0; i < I.length; i += 3) if (T.has(I[i]!) && T.has(I[i + 1]!) && T.has(I[i + 2]!)) for (let j = 0; j < 3; j++) P.push(...T.get(I[i + j]!)!.toArray());
  flaeche.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const netz = new THREE.Mesh(flaeche, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), strahl = new THREE.Raycaster(V(0, 0, 0), V(0, -1, 0));
  const spalte = ['index', 'middle', 'ring', 'pinky'].map(f => { const h = ecken('Kopf', new RegExp(`^${f}_0[23]_l$`)); let s = Infinity; for (const i of h.nr) { const p = ort(h.o, i); strahl.ray.origin.set(p.x, TRESENHOEHE + .2, p.z); const oben = strahl.intersectObject(netz)[0]; if (oben) s = Math.min(s, p.y - oben.point.y); } return s; });
  // Setzung für den weichen Flor: Jeder Finger liegt auf, keiner schwebt oder taucht ein (m).
  assert.ok(spalte.every(s => Math.abs(s) < .006), `Abstand der Finger zum Lappen ${spalte.map(s => (1000 * s).toFixed(1)).join(', ')} mm`);
});

test('D1844: Fenster als Lichtquelle und kein weiterer Schatten', async () => {
  const neu = baueWirtsstube(.5, 0, false, true, true);
  const platte = neu.bau.gruppe.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.name === 'Tresen');
  assert.equal(platte.length, 3);
  assert.ok(platte.every(o => o.material === neu.bau.holz && [2, 3].includes(o.userData.brett)));
  assert.ok(platte.every(o => Math.abs(new THREE.Box3().setFromObject(o).max.y - TRESENHOEHE) < .001));
  const schatten = (w: typeof neu) => w.bau.gruppe.children.filter(o => o instanceof THREE.Light && o.castShadow).length;
  assert.equal(schatten(neu), schatten(e));
  // D1844: Wie im freigegebenen Raum, ausgenommen Dielenkegel und die
  // beiden unzulässigen Ersatzpunkte der Laterne mit 4 m Reichweite.
  assert(!neu.bau.gruppe.children.some(o => o instanceof THREE.PointLight && o.distance === 4));
  const raumlicht = (w: typeof neu) => w.bau.gruppe.children
    .filter((o): o is THREE.Light => o instanceof THREE.Light && !(o instanceof THREE.PointLight && o.distance === 4) && (!(o instanceof THREE.SpotLight) || o.name === 'Fensterlicht'))
    .map(o => [o.type, o.position.toArray(), o.color.toArray(), o.intensity, o instanceof THREE.SpotLight ? o.target.position.toArray() : null]);
  assert.deepEqual(raumlicht(neu), raumlicht(e));
  const kegel = neu.bau.gruppe.children.filter((o): o is THREE.SpotLight => o instanceof THREE.SpotLight);
  assert.ok(kegel.some(o => o.castShadow));
  for (const o of kegel) {
    assert.ok(Math.abs(o.position.x - WIRTSRAUM.links) < .2 && o.position.z > -.56 && o.position.z < 1.14);
    assert.ok(o.position.y > 1.22 && o.position.y < 2.41);
  }
});
