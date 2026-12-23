/** Sudflasche: Heilung zwischen den Kämpfen (D900). */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import oekonomie from '../content/oekonomie.json';
import { Oekonomie } from '../src/data/schema.js';
import { flasche } from '../src/spiel/oekonomie.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { ausbauBei, baueAus, flascheninhalt, nimm, trinke } from '../src/spiel/sudflasche.js';

const mit = (beutel: Record<string, number> = {}, rasten = 0, f?: Spielstand['flasche']): Spielstand =>
  ({ ...LEERER_STAND, beutel, reviere: { ...LEERER_STAND.reviere, rasten }, ...(f ? { flasche: f } : {}) });
function schluck(s: Spielstand, leben: number) {
  const e = trinke(s, leben);
  assert.equal(e.art, 'getrunken');
  const g = e as Extract<typeof e, { art: 'getrunken' }>;
  return { leben: g.leben, stand: { ...s, ...g.stand } };
}
function lade(s: Spielstand): Spielstand {
  const o = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
  assert.equal(o.art, 'ok');
  return (o as Extract<typeof o, { art: 'ok' }>).huelle.spiel as Spielstand;
}

test('Ein alter Stand ohne Flasche hat eine volle mit drei Schlucken zu 35 %', () => {
  assert.deepEqual(flascheninhalt(lade(mit())), { schlucke: 3, hoechstens: 3, staerke: 0.35, lose: 0 });
});

test('Jeder Schluck heilt und wird gezählt, über voll geht es nicht', () => {
  let s = mit(), leben = 0.1;
  for (const soll of [0.45, 0.8, 1]) { ({ stand: s, leben } = schluck(s, leben)); assert.ok(Math.abs(leben - soll) < 1e-9); }
  assert.equal(flascheninhalt(s).schlucke, 0);
  assert.deepEqual(trinke(s, 0.5), { art: 'leer' });
});

test('Wer unverletzt ist, verbraucht nichts', () => {
  assert.deepEqual(trinke(mit({ kraeutersud: 2 }), 1), { art: 'heil' });
});

test('Leere Flasche: Der lose Sud aus dem Beutel springt ein, erst dann ist Schluss', () => {
  const s = mit({ kraeutersud: 1 }, 2, { rast: 2, getrunken: 3, schlucke: 0, staerke: 0 });
  const n = schluck(s, 0.2);
  assert.equal(n.stand.beutel.kraeutersud, 0);
  assert.equal(s.beutel.kraeutersud, 1, 'der alte Stand bleibt');
  assert.deepEqual(trinke(n.stand, 0.2), { art: 'leer' });
});

test('Laden füllt die Flasche nicht, die nächste Rast schon', () => {
  const s = lade(schluck(schluck(mit({}, 4), 0.1).stand, 0.1).stand);
  assert.equal(flascheninhalt(s).schlucke, 1);
  const gerastet = { ...s, reviere: { ...s.reviere, rasten: 5 } };
  assert.equal(flascheninhalt(gerastet).schlucke, 3);
  assert.equal(flascheninhalt(schluck(gerastet, 0.1).stand).schlucke, 2);
});

test('Die Magd baut aus, bis nichts mehr zu tun ist, zum selben Ergebnis wie die Überschlagsrechnung', () => {
  const o = Oekonomie.parse(oekonomie), beutel = { setzling: 7, quellwasser: 3 };
  assert.ok(existsSync(`content/orte/${o.flasche.bei}.json`), 'den Ort gibt es');
  assert.deepEqual(ausbauBei('dorf-schmied', mit(beutel)), []);
  let s = mit(beutel, 1, { rast: 1, getrunken: 2, schlucke: 0, staerke: 0 }), kaeufe = 0;
  for (let z; (z = ausbauBei(o.flasche.bei, s).find(x => x.kann)); kaeufe++) s = { ...s, ...baueAus(z.id, s)! };
  const soll = flasche(beutel, o), ist = flascheninhalt(s);
  assert.equal(kaeufe, 5);
  assert.deepEqual([ist.hoechstens, ist.staerke, s.beutel], [soll.schlucke, soll.staerke, soll.rest]);
  assert.equal(ist.schlucke, 4, 'neue Schlucke sind gleich da, die getrunkenen nicht');
  assert.deepEqual(ausbauBei(o.flasche.bei, s), []);
  assert.deepEqual(flascheninhalt(lade(s)), ist);
});

test('Ohne Ware, am falschen Ort oder mit fremder ID baut niemand', () => {
  assert.equal(baueAus('dorf-magd:flasche-schlucke', mit({ setzling: 1 })), null);
  assert.equal(baueAus('dorf-schmied:flasche-schlucke', mit({ setzling: 9 })), null);
  assert.equal(baueAus('dorf-magd:harzverband', mit({ setzling: 9 })), null);
});

test('Unsinnige Zahlen im Stand sprengen die Grenzen nicht', () => {
  const i = flascheninhalt(mit({}, 0, { rast: 0, getrunken: 99, schlucke: 99, staerke: 99 }));
  assert.deepEqual([i.schlucke, i.hoechstens, i.staerke], [0, 6, 0.55]);
});

test('Heilmittel aus dem Beutel wirken einmal je Stück und nur bei Wunden (D902)', () => {
  const s = { beutel: { harzverband: 1, quellwasser: 1 } };
  assert.deepEqual(nimm('harzverband', .7, s, .2), { art: 'getrunken', leben: .2 + .7, stand: { beutel: { harzverband: 0, quellwasser: 1 } } });
  assert.equal((nimm('quellwasser', 1, s, .2) as { leben: number }).leben, 1);
  assert.equal(nimm('harzverband', .7, s, 1).art, 'heil');
  assert.equal(nimm('harzverband', .7, { beutel: {} }, .2).art, 'leer');
});
