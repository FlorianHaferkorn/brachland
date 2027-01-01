/** D1848. Puffer und erzeugter Vertexshader ohne WebGL. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import type { HoehenFeld } from '../src/world/lod.js';
import type { Liegestelle } from '../src/spiel/liegende.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?dorfheute=0&weltlook=1&liegegras=1') });
const { Liegegras } = await import('../src/spiel/liegende.js');
const { LIEGEGRAS } = await import('../src/world/grasfluss.js');
const { baueGrasteppich } = await import('../src/world/grasteppich.js');
const { wiesenmaterial } = await import('../src/world/bergwiesenbau.js');
const feld: HoehenFeld = { hoehe: (x, z) => x * .02 + z * .03, biom: () => 'wiese', nass: () => .1,
  wasserTiefe: () => 0, bodenfarbe: (_x, _z, f) => f.set(0x567839), teiche: [], breiteMeter: 100, tiefeMeter: 100 };
const stelle: Liegestelle = { x: 0, z: 0, blick: 0, halbLaenge: 1, halbBreite: .5, hangX: 0, hangZ: 0, druck: 1 };
function shader(m: THREE.Material) {
  const sh = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh, {} as THREE.WebGLRenderer);
  assert.equal(sh.uniforms.uLiegezahl, LIEGEGRAS.zahl);
  assert.match(sh.vertexShader, /if \(uLiegezahl > 0\) \{[^}]*legeHalm\(/);
  return sh;
}

test('Laden drückt sofort. Die acht nächsten Hüllen folgen der Spielfigur', () => {
  const g = new Liegegras();
  for (let x = 10; x >= 1; x--) g.belege(String(x), { ...stelle, x, blick: Math.PI / 2 });
  g.schritt(0, 0, 0);
  assert.equal(g.zahl.value, 8);
  assert.deepEqual([...g.ort.value.filter((_, i) => i % 4 === 0)], [1,2,3,4,5,6,7,8]);
  assert.deepEqual([...g.mass.value.slice(0, 3)], [1, .5, 1]);
  assert.equal(g.ort.value[2], 1);
  g.schritt(10, 0, 0);
  assert.equal(g.ort.value[0], 10);
  assert.equal(g.ort.value[28], 3);
});

test('Sturz, Übergabe vom Kampf, Aufrichten erst nach dem Verschwinden', () => {
  const g = new Liegegras(), sturz = { ...stelle, druck: .25 };
  const druck = (dt: number) => { g.schritt(0, 0, dt); return g.mass.value[2]; };
  g.belege('tier', sturz);
  assert.equal(druck(0), .25);
  g.belege('tier', stelle);
  g.gibFrei('tier', sturz);
  assert.equal(druck(25), 1);
  g.gibFrei('tier', stelle);
  assert.equal(druck(0), 1);
  assert.equal(druck(10), .5);
  assert.equal(g.mass.value[3], 0, 'kein Schatten nach dem Verschwinden');
  assert.equal(druck(10), 0);
  assert.equal(g.zahl.value, 0);
});

test('Mulde umfasst die Haut des liegenden Grathorns auch quer am Hang', async () => {
  const { baueLiegenden } = await import('../src/kampf/Kampfplatz.js'), { lade } = await import('./tierlader.js');
  const tier = await lade('grathorn'), rig = await lade('kampf/grathorn');
  const k = baueLiegenden({ id: 'a', kreatur: 'grathorn', x: 3, z: 7, blick: Math.PI / 2 },
    tier.scene, { scene: rig.scene, clips: rig.animations }, feld)!;
  const h = k.mulde!.stelle, v = new THREE.Vector3();
  assert.ok(h.halbLaenge > h.halbBreite && h.halbBreite > 0);
  assert.ok(Math.abs(h.hangX - .02) < 1e-6 && Math.abs(h.hangZ - .03) < 1e-6);
  // Lot durch den Rumpf gegen die tatsächlich verformte Haut.
  const lot = new THREE.Raycaster(new THREE.Vector3(h.x, 10, h.z), new THREE.Vector3(0, -1, 0));
  const oben = lot.intersectObjects(k.gruppe.children, true).find(t => t.object instanceof THREE.SkinnedMesh);
  assert.ok(oben && oben.point.y - feld.hoehe(h.x, h.z) > .08);
  let haut = 0;
  k.gruppe.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh) || !o.visible || o.name === 'Anbau') return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      assert.ok(Math.abs(v.x - h.x) <= h.halbLaenge + 1e-5 && Math.abs(v.z - h.z) <= h.halbBreite + 1e-5, o.name);
      haut++;
    }
  });
  assert.ok(haut > 0);
  k.loese();
});

test('Rand der Mulde und Knick einer 50 cm hohen Staude nach außen', () => {
  const m = wiesenmaterial({ value: 0 }, true), glsl = shader(m).vertexShader;
  assert.match(glsl, /abs\(lokal\) - mass.xy/);
  assert.match(glsl, /weg = achsen \* \(seite \* aussen\)/);
  assert.match(glsl, /trieb.y \+= hoch \* \(c - 1.\) - vor \* s/);
  const rand = glsl.match(/1\. - smoothstep\(0\., mix\(([.\d]+), ([.\d]+), saat\), abstand\)/)!;
  assert.deepEqual(rand.slice(1).map(Number), [.15, .30]);
  const spitze = (luft: number, saat: number) => {
    const last = 1 - THREE.MathUtils.smoothstep(luft, 0, THREE.MathUtils.lerp(+rand[1], +rand[2], saat));
    return knick(.5, 0, 0, saat, last);
  };
  assert.ok(Math.abs(spitze(0, 0).y - .02) < 1e-6);
  assert.equal(spitze(.15, 0).y, .5);
  assert.ok(spitze(.15, 1).x > 0 && spitze(.15, 1).y > .06);
  assert.equal(spitze(.30, 1).x, 0);
  m.dispose();
});

// Schnitt im Längsprofil des Halms. Winkel wie im erzeugten Shader,
// Vergleich unten unabhängig über die Höhe über der geneigten Ebene.
function knick(hoch: number, vor: number, hang: number, saat: number, druck: number) {
  const hub = (.02 + .04 * saat) * Math.min(1, hoch / .08);
  const ziel = Math.atan2(1, hang) - Math.asin(hub / (Math.hypot(vor, hoch) * Math.hypot(1, hang)));
  return new THREE.Vector2(vor, hoch).rotateAround(new THREE.Vector2(), -druck * (ziel - Math.atan2(vor, hoch)));
}

test('Mindestens 80 % Halmlänge über Grund, auch hangauf und hangab, höchstens 8 cm hoch', () => {
  const m = wiesenmaterial({ value: 0 }), glsl = shader(m).vertexShader;
  assert.match(glsl, /polster = mix\(0\.02, 0\.06, saat\) \* min\(1\., hoch \/ 0\.08\)/);
  assert.ok(glsl.includes('atan(1., steigung) - asin(clamp(hub / (radius * sqrt(1. + steigung * steigung))'));
  for (const hang of [-.247, 0, .247]) for (const saat of [0, .5, 1]) for (const laenge of [.12, .5, .9]) {
    let sichtbar = 0, vorher = 0;
    const fuss = new THREE.Vector2(), alt = new THREE.Vector2();
    for (let i = 1; i <= 20; i++) {
      const t = i / 20, hoch = t * laenge, vor = -.2 * t * hoch;
      const p = knick(hoch, vor, hang, saat, 1), luft = p.y - hang * p.x;
      assert.ok(luft <= .08 && luft > 0 && p.x > 0);
      if (luft > 0) sichtbar += fuss.distanceTo(p);
      vorher += alt.distanceTo(new THREE.Vector2(vor, hoch));
      fuss.copy(p); alt.set(vor, hoch);
    }
    assert.ok(sichtbar >= .8 * vorher);
  }
  m.dispose();
});

test('Vorgabe aus lässt das Material und seinen Programmschlüssel unberührt', () => {
  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { MeshStandardMaterial } from 'three';
    import { mitLiegegras, mitLiegeschatten } from './src/world/grasfluss.ts';
    const m = new MeshStandardMaterial(), vorher = m.onBeforeCompile, key = m.customProgramCacheKey;
    mitLiegegras(m); mitLiegeschatten(m);
    assert.equal(m.onBeforeCompile, vorher);
    assert.equal(m.customProgramCacheKey, key);
  `]);
});

test('Ohne Liegende bytegleich zu 3c5da139, auch nach dem Aufrichten', () => {
  const t = baueGrasteppich(feld, () => false, 1, 8, .2, 0, 1, undefined, undefined, false, false, undefined, true);
  t.ziehNach(0, 0);
  const netz = t.mesh.children[0] as THREE.Mesh, u = shader(netz.material as THREE.Material).uniforms;
  const daten = () => Buffer.concat([u.uFeld, u.uTon].map(a => Buffer.from(a.value.image.data.buffer)));
  const vorher = daten(), halme = Buffer.from(new Uint8Array(netz.geometry.attributes.position.array.buffer));
  assert.equal(createHash('sha256').update(vorher).digest('hex'), 'd7d1787a3cf660ad5c30d3f8673ba34cec24aaa7c23eac26dd34db5e8cf7e416');
  assert.equal(u.uLiegezahl.value, 0);
  LIEGEGRAS.belege('a', stelle);
  LIEGEGRAS.schritt(0, 0, 0);
  assert.equal(u.uLiegezahl.value, 1);
  LIEGEGRAS.gibFrei('a', stelle);
  LIEGEGRAS.schritt(0, 0, 20);
  assert.equal(u.uLiegezahl.value, 0);
  assert.deepEqual(daten(), vorher);
  assert.deepEqual(Buffer.from(netz.geometry.attributes.position.array.buffer as ArrayBuffer), halme);
  t.dispose();
});
