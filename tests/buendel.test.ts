/** D911: Bündel beim Tod: liegen lassen, aufheben, vom Befall getragen, nichts geht verloren, Speicherrunde. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Gegenstand } from '../src/data/schema.js';
import { falle, hebeAuf, naechstesBuendel, vomTraeger } from '../src/spiel/buendel.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const G = readdirSync('content/gegenstaende').filter(f => f.endsWith('.json')).map(f => Gegenstand.parse(JSON.parse(readFileSync(`content/gegenstaende/${f}`, 'utf8'))));
const hier = { region: 'oental', x: 100, z: 50 };
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, region: 'oental', beutel: { chitinspan: 7, federstahl: 2, haertling: 1, kraeutersud: 3 }, ...neu });
const rasten = (s: Spielstand, n: number): Spielstand => ({ ...s, reviere: { ...s.reviere, rasten: s.reviere.rasten + n } });
const sieg = (s: Spielstand, art: 'getoetet' | 'gereinigt' | 'umgangen', x: number, zeit: number, mensch?: true): Spielstand =>
  ({ ...s, begegnungen: [...s.begegnungen ?? [], { art, gegnerId: `t${zeit}`, region: 'oental', x, z: 50, zeit, ...(mensch ? { mensch } : {}) }] });
/** Alles lose Material, im Beutel und draußen. */
const summe = (s: Spielstand) => ['chitinspan', 'federstahl'].map(g => (s.beutel[g] ?? 0) + (s.buendel ?? []).reduce((a, b) => a + (b.inhalt[g] ?? 0), 0));

test('Nur loses Material bleibt liegen, und man hebt es am Ort wieder auf', () => {
  const s = falle(stand(), hier, G, 1000);
  assert.deepEqual(s.beutel, { haertling: 1, kraeutersud: 3 });
  assert.deepEqual(s.buendel, [{ ...hier, inhalt: { chitinspan: 7, federstahl: 2 } }]);
  assert.equal(hebeAuf(s, { ...hier, x: 110 }, G), null, 'zu weit weg');
  assert.equal(hebeAuf(s, { ...hier, region: 'fahlmoos' }, G), null, 'andere Region');
  const f = hebeAuf(s, { ...hier, x: 102 }, G)!;
  assert.deepEqual(f.stand, { beutel: { haertling: 1, kraeutersud: 3, chitinspan: 7, federstahl: 2 }, buendel: [] });
});

test('Ohne loses Material und ohne Bündel ändert ein Tod nichts', () => {
  const s = stand({ beutel: { kraeutersud: 1 } });
  assert.equal(falle(s, hier, G, 1000), s);
});

test('Beim zweiten Tod nimmt der Befall das Bündel, ein Tier in der Nähe gibt es zurück', () => {
  let s = falle(falle(stand(), hier, G, 1000), { ...hier, x: 300 }, G, 2000);
  assert.equal(naechstesBuendel(s, hier), null, 'liegt nicht mehr da');
  for (const nichts of [sieg(s, 'getoetet', 110, 1500), sieg(s, 'umgangen', 110, 3000), sieg(s, 'getoetet', 110, 3000, true), sieg(s, 'getoetet', 900, 3000)]) assert.equal(vomTraeger(nichts, G), null);
  for (const art of ['getoetet', 'gereinigt'] as const) assert.deepEqual(vomTraeger(sieg(s, art, 110, 3000), G)!.genommen, { chitinspan: 7, federstahl: 2 });
  s = sieg(s, 'gereinigt', 110, 3000); s = { ...s, ...vomTraeger(s, G)!.stand };
  assert.deepEqual([s.buendel, vomTraeger(s, G)], [[], null], 'nur einmal');
});

test('Nach drei Rasten liegt ein getragenes Bündel wieder da', () => {
  const s = falle(falle(stand(), hier, G, 1000), hier, G, 2000);
  assert.equal(naechstesBuendel(rasten(s, 2), hier), null);
  assert.equal(naechstesBuendel(rasten(s, 3), hier)?.nummer, 0);
});

test('Was nicht in den Beutel passt, bleibt liegen', () => {
  const s = { ...falle(stand({ beutel: { chitinspan: 30 } }), hier, G, 1000), beutel: { chitinspan: 25 } };
  const f = hebeAuf(s, hier, G)!;
  assert.deepEqual([f.stand.beutel.chitinspan, f.stand.buendel![0].inhalt], [40, { chitinspan: 15 }]);
  assert.equal(hebeAuf({ ...s, ...f.stand }, hier, G), null, 'Beutel voll');
});

test('Über viele Tode, Siege und Rasten geht kein Stück verloren', () => {
  let s = stand(), wurf = 7; const z = () => (wurf = wurf * 16807 % 2147483647) / 2147483647, soll = summe(s);
  for (let t = 1; t < 3000; t++) {
    const ort = { ...hier, x: z() * 400 }, w = z();
    if (w < 0.25) s = falle(s, ort, G, t);
    else if (w < 0.5) { s = sieg(s, z() < 0.5 ? 'getoetet' : 'gereinigt', ort.x, t); const f = vomTraeger(s, G); if (f) s = { ...s, ...f.stand }; }
    else if (w < 0.6) s = rasten(s, 1);
    else { const b = s.buendel?.[0], f = b && hebeAuf(s, b, G); if (f) s = { ...s, ...f.stand }; }
    assert.deepEqual(summe(s), soll, `Schritt ${t}`);
  }
});

test('Der Spielstand behält Bündel, alte Stände laden ohne', () => {
  const runde = (s: Spielstand) => (oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand) as unknown as { huelle: { spiel: Spielstand } }).huelle.spiel;
  const s = falle(falle(stand(), hier, G, 1000), hier, G, 2000);
  assert.deepEqual(runde(s).buendel, s.buendel);
  assert.equal(runde(stand()).buendel, undefined);
});
