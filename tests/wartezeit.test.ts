/** Eine gewählte Stunde kostet genau eine bestätigte Rast. */
import assert from 'node:assert/strict';
import test from 'node:test';
import oekonomie from '../content/oekonomie.json';
import karte from '../content/reviere/oental.json';
import tal from '../content/regions/oental.json';
import alte from '../content/bewohner/dorf-alte.json';
import { Bewohner, Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
import { Tagesgang } from '../src/bewohner/gang.js';
import { abendwegNachWarten, letzterAbendweg } from '../src/bewohner/tageslauf.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { Spieluhr, TAG_SEKUNDEN, warteBis } from '../src/bewohner/uhr.js';
import { ausStand, VOLL } from '../src/kampf/lebensvorrat.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { istNachgewachsen, SAMMELSTELLEN } from '../src/spiel/kraeuter.js';
import { neueRastschreibung, uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { baueRevierwelt, masseAus, regelnAus } from '../src/spiel/reviere.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { flascheninhalt } from '../src/spiel/sudflasche.js';
import { tageslicht } from '../src/world/tageslicht.js';

const region = Region.parse(tal);
const welt = baueRevierwelt([Revierkarte.parse(karte)], [region]);
const regeln = regelnAus(Oekonomie.parse(oekonomie));
const berechneReviere = (s: Spielstand) => reviereBeiRast(welt, regeln, s, region.regent);

test('06 und 18 Uhr sind die jeweils nächste volle Zielstunde', () => {
  assert.equal(warteBis(1.2, 'morgen'), 1.25);
  assert.equal(warteBis(1.4, 'morgen'), 2.25);
  assert.equal(warteBis(1.4, 'abend'), 1.75);
  assert.equal(warteBis(1.9, 'abend'), 2.75);
  assert.equal(warteBis(1.75, 'abend'), 2.75);
  assert.equal(warteBis(1.25, 'morgen'), 2.25);
  assert.equal((warteBis(1.75, 'morgen') - 1.75) * TAG_SEKUNDEN, 720);
  assert.equal(Oekonomie.safeParse({ ...oekonomie, wartestunde: { morgen: 14, abend: 24 } }).success, false);
});

test('Abendweg in Metern mit 1 m/s, Rückweg und Aufenthalt am Tresen', () => {
  const vor = abendwegNachWarten({ von: .5, bis: .75 }, 0, 100, 1);
  assert.ok(Math.abs(vor - .01 * TAG_SEKUNDEN) < 1e-8);
  const zurueck = abendwegNachWarten({ von: .75, bis: 1.25 }, vor, 100, 1);
  assert.ok(Math.abs(zurueck - (100 - .05 * TAG_SEKUNDEN)) < 1e-8);
  assert.equal(letzterAbendweg(.26), null);
  assert.equal(abendwegNachWarten(letzterAbendweg(.75)!, 0, 100, 1), vor);
  assert.equal(abendwegNachWarten(letzterAbendweg(1.25)!, 0, 100, 1), zurueck);
});

test('Eine Positionsschreibung trägt die Uhr auch vor der ersten Wartezeit weiter', async () => {
  const anfang = { ...LEERER_STAND, bewohner: { uhr: .3, je: { 'dorf-alte': NEUES_GEDAECHTNIS } } };
  for (const an of [false, true]) {
    let gespeichert: Spielstand = anfang;
    const schreibe = neueRastschreibung(async s => { gespeichert = s; return true; }, an);
    await schreibe(anfang);
    await schreibe({ ...anfang, bewohner: { uhr: .6, je: {} } }, { nurPosition: true });
    assert.equal(gespeichert.bewohner?.uhr, an ? .6 : .3);
    assert.deepEqual(gespeichert.bewohner?.je, anfang.bewohner.je);
  }
});

test('Abbruch, erneutes Warten und Autosave kosten keine zweite Rast und keine zweite Ernte', async () => {
  const uhr = new Spieluhr(1.9);
  const anfang: Spielstand = {
    ...LEERER_STAND, leben: .2, bewohner: { uhr: uhr.stand, je: { 'dorf-alte': NEUES_GEDAECHTNIS } },
    flasche: { rast: 0, getrunken: 2, schlucke: 0, staerke: 0 }, gepflueckt: { fichte: 0 },
  };
  const erholung = { letzteZuflucht: 'saal', team: [], leben: VOLL, marke: anfang.marke };
  let scheitert = true, aktuell = anfang;
  const schreibe = neueRastschreibung(async s => {
    if (scheitert) return false;
    const gelesen = oeffne(verpacke(s), ergaenzeStand);
    assert.ok(gelesen.art === 'ok');
    aktuell = gelesen.huelle.spiel;
    return true;
  }, true);
  const bestaetigt: Spielstand[] = [];
  const optionen = {
    rast: true, wartenBis: 'morgen', erholung, berechneReviere,
    beiErfolg: (s: Spielstand) => { bestaetigt.push(s); uhr.stelle(s.bewohner!.uhr); },
  } as const;
  await schreibe(anfang, optionen);
  assert.equal(uhr.stand, 1.9);
  assert.equal(aktuell.leben, .2);
  assert.equal(aktuell.reviere.rasten, 0);
  assert.equal(flascheninhalt(aktuell).schlucke, flascheninhalt(anfang).hoechstens - 2);

  scheitert = false;
  await Promise.all([
    schreibe(anfang, optionen),
    schreibe({ ...anfang, position: [1, 2] }, { nurPosition: true }),
    schreibe({ ...anfang, position: [3, 4] }),
  ]);
  assert.equal(bestaetigt.length, 1);
  assert.equal(uhr.stand, 2.25);
  assert.deepEqual(aktuell.position, [3, 4]);
  assert.equal(aktuell.bewohner?.uhr, uhr.stand);
  assert.deepEqual(aktuell.bewohner?.je, anfang.bewohner?.je);
  assert.equal(uebernimmRastErholung(anfang, anfang, bestaetigt[0], true).bewohner?.uhr, uhr.stand);
  assert.equal(aktuell.reviere.rasten, 1);
  assert.equal(ausStand(aktuell.leben), VOLL);
  assert.equal(flascheninhalt(aktuell).schlucke, flascheninhalt(anfang).hoechstens);
  assert.deepEqual(aktuell.beutel, anfang.beutel);
  assert.equal(istNachgewachsen({ id: 'fichte' }, aktuell), false);

  const { breite, tiefe } = masseAus(region.bbox);
  const [s, w, n, o] = region.bbox;
  const gang = new Tagesgang(Bewohner.parse(alte), uhr,
    ([lat, lon]) => [breite * (lon - w) / (o - w), tiefe * (n - lat) / (n - s)],
    () => ({ welt: aktuell, tag: uhr.stand, jetztMs: 0, auftrag: () => 'offen',
      gedaechtnis: NEUES_GEDAECHTNIS, waffe: false, tut: 'stehen' }));
  const wetter = () => tageslicht(uhr.tageszeit, Math.floor(uhr.stand), a => a);
  const morgens = wetter();
  assert.match(gang.jetzt(0).platz, /^zaun/);
  await schreibe(aktuell, { ...optionen, wartenBis: 'abend' });
  assert.equal(aktuell.reviere.rasten, 2);
  assert.equal(istNachgewachsen({ id: 'fichte' }, aktuell), SAMMELSTELLEN.nachRasten <= 2);
  assert.equal(uhr.stand, 2.75);
  assert.equal(gang.jetzt(0).platz, 'tresen');
  assert.notEqual(wetter().nebelFern, morgens.nebelFern);
  assert.notDeepEqual(wetter().sonnenstand, morgens.sonnenstand);
});
