import './alteregel.js';
import { test } from 'node:test';
import { equal, match } from 'node:assert/strict';
import { mooruebergang } from '../src/spiel/mooruebergang.js';
import { oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { ANKUNFT_ABSTAND, nachbarAn } from '../src/spiel/region.js';
import { Region } from '../src/data/schema.js';
import oental from '../content/regions/oental.json';
import moor from '../content/regions/fahlmoos.json';
import kirche from '../content/orte/kirche-nordhang.json';

const tal: Spielstand = {
  ...LEERER_STAND, region: oental.id, talwandel: true, geheilt: [oental.regent], regenten: [oental.regent],
  auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'abgeholt', 'was-danach-waechst': 'abgeholt' },
  fragmente: ['stauwehr', 'flussvater-protokoll'],
};
const weg = (stand: Spielstand, abstand: number) =>
  oentalWegtext(stand.region, stand) ?? mooruebergang(stand.region, stand, abstand);

test('Nach beiden Wegen zum Flussvater leitet die Karte über die Kirche bis zum Übergang', () => {
  equal(nachbarAn(Region.parse(oental), 'nord'), moor.id);
  equal(nachbarAn(Region.parse(moor), 'sued'), oental.id);
  equal(kirche.art, 'zuflucht');
  for (const besiegt of [[], ['regent:flussvater']]) {
    const stand = { ...tal, besiegt };
    match(weg(stand, 3000)!.text, /Werkstor.*Westufer.*Saal.*Kirche am Nordhang/);
    match(weg({ ...stand, orte: [kirche.id] }, 220)!.text, /Nordosten.*nach Osten/);
    match(weg(stand, 2)!.text, /Hinüber ins Fahlmoos/);
  }
});

test('Keine neue Reise vor Abgabe, Heilung und bestätigtem Wandel oder auf der falschen Karte', () => {
  equal(mooruebergang(undefined, tal, 5), undefined);
  equal(mooruebergang(moor.id, tal, 5), undefined);
  for (const stand of [{ ...tal, talwandel: false }, { ...tal, auftraege: {} }, { ...tal, geheilt: [] }]) {
    equal(mooruebergang(oental.id, stand, 5), undefined);
  }
  match(weg({ ...tal, fragmente: [] }, 5)!.text, /Flussvater/);
});

test('Nach dem Bericht im Moor führt der Rückweg am Nordrand zur Kirche und endet an der Zuflucht', () => {
  const heim: Spielstand = {
    ...tal, geheilt: [oental.regent, moor.regent], letzteZuflucht: 'torfstadel',
    auftraege: { ...tal.auftraege, 'wenn-die-brutwaerme-nachlaesst': 'abgeholt' },
  };
  match(weg(heim, ANKUNFT_ABSTAND)!.text, /Südwesten bis zum Hang.*rechts am Hang.*Kirche am Nordhang/);
  equal(weg(heim, 550), undefined);
  equal(weg({ ...heim, letzteZuflucht: kirche.id }, 218), undefined);
});
