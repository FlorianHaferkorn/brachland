import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import {
  bestaetigteTauchluft, fuelleTauchluft, neueTauchluft, neuerTauchgang, schwimmtempo,
  TAUCHLUFT_MAX, tauchgangSchritt, tauchlot, tauchschrittFrei,
} from '../src/spieler/tauchen.js';

const lot = { sohle: -16, schwimmY: 0 };
const liter = (ist: number, soll: number) => ok(Math.abs(ist - soll) < 1e-8, `${ist} l statt ${soll} l`);
const bereit = () => tauchgangSchritt(neuerTauchgang(), 0, 0.1, lot, false);

test('D411: Die Oberfläche verbraucht auch auf beiden langen Etappen keine Flaschenluft', () => {
  equal(TAUCHLUFT_MAX, 300);
  const tempo = schwimmtempo(true, 1.6, false);
  equal(tempo, BEWEGUNG.tauchen.tempo);
  equal(tempo, 2.25);
  equal(schwimmtempo(false, 1.6, true), 1.6);
  liter(schwimmtempo(false, 1.6, false), 0.72);
  for (const strecke of [944, 1420]) {
    const lauf = tauchgangSchritt(bereit().gang, 0, strecke / tempo, lot, false);
    equal(lauf.y, 0);
    liter(lauf.gang.luft.liter, 300);
  }
});

test('Beim Eintreten gedrückt gehaltene Renntaste taucht erst nach Loslassen und erneutem Druck', () => {
  const einstieg = tauchgangSchritt(neuerTauchgang(), 0.1, 0.2, lot, true);
  equal(einstieg.y, 0);
  equal(tauchgangSchritt(einstieg.gang, 0, 0.1, lot, true).y, 0);
  const frei = tauchgangSchritt(einstieg.gang, 0, 0.1, lot, false);
  const ab = tauchgangSchritt(frei.gang, 0, 0.2, lot, true);
  ok(Math.abs(ab.y + 0.15) < 1e-8);
  equal(ab.gang.modus, 'taucht');
  liter(ab.gang.luft.liter, 300 - 2 * 1.0075 * 0.2);
  const auf = tauchgangSchritt(ab.gang, ab.y, 1, lot, false);
  equal(auf.y, 0);
  equal(auf.gang.modus, 'oberflaeche');
  liter(auf.gang.luft.liter, 300 - 2 * 1.0075 * 0.4);
});

test('Bodendruck und Zeitfaktor rechnen auf 5 m genau 3 Liter je Sekunde ab', () => {
  const start = bereit();
  const bisSohle = tauchgangSchritt(start.gang, start.y, 5 / 0.75, { ...lot, sohle: -5 }, true);
  equal(bisSohle.y, -5);
  liter(bisSohle.gang.luft.liter, 300 - 2.5 * (5 / 0.75));
  const grundzeit = tauchgangSchritt(bisSohle.gang, -5, 10, { ...lot, sohle: -5 }, true);
  equal(grundzeit.y, -5);
  liter(grundzeit.gang.luft.liter, bisSohle.gang.luft.liter - 30);
});

test('Mit gedrückter Taste erzwingt die Aufstiegsreserve die sichere Rückkehr und sperrt weiteres Sinken', () => {
  let stand = bereit();
  let tiefste = 0;
  let aufstieg = false;
  for (let i = 0; i < 1600; i++) {
    const naechster = tauchgangSchritt(stand.gang, stand.y, 0.05, lot, true);
    if (naechster.y > stand.y) aufstieg = true;
    if (aufstieg) ok(naechster.y >= stand.y);
    ok(naechster.y >= lot.sohle && naechster.y <= lot.schwimmY);
    ok(naechster.gang.luft.liter >= 0);
    tiefste = Math.min(tiefste, naechster.y);
    stand = naechster;
  }
  equal(tiefste, lot.sohle);
  equal(aufstieg, true);
  equal(stand.y, lot.schwimmY);
  equal(stand.gang.bereit, false);
  ok(stand.gang.luft.liter < 1);
});

test('Trockenes, flaches, widersprüchliches oder ungültiges Lot gibt keinen Tauchpfad frei', () => {
  const wasser = tauchlot(-2, 0, 2, 1.3, 1.15);
  ok(wasser);
  ok(tauchschrittFrei(wasser, -1.7));
  equal(tauchschrittFrei(wasser, -2.01), false);
  equal(tauchschrittFrei(wasser, -1), false);
  equal(tauchschrittFrei(null, -1.7), false);
  equal(tauchlot(-0.2, 0, 4, 1.3, 1.15), null);
  equal(tauchlot(-2, 0, 0, 1.3, 1.15), null);
  equal(tauchlot(-2, Number.NaN, 2, 1.3, 1.15), null);
  equal(tauchlot(-2, 0, 2, 1.3, Number.NaN), null);
  const unten = tauchgangSchritt(bereit().gang, 0, 2, lot, true);
  const ufer = tauchlot(-1.4, 0, 1.4, 1.3, 1.15);
  equal(tauchschrittFrei(ufer, unten.y), false);
  const auf = tauchgangSchritt(unten.gang, unten.y, 0.1, lot, false);
  ok(auf.y > unten.y && auf.y < 0);
});

test('Altstand, Verbrauch und Reihenfolge der Füllungen behalten ihre Bedeutung', () => {
  deepStrictEqual(neueTauchluft(), { liter: 300, fuellung: 0 });
  deepStrictEqual(neueTauchluft({ liter: 0, fuellung: 1 }), { liter: 0, fuellung: 1 });
  const stand = { liter: 80, fuellung: 2 };
  const voll = fuelleTauchluft(stand);
  const danach = { liter: 270, fuellung: 3 };
  deepStrictEqual(voll, { liter: 300, fuellung: 3 });
  deepStrictEqual(bestaetigteTauchluft(stand, voll), voll);
  deepStrictEqual(bestaetigteTauchluft(danach, voll), danach);
});
