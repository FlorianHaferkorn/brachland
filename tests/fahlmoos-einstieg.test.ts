import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Fragment, Ort, Regent, Region } from '../src/data/schema.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { beiGeber, type Auftragsstand } from '../src/spiel/auftraege.js';
import { fahlmoosAnkunftshinweis } from '../src/spiel/fahlmoos-einstieg.js';
import { regentenfortschritt, regentenlage } from '../src/spiel/heilung.js';
import { ankunft } from '../src/spiel/region.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import torfstadelRoh from '../content/orte/torfstadel.json';
import hinterauerRoh from '../content/orte/torfhuette-stecherin.json';
import karteRoh from '../content/auftraege/die-karte-hinter-glas.json';
import gelegeRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import brutRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import hochrunstRoh from '../content/fragmente/diensthuette-hochrunst.json';
import brutmutterRoh from '../content/regenten/brutmutter.json';
import fahlmoosRoh from '../content/regions/fahlmoos.json';

const torfstadel = Ort.parse(torfstadelRoh);
const hinterauer = Ort.parse(hinterauerRoh);
const hochrunst = Fragment.parse(hochrunstRoh);
const brutmutter = Regent.parse(brutmutterRoh);
const fahlmoos = Region.parse(fahlmoosRoh);
const karte = Auftrag.parse(karteRoh);
const gelege = Auftrag.parse(gelegeRoh);
const brut = Auftrag.parse(brutRoh);

test('Die bestätigte Südanreise zu den unbekannten Orten nennt einen realen Rastort', () => {
  const von = fahlmoos.nachbarn.find(nachbar => nachbar.seite === 'sued')?.region;
  assert.equal(von, 'oental');
  assert.equal(torfstadel.art, 'zuflucht');
  const hinweis = fahlmoosAnkunftshinweis(von, fahlmoos.id, ['terrasse-saal']);
  assert.ok(hinweis);
  assert.ok(hinweis.includes(torfstadel.name));
  assert.match(hinweis, /Straße.*nach Westen.*Wirtschaftsweg nach Norden.*Gabel.*den nördlichen Ast.*Nordwesten.*rasten/);
  assert.equal(fahlmoosAnkunftshinweis(fahlmoos.id, von, []), undefined);
  assert.equal(fahlmoosAnkunftshinweis(fahlmoos.id, fahlmoos.id, []), undefined);
  assert.equal(fahlmoosAnkunftshinweis('nebelmark', fahlmoos.id, []), undefined);
  for (const ort of [torfstadel, hinterauer]) {
    assert.equal(fahlmoosAnkunftshinweis(von, ort.region, [ort.id]), undefined);
  }
});

test('Die Rast ist vom kartierten Weg erreichbar und nennt die Torfstecherin', () => {
  assert.match(torfstadel.text, /Norden.*rechts.*Torfhütte am Wirtschaftsweg.*Hinterauer/);
  assert.ok(hinterauer.ort[0] > torfstadel.ort[0] && hinterauer.ort[1] > torfstadel.ort[1]);
  const datei = new URL('../public/world/fahlmoos.json', import.meta.url);
  const welt = entpackeWelt(JSON.parse(readFileSync(datei, 'utf8')).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, fahlmoos.nahhoehen);
  const [sued, west, nord, ost] = welt.bbox;
  const meter = ([lat, lon]: [number, number]): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter);
  const [xStart, zStart] = ankunft(fahlmoos, 'oental', feld.breiteMeter, feld.tiefeMeter);
  const strasse = welt.wege.filter(weg => weg.art === 'unclassified')
    .flatMap(weg => weg.punkte.map(meter))
    .find(([x, z]) => Math.hypot(x + 188.1, z - 1767.3) < 1);
  assert.ok(strasse && strasse[0] < xStart && strasse[1] < zStart);
  for (let schritt = 0; schritt <= 300; schritt++) {
    const t = schritt / 300;
    const x: number = xStart + t * (strasse[0] - xStart);
    const z: number = zStart + t * (strasse[1] - zStart);
    assert.deepEqual(kollision.schiebeRaus(x, z), [x, z]);
    assert.ok(feld.wasserTiefe(x, z) < 0.5, 'Der erste Querweg bleibt flach genug zum Waten');
  }

  const [xStadel, zStadel] = meter(torfstadel.ort);
  assert.deepEqual(kollision.schiebeRaus(xStadel, zStadel), [xStadel, zStadel]);
  assert.ok(feld.wasserTiefe(xStadel, zStadel) < 0.1);
  assert.ok(torfstadel.aufwachen);
  const [xBisher, zBisher] = meter([47.78188, 12.0463]);
  assert.ok(Math.hypot(xStadel + torfstadel.aufwachen[0] - xBisher,
    zStadel + torfstadel.aufwachen[1] - (zBisher + 8)) < 0.01,
  'Der Aufwachpunkt früherer Stände bleibt erhalten');
  assert.equal(Math.atan2(...torfstadel.aufwachen), 0);
  const wegpunkt = welt.wege.filter(weg => weg.art === 'path' || weg.art === 'track')
    .flatMap(weg => weg.punkte.map(meter))
    .find(([x, z]) => {
      if (Math.hypot(x - xStadel, z - zStadel) >= 7 || feld.wasserTiefe(x, z) >= 0.1) return false;
      const [freiX, freiZ] = kollision.schiebeRaus(x, z);
      return Math.hypot(freiX - x, freiZ - z) < 0.01;
    });
  assert.ok(wegpunkt, 'Ein zugänglicher Wegpunkt bleibt innerhalb der Ortsreichweite');
});

