import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pruefeWehrfang, type Fangweg } from '../tools/mess/wehrfang-probe.js';

const wege: Fangweg[] = JSON.parse(readFileSync(new URL('../tools/mess/wehrfang-punkte.json', import.meta.url), 'utf8'));

test('Vom ergangenen Wehrhalt lösen beide intakten Vorkommen regulär aus und der Fußweg führt zurück', async t => {
  const lauf = await pruefeWehrfang(wege);
  assert.deepEqual(lauf.faenge.map(f => f.id), wege.map(w => w.id));
  assert(lauf.faenge.every(f => f.abstand <= 4.5));
  assert(lauf.faenge.every(f => Math.hypot(f.figur[0] - lauf.ende[0], f.figur[1] - lauf.ende[1]) > 50));
  assert(lauf.faenge[1].sekunde > lauf.faenge[0].sekunde);
  assert(Math.hypot(lauf.ende[0] - wege[0].punkte[0][0], lauf.ende[1] - wege[0].punkte[0][1]) <= .35);
  assert(lauf.meter > 400 && lauf.maxTiefe < 1.35);
  t.diagnostic(JSON.stringify(lauf));
});

test('Dieselben Landspuren fangen die Tiere auch bei abweichendem Gehtakt und zunächst kaltem Tierzustand', async t => {
  const lauf = await pruefeWehrfang(wege, { tempo: 3.8, mitAntritt: false });
  assert.deepEqual(lauf.faenge.map(f => f.id), wege.map(w => w.id));
  assert(lauf.faenge.every(f => f.abstand <= 4.5));
  t.diagnostic(JSON.stringify(lauf));
});

test('Die LOD0-Wasserbänder und Fallstreifen erfordern auf beiden Fangwegen kein Schwimmen', async t => {
  const { messeFangwasser } = await import('../tools/mess/wehrfang-wasser.js');
  const messung = await messeFangwasser(wege);
  for (const weg of messung) {
    assert(weg.proben > 4_000 && weg.fehlende === 0, weg.id);
    assert(weg.tiefste.tiefe < 1.35, weg.id);
  }
  t.diagnostic(JSON.stringify(messung));
});

test('Mit der alten Keiler-Abbruchstelle fehlt trotz nahen Spawnpunkts die Begegnung', async () => {
  const alt = wege.map((weg, i) => i === 1 ? { ...weg, punkte: weg.punkte.slice(0, -2) } : weg);
  await assert.rejects(() => pruefeWehrfang(alt), /erwartet.*wurzelkeiler:249:277.*tierAmEnde/);
});
