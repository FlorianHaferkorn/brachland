import './alteregel.js';
import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import stehenRoh from '../content/auftraege/das-stehende-wasser.json';
import stauRoh from '../content/auftraege/was-im-stau-liegt.json';
import danachRoh from '../content/auftraege/was-danach-waechst.json';
import fundRoh from '../content/fragmente/stauwehr.json';
import werkstorRoh from '../content/orte/werk-schichtbuch.json';
import flussvaterRoh from '../content/regenten/flussvater.json';
import { Auftrag, Fragment, Ort, Regent } from '../src/data/schema.js';
import { beiGeber } from '../src/spiel/auftraege.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { mooruebergang } from '../src/spiel/mooruebergang.js';
import { oentalAuftragstaten, oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';

const werkstor = Ort.parse(werkstorRoh);
const flussvater = Regent.parse(flussvaterRoh);
const [stehendesWasser, imStau, danach] = [stehenRoh, stauRoh, danachRoh].map(a => Auftrag.parse(a));
const fund = Fragment.parse(fundRoh);
const region = werkstor.region;

function laden(stand: Spielstand): Spielstand {
  const gespeichert = importiere(exportiere(stand).text, ergaenzeStand);
  if (!gespeichert.ok) throw new Error(gespeichert.grund);
  return gespeichert.stand;
}

function zeilen(stand: Spielstand) {
  return beiGeber([stehendesWasser, imStau, danach], werkstor.id, stand.auftraege, oentalAuftragstaten(region, stand));
}

function aktuellerWeg(stand: Spielstand) {
  const weg = oentalWegtext(region, stand);
  ok(weg);
  return weg;
}

function annehmen(stand: Spielstand, auftrag: Auftrag): Spielstand {
  const angebot = zeilen(stand).find(a => a.auftrag.id === auftrag.id);
  ok(angebot);
  equal(angebot.lage, 'offen');
  equal(angebot.fortschritt.erfuellt, true);
  return { ...stand, auftraege: { ...stand.auftraege, [auftrag.id]: 'angenommen' } };
}

function abgeben(stand: Spielstand, auftrag: Auftrag): Spielstand {
  equal(zeilen(stand).find(a => a.auftrag.id === auftrag.id)?.lage, 'erfuellt');
  const beutel = { ...stand.beutel };
  for (const [id, zahl] of Object.entries(auftrag.belohnung)) beutel[id] = (beutel[id] ?? 0) + zahl;
  return { ...stand, beutel, auftraege: { ...stand.auftraege, [auftrag.id]: 'abgeholt' } };
}

for (const direkt of [true, false]) {
  const fall = direkt ? 'Direkte Reinigung' : 'Früher Sieg und nachgeholte Heilung';
  test(`${fall}: Werkabgaben führen bis zum erst dann ausstehenden Talwandel`, () => {
    const start: Spielstand = {
      ...LEERER_STAND, region, fragmente: [fund.id],
      beutel: Object.fromEntries(flussvater.reinkulturen.map(id => [id, 1])),
    };
    let vorHeilung = start;
    if (!direkt) {
      const sieg = regentenfortschritt(flussvater, start, 'sieg');
      ok(sieg && 'besiegt' in sieg);
      vorHeilung = { ...start, ...sieg };
    }
    const heilung = regentenfortschritt(flussvater, vorHeilung, direkt ? 'reinigen' : 'umschreiben');
    ok(heilung && 'geheilt' in heilung);
    const geheilt = laden({ ...vorHeilung, ...heilung });
    equal(geheilt.talwandel, undefined);
    deepStrictEqual(geheilt.auftraege, {});
    for (const id of flussvater.reinkulturen) equal(geheilt.beutel[id], undefined);
    match(aktuellerWeg(geheilt).text, direkt ? /Flussvater ansprechen/ : /Protokoll am Wehr lesen/);
    const protokoll = protokollNachAnsprache(geheilt, flussvater, true);
    ok(protokoll);

    const berichtet = laden({ ...geheilt, orte: [werkstor.id], fragmente: [...geheilt.fragmente, protokoll] });
    match(aktuellerWeg(berichtet).text, /Das stehende Wasser/);
    const nachFund = abgeben(annehmen(berichtet, stehendesWasser), stehendesWasser);
    const nachRegent = laden(abgeben(annehmen(nachFund, imStau), imStau));
    equal(nachRegent.talwandel, undefined);
    match(aktuellerWeg(nachRegent).text, /Werkstor.*Was danach wächst.*an.*ab/);
    match(zeilen(nachRegent)[0].auftrag.text, /schon eingesetzt.*(bericht|sag|erzähl)/);

    const offen = laden(annehmen(nachRegent, danach));
    match(aktuellerWeg(offen).text, /Berichte der Frau.*Was danach wächst.*ab/);
    equal(mooruebergang(region, offen, 600), undefined);
    const erledigt = laden(abgeben(offen, danach));
    equal(erledigt.talwandel, undefined);
    equal(zeilen(erledigt).length, 0);
    match(aktuellerWeg(erledigt).text, /Rasten kannst du am Pfahl/);
    equal(mooruebergang(region, erledigt, 600), undefined);

    const wandel = talwandelBeiRast(erledigt);
    ok(wandel);
    const nachRast = laden({ ...erledigt, ...wandel });
    equal(oentalWegtext(region, nachRast), undefined);
    match(mooruebergang(region, nachRast, 600)?.text ?? '', /Kirche am Nordhang/);
  });
}
