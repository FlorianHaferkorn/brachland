/** D1111: Der Paradenbot misst, was er messen soll, und die Aussagen aus dem Ledger gelten. Bänder, keine Punkte. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GEGNER, kampf } from '../tools/kampfbot.js';
import { profil, reihe } from '../tools/paradesim.js';
import { PARADE_BETAEUBT, WOLF, WEGELAGERER } from '../src/kampf/echtzeit.js';

const N = 120, wolf = GEGNER.wolf!;
const zeichen = { folgeAnsage: true };

test('Ohne Vorschlag gilt die Spielregel: das Fenster aus `PARADE_BETAEUBT`', () => {
  const p = profil('aufmerksam', 'Parade', 0.2);
  assert.deepEqual(reihe(wolf, 'klinge', p, 40, zeichen), reihe(wolf, 'klinge', p, 40, { ...zeichen, nachParade: { offen: PARADE_BETAEUBT } }));
});

test('Wer pariert oder einsteckt, geht zum letzten Wolf hin, statt bis zur Zeitgrenze zu warten', () => {
  for (const stil of ['Parade', 'Einstecken'] as const) for (const waffe of ['klinge', 'axt'] as const) {
    assert.equal(reihe([WOLF, WOLF, WOLF], waffe, profil('aufmerksam', stil), N, zeichen).offen, 0, `${stil}, ${waffe}`);
  }
});

test('Zurückgeschlagen wird erst nach der Reaktionszeit', () => {
  let parade = -1, kuerzeste = Infinity;
  for (let i = 0; i < 40; i++) {
    parade = -1;
    kampf(wolf, 'klinge', profil('aufmerksam', 'Parade'), 1000 + i, undefined, 1, undefined, undefined, { passend: true, reichweite: 'schritt', ...zeichen,
      ereignis: e => { if (e.art === 'parade') parade = e.t; else if (e.art === 'hieb' && parade >= 0) { kuerzeste = Math.min(kuerzeste, e.t - parade); parade = -1; } } });
  }
  assert.ok(kuerzeste >= 0.12 + 0.06 - 0.02 && kuerzeste < 1, `kürzester Abstand ${kuerzeste.toFixed(2)} s`);
});

test('Mit 0,7 s lohnt sich die Parade gegen den Wolf, auch wenn jede fünfte Linie falsch gelesen ist', () => {
  const p = profil('aufmerksam', 'Parade', 0.2), rolle = reihe(wolf, 'klinge', profil('aufmerksam', 'Rolle'), N, zeichen);
  const heute = reihe(wolf, 'klinge', p, N, zeichen), neu = reihe(wolf, 'klinge', p, N, { ...zeichen, nachParade: { offen: 0.7 } });
  const steckt = reihe(wolf, 'klinge', profil('aufmerksam', 'Einstecken'), N, zeichen);
  assert.ok(heute.schaden > steckt.schaden, `heute ${heute.schaden} gegen ${steckt.schaden}: der Befund, der den Vorschlag begründet`);
  assert.ok(neu.schaden < 0.7 * steckt.schaden, `${neu.schaden} gegen ${steckt.schaden}`);
  assert.ok(neu.schaden < rolle.schaden && neu.zeit < 0.7 * heute.zeit, `${neu.schaden}/${rolle.schaden}, ${neu.zeit}/${heute.zeit}`);
});

test('Mit 0,7 s kosten feste Körper den Parierenden keinen Sieg', () => {
  const p = profil('aufmerksam', 'Parade', 0.2), opt = { nachParade: { offen: 0.7 } };
  const [ohne, mit] = [undefined, true].map(koerperfest => reihe([{ ...WEGELAGERER, koerperfest }], 'klinge', p, N, opt));
  assert.ok(mit!.siege >= 0.9 && Math.abs(mit!.siege - ohne!.siege) <= 0.02, `${ohne!.siege} → ${mit!.siege}`);
});
