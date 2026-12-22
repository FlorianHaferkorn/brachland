/** D780: Lebensvorrat über Begegnungen hinweg. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ausStand, gleicheAb, merke, mitVorrat, sturz, VOLL, type Abgleich } from '../src/kampf/lebensvorrat.js';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';

const koerper = () => baueKampfwelt(0, 0, 0, []).spielerin;

test('Aus dem Stand: fehlend oder leer heisst voll, niemand lädt tot', () => {
  for (const wert of [undefined, null, 0, -1, NaN, 'x']) assert.equal(ausStand(wert), VOLL);
  assert.equal(ausStand(0.25), 0.25);
  assert.equal(ausStand(7), VOLL);
});

test('Wer verwundet aus einem Kampf geht, beginnt den nächsten verwundet', () => {
  let vorrat = VOLL;
  const erster = koerper(), a: Abgleich = { zuletzt: null };
  gleicheAb(a, vorrat, erster);
  assert.equal(erster.leben, erster.werte.lebenMax);
  erster.leben -= 40;
  vorrat = merke(a, erster);
  const zweiter = koerper(), b: Abgleich = { zuletzt: null };
  gleicheAb(b, vorrat, zweiter);
  assert.equal(zweiter.leben, zweiter.werte.lebenMax - 40);
});

test('Der laufende Kampf bleibt führend, eine Änderung von aussen geht ein', () => {
  const k = koerper(), a: Abgleich = { zuletzt: null };
  let vorrat = VOLL;
  gleicheAb(a, vorrat, k);
  k.leben = 30;
  gleicheAb(a, vorrat, k);
  assert.equal(k.leben, 30, 'unveränderter Vorrat darf den Schaden nicht zurücknehmen');
  vorrat = merke(a, k);
  vorrat = sturz(vorrat, 0.1);
  gleicheAb(a, vorrat, k);
  assert.ok(Math.abs(k.leben - 20) < 1e-9);
  gleicheAb(a, VOLL, k);
  assert.equal(k.leben, k.werte.lebenMax);
});

test('Sturz zieht ab, nie unter null', () => {
  assert.equal(sturz(0.5, 0.2), 0.3);
  assert.equal(sturz(0.2, 0.9), 0);
  assert.equal(sturz(0.5, -1), 0.5);
});

test('Im Stand steht nur eine Wunde, voll heisst: kein Feld', () => {
  assert.equal(mitVorrat({ leben: 0.4 }, 0.7).leben, 0.7);
  for (const voll of [VOLL, undefined]) assert.equal('leben' in mitVorrat({ leben: 0.4 }, voll), false);
});

test('Die Rast füllt, eine gleichzeitige Wunde bleibt', () => {
  const vorher = { ...LEERER_STAND, leben: 0.4 };
  const erholt = mitVorrat(vorher, VOLL);
  assert.equal('leben' in uebernimmRastErholung(vorher, vorher, erholt), false);
  assert.equal(uebernimmRastErholung({ ...vorher, leben: 0.1 }, vorher, erholt).leben, 0.1);
});
