import './alteregel.js';
import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Fragment, Gegenstand, Ort, Regent } from '../src/data/schema.js';
import { beiGeber, lage } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten, fahlmoosHeilhinweis } from '../src/spiel/fahlmoos-heilweg.js';
import { fehlende, regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import karteRoh from '../content/auftraege/die-karte-hinter-glas.json';
import gelegeRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import brutRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import regelkarteRoh from '../content/gegenstaende/regelkarte-inkubator.json';
import eiprobeRoh from '../content/gegenstaende/eiprobe-rein.json';
import torfkernRoh from '../content/gegenstaende/torfkern.json';
import hochrunstRoh from '../content/fragmente/diensthuette-hochrunst.json';
import hinterauerRoh from '../content/orte/torfhuette-stecherin.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';

const karte = Auftrag.parse(karteRoh);
const gelege = Auftrag.parse(gelegeRoh);
const brut = Auftrag.parse(brutRoh);
const reinkulturen = [regelkarteRoh, eiprobeRoh, torfkernRoh].map(g => Gegenstand.parse(g));
const hinterauer = Ort.parse(hinterauerRoh);
const hochrunst = Fragment.parse(hochrunstRoh);
const brutmutter = Regent.parse(brutmutterRoh);
const auftraege = [karte, gelege, brut];
const neustand = { ...LEERER_STAND, region: brutmutter.region };

function neuLaden(stand: Spielstand): Spielstand {
  const geladen = oeffne(JSON.parse(JSON.stringify(verpacke(stand))), ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error('Der Spielstand muss erneut ladbar sein');
  return geladen.huelle.spiel;
}

function beiHinterauer(stand: Spielstand) {
  return beiGeber(auftraege, hinterauer.id, stand.auftraege, fahlmoosAuftragstaten(stand.region, stand))
    .map(eintrag => [eintrag.auftrag.id, eintrag.lage]);
}

/** Entspricht den Zustandsänderungen von Annehmen und Abholen im vorhandenen Ortsfenster. */
function holeBelohnung(stand: Spielstand, auftrag: Auftrag): Spielstand {
  deepStrictEqual(beiHinterauer(stand), [[auftrag.id, 'offen']]);
  const angenommen: Spielstand = { ...stand, auftraege: { ...stand.auftraege, [auftrag.id]: 'angenommen' } };
  deepStrictEqual(beiHinterauer(angenommen), [[auftrag.id, 'erfuellt']]);
  const beutel = { ...angenommen.beutel };
  for (const [id, anzahl] of Object.entries(auftrag.belohnung)) {
    beutel[id] = (beutel[id] ?? 0) + anzahl;
  }
  return neuLaden({ ...angenommen, beutel, auftraege: { ...angenommen.auftraege, [auftrag.id]: 'abgeholt' } });
}

test('Alle drei Reinkulturen stammen aus einer Abholung bei Hinterauer, der Torfkern vor dem Kampf auch von der Stillen', () => {
  const ordner = new URL('../content/auftraege/', import.meta.url);
  const alle = readdirSync(ordner).filter(datei => datei.endsWith('.json'))
    .map(datei => Auftrag.parse(JSON.parse(readFileSync(new URL(datei, ordner), 'utf8'))));
  deepStrictEqual(brutmutter.reinkulturen.slice().sort(), reinkulturen.map(g => g.id).sort());
  for (const [index, gegenstand] of reinkulturen.entries()) {
    const auftrag = auftraege[index];
    equal(auftrag.geber, hinterauer.id);
    equal(auftrag.region, brutmutter.region);
    deepStrictEqual(auftrag.belohnung, { [gegenstand.id]: 1 });
    deepStrictEqual(alle.filter(a => a.belohnung[gegenstand.id] !== undefined).map(a => a.id).sort(),
      gegenstand.id === 'torfkern' ? ['was-schon-geschluepft-ist', auftrag.id] : [auftrag.id]);
    equal(gegenstand.wirkung.art, 'komponente');
    equal(gegenstand.imKampf, false);
    equal(gegenstand.beuteChance, 0);
  }
  equal(karte.vorher, undefined);
  equal(gelege.vorher, karte.id);
  equal(brut.vorher, gelege.id);
  deepStrictEqual(karte.ziel, { art: 'finde', fragment: hochrunst.id });
  deepStrictEqual(gelege.ziel, { art: 'reinige', kreatur: 'myzelmolch', anzahl: 2 });
  deepStrictEqual(brut.ziel, { art: 'regent', regent: brutmutter.id });
  // Bibel §6: Reinigen geht auch ohne Sieg. Dafür darf keine der drei Quellen einen Sieg voraussetzen.
  const stille = alle.find(a => a.id === 'was-schon-geschluepft-ist');
  equal(stille?.vorher, undefined);
  equal(stille?.ziel.art, 'finde');
  equal(regentenlage(brutmutter, { ...neustand, beutel: Object.fromEntries(brutmutter.reinkulturen.map(id => [id, 1])) }), 'wahl');
});

test('Vorgezogener Fund, zwei Reinigungen und früher Sieg bleiben nach dem Laden anrechenbar', () => {
  const kampf = regentenfortschritt(brutmutter, neustand, 'sieg');
  ok(kampf);
  // Zwei gemessene Vorkommens-IDs als vorbereiteter Fortschritt. Der Kampfanschluss ist separat.
  const vorAuftrag = neuLaden({
    ...neustand, ...kampf,
    fragmente: [hochrunst.id],
    gereinigt: ['myzelmolch:110:242', 'myzelmolch:151:252'],
  });
  equal(fahlmoosAuftragstaten(vorAuftrag.region, vorAuftrag), vorAuftrag);
  deepStrictEqual(vorAuftrag.beutel, neustand.beutel);
  deepStrictEqual(fehlende(brutmutter, vorAuftrag), brutmutter.reinkulturen);

  const nachKarte = holeBelohnung(vorAuftrag, karte);
  deepStrictEqual(fehlende(brutmutter, nachKarte), [torfkernRoh.id, eiprobeRoh.id]);
  const nachEiprobe = holeBelohnung(nachKarte, gelege);
  deepStrictEqual(fehlende(brutmutter, nachEiprobe), [torfkernRoh.id]);
  const mitSatz = holeBelohnung(nachEiprobe, brut);
  deepStrictEqual(beiHinterauer(mitSatz), []);
  equal(regentenlage(brutmutter, mitSatz), 'bereit');
  equal(regentenfortschritt(brutmutter, mitSatz, 'abbruch'), null);

  const aenderung = regentenfortschritt(brutmutter, mitSatz, 'umschreiben');
  ok(aenderung);
  const geheilt = neuLaden({ ...mitSatz, ...aenderung });
  equal(regentenlage(brutmutter, geheilt), 'geheilt');
  deepStrictEqual(geheilt.beutel, neustand.beutel);
  deepStrictEqual(geheilt.fragmente, [hochrunst.id]);
  equal(regentenfortschritt(brutmutter, geheilt, 'umschreiben'), null);
  deepStrictEqual(beiHinterauer(geheilt), []);
});

test('Ein beim Gelege bereits gültiger Siegschlüssel lässt auch die Torfkern-Abholung zu', () => {
  const geladen = neuLaden({
    ...neustand,
    besiegt: [`regent:${brutmutter.id}`],
    auftraege: { [karte.id]: 'abgeholt', [gelege.id]: 'abgeholt', [brut.id]: 'angenommen' },
    beutel: { ...karte.belohnung, ...gelege.belohnung },
  });
  equal(regentenfortschritt(brutmutter, geladen, 'sieg'), null);
  equal(regentenlage(brutmutter, geladen), 'unvollstaendig');
  equal(lage(brut, geladen.auftraege, geladen), 'angenommen');
  deepStrictEqual(beiHinterauer(geladen), [[brut.id, 'erfuellt']]);
  deepStrictEqual(geladen.regenten, []);
  deepStrictEqual(fehlende(brutmutter, geladen), [torfkernRoh.id]);

  // Der anerkannte Sieg bleibt an die echte Kennung und Region gebunden.
  equal(fahlmoosAuftragstaten('oental', geladen), geladen);
  const fremd = { ...geladen, besiegt: ['regent:flussvater', 'brutmutter:110:242'] };
  deepStrictEqual(beiHinterauer(fremd), [[brut.id, 'angenommen']]);
  const nurGeheilt = { ...geladen, besiegt: [], geheilt: [brutmutter.id] };
  deepStrictEqual(beiHinterauer(nurGeheilt), [[brut.id, 'angenommen']]);
  deepStrictEqual(beiHinterauer({ ...geladen, auftraege: { ...geladen.auftraege, [gelege.id]: 'angenommen' } }),
    [[gelege.id, 'angenommen']]);
});

test('Der Wegtext führt vom Gelege zu fehlenden Proben und nach Abholung zurück zum Gelege', () => {
  equal(fahlmoosHeilhinweis(hinterauer.id, neustand), undefined);
  equal(fahlmoosHeilhinweis(brutmutter.id, neustand), undefined);
  match(brutmutter.ortstexte.sieg, /Reinkulturen.*Hinterauers Aufträge.*Gelege/);
  equal(brutmutter.ortstexte.protokoll, 'Gelege der Brutmutter');
  ok(brutmutter.ort);
  ok(hinterauer.ort[0] > brutmutter.ort[0] && hinterauer.ort[1] > brutmutter.ort[1]);

  const sieg = { ...neustand, regenten: [brutmutter.id] };
  const offen = fahlmoosHeilhinweis(brutmutter.id, sieg);
  ok(offen);
  match(offen, /Proben.*Hinterauer.*Aufträge.*Torfhütte.*nordöstlich.*Norden.*Gräben.*rechts/);
  equal(fahlmoosHeilhinweis(hinterauer.id, sieg), undefined);

  const beutel = { ...neustand.beutel, ...karte.belohnung, ...gelege.belohnung, ...brut.belohnung };
  const bereit = { ...sieg, beutel };
  const rueckweg = fahlmoosHeilhinweis(hinterauer.id, bereit);
  ok(rueckweg);
  match(rueckweg, /Reinkulturen.*Gelege.*nach Westen.*nach Süden.*Setz die Proben/);
  equal(fahlmoosHeilhinweis(hinterauer.id, { ...neustand, beutel }), undefined);
  equal(fahlmoosHeilhinweis(brutmutter.id, bereit), undefined);
  equal(fahlmoosHeilhinweis('terrasse-saal', bereit), undefined);
  for (const ort of [hinterauer.id, brutmutter.id]) {
    equal(fahlmoosHeilhinweis(ort, { ...bereit, geheilt: [brutmutter.id] }), undefined);
  }
});
