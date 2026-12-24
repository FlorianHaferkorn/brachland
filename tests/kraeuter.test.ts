/** D907: Kräuter pflücken, in die Flasche geben, Wirkung, Spielstand, Lage im Gelände. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { istNachgewachsen, naechsteStelle, pfluecke, SAMMELSTELLEN, type Stelle } from '../src/spiel/kraeuter.js';
import { masseAus } from '../src/spiel/reviere.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { beigabelage, beigabenIn, gibBei, krautwirkung, trinke } from '../src/spiel/sudflasche.js';

const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, ...neu });
const rast = (s: Spielstand, n = 1): Spielstand => ({ ...s, reviere: { ...s.reviere, rasten: s.reviere.rasten + n } });
const KRAEUTER = new Map([['fichtenspitzen', { traglast: 4 }]]);
const FICHTE: Stelle = { id: 'f', gegenstand: 'fichtenspitzen', x: 0, z: 0 };

test('Pflücken gibt eine Ernte, dann ruht die Stelle; der Beutel ist irgendwann voll', () => {
  let s = stand();
  const a = pfluecke(FICHTE, s, KRAEUTER)!;
  assert.equal(a.menge, SAMMELSTELLEN.menge);
  s = { ...s, ...a.stand };
  assert.equal(pfluecke(FICHTE, s, KRAEUTER), null, 'zweimal am selben Tag');
  assert.equal(naechsteStelle([FICHTE], 1, 0, s), null);
  assert.equal(istNachgewachsen(FICHTE, rast(s, SAMMELSTELLEN.nachRasten - 1)), false);
  s = rast(s, SAMMELSTELLEN.nachRasten);
  assert.equal(naechsteStelle([FICHTE], 1, 0, s)?.id, 'f');
  s = rast({ ...s, ...pfluecke(FICHTE, s, KRAEUTER)!.stand }, SAMMELSTELLEN.nachRasten);
  assert.equal(s.beutel.fichtenspitzen, 4);
  assert.equal(pfluecke(FICHTE, s, KRAEUTER), null, 'Traglast');
});

test('Die nächste Stelle gewinnt, außer Reichweite gibt es keine', () => {
  const b = { ...FICHTE, id: 'b', x: 2 };
  assert.equal(naechsteStelle([FICHTE, b], 1.4, 0, stand())?.id, 'b');
  assert.equal(naechsteStelle([FICHTE, b], 0, SAMMELSTELLEN.reichweiteM + 0.1, stand()), null);
});

test('Ein Kraut in die volle Flasche, bis zur nächsten Rast', () => {
  let s = stand({ beutel: { fichtenspitzen: 2, schafgarbe: 1, birkenporling: 1 } });
  assert.equal(beigabelage('birkenporling', s), 'fehlt', 'wirkt im Echtzeitspiel noch nicht');
  s = { ...s, ...gibBei('fichtenspitzen', s)! };
  assert.equal(s.beutel.fichtenspitzen, 1);
  assert.deepEqual(beigabenIn(s), ['fichtenspitzen']);
  assert.equal(beigabelage('fichtenspitzen', s), 'drin');
  assert.equal(gibBei('schafgarbe', s), null);
  const schluck = trinke(s, 0.4);
  assert.ok(schluck.art === 'getrunken' && schluck.kraut?.[0] === 'fichtenspitzen');
  s = { ...s, ...schluck.stand };
  assert.deepEqual(beigabenIn(s), ['fichtenspitzen'], 'auch nach dem ersten Schluck');
  s = rast(s);
  assert.deepEqual(beigabenIn(s), []);
  assert.equal(beigabelage('schafgarbe', s), 'geht');
  const ohne = trinke(s, 0.4);
  assert.ok(ohne.art === 'getrunken' && ohne.kraut === undefined);
  assert.equal(beigabelage('schafgarbe', { ...s, ...ohne.stand }), 'angetrunken');
});

test('D914: Mit der Technik passt ein zweites Kraut in die Flasche, ein drittes nicht', () => {
  let s = stand({ beutel: { fichtenspitzen: 2, schafgarbe: 1, baldrianwurzel: 1 }, gelernt: ['zweite-beigabe'] });
  s = { ...s, ...gibBei('fichtenspitzen', s)! };
  assert.equal(beigabelage('fichtenspitzen', s), 'drin', 'nicht zweimal dasselbe');
  s = { ...s, ...gibBei('schafgarbe', s)! };
  assert.deepEqual([beigabenIn(s), s.beutel.schafgarbe ?? 0, beigabelage('baldrianwurzel', s)], [['fichtenspitzen', 'schafgarbe'], 0, 'belegt']);
  const schluck = trinke(s, 0.4), w = schluck.art === 'getrunken' ? krautwirkung(schluck.kraut)! : null;
  assert.deepEqual([w?.erholung, w?.nachheilung, w?.griff, w?.dauerS], [1.15, 0.1, 0, 300]);
  assert.deepEqual(beigabenIn(rast(s)), []);
});

test('Der lose Sud aus dem Beutel hat kein Kraut', () => {
  let s = stand({ beutel: { schafgarbe: 1, kraeutersud: 1 } });
  s = { ...s, ...gibBei('schafgarbe', s)! };
  for (let i = 0; i < 3; i++) { const t = trinke(s, 0.1); assert.ok(t.art === 'getrunken' && t.kraut); s = { ...s, ...t.stand }; }
  const lose = trinke(s, 0.1);
  assert.ok(lose.art === 'getrunken' && lose.kraut === undefined);
});

test('Drei Kräuter wirken mit den Werten aus der Ökonomie', () => {
  assert.equal(krautwirkung('fichtenspitzen')!.erholung, 1.15);
  assert.deepEqual([krautwirkung('baldrianwurzel')!.erholung, krautwirkung('baldrianwurzel')!.griff], [1, -0.25]);
  assert.deepEqual([krautwirkung('schafgarbe')!.nachheilung, krautwirkung('schafgarbe')!.nachheilungS], [0.1, 10]);
  assert.equal(krautwirkung('birkenporling'), null);
  assert.equal(krautwirkung(undefined), null);
});

test('Der Spielstand behält Ernte und Beigabe, alte Stände laden ohne', () => {
  const runde = (s: Spielstand) => {
    const o = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
    assert.equal(o.art, 'ok');
    return (o as unknown as { huelle: { spiel: Spielstand } }).huelle.spiel;
  };
  let s = stand();
  s = { ...s, ...pfluecke(FICHTE, s, KRAEUTER)!.stand };
  s = runde({ ...s, ...gibBei('fichtenspitzen', s)! });
  assert.deepEqual(beigabenIn(s), ['fichtenspitzen']);
  assert.deepEqual(s.gepflueckt, { f: 0 });
  assert.equal(runde(stand({ flasche: { rast: 0, getrunken: 1, schlucke: 0, staerke: 0 } })).flasche?.beigabe, undefined);
});

test('Jedes wirksame Kraut wächst in beiden Regionen an mehreren weit getrennten Stellen', () => {
  for (const region of ['oental', 'fahlmoos']) {
    const bbox = JSON.parse(readFileSync(`content/regions/${region}.json`, 'utf8')).bbox as [number, number, number, number];
    const { breite, tiefe } = masseAus(bbox), [sued, west, nord, ost] = bbox;
    for (const kraut of ['fichtenspitzen', 'baldrianwurzel', 'schafgarbe']) {
      const orte = SAMMELSTELLEN.stellen.filter(s => s.region === region && s.gegenstand === kraut)
        .map(s => [(s.ort[1] - west) / (ost - west) * breite, (nord - s.ort[0]) / (nord - sued) * tiefe]);
      assert.equal(orte.length, SAMMELSTELLEN.jeRegion, `${region} ${kraut}`);
      orte.forEach((a, i) => orte.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= SAMMELSTELLEN.abstandM - 1, `${region} ${kraut} zu dicht`)));
    }
  }
});
