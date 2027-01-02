import './alteregel.js';
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { regentAbgeschlossen, regentenfortschritt, regentenlage, type Regentenstand } from '../src/spiel/heilung.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND } from '../src/spiel/spielstand.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';
import flussvater from '../content/regenten/flussvater.json';

const id = flussvater.id;
const [saatgut, katalysator, probe] = flussvater.reinkulturen;
const voll = Object.freeze({ [saatgut]: 1, [katalysator]: 2, [probe]: 1, harzverband: 2 });

test('voller Satz öffnet beide Wege, ohne den Stand beim Anzeigen zu ändern', () => {
  const stand = Object.freeze({ regenten: Object.freeze([]), geheilt: Object.freeze([]), beutel: voll });
  equal(regentenlage(flussvater, stand), 'wahl');
  equal(regentAbgeschlossen(id, stand), false);
  equal(regentenfortschritt(flussvater, stand, 'umschreiben'), null);
  deepStrictEqual(regentenfortschritt(flussvater, stand, 'sieg'), {
    regenten: [id], besiegt: [`regent:${id}`],
  });
  equal(stand.beutel[saatgut], 1);
});

test('direkte Reinigung setzt beide Fortschrittsfelder und verbraucht alle drei Komponenten einmal', () => {
  const stand = Object.freeze({
    regenten: Object.freeze(['anderer-regent']), geheilt: Object.freeze(['anderer-regent']),
    besiegt: Object.freeze(['anderes-vorkommen']), beutel: voll,
  });
  const aenderung = regentenfortschritt(flussvater, stand, 'reinigen');
  deepStrictEqual(aenderung, {
    regenten: ['anderer-regent', id], geheilt: ['anderer-regent', id],
    beutel: { [katalysator]: 1, harzverband: 2 },
  });
  const neu = { ...stand, ...aenderung };
  equal(regentenlage(flussvater, neu), 'geheilt');
  equal(regentAbgeschlossen(id, neu), true);
  deepStrictEqual(neu.besiegt, ['anderes-vorkommen']);
  equal(stand.beutel[katalysator], 2);
  for (const aktion of ['reinigen', 'sieg', 'umschreiben'] as const) {
    equal(regentenfortschritt(flussvater, neu, aktion), null);
  }
});

test('fehlende Komponente oder Abbruch lassen Auswahl, Beutel und Fortschritt unverändert', () => {
  const unvollstaendig = Object.freeze({ beutel: Object.freeze({ [saatgut]: 1, [katalysator]: 1 }) });
  equal(regentenlage(flussvater, unvollstaendig), 'unbesiegt');
  equal(regentenfortschritt(flussvater, unvollstaendig, 'reinigen'), null);
  equal(regentenfortschritt(flussvater, unvollstaendig, 'abbruch'), null);
  equal(regentenfortschritt(flussvater, { beutel: voll }, 'abbruch'), null);
  equal(regentAbgeschlossen(id, unvollstaendig), false);
  deepStrictEqual(unvollstaendig.beutel, { [saatgut]: 1, [katalysator]: 1 });
  for (const ungueltig of [NaN, Infinity, -1, 0.9]) {
    equal(regentenfortschritt(flussvater, { beutel: { ...voll, [probe]: ungueltig } }, 'reinigen'), null);
  }
});

