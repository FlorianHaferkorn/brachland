import assert from 'node:assert/strict';
import test from 'node:test';
import { GEHEN_MAX_GRAD, KLETTER_STUFE, STEIGUNG_MAX, wandVoraus } from '../src/spieler/klettern.js';
import { KLIPPE_AB_GRAD } from '../src/world/klippen.js';

test('D954: Zu Fuss geht es genau bis dahin, wo Felsplatten beginnen', () => assert.equal(GEHEN_MAX_GRAD, KLIPPE_AB_GRAD));

/** Steigung über 1,4 m vor der Felsmulde (z = 585, x −786,5 bis −791), im Spiel mitgeschrieben. */
const HANG = [0.572, 0.558, 0.553, 0.562, 0.585, 0.621, 0.657, 0.692, 0.725, 0.757, 0.787, 0.815, 0.836, 0.85, 0.855, 0.85, 0.839, 0.813, 0.789, 0.767, 0.748, 0.73, 0.711, 0.687, 0.645, 0.603, 0.566, 0.546, 0.492, 0.485, 0.422];
test('D954: Der Wiesenhang vor der Felsmulde wird gelaufen, nicht geklettert', () => {
  assert.ok(Math.max(...HANG) > Math.tan(40 * Math.PI / 180), 'die alte Grenze von 40° griff hier');
  for (const s of HANG) assert.equal(wandVoraus(false, s, s * 1.4), false, s.toFixed(3));
});

test('Eine Felswand wird geklettert, bis die Kante überstiegen ist', () => {
  const s = STEIGUNG_MAX * 1.5;
  assert.equal(wandVoraus(false, s, KLETTER_STUFE + .1), true);
  assert.equal(wandVoraus(false, s, KLETTER_STUFE - .1), false, 'niedrige Stufe: hochsteigen');
  assert.equal(wandVoraus(true, s, 0), true, 'an der Wand lässt sie nicht los');
  assert.equal(wandVoraus(true, s, -.3), false);
});
