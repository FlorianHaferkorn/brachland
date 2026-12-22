import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import berichtRoh from '../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import danachRoh from '../content/auftraege/was-danach-waechst.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';
import flussvaterRoh from '../content/regenten/flussvater.json';
import boteRoh from '../content/wanderfiguren/bote-erbe.json';
import { Auftrag, Regent, Wanderfigur } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { gehoerteStationen, notizbuch } from '../src/spiel/notizbuch.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { stationVon } from '../src/spiel/wanderfiguren.js';

const bote = Wanderfigur.parse(boteRoh);
const bericht = Auftrag.parse(berichtRoh);
const danach = Auftrag.parse(danachRoh);
const brutmutter = Regent.parse(brutmutterRoh);
const flussvater = Regent.parse(flussvaterRoh);
const nachOental: Spielstand = {
  ...LEERER_STAND,
  region: flussvater.region,
  regenten: [flussvater.id],
  geheilt: [flussvater.id],
  auftraege: { [danach.id]: 'abgeholt' },
};
const moorweg = bote.stationen[2];

function aktuelleStation(stand: Spielstand) {
  const index = stationVon(bote, stand);
  ok(index !== null);
  return bote.stationen[index];
}

function laden(stand: Spielstand): Spielstand {
  const geladen = importiere(exportiere(stand).text, ergaenzeStand);
  if (!geladen.ok) throw new Error(geladen.grund);
  return geladen.stand;
}

function heiltBrutmutter(stand: Spielstand): Spielstand {
  const sieg = regentenfortschritt(brutmutter, stand, 'sieg');
  ok(sieg);
  const beutel = { ...stand.beutel, ...Object.fromEntries(brutmutter.reinkulturen.map(id => [id, 1])) };
  const geheilt = regentenfortschritt(brutmutter, { ...stand, ...sieg, beutel }, 'umschreiben');
  ok(geheilt && 'geheilt' in geheilt);
  return { ...stand, ...sieg, ...geheilt };
}

test('Der Bote weist beim ersten Aufbruch und nach einem Sieg ohne Heilung weiterhin ins Fahlmoos', () => {
  equal(stationVon(bote, LEERER_STAND), null);
  equal(aktuelleStation(nachOental), moorweg);
  match(moorweg.text, /Im Fahlmoos.*brütet.*Der Handel gilt dort weiter/);
  const sieg = regentenfortschritt(brutmutter, nachOental, 'sieg');
  ok(sieg);
  equal(aktuelleStation({ ...nachOental, ...sieg }), moorweg);
  equal(aktuelleStation(laden({ ...nachOental, besiegt: [`regent:${brutmutter.id}`] })), moorweg);
});

test('Nach Heilung und nach dem Bericht spricht der Bote am selben Hof ohne den erledigten Verweis', () => {
  const geheilt = heiltBrutmutter(nachOental);
  const angenommen: Spielstand = { ...geheilt, auftraege: { ...geheilt.auftraege, [bericht.id]: 'angenommen' } };
  equal(lage(bericht, angenommen.auftraege, angenommen), 'erfuellt');
  const zurueck = laden({ ...angenommen, auftraege: { ...angenommen.auftraege, [bericht.id]: 'abgeholt' } });

  for (const stand of [geheilt, zurueck]) {
    const station = aktuelleStation(stand);
    deepStrictEqual(station.ort, moorweg.ort);
    equal(station.blick, moorweg.blick);
    equal(station.wo, moorweg.wo);
    match(station.text, /nennt eine Zahl/);
    ok(!/brütet|Handel gilt dort weiter/.test(station.text));
  }
  equal(aktuelleStation(zurueck), aktuelleStation(geheilt));
  const alt = laden({ ...nachOental, geheilt: [...nachOental.geheilt, brutmutter.id] });
  equal(aktuelleStation(alt), aktuelleStation(zurueck));
});

test('Ein späteres Gespräch behält die frühere Fahlmoos-Ansprache getrennt im Heft', () => {
  const erste = stationVon(bote, nachOental);
  const geheilt = heiltBrutmutter(nachOental);
  const zweite = stationVon(bote, geheilt);
  ok(erste !== null && zweite !== null);
  const vorigerBesuch = `wanderfigur-${bote.id}:${erste}`;
  const aktuellerBesuch = `wanderfigur-${bote.id}:${zweite}`;
  const stand = laden({ ...geheilt, orte: [vorigerBesuch, aktuellerBesuch] });
  deepStrictEqual(gehoerteStationen(stand.orte, bote.id), [erste, zweite]);
  const eintraege = notizbuch(stand, { figuren: [bote], auftraege: [], orte: [], fragmente: [] });
  equal(eintraege[0]?.text, moorweg.text);
  equal(eintraege[1]?.text, bote.stationen[zweite].text);
  equal(eintraege.length, 2);
});

test('Eine frühe Fahlmoos-Heilung überspringt keine offene Station des Boten im Œntal', () => {
  const offen = heiltBrutmutter({ ...nachOental, auftraege: {} });
  equal(aktuelleStation(offen).wo, 'Silo drei, trockengefallen');
  const abgabe = laden({ ...offen, auftraege: { [danach.id]: 'abgeholt' } });
  match(aktuelleStation(abgabe).text, /nennt eine Zahl/);
  ok(!aktuelleStation(abgabe).text.includes('brütet'));
});

test('Die Heilung im Nachbartal ist keine örtliche Flutbedingung', () => {
  deepStrictEqual(moorweg.bis, { art: 'nachbarGeheilt', region: brutmutter.region, regent: brutmutter.id });
  equal(stationVon(bote, { ...LEERER_STAND, geheilt: [brutmutter.id] }), null);
  const ohneRegion = { ...moorweg, bis: { art: 'nachbarGeheilt', regent: brutmutter.id } };
  equal(Wanderfigur.safeParse({ ...bote, stationen: [ohneRegion] }).success, false);
});
