import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import karteRoh from '../content/auftraege/die-karte-hinter-glas.json';
import eiRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import kernRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import hochrunst from '../content/fragmente/diensthuette-hochrunst.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';
import { Auftrag, Regent } from '../src/data/schema.js';
import { beiGeber } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import {
  exportiere, importiere, ladePlatz, schluessel, verpacke, type Ablage, type Fassung,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const brutmutter = Regent.parse(brutmutterRoh);
const [karte, ei, kern] = [karteRoh, eiRoh, kernRoh].map(roh => Auftrag.parse(roh));
// Zwei erreichbare befallene Vorkommen aus dem ausgelieferten Fahlmoos.
const molche = ['myzelmolch:110:242', 'myzelmolch:151:252'];
const verdient: Spielstand = {
  ...LEERER_STAND,
  region: brutmutter.region,
  orte: [kern.geber],
  fragmente: [hochrunst.id],
  gereinigt: molche,
  besiegt: [`regent:${brutmutter.id}`],
  auftraege: { [karte.id]: 'abgeholt', [ei.id]: 'abgeholt', [kern.id]: 'abgeholt' },
  beutel: { kraeutersud: 7, ...karte.belohnung, ...ei.belohnung, ...kern.belohnung },
};

function dateiLaden(stand: Spielstand): Spielstand {
  const geladen = importiere(exportiere(stand).text, ergaenzeStand);
  if (!geladen.ok) throw new Error(geladen.grund);
  return geladen.stand;
}

test('belegter und abgeholter Torfkern ist nach Import trotz fehlendem Eintrag verfügbar', () => {
  const stand = { ...verdient, beutel: { kraeutersud: 7, ...karte.belohnung, ...ei.belohnung } };
  const taten = fahlmoosAuftragstaten(brutmutter.region, stand);
  deepStrictEqual(beiGeber([karte, ei, kern], kern.geber, stand.auftraege, taten), []);
  equal(regentenlage(brutmutter, stand), 'unvollstaendig');
  equal(regentenfortschritt(brutmutter, stand, 'umschreiben'), null);

  const geladen = dateiLaden(stand);
  deepStrictEqual(geladen, verdient);
  const rueckkehr = { ...stand, region: 'oental' };
  deepStrictEqual(dateiLaden(rueckkehr), { ...rueckkehr, beutel: verdient.beutel });
  equal(regentenlage(brutmutter, geladen), 'bereit');
  deepStrictEqual(dateiLaden(geladen), geladen);
  const heilung = regentenfortschritt(brutmutter, geladen, 'umschreiben');
  ok(heilung && 'beutel' in heilung);
  deepStrictEqual(heilung.beutel, { kraeutersud: 7 });
  deepStrictEqual(heilung.geheilt, [brutmutter.id]);
});

test('Platz lädt aktuelle Fassung und Rast mit genau einer Einheit jeder belegten Probe', async () => {
  const stand = { ...verdient, beutel: { kraeutersud: 7, torfkern: 0 } };
  for (const fassung of ['aktuell', 'rast'] satisfies Fassung[]) {
    const k = schluessel(1, fassung);
    const roh = verpacke(stand);
    const ablage: Ablage = {
      async lies(schluessel) { return schluessel === k ? roh : undefined; },
      async schreibe() { throw new Error('Das Lesen darf diese gültige Fassung nicht überschreiben'); },
      async schluessel() { return [k]; },
    };
    const geladen = await ladePlatz(ablage, 1, ergaenzeStand);
    equal(geladen.art, 'geladen');
    if (geladen.art !== 'geladen') throw new Error('Fassung fehlt');
    equal(geladen.fassung, fassung);
    deepStrictEqual(geladen.stand.beutel, verdient.beutel);
    deepStrictEqual(roh.spiel.beutel, stand.beutel);
  }
});

test('laufender Torfkernauftrag und unbelegte Abholungen vergüten nichts vorab', () => {
  const beutel = { kraeutersud: 7, ...karte.belohnung, ...ei.belohnung };
  const basis = { ...verdient, beutel };
  const frueherSieg = {
    ...basis, auftraege: { ...basis.auftraege, [kern.id]: 'angenommen' as const },
  };
  equal(beiGeber([karte, ei, kern], kern.geber, frueherSieg.auftraege,
    fahlmoosAuftragstaten(brutmutter.region, frueherSieg))[0]?.lage, 'erfuellt');
  deepStrictEqual(dateiLaden(frueherSieg).beutel, beutel);
  deepStrictEqual(dateiLaden({ ...basis, besiegt: [] }).beutel, beutel);
  deepStrictEqual(dateiLaden({ ...basis, fragmente: [] }).beutel, beutel);
  deepStrictEqual(dateiLaden({ ...basis, gereinigt: [molche[0], molche[0]], gefangen: molche }).beutel, beutel);
});

test('V3-Fänge gelten erst nach der vorhandenen Migration als Reinigungsbeleg', () => {
  const alt = verpacke(verdient);
  const spiel = { ...alt.spiel, version: 3, gefangen: molche, gereinigt: undefined, marke: undefined,
    beutel: { kraeutersud: 7, ...karte.belohnung, ...kern.belohnung } };
  const geladen = importiere(JSON.stringify({ ...alt, version: 3, spiel }), ergaenzeStand);
  if (!geladen.ok) throw new Error(geladen.grund);
  equal(geladen.vonVersion, 3);
  deepStrictEqual(geladen.stand.gereinigt, molche);
  deepStrictEqual(geladen.stand.beutel, verdient.beutel);
});

test('Voller Beutel und bereits geheilte Brutmutter behalten ihren Bestand', () => {
  const regulaer = { ...verdient, beutel: { ...verdient.beutel, torfkern: 2 } };
  deepStrictEqual(dateiLaden(regulaer).beutel, regulaer.beutel);
  const nachHeilung = { ...verdient, geheilt: [brutmutter.id], beutel: { kraeutersud: 7 } };
  deepStrictEqual(dateiLaden(nachHeilung).beutel, nachHeilung.beutel);
  const ausOental = { ...LEERER_STAND, region: 'oental', geheilt: ['flussvater'] };
  deepStrictEqual(dateiLaden(ausOental).beutel, ausOental.beutel);
});
