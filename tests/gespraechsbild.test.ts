import assert from 'node:assert/strict';
import { aufgezogen, bildversatz, bildweite, WEITE_HOECHSTENS } from '../src/ui/gespraechsbild.js';

const rechtsFenster = { links: 516, rechts: 936 }, linksFenster = { links: 24, rechts: 444 };
const frei = (s: { von: number; bis: number }, v: number, a: number, b: number) => s.von - v >= a && s.bis - v <= b;

// Alles schon frei: Das Bild bleibt stehen.
assert.equal(bildversatz(960, rechtsFenster, [{ von: 300, bis: 340 }]), 0);
assert.equal(bildversatz(960, rechtsFenster, []), 0);
// Der Fall vom Bach (D871): Magd unter dem Fenster, Wolf links. Beide werden frei.
const magd = { von: 495, bis: 535 }, wolf = { von: 60, bis: 190 };
const v = bildversatz(960, rechtsFenster, [magd, wolf]);
assert.ok(v > 0 && frei(magd, v, 0, 516) && frei(wolf, v, 0, 960), 'Magd und Wolf neben dem Fenster: ' + v);
// Fenster links: gespiegelt.
const l = bildversatz(960, linksFenster, [{ von: 425, bis: 465 }]);
assert.ok(l < 0 && 425 - l >= 444, 'Gegenüber rechts vom Fenster: ' + l);
// Passt nicht alles, geht das Gegenüber vor.
const eng = bildversatz(960, rechtsFenster, [magd, { von: 10, bis: 50 }]);
assert.ok(frei(magd, eng, 0, 516), 'Gegenüber bleibt frei: ' + eng);
// Nie weiter als drei Zehntel der Breite.
assert.ok(Math.abs(bildversatz(960, rechtsFenster, [{ von: 900, bis: 960 }])) <= 288);
// Ein Begleiter am Bildrand: Rücken allein würde ihn hinausschieben, leichtes Aufziehen hält alle im Bild (960 × 540).
const rand = [{ von: 500, bis: 556 }, { von: 0, bis: 115 }];
const w = bildweite(960, rechtsFenster, rand);
assert.ok(w > 1 && w <= WEITE_HOECHSTENS, 'leicht aufgezogen: ' + w);
const klein = rand.map(f => aufgezogen(960, f, w)), vw = bildversatz(960, rechtsFenster, klein);
assert.ok(klein.every(f => frei(f, vw, 0, 516)), 'alle links vom Fenster: ' + vw);
// Passt es ohnehin oder auch aufgezogen nicht, bleibt die Weite.
assert.equal(bildweite(960, rechtsFenster, [magd, wolf]), 1);
assert.equal(bildweite(960, rechtsFenster, [magd, { von: -400, bis: -360 }]), 1);
console.log('✓ gespraechsbild');
