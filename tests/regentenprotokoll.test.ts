import assert from 'node:assert/strict';
import { test } from 'node:test';
import flussvaterRoh from '../content/regenten/flussvater.json';
import wehrfundRoh from '../content/fragmente/stauwehr.json';
import { Fragment, Regent } from '../src/data/schema.js';
import { heile } from '../src/spiel/heilung.js';
import { FLUSSVATER_PROTOKOLL, protokollAmRegenten, protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const flussvater = Regent.parse(flussvaterRoh);
const wehrfund = Fragment.parse(wehrfundRoh);
const frueherSieg: Spielstand = { ...LEERER_STAND, regenten: [flussvater.id],
  besiegt: [`regent:${flussvater.id}`], fragmente: [wehrfund.id] };
const direktGereinigt: Spielstand = { ...LEERER_STAND, regenten: [flussvater.id], geheilt: [flussvater.id] };

function neuLaden(stand: Spielstand): Spielstand {
  const geladen = oeffne(JSON.parse(JSON.stringify(verpacke(stand))), ergaenzeStand);
  assert.equal(geladen.art, 'ok');
  return geladen.huelle.spiel;
}

test('Gespräch und Wehrfund sind verschiedene Einträge; der Gesprächseintrag hat keinen Fundort', () => {
  assert.equal(FLUSSVATER_PROTOKOLL.regent, flussvater.id);
  assert.equal(FLUSSVATER_PROTOKOLL.region, flussvater.region);
  assert.notEqual(FLUSSVATER_PROTOKOLL.id, wehrfund.id);
  assert.equal(Object.hasOwn(FLUSSVATER_PROTOKOLL, 'ort'), false);
});

test('früher Sieg und gelesener Wehrfund öffnen das Gespräch erst nach der Heilung', () => {
  assert.equal(protokollAmRegenten(LEERER_STAND, flussvater), 'verschlossen');
  assert.equal(protokollAmRegenten(frueherSieg, flussvater), 'verschlossen');
  assert.equal(protokollNachAnsprache(frueherSieg, flussvater, true), undefined);
  assert.deepEqual(frueherSieg.fragmente, [wehrfund.id]);
});

test('direkte Reinigung macht den Flussvater ansprechbar, auch vor der Rast und ohne Wehrfund', () => {
  const stand = neuLaden(direktGereinigt);
  assert.equal(protokollAmRegenten(stand, flussvater), 'ansprechbar');
  assert.equal(protokollNachAnsprache(stand, flussvater, false), undefined);
  assert.equal(protokollNachAnsprache(stand, flussvater, true), FLUSSVATER_PROTOKOLL.id);
  assert.deepEqual(stand.fragmente, []);
  assert.ok(!stand.besiegt.includes(`regent:${flussvater.id}`));
});

test('ein geheilter Altstand ohne Abschlusseintrag kann den Flussvater ansprechen', () => {
  const alt = neuLaden({ ...LEERER_STAND, geheilt: [flussvater.id] });
  assert.deepEqual(alt.regenten, []);
  assert.equal(protokollAmRegenten(alt, flussvater), 'ansprechbar');
  assert.equal(protokollNachAnsprache(alt, flussvater, true), FLUSSVATER_PROTOKOLL.id);
});

test('Ansprache gehört zur Œntaler Begegnung', () => {
  assert.equal(protokollNachAnsprache(direktGereinigt, { ...flussvater, region: 'fahlmoos' }, true), undefined);
  assert.equal(protokollNachAnsprache(direktGereinigt, { ...flussvater, id: 'brutmutter' }, true), undefined);
});

test('spätes Umschreiben über die echte Heilungsregel öffnet das Gespräch ohne Nebenwirkungen am Heft', () => {
  const beutel = Object.fromEntries(flussvater.reinkulturen.map(id => [id, 1]));
  const heilung = heile(flussvater, { ...frueherSieg, beutel });
  assert.ok(heilung);
  const stand = neuLaden({ ...frueherSieg, ...heilung });
  assert.equal(protokollAmRegenten(stand, flussvater), 'ansprechbar');
  assert.equal(protokollNachAnsprache(stand, flussvater, true), FLUSSVATER_PROTOKOLL.id);
  assert.deepEqual(stand.fragmente, [wehrfund.id]);
  assert.deepEqual(stand.beutel, {});
});

test('geladener Fund bleibt am Wehr nachlesbar und unterscheidet sich von einer ersten Vergabe', () => {
  const id = protokollNachAnsprache(direktGereinigt, flussvater, true);
  assert.ok(id);
  // Dieselbe Fragmentliste, die der vorhandene Fundpfad beim ersten Lesen ergänzt.
  const stand = neuLaden({ ...direktGereinigt, fragmente: [id] });
  assert.equal(protokollAmRegenten(stand, flussvater), 'gelesen');
  assert.equal(protokollNachAnsprache(stand, flussvater, true), id);
  assert.deepEqual(stand.fragmente, [id]);
});
