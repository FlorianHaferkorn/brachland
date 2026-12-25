/** D1208: echte Halme um die Figur. Zellraster, Werte, und ohne `?halme=1` bleiben Shader und Netze des Grases, wie sie waren. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Halme } from '../src/data/schema.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?wiesenbild=5'), configurable: true });
const { HALME, HALM_WERTE, halmRaster, baueHalmfeld } = await import('../src/world/halme.js');
const { baueGrasteppich } = await import('../src/world/grasteppich.js');

assert.equal(HALME.an, false, 'Vorgabe aus');
Halme.parse(JSON.parse(readFileSync('content/halme.json', 'utf8')));

// Zellraster: im Umkreis, je Zelle `je` Halme, nahe zuerst.
{
  const d = halmRaster(3, 2, .2);
  assert.equal(d.length % 9, 0);
  let vorher = 0;
  for (let i = 0; i < d.length; i += 3) {
    const ab = Math.hypot(d[i]!, d[i + 1]!);
    assert.ok(ab * .2 <= 2.2 + 1e-9, 'im Umkreis');
    assert.ok(ab >= vorher - 1e-6, 'nahe zuerst');
    assert.equal(d[i + 2], (i / 3) % 3);
    vorher = ab;
  }
}

type Text = { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> };
function uebersetze(material: THREE.Material): Text {
  const s: Text = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  material.onBeforeCompile(s as never, {} as never);
  return s;
}
const wiese = { hoehe: () => 0, biom: () => 'wiese', wasserTiefe: () => 0, bodenfarbe: (_x: number, _z: number, f: THREE.Color) => f.setScalar(.3) };
const gras = () => {
  const g = baueGrasteppich(wiese as never, () => false, 1, 12, .045, 0);
  const netze: THREE.Mesh[] = [];
  g.mesh.traverse(o => { if (o instanceof THREE.Mesh) netze.push(o); });
  const m = netze[0]!.material as THREE.Material;
  return { text: uebersetze(m), schluessel: m.customProgramCacheKey(), halme: netze.filter(n => n.name === 'Halme') };
};
const aus = gras();
HALME.an = true;
const an = gras();
HALME.an = false;
assert.doesNotMatch(aus.text.vertexShader + Object.keys(aus.text.uniforms).join(), /halmRueckzug|[Aa]usweich|uTritt[FKW]/);
assert.equal(aus.halme.length, 0, 'ohne Schalter kein zusätzliches Netz');
assert.equal(an.halme.length, 1, 'ein Zeichenaufruf für alle Halme');
assert.match(an.text.vertexShader, /halmRueckzug\(ort/);
assert.equal(an.schluessel, aus.schluessel + '-halme');
assert.equal(an.text.fragmentShader, aus.text.fragmentShader, 'die Karten behalten ihre Farbe: nichts aufgemalt');

// Das Halmfeld liest die Texturen des Nahrings und die Trittkarte.
{
  const feld = { uFeld: { value: 1 }, uTon: { value: 2 }, uFeldUrsprung: { value: new THREE.Vector3() }, uMitte: { value: new THREE.Vector2() }, uZeit: { value: 0 }, uKarte: { value: 3 } };
  const halme = baueHalmfeld(feld), t = uebersetze(halme.mesh.material as THREE.Material);
  assert.equal(t.uniforms.uFeld, feld.uFeld);
  assert.ok('uTrittKarte' in t.uniforms);
  assert.match(t.vertexShader, /ausweichHalm\(halmPos/);
  const geo = halme.mesh.geometry as THREE.InstancedBufferGeometry;
  assert.equal(geo.index!.count / 3, 3, 'drei Dreiecke je Halm');
  assert.equal(geo.instanceCount % HALM_WERTE.halme_je_buschel[HALME.stufe - 1]!, 0);
  halme.dispose();
}

console.log('halme: Zellraster, Werte, ein Zeichenaufruf und unveränderte Shader ohne Schalter geprüft');