test('früher Sieg lässt den weiteren Weg ohne Kulturen offen, spätere Heilung bleibt möglich', () => {
  const vorher = { beutel: {}, besiegt: ['anderes-vorkommen'] };
  const gewonnen = regentenfortschritt(flussvater, vorher, 'sieg');
  ok(gewonnen);
  const sieg = { ...vorher, ...gewonnen };
  equal(regentenlage(flussvater, sieg), 'unvollstaendig');
  equal(regentAbgeschlossen(id, sieg), true);
  equal(regentenfortschritt(flussvater, sieg, 'sieg'), null);
  equal(regentenfortschritt(flussvater, sieg, 'umschreiben'), null);
  const bereit: Regentenstand = { ...sieg, beutel: voll };
  equal(regentenlage(flussvater, bereit), 'bereit');
  equal(regentenfortschritt(flussvater, bereit, 'reinigen'), null);
  const aenderung = regentenfortschritt(flussvater, bereit, 'umschreiben');
  deepStrictEqual(aenderung, { regenten: [id], geheilt: [id], beutel: { [katalysator]: 1, harzverband: 2 } });
  const geheilt = { ...bereit, ...aenderung };
  deepStrictEqual(geheilt.besiegt, ['anderes-vorkommen', `regent:${id}`]);
  equal(regentenfortschritt(flussvater, geheilt, 'umschreiben'), null);
});

test('echter v2-Altstand kann umschreiben und bestätigt seinen Kampfsieg kein zweites Mal', () => {
  const alt: Regentenstand = JSON.parse(readFileSync(new URL('./staende/v2-oental-mit-wild.json', import.meta.url), 'utf8')).spiel;
  equal(regentAbgeschlossen(id, alt), true);
  equal(regentenfortschritt(flussvater, alt, 'sieg'), null);
  equal(regentenlage(flussvater, alt), 'unvollstaendig');
  const bereit = { ...alt, beutel: { ...alt.beutel, ...voll } };
  equal(regentenfortschritt(flussvater, bereit, 'abbruch'), null);
  const aenderung = regentenfortschritt(flussvater, bereit, 'umschreiben');
  ok(aenderung && 'geheilt' in aenderung && aenderung.geheilt.includes(id));
  deepStrictEqual({ ...bereit, ...aenderung }.besiegt, alt.besiegt);
});

test('Altstand mit Siegschlüssel allein und alter geheilter Stand bleiben spielbar', () => {
  const alt: Regentenstand = { besiegt: [`regent:${id}`], beutel: voll };
  equal(regentenlage(flussvater, alt), 'bereit');
  equal(regentenfortschritt(flussvater, alt, 'sieg'), null);
  deepStrictEqual(regentenfortschritt(flussvater, alt, 'umschreiben'), {
    regenten: [id], geheilt: [id], beutel: { [katalysator]: 1, harzverband: 2 },
  });
  const geheilt: Regentenstand = { geheilt: [id], beutel: voll };
  equal(regentAbgeschlossen(id, geheilt), true);
  equal(regentenlage(flussvater, geheilt), 'geheilt');
  equal(regentenfortschritt(flussvater, geheilt, 'umschreiben'), null);
});

test('früher nackter v1-Stand ohne optionale Listen kann den Regentenkampf abschließen', () => {
  const alt: Regentenstand = JSON.parse(readFileSync(new URL('./staende/v1-frueh-ohne-neue-felder.json', import.meta.url), 'utf8'));
  equal(regentenlage(flussvater, alt), 'unbesiegt');
  deepStrictEqual(regentenfortschritt(flussvater, alt, 'sieg'), {
    regenten: [id], besiegt: ['oental-sporenhahn-2', `regent:${id}`],
  });
});

test('gespeicherte direkte Reinigung erhält die Gesprächsvoraussetzungen und schaltet den Wandel bei Rast frei', () => {
  const alt = { ...LEERER_STAND, beutel: voll, talwandel: false };
  const fortschritt = regentenfortschritt(flussvater, alt, 'reinigen');
  ok(fortschritt);
  const gespeichert = verpacke({ ...alt, ...fortschritt });
  const geladen = oeffne(JSON.parse(JSON.stringify(gespeichert)), ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error('Direkte Reinigung ist nicht ladbar');
  const neu = geladen.huelle.spiel;
  equal(neu.talwandel, false);
  equal(neu.regenten.includes(id) && neu.geheilt.includes(id), true);
  deepStrictEqual(neu.fragmente, alt.fragmente);
  deepStrictEqual(talwandelBeiRast(neu), { talwandel: true });
});
