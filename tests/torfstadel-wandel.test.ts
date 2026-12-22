import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import bericht from '../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import oekonomie from '../content/oekonomie.json';
import hinterauer from '../content/orte/torfhuette-stecherin.json';
import torfstadelRoh from '../content/orte/torfstadel.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';
import fahlmoosRoh from '../content/regions/fahlmoos.json';
import reviere from '../content/reviere/fahlmoos.json';
import { Oekonomie, Ort, Regent, Region, Revierkarte } from '../src/data/schema.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { baueRevierwelt, bezugTiere, regelnAus, revierZustaende, type Begegnung } from '../src/spiel/reviere.js';
import { exportiere, importiere, ladePlatz, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { torfstadelWandel } from '../src/spiel/torfstadel-wandel.js';

const brutmutter = Regent.parse(brutmutterRoh);
const fahlmoos = Region.parse(fahlmoosRoh);
const torfstadel = Ort.parse(torfstadelRoh);
const welt = baueRevierwelt([Revierkarte.parse(reviere)], [fahlmoos]);
const regeln = regelnAus(Oekonomie.parse(oekonomie));
const stand: Spielstand = {
  ...LEERER_STAND, region: fahlmoos.id, orte: [torfstadel.id],
  beutel: Object.fromEntries(brutmutter.reinkulturen.map(id => [id, 1])),
};

function laden(s: Spielstand): Spielstand {
  const geladen = importiere(exportiere(s).text, ergaenzeStand);
  if (!geladen.ok) throw new Error(geladen.grund);
  return geladen.stand;
}

function mitSieg(s: Spielstand): Spielstand {
  const sieg = regentenfortschritt(brutmutter, s, 'sieg');
  ok(sieg);
  return { ...s, ...sieg };
}

function mitHeilung(s: Spielstand): Spielstand {
  const nachSieg = mitSieg(s);
  const heilung = regentenfortschritt(brutmutter, nachSieg, 'umschreiben');
  ok(heilung);
  return { ...nachSieg, ...heilung };
}

function amStadel(s: Spielstand) {
  return torfstadelWandel(torfstadel.id, s, welt, regeln);
}

test('Am Torfstadel zählt bestätigte Heilung, auch ohne Hinterauers Bericht', () => {
  equal(amStadel(stand), undefined);
  const sieg = mitSieg(stand);
  equal(amStadel(sieg), undefined);
  equal(amStadel({ ...sieg, auftraege: { [bericht.id]: 'abgeholt' } }), undefined);
  equal(amStadel({ ...sieg, geheilt: ['flussvater'] }), undefined);

  const geheilt = laden(mitHeilung(stand));
  const ansicht = amStadel(geheilt);
  ok(ansicht);
  match(ansicht.ortstext, /grauen Brettern.*keinen Befall/);
  ok(!ansicht.ortstext.includes('Hinterauer'));
  equal(torfstadelWandel(hinterauer.id, geheilt, welt, regeln), undefined);
  equal(amStadel({ ...geheilt, region: 'oental' }), undefined);

  const angenommen: Spielstand = { ...geheilt, auftraege: { [bericht.id]: 'angenommen' } };
  deepStrictEqual(amStadel(angenommen), ansicht);
  const berichtet = laden({ ...angenommen, auftraege: { [bericht.id]: 'abgeholt' } });
  match(amStadel(berichtet)?.ortstext ?? '', /Hinterauer will wieder in die Gräben hinhören/);
  equal(amStadel(berichtet)?.rasttext, ansicht.rasttext);
  equal(berichtet.letzteZuflucht, stand.letzteZuflucht);
});

test('Ein leergetötetes Revier bleibt im geheilten Moor erkennbar', () => {
  const geheilt = mitHeilung(stand);
  const revier = welt.revierAnGeo(...torfstadel.ort);
  ok(revier);
  const status = revierZustaende(welt, geheilt).get(revier.id);
  ok(status);
  const grenze = Math.ceil(bezugTiere(status, regeln) * regeln.leerAb);
  const begegnungen: Begegnung[] = Array.from({ length: grenze }, (_, i) => ({
    art: 'getoetet', region: fahlmoos.id, gegnerId: `testtier:${i}:0`, x: revier.kern[0], z: revier.kern[1], zeit: i,
  }));
  const knapp = laden({ ...geheilt, begegnungen: begegnungen.slice(1) });
  const leer = laden({ ...geheilt, begegnungen });
  ok(!amStadel(knapp)?.ortstext.includes('Viele der Tiere fehlen'));
  match(amStadel(leer)?.ortstext ?? '', /Viele der Tiere fehlen in den Filzen/);
  match(amStadel(leer)?.rasttext ?? '', /fehlen weiterhin viele Tiere/);
});

test('Die Quittung folgt der bestätigten Stadelrast und der Heilzustand bleibt nach einem Abbruch lesbar', async () => {
  const start = mitHeilung(stand);
  const amPfahl = { ...start, letzteZuflucht: torfstadel.id };
  const platze = new Map<string, unknown>();
  const ablage: Ablage = {
    async lies(k) { return structuredClone(platze.get(k)); },
    async schreibe(k, v) { platze.set(k, structuredClone(v)); },
    async schluessel() { return [...platze.keys()]; },
  };
  ok((await schreibePlatz(ablage, 1, start)).ok);
  let abbrechen = true;
  const schreibe = neueRastschreibung(async (s, optionen) =>
    !abbrechen && (await schreibePlatz(ablage, 1, s, optionen)).ok);
  const bestaetigungen: string[] = [];
  const optionen = {
    rast: true,
    berechneReviere: (s: Spielstand) => reviereBeiRast(welt, regeln, s, brutmutter.id),
    beiErfolg: (s: Spielstand) => {
      const ansicht = amStadel(s);
      ok(ansicht);
      bestaetigungen.push(ansicht.rasttext);
    },
  };
  await schreibe(amPfahl, optionen);
  deepStrictEqual(bestaetigungen, []);
  const vorher = await ladePlatz(ablage, 1, ergaenzeStand);
  ok(vorher.art === 'geladen');
  equal(vorher.stand.letzteZuflucht, stand.letzteZuflucht);
  deepStrictEqual(amStadel(vorher.stand), amStadel(start));

  abbrechen = false;
  await schreibe(amPfahl, optionen);
  equal(bestaetigungen.length, 1);
  const nachher = await ladePlatz(ablage, 1, ergaenzeStand);
  ok(nachher.art === 'geladen');
  equal(nachher.stand.letzteZuflucht, torfstadel.id);
  deepStrictEqual(nachher.stand.geheilt, start.geheilt);
  equal(nachher.stand.reviere.rasten, start.reviere.rasten + 1);
  equal(amStadel(nachher.stand)?.rasttext, bestaetigungen[0]);
  deepStrictEqual(nachher.stand.beutel, start.beutel);
});
