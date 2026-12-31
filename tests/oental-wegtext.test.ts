import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Fragment, Ort, Region, Strecke } from '../src/data/schema.js';
import { oentalAuftragstaten, oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { beiGeber, werteZiel, zielText } from '../src/spiel/auftraege.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { FLUSSVATER_PROTOKOLL, protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';
import { tauchzeugSpind } from '../src/spiel/tauchzeug-spind.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import streckeRoh from '../content/strecken/weg-nach-brannburg.json';
import regionRoh from '../content/regions/oental.json';
import saalRoh from '../content/orte/terrasse-saal.json';
import magdRoh from '../content/orte/dorf-magd.json';
import wirtRoh from '../content/orte/dorf-wirt.json';
import feldscheuneRoh from '../content/orte/feldscheune-waldrand.json';
import schuppenRoh from '../content/orte/schuppen-nordufer.json';
import werkstorRoh from '../content/orte/werk-schichtbuch.json';
import kerbeRoh from '../content/auftraege/die-letzte-kerbe.json';
import nordprobeRoh from '../content/auftraege/was-der-tresen-weiss.json';
import wehrRoh from '../content/auftraege/das-stehende-wasser.json';
import imStauRoh from '../content/auftraege/was-im-stau-liegt.json';
import danachRoh from '../content/auftraege/was-danach-waechst.json';
import flussvater from '../content/regenten/flussvater.json';
import pegellatteRoh from '../content/fragmente/pegellatte.json';
import absetzbeckenRoh from '../content/fragmente/absetzbecken.json';
import stauwehrRoh from '../content/fragmente/stauwehr.json';

const strecke = Strecke.parse(streckeRoh);
const region = Region.parse(regionRoh);
const saal = Ort.parse(saalRoh);
const magd = Ort.parse(magdRoh);
const wirt = Ort.parse(wirtRoh);
const werkstor = Ort.parse(werkstorRoh);
const kerbe = Auftrag.parse(kerbeRoh);
const wehr = Auftrag.parse(wehrRoh);
const imStau = Auftrag.parse(imStauRoh);
const danach = Auftrag.parse(danachRoh);
const pegellatte = Fragment.parse(pegellatteRoh);
const stauwehr = Fragment.parse(stauwehrRoh);
const amSaal = { ...LEERER_STAND, orte: [magd.id, saal.id] };

function abschnitt(stand: Spielstand) {
  const weg = oentalWegtext(region.id, stand);
  ok(weg);
  return weg;
}

function laden(stand: Spielstand) {
  const standJSON = JSON.parse(JSON.stringify(verpacke(stand)));
  const geladen = oeffne(standJSON, ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error('Der Spielstand muss erneut lesbar sein.');
  return geladen.huelle.spiel;
}

test('Der leere Platz findet den Talweg, nach einem Ortsbesuch bleiben Saal und Wirt nachlesbar', () => {
  equal(oentalWegtext(undefined, LEERER_STAND), undefined);
  equal(oentalWegtext('fahlmoos', LEERER_STAND), undefined);
  match(abschnitt(LEERER_STAND).text, /Fahrweg.*Höfen.*Remise.*Gabelung.*Furt.*Magd am Bach.*Abends.*Wirtshaus/);
  equal(strecke.ankunft.bewohner, magd.id);
  equal(strecke.ankunft.zuflucht, saal.id);
  const beiMagd = { ...LEERER_STAND, orte: [magd.id] };
  deepStrictEqual(abschnitt(beiMagd), abschnitt(laden(beiMagd)));
  equal(abschnitt(beiMagd).text, strecke.ankunft.text);
  equal(abschnitt(amSaal).text, saal.text);
  match(abschnitt(amSaal).text, /Wirt gegenüber.*Pegellatte/);
  match(abschnitt({ ...LEERER_STAND, orte: [wirt.id] }).text, /Wirtshaus.*Saal.*Querholz/);
});

test('Die Pegellatte führt zum Wirt zurück, auch wenn sie vor der Auftragsannahme gelesen wurde', () => {
  equal(kerbe.geber, wirt.id);
  deepStrictEqual(kerbe.ziel, { art: 'finde', fragment: pegellatte.id });
  const gefragt: Spielstand = { ...amSaal, auftraege: { [kerbe.id]: 'angenommen' } };
  equal(abschnitt(gefragt).text, kerbe.text);
  match(kerbe.text, /Osten.*Hangkante.*Pegellatte am Laternenmast/);

  const gelesen = { ...gefragt, fragmente: [pegellatte.id] };
  const vorherGelesen = { ...amSaal, fragmente: [pegellatte.id] };
  deepStrictEqual(abschnitt(gelesen), abschnitt(laden(gelesen)));
  match(abschnitt(gelesen).text, /Laternenmast nach Westen.*Wirtshaus gegenüber der Saalzufahrt.*Berichten Sie/);
  const [angebot] = beiGeber([kerbe], wirt.id, vorherGelesen.auftraege, vorherGelesen);
  equal(angebot.lage, 'offen');
  equal(angebot.fortschritt.erfuellt, true);
  match(abschnitt(laden(vorherGelesen)).text, /Nehmen Sie.*Die letzte Kerbe.*an.*berichten Sie/i);

  const abgeholt: Spielstand = { ...gelesen, auftraege: { [kerbe.id]: 'abgeholt' } };
  match(abschnitt(laden(abgeholt)).text, /Ostkante.*Uferweg.*Fuß des Hangs.*Stauwehr im Süden.*Werkstor.*südöstlich vom Wehr/);
});

test('Das Werkstor und die Wehr-Aufträge lenken auch bei übersprungener Einführung vorwärts', () => {
  equal(wehr.geber, werkstor.id);
  deepStrictEqual(wehr.ziel, { art: 'finde', fragment: stauwehr.id });
  const direkt = { ...LEERER_STAND, orte: [werkstor.id] };
  match(abschnitt(direkt).text, /Frau vor dem Werkstor.*stehende[nm] Wasser/);
  const gefragt: Spielstand = { ...direkt, auftraege: { [wehr.id]: 'angenommen' } };
  equal(abschnitt(gefragt).text, wehr.text);
  match(wehr.text, /Werkstor nach Nordwesten zum Stauwehr/);
  const amWehr = { ...gefragt, fragmente: [stauwehr.id] };
  const frueherFund = laden({ ...direkt, fragmente: [stauwehr.id] });
  match(abschnitt(frueherFund).text, /Werkstor liegt südöstlich vom Stauwehr.*Nehmen Sie.*Das stehende Wasser.*an/);
  match(abschnitt(amWehr).text, /Werkstor liegt südöstlich vom Stauwehr.*Berichten Sie ihr vom Wehr/);
  const ersteHeimkehr: Spielstand = { ...amWehr, auftraege: { [wehr.id]: 'abgeholt' } };
  match(abschnitt(laden(ersteHeimkehr)).text, /Was im Stau liegt.*Uferweg am Westufer nach Norden.*Saal/);
  const folge: Spielstand = { ...ersteHeimkehr, auftraege: { ...ersteHeimkehr.auftraege, [imStau.id]: 'angenommen' } };
  match(abschnitt(folge).text, /Nordwesten zurück zum Stauwehr.*Flussvater/);
  const gewonnen = regentenfortschritt(flussvater, folge, 'sieg');
  ok(gewonnen && 'besiegt' in gewonnen);
  const sieg = { ...folge, ...gewonnen };
  match(abschnitt(sieg).text, /Werkstor liegt südöstlich vom Stauwehr.*Was im Stau liegt.*ab/);
  const alt = laden({ ...folge, besiegt: ['regent:flussvater'] });
  deepStrictEqual(abschnitt(alt), abschnitt(sieg));
  deepStrictEqual(oentalAuftragstaten(region.id, alt).regenten, ['flussvater']);
  deepStrictEqual(alt.regenten, []);
  equal(oentalAuftragstaten('fahlmoos', alt), alt);
  const fremd = { ...folge, besiegt: ['regent:brutmutter', 'flussvater:11:23'] };
  equal(oentalAuftragstaten(region.id, fremd), fremd);
  deepStrictEqual(abschnitt(fremd), abschnitt(folge));
  match(abschnitt({ ...folge, geheilt: ['flussvater'] }).text, /Flussvater ansprechen/);
  const fertig: Spielstand = { ...sieg, auftraege: { ...sieg.auftraege, [imStau.id]: 'abgeholt' } };
  match(abschnitt(laden(fertig)).text, /Werkstor nach Nordwesten.*Uferweg.*Fuß des Hangs.*zurück zur Terrasse.*Saal.*Querholz/);
  const nachRast = laden({ ...fertig, talwandel: true });
  const heilweg: Spielstand = { ...nachRast, auftraege: { ...nachRast.auftraege, 'was-danach-waechst': 'angenommen' } };
  match(abschnitt(heilweg).text, /Magd.*Wart.*Wirt/);
  const bereit = { ...heilweg, beutel: { 'saatgut-rein': 1, 'katalysator-v3': 1, 'wasserprobe-quell': 1 } };
  match(abschnitt(bereit).text, /Westuferweg.*Werkstor.*Reinkulturen einsetzen/);
  const spaeteHeilung = regentenfortschritt(flussvater, bereit, 'umschreiben');
  ok(spaeteHeilung && 'geheilt' in spaeteHeilung);
  const geheilt = laden({ ...bereit, ...spaeteHeilung });
  match(abschnitt(geheilt).text, /Protokoll am Wehr lesen/);
  const id = protokollNachAnsprache(geheilt, flussvater, true);
  equal(id, FLUSSVATER_PROTOKOLL.id);
  const gelesen = laden({ ...geheilt, fragmente: [...geheilt.fragmente, FLUSSVATER_PROTOKOLL.id] });
  match(abschnitt(gelesen).text, /Berichten Sie der Frau/);
  equal(oentalWegtext(region.id, { ...gelesen, auftraege: { ...gelesen.auftraege, [danach.id]: 'abgeholt' } }), undefined);
  deepStrictEqual(abschnitt(laden({ ...nachRast, orte: [...nachRast.orte, saal.id] })), abschnitt(nachRast));
});

test('Die Werkfrau bietet „Was danach wächst“ vor der Rast mit passendem Text an', () => {
  const gewonnen = regentenfortschritt(flussvater, LEERER_STAND, 'sieg');
  ok(gewonnen);
  const vorRast: Spielstand = {
    ...LEERER_STAND,
    ...gewonnen,
    fragmente: [stauwehr.id],
    auftraege: { [wehr.id]: 'abgeholt', [imStau.id]: 'abgeholt' },
  };
  equal(vorRast.talwandel, undefined);
  const [angebot] = beiGeber([wehr, imStau, danach], werkstor.id, vorRast.auftraege, vorRast);
  equal(angebot.auftrag.id, danach.id);
  equal(angebot.lage, 'offen');
  match(angebot.auftrag.text, /Am Wehr ist es still geworden/);
});

test('Bestätigte Heimkehr nach frühem Sieg zeigt den offenen Heilungsauftrag', () => {
  const gewonnen = regentenfortschritt(flussvater, LEERER_STAND, 'sieg');
  ok(gewonnen);
  const nachRast: Spielstand = laden({
    ...LEERER_STAND,
    ...gewonnen,
    talwandel: true,
    fragmente: [stauwehr.id],
    auftraege: { [wehr.id]: 'abgeholt', [imStau.id]: 'abgeholt' },
  });
  const [angebot] = beiGeber([wehr, imStau, danach], werkstor.id, nachRast.auftraege, nachRast);
  equal(angebot.auftrag.id, danach.id);
  equal(angebot.lage, 'offen');
  match(abschnitt(nachRast).text, /Werkstor.*Was danach wächst.*an/);
});

test('Frühe Begegnung am Wehr führt zum Fund und nach direkter Heilung zur echten Ansprache', () => {
  const sieg = regentenfortschritt(flussvater, LEERER_STAND, 'sieg');
  ok(sieg);
  const frueherSieg = laden({ ...LEERER_STAND, ...sieg });
  match(abschnitt(frueherSieg).text, /Lesen Sie.*Am Stauwehr.*Werkstor/);
  equal(protokollNachAnsprache(frueherSieg, flussvater, true), undefined);

  const beutel = Object.fromEntries(flussvater.reinkulturen.map(id => [id, 1]));
  const heilung = regentenfortschritt(flussvater, { ...LEERER_STAND, beutel }, 'reinigen');
  ok(heilung && 'geheilt' in heilung);
  const direktGeheilt = laden({ ...LEERER_STAND, ...heilung });
  deepStrictEqual(direktGeheilt.fragmente, []);
  match(abschnitt(direktGeheilt).text, /Flussvater ansprechen/);
  equal(protokollNachAnsprache(direktGeheilt, flussvater, false), undefined);
  equal(protokollNachAnsprache(direktGeheilt, flussvater, true), FLUSSVATER_PROTOKOLL.id);
  const nachAnsprache = laden({ ...direktGeheilt, fragmente: [FLUSSVATER_PROTOKOLL.id] });
  match(abschnitt(nachAnsprache).text, /Lesen Sie.*Am Stauwehr.*Werkstor/);
});

test('Die Wegangaben passen zu den Regionen, Richtungen und einem freien Pegellatten-Zugang', () => {
  for (const ort of [magd, saal, wirt, werkstor, pegellatte, stauwehr]) equal(ort.region, region.id);
  ok(pegellatte.ort[1] > wirt.ort[1]);
  ok(werkstor.ort[1] > stauwehr.ort[1] && werkstor.ort[0] < stauwehr.ort[0]);

  const datei = new URL('../public/world/oental.json', import.meta.url);
  const welt = entpackeWelt(JSON.parse(readFileSync(datei, 'utf8')).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const [sued, west, nord, ost] = welt.bbox;
  const meter = ([lat, lon]: [number, number]): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter);
  const [xFund, zFund] = meter(pegellatte.ort);
  const pfad = [meter(wirt.ort), [710.3, -658.8], [790.3, -634.8], [894.3, -626.8], [902.3, -634.8]];
  const [xAnkunft, zAnkunft] = pfad[pfad.length - 1];
  ok(Math.hypot(xFund - xAnkunft, zFund - zAnkunft) < 9);
  for (let i = 1; i < pfad.length; i++) {
    const [xa, za] = pfad[i - 1], [xb, zb] = pfad[i];
    const schritte = Math.ceil(Math.hypot(xb - xa, zb - za));
    for (let j = 0; j <= schritte; j++) {
      const t = j / schritte;
      const x: number = xa + t * (xb - xa), z: number = za + t * (zb - za);
      deepStrictEqual(kollision.schiebeRaus(x, z), [x, z]);
      ok(feld.wasserTiefe(x, z) < 0.3);
    }
  }
});

test('Der Wirt zeigt den Nordhangweg, nach der Tafel folgt der Rückweg und die Pegellatte bleibt lesbar', () => {
  const feldscheune = Ort.parse(feldscheuneRoh);
  const schuppen = Ort.parse(schuppenRoh);
  const absetzbecken = Fragment.parse(absetzbeckenRoh);
  const nordprobe = Auftrag.parse(nordprobeRoh);
  equal(nordprobe.geber, wirt.id);
  deepStrictEqual(nordprobe.ziel, { art: 'finde', fragment: absetzbecken.id });
  equal(nordprobe.belohnung['wasserprobe-quell'], 1);
  for (const ort of [feldscheune, schuppen, absetzbecken]) equal(ort.region, region.id);
  ok(schuppen.ort[0] > feldscheune.ort[0] && schuppen.ort[1] > feldscheune.ort[1]);
  ok(absetzbecken.ort[0] > schuppen.ort[0] && absetzbecken.ort[1] < schuppen.ort[1]);
  match(nordprobe.text, /Feldscheune am Waldrand.*Schuppen am Nordufer.*gleich dahinter.*Absetzbecken.*ins Wasser/);

  const angenommen: Spielstand = {
    ...amSaal,
    orte: [...amSaal.orte, wirt.id],
    auftraege: { [kerbe.id]: 'angenommen', [nordprobe.id]: 'angenommen' },
  };
  equal(tauchzeugSpind(schuppen.id, angenommen)?.aktion, undefined);
  const hinweg = abschnitt(laden(angenommen));
  equal(hinweg.titel, 'Vom Wirtshaus zur Pegellatte');
  match(hinweg.text, /Pegellatte.*Feldscheune am Waldrand.*Schuppen am Nordufer.*Tafel lesen/);
  ok(!hinweg.text.includes('09/41'));
  const gelesen = laden({ ...angenommen, fragmente: [absetzbecken.id] });
  equal(beiGeber([nordprobe], wirt.id, gelesen.auftraege, gelesen)[0].lage, 'erfuellt');
  match(abschnitt(gelesen).text, /Absetzbecken.*Schuppen.*Feldscheune.*Wirt.*gegenüber der Saalzufahrt/);
  equal(gelesen.beutel.tauchzeug, undefined);
  equal(gelesen.beutel['wasserprobe-quell'], undefined);
  ok(tauchzeugSpind(schuppen.id, gelesen)?.aktion);
  const mitProbe: Spielstand = {
    ...gelesen, beutel: { 'wasserprobe-quell': 1 },
    auftraege: { ...gelesen.auftraege, [nordprobe.id]: 'abgeholt' },
  };
  equal(abschnitt(laden(mitProbe)).text, kerbe.text);
});

test('Nach frühem Sieg und verpasstem Wirt folgt erst die Rast, dann die fehlende Wasserprobe', () => {
  const nordprobe = Auftrag.parse(nordprobeRoh);
  const sieg = regentenfortschritt(flussvater, LEERER_STAND, 'sieg');
  ok(sieg);
  const amWerk: Spielstand = {
    ...LEERER_STAND, ...sieg, orte: [werkstor.id], fragmente: [stauwehr.id],
    auftraege: { [wehr.id]: 'abgeholt', [imStau.id]: 'abgeholt', [danach.id]: 'angenommen' },
    beutel: { 'saatgut-rein': 1, 'katalysator-v3': 1 },
  };
  match(abschnitt(laden(amWerk)).text, /Rasten können Sie am Pfahl/);
  const wandel = talwandelBeiRast(amWerk);
  ok(wandel);
  const nachRast = laden({ ...amWerk, ...wandel });
  const plan = abschnitt(nachRast);
  equal(plan.titel, 'Was danach wächst');
  match(plan.text, /Wirt gegenüber der Saalzufahrt.*Was der Tresen weiß.*an/);
  ok(!nachRast.orte.includes(wirt.id));
  const frueheTafel = laden({ ...nachRast, fragmente: [...nachRast.fragmente, absetzbeckenRoh.id] });
  match(abschnitt(frueheTafel).text, /Was der Tresen weiß.*an.*Berichten Sie ihm von der Tafel/);
  const [angebot] = beiGeber([nordprobe], wirt.id, frueheTafel.auftraege, frueheTafel);
  equal(angebot.lage, 'offen');
  equal(angebot.fortschritt.erfuellt, true);
  const bereit: Spielstand = {
    ...frueheTafel,
    auftraege: { ...frueheTafel.auftraege, [nordprobe.id]: 'abgeholt' },
    beutel: { ...frueheTafel.beutel, ...nordprobe.belohnung },
  };
  match(abschnitt(laden(bereit)).text, /Reinkulturen einsetzen/);
});

test('Die Karte trennt Auftrag, früheren Fund, ausstehende Abgabe und verfügbare Reinkultur', () => {
  const weg: Spielstand = {
    ...LEERER_STAND,
    fragmente: ['stauwehr', 'saatkammer'],
    auftraege: { [wehr.id]: 'abgeholt', [imStau.id]: 'angenommen', 'was-am-stollen-steht': 'angenommen' },
  };
  equal(abschnitt(LEERER_STAND).proben, undefined);
  const beiWahl = abschnitt(laden(weg)).proben;
  ok(beiWahl);
  deepStrictEqual(beiWahl.map(p => p.hinweis), [
    'Fund melden bei der Magd', 'Tafel am Oberstollen', '„Was der Tresen weiß“ beim Wirt',
  ]);
  const gelesen: Spielstand = { ...weg, fragmente: [...weg.fragmente, 'oberstollen'],
    beutel: { 'saatgut-rein': 1 }, auftraege: { ...weg.auftraege, 'nach-vorher-schmecken': 'abgeholt' } };
  const offen = abschnitt(laden(gelesen)).proben;
  ok(offen);
  equal(offen[0].hinweis, 'im Beutel');
  equal(offen[1].hinweis, 'Abholen beim Wart vom Bruch');
  const bereit = { ...gelesen, beutel: Object.fromEntries(flussvater.reinkulturen.map(id => [id, 1])) };
  const wahl = abschnitt(laden(bereit));
  match(wahl.text, /alle drei Reinkulturen.*Flussvater direkt reinigen/);
  ok(!wahl.text.includes('Fragt die Magd'));
  const voll = wahl.proben;
  equal(voll?.length, flussvater.reinkulturen.length);
  ok(voll?.every(p => p.vorhanden));
  const geheilt = regentenfortschritt(flussvater, bereit, 'reinigen');
  ok(geheilt && 'geheilt' in geheilt);
  const direkt = laden({ ...bereit, ...geheilt });
  equal(abschnitt(direkt).proben, undefined);
  const ziel = imStau.ziel;
  equal(zielText(ziel, werteZiel(ziel, direkt)), 'Regent gereinigt');
  equal(zielText(ziel, werteZiel(ziel, bereit)), 'den Regenten stellen oder reinigen');
  equal(zielText(ziel, werteZiel(ziel, { ...direkt, besiegt: ['regent:flussvater'] })), 'Regent besiegt');
  const spaet = laden({ ...gelesen, talwandel: true, regenten: [flussvater.id], besiegt: ['regent:flussvater'],
    auftraege: { ...gelesen.auftraege, [imStau.id]: 'abgeholt', [danach.id]: 'angenommen' } });
  deepStrictEqual(abschnitt(spaet).proben, offen);
  equal(oentalWegtext('fahlmoos', spaet), undefined);
});
