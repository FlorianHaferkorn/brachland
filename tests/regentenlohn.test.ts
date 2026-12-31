/** D1803: Der Gleiter liegt beim Grathorn am Quelltopf, der Flussvater gibt die Freigabe Wasser. Mit und ohne Regel. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Kampfbericht } from '../src/kampf/kampfende.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { LOHN, LOHN_AN, freigaben, gleiterNachLohn } from '../src/spiel/regentenlohn.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { verhaerteterZu } from '../src/spiel/verhaertete.js';
import { gleiterFrei } from '../src/spieler/gleiten.js';

const QUELLTOPF = 'verhaertet:quelltopf', FLUSSVATER = { id: 'flussvater', reinkulturen: ['a', 'b', 'c'] };
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...structuredClone(LEERER_STAND), region: 'oental', ...neu });
function lade(s: Spielstand): Spielstand {
  const r = importiere(exportiere(s).text, ergaenzeStand);
  assert(r.ok, r.ok ? '' : r.grund);
  return r.stand;
}
const bericht = (ausgang: Kampfbericht['gegner'][number]['ausgang'], kreatur = 'grathorn'): Kampfbericht => ({ sieg: ausgang !== 'steht', markenLadung: null,
  gegner: [{ id: 'g1', art: kreatur, kreatur, mensch: false, platz: 1, ausgang, aufgegeben: false, x: 0, z: 0 }] });
const treffe = (s: Spielstand, ausgang: Parameters<typeof bericht>[0], lohn: boolean, id = QUELLTOPF) =>
  folgenDerBegegnung(s, bericht(ausgang), { begegnung: id, vorkommen: id, region: 'oental', zeit: 1 }, undefined, lohn);
const sieg = (s: Spielstand, lohn: boolean): Spielstand => ({ ...s, ...regentenfortschritt(FLUSSVATER, s, 'sieg', false, lohn) });
const frei = (s: Spielstand) => gleiterNachLohn(s.regenten, s);

test('Vorgabe aus: Sieg und Grathorn schreiben, was sie immer schrieben', () => {
  assert.equal(LOHN_AN, false);
  assert.deepEqual(regentenfortschritt(FLUSSVATER, stand(), 'sieg'), { regenten: ['flussvater'], besiegt: ['regent:flussvater'] });
  const f = folgenDerBegegnung(stand(), bericht('getoetet'), { begegnung: QUELLTOPF, vorkommen: QUELLTOPF, region: 'oental', zeit: 1 });
  assert.deepEqual([f.stand.beutel, 'hinweis' in f], [stand().beutel, false]);
  assert.match(readFileSync('src/main.tsx', 'utf8'), /LOHN_AN \? gleiterNachLohn\(taten\.regenten, stand \?\? \{\}\) : gleiterOffen\(taten\.regenten\)/);
  assert.match(readFileSync('src/main.tsx', 'utf8'), /LOHN_AN \? verhaerteteIn\(AKTIVE_REGION\)\.filter\(v => v\.id === LOHN\.gleiter\.von\) : \[\]/);
});

test('Mit der Regel gibt der Regent keinen Gleiter, das Grathorn schon, in jeder Reihenfolge', () => {
  const nachSieg = lade(sieg(stand(), true));
  assert.deepEqual([nachSieg.ohneGleiter, frei(nachSieg), gleiterFrei(nachSieg.regenten)], [['flussvater'], false, true]);
  for (const ausgang of ['getoetet', 'gereinigt', 'erloest'] as const) for (const vorher of [stand(), nachSieg]) {
    const f = treffe(vorher, ausgang, true), s = lade(f.stand);
    assert.deepEqual([s.beutel.gleiter, frei(s)], [1, true], ausgang);
    assert(f.hinweis!.endsWith(LOHN.gleiter.hinweis), ausgang);
    assert.equal(frei(sieg(s, true)), true);
  }
  assert.equal(frei(treffe(stand(), 'steht', true).stand), false);
  assert.equal(frei(treffe(stand(), 'getoetet', true, 'grathorn:1:2').stand), false, 'ein gewöhnliches Grathorn trägt nichts');
});

test('Alte Stände behalten den Gleiter und können ihn nicht verpassen', () => {
  const alt = lade(sieg(stand(), false));
  assert(!('ohneGleiter' in alt));
  assert.equal(frei(alt), true, 'Regent nach der alten Regel besiegt');
  assert.equal(frei({ ...alt, regenten: [...alt.regenten, 'brutmutter'], ohneGleiter: ['brutmutter'] }), true, 'ein späterer Sieg nimmt ihn nicht weg');
  // Grathorn schon mit `?verhaertete=1` besiegt: Es steht nicht mehr da, der Gleiter gilt trotzdem.
  for (const feld of ['besiegt', 'gereinigt', 'erloest'] as const) assert.equal(frei(stand({ [feld]: [QUELLTOPF] })), true, feld);
});

test('Freigabe Wasser folgt aus dem Sieg und steht nicht im Spielstand', () => {
  const s = sieg(stand(), true);
  assert.deepEqual([freigaben([]), freigaben(['brutmutter']), freigaben(s.regenten)], [[], [], ['wasser']]);
  assert(!JSON.stringify(s).includes('wasser"'));
  assert.equal(verhaerteterZu(LOHN.gleiter.von)?.platz, 'quelltopf');
});
