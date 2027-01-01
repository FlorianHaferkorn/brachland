/** D1824: Nasse Haut des langen Flussvaters, Pilzfäden ohne Kleckse, Barteln auf dem Wasser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, MeshStandardMaterial, ShaderLib, SkinnedMesh, Vector3 } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { nasserGlanz, HAUTPEGEL } = await import('../src/world/welswasser.js'), { pilzleib, pilzwerte } = await import('../src/world/welspilz.js'), { bartgriff } = await import('../src/scenes/Welslang.js'), { lade } = await import('./tierlader.js');
const { scene, animations } = await lade('flussvater-lang'), haut = scene.getObjectByName('Haut') as SkinnedMesh;
type Programm = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const baue = (m: MeshStandardMaterial) => { const sh = { ...ShaderLib.physical, uniforms: {} } as unknown as Programm; m.onBeforeCompile(sh, null!); return sh; };

test('Nur der lange Leib bekommt Korn, Flecken und Wasserlinie; die übrigen Fassungen behalten ihren Film', () => {
  const lang = baue(nasserGlanz(new MeshStandardMaterial(), true, .9, true)), alt = baue(nasserGlanz(new MeshStandardMaterial(), true));
  for (const wort of ['hautRuecken', 'randNass', 'fleck']) { assert.match(lang.fragmentShader, new RegExp(wort)); assert.doesNotMatch(alt.fragmentShader, new RegExp(wort)); }
  assert.equal(lang.uniforms.hautpegel, HAUTPEGEL); assert.equal(alt.uniforms.hautpegel, undefined); assert.match(alt.fragmentShader, /rinnsal/); assert.doesNotMatch(lang.fragmentShader, /rinnsal/);
  assert.match(lang.vertexShader, /vHautHoch = \(modelMatrix/); assert.doesNotMatch(alt.vertexShader, /vHautHoch/);
});

test('Pilzfäden sind überall gleich breit, und beim Bruch bleibt die Haut am selben Ort', () => {
  const mass = { vorn: haut.userData.vorn as number, lang: haut.userData.lang as number }, neu = (bruch: boolean) => baue(pilzleib(nasserGlanz(new MeshStandardMaterial(), true, .9, true), pilzwerte(), mass, true, bruch));
  const leib = neu(false), stueck = neu(true); assert.match(leib.fragmentShader, /pilzFaden = clamp\(\.8 \* pilzHaar/); assert.match(leib.fragmentShader, /float pilzHaar\(vec2 p, float breit\) \{/);
  assert.match(leib.vertexShader, /vFilm = position;/); assert.match(stueck.vertexShader, /vFilm = leib\.xyz;/); assert.doesNotMatch(stueck.vertexShader, /vFilm = position;/);
});

test('In Ruhe liegen die Spitzen der Barteln auf dem Wasser, ohne von Bild zu Bild hinauszuwandern', () => {
  const mixer = new AnimationMixer(scene), ruhe = animations.find(a => a.name === 'Ruhe')!, griff = [bartgriff(scene, haut, 'L'), bartgriff(scene, haut, 'R')], ziel = new Vector3(), wurzel = new Vector3(); mixer.clipAction(ruhe).play();
  for (const g of griff) { let kurz = 99, weit = 0;
    for (let i = 0; i < 60; i++) { mixer.update(.4); scene.updateMatrixWorld(true); ziel.copy(g.frisch()); const frei = ziel.distanceTo(wurzel.copy(g.wurzel())); ziel.y = .03; g.greife(ziel, 1); const s = g.spitze(); assert(Math.abs(s.y) < .15, `Die Spitze liegt ${s.y.toFixed(2)} m neben dem Spiegel`);
      const l = Math.hypot(s.x - wurzel.x, s.z - wurzel.z); kurz = Math.min(kurz, l); weit = Math.max(weit, l); assert(l < frei + .15, 'Die Bartel wird gestreckt'); }
    assert(weit - kurz < 1.2, `Die Spitze wandert um ${(weit - kurz).toFixed(2)} m`); }
});
