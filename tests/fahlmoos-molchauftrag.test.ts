import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Kreatur, Oekonomie, Regent, Region, Revierkarte } from '../src/data/schema.js';
import type { Kampfbericht, GegnerAusgang } from '../src/kampf/kampfende.js';
import { lage, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { baueRevierwelt, ladungNachRast, regelnAus, werteRastAus } from '../src/spiel/reviere.js';
import { oeffne } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { entpackeWelt } from '../src/world/osm.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=fahlmoos') });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const region = Region.parse(lies('content/regions/fahlmoos.json'));
const brutmutter = Regent.parse(lies('content/regenten/brutmutter.json'));
const karte = Auftrag.parse(lies('content/auftraege/die-karte-hinter-glas.json'));
const gelege = Auftrag.parse(lies('content/auftraege/ein-gelege-ohne-fahl.json'));
const danach = Auftrag.parse(lies('content/auftraege/was-unter-dem-torf-bruetet.json'));
const welt = entpackeWelt(lies('public/world/fahlmoos.json').welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const linien = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
  .map(n => Kreatur.parse(lies('content/creatures/' + n))).filter(k => region.kreaturen.includes(k.id));
const raster = welt.aufloesung - 1;
const vorkommen = verteileKreaturen(welt, linien,
  (i, j) => [(j / raster - 0.5) * feld.breiteMeter, (i / raster - 0.5) * feld.tiefeMeter],
  (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter);
const befallen = vorkommen.filter(v => v.kreatur === 'myzelmolch'
  && wildZustand(v.id, brutmutter.befall, false) === 'befallen');
const [erster, zweiter] = befallen;
const start: Spielstand = { ...LEERER_STAND, region: region.id };
const angeboten = { [karte.id]: 'abgeholt' } as const;
const angenommen = { ...angeboten, [gelege.id]: 'angenommen' } as const;
const fortschritt = (stand: Spielstand) => werteZiel(gelege.ziel, stand);

// Ein realer Vorkommensschlüssel als Eingabe für den Kampfbericht. Die Probe behauptet
// keine spielbare Molch-Kampfroute. Sie prüft ausschließlich die bestehenden Berichtsfolgen.
function bericht(stand: Spielstand, v: typeof erster, ausgang: GegnerAusgang, ladung: number) {
  const b: Kampfbericht = {
    sieg: false, markenLadung: ladung,
    gegner: [{ id: 'probe-1', art: v.kreatur, kreatur: v.kreatur, mensch: false, platz: 1,
      ausgang, aufgegeben: false, x: v.position[0], z: v.position[2] }],
  };
  return folgenDerBegegnung(stand, b, {
    begegnung: v.id, vorkommen: v.id, region: region.id, zeit: 1,
  }).stand;
}

test('echter Fahlmoos-Bestand enthält verschiedene befallene Molche vor der Regionalheilung', () => {
  ok(befallen.length >= 2);
  ok(erster.id !== zweiter.id);
  equal(wildZustand(erster.id, brutmutter.befall, true), 'rein');
  equal(gelege.belohnung['eiprobe-rein'], 1);
  ok(brutmutter.reinkulturen.includes('eiprobe-rein'));
});

test('früher Kartenfund bleibt wirksam, Molchauftrag wartet auf Abholung der Karte', () => {
  const gelesen = { ...start, fragmente: ['diensthuette-hochrunst'] };
  equal(lage(karte, {}, gelesen), 'offen');
  equal(lage(karte, { [karte.id]: 'angenommen' }, gelesen), 'erfuellt');
  equal(lage(gelege, { [karte.id]: 'angenommen' }, gelesen), 'gesperrt');
  equal(lage(gelege, angeboten, gelesen), 'offen');
  equal(lage(danach, angenommen, gelesen), 'gesperrt');
});

test('moderne Aufnahmen vor und nach Annahme sind keine Reinigung und verschwinden aus dem Spielbestand', () => {
  const vor = { ...start, gefangen: [erster.id] };
  const nach = { ...vor, gefangen: [erster.id, zweiter.id] };
  equal(fortschritt(vor).ist, 0);
  equal(lage(gelege, angenommen, nach), 'angenommen');
  ok(befallen.filter(v => !nach.gefangen.includes(v.id)).every(v => v.id !== erster.id && v.id !== zweiter.id));
});

test('Niederlage ohne Reinigung und die nächste Rast erzeugen keine Tat', () => {
  const verloren = bericht(start, erster, 'steht', 0);
  deepStrictEqual(verloren.gereinigt, []);
  deepStrictEqual(verloren.besiegt, []);
  equal(verloren.marke.ladung, 0);
  const getoetet = bericht(verloren, zweiter, 'getoetet', 0);
  deepStrictEqual(getoetet.besiegt, [zweiter.id]);

  const regionen = readdirSync('content/regions').filter(n => n.endsWith('.json'))
    .map(n => Region.parse(lies('content/regions/' + n)));
  const reviere = readdirSync('content/reviere').filter(n => n.endsWith('.json'))
    .map(n => Revierkarte.parse(lies('content/reviere/' + n)));
  const revierwelt = baueRevierwelt(reviere, regionen);
  const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
  const rastfolge = werteRastAus(revierwelt, getoetet, regeln, { geheilt: false });
  const fassung = markenFassung(getoetet);
  const marke = { ladung: ladungNachRast({ ladung: markenLadung(getoetet), fassung, zuflucht: true, ruhig: false }, regeln) };
  const rast = { ...getoetet, reviere: rastfolge.reviere, marke };
  equal(rast.marke.ladung, fassung);
  deepStrictEqual(rastfolge.aenderungen, []);
  deepStrictEqual(rast.besiegt, [zweiter.id]);
  equal(fortschritt(rast).ist, 0);
});

test('echte Reinigungsberichte zählen auch bei früher Begegnung und Niederlage genau einmal pro Tier', () => {
  const einer = bericht(start, erster, 'gereinigt', 3);
  equal(lage(gelege, angenommen, einer), 'angenommen');
  const wiederholung = bericht(einer, erster, 'gereinigt', 3);
  equal(fortschritt(wiederholung).ist, 1);
  const zwei = bericht(wiederholung, zweiter, 'gereinigt', 2);
  equal(lage(gelege, {}, zwei), 'gesperrt');
  equal(lage(gelege, angeboten, zwei), 'offen');
  equal(lage(gelege, angenommen, zwei), 'erfuellt');
  equal(lage(danach, angenommen, zwei), 'gesperrt');
  equal(lage(danach, { ...angenommen, [gelege.id]: 'abgeholt' }, zwei), 'offen');
});

test('Migration respektiert alte Fänge, neue Aufnahmen fallen nach Neuladen nicht in die Altmigration', () => {
  const v2 = lies('tests/staende/v2-oental-mit-wild.json');
  const alt = oeffne({ ...v2, spiel: { ...v2.spiel, gefangen: [erster.id, erster.id] } }, ergaenzeStand);
  if (alt.art !== 'ok') throw new Error('Altstand unlesbar');
  equal(fortschritt(alt.huelle.spiel).ist, 1);
  const neu = oeffne({ ...alt.huelle, spiel: { ...alt.huelle.spiel, gefangen: [erster.id, zweiter.id] } }, ergaenzeStand);
  if (neu.art !== 'ok') throw new Error('Neuer Stand unlesbar');
  equal(fortschritt(neu.huelle.spiel).ist, 1);
  equal(lage(gelege, angenommen, neu.huelle.spiel), 'angenommen');
});
