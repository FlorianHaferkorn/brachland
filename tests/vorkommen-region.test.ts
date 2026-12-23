import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { Auftrag, Kreatur, Region, Regent } from '../src/data/schema.js';
import { entpackeWelt } from '../src/world/osm.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=fahlmoos') });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen, rueckkehrVorkommen } = await import('../src/world/vorkommen.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const linien = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
  .map(n => Kreatur.parse(lies('content/creatures/' + n)));

const regionen = ['oental', 'fahlmoos'] as const;
function population(regionId: typeof regionen[number]) {
  const region = Region.parse(lies(`content/regions/${regionId}.json`));
  const regent = Regent.parse(lies(`content/regenten/${region.regent}.json`));
  const welt = entpackeWelt(lies(`public/world/${regionId}.json`).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const n = welt.aufloesung - 1;
  const hoeheAn = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const wild = verteileKreaturen(welt, linien.filter(k => region.kreaturen.includes(k.id)),
    (i, j) => [(j / n - 0.5) * feld.breiteMeter, (i / n - 0.5) * feld.tiefeMeter],
    hoeheAn, feld.breiteMeter, feld.tiefeMeter);
  const [sued, west, nord, ost] = welt.bbox;
  const [lat, lon] = regent.ort;
  const ort: [number, number] = [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const rueckkehr = rueckkehrVorkommen(regent.nachHeilung, ort, id => linien.find(k => k.id === id)?.stufen.length ?? 1, hoeheAn);
  return { regent, wild, rueckkehr };
}

const {
  regionaleVorkommen, regionaleVorkommenId, vorkommenSaatId, vorkommenRegion,
  lokaleVorkommenVermerke, trenneHistorischeVorkommen,
} = await import('../src/world/vorkommen-id.js');
const { reinigungsreserve } = await import('../src/world/reinigungsreserve.js');
const { wildZustand } = await import('../src/spiel/heilung.js');
const { werteZiel } = await import('../src/spiel/auftraege.js');
const { oeffne, verpacke } = await import('../src/spiel/speicherformat.js');
const { ergaenzeStand, LEERER_STAND } = await import('../src/spiel/spielstand.js');

const oental = population('oental'), fahlmoos = population('fahlmoos');
const altId = 'myzelmolch:306:255';
const imTal = regionaleVorkommenId(altId, 'oental');
const imMoor = regionaleVorkommenId(altId, 'fahlmoos');
const altSpuren = { ...LEERER_STAND, region: 'fahlmoos' };
const bericht = (region: string, art: 'gereinigt' | 'getoetet' | 'umgangen', gegnerId = altId) =>
  ({ region, art, gegnerId, zeit: 1, x: 0, z: 0 });
const auftragsziel = Auftrag.parse(lies('content/auftraege/ein-gelege-ohne-fahl.json')).ziel;
const oeffneMitSpuren = (roh: unknown) => oeffne(roh, ergaenzeStand);

const MIT_ASCHEFELD = Object.entries(lies('content/vorkommen-kollisionen.json') as Record<string, string[]>)
  .filter(([, regionen]) => regionen.includes('aschefeld')).map(([id]) => id);

test('sämtliche realen Kollisionen aus Wild- und Rückkehrbestand sind getrennt und behalten Position, Stufe und Saat', () => {
  const altA = [...oental.wild, ...oental.rueckkehr], altB = [...fahlmoos.wild, ...fahlmoos.rueckkehr];
  const kennungenA = new Set(altA.map(v => v.id));
  const kollidierend = altB.filter(v => kennungenA.has(v.id)).map(v => v.id).sort();
  deepStrictEqual(kollidierend, ['moderotter:heil:0', 'moderotter:heil:1', altId]);
  const neuA = regionaleVorkommen(altA, 'oental'), neuB = regionaleVorkommen(altB, 'fahlmoos');
  const neuKennungen = [...neuA, ...neuB].map(v => v.id);
  equal(new Set(neuKennungen).size, neuKennungen.length);
  for (const [alt, neu, heimisch] of [[altA, neuA, 'oental'], [altB, neuB, 'fahlmoos']] as const) {
    neu.forEach((v, i) => {
      const ursprung = alt[i];
      deepStrictEqual({ ...v, id: vorkommenSaatId(v.id) }, ursprung);
      // Seit D886 auch Kennungen, die es im Aschefeld noch einmal gibt.
      const getrennt = kollidierend.includes(ursprung.id) || MIT_ASCHEFELD.includes(ursprung.id);
      equal(vorkommenRegion(v.id), getrennt ? heimisch : undefined);
      if (!getrennt) equal(v, ursprung);
    });
  }
});

test('Altbericht hat Vorrang vor gespeicherter Position und bleibt nach Wiederladen genau eine Reinigung', () => {
  const roh = { ...altSpuren, gereinigt: [altId, altId], begegnungen: [bericht('oental', 'gereinigt')] };
  const getrennt = trenneHistorischeVorkommen(roh);
  deepStrictEqual(roh.gereinigt, [altId, altId]);
  deepStrictEqual(getrennt.gereinigt, [imTal]);
  equal(getrennt.begegnungen[0].gegnerId, imTal);
  equal(lokaleVorkommenVermerke(getrennt.gereinigt, 'fahlmoos').has(imMoor), false);
  equal(werteZiel(auftragsziel, { ...roh, ...getrennt }).ist, 1);
  const geladen = oeffneMitSpuren(JSON.parse(JSON.stringify(verpacke(roh))));
  if (geladen.art !== 'ok') throw new Error('Historischer Spielstand nicht lesbar');
  deepStrictEqual(geladen.huelle.spiel, { ...roh, ...getrennt });
  const neu = oeffneMitSpuren(JSON.parse(JSON.stringify(verpacke(geladen.huelle.spiel))));
  if (neu.art !== 'ok') throw new Error('Regionaler Spielstand nicht lesbar');
  deepStrictEqual(neu.huelle.spiel, geladen.huelle.spiel);
});

test('V1-Altfang ohne Regionalbeleg behält den migrierten Auftragspunkt und die alte Sichtbarkeit', () => {
  const { gereinigt, begegnungen, marke, reviere, ...v1 } = altSpuren;
  const geladen = oeffneMitSpuren({ ...v1, version: 1, gefangen: [altId] });
  if (geladen.art !== 'ok') throw new Error('V1-Spielstand nicht lesbar');
  equal(geladen.vonVersion, 1);
  deepStrictEqual(geladen.huelle.spiel.gefangen, [altId]);
  deepStrictEqual(geladen.huelle.spiel.gereinigt, [altId]);
  equal(werteZiel(auftragsziel, geladen.huelle.spiel).ist, 1);
  for (const [region, id] of [['oental', imTal], ['fahlmoos', imMoor]]) {
    equal(lokaleVorkommenVermerke(geladen.huelle.spiel.gefangen, region).has(id), true);
  }
  equal(oeffneMitSpuren({ ...v1, version: 1, gefangen: {} }).art, 'kaputt');
});

test('Altfang und zweifelhafte Berichte werden nicht einer Region zugeschlagen', () => {
  const a = trenneHistorischeVorkommen({
    ...altSpuren, gefangen: [altId], gereinigt: [altId], besiegt: [altId, 'regent:flussvater'],
    begegnungen: [bericht('oental', 'umgangen'), bericht('oental', 'gereinigt'), bericht('fahlmoos', 'gereinigt')],
  });
  deepStrictEqual(a.gefangen, [altId]);
  deepStrictEqual(a.gereinigt, [altId]);
  deepStrictEqual(a.besiegt, [altId, 'regent:flussvater']);
  equal(lokaleVorkommenVermerke(a.gefangen, 'fahlmoos').has(imMoor), true);
  equal(lokaleVorkommenVermerke(a.gefangen, 'oental').has(imTal), true);
  deepStrictEqual(trenneHistorischeVorkommen(a), a);
});

test('Mischstand zählt dieselbe Tat einmal und kann zwei separat belegte Tiere unterscheiden', () => {
  const duplikat = trenneHistorischeVorkommen({
    ...altSpuren, gereinigt: [altId, imTal], begegnungen: [bericht('oental', 'gereinigt')],
  });
  deepStrictEqual(duplikat.gereinigt, [imTal]);
  const zwei = trenneHistorischeVorkommen({ ...altSpuren, gereinigt: [altId, imMoor],
    begegnungen: [bericht('oental', 'gereinigt'), bericht('fahlmoos', 'gereinigt', imMoor)] });
  deepStrictEqual(zwei.gereinigt, [imTal, imMoor]);
  equal(werteZiel(auftragsziel, { ...altSpuren, ...zwei }).ist, 2);
});

test('ein regional belegter Tod entfernt nur das betroffene Wildvorkommen', () => {
  const getrennt = trenneHistorischeVorkommen({
    ...altSpuren, besiegt: [altId], begegnungen: [bericht('fahlmoos', 'getoetet')],
  });
  deepStrictEqual(getrennt.besiegt, [imMoor]);
  equal(lokaleVorkommenVermerke(getrennt.besiegt, 'oental').has(imTal), false);
});

test('Molchreserve unterscheidet Verbrauch, geprüfte Unerreichbarkeit, offene Wege und Abschluss', () => {
  const vorkommen = regionaleVorkommen(fahlmoos.wild, 'fahlmoos');
  const befallen = (saatId: string) => wildZustand(saatId, fahlmoos.regent.befall, false) === 'befallen';
  const kandidaten = vorkommen.filter(v => v.kreatur === 'myzelmolch' && befallen(vorkommenSaatId(v.id)));
  equal(kandidaten.length, 64);
  const [a, b] = kandidaten;
  const pruefe = (stand: typeof altSpuren, weglage: 'gesperrt' | 'ungeprueft' | 'erreichbar') =>
    reinigungsreserve(vorkommen, 'myzelmolch', werteZiel(auftragsziel, stand), stand, 'fahlmoos', befallen, () => weglage);
  const knapp = { ...altSpuren, besiegt: kandidaten.slice(1).map(v => v.id) };
  deepStrictEqual(pruefe(knapp, 'erreichbar'), { fehlt: 2, erreichbar: [a.id], ungeprueft: [], sackgasse: true });
  const zweiOffen = { ...altSpuren, gefangen: kandidaten.slice(2).map(v => v.id) };
  deepStrictEqual(pruefe(zweiOffen, 'ungeprueft'), { fehlt: 2, erreichbar: [], ungeprueft: [a.id, b.id], sackgasse: false });
  equal(pruefe(zweiOffen, 'gesperrt').sackgasse, true);
  const fehlzugeordnet = {
    ...altSpuren,
    besiegt: [altId, ...kandidaten.filter(v => v.id !== a.id && v.id !== imMoor).map(v => v.id)],
    begegnungen: [bericht('oental', 'getoetet')],
  };
  equal(pruefe(fehlzugeordnet, 'erreichbar').sackgasse, true);
  const zugeordnet = pruefe({ ...fehlzugeordnet, ...trenneHistorischeVorkommen(fehlzugeordnet) }, 'erreichbar');
  deepStrictEqual(zugeordnet.erreichbar, kandidaten.filter(v => v.id === a.id || v.id === imMoor).map(v => v.id));
  equal(zugeordnet.sackgasse, false);
  equal(pruefe({ ...knapp, gereinigt: [a.id, b.id] }, 'gesperrt').sackgasse, false);
  const nachHeilung = reinigungsreserve(
    regionaleVorkommen([...fahlmoos.wild, ...fahlmoos.rueckkehr], 'fahlmoos'), 'myzelmolch',
    werteZiel(auftragsziel, altSpuren), altSpuren, 'fahlmoos',
    id => wildZustand(id, fahlmoos.regent.befall, true) === 'befallen', () => 'erreichbar',
  );
  deepStrictEqual(nachHeilung, { fehlt: 2, erreichbar: [], ungeprueft: [], sackgasse: true });
  ok(fahlmoos.rueckkehr.some(v => v.kreatur === 'myzelmolch'));
});

test('Nach dem Kartentausch zählt die Rasterzelle nur in der Region des belegten Tiers', async () => {
  const { baueRevierwelt, revierZustaende } = await import('../src/spiel/reviere.js');
  const { Revierkarte } = await import('../src/data/schema.js');
  const karte = Revierkarte.parse(lies('content/reviere/oental.json'));
  const tal = Region.parse(lies('content/regions/oental.json'));
  const welt = baueRevierwelt([karte], [tal]);
  const ort = welt.vorkommenLage('oental', altId);
  ok(ort);
  deepStrictEqual(welt.vorkommenLage('oental', imTal), ort);
  const revier = welt.revierAn('oental', ...ort);
  ok(revier);
  const zustand = revierZustaende(welt, { ...altSpuren, besiegt: [imTal] });
  equal(zustand.get(revier.id)?.getoetet, 1);
  // Kein Fahlmoos-Raster vorhanden. Eine lokale Auskunft aus dem Tal wäre falsch.
  const fremd = revierZustaende(welt, { ...altSpuren, region: 'oental', besiegt: [imMoor] },
    () => { throw Error('Fremde Region darf nicht die aktuelle Karte befragen'); });
  equal(fremd.get(revier.id)?.getoetet, 0);
});
