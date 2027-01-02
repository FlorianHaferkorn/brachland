/** D801: Welche Enden offenstehen — Regel, echte Daten und beide Wege durch beide Regionen. */
import './alteregel.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Enden, Regent, Region, Revierkarte } from '../src/data/schema.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { holeAb, lage, nimmAn } from '../src/spiel/auftraege.js';
import { auftragstatenAus } from '../src/spiel/auftragstaten.js';
import { MARIONETTE } from '../src/spiel/befall.js';
import { endenAktiv, endenImAschefeld, endenlage, entscheidungReif, noetigeFaeden } from '../src/spiel/enden.js';
import { regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { baueRevierwelt, unberuehrtAnteilVon, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import type { Weltstand } from '../src/spiel/wanderfiguren.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import { AUFTRAEGE, ladeBestand } from '../tools/durchspielen.js';

const enden = Enden.parse(JSON.parse(readFileSync('content/enden.json', 'utf8')));
const beide = ['flussvater', 'brutmutter'];
const stand = (zusatz: Partial<Weltstand>): Weltstand =>
  ({ fragmente: [], regenten: beide, geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], ...zusatz });
const offen = (w: Weltstand, anteil?: (r: string) => number) =>
  endenlage(enden, w, anteil).filter(l => l.offen).map(l => l.ende.id).sort();
const abgeholt = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 'abgeholt']));

test('Vorgabe aus, Schalter öffnet und schließt', () => {
  assert.equal(enden.aktiv, false, 'A-59 ist offen');
  assert(!endenAktiv(enden, '') && endenAktiv(enden, '?enden=1') && !endenAktiv({ aktiv: true }, '?enden=0'));
});

test('Schwelle: zwei von zwei, drei von fünf, nie null', () => {
  assert.equal(noetigeFaeden(enden, 2), 2);
  assert.equal(noetigeFaeden(enden, 5), 3);
  assert.equal(noetigeFaeden({ mindestAnteil: .01 }, 5), 1);
});

test('Vor beiden Regenten ist nichts zu entscheiden', () => {
  const w = stand({ regenten: ['flussvater'], auftraege: abgeholt('die-letzte-kerbe', 'der-graben-zieht-nicht') });
  assert(!entscheidungReif(enden, w));
  assert.deepEqual(offen(w), []);
});

test('Besiegen ohne Heilung: Zurückdrehen und Übernehmen', () =>
  assert.deepEqual(offen(stand({ besiegt: beide.map(r => 'regent:' + r) })), ['uebernehmen', 'zurueckdrehen']));

test('Heilen mit wenigen Eingriffen: Vollenden', () =>
  assert.deepEqual(offen(stand({ geheilt: beide })), ['vollenden']));

test('Gemischt geheilt und besiegt: ohne Zweitweg steht kein Ende offen', () =>
  assert.deepEqual(offen(stand({ geheilt: ['flussvater'] })), []));

test('Zu viele Eingriffe verschließen Vollenden, je Region gemessen', () => {
  const viele = Array.from({ length: 41 }, (_, i) => 'spuerfuchs:1:' + i);
  assert.deepEqual(offen(stand({ geheilt: beide, besiegt: viele })), []);
  assert.deepEqual(offen(stand({ geheilt: beide }), r => r === 'oental' ? .4 : 1), []);
  assert.deepEqual(offen(stand({ geheilt: beide }), () => .5), ['vollenden']);
});

const zurueck = { auftraege: abgeholt('die-letzte-kerbe', 'der-graben-zieht-nicht') };
const schlimmstens = Array.from({ length: 200 }, (_, i) => 'spuerfuchs:1:' + i);
const heilungen = [[], beide, ['flussvater'], ['brutmutter']];

test('Zurückdrehen bleibt nach jeder früheren Tat erreichbar', () => {
  for (const geheilt of heilungen)
    assert(offen(stand({ geheilt, besiegt: schlimmstens, ...zurueck }), () => 0).includes('zurueckdrehen'));
});

test('Verlorenes Vertrauen der Mönche lässt sich nach der Heilung ersetzen', () => {
  const taten = { auftraege: abgeholt('was-schon-geschluepft-ist'), fragmente: ['jagdhuette'], besiegt: schlimmstens };
  assert(offen(stand({ geheilt: beide, ...taten }), () => 0).includes('vollenden'));
  assert(!offen(stand({ geheilt: ['flussvater'], ...taten }), () => 0).includes('vollenden'));
});

test('A-27 (5): Vollenden und Übernehmen halten in keiner Region zugleich', () => {
  const alles = { fragmente: ['jagdhuette', 'opferstock', 'leere-schalen'],
    auftraege: abgeholt('die-letzte-kerbe', 'was-im-heft-steht', 'der-graben-zieht-nicht', 'was-schon-geschluepft-ist', 'die-zweite-anlage') };
  for (const geheilt of heilungen) {
    const lagen = endenlage(enden, stand({ geheilt, ...alles }));
    for (const region of ['oental', 'fahlmoos']) {
      const haelt = lagen.filter(l => l.faeden.find(f => f.region === region)!.haelt).map(l => l.ende.id);
      assert.equal(haelt.length, 2);
      assert(haelt.includes('zurueckdrehen'));
    }
  }
});

const umgezogen = endenImAschefeld(enden), drei = [...beide, 'werksleib'];
const offenDrei = (z: Partial<Weltstand>) => endenlage(umgezogen, stand({ regenten: drei, ...z }), () => 1).filter(l => l.offen).map(l => l.ende.id).sort();
const lies = (pfad: string) => JSON.parse(readFileSync(`content/${pfad}.json`, 'utf8'));
const regenten = drei.map(id => Regent.parse(lies(`regenten/${id}`)));
const proben = (r: Regent) => Object.fromEntries(r.reinkulturen.map(id => [id, 1]));