test('Hinterauer schickt zum Aushang und erkennt ein früher gelesenes Fragment nach dem Annehmen an', () => {
  assert.equal(karte.geber, hinterauer.id);
  assert.deepEqual(karte.ziel, { art: 'finde', fragment: hochrunst.id });
  assert.match(karte.text, /offenen Türflügel.*Lesen Sie.*Norden.*links hinüber zur Diensthütte Hochrunst/);
  assert.equal(hochrunst.leseabstandAmBauwerk, 1.75);
  const alle = [karte, gelege, brut];
  const anzeigen = (staende: Record<string, Auftragsstand>, fragmente: string[]) =>
    beiGeber(alle, hinterauer.id, staende, { ...LEERER_STAND, fragmente })
      .map(eintrag => [eintrag.auftrag.id, eintrag.lage]);
  assert.deepEqual(anzeigen({}, [hochrunst.id]), [[karte.id, 'offen']]);
  assert.deepEqual(anzeigen({ [karte.id]: 'angenommen' }, []), [[karte.id, 'angenommen']]);
  assert.deepEqual(anzeigen({ [karte.id]: 'angenommen' }, [hochrunst.id]), [[karte.id, 'erfuellt']]);
  assert.deepEqual(anzeigen({ [karte.id]: 'abgeholt' }, [hochrunst.id]), [[gelege.id, 'offen']]);
});

test('Ein früher Sieg liegt vor, während gegebene Kulturen weiter einzeln abgeholt werden', () => {
  assert.deepEqual(brut.ziel, { art: 'regent', regent: brutmutter.id });
  assert.match(brut.text, /Brutmutter.*Westen.*Gräben.*Süden.*Moor.*mit ihr fertig sind, kommen Sie wieder zu mir/);
  assert.deepEqual(brut.belohnung, { torfkern: 1 });
  assert.deepEqual([...brutmutter.reinkulturen].sort(),
    [...Object.keys(karte.belohnung), ...Object.keys(gelege.belohnung), ...Object.keys(brut.belohnung)].sort());
  const sieg = regentenfortschritt(brutmutter, LEERER_STAND, 'sieg');
  assert.ok(sieg);
  const nachSieg = { ...LEERER_STAND, ...sieg };
  assert.equal(regentenlage(brutmutter, nachSieg), 'unvollstaendig');

  // Auftragslogik mit vorbereiteten Spielständen. Der Kampfanschluss der Molche ist eine eigene Aufgabe.
  const molche = ['myzelmolch:10:20', 'myzelmolch:10:21'];
  const zeigen = (staende: Record<string, Auftragsstand>, gereinigt: string[] = []) =>
    beiGeber([karte, gelege, brut], hinterauer.id, staende, { ...nachSieg, gefangen: molche, gereinigt })
      .map(eintrag => [eintrag.auftrag.id, eintrag.lage]);
  assert.deepEqual(zeigen({}), [[karte.id, 'offen']]);
  assert.deepEqual(zeigen({ [karte.id]: 'abgeholt', [gelege.id]: 'angenommen' }), [[gelege.id, 'angenommen']]);
  const gelegeAktiv = { [karte.id]: 'abgeholt', [gelege.id]: 'angenommen' } as const;
  assert.deepEqual(zeigen(gelegeAktiv, molche.slice(0, 1)), [[gelege.id, 'angenommen']]);
  assert.deepEqual(zeigen(gelegeAktiv, molche), [[gelege.id, 'erfuellt']]);
  const abgeholt: Record<string, Auftragsstand> = { [karte.id]: 'abgeholt', [gelege.id]: 'abgeholt' };
  assert.deepEqual(zeigen(abgeholt, molche), [[brut.id, 'offen']]);
  assert.deepEqual(zeigen({ ...abgeholt, [brut.id]: 'angenommen' }, molche), [[brut.id, 'erfuellt']]);
});
