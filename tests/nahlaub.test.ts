import { test } from 'node:test';
import { doesNotMatch, equal, match, notEqual, ok } from 'node:assert/strict';
import * as T from 'three';
import { baueWindMaterial } from '../src/world/windmaterial.js';
import { NAHLAUB, nahlaubGlsl } from '../src/world/nahlaub.js';

const gl = {} as T.WebGLRenderer;
function fragment(m: T.Material, basis = T.ShaderLib.standard): string {
  const sh = { vertexShader: basis.vertexShader, fragmentShader: basis.fragmentShader, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh, gl);
  return sh.fragmentShader;
}
const werte = { amplitude: 0, randFarbe: new T.Color(), randStaerke: 0 };

test('Laub nah an der Kamera fällt weg, Holz und Schatten bleiben', () => {
  const { material, tiefe } = baueWindMaterial({ ...werte, loecher: 0.42 });
  ok(tiefe);
  match(fragment(material), /if \(laubmaske > 0\.5\) \{\s*float laubNaehe = length\(vViewPosition\);/);
  doesNotMatch(fragment(tiefe, T.ShaderLib.depth), /laubNaehe/);
});

test('Trieblaub bekommt dieselbe Ausblendung hinter seiner Deckung', () => {
  const f = fragment(baueWindMaterial({ ...werte, loecher: 0.42, triebkarte: new T.Texture() }).material);
  ok(f.indexOf('laubNaehe') > f.indexOf('float laubmaske') && f.indexOf('float laubmaske') > 0);
});

test('Tiere, Stein und Holz ohne Laub bleiben unverändert; Programme werden nicht verwechselt', () => {
  const fest = baueWindMaterial(werte).material, laub = baueWindMaterial({ ...werte, loecher: 0.42 }).material;
  const weide = baueWindMaterial({ ...werte, loecher: 0.42, nahlaub: false }).material;
  doesNotMatch(fragment(fest), /laubNaehe/);
  doesNotMatch(fragment(weide), /laubNaehe/);
  notEqual(fest.customProgramCacheKey(), laub.customProgramCacheKey());
  equal(fest.customProgramCacheKey(), weide.customProgramCacheKey());
});

test('Die Ausblendung endet weit vor der Figur und verwendet keine Transparenz', () => {
  ok(NAHLAUB.weg < NAHLAUB.bis && NAHLAUB.bis < 3);
  doesNotMatch(nahlaubGlsl('1.0'), /diffuseColor|gl_FragColor/);
});
