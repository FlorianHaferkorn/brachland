/** D1584 · Gesperrte Entwürfe. Der Axthieb dient nur als Vergleich für die beiden Schwungwaffen. */
import assert from 'node:assert/strict';
import plan from '../content/waffenfamilien.json';
import teile from '../content/waffenteile.json';
import { Waffenbaukasten, Waffenfamilienplan } from '../src/data/schema.js';
import { faktoren, koerper, referenzBau } from '../src/kampf/baukasten.js';
import { WAFFEN } from '../src/kampf/echtzeit.js';

const entwuerfe = Waffenfamilienplan.parse(plan).familien.filter(f => f.probe);
assert.deepEqual(entwuerfe.map(f => f.id).sort(), ['sapie', 'schlaegel']);
const nah = (ist: number, soll: number) => assert.ok(Math.abs(ist - soll) < 1e-10, `${ist} statt ${soll}`);

// Unabhängige Kontrolle des Stabmodells durch Integration von x² dm von a bis b (m, kg).
const stab = (m: number, a: number, b: number) => m * (b ** 3 - a ** 3) / (3 * (b - a));
for (const f of entwuerfe) {
  const { kopf, schaft } = f.probe!;
  assert.equal(f.status, 'entwurf');
  assert.equal(f.baukasten, 'axt');
  assert.ok(f.clips.fehlen.length && kopf.brauchtPose);
  assert.ok(!(f.id in WAFFEN));
  const fehler = structuredClone(plan);
  fehler.familien.find(x => x.id === f.id)!.status = 'bestand';
  assert.ok(!Waffenfamilienplan.safeParse(fehler).success);

  // Die Teile dürfen auch nicht über eine andere Familie in die Schmiede gelangen.
  const k = Waffenbaukasten.parse(teile);
  for (const familie of Object.values(k.familien)) {
    assert.ok(!familie.kopf.some(t => t.id === kopf.id));
    assert.ok(!familie.schaft.some(t => t.id === schaft.id));
  }
  k.familien.axt.kopf.push(kopf);
  k.familien.axt.schaft.push(schaft);
  const bau = { ...referenzBau(k, 'axt'), kopf: kopf.id, schaft: schaft.id };
  const b = koerper(k, 'axt', bau), v = faktoren(k, 'axt', bau);
  assert.equal(b.ausgleich, 1);
  assert.ok(v.zeit > 1 && v.nachdrehen < 1);
  if (f.id === 'schlaegel') {
    nah(kopf.masse, 200e-6 * 7800 + 400e-6 * 1100);
    nah(schaft.masse, 500e-6 * 0.80 * 2000);
    nah(b.masse, 2.8);
    nah(b.spitze, 0.72);
    nah(b.schwerpunkt, (0.28 * 0.8 + 0.67 * 2) / 2.8);
    nah(b.traegheit, stab(0.8, -0.12, 0.68) + stab(2, 0.65, 0.69));
    assert.ok(v.haltungsschaden > 1 && v.schaden < 1);
  } else {
    nah(kopf.masse, 100e-6 * 7800);
    nah(schaft.masse, Math.round(280e-6 * 1.28 * 2700 * 100) / 100);
    nah(b.masse, 1.75);
    nah(b.spitze, 1.228);
    nah(b.schwerpunkt, (0.448 * 0.97 + 1.118 * 0.78) / 1.75);
    nah(b.traegheit, stab(0.97, -0.192, 1.088) + stab(0.78, 1.048, 1.188));
    assert.ok(v.reichweite > 0 && v.haltungsschaden < 1);
  }
}
console.log('Schlägel und Einreißhaken geprüft. Beide bleiben gesperrt.');
