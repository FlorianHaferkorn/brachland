import { test } from 'node:test';
import { doesNotMatch, equal, match } from 'node:assert/strict';
import fahlmoosRoh from '../content/regions/fahlmoos.json';
import oentalRoh from '../content/regions/oental.json';
import torfstadel from '../content/orte/torfstadel.json';
import hinterauer from '../content/orte/torfhuette-stecherin.json';
import kirche from '../content/orte/kirche-nordhang.json';
import bericht from '../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import { Region } from '../src/data/schema.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { fahlmoosHeimwegVorOrt } from '../src/spiel/fahlmoos-wegtext.js';
import { mooruebergang } from '../src/spiel/mooruebergang.js';
import { oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { ankunft, nachbarAn } from '../src/spiel/region.js';
import { masseAus } from '../src/spiel/reviere.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const fahlmoos = Region.parse(fahlmoosRoh);
const oental = Region.parse(oentalRoh);
const moormasse = masseAus(fahlmoos.bbox);
const talmasse = masseAus(oental.bbox);

function ortsposition(ort: { ort: number[] }, aufwachen = [0, 0]): Spielstand['position'] {
  const [sued, west, nord, ost] = fahlmoos.bbox;
  return [
    ((ort.ort[1] - west) / (ost - west) - 0.5) * moormasse.breite + aufwachen[0],
    ((nord - ort.ort[0]) / (nord - sued) - 0.5) * moormasse.tiefe + aufwachen[1],
  ];
}

const geheilt: Spielstand = {
  ...LEERER_STAND, region: fahlmoos.id, talwandel: true, position: ortsposition(hinterauer),
  geheilt: [oental.regent, fahlmoos.regent], regenten: [oental.regent, fahlmoos.regent],
  auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'abgeholt', 'was-danach-waechst': 'abgeholt' },
  fragmente: ['stauwehr', 'flussvater-protokoll'],
  orte: [torfstadel.id, hinterauer.id],
  letzteZuflucht: torfstadel.id,
};

function karte(stand: Spielstand, ortNah: string | null = null) {
  return oentalWegtext(stand.region, stand)
    ?? mooruebergang(stand.region, stand, stand.position[1] + talmasse.tiefe / 2)
    ?? fahlmoosHeimwegVorOrt(stand.region, stand, ortNah, stand.position[1])
    ?? fahlmoosKapitelweg(stand.region, stand);
}

for (const [weg, besiegt] of [
  ['nach direkter Reinigung am Wehr', []],
  ['nach Sieg und nachgeholter Reinigung am Wehr', [`regent:${oental.regent}`]],
] as const) {
  test(`Nach Hinterauers Bericht leitet die Karte über Rast, Südgrenze und Kirche ${weg}`, () => {
    const auftraege = { ...geheilt.auftraege, [bericht.id]: 'abgeholt' as const };
    const abgegeben = { ...geheilt, besiegt: [...besiegt], auftraege };
    equal(karte(abgegeben, hinterauer.id)?.titel, 'Über den Torfstadel ins Œntal');

    const amStadel = { ...abgegeben, letzteZuflucht: undefined, position: ortsposition(torfstadel, [0, -2]) };
    const vorRast = karte(amStadel, torfstadel.id)!;
    equal(karte(amStadel)?.titel, vorRast.titel);
    equal(vorRast.titel, 'Vom Torfstadel zur Südgrenze');
    match(vorRast.text, /Wirtschaftsweg nach Südosten.*Gabel rechts.*Südrand/);
    doesNotMatch(vorRast.text, /Torfhütte/);

    const anDerRast = { ...abgegeben, position: ortsposition(torfstadel, torfstadel.aufwachen) };
    const geladen = oeffne(verpacke(anDerRast), ergaenzeStand);
    if (geladen.art !== 'ok') throw new Error(JSON.stringify(geladen));
    equal(karte(geladen.huelle.spiel)?.text, vorRast.text);

    const anDerGabel = { ...geladen.huelle.spiel, position: [-165, 942] as [number, number] };
    equal(karte(anDerGabel)?.titel, vorRast.titel);
    equal(nachbarAn(fahlmoos, 'sued'), oental.id);
    const amSuedrand = { ...anDerGabel, position: [0, moormasse.tiefe / 2] as [number, number] };
    const grenzweg = karte(amSuedrand)!;
    equal(grenzweg.titel, 'Hinüber ins Œntal');
    match(grenzweg.text, /Hinüber ins Œntal.*Bestätigen Sie die Reise.*Kirche am Nordhang/);
    doesNotMatch(grenzweg.text, /Torfhütte|Wirtschaftsweg/);

    const angekommen = { ...amSuedrand, region: oental.id, position: ankunft(oental, fahlmoos.id, talmasse.breite, talmasse.tiefe) };
    equal(karte(angekommen)?.titel, 'Vom Nordrand zur Kirche');
    const alteRast = { ...angekommen, letzteZuflucht: kirche.id };
    equal(karte(alteRast)?.titel, 'Vom Nordrand zur Kirche');
    equal(karte({ ...alteRast, position: [0, 218 - talmasse.tiefe / 2] }), undefined);
  });
}

test('Vor abgegebenem Bericht, ohne Heilung und außerhalb von Fahlmoos erscheint keine Heimkehretappe', () => {
  const z = ortsposition(torfstadel)[1];
  const vorBericht = { ...geheilt, auftraege: { [bericht.id]: 'angenommen' as const } };
  const ohneHeilung = { ...geheilt, geheilt: [oental.regent], auftraege: { [bericht.id]: 'abgeholt' as const } };
  equal(fahlmoosHeimwegVorOrt(fahlmoos.id, vorBericht, torfstadel.id, z), undefined);
  equal(fahlmoosHeimwegVorOrt(fahlmoos.id, ohneHeilung, torfstadel.id, z), undefined);
  const nachBericht = { ...geheilt, auftraege: { [bericht.id]: 'abgeholt' as const } };
  equal(fahlmoosHeimwegVorOrt(oental.id, nachBericht, torfstadel.id, z), undefined);
  equal(fahlmoosHeimwegVorOrt(undefined, nachBericht, torfstadel.id, z), undefined);
});
