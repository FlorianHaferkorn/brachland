import test from 'node:test';
import assert from 'node:assert/strict';
import { PHYSIK } from '../src/engine/physik.js';
import { falltempoLuft, winddruck, windtempo, WINDRICHTUNG } from '../src/engine/windphysik.js';

const nahe = (ist: number, soll: number, toleranz = 1e-10) =>
  assert.ok(Math.abs(ist - soll) < toleranz, `${ist} statt ${soll}`);

test('Die Windfront legt in einer Sekunde 3 m in Weltkoordinaten zurück', () => {
  nahe(Math.hypot(...WINDRICHTUNG), 1);
  nahe(windtempo(0, 0, 0), 3);
  nahe(windtempo(10, -2, 1), windtempo(12.4, -.2, 2));
  nahe(windtempo(0, 0, 0), windtempo(6, -8, 0));
});

test('Staudruck in Pa und Böe mit 25 % höherer Geschwindigkeit', () => {
  const weg = PHYSIK.wind.wellenlaenge / 4;
  nahe(winddruck(0, 0, 0), 5.5125);
  nahe(winddruck(.8 * weg, .6 * weg, 0), 5.5125 * 1.25 ** 2);
});

test('Referenz für Niederschlag aus Gewicht, Auftrieb und Widerstand', () => {
  // 1 mm Wassertropfen, cw ≈ .66 bei Re ≈ 270. Lockere Flocke als
  // Kugelersatz mit 3 mm, 30 kg/m³ und cw = 1, keine Wettervorgabe.
  nahe(falltempoLuft(.001, PHYSIK.wasserdichte, .66), 4.02, .01);
  nahe(falltempoLuft(.003, 30, 1), .96, .01);
  nahe(falltempoLuft(.003, PHYSIK.luftdichte, 1), 0);
});
