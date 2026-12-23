import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import karteRoh from '../content/auftraege/die-karte-hinter-glas.json';
import eiRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import torfkernRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import berichtRoh from '../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import hochrunstRoh from '../content/fragmente/diensthuette-hochrunst.json';
import hinterauerRoh from '../content/orte/torfhuette-stecherin.json';
import torfstadel from '../content/orte/torfstadel.json';
import kircheRoh from '../content/orte/kirche-nordhang.json';
import fahlmoosRoh from '../content/regions/fahlmoos.json';
import oentalRoh from '../content/regions/oental.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';
import { Auftrag, Fragment, Ort, Regent, Region } from '../src/data/schema.js';
import { auftragsmarke } from '../src/spiel/auftragspeilung.js';
import { beiGeber } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { fahlmoosRueckmeldungAmOrt, fahlmoosRueckweg } from '../src/spiel/fahlmoos-rueckmeldung.js';
import { regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import { nachbarAn } from '../src/spiel/region.js';
import { notizbuch } from '../src/spiel/notizbuch.js';
import { exportiere, importiere, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';

const brutmutter = Regent.parse(brutmutterRoh);
const hinterauer = Ort.parse(hinterauerRoh);
const hochrunst = Fragment.parse(hochrunstRoh);
const [karte, ei, kern, bericht] = [karteRoh, eiRoh, torfkernRoh, berichtRoh].map(roh => Auftrag.parse(roh));
const auftraege = [karte, ei, kern, bericht];
const amOrt: Spielstand = { ...LEERER_STAND, region: brutmutter.region, orte: [torfstadel.id, hinterauer.id] };
const sicht = (stand: Spielstand) => beiGeber(auftraege, hinterauer.id, stand.auftraege,
  fahlmoosAuftragstaten(stand.region, stand));

// Annahme und Abholung wie im Ortsfenster. Beide setzen denselben vorhandenen Auftragsstand.
function annehmen(stand: Spielstand, a: Auftrag): Spielstand {
  equal(sicht(stand).find(e => e.auftrag.id === a.id)?.lage, 'offen');
  return { ...stand, auftraege: { ...stand.auftraege, [a.id]: 'angenommen' } };
}

function abschliessen(stand: Spielstand, a: Auftrag): Spielstand {
  equal(sicht(stand).find(e => e.auftrag.id === a.id)?.lage, 'erfuellt');
  const lohn = Object.entries(a.belohnung).map(([id, n]) => [id, (stand.beutel[id] ?? 0) + n]);
  return { ...stand, beutel: { ...stand.beutel, ...Object.fromEntries(lohn) },
    auftraege: { ...stand.auftraege, [a.id]: 'abgeholt' } };
}

function mitSieg(stand: Spielstand): Spielstand {
  const erfolg = regentenfortschritt(brutmutter, stand, 'sieg');
  ok(erfolg && 'besiegt' in erfolg);
  return { ...stand, ...erfolg };
}

function mitKarteUndEi(stand: Spielstand): Spielstand {
  const gelesen = { ...stand, fragmente: [hochrunst.id] };
  const nachKarte = abschliessen(annehmen(gelesen, karte), karte);
  const molche = { ...nachKarte, gereinigt: ['myzelmolch:110:242', 'myzelmolch:151:252'] };
  return abschliessen(annehmen(molche, ei), ei);
}

function mitTorfkern(stand: Spielstand): Spielstand {
  return abschliessen(annehmen(stand, kern), kern);
}

function mitHeilung(stand: Spielstand): Spielstand {
  deepStrictEqual(regentenAktionen(brutmutter, stand, false), ['umschreiben']);
  const erfolg = regentenfortschritt(brutmutter, stand, 'umschreiben');
  ok(erfolg && 'geheilt' in erfolg);
  return { ...stand, ...erfolg };
}

function laden(stand: Spielstand): Spielstand {
  const r = importiere(exportiere(stand).text, ergaenzeStand);
  if (!r.ok) throw new Error(r.grund);
  return r.stand;
}

test('Hinterauer kann um Rückmeldung bitten, ein Sieg allein macht den Bericht nicht abholbereit', () => {
  equal(sicht(amOrt).find(e => e.auftrag.id === karte.id)?.lage, 'offen');
  const angenommen = annehmen(amOrt, bericht);
  match(fahlmoosKapitelweg(brutmutter.region, angenommen)?.text ?? '', /Die Karte hinter Glas/);
  const gewonnen = mitSieg(angenommen);
  equal(regentenlage(brutmutter, gewonnen), 'unvollstaendig');
  equal(sicht(gewonnen).find(e => e.auftrag.id === bericht.id)?.lage, 'angenommen');
  equal(fahlmoosRueckweg(brutmutter.region, gewonnen), undefined);
  equal(fahlmoosRueckmeldungAmOrt(hinterauer.id, gewonnen), undefined);
  equal(fahlmoosRueckweg(brutmutter.region, { ...gewonnen, geheilt: ['flussvater'] }), undefined);
});

test('Bericht vor oder nach der Heilung macht denselben Abschluss mit demselben Beutel möglich', () => {
  const frueheZusage = mitHeilung(mitTorfkern(mitKarteUndEi(mitSieg(annehmen(amOrt, bericht)))));
  const frueheHeilung = laden(mitHeilung(mitTorfkern(mitSieg(mitKarteUndEi(amOrt)))));
  const spaeteZusage = annehmen(frueheHeilung, bericht);
  match(fahlmoosRueckmeldungAmOrt(hinterauer.id, frueheHeilung) ?? '', /Sie waren drüben am Gelege/);
  match(fahlmoosRueckmeldungAmOrt(hinterauer.id, spaeteZusage) ?? '', /noch warm/);
  equal(sicht(frueheHeilung).find(e => e.auftrag.id === bericht.id)?.lage, 'offen');
  match(fahlmoosRueckweg(brutmutter.region, frueheHeilung)?.text ?? '', /Nehmen Sie bei Hinterauer/);
  match(fahlmoosRueckweg(brutmutter.region, frueheZusage)?.text ?? '', /Berichten Sie Hinterauer/);
  deepStrictEqual(fahlmoosRueckweg(brutmutter.region, spaeteZusage), fahlmoosRueckweg(brutmutter.region, frueheZusage));
  deepStrictEqual(frueheZusage.beutel, frueheHeilung.beutel);
  const gemeldet = laden(abschliessen(frueheZusage, bericht));
  deepStrictEqual(abschliessen(spaeteZusage, bericht), gemeldet);
  deepStrictEqual(gemeldet.beutel, frueheZusage.beutel);
  deepStrictEqual(gemeldet.geheilt, frueheZusage.geheilt);
  equal(gemeldet.auftraege[bericht.id], 'abgeholt');
});

test('Beim Wiederbesuch hört man Hinterauers Antwort und das Heft wertet den Bericht als erledigt', () => {
  const stand = laden(abschliessen(mitHeilung(mitTorfkern(mitKarteUndEi(mitSieg(annehmen(amOrt, bericht))))), bericht));
  equal(sicht(stand).some(e => e.auftrag.id === bericht.id), false);
  equal(fahlmoosRueckweg(brutmutter.region, stand), undefined);
  match(fahlmoosRueckmeldungAmOrt(hinterauer.id, stand) ?? '', /Die Brutwärme hat nachgelassen/);
  equal(fahlmoosRueckmeldungAmOrt(torfstadel.id, stand), undefined);
  equal(fahlmoosRueckmeldungAmOrt(hinterauer.id, { ...stand, region: 'oental' }), undefined);

  const eintrag = notizbuch(stand, { orte: [hinterauer], fragmente: [], auftraege, figuren: [] })
    .find(n => n.auftrag === bericht.titel);
  deepStrictEqual(eintrag, {
    art: 'gesagt', quelle: hinterauer.name, text: bericht.text, auftrag: bericht.titel, erledigt: true,
  });
});

test('Ein geheilter Altstand ohne Siegesvermerk und ohne abgeholten Torfkern kann berichten', () => {
  const alteHuelle = verpacke({ ...amOrt, geheilt: [brutmutter.id] });
  const r = importiere(JSON.stringify({ ...alteHuelle, version: 4, spiel: { ...alteHuelle.spiel, version: 4 } }), ergaenzeStand);
  ok(r.ok);
  equal(r.vonVersion, 4);
  deepStrictEqual(r.stand.regenten, []);
  equal(r.stand.auftraege[kern.id], undefined);
  const abgeschlossen = abschliessen(annehmen(r.stand, bericht), bericht);
  equal(abgeschlossen.auftraege[bericht.id], 'abgeholt');
  equal(abgeschlossen.auftraege[kern.id], undefined);
  deepStrictEqual(abgeschlossen.beutel, r.stand.beutel);
});

test('Die Nebenaufgabe lässt die Karte zur Diensthütte frei und markiert erst die Rückgabe bei Hinterauer', () => {
  const angen = annehmen(amOrt, bericht);
  const marker = (stand: Spielstand) => auftragsmarke(auftraege, stand.auftraege,
    fahlmoosAuftragstaten(stand.region, stand), stand.region, {
      geber: id => id === hinterauer.id ? hinterauer : undefined,
      fund: id => id === hochrunst.id ? hochrunst : undefined,
      regent: () => undefined,
    });

  equal(marker(angen), undefined);
  equal(marker(annehmen(angen, karte))?.auftrag, karte.id);
  const geheilt = mitHeilung(mitTorfkern(mitSieg(mitKarteUndEi(angen))));
  deepStrictEqual(marker(geheilt), {
    region: hinterauer.region, ort: hinterauer.ort, auftrag: bericht.id,
    art: 'abholen', name: `Abholen · ${hinterauer.name}`,
  });
  equal(marker(abschliessen(geheilt, bericht)), undefined);
});

test('Nach Hinterauers bestätigtem Bericht führt die Karte über den Torfstadel zur Südgrenze und zur Kirche', () => {
  const fahlmoos = Region.parse(fahlmoosRoh);
  const oental = Region.parse(oentalRoh);
  const kirche = Ort.parse(kircheRoh);
  equal(nachbarAn(fahlmoos, 'sued'), oental.id);
  equal(nachbarAn(oental, 'nord'), fahlmoos.id);
  equal(kirche.region, oental.id);
  equal(kirche.art, 'zuflucht');
  ok(kirche.ort[1] < (oental.bbox[1] + oental.bbox[3]) / 2);
  ok(torfstadel.ort[0] < hinterauer.ort[0] && torfstadel.ort[1] < hinterauer.ort[1]);

  const geheilt = mitHeilung(mitTorfkern(mitKarteUndEi(mitSieg(amOrt))));
  const abgabebereit = annehmen(geheilt, bericht);
  for (const stand of [geheilt, abgabebereit]) {
    const weg = fahlmoosKapitelweg(fahlmoos.id, stand);
    ok(weg);
    equal(weg.titel, brutmutter.ortstexte.geheilt);
    match(weg.text, /Vom Gelege.*nach Norden.*Gräben.*rechts.*Torfhütte/);
  }

  const abgeschlossen = abschliessen(abgabebereit, bericht);
  const weiter = fahlmoosKapitelweg(fahlmoos.id, abgeschlossen);
  ok(weiter);
  equal(weiter.titel, 'Über den Torfstadel ins Œntal');
  match(weiter.text, /Torfhütte.*nach Westen.*Gräben.*links am Filzenrand entlang zum Torfstadel/);
  match(weiter.text, /Gabel.*rechts.*Straße.*nach Osten.*Südrand.*Hinüber ins Œntal.*Kirche am Nordhang/);
  ok(!weiter.text.includes('Berichten Sie Hinterauer'));
  deepStrictEqual(weiter, fahlmoosKapitelweg(fahlmoos.id, laden(abgeschlossen)));
  equal(fahlmoosKapitelweg(oental.id, abgeschlossen), undefined);
  match(fahlmoosRueckmeldungAmOrt(hinterauer.id, abgeschlossen) ?? '', /hat nachgelassen/);
});

test('Nur bestätigte Heilung und Abgabe zeigen den Weg zur Kirche', () => {
  const sieg = mitSieg(amOrt);
  const ohneHeilung: Spielstand = { ...sieg, auftraege: { [bericht.id]: 'abgeholt' } };
  ok(!fahlmoosKapitelweg(brutmutter.region, ohneHeilung)?.text.includes('Kirche am Nordhang'));
  const geheilterAltstand = laden({ ...amOrt, geheilt: [brutmutter.id] });
  const gemeldet = laden(abschliessen(annehmen(geheilterAltstand, bericht), bericht));
  match(fahlmoosKapitelweg(brutmutter.region, gemeldet)?.text ?? '', /Kirche am Nordhang/);
});
