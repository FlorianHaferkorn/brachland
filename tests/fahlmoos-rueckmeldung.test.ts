import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import heftRoh from '../content/auftraege/der-graben-zieht-nicht.json';
import pumpeRoh from '../content/auftraege/trocken-bis-zum-fruehjahr.json';
import buch from '../content/fragmente/schoepfwerk.json';
import loferer from '../content/gespraeche/loferer.json';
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
import stilleRoh from '../content/auftraege/was-schon-geschluepft-ist.json';
import gespraechRoh from '../content/gespraeche/hinterauer.json';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { mitBewohner, NEUES_GEDAECHTNIS, vonBewohner } from '../src/bewohner/gedaechtnis.js';
import { antworte, beginne, beende, type Schritt } from '../src/bewohner/gespraech.js';
import { Auftrag, Fragment, Gespraech, Ort, questfassung, Regent, Region } from '../src/data/schema.js';
import { auftragsmarke } from '../src/spiel/auftragspeilung.js';
import { beiGeber, holeAb, lage, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { fahlmoosRueckmeldungAmOrt, fahlmoosRueckweg } from '../src/spiel/fahlmoos-rueckmeldung.js';
import { regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import { nachbarAn } from '../src/spiel/region.js';
import { notizbuch } from '../src/spiel/notizbuch.js';
import { exportiere, importiere, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';

const dialog = Gespraech.parse(questfassung(gespraechRoh, true));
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

function hinterauerBlick(stand: Spielstand, gedaechtnis = NEUES_GEDAECHTNIS): Augenblick {
  const auftrag = (id: string) => auftraege.find(a => a.id === id)!;
  return {
    welt: stand, gedaechtnis, tag: 0.5, jetztMs: 0, waffe: false, tut: 'stehen',
    auftrag: id => lage(auftrag(id), stand.auftraege, stand),
    erreicht: id => werteZiel(auftrag(id).ziel, stand).erfuellt,
  };
}

test('Hinterauer unterscheidet beim Torfkern Sieg und frühe Heilung bis zur Antwort am kalten Boden', () => {
  const schalen = Auftrag.parse(stilleRoh);
  const sieg = mitSieg(annehmen(mitKarteUndEi(amOrt), kern));
  // Mit dem Torfkern der Stillen ist Heilung schon vor der Rückgabe bei Hinterauer möglich.
  const fund = { ...sieg, fragmente: [...sieg.fragmente, 'leere-schalen'], ...nimmAn(sieg, schalen.id)! };
  equal(lage(schalen, fund.auftraege, fund), 'erfuellt');
  const frueh = mitHeilung({ ...fund, ...holeAb(fund, schalen)! });
  for (const geheilt of [false, true]) {
    let stand = geheilt ? frueh : sieg;
    function weiter(s: Schritt, nach: string) {
      const wahl = s.lauf?.antworten.find(a => a.nach === nach);
      ok(wahl, `${s.lauf?.knoten} → ${nach}`);
      return antworte(dialog, wahl, hinterauerBlick(stand, s.gedaechtnis));
    }
    const rueckkehr = beginne(dialog, hinterauerBlick(stand));
    equal(rueckkehr.lauf?.knoten, 'nach-filze-da');
    const ruhig = weiter(rueckkehr, 'nach-filze-ruhig');
    deepStrictEqual(ruhig.wirkungen, [{ art: 'auftrag', auftrag: kern.id, tat: 'abschliessen' }]);
    stand = abschliessen(stand, kern);
    const frage = weiter(ruhig, 'nach-filze-warm');
    match(frage.lauf!.fassung.zeilen[0].sagt!, geheilt ? /Boden/ : /dampft es immer noch/);
    const ziel = geheilt ? 'nach-kalt-kalt' : 'ende';
    deepStrictEqual(frage.lauf!.antworten.map(a => a.nach), [ziel]);
    let antwort = weiter(frage, ziel);
    const annahme = { art: 'auftrag', auftrag: bericht.id, tat: 'annehmen' };
    const abschluss = { art: 'auftrag', auftrag: bericht.id, tat: 'abschliessen' };
    deepStrictEqual(antwort.wirkungen, geheilt ? [annahme, abschluss] : [annahme]);
    stand = annehmen(stand, bericht);
    if (!geheilt) {
      equal(lage(bericht, stand.auftraege, stand), 'angenommen');
      stand = mitHeilung(stand);
      const spaeter = beginne(dialog, hinterauerBlick(stand, antwort.gedaechtnis));
      equal(spaeter.lauf?.knoten, 'nach-kalt-da');
      antwort = weiter(spaeter, 'nach-kalt-kalt');
      deepStrictEqual(antwort.wirkungen, [abschluss]);
    }
    match(antwort.lauf!.fassung.zeilen[0].sagt!, /Kalt ist er/);
    equal(abschliessen(stand, bericht).auftraege[bericht.id], 'abgeholt');
  }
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

test('Hochrunst: Hinterauer hört nach Vorfund und späterem Fund beide Berichte zur Karte', () => {
  match(hochrunst.text, /TEMPERATUR HALTEN\. FEUCHTE HALTEN\. NICHT ÖFFNEN\./);
  match(hochrunst.text, /Im ganzen Raum ist Schimmel, nur auf der Karte ist keiner/);

  const gelesen = { ...amOrt, fragmente: [hochrunst.id] };
  const angenommen = annehmen(amOrt, karte);
  for (const vorher of [gelesen, angenommen]) {
    ok(beginne(dialog, hinterauerBlick(vorher)).lauf?.knoten !== 'nach-karte-da');
  }
  for (const stand of [annehmen(gelesen, karte), { ...angenommen, fragmente: [hochrunst.id] }]) {
    equal(lage(ei, stand.auftraege, stand), 'gesperrt');
    const start = beginne(dialog, hinterauerBlick(stand));
    equal(start.lauf?.knoten, 'nach-karte-da');
    deepStrictEqual(start.wirkungen, []);
    deepStrictEqual(start.lauf!.antworten.map(a => a.nach), ['nach-karte-karte', 'nach-karte-schimmel']);
    equal(start.lauf!.fassung.zeilen[0].sagt, 'Und, was haben Sie da drinnen gesehen?');
    equal(start.lauf!.antworten[0].text, '„Auf der Karte steht: Temperatur halten, nicht öffnen.“');
    equal(start.lauf!.antworten[1].text, '„Drinnen ist alles voller Schimmel.“');
    for (const wahl of start.lauf!.antworten) {
      let schritt = antworte(dialog, wahl, hinterauerBlick(stand, start.gedaechtnis));
      if (wahl.nach === 'nach-karte-schimmel') {
        equal(schritt.lauf?.knoten, 'nach-karte-schimmel');
        deepStrictEqual(schritt.wirkungen, []);
        deepStrictEqual(schritt.lauf!.antworten.map(a => a.nach), ['nach-karte-karte']);
        schritt = antworte(dialog, schritt.lauf!.antworten[0], hinterauerBlick(stand, schritt.gedaechtnis));
      }
      equal(schritt.lauf?.knoten, 'nach-karte-karte');
      deepStrictEqual(schritt.wirkungen, [{ art: 'auftrag', auftrag: karte.id, tat: 'abschliessen' }]);
      deepStrictEqual(schritt.lauf!.antworten.map(a => a.nach), ['nach-karte-molche', 'ende']);
      const danach = { ...stand, ...holeAb(stand, karte)! };
      equal(danach.beutel['regelkarte-inkubator'], 1);
      equal(holeAb(danach, karte), null);
      equal(lage(ei, danach.auftraege, danach), 'offen');
    }
  }
});

test('Erst Hinterauer nennt die Molche, auch nach einem Fund vor der Annahme', () => {
  match(hochrunst.text, /BRUTANLAGE FILZE III/);
  const fragmente = [hochrunst.id];
  const nordhang = ['myzelmolch:14:156', 'myzelmolch:18:94'];
  for (const basis of [annehmen({ ...amOrt, fragmente }, karte), { ...annehmen(amOrt, karte), fragmente }]) {
    for (const gereinigt of [[], nordhang.slice(0, 1), nordhang]) {
      let stand = { ...basis, gereinigt };
      const start = beginne(dialog, hinterauerBlick(stand));
      equal(start.lauf?.knoten, 'nach-karte-da');
      const bericht = antworte(dialog, start.lauf!.antworten[0], hinterauerBlick(stand, start.gedaechtnis));
      equal(bericht.lauf?.knoten, 'nach-karte-karte');
      deepStrictEqual(bericht.wirkungen, [{ art: 'auftrag', auftrag: karte.id, tat: 'abschliessen' }]);
      stand = { ...stand, ...holeAb(stand, karte)! };
      equal(lage(ei, stand.auftraege, stand), 'offen');
      match(bericht.lauf!.antworten[0].text, /Brutanlage.*ausgebrütet/);
      const angebot = antworte(dialog, bericht.lauf!.antworten[0], hinterauerBlick(stand, bericht.gedaechtnis));
      equal(angebot.lauf?.knoten, 'nach-karte-molche');
      deepStrictEqual(angebot.wirkungen, []);
      match(angebot.lauf!.fassung.zeilen[0].sagt!, /Molche in den Gräben/);
      match(angebot.lauf!.fassung.zeilen[1].sagt!, /lassen Sie die am Leben.*Gelege/);
      const wahl = angebot.lauf!.antworten;
      const fertig = gereinigt.length === 2;
      deepStrictEqual(wahl.map(a => a.text), fertig ? ['„Zweien habe ich es schon abgenommen.“']
        : ['„Ich schau nach den Molchen.“', '„Molche fange ich keine.“']);
      const antwort = antworte(dialog, wahl[0], hinterauerBlick(stand, angebot.gedaechtnis));
      const zusage = { art: 'auftrag', auftrag: ei.id, tat: 'annehmen' };
      deepStrictEqual(antwort.wirkungen, fertig ? [zusage, { ...zusage, tat: 'abschliessen' }] : [zusage]);
      if (fertig) {
        equal(antwort.lauf?.knoten, 'nach-molche-schon');
        match(antwort.lauf!.fassung.zeilen[0].sagt!, /vielleicht/);
      } else {
        equal(antwort.lauf, null);
        deepStrictEqual(antworte(dialog, wahl[1], hinterauerBlick(stand, angebot.gedaechtnis)).wirkungen, []);
      }
    }
  }
});

const heft = Auftrag.parse(heftRoh), pumpe = Auftrag.parse(pumpeRoh);
const pumpengespraech = Gespraech.parse(questfassung(loferer, true));

for (const defekt of [false, true]) for (const direkt of [true, false]) for (const sieb of [true, false]) {
  const thema = defekt ? 'Defekt' : 'Vater';
  test(`Loferers Pumpenbuch: ${thema}, Laden, ${direkt ? 'direkt' : 'mit Rückfrage'}, ${sieb ? 'mit' : 'ohne'} Sieb, danach Pegel`, () => {
    let stand: Spielstand = { ...amOrt, orte: [heft.geber], beutel: {} };
    const jetzt = (): Augenblick => ({
      welt: stand, tag: 0.5, jetztMs: 0, waffe: false, tut: 'stehen', gedaechtnis: vonBewohner(stand.bewohner, heft.geber),
      auftrag: id => {
        const a = [heft, pumpe].find(x => x.id === id);
        return a ? lage(a, stand.auftraege, stand) : 'gesperrt';
      },
    });
    let schritt = beginne(pumpengespraech, jetzt());
    function weiter(nach: string, annahme = false) {
      equal(schritt.wirkungen.length, 0);
      const antwort = schritt.lauf?.antworten.find(a => a.nach === nach &&
        (!annahme || a.folgen?.some(f => f.art === 'auftrag' && f.tat === 'annehmen')));
      ok(antwort, `${schritt.lauf?.knoten} → ${nach}`);
      schritt = antworte(pumpengespraech, antwort, { ...jetzt(), gedaechtnis: schritt.gedaechtnis });
      equal(schritt.lauf?.knoten ?? 'ende', nach);
    }
    function abholen(a: Auftrag) {
      deepStrictEqual(schritt.wirkungen, [{ art: 'auftrag', auftrag: a.id, tat: 'abschliessen' }]);
      equal(jetzt().auftrag(a.id), 'erfuellt');
      stand = { ...stand, ...holeAb(stand, a)! };
      equal(jetzt().auftrag(a.id), 'abgeholt');
      equal(holeAb(stand, a), null);
      schritt = { ...schritt, wirkungen: [] };
    }

    weiter('pumpe');
    if (defekt) {
      weiter('defekt');
      match(schritt.lauf!.fassung.zeilen[0].sagt!, /Teile besorgen/);
    }
    weiter('keiner');
    match(schritt.lauf!.fassung.zeilen[1].sagt!, /Vater ist nicht mehr heimgekommen/);
    weiter('oktober');
    weiter('ende', true);
    deepStrictEqual(schritt.wirkungen, [{ art: 'auftrag', auftrag: heft.id, tat: 'annehmen' }]);
    stand = laden({ ...stand, ...nimmAn(stand, heft.id)!, fragmente: [buch.id],
      bewohner: mitBewohner(stand.bewohner, jetzt().tag, heft.geber, schritt.gedaechtnis) });
    equal('teile' in jetzt().gedaechtnis.merker, defekt);
    schritt = beginne(pumpengespraech, jetzt());
    equal(schritt.lauf?.knoten, 'nach-heft-da');
    match(schritt.lauf!.fassung.zeilen[0].sagt!, defekt ? /Muss ich Teile besorgen/ : /Sie waren am Schöpfwerk/);
    if (!direkt) weiter('nach-heft-sagen');
    weiter('nach-heft-pumpe');
    if (sieb) weiter('nach-heft-sieb');
    weiter('nach-heft-schnaufen');
    abholen(heft);
    deepStrictEqual(stand.beutel, heft.belohnung);

    // Erst nach der Zusage die Brutmutter stellen, sonst kündigt Loferer nur den Pumpenstart an.
    weiter('nach-heft-jetzt');
    weiter('ende', true);
    deepStrictEqual(schritt.wirkungen, [{ art: 'auftrag', auftrag: pumpe.id, tat: 'annehmen' }]);
    stand = { ...stand, ...nimmAn(stand, pumpe.id)! };
    equal(jetzt().auftrag(pumpe.id), 'angenommen');
    stand = mitSieg(stand);
    schritt = beginne(pumpengespraech, { ...jetzt(), gedaechtnis: schritt.gedaechtnis });
    equal(schritt.lauf?.knoten, 'nach-pumpe-da');
    weiter('nach-pumpe-pegel');
    weiter('nach-pumpe-schreibt');
    abholen(pumpe);
    deepStrictEqual(stand.beutel, { ...heft.belohnung, ...pumpe.belohnung });
    const ende = beende({ ...jetzt(), gedaechtnis: schritt.gedaechtnis });
    const wieder = beginne(pumpengespraech, { ...jetzt(), tag: 10, gedaechtnis: ende.gedaechtnis });
    equal(wieder.lauf?.knoten, 'still');
    deepStrictEqual(wieder.wirkungen, []);
  });
}
