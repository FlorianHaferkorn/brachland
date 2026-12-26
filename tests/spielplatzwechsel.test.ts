import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { SpielstandDaten } from '../src/data/schema.js';
import { spielstartAdresse } from '../src/spieler/controller.js';
import { starteSpiel } from '../src/start.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { neueSpielplatzbindung, type Platzwechsel } from '../src/spiel/spielplatz.js';
import {
  ALTER_SCHLUESSEL, beginneNeu, erkenneVersion, AKTUELLE_VERSION, exportiere, importiere, ladePlatz, listePlaetze, schluessel,
  schreibePlatz, verpacke, type Ablage, type Platz,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { neueSeitennavigation, pruefeReise, vermerkeReise } from '../src/spiel/wiederaufnahme.js';

const schluesselWahl = 'brachland.platz';
const quelle: Spielstand = { ...LEERER_STAND, region: 'oental', position: [72, 81], fragmente: ['stauwehr'] };
const ziel: Spielstand = { ...LEERER_STAND, region: 'fahlmoos', position: [89, 15], letzteZuflucht: 'torfstadel' };
const bekannt = (region: string) => region === quelle.region || region === ziel.region;

function spaeter<T = void>() {
  let freigeben!: (wert: T) => void;
  const wartet = new Promise<T>(resolve => { freigeben = resolve; });
  return { wartet, freigeben };
}

function speicher() {
  const daten = new Map<string, string>();
  return {
    ohneZugriff: false, verweigere: undefined as string | undefined,
    getItem(schluessel: string) {
      if (this.ohneZugriff) throw Error('Fixture-Lesen verweigert');
      return daten.get(schluessel) ?? null;
    },
    setItem(schluessel: string, wert: string) {
      if (this.ohneZugriff || wert === this.verweigere) throw Error('Fixture-Schreiben verweigert');
      daten.set(schluessel, wert);
    },
    removeItem(schluessel: string) {
      if (this.ohneZugriff) throw Error('Fixture-Rücknahme verweigert');
      daten.delete(schluessel);
    },
  };
}

/** Isoliert die Browsergrenzen. Die Spielstand-Aufrufer stammen aus der tatsächlichen Datei. */
const modulpfad = new URL('../src/spiel/spielstand.ts', import.meta.url);
const quelltext = ts.createSourceFile('spielstand.ts', readFileSync(modulpfad, 'utf8'), ts.ScriptTarget.Latest, true);
const funktionen = new Set([
  'aktiverPlatz', 'wechsleSpielplatz', 'leseWiederaufnahmeRegion', 'ladeStand', 'schreibeBestaetigt', 'speichereStand',
  'beginneNeuesSpiel', 'importiereStand', 'plaetze', 'starteLeerenSpielplatz',
  'belegschluessel', 'legeLeereFassungenAn', 'schreibePaar', 'schreibeMitPlatzbeleg', 'ersetzeMitPlatzbeleg',
]);
const variablen = new Set(['spielplatz', 'letzteMeldungen', 'problem', 'hoerer', 'platzbasis', 'letzterLadeversuch', 'hatEinstiegGeprueft', 'fremderStand', 'fremdeSchreibung']);
const anweisungen = quelltext.statements.filter(s =>
  (ts.isFunctionDeclaration(s) && s.name && funktionen.has(s.name.text))
  || (ts.isVariableStatement(s) && s.declarationList.declarations.some(d => variablen.has(d.name.getText()))));
equal(anweisungen.length, funktionen.size + variablen.size);
const aufrufer = ts.transpileModule(`
  ${anweisungen.map(s => s.getText().replace(/^export /, '')).join('\n')}
  ({ ${[...funktionen].join(', ')}, fremderStand });
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

type Dokument = {
  aktiverPlatz: () => Platz;
  fremderStand: () => boolean;
  wechsleSpielplatz: (platz: Platz, letzterAuftrag: () => Promise<void>, regionBekannt: (id: string) => boolean) => Promise<Platzwechsel>;
  leseWiederaufnahmeRegion: () => Promise<string | null | undefined>;
  ladeStand: () => Promise<Spielstand | null>;
  schreibeBestaetigt: (stand: Spielstand, opt?: { rast?: boolean }) => Promise<boolean>;
  speichereStand: (stand: Spielstand) => Promise<void>;
  beginneNeuesSpiel: (stand: Spielstand) => Promise<boolean>;
  importiereStand: (datei: Pick<Blob, 'text'>) => Promise<{ ok: boolean }>;
  plaetze: typeof import('../src/spiel/spielstand.js').plaetze;
  starteLeerenSpielplatz: typeof import('../src/spiel/spielstand.js').starteLeerenSpielplatz;
};

async function profil() {
  const lokal = speicher();
  const daten = new Map<string, unknown>();
  const abfolge: string[] = [];
  let schreibeErstNach: Promise<void> | undefined;
  let leseErstNach: Promise<void> | undefined;
  let halteEinzelnesLesen: { schluessel: string; warte: () => Promise<void> } | undefined;
  const ablage: Ablage = {
    lies: async k => {
      if (k === schluessel(2, 'aktuell')) await leseErstNach;
      if (halteEinzelnesLesen?.schluessel === k) {
        const { warte } = halteEinzelnesLesen;
        halteEinzelnesLesen = undefined;
        await warte();
      }
      return structuredClone(daten.get(k));
    },
    schreibe: async (k, wert) => { daten.set(k, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      await schreibeErstNach;
      daten.set(aktuell, structuredClone(huelle));
      if (raste || !daten.has(rast)) daten.set(rast, structuredClone(huelle));
      abfolge.push(aktuell);
    },
  };
  ok((await schreibePlatz(ablage, 1, quelle, { rast: true })).ok);
  ok((await schreibePlatz(ablage, 2, ziel, { rast: true })).ok);
  abfolge.length = 0;
  let navigationFehlschlag = false;
  let letzterZugriff = Promise.resolve();
  let sperreLesezugriff: (() => Promise<void>) | undefined;
  let verweigerterSchluessel: string | undefined;

  // Nur die Browsergrenze ist nachgebildet. Schreibtransaktionen derselben Ablage laufen
  // nacheinander. Eingefügte Werte werden erst gemeinsam bei Abschluss sichtbar.
  function transaktion() {
    const vorher = letzterZugriff;
    const fertig = spaeter();
    letzterZugriff = fertig.wartet;
    const vorgemerkt = new Map<string, unknown>();
    const anfragen: Promise<unknown>[] = [];
    let abgebrochen = false;
    const done = (async () => {
      let anzahl: number;
      do {
        anzahl = anfragen.length;
        await Promise.all(anfragen);
        await new Promise<void>(resolve => setImmediate(resolve));
      } while (anzahl !== anfragen.length);
      if (abgebrochen) throw Error('Fixture-Transaktion abgebrochen');
      for (const [k, wert] of vorgemerkt) daten.set(k, wert);
      if (vorgemerkt.size) abfolge.push([...vorgemerkt.keys()][0]!);
    })();
    void done.then(() => fertig.freigeben(), () => fertig.freigeben());

    function frage<T>(fn: () => T | Promise<T>): Promise<T> {
      const anfrage = vorher.then(fn);
      anfragen.push(anfrage);
      return anfrage;
    }

    return {
      done,
      abort() { abgebrochen = true; },
      store: {
        get: (k: string) => frage(() => structuredClone(daten.get(k))),
        put: (wert: unknown, k: string) => frage(async () => {
          await schreibeErstNach;
          vorgemerkt.set(k, structuredClone(wert));
          return k;
        }),
        getKey: (k: string) => frage(async () => {
          await sperreLesezugriff?.();
          return daten.has(k) ? k : undefined;
        }),
        add: (wert: unknown, k: string) => frage(() => {
          if (daten.has(k) || vorgemerkt.has(k) || k === verweigerterSchluessel) throw Error('Fixture add verweigert');
          vorgemerkt.set(k, structuredClone(wert));
          return k;
        }),
      },
    };
  }

  function oeffne(sitzung = speicher(), adresse = new URL('https://brachland.test/?region=oental&reise=alt#karte')) {
    const seitennavigation = neueSeitennavigation(() => {});
    seitennavigation.uebernimmDokument(sitzung, neueSeitennummer());
    const api = runInNewContext(aufrufer, {
      neueSpielplatzbindung, spielstartAdresse, seitennavigation, localStorage: lokal, sessionStorage: sitzung, URLSearchParams,
      listePlaetze, erkenneVersion, AKTUELLE_VERSION, schluessel, ALTER_SCHLUESSEL,
      location: {
        get search() { return adresse.search; },
        replace(pfad: string) {
          if (navigationFehlschlag) throw Error('Fixture-Navigation verweigert');
          abfolge.push(pfad);
          adresse.href = new URL(pfad, adresse).href;
        },
      },
      hole: async () => ({ count: async () => daten.size, transaction: transaktion }), LADEN: 'spielstand',
      ablage, console, SpielstandDaten, LEERER_STAND, ladePlatz, ergaenzeStand, schreibePlatz, verpacke, beginneNeu, importiere,
    }) as Dokument;
    return { api, adresse, sitzung, seitennavigation };
  }
  let nummer = 0;
  function neueSeitennummer() { return String(++nummer); }

  return {
    oeffne, lokal, ablage, abfolge, daten,
    halteSchreibung: (warte?: Promise<void>) => { schreibeErstNach = warte; },
    halteZielLesen: (warte?: Promise<void>) => { leseErstNach = warte; },
    halteNaechstesLesen: (schluessel: string, warte: () => Promise<void>) => { halteEinzelnesLesen = { schluessel, warte }; },
    verweigereNavigation: () => { navigationFehlschlag = true; },
    haltePlatzpruefung: (halten?: () => Promise<void>) => { sperreLesezugriff = halten; },
    verweigereAnlage: (schluessel?: string) => { verweigerterSchluessel = schluessel; },
    fassungen: (platz: Platz) => structuredClone(['aktuell', 'rast'].map(f => daten.get(`platz-${platz}/${f}`))),
  };
}

test('Wechsel wartet die bereits eingereihte Rast ab und ein alter Autosave schreibt nach Abfahrt nicht ins Ziel', async () => {
  const p = await profil();
  const alt = p.oeffne();
  deepStrictEqual(await alt.api.ladeStand(), quelle);
  const zielVorher = p.fassungen(2);
  const warte = spaeter();
  const queue = neueRastschreibung(alt.api.schreibeBestaetigt);
  const wartendeRast = warte.wartet.then(() => queue({ ...quelle, position: [105, 204] }, { rast: true }));
  const auftrag = alt.api.wechsleSpielplatz(2, () => wartendeRast, bekannt);
  await Promise.resolve();
  equal(alt.api.aktiverPlatz(), 1);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  deepStrictEqual(p.abfolge, []);
  warte.freigeben();
  deepStrictEqual(await auftrag, { ok: true });
  deepStrictEqual(p.abfolge, ['platz-1/aktuell', '/']);
  equal(alt.adresse.href, 'https://brachland.test/');
  equal(alt.api.aktiverPlatz(), 1, 'Das alte Dokument bleibt gebunden');
  await alt.api.speichereStand({ ...quelle, position: [999, 999] });
  equal((await alt.api.importiereStand({ text: async () => exportiere(quelle).text })).ok, false);
  equal(await alt.api.beginneNeuesSpiel(LEERER_STAND), false);
  deepStrictEqual(p.fassungen(2), zielVorher);

  // Selbst wenn eine andere Registerkarte inzwischen den dauerhaften Standard ändert,
  // liest der Neustart dieses Tabs dessen gewählten Platz.
  p.lokal.setItem(schluesselWahl, '3');
  const neu = p.oeffne(alt.sitzung, new URL(alt.adresse));
  await starteSpiel(neu.adresse, neu.api.leseWiederaufnahmeRegion, async id => bekannt(id),
    pfad => { neu.adresse.href = new URL(pfad, neu.adresse).href; }, async () => {});
  equal(neu.adresse.search, '?region=fahlmoos');
  equal(neu.api.aktiverPlatz(), 2);
  deepStrictEqual(await neu.api.ladeStand(), ziel);
  const erstDanach = await ladePlatz(p.ablage, 1, ergaenzeStand);
  if (erstDanach.art !== 'geladen') throw Error('Quelle fehlt');
  deepStrictEqual(erstDanach.stand.position, [105, 204]);
});

test('Eine laufende Transaktion und ein noch lesender Dateiimport blockieren den Platzwechsel', async () => {
  const p = await profil();
  const alt = p.oeffne();
  const zielVorher = p.fassungen(2);
  const warte = spaeter();
  const nichts = Promise.resolve();
  await alt.api.ladeStand();
  p.halteSchreibung(warte.wartet);
  const speicherung = alt.api.schreibeBestaetigt(quelle);
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  warte.freigeben();
  equal(await speicherung, true);
  p.halteSchreibung();

  const datei = spaeter<string>();
  const geaendert = { ...quelle, position: [3, 5] as Spielstand['position'] };
  const importiert = alt.api.importiereStand({ text: () => datei.wartet });
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  datei.freigeben(exportiere(geaendert).text);
  equal((await importiert).ok, true);
  deepStrictEqual(await alt.api.ladeStand(), geaendert);
  deepStrictEqual(p.fassungen(2), zielVorher);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
});

test('Ein später hinzugekommener Auftrag und ein zweiter Wechsel können die Prüfung nicht überholen', async () => {
  const p = await profil();
  const alt = p.oeffne();
  await alt.api.ladeStand();
  const erste = spaeter(), zweite = spaeter();
  const ersteGelesen = spaeter(), zweiteGelesen = spaeter();
  let letzter = erste.wartet;
  const auftrag = alt.api.wechsleSpielplatz(2, () => {
    if (letzter === erste.wartet) ersteGelesen.freigeben();
    else zweiteGelesen.freigeben();
    return letzter;
  }, bekannt);
  await ersteGelesen.wartet;
  equal((await alt.api.wechsleSpielplatz(2, () => letzter, bekannt)).ok, false);
  letzter = zweite.wartet.then(() => alt.api.speichereStand(quelle));
  erste.freigeben();
  await zweiteGelesen.wartet;
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  zweite.freigeben();
  deepStrictEqual(await auftrag, { ok: true });
  deepStrictEqual(p.abfolge, ['platz-1/aktuell', '/']);
});

test('Leere und unbekannte Ziele ändern weder URL noch Speicherwahl oder Quell- und Zielhüllen', async () => {
  const p = await profil();
  const alt = p.oeffne();
  const quelleVorher = p.fassungen(1), zielVorher = p.fassungen(2);
  const nichts = Promise.resolve();
  equal((await alt.api.wechsleSpielplatz(3, () => nichts, bekannt)).ok, false);
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, id => id === quelle.region)).ok, false);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  equal(p.lokal.getItem(schluesselWahl), null);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  deepStrictEqual(p.fassungen(1), quelleVorher);
  deepStrictEqual(p.fassungen(2), zielVorher);
  await alt.api.ladeStand();
  equal(await alt.api.schreibeBestaetigt(quelle), true);
});

test('Ein fehlgeschlagener Registerspeicher oder Navigationsstart erhält die Quelle und öffnet ihre Schreiber wieder', async () => {
  const p = await profil();
  const alt = p.oeffne();
  const nichts = Promise.resolve();
  const quelleVorher = p.fassungen(1), zielVorher = p.fassungen(2);
  alt.sitzung.setItem(schluesselWahl, '1');
  alt.sitzung.verweigere = '2';
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(p.lokal.getItem(schluesselWahl), null);
  alt.sitzung.verweigere = undefined;
  p.lokal.verweigere = '2';
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(p.lokal.getItem(schluesselWahl), null);
  p.lokal.verweigere = undefined;
  p.verweigereNavigation();
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(p.lokal.getItem(schluesselWahl), null);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  deepStrictEqual(p.fassungen(1), quelleVorher);
  deepStrictEqual(p.fassungen(2), zielVorher);
  equal(alt.seitennavigation.darfSchreibauftragAnnehmen(), true);
  await alt.api.ladeStand();
  equal(await alt.api.schreibeBestaetigt(quelle), true);
});

test('Ein fehlgeschlagener Rastauftrag hält die Quellauswahl fest, bis die Rast bestätigt ist', async () => {
  const p = await profil();
  const alt = p.oeffne();
  const vorher = p.fassungen(1);
  await alt.api.ladeStand();
  const queue = neueRastschreibung(alt.api.schreibeBestaetigt);
  const fehlversuch = queue({ ...quelle, position: [NaN, 1] }, { rast: true });
  await fehlversuch;
  equal((await alt.api.wechsleSpielplatz(2, () => fehlversuch, bekannt)).ok, false);
  deepStrictEqual(p.fassungen(1), vorher);
  const nurPosition = queue(quelle);
  await nurPosition;
  equal((await alt.api.wechsleSpielplatz(2, () => nurPosition, bekannt)).ok, false);
  const bestaetigt = queue(quelle, { rast: true });
  equal((await alt.api.wechsleSpielplatz(2, () => bestaetigt, bekannt)).ok, false);
  await bestaetigt;
  deepStrictEqual(await alt.api.wechsleSpielplatz(2, () => bestaetigt, bekannt), { ok: true });
});

test('Eine gültige Zielrast genügt zur schreibfreien Vorprüfung bei defekter aktueller Fassung', async () => {
  const p = await profil();
  const alt = p.oeffne();
  p.daten.delete(schluessel(2, 'aktuell'));
  const rastKopf = (await alt.api.plaetze()).find(k => k.platz === 2);
  equal(rastKopf?.belegt, true);
  equal(rastKopf?.region, ziel.region);
  await p.ablage.schreibe(schluessel(2, 'aktuell'), { ...verpacke(quelle), spiel: { region: quelle.region, position: 'defekt' } });
  // Die Hülle trägt eine plausible Quellregion, aber keinen gültigen Spielinhalt.
  const zielVorher = p.fassungen(2);
  const schluesselVorher = await p.ablage.schluessel();
  const falschBeschriftet = (await alt.api.plaetze()).find(k => k.platz === 2);
  equal(falschBeschriftet?.region, ziel.region);
  deepStrictEqual(p.fassungen(2), zielVorher);
  const nichts = Promise.resolve();
  deepStrictEqual(await alt.api.wechsleSpielplatz(2, () => nichts, bekannt), { ok: true });
  deepStrictEqual(p.fassungen(2), zielVorher);
  deepStrictEqual(await p.ablage.schluessel(), schluesselVorher);
  const neu = p.oeffne(alt.sitzung, new URL(alt.adresse));
  equal(await neu.api.leseWiederaufnahmeRegion(), ziel.region);
  deepStrictEqual(p.fassungen(2), zielVorher);
});

test('Ein parallel vorbereiteter Regionswechsel behält seine Dokumentfreigabe und Platzwahl', async () => {
  const p = await profil();
  const alt = p.oeffne();
  const nichts = Promise.resolve();
  const hüllen = [p.fassungen(1), p.fassungen(2)];
  equal(alt.seitennavigation.beginneReise(), true);
  equal((await alt.api.wechsleSpielplatz(2, () => nichts, bekannt)).ok, false);
  // Die fehlgeschlagene Platzaktion darf die andere Abfahrt nicht abbrechen.
  equal(alt.seitennavigation.fahreAb(), true);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(p.lokal.getItem(schluesselWahl), null);
  deepStrictEqual([p.fassungen(1), p.fassungen(2)], hüllen);
});

test('Ein alter Stand bleibt bis zum regulären Zielstart unangetastet und migriert erst dort', async () => {
  const p = await profil();
  p.daten.delete(schluessel(1, 'aktuell'));
  p.daten.delete(schluessel(1, 'rast'));
  const altstand = { ...quelle, version: 1 };
  await p.ablage.schreibe(ALTER_SCHLUESSEL, altstand);
  p.lokal.setItem(schluesselWahl, '2');
  const alt = p.oeffne(speicher(), new URL('https://brachland.test/?region=fahlmoos'));
  deepStrictEqual(await alt.api.ladeStand(), ziel);
  const quelleVorher = p.fassungen(2);
  const leer = Promise.resolve();
  deepStrictEqual(await alt.api.wechsleSpielplatz(1, () => leer, bekannt), { ok: true });
  deepStrictEqual(p.fassungen(1), [undefined, undefined]);
  const neu = p.oeffne(alt.sitzung, new URL(alt.adresse));
  await starteSpiel(neu.adresse, neu.api.leseWiederaufnahmeRegion, async id => bekannt(id),
    pfad => { neu.adresse.href = new URL(pfad, neu.adresse).href; }, async () => {});
  equal(neu.adresse.search, '');
  deepStrictEqual(p.fassungen(1), [undefined, undefined]);
  const geladen = await neu.api.ladeStand();
  equal(geladen?.region, quelle.region);
  deepStrictEqual(geladen?.position, quelle.position);
  deepStrictEqual(await p.ablage.lies(ALTER_SCHLUESSEL), altstand);
  deepStrictEqual(p.fassungen(2), quelleVorher);
});

const startposition: Spielstand['position'] = [307, 407];
const fertigerAuftrag = Promise.resolve();
const ohneSchreibkette = () => fertigerAuftrag;

test('Nur ein nachweislich leerer Platz zeigt den Neustart und erhält beim Start beide Fassungen', async () => {
  const p = await profil();
  const alt = p.oeffne();
  await alt.api.ladeStand();
  const quelleVorher = p.fassungen(1);
  const koepfe = await alt.api.plaetze();
  deepStrictEqual(Array.from(koepfe, k => [k.platz, k.wirklichLeer]), [[1, false], [2, false], [3, true]]);
  equal((await alt.api.starteLeerenSpielplatz(1, startposition, ohneSchreibkette)).ok, false);
  const letzterAuftrag = spaeter();
  const prueft = spaeter();
  const auftrag = alt.api.starteLeerenSpielplatz(3, startposition, () => { prueft.freigeben(); return letzterAuftrag.wartet; });
  await prueft.wartet;
  deepStrictEqual(p.fassungen(3), [undefined, undefined]);
  letzterAuftrag.freigeben();
  deepStrictEqual(await auftrag, { ok: true });
  equal(alt.adresse.search, '');
  equal(alt.api.aktiverPlatz(), 1);
  deepStrictEqual(p.fassungen(1), quelleVorher);
  const [aktuell, rast] = p.fassungen(3);
  ok(aktuell);
  deepStrictEqual(aktuell, rast);
  const neu = p.oeffne(alt.sitzung, new URL(alt.adresse));
  equal(neu.api.aktiverPlatz(), 3);
  deepStrictEqual(await neu.api.ladeStand(), { ...LEERER_STAND, position: startposition });
});

test('Belegte, unlesbare, jüngere, Rast- und V1-Hüllen sperren Neuanlage anhand der Schlüssel', async () => {
  const p = await profil();
  p.lokal.setItem(schluesselWahl, '2');
  const alt = p.oeffne();
  await alt.api.ladeStand();
  const belegungen = [
    { platz: 1, k: schluessel(1, 'aktuell'), v: verpacke(quelle) },
    { platz: 1, k: ALTER_SCHLUESSEL, v: { ...quelle, version: 1 } },
    { platz: 1, k: ALTER_SCHLUESSEL, v: null },
    { platz: 3, k: schluessel(3, 'rast'), v: verpacke(quelle) },
    { platz: 3, k: schluessel(3, 'rast'), v: { unlesbar: true } },
    { platz: 3, k: schluessel(3, 'aktuell'), v: { ...verpacke(quelle), version: 999 } },
    { platz: 3, k: schluessel(3, 'aktuell'), v: undefined },
  ] as const;
  for (const { platz, k, v } of belegungen) {
    p.daten.delete(schluessel(platz, 'aktuell'));
    p.daten.delete(schluessel(platz, 'rast'));
    p.daten.delete(ALTER_SCHLUESSEL);
    await p.ablage.schreibe(k, v);
    const vorher = structuredClone(p.daten);
    const kopf = (await alt.api.plaetze()).find(eintrag => eintrag.platz === platz);
    equal(kopf?.wirklichLeer, false, k);
    equal(kopf?.belegt, true, k);
    const wechsel = await alt.api.starteLeerenSpielplatz(platz, startposition, ohneSchreibkette);
    equal(wechsel.ok, false, k);
    if (!wechsel.ok) match(wechsel.grund, /belegt|unlesbar/);
    deepStrictEqual(p.daten, vorher, k);
  }
  equal(alt.api.aktiverPlatz(), 2);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
});

test('Zwei getrennte Tabs sehen Platz 3 leer und höchstens einer kann dort starten', async () => {
  const p = await profil();
  const erster = p.oeffne();
  await erster.api.ladeStand();
  p.lokal.setItem(schluesselWahl, '2');
  const zweiter = p.oeffne();
  await zweiter.api.ladeStand();
  equal((await erster.api.plaetze()).find(k => k.platz === 3)?.wirklichLeer, true);
  equal((await zweiter.api.plaetze()).find(k => k.platz === 3)?.wirklichLeer, true);
  const eintritt = spaeter(), weiter = spaeter();
  p.haltePlatzpruefung(() => { eintritt.freigeben(); return weiter.wartet; });
  const gewinner = erster.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette);
  await eintritt.wartet;
  const verlierer = zweiter.api.starteLeerenSpielplatz(3, [808, 909], ohneSchreibkette);
  equal(erster.seitennavigation.darfSchreibauftragAnnehmen(), false);
  weiter.freigeben();
  deepStrictEqual(await gewinner, { ok: true });
  equal((await verlierer).ok, false);
  equal(zweiter.api.aktiverPlatz(), 2);
  equal(zweiter.sitzung.getItem(schluesselWahl), '2');
  equal(zweiter.adresse.searchParams.get('reise'), 'alt');
  deepStrictEqual(p.abfolge, ['platz-3/aktuell', '/']);
  const stand = await ladePlatz(p.ablage, 3, ergaenzeStand);
  if (stand.art !== 'geladen') throw Error('Siegerstand fehlt');
  deepStrictEqual(stand.stand.position, startposition);
});

test('Veraltete erste Autosaves und konkurrierende Neuanlage schützen beide möglichen Gewinner', async () => {
  for (const ersterIstAutosave of [false, true]) {
    const p = await profil();
    const quelle = p.oeffne();
    await quelle.api.ladeStand();
    const sitzung = speicher();
    sitzung.setItem(schluesselWahl, '3');
    const leer = p.oeffne(sitzung);
    equal(await leer.api.ladeStand(), null);
    const neu = () => quelle.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette);
    const auto = () => leer.api.schreibeBestaetigt({ ...LEERER_STAND, position: [812, 913] });
    if (ersterIstAutosave) {
      equal(await auto(), true);
      equal((await neu()).ok, false);
    } else {
      deepStrictEqual(await neu(), { ok: true });
      equal(await auto(), false);
    }
    const stand = await ladePlatz(p.ablage, 3, ergaenzeStand);
    if (stand.art !== 'geladen') throw Error('Erster Stand fehlt');
    deepStrictEqual(stand.stand.position, ersterIstAutosave ? [812, 913] : startposition);
  }
});

test('Scheitert das zweite add, bleiben Quelle und wirklich leerer Zielplatz erhalten; Wiederholung gelingt', async () => {
  const p = await profil();
  const alt = p.oeffne();
  await alt.api.ladeStand();
  const vorher = structuredClone(p.daten);
  p.verweigereAnlage(schluessel(3, 'rast'));
  const fehlversuch = await alt.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette);
  equal(fehlversuch.ok, false);
  if (!fehlversuch.ok) match(fehlversuch.grund, /nicht gesichert/);
  deepStrictEqual(p.daten, vorher);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(alt.seitennavigation.darfSchreibauftragAnnehmen(), true);
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  p.verweigereAnlage();
  deepStrictEqual(await alt.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette), { ok: true });
});

test('Bei verweigerter Platzwahl nach dem Commit bleibt die Quelle offen und der neue Platz fortsetzbar', async () => {
  const p = await profil();
  const alt = p.oeffne();
  await alt.api.ladeStand();
  const quelleVorher = p.fassungen(1);
  p.lokal.verweigere = '3';
  const fehler = await alt.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette);
  equal(fehler.ok, false);
  if (!fehler.ok) match(fehler.grund, /Platz 3 gesichert/);
  deepStrictEqual(p.fassungen(1), quelleVorher);
  equal(alt.api.aktiverPlatz(), 1);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(alt.adresse.searchParams.get('reise'), 'alt');
  p.lokal.verweigere = undefined;
  deepStrictEqual(await alt.api.wechsleSpielplatz(3, ohneSchreibkette, bekannt), { ok: true });
});

test('Die erstmals geerbte Tab-Auswahl bleibt nach Reload und auf einer echten Reiseadresse erhalten', async () => {
  const p = await profil();
  const alt = p.oeffne(speicher(), new URL('https://brachland.test/'));
  equal(await alt.api.leseWiederaufnahmeRegion(), quelle.region);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  const andererTab = p.oeffne();
  deepStrictEqual(await andererTab.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette), { ok: true });
  equal(p.lokal.getItem(schluesselWahl), '3');
  const zieladresse = new URL('https://brachland.test/?region=fahlmoos');
  const suche = vermerkeReise(alt.sitzung, zieladresse, { platz: 1, von: quelle.region, nach: ziel.region }, 'tab-1-reise');
  zieladresse.search = suche;
  const angekommen = p.oeffne(alt.sitzung, zieladresse);
  equal(angekommen.api.aktiverPlatz(), 1);
  const reisestand = await angekommen.api.ladeStand();
  equal(pruefeReise(alt.sitzung, zieladresse, { platz: angekommen.api.aktiverPlatz(), nach: ziel.region,
    standregion: reisestand?.region })?.art, 'offen');
  const platz3Vorher = p.fassungen(3);
  equal(await angekommen.api.schreibeBestaetigt({ ...quelle, region: ziel.region, position: ziel.position }), true);
  deepStrictEqual(p.fassungen(3), platz3Vorher);
  const reload = p.oeffne(alt.sitzung, new URL('https://brachland.test/'));
  equal(reload.api.aktiverPlatz(), 1);
  await starteSpiel(reload.adresse, reload.api.leseWiederaufnahmeRegion, async id => bekannt(id),
    pfad => { reload.adresse.href = new URL(pfad, reload.adresse).href; }, async () => {});
  equal(reload.adresse.search, '?region=fahlmoos');
});

test('Ein älterer verspäteter Ladevorgang darf die jüngere leere Ansicht nicht zum Überschreiben ermächtigen', async () => {
  const p = await profil();
  const normalerTab = p.oeffne();
  await normalerTab.api.ladeStand();
  const sitzung = speicher();
  sitzung.setItem(schluesselWahl, '3');
  const leer = p.oeffne(sitzung);
  const begonnen = spaeter(), weiter = spaeter();
  p.halteNaechstesLesen(schluessel(3, 'aktuell'), () => { begonnen.freigeben(); return weiter.wartet; });
  const alterLadeversuch = leer.api.ladeStand();
  await begonnen.wartet;
  equal(await leer.api.ladeStand(), null);
  deepStrictEqual(await normalerTab.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette), { ok: true });
  weiter.freigeben();
  deepStrictEqual((await alterLadeversuch)?.position, startposition);
  const sieger = p.fassungen(3);
  equal(await leer.api.schreibeBestaetigt({ ...LEERER_STAND, position: [801, 901] }), false);
  deepStrictEqual(p.fassungen(3), sieger);
});

test('Verspäteter Autosave eines schon geöffneten zweiten Tabs verwirft weder Reiseort noch Luft oder Fortschritt', async () => {
  const p = await profil();
  const ursprung = p.oeffne();
  await ursprung.api.ladeStand();
  deepStrictEqual(await ursprung.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette), { ok: true });
  const unterwegs = p.oeffne(ursprung.sitzung, new URL(ursprung.adresse));
  const zurueckgelassen = p.oeffne();
  const alterStand = await zurueckgelassen.api.ladeStand();
  const start = await unterwegs.api.ladeStand();
  ok(alterStand && start);
  const ankunft = new URL('https://brachland.test/?region=fahlmoos');
  ankunft.search = vermerkeReise(unterwegs.sitzung, ankunft, { platz: 3, von: quelle.region, nach: ziel.region }, 'reise-3');
  const reiseDokument = p.oeffne(unterwegs.sitzung, ankunft);
  const vorReise = await reiseDokument.api.ladeStand();
  ok(vorReise);
  equal(pruefeReise(reiseDokument.sitzung, ankunft, { platz: 3, nach: ziel.region, standregion: vorReise.region })?.art, 'offen');
  const angekommen: Spielstand = { ...start, region: ziel.region, position: ziel.position, fragmente: ['stauwehr'],
    beutel: { ...start.beutel, tauchzeug: 1 }, tauchluft: { liter: 87, fuellung: 2 } };
  equal(await reiseDokument.api.schreibeBestaetigt(angekommen), true);
  const vorAutosave = p.fassungen(3);
  const alterAutosave = await zurueckgelassen.api.schreibeBestaetigt({ ...alterStand, position: [1, 2] });
  const reload = p.oeffne(reiseDokument.sitzung, new URL('https://brachland.test/'));
  const geladen = await reload.api.ladeStand();
  deepStrictEqual({ region: geladen?.region, position: geladen?.position, luft: geladen?.tauchluft, fragmente: geladen?.fragmente },
    { region: ziel.region, position: ziel.position, luft: angekommen.tauchluft, fragmente: angekommen.fragmente });
  equal(alterAutosave, false);
  equal(zurueckgelassen.api.fremderStand(), true);
  deepStrictEqual(p.fassungen(3), vorAutosave);
  equal(await reload.api.schreibeBestaetigt({ ...angekommen, position: [9, 15] }), true);
});

test('Ein Reload mit gesperrtem Sitzungsspeicher übernimmt keinen fremden Profilplatz', async () => {
  const p = await profil();
  const alt = p.oeffne();
  deepStrictEqual(await alt.api.ladeStand(), quelle);
  p.lokal.setItem(schluesselWahl, '2');
  const vor = structuredClone(p.daten);
  alt.sitzung.ohneZugriff = true;
  const neu = p.oeffne(alt.sitzung, new URL('https://brachland.test/'));
  equal(await neu.api.leseWiederaufnahmeRegion(), undefined);
  equal(await neu.api.ladeStand(), null);
  equal(await neu.api.schreibeBestaetigt({ ...quelle, position: [2, 1] }), false);
  deepStrictEqual(p.daten, vor);
  alt.sitzung.ohneZugriff = false;
  const wiederDa = p.oeffne(alt.sitzung, new URL('https://brachland.test/'));
  equal(wiederDa.api.aktiverPlatz(), 1);
  deepStrictEqual(await wiederDa.api.ladeStand(), quelle);
});

test('Fortsetzen erlaubt keine Schreibung aus einer Karte, die vor der zwischenzeitlichen Reise eines anderen Tabs gewählt wurde', async () => {
  const p = await profil();
  const alt = p.oeffne(speicher(), new URL('https://brachland.test/'));
  const reisenderTab = p.oeffne();
  const reisestand = await reisenderTab.api.ladeStand();
  ok(reisestand);
  const angekommen: Spielstand = { ...reisestand, region: ziel.region, position: ziel.position,
    beutel: { tauchzeug: 1 }, tauchluft: { liter: 94, fuellung: 2 } };
  let geladen: Spielstand | null = null;
  await starteSpiel(alt.adresse, alt.api.leseWiederaufnahmeRegion, async id => bekannt(id),
    pfad => { alt.adresse.href = new URL(pfad, alt.adresse).href; }, async () => {
      // Die Startregion Œntal ist bereits gewählt, der reguläre Spielstand ist noch nicht geladen.
      equal(await reisenderTab.api.schreibeBestaetigt(angekommen), true);
      geladen = await alt.api.ladeStand();
    });
  deepStrictEqual(geladen, angekommen);
  equal(alt.api.fremderStand(), true);
  equal(alt.adresse.search, '');
  const vor = p.fassungen(1);
  equal(await alt.api.schreibeBestaetigt({ ...angekommen, region: quelle.region, position: [1, 2] }), false);
  deepStrictEqual(p.fassungen(1), vor);
});

test('Ein Lesefehler liefert keine Freigabe zur Neuanlage durch einen folgenden Autosave', async () => {
  const p = await profil();
  p.lokal.setItem(schluesselWahl, '3');
  const alt = p.oeffne();
  p.halteNaechstesLesen(schluessel(3, 'aktuell'), async () => { throw Error('Fixture-Lesen abgebrochen'); });
  equal(await alt.api.ladeStand(), null);
  equal(alt.api.fremderStand(), false);
  equal(await alt.api.schreibeBestaetigt({ ...LEERER_STAND, position: startposition }), false);
  deepStrictEqual(p.fassungen(3), [undefined, undefined]);
  const neu = p.oeffne(alt.sitzung, new URL('https://brachland.test/'));
  equal(await neu.api.ladeStand(), null);
  equal(await neu.api.schreibeBestaetigt({ ...LEERER_STAND, position: startposition }), true);
});

test('Ausfall der Platzwahl während der Neuanlage löst die Abfahrtsperre und hält beide Plätze schreibsicher', async () => {
  const p = await profil();
  const alt = p.oeffne();
  deepStrictEqual(await alt.api.ladeStand(), quelle);
  const prueft = spaeter(), weiter = spaeter();
  p.haltePlatzpruefung(() => { prueft.freigeben(); return weiter.wartet; });
  const wechsel = alt.api.starteLeerenSpielplatz(3, startposition, ohneSchreibkette);
  await prueft.wartet;
  equal(alt.seitennavigation.beginneReise(), false);
  equal(alt.seitennavigation.darfSchreibauftragAnnehmen(), false);
  equal(await alt.api.schreibeBestaetigt({ ...quelle, position: [1, 1] }), false);
  alt.sitzung.ohneZugriff = true;
  weiter.freigeben();
  equal((await wechsel).ok, false);
  alt.sitzung.ohneZugriff = false;
  equal(alt.seitennavigation.darfSchreibauftragAnnehmen(), true);
  equal(alt.api.aktiverPlatz(), 1);
  equal(alt.sitzung.getItem(schluesselWahl), '1');
  equal(await alt.api.schreibeBestaetigt({ ...quelle, position: [6, 8] }), true);
  const stand = await ladePlatz(p.ablage, 3, ergaenzeStand);
  if (stand.art !== 'geladen') throw Error('Angelegter Zielstand fehlt');
  deepStrictEqual(stand.stand.position, startposition);
});

test('Verspätete V1-Migration erkennt einen in der Zwischenzeit ausdrücklich ersetzten Stand', async () => {
  const p = await profil();
  p.daten.delete(schluessel(1, 'aktuell'));
  p.daten.delete(schluessel(1, 'rast'));
  const v1 = { ...quelle, version: 1 };
  await p.ablage.schreibe(ALTER_SCHLUESSEL, v1);
  const alterTab = p.oeffne();
  const geprueft = spaeter(), weiter = spaeter();
  p.halteNaechstesLesen(ALTER_SCHLUESSEL, () => { geprueft.freigeben(); return weiter.wartet; });
  const ladeversuch = alterTab.api.ladeStand();
  await geprueft.wartet;
  const aktuellerTab = p.oeffne();
  equal(await aktuellerTab.api.beginneNeuesSpiel({ ...LEERER_STAND, position: startposition }), true);
  const neuerStand = p.fassungen(1);
  weiter.freigeben();
  equal(await ladeversuch, null);
  equal(alterTab.api.fremderStand(), true);
  deepStrictEqual(p.fassungen(1), neuerStand);
  deepStrictEqual(await p.ablage.lies(ALTER_SCHLUESSEL), v1);
});

test('Nach Freigabe des Sitzungsspeichers übernimmt die Reise den geerbten Platz statt des neueren Profilstandards', async () => {
  const p = await profil();
  p.lokal.setItem(schluesselWahl, '2');
  const sitzung = speicher();
  sitzung.verweigere = '2';
  const alt = p.oeffne(sitzung, new URL('https://brachland.test/?region=fahlmoos'));
  deepStrictEqual(await alt.api.ladeStand(), ziel);
  equal(sitzung.getItem(schluesselWahl), null);
  p.lokal.setItem(schluesselWahl, '1');
  sitzung.verweigere = undefined;
  const nach = new URL('https://brachland.test/?region=oental');
  equal(alt.seitennavigation.beginneReise(), true);
  nach.search = vermerkeReise(sitzung, nach, { platz: alt.api.aktiverPlatz(), von: ziel.region, nach: quelle.region }, 'zurueck');
  const neu = p.oeffne(sitzung, nach);
  equal(neu.api.aktiverPlatz(), 2);
  const geladen = await neu.api.ladeStand();
  deepStrictEqual(geladen, ziel);
  equal(pruefeReise(sitzung, nach, { platz: neu.api.aktiverPlatz(), nach: quelle.region, standregion: geladen?.region })?.art, 'offen');
});

test('Bedienhilfen bleiben beim Platzwechsel aktiv, die alte Reise und der alte Kartenort nicht', async () => {
  const p = await profil();
  const alt = p.oeffne(speicher(), new URL('https://brachland.test/?controller=1&region=oental&reise=alt&aktionsblick=1#karte'));
  await alt.api.ladeStand();
  deepStrictEqual(await alt.api.wechsleSpielplatz(2, ohneSchreibkette, bekannt), { ok: true });
  equal(alt.adresse.href, 'https://brachland.test/?controller=1&aktionsblick=1');
  const neu = p.oeffne(alt.sitzung, new URL(alt.adresse));
  await starteSpiel(neu.adresse, neu.api.leseWiederaufnahmeRegion, async id => bekannt(id),
    pfad => { neu.adresse.href = new URL(pfad, neu.adresse).href; }, async () => {});
  equal(neu.adresse.search, '?controller=1&aktionsblick=1&region=fahlmoos');
  deepStrictEqual(await neu.api.ladeStand(), ziel);
});
