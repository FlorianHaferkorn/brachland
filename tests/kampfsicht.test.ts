/** D941: Laub und Mauer lösen sich nur vor den Kämpfenden auf — nie dahinter, nie im Schatten, nie in der Spiegelung. */
import { test } from 'node:test';
import { equal, match, ok } from 'node:assert/strict';
import * as T from 'three';
import { KAMPFSICHT as k, kampfsicht, mitKampfsicht } from '../src/world/kampfsicht.js';

const gl = {} as T.WebGLRenderer;
function aufbau() {
  const kamera = new T.PerspectiveCamera(55, 16 / 9, 0.2, 1000);
  kamera.position.set(0, 3, 6); kamera.lookAt(0, 1, 0); kamera.updateMatrixWorld();
  Object.assign(kampfsicht, { kamera, staerke: 1 }); kampfsicht.figur.set(0, k.figur, 0); kampfsicht.gegner.set(0.5, 0.5, -3);
  const material = new T.MeshStandardMaterial();
  let alt = 0; material.onBeforeCompile = () => { alt++; };
  mitKampfsicht(material); mitKampfsicht(material);
  const sh = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(sh, gl);
  const zeichne = (c: T.Camera) => { material.onBeforeRender(gl, new T.Scene(), c, new T.BufferGeometry(), new T.Object3D(), new T.Group()); return sh.uniforms.uKampfsicht.value as number; };
  return { kamera, material, sh, zeichne, alt: () => alt };
}
/** Dieselbe Rechnung wie im Shader. */
function offen(p: T.Vector3, kamera: T.Camera, A: T.Vector3, B: T.Vector3): number {
  const v = p.clone().applyMatrix4(kamera.matrixWorldInverse), tief = -v.z, s = T.MathUtils.smoothstep;
  const qx = v.x / tief - A.x, qy = v.y / tief - A.y, ax = B.x - A.x, ay = B.y - A.y;
  const t = T.MathUtils.clamp((qx * ax + qy * ay) / Math.max(ax * ax + ay * ay, 1e-8), 0, 1), d = 1 / T.MathUtils.lerp(1 / A.z, 1 / B.z, t);
  return Math.max((1 - s(Math.hypot(qx - t * ax, qy - t * ay) * d, k.innen, k.aussen)) * s(d - tief, k.davorAb, k.davorGanz), 1 - s(v.length(), k.augeGanz, k.augeAb));
}

test('Der Schnitt sitzt einmal im Shader, der alte Eingriff läuft weiter', () => {
  const { sh, material, alt } = aufbau();
  equal(sh.fragmentShader.match(/uKampfsicht > 0\.001/g)?.length, 1);
  match(sh.fragmentShader, /#include <clipping_planes_fragment>\s+if \(uKampfsicht/);
  equal(alt(), 1); match(material.customProgramCacheKey(), /-kampfsicht-5$/);
});
test('Bodenpflanzen gehen nur vor dem Auge weg, das Mauerinnere früher als die Schauseite (D947)', () => {
  const pflanze = new T.MeshStandardMaterial(); mitKampfsicht(pflanze, true);
  const sh = { vertexShader: '', fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} } as unknown as Parameters<T.Material['onBeforeCompile']>[0]; pflanze.onBeforeCompile(sh, gl);
  match(sh.fragmentShader, /^#define KAMPFSICHT_NUR_AUGE\n/); match(pflanze.customProgramCacheKey(), /-kampfsicht-5a$/);
  const fest = aufbau().sh.fragmentShader; ok(!/#define KAMPFSICHT_NUR_AUGE/.test(fest));
  match(fest, /#ifndef USE_ALPHATEST\s+if \(!gl_FrontFacing\) ksWeit -= 2\.500;/);
});
test('Nur die Spielkamera im Kampf', () => {
  const { kamera, zeichne } = aufbau();
  equal(zeichne(kamera), 1); equal(zeichne(kamera.clone()), 0);
  kampfsicht.staerke = 0; equal(zeichne(kamera), 0);
  kampfsicht.staerke = 1; kampfsicht.gegner.set(0, 3, 20); equal(zeichne(kamera), 0);
});
test('Frei wird die Strecke vor Figur und Gegner, nicht was dahinter, daneben oder bei ihnen steht', () => {
  const { kamera, sh, zeichne } = aufbau(); zeichne(kamera);
  const A = sh.uniforms.uKampfA.value as T.Vector3, B = sh.uniforms.uKampfB.value as T.Vector3;
  const auf = (ziel: T.Vector3, anteil: number) => offen(kamera.position.clone().lerp(ziel, anteil), kamera, A, B);
  for (const ziel of [kampfsicht.figur, kampfsicht.gegner, kampfsicht.figur.clone().lerp(kampfsicht.gegner, 0.5)]) {
    ok(auf(ziel, 0.5) > 0.99, 'halber Weg frei'); equal(auf(ziel, 1), 0); equal(auf(ziel, 1.4), 0);
  }
  equal(offen(new T.Vector3(4, 1, 1), kamera, A, B), 0);
  // Kopf und Füsse der Figur liegen ganz im freien Teil.
  for (const y of [0, 1.8]) ok(auf(new T.Vector3(0, y, 0), 0.6) > 0.95, `Höhe ${y}`);
});
