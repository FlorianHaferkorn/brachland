import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { ankunft } from '../src/spiel/region.js';
import { baueRevierwelt, masseAus, regelnAus, type Zuwanderer } from '../src/spiel/reviere.js';
import {
  AKTUELLE_VERSION, beginneNeu, exportiere, importiere, ladePlatz, listeSicherungen, oeffne, schluessel,
  schreibePlatz, verpacke, type Ablage, type Huelle,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { abreiseNachSchreibungen, entwerteReise, pruefeReise, vermerkeReise } from '../src/spiel/wiederaufnahme.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const [oental, fahlmoos] = ['oental', 'fahlmoos'].map(id => Region.parse(lies(`content/regions/${id}.json`)));
const welt = baueRevierwelt([oental, fahlmoos].map(r => Revierkarte.parse(lies(`content/reviere/${r.id}.json`))), [oental, fahlmoos]);
const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const grundbestand: string[] = lies('content/fahlmoos-zuwanderung.json').bestand;
const start: Spielstand = {
  ...LEERER_STAND, region: fahlmoos.id, letzteZuflucht: 'torfstadel',
  besiegt: grundbestand, auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'angenommen' },
};
const reviere = (stand: Spielstand) => reviereBeiRast(welt, regeln, stand, stand.region === fahlmoos.id ? 'brutmutter' : 'flussvater');

function zuege(stand: Spielstand): Zuwanderer[] {
  const liste = stand.reviere.zuwanderer ?? [];
  equal(liste.length, 2);
  equal(new Set(liste.map(v => v.id)).size, 2);
  equal(new Set(liste.map(v => v.quellRegion + '/' + v.quellId)).size, 2);
  return liste;
}

function vorbereiteRast(): Spielstand {
  return [1, 2, 3].reduce(s => ({ ...s, reviere: reviere(s) }), start);
}

