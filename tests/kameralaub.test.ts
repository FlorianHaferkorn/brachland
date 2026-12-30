/** D1509: Shader und Projektionsgeometrie ohne Renderer. Die übrigen Laubtests prüfen die Vorgabe. */
import { test } from 'node:test';
import { doesNotMatch, equal, match, ok } from 'node:assert/strict';
import * as T from 'three';

const alt = Object.getOwnPropertyDescriptor(globalThis, 'location');
Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?kamerafrei=1&kampfsicht=1' } });
const { mitKameralaub, setzeKameralaub } = await import('../src/world/kameralaub.js');
if (alt) Object.defineProperty(globalThis, 'location', alt);
else Reflect.deleteProperty(globalThis, 'location');
const { KAMPFSICHT, KAMPFSICHT_AN } = await import('../src/world/kampfsicht.js');
const { WEIDENSICHT: w } = await import('../src/world/weidensicht.js');
const { baueWindMaterial } = await import('../src/world/windmaterial.js');
const { baueHofStrauch, hofStrauchMaterial } = await import('../src/world/hofstrauch.js');
const { baueRegionalstrauch, STRAUCH_BEGINN } = await import('../src/world/straucharten.js');
const { wiesenmaterial } = await import('../src/world/bergwiesenbau.js');
const { kronenzweig } = await import('../src/world/kronenzweig.js');
const gl = {} as T.WebGLRenderer;
function programm(m: T.Material, basis = T.ShaderLib.standard) {
  const sh = { vertexShader: basis.vertexShader, fragmentShader: basis.fragmentShader, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh, gl);
  return sh;
}

test('Felsmulde und Wiese werfen weiterhin Schatten und nutzen im Farbbild genau ein Raster ohne Transparenz', () => {
  const krone = new T.MeshStandardMaterial(), tiefe = kronenzweig(krone);
  mitKameralaub(krone); mitKameralaub(krone);
  for (const m of [krone, wiesenmaterial({ value: 0 })]) {
    const sh = programm(m);
    equal(sh.fragmentShader.match(/uniform vec3 uLaubOben/g)?.length, 1);
    match(sh.fragmentShader, /offen > fract\(.*gl_FragCoord.xy.*\) discard/);
    match(sh.fragmentShader, /smoothstep\(0.0, .*tiefe - vViewPosition.z\)/);
    equal(m.transparent, false);
    equal(m.depthWrite, true);
  }
  doesNotMatch(programm(tiefe, T.ShaderLib.depth).fragmentShader, /uLaubOben/);
});

test('Nur die Spielkamera sieht durch den Bewuchs, Projektion je nach Blickwinkel in Metern und Bildstrahlen', () => {
  const m = new T.MeshStandardMaterial();
  mitKameralaub(m);
  const sh = programm(m), kamera = new T.PerspectiveCamera();
  const zeichne = (k: T.Camera) => {
    m.onBeforeRender(gl, new T.Scene(), k, new T.BufferGeometry(), new T.Object3D(), new T.Group());
    return sh.uniforms.uLaubOben.value as T.Vector3;
  };
  // Testsetzung: 3 m über und 4 m hinter der Figur. Mittelpunkt liegt genau 5 m tief.
  kamera.position.set(0, 3, 4); kamera.lookAt(0, 0, 0);
  setzeKameralaub(0, KAMPFSICHT.figur, 0, kamera, { x: 1, y: 0, z: 0 });
  kamera.updateMatrixWorld();
  const a = zeichne(kamera), b = sh.uniforms.uLaubUnten.value as T.Vector3;
  for (const [strahl, y] of [[a, w.oben], [b, w.unten]] as const) {
    ok(Math.abs(strahl.z - (5 - y * 3 / 5)) < 1e-12);
    ok(Math.abs(strahl.y * strahl.z - y * 4 / 5) < 1e-12);
  }
  const ziel = sh.uniforms.uLaubZiel;
  ok(Math.abs(ziel.value.x - 1 / 5) < 1e-12 && Math.abs(ziel.value.z - 5) < 1e-12);
  equal(zeichne(kamera.clone()).z, 0);
  equal(ziel.value.z, 0);
  equal(zeichne(kamera), a);
  setzeKameralaub(0, 0, 10, kamera);
  equal(zeichne(kamera).z, 0);
  equal(ziel.value.z, 0);
  setzeKameralaub(0, 0, 0);
  equal(zeichne(kamera).z, 0);
});

test('Stämme, Wände und Schatten bleiben auch mit zusätzlichem kampfsicht=1 stehen', () => {
  equal(KAMPFSICHT_AN, false);
  const basis = { amplitude: 0, randFarbe: new T.Color(), randStaerke: 0 };
  const fest = baueWindMaterial(basis).material;
  doesNotMatch(programm(fest).fragmentShader, /uLaubOben/);
  const baum = baueWindMaterial({ ...basis, triebkarte: new T.Texture(), loecher: 0.42 });
  const shader = programm(baum.material).fragmentShader;
  match(shader, /&& laubmaske > 0\.5\)/);
  doesNotMatch(shader, /laubNaehe|vKamerazweig/);
  doesNotMatch(programm(baum.tiefe!, T.ShaderLib.depth).fragmentShader, /uLaubOben/);
  const altbaum = baueWindMaterial(basis).material;
  mitKameralaub(altbaum, 'wind');
  match(programm(altbaum).vertexShader, /step\(0.45, aWind\)/);
});

test('Sträucher markieren Seitenzweige und Blätter getrennt vom Stamm', () => {
  for (const g of [baueHofStrauch(0, 1), baueRegionalstrauch(STRAUCH_BEGINN + 2)]) {
    const blatt = g.getAttribute('blatt'), maske = g.getAttribute('aKamerazweig');
    let staemme = 0, zweige = 0, laub = 0;
    for (let i = 0; i < blatt.count; i++) {
      if (blatt.getX(i)) { equal(maske.getX(i), 1); laub++; }
      else if (maske.getX(i)) zweige++;
      else staemme++;
    }
    ok(staemme && zweige && laub);
  }
  const sh = programm(hofStrauchMaterial(STRAUCH_BEGINN + 2));
  match(sh.vertexShader, /vKamerazweig = aKamerazweig/);
  match(sh.fragmentShader, /&& vKamerazweig > 0\.5/);
});
