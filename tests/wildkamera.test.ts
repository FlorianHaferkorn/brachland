/** D1724 · Spielkamera ohne zweiten Adressschalter, ohne Browser und GPU. */
import { equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';

const alt = Object.getOwnPropertyDescriptor(globalThis, 'location');
Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?wildwuchs=1' } });
const { KAMERAFREI_AN, KAMERAFREI: K, Kamerafahrt } = await import('../src/spieler/kamerafrei.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { mitKameralaub, setzeKameralaub } = await import('../src/world/kameralaub.js');
const { baumvorlage } = await import('../src/world/wildmodell.js');
const { PROBE_ABSTAND } = await import('../src/kampf/sichtlinie.js');
if (alt) Object.defineProperty(globalThis, 'location', alt);
else Reflect.deleteProperty(globalThis, 'location');

// Prüfsetzungen in Metern und Sekunden, Mindestarm aus RegionsSzene.
const dt = 1 / 60, minimum = 1.3;
const ort = (x: number, z: number, y = 1.5) => ({ x, y, z });
const birke = baumvorlage('birke', 5, 0).radius;
function fahrt(z: number, r: number) {
  const feld = baueKollision([], undefined, 0, 0, []);
  feld.ergaenze([[0, z, r]]);
  return new Kamerafahrt(feld, () => 0);
}

test('Jungbirke auf der Blickachse zieht den Arm bis vor die Rinde ein', () => {
  ok(KAMERAFREI_AN);
  const p = fahrt(3, birke).schritt(ort(0, 0), ort(0, 6), dt, minimum);
  equal(p.x, 0);
  // Kugel um die Nahebene mit Überdeckung zwischen zwei Proben. Sechs Halbierungen.
  const grenze = 3 - birke - Math.hypot(K.radius, PROBE_ABSTAND / 2);
  ok(p.z <= grenze && p.z >= grenze - PROBE_ABSTAND / 64);
  const nah = fahrt(.8, birke).schritt(ort(0, 0), ort(0, 6), dt, minimum);
  ok(Math.abs(nah.x) >= minimum, 'Ausweg neben einem Stamm innerhalb des Mindestarms');
});

test('Querfahrt hält den ganzen Blickstrahl frei und begrenzt den Weg der Kamera', () => {
  for (const r of [birke, .2]) for (const z of [.85, 3, 5]) for (const tempo of [-5.4, 2.4, 5.4]) {
    const kamera = fahrt(z, r);
    let vorher;
    for (let i = 0; i <= Math.ceil(10 / (Math.abs(tempo) * dt)); i++) {
      const x = i * dt * tempo - 5 * Math.sign(tempo);
      const p = kamera.schritt(ort(x, 0), ort(x, 6, 3), dt, minimum);
      const dx = p.x - x;
      const lot = Math.max(0, Math.min(1, (p.z * z - x * dx) / (dx * dx + p.z * p.z)));
      ok(Math.hypot(x + lot * dx, lot * p.z - z) > r, 'Stamm zwischen Linse und Figur');
      ok(Math.hypot(p.x, p.z - z) >= r + K.radius, 'Linse an der Rinde');
      if (vorher) ok(Math.hypot(p.x - vorher.x, p.y - vorher.y, p.z - vorher.z) <= dt * K.tempo + 1e-9);
      vorher = { ...p };
    }
  }
});

test('Der Vorgriff folgt beim Aufstieg dem Boden und zieht den Arm über freier Fläche nicht ein', () => {
  const kamera = new Kamerafahrt({ trifftKugel: () => false }, x => x * .5);
  for (let i = 0; i < 80; i++) {
    const x = i * dt * 5.4, y = 1.5 + x * .5;
    const p = kamera.schritt(ort(x, 0, y), ort(x, 6, y), dt, minimum);
    equal(p.z, 6);
  }
});

test('Strauchlaub weicht vor der Linse nur im Farbbild der Spielkamera', () => {
  const m = new T.MeshStandardMaterial(), gl = {} as T.WebGLRenderer;
  mitKameralaub(m);
  const sh = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh, gl);
  match(sh.fragmentShader, /float auge = .*length\(vViewPosition\)/);
  const kamera = new T.PerspectiveCamera();
  kamera.position.z = 4;
  kamera.updateMatrixWorld();
  setzeKameralaub(0, 1, 0, kamera);
  for (const k of [kamera, kamera.clone()]) {
    m.onBeforeRender(gl, new T.Scene(), k, new T.BufferGeometry(), new T.Object3D(), new T.Group());
    equal(sh.uniforms.uLaubOben.value.z, k === kamera ? 4 : 0);
  }
  m.dispose();
});
