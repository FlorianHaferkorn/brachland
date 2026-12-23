import assert from 'node:assert/strict';
import { test } from 'node:test';
import ankunft from '../content/orte/torfstadel/ankunft.json';
import torfstadel from '../content/orte/torfstadel.json';
import hinterauer from '../content/orte/torfhuette-stecherin.json';
import { fahlmoosAnkunftshinweis } from '../src/spiel/fahlmoos-einstieg.js';
import { fahlmoosWegtext } from '../src/spiel/fahlmoos-wegtext.js';

test('Vor dem ersten Besuch bleibt der unveränderte Ankunftstext auch ohne HUD-Hinweis lesbar', () => {
  const besuche = ['terrasse-saal'];
  const weg = fahlmoosWegtext(ankunft.nach, besuche);
  assert.deepEqual(weg, { titel: 'Vom Südrand zum Torfstadel', text: ankunft.text });
  assert.equal(weg.text, fahlmoosAnkunftshinweis(ankunft.von, ankunft.nach, besuche));
  assert.deepEqual(fahlmoosWegtext(ankunft.nach, JSON.parse(JSON.stringify(besuche))), weg);
  assert.deepEqual(Object.keys(weg).sort(), ['text', 'titel'], 'Die Wegbeschreibung erzeugt keine Kartenkoordinate');
});

test('Nach dem Öffnen des Stadels nennt der vorhandene Ortstext den Weiterweg', () => {
  const besuche = ['terrasse-saal', torfstadel.id];
  const weg = fahlmoosWegtext(torfstadel.region, besuche);
  assert.deepEqual(weg, { titel: 'Vom Torfstadel zu Hinterauer', text: torfstadel.text });
  assert.match(weg.text, /Norden.*Filzenrand.*rechts.*Torfhütte am Wirtschaftsweg.*Hinterauer/);
  assert.equal(fahlmoosAnkunftshinweis(ankunft.von, torfstadel.region, besuche), undefined);
  assert.deepEqual(fahlmoosWegtext(torfstadel.region, JSON.parse(JSON.stringify(besuche))), weg);
});

test('Nach direktem oder regulärem Besuch bei Hinterauer endet die Einstiegshilfe', () => {
  assert.equal(fahlmoosWegtext(hinterauer.region, [hinterauer.id]), undefined);
  assert.equal(fahlmoosWegtext(hinterauer.region, [torfstadel.id, hinterauer.id]), undefined);
  assert.equal(fahlmoosWegtext(hinterauer.region, [hinterauer.id, torfstadel.id]), undefined);
});

test('Auf anderen Karten und ohne reguläre Regionsangabe erscheint kein Fahlmoos-Text', () => {
  for (const region of [ankunft.von, undefined]) {
    assert.equal(fahlmoosWegtext(region, []), undefined);
    assert.equal(fahlmoosWegtext(region, [torfstadel.id]), undefined);
  }
  assert.equal(fahlmoosWegtext(ankunft.nach, [])?.text, ankunft.text);
});
