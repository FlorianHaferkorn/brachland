/** D747: Kraut an verlassenen Höfen — ortsfest, frei von Wegen und Wänden, in Herden und in realer Grösse. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { krautInZelle, krautVorTuer, krautbestand, nebenDerDecke, offeneErde, type Krautpflanze, type Krautstandort } from '../src/world/hofkraut.js';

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
// D1857: Eine aufgegebene Straße, 5 m breit entlang x. Für Gras ist sie offen, für Krauthorste nicht.
const { pflanzensperre } = await import('../src/world/bodenpflanzen.js');
const strasse = Object.assign(() => false, { zurWegkante: (_x: number, z: number) => Math.abs(z - 60) - 2.5 });
const aufDecke = (p: Krautpflanze) => Math.abs(p.z - 60) < 2.5;
const neben = feld(nebenDerDecke(ort, pflanzensperre(strasse)));
assert.ok(frei.filter(aufDecke).length > 20 && !neben.some(aufDecke), 'kein Horst wurzelt in der Fahrbahn');
assert.ok(neben.length > frei.length * .9, 'daneben bleibt der Bestand');
assert.equal(feld({ ...ort, wandabstand: () => .3 }).length, 0, 'unter dem Dachüberstand steht nichts');
assert.ok(feld({ ...ort, wandabstand: () => 1.6 }).length > frei.length * 1.2, 'an der Hauswand ist der Boden nährstoffreicher');
assert.ok(krautVorTuer({ x: 5.2, z: 5.2 }, .37, (i, j) => i === 14 && j === 14) && krautVorTuer({ x: 5.2 + .45, z: 5.2 }, .37, (i, j) => i === 14 && j === 14), 'auch der Blattrand hält den Antritt frei');
assert.ok(!krautVorTuer({ x: 7, z: 5.2 }, .37, (i, j) => i === 14 && j === 14));
// D747: Dieselbe Türsperre wie im Dorfrasen. Vier Haustüren in alle Richtungen, mitten in dichten Herden.
const { rasenzugaenge, RASENRASTER } = await import('../src/world/dorfrasen.js');
const zugaenge = rasenzugaenge(), breite = 1.1, tueren = frei.filter(p => p.art < 2).slice(0, 40).map((p, i) => {
  const w = i * Math.PI / 4 + .2, nx = Math.cos(w), nz = Math.sin(w);
  return { x: p.x - .8 * nx, z: p.z - .8 * nz, nx, nz, breite, unten: 0, oben: 2 };
});
const vorher = zugaenge.stand;
for (const t of tueren) zugaenge.eingang(t);
assert.ok(zugaenge.stand > vorher, 'neue Türen lösen eine neue Auswahl aus');
const imAntritt = (p: { x: number; z: number }) => tueren.some(t => {
  const x = p.x - t.x, z = p.z - t.z, vor = x * t.nx + z * t.nz;
  return vor >= 0 && vor <= 1.65 && Math.abs(z * t.nx - x * t.nz) <= breite / 2 + .35;
});
const bleibt = frei.filter(p => !krautVorTuer(p, RASENRASTER, zugaenge.belegt));
assert.ok(frei.filter(imAntritt).length >= tueren.length, 'ohne Sperre stünde vor jeder Tür Kraut');
assert.equal(bleibt.filter(imAntritt).length, 0, 'der Antritt jeder Haustür bleibt frei');
assert.ok(bleibt.length > frei.length * .8, 'abseits der Türen bleibt das Kraut stehen');
for (let i = 0; i < 500; i++) for (const v of [krautbestand(i * 1.7, i * .9, 3), offeneErde(i * 1.7, i * .9)]) assert.ok(v >= 0 && v <= 1);
// Der Dorfrasen steht nur im Œntal, das Kraut in jeder Region. Die Türen müssen deshalb auch ohne Dorfrasen gemeldet werden.
const szene = readFileSync(new URL('../src/scenes/RegionsSzene.tsx', import.meta.url), 'utf8');
assert.match(szene, /zugaenge = useMemo\(\(\) => DORFWIESE_AN \|\| HOFKRAUT_AN \|\| wiesenbereich\?\.tuersperre \? rasenzugaenge\(/, 'Türsperre in jeder Region');
assert.match(szene, /rasenort = useMemo\(\(\) => DORFWIESE_AN && zugaenge/, 'der Dorfrasen bleibt im Œntal');
console.log(`Hofkraut: ${(anteil * 100).toFixed(1)} % der Meterzellen bewachsen`);
