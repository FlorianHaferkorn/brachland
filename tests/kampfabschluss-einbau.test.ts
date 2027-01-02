import { neueTauchluft } from '../src/spieler/tauchen.js';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
/** D620. Reale React-Commits der Spielaufrufer ohne gerenderte Elemente oder Browser. */
import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { act, createElement, StrictMode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { Oekonomie, Ort, Region, Revierkarte } from '../src/data/schema.js';
import { neuerKampfabschluss, type Kampfabschluss } from '../src/kampf/kampfabschluss.js';
import { kampfbericht, type Kampfbericht } from '../src/kampf/kampfende.js';
import { FUCHS, SPIELERIN, neueMarke, neuerKaempfer, type Kampfwelt } from '../src/kampf/echtzeit.js';
import { folgenDerBegegnung, materialVonGetoeteten, teileBeute, SCHMIEDE_WAEHRUNG } from '../src/spiel/begegnungen.js';
import { neueRastschreibung, uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { adresseFuer } from '../src/spiel/region.js';
import { baueRevierwelt, ladungNachRast, regelnAus, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { ladePlatz, schluessel, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import * as Wiederaufnahme from '../src/spiel/wiederaufnahme.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { koerperFolge } from '../src/spieler/bewegung.js';

const ort = Ort.parse(JSON.parse(readFileSync(new URL('../content/orte/torfstadel.json', import.meta.url), 'utf8')));
const saal = Ort.parse(JSON.parse(readFileSync(new URL('../content/orte/terrasse-saal.json', import.meta.url), 'utf8')));
const liesInhalt = (pfad: string) => JSON.parse(readFileSync(new URL('../content/' + pfad, import.meta.url), 'utf8'));
const regeln = regelnAus(Oekonomie.parse(liesInhalt('oekonomie.json')));
const oental = Region.parse(liesInhalt('regions/oental.json'));
const revierwelt = baueRevierwelt([Revierkarte.parse(liesInhalt('reviere/oental.json'))], [oental]);
const aufwachpunkt = () => [54, 89, 0] as const;
const quelle: Spielstand = {
  ...LEERER_STAND, region: 'oental', letzteZuflucht: ort.id, position: [42, 87], talwandel: true,
  beutel: { kraeutersud: 1 }, marke: { ladung: 4 },
};

function datei(pfad: string) {
  return ts.createSourceFile(pfad, readFileSync(new URL(pfad, import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest, true, pfad.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function genauEins<T extends ts.Node>(teile: readonly T[], pass: (teil: T) => boolean, name: string) {
  const treffer = teile.filter(pass);
  strictEqual(treffer.length, 1, 'Quellanker: ' + name);
  return treffer[0].getText();
}

function deklaration(teile: readonly ts.Statement[], name: string) {
  return genauEins(teile, teil => ts.isVariableStatement(teil) && teil.declarationList.declarations.some(d =>
    ts.isIdentifier(d.name) ? d.name.text === name
      : ts.isArrayBindingPattern(d.name) && d.name.elements.some(e => ts.isBindingElement(e) && e.name.getText() === name)), name);
}

function inFunktion(datei: ts.SourceFile, name: string) {
  const funktion = datei.statements.find((s): s is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(s) && s.name?.text === name);
  ok(funktion?.body, name);
  return funktion.body.statements;
}

const main = datei('../src/main.tsx');
const app = inFunktion(main, 'App');
const kampfplatz = inFunktion(datei('../src/kampf/Kampfplatz.tsx'), 'KampfplatzKern');
const spielstand = datei('../src/spiel/spielstand.ts');

function prop(name: string | string[], filter = (_ausdruck: string) => true): string {
  const namen = typeof name === 'string' ? [name] : name;
  const ausdrucke: string[] = [];
  function besuche(teil: ts.Node) {
    if (ts.isJsxAttribute(teil) && namen.includes(teil.name.getText())
      && teil.initializer && ts.isJsxExpression(teil.initializer) && teil.initializer.expression) {
      const ausdruck = teil.initializer.expression.getText();
      if (filter(ausdruck)) ausdrucke.push(ausdruck);
    }
    ts.forEachChild(teil, besuche);
  }
  besuche(main);
  strictEqual(ausdrucke.length, 1, 'App-Prop: ' + name);
  return ausdrucke[0];
}

function zuweisung(name: string) {
  return genauEins(app, s => ts.isExpressionStatement(s) && ts.isBinaryExpression(s.expression)
    && s.expression.left.getText() === name, name);
}

const beschriebeneAufrufer = ts.transpileModule(`
  ${genauEins(spielstand.statements, s => ts.isFunctionDeclaration(s) && s.name?.text === 'schreibeMitPlatzbeleg', 'schreibeMitPlatzbeleg')}
  ${genauEins(spielstand.statements, s => ts.isFunctionDeclaration(s) && s.name?.text === 'reisebeleg', 'reisebeleg').slice('export '.length)}
  ${genauEins(spielstand.statements, s => ts.isFunctionDeclaration(s) && s.name?.text === 'schreibeBestaetigt', 'schreibeBestaetigt').slice('export '.length)}
  let problem = null;
  const hoerer = new Set();
  ${deklaration(spielstand.statements, 'speicherproblem').slice('export '.length)}
  ${['schreibeImDokument', 'letzteSchreibung', 'speichereImDokument'].map(n => deklaration(main.statements, n)).join('\n')}

  function Leser({ abschluss, aufstellung }) {
    const welt = useRef(kampfwelt);
    ${genauEins(kampfplatz, s => ts.isExpressionStatement(s) && s.getText().includes('abschluss?.bindeLeser'), 'Leserbindung')}
    return null;
  }

  return function AppProbe() {
    ${['tauchluft', 'speichereStand'].map(n => deklaration(app, n)).join('\n')}
    const [stand, setStand] = useState(grundstand);
    const [ortOffen, setOrtOffen] = useState(null);
    const setTeam = () => {}, setRastmeldung = () => {};
    const schliesseOrtsfenster = () => setOrtOffen(null);
    const begegnung = null, regentKampf = null;
    const weltRef = useRef({});
    const geladenerPlatz = useRef(platz);
    const spielerRef = useRef({ position: livePosition });
    const teamRef = useRef([]);
    const erfahrungRef = useRef([]);
    const sichereRef = useRef(null);
    const ankunftOffen = false, ankunftFehler = false;
    const liegenRef = { current: null };
    ${[
      'standRef', 'aufwachziel', 'aufwachFahrt', 'aufwachSperre', 'aufwachFehler', 'hinweis', 'weltKampf', 'weltKampfRef', 'kampfStand',
      'ausstehendeUmweltniederlage', 'umweltniederlage', 'lagerRuhe', 'spielerSprung', 'kampfLaeuftRef', 'sichereStillRef',
      'starteWeltkampf', 'bereinigeAufwachverlauf', 'geheHinueber', 'wacheAuf', 'sichereUmweltniederlage',
      'kampfVorbei', 'koerperFolgeMelden', 'standMit', 'sichere', 'meldeBegegnungRef', 'rastSchreibt', 'raste', 'kampfMarke',
    ].map(n => deklaration(app, n)).join('\n')}
    ${[
      'standRef.current', 'kampfLaeuftRef.current', 'sichereRef.current', 'meldeBegegnungRef.current', 'sichereStillRef.current',
    ].map(zuweisung).join('\n')}
    ${genauEins(app, s => ts.isExpressionStatement(s) && s.getText().includes('geheHinueber(aufwachziel.region'), 'Aufwacheffekt')}
    ${genauEins(app, s => ts.isExpressionStatement(s) && s.getText().includes('sichereUmweltniederlage(umweltniederlage, stand)'), 'Layouteffekt')}
    useLayoutEffect(() => zeige({
      stand, weltKampf, hinweis, aufwachFehler, aufwachziel, starteWeltkampf, raste, setOrtOffen, kampfMarke,
      koerper: ${prop('onKoerper')}, ende: ${prop('kampfEnde')},
      rueckzug: ${prop('kampfRueckzug')},
      retry: ${prop(['onClick', 'onErneut'], s => s.includes("speicherproblem() === 'aktuell'"))},
      stillSichern: sichereStillRef.current,
      sprungQuittieren: () => { spielerSprung.current = null; },
      schreibenFertig: () => letzteSchreibung,
    }));
    return weltKampf ? createElement(Leser, { key: weltKampf.abschluss.kennung,
      abschluss: ${prop('kampfAbschluss')}, aufstellung: weltKampf.aufstellung }) : null;
  };
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

type WeltkampfDaten = {
  id: string;
  aufstellung: string[];
  beute: Record<string, number>;
  stufe: number;
  nacht: boolean;
  wild?: { id: string; kreatur: string };
};
type AppSicht = {
  stand: Spielstand;
  weltKampf: (WeltkampfDaten & { abschluss: Kampfabschluss }) | null;
  hinweis: string | null;
  aufwachFehler: boolean;
  aufwachziel: { ort: string; region: string } | null;
  starteWeltkampf: (daten: WeltkampfDaten) => boolean;
  raste: () => void;
  setOrtOffen: (id: string) => void;
  kampfMarke?: { ladung: number };
  koerper: (art: 'sturz' | 'kaelte', leben: number) => void;
  ende?: (sieg: boolean, bericht: Kampfbericht) => void;
  rueckzug?: (meldung: { art: 'rueckzug' }) => void;
  retry: () => void;
  stillSichern: () => void;
  sprungQuittieren: () => void;
  schreibenFertig: () => Promise<void>;
};

function welt(): Kampfwelt {
  const fuchs = neuerKaempfer('fuchs-1', FUCHS, 142, 87);
  fuchs.phase = 'gefallen';
  fuchs.ausgang = 'gereinigt';
  const marke = neueMarke();
  marke.ladung = 1;
  return { spielerin: neuerKaempfer('spielerin', SPIELERIN, 141, 87), gegner: [fuchs], marke, ziel: null };
}

const daten: WeltkampfDaten = { id: 'lager-probe', aufstellung: ['fuchs'], beute: { kraeutersud: 2 }, stufe: 1, nacht: false };

async function aufbauen(zuflucht = ort, anfang = quelle) {
  const satz = new Map<string, unknown>();
  const sperren = { schreiben: false, fahrt: false, warten: Promise.resolve() };
  const schreiben: Spielstand[] = [];
  const ablage: Ablage = {
    lies: async key => structuredClone(satz.get(key)),
    schreibe: async (key, wert) => { satz.set(key, structuredClone(wert)); },
    schluessel: async () => [...satz.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      await sperren.warten;
      if (sperren.schreiben) throw new DOMException('Fixture-Transaktion abgebrochen', 'AbortError');
      satz.set(aktuell, structuredClone(huelle));
      if (raste || !satz.has(rast)) satz.set(rast, structuredClone(huelle));
    },
  };
  await schreibePlatz(ablage, 1, { ...anfang, letzteZuflucht: zuflucht.id }, { rast: true });
  const start = await ladePlatz(ablage, 1, ergaenzeStand);
  if (start.art !== 'geladen') throw Error('Fixture-Startstand fehlt');

  const sitzungsdaten = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => sitzungsdaten.get(key) ?? null,
    setItem(key: string, wert: string) {
      if (sperren.fahrt && key === 'brachland.reise') throw Error('Fixture-Reiseabsicht schreibgeschützt');
      sitzungsdaten.set(key, wert);
    },
    removeItem: (key: string) => { sitzungsdaten.delete(key); },
  };
  const location = new URL('https://brachland.test/?region=oental');
  const seitennavigation = Wiederaufnahme.neueSeitennavigation(() => {});
  seitennavigation.uebernimmDokument(sessionStorage, 'quelle');
  const kampfwelt = welt(), lebensvorrat = { current: 1 };
  let sichtbar: AppSicht | undefined;

  const AppProbe = runInNewContext(`(function() { ${beschriebeneAufrufer} })()`, {
    ...Wiederaufnahme,
    useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, createElement, neueTauchluft, BEWEGUNG,
    neuerKampfabschluss, kampfbericht, neueRastschreibung, uebernimmRastErholung, koerperFolge,
    reviereBeiRast, markenFassung, markenLadung, ladungNachRast, REGENT_ID: oental.regent,
    REVIERREGELN: regeln, REVIERWELT: revierwelt, ORTSPARAMETER: new URLSearchParams(location.search), folgenDerBegegnung,
    materialVonGetoeteten, teileBeute, SCHMIEDE_WAEHRUNG, vermerkeBegegnung, adresseFuer, seitennavigation,
    schreibePlatz: async (...argumente: Parameters<typeof schreibePlatz>) => {
      schreiben.push(argumente[2]);
      return schreibePlatz(...argumente);
    },
    schreibePaar: async (...argumente: Parameters<NonNullable<Ablage['sicherePaar']>>) => {
      await ablage.sicherePaar!(...argumente);
      return true;
    },
    ablage, location, sessionStorage, URL, URLSearchParams, console,
    history: { state: null as unknown, replaceState(stand: unknown) { this.state = stand; } },
    livePosition: { x: 141, z: 87 }, grundstand: start.stand, platz: 1, aktiverPlatz: () => 1,
    spielplatz: { hatLesbareWahl: () => true, schreibe: (auftrag: (platz: 1) => Promise<unknown>) => auftrag(1) }, platzbasis: new Map(), fremderStand: () => false,
    AKTIVE_REGION: quelle.region, KAMPFPLATZ: false, BEWOHNER_AN: false, WETTER_AN: false, mitUhr: (s: unknown) => s, lebensvorrat, ausStand, mitVorrat, VOLL, sturz, saalgehen: { current: false }, OBERFLAECHE: true, MESSADRESSE: false, ZUFLUCHT_PROBE: undefined,
    ORTE: new Map([[zuflucht.id, zuflucht]]), aufwachpunkt, GEGENSTAENDE: new Map(), lagerOffen: () => true,
    kampfwelt, zeige: (sicht: AppSicht) => { sichtbar = sicht; },
  }) as () => null;

  // React DOM braucht für Komponenten ohne Host-Knoten nur den Wurzelcontainer.
  const dokument = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
  const globals = globalThis as Record<string, unknown>;
  const fenster = { document: dokument, HTMLIFrameElement: class {} };
  const dom = { document: dokument, window: fenster, IS_REACT_ACT_ENVIRONMENT: true };
  const vorher = Object.fromEntries(Object.keys(dom).map(key => [key, globals[key]]));
  Object.assign(globals, dom);
  const container = {
    nodeType: 1, tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: { ...dokument, defaultView: fenster }, addEventListener() {}, removeEventListener() {},
  };
  const wurzel = createRoot(container as unknown as Element);
  await act(() => wurzel.render(createElement(StrictMode, null, createElement(AppProbe))));
  return {
    kampfwelt, lebensvorrat, location, schreiben, sperren,
    sicht() { ok(sichtbar); return sichtbar; },
    fassungen() { return [satz.get(schluessel(1, 'aktuell')), satz.get(schluessel(1, 'rast'))]; },
    async laden() {
      const l = await ladePlatz(ablage, 1, ergaenzeStand);
      if (l.art !== 'geladen') throw Error('Fixture-Wiederaufnahme fehlt');
      return l.stand;
    },
    async ende() {
      await act(() => wurzel.unmount());
      for (const [key, wert] of Object.entries(vorher)) {
        if (wert === undefined) delete globals[key];
        else globals[key] = wert;
      }
    },
  };
}

test('Tod vor dem ersten Kampf-Szenen-Commit löst die Aufwachfahrt ohne Phantombericht aus', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const quelle = app.sicht();
  await act(() => {
    strictEqual(quelle.starteWeltkampf(daten), true);
    strictEqual(app.sicht().weltKampf, null);
    quelle.koerper('sturz', 0);
  });
  strictEqual(app.sicht().weltKampf, null);
  strictEqual(app.location.searchParams.get('aufwachen'), ort.id);
  strictEqual(app.schreiben.length, 0);
});

test('Direkt nach regulärem Sieg übernimmt der Tod keinen zweiten Bericht und fährt nach dem Save ab', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const rastVorher = structuredClone(app.fassungen()[1]);
  await act(() => { strictEqual(app.sicht().starteWeltkampf(daten), true); });
  const aktiv = app.sicht();
  const bericht = kampfbericht(app.kampfwelt, daten.aufstellung);
  ok(aktiv.ende);
  await act(() => {
    aktiv.ende?.(true, bericht);
    aktiv.koerper('kaelte', 0);
    aktiv.ende?.(true, bericht);
  });
  strictEqual(app.location.searchParams.get('aufwachen'), ort.id);
  const geladen = await app.laden();
  strictEqual(geladen.gereinigt.length, 1);
  strictEqual(geladen.begegnungen?.length, 1);
  strictEqual(geladen.marke?.ladung, 1);
  strictEqual(Object.keys(geladen.lagerSieg ?? {}).length, 1);
  strictEqual(geladen.beutel.kraeutersud, 3);
  deepStrictEqual(app.fassungen()[1], rastVorher);
});

test('Abgebrochener Ergebniscommit hält beide Hüllen. Retry schreibt einmal und erst danach fährt die Figur ab', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const vorher = structuredClone(app.fassungen());
  await act(() => { strictEqual(app.sicht().starteWeltkampf(daten), true); });
  app.sperren.schreiben = true;
  await act(() => app.sicht().koerper('kaelte', 0));
  strictEqual(app.sicht().aufwachFehler, true);
  ok(app.sicht().hinweis);
  strictEqual(app.location.search, '?region=oental');
  strictEqual(app.schreiben.length, 1);
  deepStrictEqual(app.fassungen(), vorher);
  strictEqual(app.sicht().stand.gereinigt.length, 1);
  await act(() => app.sicht().stillSichern());
  strictEqual(app.schreiben.length, 1);

  app.sperren.schreiben = false;
  let freigabe!: () => void;
  app.sperren.warten = new Promise(resolve => { freigabe = resolve; });
  try {
    await act(() => app.sicht().retry());
    strictEqual(app.location.search, '?region=oental');
    strictEqual(app.schreiben.length, 2);
    deepStrictEqual(app.fassungen(), vorher);
  } finally {
    await act(async () => { freigabe(); await app.sicht().schreibenFertig(); });
  }
  strictEqual(app.location.searchParams.get('aufwachen'), ort.id);
  const geladen = await app.laden();
  strictEqual(geladen.gereinigt.length, 1);
  strictEqual(geladen.begegnungen?.length, 1);
  strictEqual(geladen.marke?.ladung, 1);
  strictEqual(Object.keys(geladen.lagerSieg ?? {}).length, 0);
  deepStrictEqual(geladen.position, quelle.position);
  deepStrictEqual(app.fassungen()[1], vorher[1]);
});

test('Bei schreibgeschützter Fahrt bleibt der bestätigte Bericht erhalten und Retry schreibt ihn nicht erneut', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const rastVorher = structuredClone(app.fassungen()[1]);
  await act(() => { strictEqual(app.sicht().starteWeltkampf(daten), true); });
  app.sperren.fahrt = true;
  await act(() => app.sicht().koerper('kaelte', 0));
  strictEqual(app.sicht().aufwachFehler, true);
  ok(app.sicht().hinweis);
  strictEqual(app.location.search, '?region=oental');
  strictEqual(app.schreiben.length, 1);
  const vorher = structuredClone(app.fassungen());
  strictEqual((await app.laden()).gereinigt.length, 1);
  deepStrictEqual(vorher[1], rastVorher);
  app.sperren.fahrt = false;
  await act(() => app.sicht().retry());
  strictEqual(app.location.searchParams.get('aufwachen'), ort.id);
  strictEqual(app.schreiben.length, 1);
  deepStrictEqual(app.fassungen(), vorher);
});

test('Eine Umweltniederlage direkt nach regulärer Niederlage speichert die lokale Aufwachposition nicht zweimal', async () => {
  async function speichereNiederlage(umwelt: boolean) {
    const app = await aufbauen(saal);
    try {
      await act(() => { strictEqual(app.sicht().starteWeltkampf(daten), true); });
      const aktiv = app.sicht();
      app.kampfwelt.spielerin.phase = 'gefallen';
      const bericht = kampfbericht(app.kampfwelt, daten.aufstellung);
      ok(aktiv.ende);
      await act(() => {
        aktiv.ende?.(false, bericht);
        if (umwelt) aktiv.koerper('kaelte', 0);
      });
      const stand = await app.laden();
      deepStrictEqual(stand.position, aufwachpunkt().slice(0, 2));
      strictEqual(stand.gereinigt.length, 1);
      strictEqual(stand.begegnungen?.length, 1);
      strictEqual(stand.marke?.ladung, 1);
      strictEqual(app.location.search, '?region=oental');
      const vorher = app.schreiben.length;
      if (umwelt) {
        await act(() => {
          // Entspricht dem Leeren des Auftrags durch Spieler beim nächsten Frame.
          app.sicht().sprungQuittieren();
          app.sicht().koerper('kaelte', 0);
        });
        ok(app.schreiben.length > vorher, 'Ein späteres Ereignis nach Quittierung kann erneut aufwachen');
      }
      return vorher;
    } finally {
      await app.ende();
    }
  }
  strictEqual(await speichereNiederlage(true), await speichereNiederlage(false), 'Der Folgeimpuls darf keinen weiteren Schreibauftrag verursachen');
});

test('D1365: Eine Niederlage ohne Zuflucht lässt die Figur stehen, aber nicht mit 0 Leben', async t => {
  const app = await aufbauen({ ...saal, id: '' });
  t.after(() => app.ende());
  await act(() => { strictEqual(app.sicht().starteWeltkampf(daten), true); });
  app.kampfwelt.spielerin.phase = 'gefallen';
  app.lebensvorrat.current = 0;
  const bericht = kampfbericht(app.kampfwelt, daten.aufstellung);
  await act(() => { app.sicht().ende?.(false, bericht); });
  strictEqual(app.lebensvorrat.current, VOLL);
  strictEqual(app.sicht().weltKampf, null);
  strictEqual(app.location.search, '?region=oental');
  ok(app.sicht().hinweis?.includes('Zurückgeschlagen'));
});

const tier = { id: 'spuerfuchs:qa:1', kreatur: 'spuerfuchs' };
const wild = { ...daten, id: tier.id, wild: tier };

test('Echter Wildrückzug beendet den Kampf ohne Aufwachen, Beute oder Zähleintrag', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const rastVorher = structuredClone(app.fassungen()[1]);
  app.kampfwelt.gegner[0].phase = 'bereit';
  app.kampfwelt.gegner[0].ausgang = undefined;
  await act(() => { strictEqual(app.sicht().starteWeltkampf(wild), true); });
  const aktiv = app.sicht();
  ok(aktiv.weltKampf);
  const abschluss = aktiv.weltKampf.abschluss;
  const bericht = kampfbericht(app.kampfwelt, wild.aufstellung);
  ok(aktiv.rueckzug);
  const melden = aktiv.rueckzug;
  await act(async () => {
    abschluss.meldeRueckzug(() => true, melden);
    abschluss.meldeRueckzug(() => true, melden);
    await Promise.resolve();
    aktiv.ende?.(true, bericht);
  });
  strictEqual(app.sicht().weltKampf, null);
  strictEqual(app.location.search, '?region=oental');
  const geladen = await app.laden();
  deepStrictEqual(geladen.position, [141, 87]);
  deepStrictEqual(geladen.beutel, quelle.beutel);
  deepStrictEqual(geladen.lagerSieg, quelle.lagerSieg);
  strictEqual(geladen.gereinigt.length, 0);
  strictEqual(geladen.besiegt.length, 0);
  strictEqual(geladen.begegnungen.length, 0);
  deepStrictEqual(geladen.gesehen, [tier.kreatur]);
  strictEqual(geladen.marke.ladung, 1);
  deepStrictEqual(app.fassungen()[1], rastVorher);
});

test('Gleichzeitige Umweltniederlage bewahrt den Wildbericht genau einmal vor der Aufwachfahrt', async t => {
  const app = await aufbauen();
  t.after(() => app.ende());
  const rastVorher = structuredClone(app.fassungen()[1]);
  await act(() => { strictEqual(app.sicht().starteWeltkampf(wild), true); });
  const aktiv = app.sicht();
  ok(aktiv.rueckzug);
  ok(aktiv.weltKampf);
  const abschluss = aktiv.weltKampf.abschluss;
  const melden = aktiv.rueckzug;
  await act(async () => {
    abschluss.meldeRueckzug(() => true, melden);
    aktiv.koerper('kaelte', 0);
    await Promise.resolve();
    aktiv.ende?.(true, kampfbericht(app.kampfwelt, wild.aufstellung));
  });
  strictEqual(app.sicht().weltKampf, null);
  strictEqual(app.location.searchParams.get('aufwachen'), ort.id);
  const geladen = await app.laden();
  strictEqual(geladen.marke.ladung, 1);
  deepStrictEqual(geladen.gereinigt, [tier.id]);
  strictEqual(geladen.begegnungen.length, 1);
  strictEqual(geladen.begegnungen[0].gegnerId, tier.id);
  deepStrictEqual(geladen.beutel, quelle.beutel);
  deepStrictEqual(app.fassungen()[1], rastVorher);
});

test('Ein Wildkampf lädt seine Marke erst nach der bestätigten zweiten Rast', async t => {
  const app = await aufbauen(saal, { ...quelle, marke: { ladung: 0 } });
  t.after(() => app.ende());
  app.kampfwelt.gegner[0].phase = 'bereit';
  app.kampfwelt.gegner[0].ausgang = undefined;

  app.sperren.schreiben = true;
  await act(() => app.sicht().setOrtOffen(saal.id));
  await act(async () => { app.sicht().raste(); await app.sicht().schreibenFertig(); });
  strictEqual((await app.laden()).marke.ladung, 0);
  app.sperren.schreiben = false;

  let freigabe!: () => void;
  app.sperren.warten = new Promise(resolve => { freigabe = resolve; });
  let vorzeitig = false;
  const starteKampf = () => app.sicht().starteWeltkampf(wild);
  const ladeKampfmarke = () => {
    const { kampfMarke } = app.sicht();
    ok(kampfMarke && app.kampfwelt.marke);
    app.kampfwelt.marke.ladung = kampfMarke.ladung;
  };
  try {
    await act(() => app.sicht().setOrtOffen(saal.id));
    await act(() => app.sicht().raste());
    await act(() => { vorzeitig = starteKampf(); });
    if (vorzeitig) ladeKampfmarke();
  } finally {
    await act(async () => { freigabe(); await app.sicht().schreibenFertig(); });
  }
  const voll = markenFassung(quelle);
  strictEqual((await app.laden()).marke.ladung, voll);
  if (!vorzeitig) {
    await act(() => { strictEqual(starteKampf(), true); });
    ladeKampfmarke();
  }

  const aktiv = app.sicht();
  ok(aktiv.rueckzug);
  const rastVorher = structuredClone(app.fassungen()[1]);
  await act(() => aktiv.rueckzug?.({ art: 'rueckzug' }));
  strictEqual(app.sicht().weltKampf, null);
  const geladen = await app.laden();
  strictEqual(geladen.marke.ladung, voll, 'Ein Rückzug ohne Verbrauch bewahrt die bestätigte Füllung');
  deepStrictEqual(app.fassungen()[1], rastVorher);
  strictEqual(vorzeitig, false);
});
