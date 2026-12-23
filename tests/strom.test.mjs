/** Akkustand und Netzteil aus `pmset`, damit jede Messung ihren Leistungszustand nennt. */
import assert from 'node:assert/strict';
import { deuteStrom, stromText } from '../tools/mess/pw.mjs';

const akku = (quelle, prozent) => `Now drawing from '${quelle}'\n -InternalBattery-0 (id=1)\t${prozent}%; charging; 20:00 remaining present: true\n`;
const schwach = deuteStrom(akku('AC Power', 6), ' Wattage = 20W\n Current = 1670mA\n');
assert.deepEqual(schwach, { akku: 6, watt: 20, netz: true, gedrosselt: true });
assert.equal(stromText(schwach), '6 % / 20 W');
assert.equal(deuteStrom(akku('AC Power', 80), ' Wattage = 61W\n').gedrosselt, false);
assert.equal(deuteStrom(akku('AC Power', 30), ' Wattage = 61W\n').gedrosselt, true, 'leerer Akku');
assert.equal(deuteStrom(akku('AC Power', 90), ' Wattage = 20W\n').gedrosselt, true, 'schwaches Netzteil');
const lose = deuteStrom(akku('Battery Power', 90), 'No adapter attached.\n');
assert.equal(lose.gedrosselt, true); assert.equal(stromText(lose), '90 % / Akku');
const tisch = deuteStrom("Now drawing from 'AC Power'\n", '');
assert.equal(tisch.gedrosselt, false); assert.equal(stromText(tisch), '–');
console.log('strom: ok');
