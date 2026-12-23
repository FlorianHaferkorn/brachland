/** D912: Fundwaffen: wem was fehlt, woher es kommt, und ob man zu Fuß hinkommt. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fehlendeWaffen, nimmWaffen, uebergabe, waffeInDerNaehe } from '../src/spiel/fundwaffen.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { imPolygon } from '../src/world/osm.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';

const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, region: 'oental', ...neu });
const w = await ladeSpielwelt('oental');
const nachWelt = (o: [number, number]) => w.nachWelt(o) as [number, number];
const ort = (pfad: string) => nachWelt(JSON.parse(readFileSync(`content/${pfad}.json`, 'utf8')).ort);

test('Neu beginnt man mit der Klinge, Funde und Lohn schließen die Lücke', () => {
  assert.deepEqual(fehlendeWaffen(stand()), ['axt', 'speer']);
  assert.deepEqual(uebergabe(stand()), []);
  const s = stand({ auftraege: { 'bis-zur-kante': 'abgeholt' } });
  assert.deepEqual([fehlendeWaffen(s), uebergabe(s).map(f => f.gegenstand)], [['axt'], ['fundwaffe-speer']]);
  const danach = { ...s, beutel: nimmWaffen(s, uebergabe(s)) };
  assert.deepEqual([danach.beutel['fundwaffe-speer'], uebergabe(danach)], [1, []]);
  assert.deepEqual(fehlendeWaffen(stand({ auftraege: { 'bis-zur-kante': 'angenommen' } })), ['axt', 'speer']);
});

test('Eine geschärfte Waffe aus einem alten Stand bleibt', () => {
  const s = stand({ waffenStufen: { klinge: 1, axt: 2, speer: 0 } });
  assert.deepEqual([fehlendeWaffen(s), uebergabe(s).map(f => f.waffe)], [['speer'], ['axt']]);
});

test('Die Axt liegt trocken, frei und eben, man kommt vom Wart zu Fuß hin und nicht durchs Lager', () => {
  const [wx, wz] = ort('orte/steinbruch-wart'), fund = waffeInDerNaehe(stand(), 'oental', { x: wx, z: wz }, nachWelt, 60)!;
  assert.equal(fund.waffe, 'axt');
  assert.equal(waffeInDerNaehe(stand(), 'oental', { x: wx, z: wz }, nachWelt), null, 'nicht schon beim Wart in Griffweite');
  assert.equal(waffeInDerNaehe(stand(), 'fahlmoos', fund, nachWelt), null);
  assert.equal(waffeInDerNaehe(stand({ beutel: { 'fundwaffe-axt': 1 } }), 'oental', fund, nachWelt), null, 'nur einmal');
  assert.ok(Math.hypot(fund.x - wx - 55, fund.z - wz - 40) > 22 + 20, 'Abstand zum Lager am Bruchweg');
  const haeuser = w.welt.gebaeude.map(g => g.punkte.map(q => nachWelt(q as [number, number])));
  const frei = (x: number, z: number) => w.feld.wasserTiefe(x, z) < 0.3 && !haeuser.some(p => Math.hypot(p[0][0] - x, p[0][1] - z) < 80 && imPolygon([x, z], p));
  assert.ok(frei(fund.x, fund.z));
  // Schrittweise von der Axt aus, je Meter höchstens 0,7 m Stufe, bis neben den Wart.
  const besucht = new Set(['0,0']), offen: [number, number][] = [[0, 0]];
  let da = false;
  for (let k = 0; k < offen.length && !da; k++) {
    const [i, j] = offen[k], x = fund.x + i, z = fund.z + j;
    da = Math.hypot(x - wx, z - wz) < 6;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const s = `${i + a},${j + b}`;
      if (besucht.has(s) || Math.abs(i + a) > 60 || Math.abs(j + b) > 60) continue;
      if (!frei(x + a, z + b) || Math.abs(w.feld.hoehe(x + a, z + b) - w.feld.hoehe(x, z)) > 0.7) continue;
      besucht.add(s); offen.push([i + a, j + b]);
    }
  }
  assert.ok(da, 'kein Fußweg vom Wart zur Axt');
});