test('ADR-0023: Mit dem Aschefeld zieht die Entscheidung um, ohne den Block nicht', () => {
  assert.equal(enden.ort.id, 'steigrohr');
  assert.equal(umgezogen.ort.id, 'schreibstelle');
  assert.equal(enden.ort.region, 'fahlmoos');
  assert.equal(umgezogen.ort.region, 'aschefeld');
  assert(entscheidungReif(enden, stand({})) && !entscheidungReif(umgezogen, stand({})), 'erst der Werksleib');
  assert(entscheidungReif(umgezogen, stand({ regenten: drei })));
  assert.deepEqual(umgezogen.enden.map(e => e.faeden.length), [3, 3, 3]);
  assert.equal(noetigeFaeden(umgezogen, 3), 2);
  assert.equal(endenImAschefeld({ ...enden, aschefeld: undefined }).ort.region, 'fahlmoos');
});

test('ADR-0023: Zwei von drei entscheiden, gemischt gespielt steht immer etwas offen', () => {
  for (let maske = 0; maske < 8; maske++) {
    const geheilt = drei.filter((_, i) => maske & 1 << i);
    assert.deepEqual(offenDrei({ geheilt }), geheilt.length >= 2 ? ['vollenden'] : ['uebernehmen', 'zurueckdrehen'], geheilt.join());
    // Dieselbe Auswahl auch über die drei echten Abschlüsse ohne Nebenbossbeute.
    let s = structuredClone(LEERER_STAND);
    for (const r of regenten) {
      const rein = geheilt.includes(r.id);
      if (rein) s.beutel = proben(r);
      const folge = regentenfortschritt(r, s, rein ? 'reinigen' : 'sieg');
      assert(folge);
      s = { ...s, ...folge };
      assert.equal(s.besiegt.includes('regent:' + r.id), !rein);
      if (rein) assert.deepEqual(s.beutel, {});
    }
    assert.deepEqual(s.regenten, drei);
    assert.deepEqual(s.geheilt, geheilt);
    assert.deepEqual(offenDrei(s), offenDrei({ geheilt }));
  }
});

test('Alle drei nach dem Sieg geheilt, Vertrauen verloren, zwei Enklavenaufträge nachgeholt', async () => {
  const bestand = await ladeBestand();
  const regionen = regenten.map(r => r.region);
  const welt = baueRevierwelt(
    regionen.map(r => Revierkarte.parse(lies(`reviere/${r}`))),
    regionen.map(r => Region.parse(lies(`regions/${r}`))));
  let s: Spielstand = structuredClone(LEERER_STAND);
  const anteil = (region: string) => unberuehrtAnteilVon(welt, { ...s, region });
  const auswahl = () => endenlage(umgezogen, s, anteil).filter(l => l.offen).map(l => l.ende.id);

  for (const r of regenten) {
    const region = r.region, besucht = new Set<string>();
    s.region = region;
    // Pro Revier ein befallener Echtzeitgegner bis knapp unter die Vertrauensschwelle.
    for (const t of bestand[region]) {
      if (t.id === MARIONETTE.id || wildZustand(vorkommenSaatId(t.id), r.befall, false) !== 'befallen' ||
          !wildbegegnungsArt(t.kreatur, region, true, false, false)) continue;
      const revier = welt.revierAn(region, t.x, t.z);
      if (!revier || besucht.has(revier.id)) continue;
      besucht.add(revier.id);
      s = vermerkeBegegnung(s, { art: 'getoetet', gegnerId: t.id,
        region, x: t.x, z: t.z, zeit: s.begegnungen.length + 1 });
      s.besiegt = [...s.besiegt, t.id];
      if (anteil(region) < .5) break;
    }
    const sieg = regentenfortschritt(r, s, 'sieg');
    assert(sieg);
    s = { ...s, ...sieg, beutel: proben(r) };
    const heilung = regentenfortschritt(r, s, 'umschreiben');
    assert(heilung);
    s = { ...s, ...heilung };
  }
  assert.deepEqual(regionen.map(anteil), [6 / 13, 0, 3 / 8]);
  assert(entscheidungReif(umgezogen, s));
  assert.deepEqual(auswahl(), []);
  const zustimmung = (w: Weltstand, vertrauen: number) =>
    endenlage(umgezogen, w, () => vertrauen).filter(l => l.offen).map(l => l.ende.id);
  assert.deepEqual(zustimmung(s, .5), ['vollenden']);
  assert.deepEqual(zustimmung(s, .4), []);
  assert.deepEqual(zustimmung({ ...s, fragmente: ['jagdhuette'], auftraege: abgeholt('die-elfte-zeile') }, .4), ['vollenden']);
  for (const [id, fund] of [['der-graben-zieht-nicht', 'schoepfwerk'], ['kies-ohne-rechnung', 'wiegezettel']]) {
    const a = AUFTRAEGE.find(x => x.id === id)!;
    s.region = a.region;
    const zustand = () => lage(a, s.auftraege, auftragstatenAus(a.region, s));
    assert.deepEqual(a.ziel, { art: 'finde', fragment: fund });
    assert.equal(zustand(), 'offen');
    s = { ...s, ...nimmAn(s, id) };
    assert.equal(zustand(), 'angenommen');
    s.fragmente = [...s.fragmente, fund];
    assert.equal(zustand(), 'erfuellt');
    s = { ...s, ...holeAb(s, a) };
    assert.equal(zustand(), 'abgeholt');
    assert.deepEqual(auswahl(), id === 'kies-ohne-rechnung' ? ['zurueckdrehen'] : []);
  }
});
