import assert from 'node:assert/strict';
import { bogen, drehung, GESPRAECHSNAH, gespraechsplatz, type Gespraechslage } from '../src/spieler/gespraechskamera.js';
import type { Punkt } from '../src/kampf/sichtlinie.js';

const kopf: Punkt = [0, 1.6, 0], frei = () => false, lage = (mehr: Partial<Gespraechslage> = {}): Gespraechslage => ({ kopf, spieler: { x: 0, z: 1.4 }, andere: [], versperrt: frei, bisher: .3, ...mehr });
const ort = (p: { winkel: number; ab: number }) => ({ x: Math.sin(p.winkel) * p.ab, z: Math.cos(p.winkel) * p.ab });

// Freies Feld: schräg von vorn, auf der Seite der bisherigen Kamera, neben der eigenen Schulter.
const p = gespraechsplatz(lage())!;
assert.ok(p.winkel > 0 && p.winkel < 1 && p.ab < 1.6, 'schräg von vorn: ' + JSON.stringify(p));
assert.ok(gespraechsplatz(lage({ bisher: -.3 }))!.winkel < 0, 'die Seite der Spielkamera geht vor');
for (const d of [.9, 1.2, 1.6, 2.2, 3]) { const q = gespraechsplatz(lage({ spieler: { x: 0, z: d } })); assert.ok(q, 'kein Platz bei ' + d + ' m'); const o = ort(q); assert.ok(Math.hypot(o.x, o.z - d) >= .45, `Kamera steckt bei ${d} m in der eigenen Figur`); }
// Ein Stamm oder ein Mensch auf der einen Seite: Sie nimmt die andere. Rundum zu: Die Spielkamera bleibt.
assert.ok(gespraechsplatz(lage({ versperrt: x => x > .2 }))!.winkel < 0, 'Stamm rechts, Kamera links');
assert.ok(gespraechsplatz(lage({ andere: [{ x: .5, z: .8 }] }))!.winkel < 0, 'Mensch rechts, Kamera links');
assert.equal(gespraechsplatz(lage({ versperrt: () => true })), null);
// Der Bogen beginnt an der Spielkamera, endet am Platz und führt nicht durch die eigene Figur.
const von: Punkt = [1.9, 3, 5.6], b = (t: number) => bogen(von, kopf, p, t), nah = (a: Punkt, c: Punkt) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < 1e-9, o = ort(p);
assert.ok(nah(b(0), von) && nah(b(1), [o.x, 1.6 + GESPRAECHSNAH.hoch, o.z]), 'Anfang und Ende');
let engste = 9, sprung = 0; for (let i = 1; i <= 60; i++) { const a = b(i / 60), v = b((i - 1) / 60); engste = Math.min(engste, Math.hypot(a[0], a[2] - 1.4)); sprung = Math.max(sprung, Math.hypot(a[0] - v[0], a[1] - v[1], a[2] - v[2])); }
assert.ok(engste > .45, 'Bogen durch die eigene Figur: ' + engste); assert.ok(sprung < .2, 'Bogen ruckt: ' + sprung);
assert.ok(Math.abs(drehung(3, -3) - (2 * Math.PI - 6)) < 1e-9, 'kürzester Weg');
console.log(`✓ Gesprächskamera: ${(p.winkel * 57.3).toFixed(0)}° neben der Linie, ${p.ab} m vor dem Gesicht, Bogen ${engste.toFixed(2)} m an der eigenen Figur vorbei`);
