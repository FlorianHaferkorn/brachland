/** D908: Dauersude kochen, Teile von Verhärteten und Regenten, Vitalwerte in Ausdauer und Kampf, Spielstand. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bossteile, koche, sudeBei, vitalwerte } from '../src/spiel/dauersude.js';
import { pfluecke, SAMMELSTELLEN } from '../src/spiel/kraeuter.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { anteil, AUSDAUER_MAX, neueAusdauer, RUHE_BIS, schritt, verbrauche } from '../src/spieler/ausdauer.js';
import { BOT_D407, GEGNER, PROFILE, kampf } from '../tools/kampfbot.js';

const LEBEN = 'dorf-alte:sud-lebenssud', ATEM = 'dorf-alte:sud-atemsud';
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, beutel: { meisterwurz: 6, enzianwurzel: 6 }, ...neu });
const kann = (s: Spielstand) => sudeBei('dorf-alte', s).filter(z => z.kann).map(z => z.id);

test('Teile kommen nur von Verhärteten und Regenten, die Reinigung gibt den Abwurf', () => {
  assert.deepEqual(bossteile(stand({ besiegt: ['wolf:1:2'], gereinigt: ['wolf:3:4'] })), []);
  assert.deepEqual(bossteile(stand({ besiegt: ['verhaertet:a'], gereinigt: ['verhaertet:b'], regenten: ['flussvater', 'brutmutter'], geheilt: ['brutmutter'] })),
    [{ von: 'verhaertet:a', teil: 'mark' }, { von: 'flussvater', teil: 'mark' }, { von: 'brutmutter', teil: 'abwurf' }, { von: 'verhaertet:b', teil: 'abwurf' }]);
});

test('Mark trägt nur Leben, Abwurf beides; jedes Teil zählt einmal, Mark geht zuerst weg', () => {
  assert.deepEqual(kann(stand()), [], 'ohne Teil geht nichts');
  assert.deepEqual(kann(stand({ besiegt: ['verhaertet:a'] })), [LEBEN]);
  let s = stand({ besiegt: ['verhaertet:a'], gereinigt: ['verhaertet:b'] });
  assert.deepEqual(kann(s), [LEBEN, ATEM]);
  s = { ...s, ...koche(LEBEN, s)! };
  assert.deepEqual(s.gebraut, [{ sud: 'lebenssud', von: 'verhaertet:a' }]);
  assert.equal(s.beutel.meisterwurz, 3);
  s = { ...s, ...koche(ATEM, s)! };
  assert.equal(koche(LEBEN, s), null, 'kein Teil mehr');
  assert.deepEqual(vitalwerte(s), { leben: 5, ausdauer: 5 });
  // Wer den Regenten später heilt, bekommt für das verkochte Mark kein zweites Teil.
  let r = stand({ regenten: ['flussvater'] });
  r = { ...r, ...koche(LEBEN, r)!, geheilt: ['flussvater'] };
  assert.deepEqual(kann(r), []);
});

test('Ohne Wurzeln, bei anderen Leuten und über dem Höchstwert geht nichts', () => {
  assert.deepEqual(kann(stand({ beutel: { meisterwurz: 2 }, gereinigt: ['verhaertet:b'] })), []);
  assert.deepEqual(sudeBei('dorf-wirt', stand()), []);
  const voll = stand({ gereinigt: ['verhaertet:b'], gebraut: Array.from({ length: 10 }, (_, i) => ({ sud: 'lebenssud', von: `x${i}` })) });
  assert.deepEqual(sudeBei('dorf-alte', voll).map(z => z.id), [ATEM]);
  assert.equal(vitalwerte({ gebraut: [...voll.gebraut!, { sud: 'lebenssud', von: 'y' }, { sud: 'gibtsnicht', von: 'z' }] }).leben, 50);
});

test('Mehr Ausdauer: höher voll, gleiche Kosten, gleiche Erholung', () => {
  const a = { ...neueAusdauer(), max: AUSDAUER_MAX + 10 };
  const v = schritt(a, 10);
  assert.equal(v.wert, 110);
  assert.equal(anteil(v), 1);
  assert.equal(verbrauche(v, 12).wert, 98);
  assert.equal(verbrauche(v, 12).max, 110, 'der Höchstwert bleibt beim Zehren stehen');
  const b = { wert: 50, seitZehrung: RUHE_BIS, erschoepft: false };
  assert.equal(schritt({ ...b, max: 110 }, 0.1).wert, schritt(b, 0.1).wert);
});

test('Im Œntal wachsen je sechs Meisterwurz und Enzian, jede einmal', () => {
  const einmalig = SAMMELSTELLEN.stellen.filter(s => s.einmalig);
  for (const g of ['meisterwurz', 'enzianwurzel']) assert.equal(einmalig.filter(s => s.gegenstand === g && s.region === 'oental').length, SAMMELSTELLEN.bruchstuecke);
  let s = stand({ beutel: {} });
  const e = pfluecke(einmalig[0], s, new Map())!;
  assert.equal(e.menge, 1);
  s = { ...s, ...e.stand, reviere: { ...s.reviere, rasten: 99 } };
  assert.equal(pfluecke(einmalig[0], s, new Map()), null);
});

test('Der Spielstand behält gekochte Sude, alte Stände laden ohne', () => {
  const runde = (s: Spielstand) => {
    const o = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
    assert.equal(o.art, 'ok');
    return (o as unknown as { huelle: { spiel: Spielstand } }).huelle.spiel;
  };
  assert.deepEqual(vitalwerte(runde(stand({ gebraut: [{ sud: 'lebenssud', von: 'flussvater' }] }))), { leben: 5, ausdauer: 0 });
  assert.deepEqual(vitalwerte(runde(stand())), { leben: 0, ausdauer: 0 });
});

test('Zwei Sude je Wert helfen dem müden Spieler gegen zwei Wölfe, machen ihn aber nicht unbesiegbar', () => {
  const siege = (vital: { leben: number; ausdauer: number }) => Array.from({ length: 100 }, (_, i) =>
    kampf(GEGNER['wolf+wolf'], 'klinge', PROFILE[1], i + 1, undefined, 1, undefined, undefined, { ...BOT_D407, vital })).filter(e => e.sieg).length;
  const ohne = siege({ leben: 0, ausdauer: 0 }), mit = siege({ leben: 10, ausdauer: 10 });
  assert(mit > ohne && mit < 90, `${mit} statt ${ohne} von 100`);
});
