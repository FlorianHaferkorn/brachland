import './alteregel.js';
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { Auftrag, Regent } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { fehlende, regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import { ergaenzeOentalProben } from '../src/spiel/oental-probenstand.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import alterAnfang from './staende/v1-frueh-ohne-neue-felder.json';
import alterWeg from './staende/v1-oental-unterwegs.json';
import magdRoh from '../content/auftraege/nach-vorher-schmecken.json';
import wartRoh from '../content/auftraege/was-am-stollen-steht.json';
import wirtRoh from '../content/auftraege/was-der-tresen-weiss.json';
import flussvaterRoh from '../content/regenten/flussvater.json';

const flussvater = Regent.parse(flussvaterRoh);
const [magd, wart, wirt] = [magdRoh, wartRoh, wirtRoh].map(a => Auftrag.parse(a));
const [saatgut, katalysator, wasser] = flussvater.reinkulturen;

function laden(roh: unknown): Spielstand {
  const geladen = oeffne(JSON.parse(JSON.stringify(roh)), ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error('Der geprüfte Spielstand muss ladbar sein.');
  return geladen.huelle.spiel;
}

test('Vor D240 belegte Abholungen schließen den fehlenden Kultursatz nach dem Laden', () => {
  // Vor D240 galten dieselben Auftrags-IDs. Magd und Wart hatten andere Fundziele.
  const alt = laden({
    ...alterAnfang, version: 1,
    fragmente: ['silo-hof', 'absetzbecken', 'stollenmund'],
    auftraege: { [magd.id]: 'abgeholt', [wart.id]: 'abgeholt', [wirt.id]: 'abgeholt' },
    beutel: { kraeutersud: 3, harzverband: 2, reinkultur: 1 },
    regenten: [flussvater.id],
  });
  for (const auftrag of [magd, wart, wirt]) equal(lage(auftrag, alt.auftraege, alt), 'abgeholt');
  deepStrictEqual(fehlende(flussvater, alt), [saatgut, katalysator, wasser]);
  equal(regentenfortschritt(flussvater, alt, 'umschreiben'), null);

  const neu = ergaenzeOentalProben(alt);
  deepStrictEqual(neu.beutel, { ...alt.beutel, [saatgut]: 1, [katalysator]: 1, [wasser]: 1 });
  deepStrictEqual(neu.fragmente, alt.fragmente);
  deepStrictEqual(neu.auftraege, alt.auftraege);
  deepStrictEqual(neu.regenten, alt.regenten);
  deepStrictEqual(neu.geheilt, alt.geheilt);
  equal(regentenlage(flussvater, neu), 'bereit');

  const wirkung = regentenfortschritt(flussvater, neu, 'umschreiben');
  ok(wirkung);
  const geheilt = laden(verpacke({ ...neu, ...wirkung }));
  deepStrictEqual(geheilt.beutel, alt.beutel);
  equal(ergaenzeOentalProben(geheilt), geheilt);
  equal(regentenfortschritt(flussvater, geheilt, 'umschreiben'), null);
});

test('Gemischte Stände bekommen nur fehlende Teile nach dokumentierter Abholung', () => {
  const stand: Spielstand = {
    ...LEERER_STAND,
    region: 'fahlmoos',
    beutel: { [katalysator]: 2, kraeutersud: 1 },
    auftraege: { [magd.id]: 'angenommen', [wart.id]: 'abgeholt', [wirt.id]: 'abgeholt' },
  };
  const repariert = ergaenzeOentalProben(stand);
  deepStrictEqual(repariert.beutel, { ...stand.beutel, [wasser]: 1 });
  deepStrictEqual(fehlende(flussvater, repariert), [saatgut]);
  equal(regentenlage(flussvater, repariert), 'unbesiegt');
  equal(repariert.region, stand.region);
  equal(stand.beutel[wasser], undefined);
  const geladen = laden(verpacke(repariert));
  equal(ergaenzeOentalProben(geladen), geladen);
});

test('Ein erster Fund und offene Aufträge bleiben der normalen Abholung vorbehalten', () => {
  equal(ergaenzeOentalProben(LEERER_STAND), LEERER_STAND);
  const unterwegs = laden(alterWeg);
  ok(unterwegs.fragmente.includes('absetzbecken'));
  equal(lage(wirt, unterwegs.auftraege, unterwegs), 'offen');
  equal(ergaenzeOentalProben(unterwegs), unterwegs);

  const gefragt: Spielstand = { ...unterwegs, auftraege: { ...unterwegs.auftraege, [wirt.id]: 'angenommen' } };
  equal(lage(wirt, gefragt.auftraege, gefragt), 'erfuellt');
  equal(ergaenzeOentalProben(gefragt), gefragt);
});

test('Vorhandene Satzteile und die direkte Reinigung behalten denselben Verbrauch', () => {
  const stand: Spielstand = {
    ...LEERER_STAND,
    beutel: { [saatgut]: 1, [katalysator]: 1, [wasser]: 1, kraeutersud: 2 },
    auftraege: { [magd.id]: 'abgeholt', [wart.id]: 'abgeholt', [wirt.id]: 'abgeholt' },
  };
  equal(ergaenzeOentalProben(stand), stand);
  equal(regentenlage(flussvater, stand), 'wahl');
  const gereinigt = regentenfortschritt(flussvater, stand, 'reinigen');
  ok(gereinigt);
  const geladen = laden(verpacke({ ...stand, ...gereinigt }));
  deepStrictEqual(geladen.beutel, { kraeutersud: 2 });
  equal(ergaenzeOentalProben(geladen), geladen);
  deepStrictEqual(geladen.besiegt, []);
  equal(regentenlage(flussvater, geladen), 'geheilt');
});
