/** D747: Kraut an verlassenen Höfen — ortsfest, frei von Wegen und Wänden, in Herden und in realer Grösse. */
import assert from 'node:assert/strict';
import { krautInZelle, krautbestand, offeneErde, type Krautpflanze, type Krautstandort } from '../src/world/hofkraut.js';

const ort: Krautstandort = { hoehe: () => 10, biom: () => 'siedlung', aufgabe: () => 1, wandabstand: () => Infinity, belegt: () => false };
const feld = (o: Krautstandort) => {
  const alle: Krautpflanze[] = [];
  for (let x = 0; x < 120; x++) for (let z = 0; z < 120; z++) { const p = krautInZelle(x, z, o); if (p) alle.push(p); }
  return alle;
};
const frei = feld(ort);
assert.deepEqual(feld(ort), frei, 'dieselbe Zelle ergibt dieselbe Pflanze');
const anteil = frei.length / 14400;
assert.ok(anteil > .08 && anteil < .50, `Herde statt Teppich: ${anteil}`);
for (const p of frei) {
  assert.ok(p.art < 2 ? p.hoehe >= .6 && p.hoehe <= 1.2 : p.hoehe >= .18 && p.hoehe <= .34, `reale Wuchshöhe, Art ${p.art}: ${p.hoehe}`);
}
assert.equal(feld({ ...ort, aufgabe: () => 0 }).length, 0, 'gepflegte Höfe bleiben gemäht');
assert.equal(feld({ ...ort, biom: () => 'wiese' }).length, 0);
assert.equal(feld({ ...ort, belegt: () => true }).length, 0, 'Wege und Bauplätze bleiben frei');
assert.equal(feld({ ...ort, wandabstand: () => .3 }).length, 0, 'unter dem Dachüberstand steht nichts');
assert.ok(feld({ ...ort, wandabstand: () => 1.6 }).length > frei.length * 1.2, 'an der Hauswand ist der Boden nährstoffreicher');
for (let i = 0; i < 500; i++) for (const v of [krautbestand(i * 1.7, i * .9, 3), offeneErde(i * 1.7, i * .9)]) assert.ok(v >= 0 && v <= 1);
console.log(`Hofkraut: ${(anteil * 100).toFixed(1)} % der Meterzellen bewachsen`);
