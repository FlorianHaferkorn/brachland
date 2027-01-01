import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { Oekonomie, Ort, Region, Revierkarte, SpielstandDaten } from '../src/data/schema.js';
import { starteSpiel } from '../src/start.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { adresseFuer, ankunft, regionAusSuche } from '../src/spiel/region.js';
import { baueRevierwelt, ladungNachRast, masseAus, regelnAus } from '../src/spiel/reviere.js';
import { ladePlatz, schluessel, schreibePlatz, verpacke, type Ablage } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import * as Wiederaufnahme from '../src/spiel/wiederaufnahme.js';
import { spielstartAdresse } from '../src/spieler/controller.js';
import { neueTauchluft } from '../src/spieler/tauchen.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const oental = Region.parse(lies('content/regions/oental.json'));
const fahlmoos = Region.parse(lies('content/regions/fahlmoos.json'));
const torfstadel = Ort.parse(lies('content/orte/torfstadel.json'));
const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const reviere = baueRevierwelt([oental, fahlmoos].map(r => Revierkarte.parse(lies(`content/reviere/${r.id}.json`))), [oental, fahlmoos]);
// Sichtbarer Rückkehrstand mit fortgeschrittenem Bestand. Die ältere Rast liegt weiterhin im Moor.
const quelle: Spielstand = { ...LEERER_STAND, position: [215, -312], letzteZuflucht: torfstadel.id,
  fragmente: ['stauwehr', 'absetzbecken'], beutel: { tauchzeug: 1, kraeutersud: 3 },
  tauchluft: { liter: 71, fuellung: 2 }, talwandel: true, geheilt: ['brutmutter'] };
const aktuell = schluessel(1, 'aktuell');
const rast = schluessel(1, 'rast');

function parse(pfad: string) {
  return ts.createSourceFile(pfad, readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
}

function dekl(teile: readonly ts.Statement[], name: string) {
  const auswahl = teile.filter(s => (ts.isFunctionDeclaration(s) && s.name?.text === name)
    || (ts.isVariableStatement(s) && s.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name)));
  strictEqual(auswahl.length, 1, 'Quellanker ' + name);
  return auswahl[0].getText().replace(/^export /, '');
}

