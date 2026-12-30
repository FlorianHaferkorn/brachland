/** D1601–D1608. Echte Bindepuffer, ohne Browser oder Bildausgabe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import daten from '../content/figurenwahl.json';

Object.defineProperty(globalThis, 'location', { value: { search: '?figureneditor=1&straehnen=0' }, configurable: true });
const { entwurf, mitVorlage } = await import('../src/spieler/figurenwahl.js');
const { gestaltPfad, STANDARD_HELD, legeGestaltAn } = await import('../src/spieler/held.js');
const { baueLidschlag } = await import('../src/spieler/lidschlag.js');
const { bereiteGelenke, stelleGelenke } = await import('../src/spieler/gelenkbindung.js');
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new THREE.Texture();
  return { name: 'Netzprobe' };
});

for (const koerper of ['w', 'm'] as const) for (const kleid of ['waldlaeufer', 'bauer'] as const) {
  const alt = { ...STANDARD_HELD, koerper, kleid }, w = entwurf(alt), fein = kleid === 'waldlaeufer';
  const datei = readFileSync('public' + gestaltPfad(w));
  const { scene } = await lader.parseAsync(Uint8Array.from(datei).buffer, '');
  const netz = (name: string) => scene.getObjectByName(name) as THREE.SkinnedMesh;
  const kopf = netz('Kopf');
  legeGestaltAn(scene, alt);
  const quelle = kopf.geometry, basis = quelle.getAttribute('position'), vorher = basis.array.slice();
  const augen = fein ? netz('Wimpern') : netz('Eyes');
  const ursprung = augen.geometry.getAttribute('position');
  const form = (index: number) => {
    legeGestaltAn(scene, mitVorlage(w, index));
    return kopf.geometry.getAttribute('position');
  };
  const neutral = form(0), g = kopf.geometry;
  assert.notEqual(g, quelle);
  assert.deepEqual(neutral.array, vorher);
  assert.equal(quelle.morphAttributes, g.morphAttributes);
  assert.equal(quelle.attributes.skinWeight, g.attributes.skinWeight);
  const kleidnetz = fein ? netz('Female_Ranger_Feet')
    : netz(koerper === 'm' ? 'Male_Peasant_Body' : 'Female_Peasant_Body');
  assert(kleidnetz instanceof THREE.SkinnedMesh);
  const kleidort = kleidnetz.geometry.getAttribute('position'), vorStatur = kleidort.array.slice();
  legeGestaltAn(scene, { ...w, form: { ...w.form, statur: 1 } });
  assert(kleidort.array.some((x, j) => x !== vorStatur[j]), 'Statur verändert das Kleid');
  assert.deepEqual(scene.scale.toArray(), [1, 1, 1], 'Statur verzerrt weder Augen noch Ausrüstung');
  form(0);
  assert.deepEqual(kleidort.array, vorStatur);
  // Mindestens 0,28 mm Unterschied, auch wenn das Netz noch gepackt ist.
  const meter = kopf.geometry.userData.meter === true, kopfmass = fein || meter ? 1000 : 140;
  const formen: Float32Array[] = [];
  bereiteGelenke(scene);
  stelleGelenke(scene, new THREE.Vector3(0, 1.65, 1));
  for (const i of daten.koepfe.keys()) {
    const p = form(i);
    assert.equal(p, neutral, 'Regler verwendet denselben eigenen Puffer');
    assert(p.array.every(Number.isFinite));
    const a = Float32Array.from(p.array);
    for (const andere of formen) assert(a.some((x, j) => Math.abs(x - andere[j]) * kopfmass > .28), 'Vorlagen unterscheiden sich auch im Netz');
    formen.push(a);
  }
  for (const feld of ['breite', 'kiefer', 'nase', 'augenabstand', 'brauen', 'alter'] as const) {
    legeGestaltAn(scene, { ...w, form: { ...w.form, [feld]: 1 } });
    assert(neutral.array.some((x, j) => Math.abs(x - vorher[j]) * kopfmass > .14), feld + ' bewegt den Kopf');
  }
  legeGestaltAn(scene, { ...w, form: { ...w.form, augenabstand: 1 } });
  const a = augen.geometry.getAttribute('position');
  const mass = fein || meter ? 1000 : koerper === 'w' ? 51.054 : 48.7488;
  for (let i = 0; i < a.count; i++) {
    const dx = (a.getX(i) - ursprung.getX(i)) * mass;
    assert(Math.abs(dx - Math.sign(ursprung.getX(i)) * 3) < .001, 'Wimpern und Augen verschieben sich starr um 3 mm');
  }
  if (fein) {
    const lid = baueLidschlag(scene, () => .5);
    assert(lid);
    assert.equal(augen.morphTargetInfluences, kopf.morphTargetInfluences);
    const id = kopf.morphTargetDictionary!;
    lid.zeige('Ernst', .7);
    for (let k = 0; k < 150; k++) lid.schritt(1 / 60);
    assert(kopf.morphTargetInfluences![id.Ernst] > .6);
    assert(kopf.morphTargetInfluences![id.Lidschluss] > .8);
    // Der Lidschluss bleibt relativ zum unverzerrt verschobenen Augapfel.
    const farbe = quelle.getAttribute('color');
    for (let i = 0; i < farbe.count; i++) {
      if (basis.getY(i) < (koerper === 'w' ? 1.6524 : 1.7026) - .035) {
        assert.equal(neutral.getX(i), basis.getX(i), 'Augenabstand verändert den Mund nicht');
      }
      if (farbe.getW(i) < .25 || farbe.getW(i) > .75) continue;
      assert(Math.abs(Math.abs(basis.getX(i) - neutral.getX(i)) - .003) < 1e-6);
    }
  }
  // Shader-Erweiterung erhält den Haut- und Augenpfad. Die Uniformen ändern
  // sich bei erneuter Wahl ohne einen weiteren Programmwechsel.
  for (const name of fein ? ['Kopf'] : ['Kopf', 'Eyes']) {
    const mat = netz(name).material as THREE.MeshStandardMaterial;
    const sh = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(sh, {} as THREE.WebGLRenderer);
    assert(sh.vertexShader.includes('gesichtsOrt'));
    if (name === 'Kopf') assert(sh.fragmentShader.includes('hautTon'));
    const fn = mat.onBeforeCompile;
    assert.equal(sh.uniforms.iris.value.w, 0);
    legeGestaltAn(scene, { ...w, form: { ...w.form, augenfarbe: daten.augen.Oliv, narben: .4, sommersprossen: .8 } });
    assert.equal(mat.onBeforeCompile, fn);
    assert.equal(sh.uniforms.iris.value.w, 1);
    assert.deepEqual(sh.uniforms.zeichen.value.toArray(), [0, .4, .8]);
    form(0);
  }
  stelleGelenke(scene, new THREE.Vector3(0, 1.65, 100));
  assert.deepEqual(form(2).array, formen[2], 'keine kumulative Verformung');
  assert.deepEqual(form(0).array, vorher);
  assert.deepEqual(basis.array, vorher, 'das geteilte Modell blieb unverändert');
}
console.log('Gesichtsform, Mimik und Farben beider Körper und Kleider geprüft.');
