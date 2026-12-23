/** Tausch bei den Bewohnern und Lohn für ruhige Reviere (D899). */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import oekonomie from '../content/oekonomie.json';
import { Gegenstand, Oekonomie, Revierkarte } from '../src/data/schema.js';
import { baueRevierwelt, bestand, regelnAus } from '../src/spiel/reviere.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { TAUSCHE, ruhelohn, tausche, tauscheBei } from '../src/spiel/tausch.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const json = (d: string) => readdirSync(d).filter(f => f.endsWith('.json')).map(f => lies(`${d}/${f}`));
const waren = new Map(json('content/gegenstaende').map(g => Gegenstand.parse(g)).map(g => [g.id, g]));
const ohneWirkung = (g: string) => waren.get(g)?.wirkung.art === 'zeug';
const regeln = regelnAus(Oekonomie.parse(oekonomie));
const welt = baueRevierwelt(json('content/reviere').map(r => Revierkarte.parse(r)),
  json('content/regions').map(r => ({ id: r.id, bbox: r.bbox })));
const mit = (beutel: Record<string, number>, rasten = 0): Spielstand =>
  ({ ...LEERER_STAND, beutel, reviere: { ...LEERER_STAND.reviere, rasten } });
const tal = welt.reviereVon('oental');

/** `n` Tiere eines Reviers mit demselben Ausgang. Die Lage ist der erste Punkt, den das Revier selbst wiederfindet. */
function eingriffe(s: Spielstand, revier: string, art: 'gereinigt' | 'getoetet', n: number): Spielstand {
  for (let x = -3000; x <= 3000; x += 50) for (let z = -3000; z <= 3000; z += 50) {
    if (welt.revierAn('oental', x, z)?.id !== revier) continue;
    const neu = Array.from({ length: n }, (_, i) => ({ art, gegnerId: `${revier}-${art}-${i}`, region: 'oental', x, z, zeit: i }));
    return { ...s, begegnungen: [...s.begegnungen, ...neu] };
  }
  throw new Error(`Keine Lage in ${revier}`);
}
function lade(s: Spielstand): Spielstand {
  const o = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
  assert.equal(o.art, 'ok');
  return (o as Extract<typeof o, { art: 'ok' }>).huelle.spiel as Spielstand;
}
const noetig = (id: string) => Math.ceil(bestand(welt.revier(id)!) * regeln.mindestBestand * regeln.ruhigMindestens);

test('IDs sind eindeutig, und jeder Bewohner zeigt nur, was er wirklich gibt', () => {
  assert.equal(new Set(TAUSCHE.map(t => t.id)).size, oekonomie.tausch.length);
  const alles = mit({ 'lieferbuch-esse': 1, 'zettel-harz-auf-leinen': 1 });
  assert.deepEqual(tauscheBei('dorf-schmied', mit({}), ohneWirkung), [], 'ohne Lieferbuch nichts, Kleidung nie');
  assert.deepEqual(tauscheBei('dorf-schmied', alles, ohneWirkung).map(t => t.id), ['dorf-schmied:federstahl']);
  assert.deepEqual(tauscheBei('dorf-magd', alles, ohneWirkung).map(t => t.id), ['dorf-magd:harzverband']);
  assert.equal(tausche('dorf-schmied:chitinweste', mit({ chitinspan: 20, federstahl: 2 }), ohneWirkung), null);
});

test('Ein Tausch bucht genau die Preise, und ohne Ware geht nichts', () => {
  const s = mit({ reinprobe: 3 }), neu = tausche('dorf-alte:reinkultur', s, ohneWirkung)!;
  assert.deepEqual(neu.beutel, { reinprobe: 1, reinkultur: 1 });
  assert.deepEqual(s.beutel, { reinprobe: 3 }, 'der alte Stand bleibt');
  assert.equal(tausche('dorf-alte:reinkultur', { ...s, ...neu }, ohneWirkung), null);
  assert.equal(tausche('gibt-es-nicht', s, ohneWirkung), null);
});

test('Einmal je Rast gilt je Tausch, auch nach dem Laden', () => {
  const s = mit({ chitinspan: 3, koeder: 1 }, 4);
  const eins = { ...s, ...tausche('dorf-foerster:koeder', s, ohneWirkung)! };
  const stand = lade(eins);
  assert.equal(tauscheBei('dorf-foerster', stand, ohneWirkung)[0].ruht, true);
  assert.equal(tausche('dorf-foerster:koeder', stand, ohneWirkung), null);
  assert(tausche('dorf-wirt:zunder', stand, ohneWirkung), 'der Wirt ist davon nicht betroffen');
  assert(tausche('dorf-foerster:koeder', { ...stand, reviere: { ...stand.reviere, rasten: 5 } }, ohneWirkung));
});

test('Ohne Rast lässt sich nichts endlos vermehren', () => {
  let s = mit(Object.fromEntries([...waren.keys()].map(g => [g, 30]))), n = 0;
  for (let weiter = true; weiter;) {
    weiter = false;
    for (const t of TAUSCHE) { const neu = tausche(t.id, s, ohneWirkung); if (neu) { s = { ...s, ...neu }; weiter = true; n++; } }
    assert(n < 100, 'Kreislauf');
  }
  assert(n > 0);
});

test('Ruhig heißt: genug gereinigt, nicht zu viel getötet; jedes Revier zahlt einmal', () => {
  const id = tal[0].id, n = noetig(id);
  assert.equal(ruhelohn(welt, regeln, mit({})), null);
  assert.equal(ruhelohn(welt, regeln, eingriffe(mit({}), id, 'gereinigt', n - 1)), null);
  assert.equal(ruhelohn(welt, regeln, eingriffe(eingriffe(mit({}), id, 'gereinigt', n), id, 'getoetet', n)), null);
  const s = eingriffe(mit({ setzling: 1 }), id, 'gereinigt', n), lohn = ruhelohn(welt, regeln, s)!;
  assert.deepEqual(lohn.reviere, [id]);
  assert.deepEqual(lohn.stand.beutel, { setzling: 2, reinprobe: 1 });
  assert.equal(ruhelohn(welt, regeln, { ...s, ...lohn.stand }), null, 'kein zweites Mal');
  assert.equal(ruhelohn(welt, regeln, lade({ ...s, ...lohn.stand })), null, 'auch nicht nach dem Laden');
});

test('Wer das ganze Tal zur Ruhe bringt, bekommt genug Reinkulturen für die vier Verhärteten dort', () => {
  let s = mit({});
  for (const r of tal) s = eingriffe(s, r.id, 'gereinigt', noetig(r.id));
  s = { ...s, ...ruhelohn(welt, regeln, s)!.stand };
  for (let neu; (neu = tausche('dorf-alte:reinkultur', s, ohneWirkung));) s = { ...s, ...neu };
  assert.equal(s.beutel.reinkultur, Math.floor(tal.length / 2));
  assert(s.beutel.reinkultur >= lies('content/verhaertete.json').filter((v: { region: string }) => v.region === 'oental').length);
});

test('Statt des Fundes öffnet auch der abgeholte Auftrag den Tausch (D902)', () => {
  const s = mit({ chitinspan: 5 }), ids = (a: Spielstand['auftraege']) => tauscheBei('dorf-schmied', { ...s, auftraege: a }, ohneWirkung).map(t => t.id);
  assert.deepEqual(ids({ 'was-am-werkstor-haengt': 'angenommen' }), []);
  assert.deepEqual(ids({ 'was-am-werkstor-haengt': 'abgeholt' }), ['dorf-schmied:federstahl']);
});
