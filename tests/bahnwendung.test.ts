import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { Koerperfein, type FeinEingabe } from '../src/figur/laufzeit.js';
import { FIGUR } from '../src/figur/werte.js';

for (const huefteAufBahn of [true, false]) {
  test(huefteAufBahn ? 'Sprintkehre bleibt in der Wendebahn' : 'Sprintrückkehr nach der Rolle begrenzt die erste Hüftdrehung', () => {
    const figur = new Koerperfein(new Group(), RIG_MENSCH);
    const dt = 1 / 60;
    const e: FeinEingabe = { gier: 0, tempo: 8.5, rennen: 8.5, straff: 0, fokus: null,
      steht: false, fuesse: true, halten: true, staerke: 1, weite: 1, sanfteBahn: true, huefteAufBahn };
    let vorher = figur.schritt(dt,e).huefte;
    e.gier = Math.PI;
    for (let i=0;i<60;i++) {
      const huefte = figur.schritt(dt,e).huefte;
      assert.ok(Math.abs(huefte - vorher) <= Math.PI * dt / FIGUR.uebergang.gang + 1e-10);
      vorher = huefte;
    }
    assert.ok(Math.abs(vorher - Math.PI) < .02);
  });
}
