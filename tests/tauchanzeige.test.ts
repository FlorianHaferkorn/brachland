import { equal, match } from 'node:assert/strict';
import { test } from 'node:test';
import { tauchhinweis } from '../src/ui/Tauchanzeige.js';

test('Umschalt links und rechts haben denselben Namen und das Pad bleibt sichtbar', () => {
  equal(tauchhinweis('oberflaeche', 300), 'Tauchen · Umschalt / Pad L3 / Pad B halten');
  equal(tauchhinweis('oberflaeche', 145, ['KeyZ', 'Digit6']), 'Tauchen · Z / 6 halten');
  match(tauchhinweis('oberflaeche', 145, []), /belegen/);
});

test('Hinweis berücksichtigt Abstieg, automatischen Aufstieg, Luftvorrat und Rast', () => {
  equal(tauchhinweis('land', 300), '');
  match(tauchhinweis('land', 97), /Rasten/);
  match(tauchhinweis('loslassen', 97), /erneut halten/);
  match(tauchhinweis('taucht', 97), /loslassen/);
  match(tauchhinweis('aufstieg', 0), /Auftauchen/);
  match(tauchhinweis('oberflaeche', 0), /Zuflucht/);
});