const main = parse('src/main.tsx').statements;
const app = main.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App')?.body?.statements;
ok(app);
const spielstand = parse('src/spiel/spielstand.ts').statements;
const autosave = app.filter(s => ts.isExpressionStatement(s) && s.getText().startsWith('sichereStillRef.current = '));
strictEqual(autosave.length, 1);
const ankunftseffekt = app.filter((s): s is ts.ExpressionStatement => ts.isExpressionStatement(s) && s.getText().includes('reise = pruefeReise('));
strictEqual(ankunftseffekt.length, 1);
const ankunftsaufruf = ankunftseffekt[0].expression;
ok(ts.isCallExpression(ankunftsaufruf) && ts.isArrowFunction(ankunftsaufruf.arguments[0]));
const ladeeffekt = app.filter(s => ts.isExpressionStatement(s) && s.getText().includes('ladeStand(kartenregion).then'));
strictEqual(ladeeffekt.length, 1);
const laden = ladeeffekt[0].getText().match(/const kartenregion = [^;]+;/)?.[0];
ok(laden);
const aufrufer = ts.transpileModule(`
  ${['platzbasis', 'letzterLadeversuch', 'hatEinstiegGeprueft', 'fremdeSchreibung', 'fremderStand',
    'letzteMeldungen', 'problem', 'hoerer', 'speicherproblem', 'ladeStand', 'leseWiederaufnahmeRegion',
    'reisebeleg', 'schreibeBestaetigt', 'schreibeMitPlatzbeleg'].map(n => dekl(spielstand, n)).join('\n')}
  ${['schreibeImDokument', 'letzteSchreibung', 'speichereImDokument'].map(n => dekl(main, n)).join('\n')}
  ${['bereinigeAufwachverlauf', 'geheHinueber', 'verwerfeOffeneReise', 'standMit', 'speichereStand', 'raste'].map(n => dekl(app!, n)).join('\n')}
  ${autosave[0].getText()}
  ({ ladeStand() { ${laden} return ladeStand(kartenregion); }, leseWiederaufnahmeRegion, fremderStand, autosave: sichereStillRef.current, raste,
    geheHinueber, verwerfeOffeneReise, ankommen: ${ankunftsaufruf.arguments[0].getText()},
    schreibende: () => letzteSchreibung });
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

type Aufrufer = {
  ladeStand(region?: string): Promise<Spielstand | null>;
  leseWiederaufnahmeRegion(): Promise<string | null | undefined>;
  fremderStand(): boolean;
  autosave(): void;
  raste(): void;
  geheHinueber(nach: string): Promise<boolean>;
  verwerfeOffeneReise(): false | void;
  ankommen(): void;
  schreibende(): Promise<void>;
};

function spaeter<T>() {
  let freigeben!: (wert: T) => void;
  const wartet = new Promise<T>(resolve => { freigeben = resolve; });
  return { wartet, freigeben };
}

function profil() {
  const roh = new Map<string, unknown>([
    [aktuell, verpacke(quelle, new Date('2026-12-17T03:59:00Z'))],
    [rast, verpacke({ ...quelle, region: fahlmoos.id, position: [-538, 578] }, new Date('2026-12-17T03:58:00Z'))],
  ]);
  const sitzung = new Map<string, string>();
  let schreibungen = 0;
  let vorNaechsterSchreibung: (() => Promise<void>) | undefined;
  let verweigereZiel = false;
  const ablage: Ablage = {
    lies: async k => structuredClone(roh.get(k)),
    schreibe: async (k, h) => { roh.set(k, structuredClone(h)); },
    schluessel: async () => [...roh.keys()],
  };
  const sessionStorage = {
    getItem: (k: string) => sitzung.get(k) ?? null,
    setItem: (k: string, v: string) => { sitzung.set(k, v); },
    removeItem: (k: string) => { sitzung.delete(k); },
  };
  let dokumentnr = 0;

  async function oeffne(adresse: string) {
    const location = new URL(adresse, 'https://brachland.test/');
    const seitennavigation = Wiederaufnahme.neueSeitennavigation(() => {});
    seitennavigation.uebernimmDokument(sessionStorage, `doc-${++dokumentnr}`);
    let ankunftFehler = false;
    const region = regionAusSuche(location.search) === fahlmoos.id ? fahlmoos : oental;
    const umfeld = {
      ...Wiederaufnahme, spielstartAdresse, seitennavigation, ablage, location, sessionStorage, LADEN: 'spielstand',
      hole: async () => ({ count: async () => roh.size }), URLSearchParams, console,
      ladePlatz, ergaenzeStand, schreibePlatz, verpacke, schluessel, SpielstandDaten, LEERER_STAND, neueRastschreibung,
      spielplatz: { hatLesbareWahl: () => true, schreibe: async <T>(fn: (platz: 1) => Promise<T>) => await fn(1) },
      async schreibePaar(a: string, r: string, h: ReturnType<typeof verpacke>, raste: boolean,
        erwartet?: Map<string, string | undefined>) {
        const vorher = vorNaechsterSchreibung;
        vorNaechsterSchreibung = undefined;
        await vorher?.();
        if (erwartet && [...erwartet].some(([k, v]) => JSON.stringify(roh.get(k)) !== v)) return false;
        if (verweigereZiel && h.spiel.region === fahlmoos.id) throw new DOMException('Fixture-Commit abgebrochen', 'AbortError');
        roh.set(a, structuredClone(h));
        if (raste || !roh.has(r)) roh.set(r, structuredClone(h));
        schreibungen++;
        return true;
      },
      AKTIVE_REGION: region.id, REGION: region, MESSADRESSE: false, KAMPFPLATZ: false, BEWOHNER_AN: false, mitUhr: (s: unknown) => s, lebensvorrat: { current: 1 }, ausStand, mitVorrat, VOLL, sturz, saalgehen: { current: false }, ORTSPARAMETER: new URLSearchParams(location.search),
      REGENT_ID: region.regent, ORTE: new Map([[torfstadel.id, torfstadel]]),
      REVIERWELT: reviere, REVIERREGELN: regeln,
      adresseFuer, ankunft, regionsMasse: masseAus, fahlmoosAnkunftshinweis: () => undefined,
      reviereBeiRast, markenFassung, markenLadung, ladungNachRast, neueTauchluft, BEWEGUNG,
      stand: LEERER_STAND, standRef: { current: LEERER_STAND }, tauchluft: { current: neueTauchluft() },
      welt: { bbox: region.bbox }, fehler: false, geladenerPlatz: { current: undefined as number | undefined },
      offeneReise: { current: undefined }, ankunftSchreibt: { current: false }, ankunftOffen: location.searchParams.has('reise'),
      ankunftFehler: false, sichereStillRef: { current: undefined }, rastSchreibt: { current: false },
      aufwachSperre: { current: false }, ausstehendeUmweltniederlage: { current: null },
      kampfLaeuftRef: { current: false }, weltKampfRef: { current: null },
      teamRef: { current: [] }, erfahrungRef: { current: [] },
      spielerRef: { current: { position: { x: 8, z: 13 } } }, spielerSprung: { current: null },
      ortOffen: torfstadel.id, aktiverPlatz: () => 1, useCallback: <T>(fn: T) => fn,
      history: {
        state: null as unknown,
        replaceState(wert: unknown, _titel: string, pfad?: string) {
          this.state = structuredClone(wert);
          if (pfad) location.href = new URL(pfad, location).href;
        },
      },
      setAnkunftFehler(fehler: boolean) { ankunftFehler = fehler; umfeld.ankunftFehler = fehler; },
      setAnkunftOffen(offen: boolean) { umfeld.ankunftOffen = offen; },
      setStand(stand: Spielstand) { umfeld.stand = stand; },
      setTeam: () => {}, schliesseOrtsfenster: () => {}, setHinweis: () => {}, setLehrblick: () => {}, setRastmeldung: () => {},
    };
    const api = runInNewContext(aufrufer, umfeld) as Aufrufer;
    await starteSpiel(location, api.leseWiederaufnahmeRegion, async id => id === fahlmoos.id,
      (pfad, v) => umfeld.history.replaceState(v, '', pfad), async () => {
        const karte = regionAusSuche(location.search) === fahlmoos.id ? fahlmoos : oental;
        umfeld.REGION = karte;
        umfeld.AKTIVE_REGION = karte.id;
        umfeld.REGENT_ID = karte.regent;
        umfeld.welt = { bbox: karte.bbox };
        umfeld.ORTSPARAMETER = new URLSearchParams(location.search);
        const s = await api.ladeStand();
        if (s) {
          umfeld.standRef.current = s;
          umfeld.stand = s;
          umfeld.geladenerPlatz.current = 1;
          umfeld.tauchluft.current = neueTauchluft(s.tauchluft);
        }
      });
    return { api, location, umfeld, async ankommen() { api.ankommen(); await api.schreibende(); return !ankunftFehler; } };
  }

  return {
    oeffne, schreibungen: () => schreibungen,
    fassungen: () => structuredClone([roh.get(aktuell), roh.get(rast)]),
    fehlerAmZiel: (sperre: boolean) => { verweigereZiel = sperre; },
    haltePosition() {
      const begonnen = spaeter<void>(), weiter = spaeter<void>();
      vorNaechsterSchreibung = () => { begonnen.freigeben(); return weiter.wartet; };
      return { begonnen: begonnen.wartet, fortsetzen: () => weiter.freigeben() };
    },
  };
}

async function pruefeAlteAdresse() {
  const p = profil();
  const vor = p.fassungen();
  const alt = await p.oeffne('/?region=fahlmoos');
  strictEqual(alt.location.search, '?region=fahlmoos');
  deepStrictEqual(alt.umfeld.stand, quelle);
  alt.api.autosave();
  await alt.api.schreibende();
  deepStrictEqual(p.fassungen(), vor, 'Der Still-Autosave erkennt die fremde Karte schon in Main');
  const [sued, west, nord, ost] = fahlmoos.bbox;
  const { breite, tiefe } = masseAus(fahlmoos.bbox);
  const [lat, lon] = torfstadel.ort;
  alt.umfeld.spielerRef.current.position = {
    x: ((lon - west) / (ost - west) - 0.5) * breite,
    z: ((nord - lat) / (nord - sued) - 0.5) * tiefe,
  };
  alt.api.raste();
  await alt.api.schreibende();
  deepStrictEqual(p.fassungen(), vor, 'Die Rast auf einer alten Zieladresse darf keine Quellfassung ersetzen');
  strictEqual(alt.api.fremderStand(), true);
}

test('Eine alte unmarkierte Fahlmoos-Adresse kann nach der Rückkehr den Œntaler Stand nicht durch eine Rast versetzen', async () => {
  await pruefeAlteAdresse();
});

test('Offene Quellposition, Zielabbruch und Wiederholungsfahrt lassen keine alte Dokumentposition durch', async () => {
  const p = profil();
  const ursprung = await p.oeffne('/');
  const warten = p.haltePosition();
  ursprung.api.autosave();
  await warten.begonnen;
  const aufbruch = ursprung.api.geheHinueber(fahlmoos.id);
  strictEqual(ursprung.location.search, '', 'Der Aufbruch wartet auf den bereits eingereihten Positionsauftrag');
  warten.fortsetzen();
  strictEqual(await aufbruch, true);
  const nachQuelle = p.fassungen();
  const ankunftsadresse = ursprung.location.href;
  p.fehlerAmZiel(true);
  const ziel = await p.oeffne(ankunftsadresse);
  strictEqual(await ziel.ankommen(), false);
  ursprung.api.autosave();
  ziel.api.autosave();
  await Promise.all([ursprung.api.schreibende(), ziel.api.schreibende()]);
  deepStrictEqual(p.fassungen(), nachQuelle);
  ziel.api.verwerfeOffeneReise();
  const zurueck = await p.oeffne('/');
  deepStrictEqual(zurueck.umfeld.stand, { ...quelle, position: [8, 13] });
  strictEqual(p.schreibungen(), 1);
  deepStrictEqual(p.fassungen(), nachQuelle);

  p.fehlerAmZiel(false);
  strictEqual(await zurueck.api.geheHinueber(fahlmoos.id), true);
  const wiederholung = await p.oeffne(zurueck.location.href);
  strictEqual(await wiederholung.ankommen(), true);
  const nachZiel = p.fassungen();
  const zielReload = await p.oeffne('/');
  strictEqual(zielReload.location.search, '?region=fahlmoos');
  const { breite, tiefe } = masseAus(fahlmoos.bbox);
  deepStrictEqual(zielReload.umfeld.stand, { ...quelle, region: fahlmoos.id,
    position: ankunft(fahlmoos, oental.id, breite, tiefe) });
  ursprung.api.autosave();
  ziel.api.autosave();
  zurueck.api.autosave();
  await Promise.all([ursprung.api.schreibende(), ziel.api.schreibende(), zurueck.api.schreibende()]);
  strictEqual(p.schreibungen(), 2);
  deepStrictEqual(p.fassungen(), nachZiel);
  deepStrictEqual(nachZiel[1], nachQuelle[1]);
});
