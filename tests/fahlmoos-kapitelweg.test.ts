import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { Auftrag, Fragment, Ort, Regent } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten, fahlmoosHeilhinweis } from '../src/spiel/fahlmoos-heilweg.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { fahlmoosWegtext } from '../src/spiel/fahlmoos-wegtext.js';
import { regentenfortschritt, regentenlage, wildZustand } from '../src/spiel/heilung.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import karteRoh from '../content/auftraege/die-karte-hinter-glas.json';
import eiprobeRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import torfkernRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import hochrunstRoh from '../content/fragmente/diensthuette-hochrunst.json';
import hinterauerRoh from '../content/orte/torfhuette-stecherin.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';

const karte = Auftrag.parse(karteRoh);
const eiprobe = Auftrag.parse(eiprobeRoh);
const torfkern = Auftrag.parse(torfkernRoh);
const hochrunst = Fragment.parse(hochrunstRoh);
const hinterauer = Ort.parse(hinterauerRoh);
const brutmutter = Regent.parse(brutmutterRoh);
const region = hinterauer.region;
const start = { ...LEERER_STAND, region };
const beiHinterauer = { ...start, orte: [hinterauer.id] };
const molche = ['myzelmolch:110:242', 'myzelmolch:151:252'];

function laden(stand: Spielstand) {
  const gespeichert = JSON.parse(JSON.stringify(verpacke(stand)));
  const geladen = oeffne(gespeichert, ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error('Der Spielstand muss erneut lesbar sein.');
  return geladen.huelle.spiel;
}

function aufKarte(stand: Spielstand) {
  const text = fahlmoosKapitelweg(region, stand);
  ok(text);
  return text;
}

function annehmen(stand: Spielstand, auftrag: Auftrag): Spielstand {
  equal(lage(auftrag, stand.auftraege, fahlmoosAuftragstaten(region, stand)), 'offen');
  return { ...stand, auftraege: { ...stand.auftraege, [auftrag.id]: 'angenommen' } };
}

/** Die Probe benutzt für jede Abholung dieselben Bedingungen und Belohnungsdaten wie der Ort. */
function abholen(stand: Spielstand, auftrag: Auftrag): Spielstand {
  equal(lage(auftrag, stand.auftraege, fahlmoosAuftragstaten(region, stand)), 'erfuellt');
  const beutel = { ...stand.beutel };
  for (const [id, anzahl] of Object.entries(auftrag.belohnung)) {
    beutel[id] = (beutel[id] ?? 0) + anzahl;
  }
  return laden({ ...stand, beutel, auftraege: { ...stand.auftraege, [auftrag.id]: 'abgeholt' } });
}

test('Der Weg nach Hinterauer übernimmt erst beim Besuch und führt über die Diensthütte zurück', () => {
  equal(fahlmoosKapitelweg(undefined, beiHinterauer), undefined);
  equal(fahlmoosKapitelweg('oental', beiHinterauer), undefined);
  equal(fahlmoosKapitelweg(region, start), undefined);
  ok(fahlmoosWegtext(region, start.orte));
  equal(fahlmoosWegtext(region, beiHinterauer.orte), undefined);
  match(aufKarte(beiHinterauer).text, /Nehmen Sie bei Hinterauer.*Die Karte hinter Glas/);
  deepStrictEqual(karte.ziel, { art: 'finde', fragment: hochrunst.id });
  ok(hochrunst.ort[0] > hinterauer.ort[0] && hochrunst.ort[1] < hinterauer.ort[1]);

  const gefragt = annehmen(beiHinterauer, karte);
  equal(aufKarte(gefragt).text, karte.text);
  const gelesen = laden({ ...gefragt, fragmente: [hochrunst.id] });
  match(aufKarte(gelesen).text, /Südosten.*Süden.*Torfhütte.*Regelkarte/);
  const vorher = { ...beiHinterauer, fragmente: gelesen.fragmente };
  match(aufKarte(vorher).text, /Nachweis haben Sie schon.*Auftrag.*an/);
  match(aufKarte(abholen(gelesen, karte)).text, /Nehmen Sie bei Hinterauer.*Ein Gelege ohne Fahl/);
});

test('Früh gelesene Dienstkarte führt von Hochrunst zur ersten Ansprache und weiter zur Eiprobe', () => {
  const frueh = laden({
    ...start, position: [87.38, -1084.115], fragmente: [hochrunst.id], gereinigt: [molche[0]],
  });
  equal(frueh.orte.includes(hinterauer.id), false);
  equal(frueh.beutel['regelkarte-inkubator'], undefined);
  equal(aufKarte(frueh).titel, 'Von Hochrunst zurück zu Hinterauer');
  match(aufKarte(frueh).text, /Südosten.*Süden.*Torfhütte.*Auftrag bei Hinterauer an/);

  const besucht = { ...frueh, orte: [hinterauer.id] };
  const angenommen = laden(annehmen(besucht, karte));
  equal(aufKarte(angenommen).titel, 'Von Hochrunst zurück zu Hinterauer');
  const eiauftrag = laden(annehmen(abholen(angenommen, karte), eiprobe));
  equal(eiauftrag.beutel['regelkarte-inkubator'], 1);
  equal(eiauftrag.beutel['eiprobe-rein'], undefined);
  match(aufKarte(eiauftrag).text, /1\/2 gereinigt/);
  const wiederholung = laden({ ...eiauftrag, gereinigt: [molche[0], molche[0]], gefangen: [molche[1]] });
  match(aufKarte(wiederholung).text, /1\/2 gereinigt/);

  const rueckkehr = laden({ ...wiederholung, gereinigt: molche });
  equal(aufKarte(rueckkehr).titel, 'Zurück zu Hinterauer für die Eiprobe');
  const probe = abholen(rueckkehr, eiprobe);
  equal(probe.beutel['eiprobe-rein'], 1);
  equal(lage(eiprobe, probe.auftraege, probe), 'abgeholt');
  equal(aufKarte(probe).titel, 'Bei Hinterauer');
});

test('Reguläre Reihenfolge: Eiprobe holen, Brutmutter stellen, Torfkern holen und zum Gelege zurück', () => {
  const fund = { ...annehmen(beiHinterauer, karte), fragmente: [hochrunst.id] };
  const jagd = annehmen(abholen(fund, karte), eiprobe);
  match(aufKarte(jagd).text, /Gräben östlich der Torfhütte.*0\/2 gereinigt.*Rast im Torfstadel/);
  const einMolch = laden({ ...jagd, gereinigt: [molche[0], molche[0]], gefangen: [molche[1]] });
  match(aufKarte(einMolch).text, /1\/2 gereinigt/);
  const zweiMolche = laden({ ...einMolch, gereinigt: molche });
  match(aufKarte(zweiMolche).text, /Holen Sie bei Hinterauer die unbefallene Eiprobe ab/);

  const angenommen = annehmen(abholen(zweiMolche, eiprobe), torfkern);
  match(aufKarte(angenommen).text, /Brutmutter.*Westen.*Gräben.*Süden.*Moor/);
  ok(brutmutter.ort && brutmutter.ort[0] < hinterauer.ort[0] && brutmutter.ort[1] < hinterauer.ort[1]);
  const sieg = regentenfortschritt(brutmutter, angenommen, 'sieg');
  ok(sieg);
  const besiegt = laden({ ...angenommen, ...sieg });
  equal(regentenlage(brutmutter, besiegt), 'unvollstaendig');
  match(aufKarte(besiegt).text, /Norden.*Gräben.*rechts.*Holen Sie bei Hinterauer den Torfkern ab/);
  const mitSatz = abholen(besiegt, torfkern);
  equal(aufKarte(mitSatz).text, fahlmoosHeilhinweis(hinterauer.id, mitSatz));
  equal(aufKarte(mitSatz).titel, 'Reinkulturen am Gelege einsetzen');
  deepStrictEqual(regentenAktionen(brutmutter, mitSatz, false), ['umschreiben']);
  equal(regentenfortschritt(brutmutter, mitSatz, 'abbruch'), null);

  const heilung = regentenfortschritt(brutmutter, mitSatz, 'umschreiben');
  ok(heilung);
  const fertig = laden({ ...mitSatz, ...heilung });
  equal(aufKarte(fertig).titel, brutmutter.ortstexte.geheilt);
  ok(aufKarte(fertig).text.includes(brutmutter.ortstexte.rueckkehr));
  match(aufKarte(fertig).text, /Moderottern und Myzelmolche.*Südrand/);
  deepStrictEqual(fertig.beutel, start.beutel);
  equal(regentenfortschritt(brutmutter, fertig, 'umschreiben'), null);
});

test('Früher Sieg und frühe Reinigungen behalten ihren Wert über Annahme und Laden', () => {
  // Der technische Siegschlüssel ist auch in einem älteren Stand ein belegter Sieg.
  const frueh = laden({
    ...beiHinterauer,
    besiegt: [`regent:${brutmutter.id}`],
    fragmente: [hochrunst.id],
    gereinigt: molche,
  });
  const mitKarte = abholen(annehmen(frueh, karte), karte);
  match(aufKarte(mitKarte).text, /unbefallene Eiprobe ab.*Nachweis haben Sie schon/);
  const mitEiprobe = abholen(annehmen(mitKarte, eiprobe), eiprobe);
  match(aufKarte(mitEiprobe).text, /Torfkern ab.*Nachweis haben Sie schon/);
  const bereit = abholen(annehmen(mitEiprobe, torfkern), torfkern);
  equal(aufKarte(bereit).titel, 'Reinkulturen am Gelege einsetzen');
  deepStrictEqual(bereit.regenten, []);
  deepStrictEqual(bereit.geheilt, []);
});

test('Ein vorbereiteter voller Beutel bietet Stellen und Reinigen (D807); bestätigte Heilung beendet auch Altaufgaben-Hinweise', () => {
  const beutel = { ...karte.belohnung, ...eiprobe.belohnung, ...torfkern.belohnung };
  const vorbereitet = { ...beiHinterauer, beutel };
  equal(regentenlage(brutmutter, vorbereitet), 'wahl');
  deepStrictEqual(regentenAktionen(brutmutter, vorbereitet, false), ['stellen', 'reinigen', 'vorbereiten']);
  match(aufKarte(vorbereitet).text, /Brutmutter mit den Reinkulturen reinigen oder sich ihr stellen.*Nach einem Sieg.*später/);

  const geheilt = laden({ ...start, geheilt: [brutmutter.id] });
  equal(aufKarte(geheilt).titel, 'Das Fahlmoos ist geheilt');
  equal(wildZustand(molche[0], brutmutter.befall, true), 'rein');
  deepStrictEqual(brutmutter.nachHeilung.map(v => v.kreatur), ['moderotter', 'myzelmolch']);

  const fehlend: Spielstand = {
    ...beiHinterauer,
    regenten: [brutmutter.id],
    auftraege: { [karte.id]: 'abgeholt', [eiprobe.id]: 'abgeholt', [torfkern.id]: 'abgeholt' },
  };
  equal(aufKarte(fehlend).titel, 'Fehlende Reinkulturen am Gelege');
  deepStrictEqual(fehlend.beutel, start.beutel);
});