function datenbank() {
  const daten = new Map<string, unknown>();
  let blockiert: Promise<void> | undefined;
  const ablage: Ablage = {
    lies: async k => structuredClone(daten.get(k)),
    schreibe: async (k, wert) => { daten.set(k, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      await blockiert;
      daten.set(aktuell, structuredClone(huelle));
      if (raste || !daten.has(rast)) daten.set(rast, structuredClone(huelle));
    },
  };
  return {
    daten, ablage,
    halte(transaktion: Promise<void> | undefined) { blockiert = transaktion; },
    fassungen(platz: 1 | 2 = 1) {
      return structuredClone(['aktuell', 'rast'].map(f => daten.get(`platz-${platz}/${f}`)));
    },
  };
}

test('Bestätigte Paar-Schreibung übersteht Reise, Export/Import und Rückfall auf die Rast', async () => {
  const a = datenbank();
  const schreibe = async (stand: Spielstand, opt: { rast?: boolean }) => (await schreibePlatz(a.ablage, 1, stand, opt)).ok;
  const speichere = neueRastschreibung(schreibe);
  let stand = start;
  const raste = () => speichere(stand, { rast: true, berechneReviere: reviere, beiErfolg: geschrieben => { stand = geschrieben; } });
  await raste();
  await raste();
  const vorher = a.fassungen();
  let freigabe!: () => void;
  a.halte(new Promise(resolve => { freigabe = resolve; }));
  const rast = raste();
  const letzterAuftrag = speichere({ ...stand, position: [12, 14] });
  const sitzungsdaten = new Map<string, string>();
  const sitzung = {
    getItem: (k: string) => sitzungsdaten.get(k) ?? null,
    setItem: (k: string, v: string) => { sitzungsdaten.set(k, v); },
    removeItem: (k: string) => { sitzungsdaten.delete(k); },
  };
  const adresse = new URL('/?region=oental', 'https://brachland.test');
  const abreise = abreiseNachSchreibungen(() => letzterAuftrag, () => null, () => {
    adresse.search = vermerkeReise(sitzung, adresse, { platz: 1, von: fahlmoos.id, nach: oental.id }, 'fixture-reise');
    return true;
  });
  await Promise.resolve();
  equal(sitzungsdaten.size, 0, 'Abfahrt muss auf die Paar-Schreibung warten');
  deepStrictEqual(a.fassungen(), vorher);
  freigabe();
  await rast;
  equal(await abreise, 'gestartet');

  const rastHuelle = a.fassungen()[1];
  const quelle = await ladePlatz(a.ablage, 1, ergaenzeStand);
  if (quelle.art !== 'geladen') throw Error('Bestätigte Quelle fehlt');
  const zuwanderer = zuege(quelle.stand);
  deepStrictEqual(zuwanderer, zuege(stand));
  deepStrictEqual(quelle.stand.position, [12, 14]);
  const reise = pruefeReise(sitzung, adresse, { platz: 1, nach: oental.id, standregion: quelle.stand.region });
  ok(reise?.art === 'offen');
  const { breite, tiefe } = masseAus(oental.bbox);
  const position = ankunft(oental, quelle.stand.region, breite, tiefe);
  await neueRastschreibung(schreibe)({ ...quelle.stand, region: oental.id, position }, {
    beiErfolg: () => entwerteReise(sitzung, reise),
  });
  equal(sitzungsdaten.size, 0);
  deepStrictEqual(a.fassungen()[1], rastHuelle);

  const ziel = await ladePlatz(a.ablage, 1, ergaenzeStand);
  if (ziel.art !== 'geladen') throw Error('Bestätigtes Ziel fehlt');
  deepStrictEqual(zuege(ziel.stand), zuwanderer);
  const einf = importiere(exportiere(ziel.stand).text, ergaenzeStand);
  if (!einf.ok) throw Error(einf.grund);
  equal((await beginneNeu(a.ablage, 2, einf.stand)).ok, true);
  deepStrictEqual(a.fassungen(2)[0], a.fassungen(2)[1]);
  const kopie = await ladePlatz(a.ablage, 2, ergaenzeStand);
  if (kopie.art !== 'geladen') throw Error('Importierter Platz fehlt');
  deepStrictEqual(kopie.stand, ziel.stand);

  await a.ablage.schreibe(schluessel(1, 'aktuell'), { format: 'unterbrochen' });
  const fallback = await ladePlatz(a.ablage, 1, ergaenzeStand);
  if (fallback.art !== 'geladen') throw Error('Rast-Rückfall fehlt');
  equal(fallback.fassung, 'rast');
  equal(fallback.stand.region, fahlmoos.id);
  deepStrictEqual(zuege(fallback.stand), zuwanderer);
  deepStrictEqual(reviere(fallback.stand).zuwanderer, zuwanderer);
  deepStrictEqual(a.fassungen()[1], rastHuelle);
  equal((await listeSicherungen(a.ablage)).length, 1);
});

test('Ältere Stände importieren ohne erfundene Tiere, v4 mit bestätigten Zügen bleibt vollständig', () => {
  const alt = importiere(JSON.stringify(lies('tests/staende/v1-frueh-ohne-neue-felder.json')), ergaenzeStand);
  if (!alt.ok) throw Error(alt.grund);
  equal(alt.vonVersion, 1);
  equal(alt.stand.reviere.zuwanderer, undefined);

  const stand = vorbereiteRast();
  const h: Huelle = { ...verpacke(stand), version: 4, spiel: { ...stand, version: 4 } };
  const gelesen = importiere(JSON.stringify(h), ergaenzeStand);
  if (!gelesen.ok) throw Error(gelesen.grund);
  equal(gelesen.vonVersion, 4);
  deepStrictEqual(zuege(gelesen.stand), zuege(stand));
  const exportHuelle = JSON.parse(exportiere(gelesen.stand).text) as Huelle;
  equal(exportHuelle.version, AKTUELLE_VERSION);
  ok(exportHuelle.version > 4, 'Ein älterer Leser muss den unersetzbaren Revierstand schützen');
});

test('Doppelt zugeordnete Ziel- oder Quell-IDs erreichen den Platz weder über Import noch über Schreibung', async () => {
  const stand = vorbereiteRast();
  const [a, b] = zuege(stand);
  const db = datenbank();
  equal((await schreibePlatz(db.ablage, 1, stand, { rast: true })).ok, true);
  const vorher = db.fassungen();

  for (const kopie of [{ ...b, id: a.id }, { ...b, quellRegion: a.quellRegion, quellId: a.quellId }]) {
    const doppelt = { ...stand, reviere: { ...stand.reviere, zuwanderer: [a, kopie] } };
    const alt = { ...verpacke(doppelt), version: 4, spiel: { ...doppelt, version: 4 } };
    equal(importiere(JSON.stringify(alt), ergaenzeStand).ok, false);
    equal(importiere(exportiere(doppelt).text, ergaenzeStand).ok, false);
    equal((await schreibePlatz(db.ablage, 1, doppelt, { rast: true })).ok, false);
    equal((await beginneNeu(db.ablage, 1, doppelt)).ok, false);
    deepStrictEqual(db.fassungen(), vorher);
  }
  equal(oeffne(vorher[0], ergaenzeStand).art, 'ok');

  const fehlerhafteHuelle = verpacke({ ...stand, reviere: { ...stand.reviere, zuwanderer: [a, a] } });
  await db.ablage.schreibe(schluessel(1, 'aktuell'), fehlerhafteHuelle);
  const fallback = await ladePlatz(db.ablage, 1, ergaenzeStand);
  if (fallback.art !== 'geladen') throw Error('Rast-Rückfall fehlt');
  equal(fallback.fassung, 'rast');
  deepStrictEqual(zuege(fallback.stand), [a, b]);
  deepStrictEqual(db.fassungen()[1], vorher[1]);
  const [backup] = await listeSicherungen(db.ablage);
  ok(backup);
  const archiviert = await db.ablage.lies(backup) as { roh: unknown };
  deepStrictEqual(archiviert.roh, fehlerhafteHuelle);
});

test('Eine Ablage ohne Paar-Transaktion schreibt keine bestätigten Züge halbseitig', async () => {
  const stand = vorbereiteRast();
  equal(stand.talwandel, undefined);
  const db = datenbank();
  equal((await schreibePlatz(db.ablage, 1, start, { rast: true })).ok, true);
  const vorher = db.fassungen();
  const ohnePaar: Ablage = {
    lies: db.ablage.lies, schluessel: db.ablage.schluessel,
    schreibe: async (key, wert) => {
      if (key === schluessel(1, 'rast')) throw Error('Zweite Fassung nicht schreibbar');
      await db.ablage.schreibe(key, wert);
    },
  };
  const geschrieben = await schreibePlatz(ohnePaar, 1, stand, { rast: true }).catch(() => ({ ok: false }));
  equal(geschrieben.ok, false);
  deepStrictEqual(db.fassungen(), vorher, 'Schon die erste Fassung muss unverändert sein');
  equal((await beginneNeu(ohnePaar, 1, stand)).ok, false);
  deepStrictEqual(db.fassungen(), vorher);
});
