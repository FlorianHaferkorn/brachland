import './alteregel.js';
import { neueTauchluft } from '../src/spieler/tauchen.js';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { STANDARD_HELD } from '../src/spieler/held.js';
/** Spielaufrufer der Reise an echten React-Commits, mit isolierten Hüllen und Cache. */
import { deepStrictEqual, doesNotMatch, match, ok, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { act, createElement, StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { Auftrag, Fragment, Gegenstand, Oekonomie, Ort, Regent, Region, Revierkarte, SpielstandDaten } from '../src/data/schema.js';
import { starteSpiel } from '../src/start.js';
import { molchweg, nordhangMolche, reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { fahlmoosAnkunftshinweis } from '../src/spiel/fahlmoos-einstieg.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { ergaenzeOentalProben } from '../src/spiel/oental-probenstand.js';
import { oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { neueRastschreibung, uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { adresseFuer, ankunft, nachbarAn, randSeite, type Seite } from '../src/spiel/region.js';
import { baueRevierwelt, ladungNachRast, masseAus, regelnAus, vermerkeBegegnung, werteRastAus } from '../src/spiel/reviere.js';
import { ALTER_SCHLUESSEL, ladePlatz, schluessel, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import * as Wiederaufnahme from '../src/spiel/wiederaufnahme.js';
import { spielstartAdresse } from '../src/spieler/controller.js';
import { Aufwachwahl } from '../src/ui/aufwachbedienung.js';
import { RegentenEingabe, regentenAktionen } from '../src/ui/regentenEingabe.js';
import { entpackeWelt } from '../src/world/osm.js';
import { saalgangAn } from '../src/world/saalgang.js';
import { beiGeber, holeAb, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { fahlmoosNordhangweg } from '../src/spiel/fahlmoos-wegtext.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { sichtbaresReiseangebot, type Reiseangebot } from '../src/ui/reiseEingabe.js';
import molche from '../content/fahlmoos-zuwanderung.json';
import { wehrteam, wehrweg } from '../tools/mess/wehrkampf.mjs';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const oental = Region.parse(lies('content/regions/oental.json'));
const fahlmoos = Region.parse(lies('content/regions/fahlmoos.json'));
const regent = Regent.parse(lies('content/regenten/flussvater.json'));
const saal = Ort.parse(lies('content/orte/terrasse-saal.json'));
const torfstadel = Ort.parse(lies('content/orte/torfstadel.json'));
const hinterauer = Ort.parse(lies('content/orte/torfhuette-stecherin.json'));
const kartenfund = Fragment.parse(lies('content/fragmente/diensthuette-hochrunst.json'));
const [kartenauftrag, eiauftrag] = ['die-karte-hinter-glas', 'ein-gelege-ohne-fahl']
  .map(id => Auftrag.parse(lies(`content/auftraege/${id}.json`)));
const moorauftraege = [kartenauftrag, eiauftrag];
const proben = new Map(['regelkarte-inkubator', 'eiprobe-rein'].map(id =>
  [id, Gegenstand.parse(lies(`content/gegenstaende/${id}.json`))] as const));
const regionen = new Map([[oental.id, oental], [fahlmoos.id, fahlmoos]]);
const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const revierwelt = baueRevierwelt(
  [oental, fahlmoos].map(r => Revierkarte.parse(lies(`content/reviere/${r.id}.json`))),
  [oental, fahlmoos],
);
const anfang: Spielstand = {
  ...LEERER_STAND, position: [18, -1940],
  besiegt: ['regent:flussvater'], beutel: Object.fromEntries(regent.reinkulturen.map(id => [id, 2])),
  letzteZuflucht: saal.id,
};

function quelle(pfad: string) {
  return ts.createSourceFile(pfad, readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'),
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

const main = quelle('src/main.tsx');
const app = main.statements.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App')?.body?.statements;
ok(app);
const laden = quelle('src/world/weltladen.ts').statements;
const spielstand = quelle('src/spiel/spielstand.ts').statements;
const alsFunktion = (teile: readonly ts.Statement[], name: string) =>
  genauEins(teile, s => ts.isFunctionDeclaration(s) && s.name?.text === name, name).replace(/^export /, '');
const effekt = (inhalt: string) =>
  genauEins(app, s => ts.isExpressionStatement(s) && s.getText().includes(inhalt), inhalt);
const fehlerAnsicht = genauEins(app, (s): s is ts.IfStatement =>
  ts.isIfStatement(s) && s.thenStatement.getText().includes('Weltdaten fehlen'), 'Weltfehler');
const fehlerIf = ts.createSourceFile('fehler.tsx', fehlerAnsicht, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX).statements[0];
ok(ts.isIfStatement(fehlerIf));

function jsxAusdruck(knoten: ts.Node, attribut: string) {
  const treffer: string[] = [];
  function besuche(teil: ts.Node) {
    if (ts.isJsxAttribute(teil) && teil.name.getText() === attribut
      && teil.initializer && ts.isJsxExpression(teil.initializer) && teil.initializer.expression) {
      treffer.push(teil.initializer.expression.getText());
    }
    ts.forEachChild(teil, besuche);
  }
  besuche(knoten);
  strictEqual(treffer.length, 1, 'JSX-Ausdruck: ' + attribut);
  return treffer[0];
}

function vorFortsetzen(bedingung: string) {
  const s = app!.find(s => ts.isIfStatement(s) && s.expression.getText() === bedingung);
  ok(s, bedingung);
  return jsxAusdruck(s, 'vorFortsetzen');
}

const aufrufer = ts.transpileModule(`
  ${deklaration(laden, 'CACHE')}
  ${alsFunktion(laden, 'raeumeAlte')}
  ${alsFunktion(laden, 'holeWeltdaten')}
  ${alsFunktion(spielstand, 'ladeStand')}
  ${alsFunktion(spielstand, 'leseWiederaufnahmeRegion')}
  ${alsFunktion(spielstand, 'schreibeMitPlatzbeleg')}
  ${alsFunktion(spielstand, 'reisebeleg')}
  ${alsFunktion(spielstand, 'schreibeBestaetigt')}
  let letzteMeldungen = [];
  let problem = null;
  const hoerer = new Set();
  ${deklaration(spielstand, 'speicherproblem').slice('export '.length)}
  ${['schreibeImDokument', 'letzteSchreibung', 'speichereImDokument'].map(n => deklaration(main.statements, n)).join('\n')}

  ${alsFunktion(quelle('src/data/inhalte.ts').statements, 'ausKaempferId')}

  function AppProbe() {
    ${['tauchluft', 'speichereStand'].map(n => deklaration(app, n)).join('\n')}
    const [stand, setStand] = useState(null);
    const [team, setTeam] = useState([]);
    const setLehrblick = () => {};
    const teamRef = useRef(team), erfahrungRef = useRef([]);
    teamRef.current = team;
    const ZUFLUCHT_PROBE = undefined;
    const kampfLaeuftRef = useRef(false), weltKampfRef = useRef(null), ausstehendeUmweltniederlage = useRef(null);
    const sichereStillRef = useRef(null);
    const standRef = useRef(stand);
    standRef.current = stand;
    const spielerRef = useRef(null), spielerSprung = useRef(null);
    const liegenRef = { current: null };
    const [ortOffen, setOrtOffen] = useState(null);
    const schliesseOrtsfenster = () => setOrtOffen(null);
    const regentenvorbereitung = false, setRegentenvorbereitung = () => {}, beimRegenten = () => true;
    const [regententasten] = useState(() => new RegentenEingabe());
    const setRastmeldung = () => {}, setQuittung = () => {}, setFragment = () => {};
    const menueSchalter = { aktiv: () => false }, orttasten = { aktiv: () => false }, fundtasten = { oeffne() {} };
    ${[
      'welt', 'weltRef', 'fehler', 'hinweis', 'aufwachziel', 'aufwachFahrt', 'aufwachSperre', 'aufwachFehler',
      'bereinigeAufwachverlauf', 'geheHinueber', 'wacheAuf', 'ankunftFehler', 'ankunftOffen',
      'ankunftSchreibt', 'geladenerPlatz', 'offeneReise', 'verwerfeOffeneReise', 'standMit', 'sichere', 'rastSchreibt',
      'raste', 'waehleRegentenaktion', 'randZuletzt', 'uebergang', 'meldeRand',
      'findeFragment', 'nimmAuftrag', 'holeAuftrag',
    ].map(n => deklaration(app, n)).join('\n')}
    weltRef.current = welt;
    const startposition = stand && welt && !ankunftFehler && !ankunftOffen
      ? ${jsxAusdruck(main, 'startPosition')} : null;
    if (startposition) spielerRef.current = { position: { x: startposition[0], z: startposition[1] } };
    ${effekt('holeWeltdaten(`/world/${REGION.id}.json`)')}
    ${effekt('const mitKennung = adresspfad(location)')}
    ${effekt('ladeStand(kartenregion).then(geladen')}
    ${effekt('void geheHinueber(aufwachziel.region, aufwachziel.ort)')}
    ${effekt('sichereStillRef.current = () =>')}
    useLayoutEffect(() => zeige({
      stand, welt, ankunftOffen, ankunftFehler, hinweis, startposition, wacheAuf, aufwachziel, aufwachFehler,
      geladenesTeam: team.map((k, i) => {
        const { kreatur, stufe } = ausKaempferId(k.id);
        return { kreatur, stufe, erfahrung: erfahrungRef.current[i], kp: k.kp, zustand: k.zustand };
      }),
      fortsetzenAmZiel: ${vorFortsetzen('aufwachAnkunftFehler')},
      fortsetzenAnQuelle: ${vorFortsetzen('aufwachziel && aufwachFehler')},
      weltfehlerVorrang: !!(${fehlerIf.expression.getText()}),
      geheHinueber, verwerfeOffeneReise, setOrtOffen, raste, waehleRegentenaktion,
      meldeRand, uebergang, findeFragment, nimmAuftrag, holeAuftrag,
      stilleSicherung: sichereStillRef.current, schreibende: () => letzteSchreibung,
    }));
    return null;
  }
  ({AppProbe, leseWiederaufnahmeRegion});
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

type Sicht = {
  geladenesTeam: Spielstand['team'];
  stand: Spielstand | null;
  welt: unknown;
  startposition: Spielstand['position'] | null;
  ankunftOffen: boolean;
  ankunftFehler: boolean;
  weltfehlerVorrang: boolean;
  hinweis: string | null;
  aufwachziel: { ort: string; region: string } | null;
  aufwachFehler: boolean;
  wacheAuf: () => boolean;
  fortsetzenAmZiel: () => void;
  fortsetzenAnQuelle: () => void;
  geheHinueber: (ziel: string) => Promise<boolean>;
  meldeRand: (seite: Seite | null) => void;
  uebergang: Reiseangebot | null;
  findeFragment: (id: string) => void;
  nimmAuftrag: (id: string) => void;
  holeAuftrag: (id: string) => void;
  verwerfeOffeneReise: () => void | false;
  setOrtOffen: (id: string) => void;
  raste: () => void;
  waehleRegentenaktion: (art: 'umschreiben') => void;
  stilleSicherung: () => void;
  schreibende: () => Promise<void>;
};

async function profil(mitAltemStand = false, fremdeZuflucht = false, startstand = anfang) {
  const roh = new Map<string, unknown>();
  const schreibungen: string[] = [];
  const bettrast: string[] = [];
  const ablage: Ablage = {
    lies: async key => structuredClone(roh.get(key)),
    schreibe: async (key, wert) => { roh.set(key, structuredClone(wert)); },
    schluessel: async () => [...roh.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      if (sperren.commit) throw new DOMException('Fixture-Transaktion abgebrochen', 'AbortError');
      roh.set(aktuell, structuredClone(huelle));
      if (raste || !roh.has(rast)) roh.set(rast, structuredClone(huelle));
      schreibungen.push(huelle.spiel.region);
    },
  };
  const sperren = { netz: false, sitzung: false, sitzungSchreiben: false, commit: false, verlauf: false };
  const netzversuche: string[] = [];
  const weltdateien = new Map<string, Response>();
  const sitzung = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => { if (sperren.sitzung) throw new DOMException('Sitzung gesperrt', 'SecurityError'); return sitzung.get(key) ?? null; },
    setItem: (key: string, wert: string) => { if (sperren.sitzung || sperren.sitzungSchreiben) throw new DOMException('Sitzung gesperrt', 'SecurityError'); sitzung.set(key, wert); },
    removeItem: (key: string) => { if (sperren.sitzung) throw new DOMException('Sitzung gesperrt', 'SecurityError'); sitzung.delete(key); },
  };
  // Ein zweiter belegter Platz bleibt durch sämtliche Reisen unberührt.
  await schreibePlatz(ablage, 2, { ...anfang, beutel: { kraeutersud: 5 } }, { rast: true });
  const fremdVorher = structuredClone(roh.get(schluessel(2, 'aktuell')));
  const alt = mitAltemStand ? {
    ...lies('tests/staende/v1-oental-unterwegs.json'),
    team: [], beutel: anfang.beutel, besiegt: anfang.besiegt, letzteZuflucht: saal.id,
  } : undefined;
  if (alt) await ablage.schreibe(ALTER_SCHLUESSEL, alt);
  else if (fremdeZuflucht) {
    const speichere = neueRastschreibung(async (stand, opt) => (await schreibePlatz(ablage, 1, stand, opt)).ok);
    const amTorfstadel: Spielstand = {
      ...anfang, region: fahlmoos.id, letzteZuflucht: torfstadel.id, position: [-538.52, 577.96],
    };
    const { reviere } = werteRastAus(revierwelt, amTorfstadel, regeln, { geheilt: false });
    await speichere({ ...amTorfstadel, reviere }, { rast: true, schliesstTalwandelAb: true });
    const rast = await ladePlatz(ablage, 1, ergaenzeStand);
    if (rast.art !== 'geladen') throw Error('Fixture-Rast fehlt');
    const heilung = regentenfortschritt(regent, rast.stand, 'umschreiben');
    ok(heilung);
    await speichere({ ...rast.stand, ...heilung, region: oental.id, position: anfang.position });
  } else await schreibePlatz(ablage, 1, startstand, { rast: true });

  const dokument = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
  const fenster = { document: dokument, HTMLIFrameElement: class {} };
  const globals = globalThis as Record<string, unknown>;
  const dom = { document: dokument, window: fenster, IS_REACT_ACT_ENVIRONMENT: true };
  const vorher = Object.fromEntries(Object.keys(dom).map(key => [key, globals[key]]));
  Object.assign(globals, dom);
  const container = {
    nodeType: 1, tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: { ...dokument, defaultView: fenster }, addEventListener() {}, removeEventListener() {},
  };
  let wurzel: ReturnType<typeof createRoot> | undefined;
  let aktuell: Sicht | undefined;
  let verlauf: unknown = null;
  let location = new URL('https://brachland.test/');

  async function oeffne(adresse = location.href, eintrag?: { verlauf: unknown }) {
    if (wurzel) await act(() => wurzel?.unmount());
    if (new URL(adresse, location).href !== location.href) verlauf = null;
    if (eintrag) verlauf = structuredClone(eintrag.verlauf);
    location = Object.assign(new URL(adresse, location), {
      replace(pfad: string) { location.href = new URL(pfad, location).href; },
    });
    const seitennavigation = Wiederaufnahme.neueSeitennavigation(() => {});
    seitennavigation.uebernimmDokument(sessionStorage, Wiederaufnahme.neueNavigationskennung());
    const umfeld = {
      ...Wiederaufnahme, spielstartAdresse,
      useCallback, useEffect, useLayoutEffect, useRef, useState, createElement, neueTauchluft, BEWEGUNG,
      neueRastschreibung, uebernimmRastErholung, adresseFuer, ankunft, regionsMasse: masseAus,
      fahlmoosAnkunftshinweis, ergaenzeOentalProben, regentenfortschritt, RegentenEingabe, regentenAktionen,
      markenFassung, markenLadung, ladungNachRast, reviereBeiRast, REVIERREGELN: regeln,
      REVIERWELT: revierwelt,
      REGION: undefined as typeof oental | undefined, AKTIVE_REGION: oental.id, REGENT_ID: regent.id,
      ORTE: new Map([[saal.id, saal], [torfstadel.id, torfstadel], [hinterauer.id, hinterauer]]), REGENTEN: new Map([[regent.id, regent]]),
      MESSADRESSE: false, KAMPFPLATZ: false, BEWOHNER_AN: false, WETTER_AN: saalgangAn(location.search), SPIELUHR_AN: false, OBERFLAECHE: false, mitUhr: (s: unknown) => s, lebensvorrat: { current: 1 }, ausStand, mitVorrat, VOLL, sturz, ABSETZEN: undefined, ORTSPARAMETER: new URLSearchParams(location.search), LEERER_STAND,
      // D1849: Nur die Bettprobe läuft mit dem normalen Wetter und der Schlafzeit.
      saalgehen: { current: saalgangAn(location.search) }, ANKUNFTSBLENDE: { schliesse: () => bettrast.push('dunkel') },
      schlafe: () => 'Morgen', setTageszeit: (zeit: string) => bettrast.push(zeit),
      seitennavigation, ablage, location, sessionStorage, URL, URLSearchParams, console, performance, nachbarAn,
      REGIONEN: regionen, holeAb, nimmAn, AUFTRAEGE: moorauftraege, GEGENSTAENDE: proben,
      schliesseOrtsfenster: () => {}, lehrbeginn: () => undefined, setzeHeldWahl: () => {}, aktiverPlatz: () => 1,
      spielplatz: { hatLesbareWahl: () => true, schreibe: (auftrag: (platz: 1) => Promise<unknown>) => auftrag(1) }, platzbasis: new Map(), fremderStand: () => false, letzterLadeversuch: 0, hatEinstiegGeprueft: false,
      fremdeSchreibung: Symbol('Fixture-Platzkonflikt'),
      schreibePaar: async (...argumente: Parameters<NonNullable<Ablage['sicherePaar']>>) => {
        await ablage.sicherePaar!(...argumente);
        return true;
      },
      ladePlatz, schreibePlatz, ergaenzeStand, SpielstandDaten, entpackeWelt,
      baueKaempfer: (kreatur: string, stufe: number, zustand: string) => {
        const tier = wehrteam.find(e => e.kreatur === kreatur && e.stufe === stufe);
        ok(tier, 'Kämpfer aus der Wehrprobe erwartet');
        return { id: `${kreatur}-s1-l${stufe}`, kp: tier.kp, maxKp: tier.kp, zustand };
      },
      LADEN: 'spiel', hole: async () => ({ count: async () => roh.size }),
      history: {
        get state() { return verlauf; },
        replaceState(wert: unknown, _titel: string, pfad?: string) {
          if (sperren.verlauf) throw Error('Fixture-Verlaufsbereinigung verweigert');
          verlauf = structuredClone(wert);
          if (pfad !== undefined) location.href = new URL(pfad, location).href;
        },
      },
      __WELTSTAND__: 'fixture',
      // Vorgabe des Spiels: Das Musterhaus ist aus, die Welt lädt ohne Hausmodell.
      schalterAn: () => false, musterhausRunde: () => 0,
      caches: {
        open: async () => ({
          match: async (pfad: string) => weltdateien.get(pfad)?.clone(),
          put: async (pfad: string, antwort: Response) => { weltdateien.set(pfad, antwort.clone()); },
        }),
        keys: async () => ['brachland-welt-fixture'],
      },
      fetch: async (pfad: string) => {
        netzversuche.push(pfad);
        if (sperren.netz) throw new TypeError('Fixture dauerhaft offline');
        return new Response(readFileSync(new URL('../public' + pfad, import.meta.url), 'utf8'));
      },
      zeige: (sicht: Sicht) => { aktuell = sicht; },
    };
    const api = runInNewContext(aufrufer, umfeld) as {
      AppProbe: () => null;
      leseWiederaufnahmeRegion: () => Promise<string | null | undefined>;
    };
    await starteSpiel(location, api.leseWiederaufnahmeRegion, async id => regionen.has(id),
      (pfad, v) => umfeld.history.replaceState(v, '', pfad), async () => {
        umfeld.AKTIVE_REGION = location.searchParams.get('region') ?? oental.id;
        const region = regionen.get(umfeld.AKTIVE_REGION);
        ok(region);
        umfeld.REGION = region;
        umfeld.REGENT_ID = region.regent;
        umfeld.ORTSPARAMETER = new URLSearchParams(location.search);
        wurzel = createRoot(container as unknown as Element);
        await act(() => wurzel?.render(createElement(StrictMode, null, createElement(api.AppProbe))));
      }, undefined, () => verlauf);
  }

  return {
    sperren, netzversuche, schreibungen, bettrast, sitzung, oeffne,
    fremdSpeichern: (stand: Spielstand) => schreibePlatz(ablage, 1, stand),
    adresse: () => location,
    verlauf: () => structuredClone(verlauf),
    sicht() { ok(aktuell); return aktuell; },
    fassungen: () => structuredClone([roh.get(schluessel(1, 'aktuell')), roh.get(schluessel(1, 'rast'))]),
    async laden() {
      const l = await ladePlatz(ablage, 1, ergaenzeStand, undefined, true);
      if (l.art !== 'geladen') throw Error('Fixture-Wiederaufnahme fehlt');
      strictEqual(l.fassung, 'aktuell');
      return l.stand;
    },
    async ende() {
      if (wurzel) await act(() => wurzel?.unmount());
      deepStrictEqual(roh.get(schluessel(2, 'aktuell')), fremdVorher);
      deepStrictEqual(roh.get(ALTER_SCHLUESSEL), alt);
      for (const [key, wert] of Object.entries(vorher)) {
        if (wert === undefined) delete globals[key];
        else globals[key] = wert;
      }
    },
  };
}

type Profil = Awaited<ReturnType<typeof profil>>;

async function raste(p: Profil, id: string) {
  await act(() => p.sicht().setOrtOffen(id));
  await act(async () => { p.sicht().raste(); await p.sicht().schreibende(); });
}

test('Bett im Saal: abblenden, genau eine bestätigte Rast bis zum Morgen, keine Erholung beim Schreibabbruch', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne('/?saal=1&saalgang=1');
  const vorher = p.sicht().stand!.reviere.rasten;
  p.sperren.commit = true;
  await raste(p, saal.id);
  deepStrictEqual(p.bettrast, ['dunkel']);
  strictEqual(p.sicht().stand!.reviere.rasten, vorher);
  p.sperren.commit = false;
  await raste(p, saal.id);
  deepStrictEqual(p.bettrast, ['dunkel', 'dunkel', 'Morgen']);
  strictEqual(p.sicht().stand!.reviere.rasten, vorher + 1);
  strictEqual((await p.laden()).reviere.rasten, vorher + 1);
  strictEqual((await p.laden()).letzteZuflucht, saal.id);
});

async function fahre(p: Profil, id: string) {
  await act(async () => { strictEqual(await p.sicht().geheHinueber(id), true); });
  await p.oeffne();
}

function grenzpunkt(ziel: typeof oental, von: typeof oental) {
  const { breite, tiefe } = masseAus(ziel.bbox);
  return ankunft(ziel, von.id, breite, tiefe);
}

test('Dauerhaft offline vor der ersten Zielwelt: vorhandener Fortsetzungsweg kehrt ohne Schreibung zur Quelle zurück', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne();
  await raste(p, saal.id);
  const vorher = p.fassungen();
  const anzahl = p.schreibungen.length;
  p.sperren.netz = true;
  await fahre(p, fahlmoos.id);
  strictEqual(p.sicht().welt, null);
  strictEqual(p.sicht().ankunftFehler, true, 'Zielweltfehler muss den vorhandenen Reise-Rückfall erreichen');
  strictEqual(p.sicht().weltfehlerVorrang, false);
  ok(p.adresse().searchParams.get('reise'));
  deepStrictEqual(p.netzversuche.slice(-1), ['/world/fahlmoos.json']);
  deepStrictEqual(p.fassungen(), vorher);
  await act(() => { p.sicht().verwerfeOffeneReise(); });
  strictEqual(p.sitzung.has('brachland.reise'), false);
  await p.oeffne('/');
  strictEqual(p.adresse().search, '');
  ok(p.sicht().welt, 'Die bekannte Quelle lädt aus dem vorhandenen Cache');
  strictEqual((await p.laden()).talwandel, true);
  deepStrictEqual(p.fassungen(), vorher);
  strictEqual(p.schreibungen.length, anzahl);
  await p.oeffne('/?region=fahlmoos');
  strictEqual(p.sicht().weltfehlerVorrang, true, 'Ein bloßer Direktlink bleibt beim gewöhnlichen Weltfehler');
  strictEqual(p.sicht().ankunftFehler, false);
  deepStrictEqual(p.fassungen(), vorher);
});

test('Hin- und Rückreise über beide Hüllen nach V1-Migration, Talwandel und späterer Heilung', async t => {
  const p = await profil(true);
  t.after(() => p.ende());
  await p.oeffne();
  await fahre(p, fahlmoos.id);
  strictEqual((await p.laden()).region, fahlmoos.id);
  deepStrictEqual((await p.laden()).position, grenzpunkt(fahlmoos, oental));
  await raste(p, torfstadel.id);
  const moorrast = p.fassungen()[1];
  strictEqual((await p.laden()).talwandel, true);
  p.sperren.netz = true;
  const netzvorher = p.netzversuche.length;
  await fahre(p, oental.id);
  strictEqual((await p.laden()).region, oental.id);
  deepStrictEqual((await p.laden()).position, grenzpunkt(oental, fahlmoos));
  strictEqual((await p.laden()).talwandel, true);
  deepStrictEqual(p.fassungen()[1], moorrast);
  await act(async () => { p.sicht().waehleRegentenaktion('umschreiben'); await p.sicht().schreibende(); });
  const geheilt = await p.laden();
  deepStrictEqual(geheilt.geheilt, [regent.id]);
  for (const id of regent.reinkulturen) strictEqual(geheilt.beutel[id], 1);
  deepStrictEqual(p.fassungen()[1], moorrast);

  // Ein zweiter Wechsel bei verweigertem Sitzungszugriff darf den Heilstand nicht berühren.
  const nachHeilung = p.fassungen();
  p.sperren.sitzung = true;
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), false); });
  deepStrictEqual(p.fassungen(), nachHeilung);
  await p.oeffne('/');
  strictEqual(p.adresse().search, '');
  deepStrictEqual((await p.laden()).geheilt, [regent.id]);
  p.sperren.sitzung = false;

  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
  p.sperren.verlauf = true;
  await p.oeffne();
  const ziel = p.fassungen();
  const nachAnkunft = p.schreibungen.length;
  ok(p.adresse().searchParams.get('reise'));
  p.sperren.verlauf = false;
  await p.oeffne();
  strictEqual(p.adresse().search, '?region=fahlmoos');
  deepStrictEqual(p.fassungen(), ziel);
  strictEqual(p.schreibungen.length, nachAnkunft);
  p.sperren.commit = true;
  await fahre(p, oental.id);
  strictEqual(p.sicht().ankunftFehler, true);
  deepStrictEqual(p.fassungen(), ziel);
  strictEqual(p.schreibungen.length, nachAnkunft);
  p.sperren.commit = false;
  await p.oeffne();
  const endstand = await p.laden();
  strictEqual(endstand.region, oental.id);
  deepStrictEqual(endstand.position, grenzpunkt(oental, fahlmoos));
  strictEqual(endstand.talwandel, true);
  strictEqual(endstand.letzteZuflucht, torfstadel.id);
  deepStrictEqual(endstand.geheilt, [regent.id]);
  deepStrictEqual(endstand.beutel, geheilt.beutel);
  strictEqual(endstand.reviere.rasten, geheilt.reviere.rasten);
  deepStrictEqual(p.fassungen()[1], moorrast);
  await act(async () => { p.sicht().waehleRegentenaktion('umschreiben'); await p.sicht().schreibende(); });
  deepStrictEqual(await p.laden(), endstand);
  strictEqual(p.netzversuche.length, netzvorher, 'Beide Welten waren nach der ersten Fahrt im Cache');
});

for (const wehrwahl of ['unentschieden', 'sieg', 'reinigen'] as const) {
  test(`Hinterauers Eiprobe und beide Richtungen am Grenzknopf bei ${wehrwahl}`, async t => {
    const vorWehr: Spielstand = {
      ...anfang, position: [1076, 880], besiegt: [], beutel: Object.fromEntries(regent.reinkulturen.map(id => [id, 1])),
      fragmente: ['stauwehr'], orte: [saal.id, 'werk-schichtbuch'],
      auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen' },
    };
    const amWehr = wehrwahl === 'unentschieden' ? vorWehr : regentenfortschritt(regent, vorWehr, wehrwahl);
    ok(amWehr);
    const saalmeter = masseAus(oental.bbox);
    const [sued, west, nord, ost] = oental.bbox;
    const [lat, lon] = saal.ort;
    const saalposition: Spielstand['position'] = [
      ((lon - west) / (ost - west) - .5) * saalmeter.breite,
      ((nord - lat) / (nord - sued) - .5) * saalmeter.tiefe,
    ];
    const p = await profil(false, false, { ...vorWehr, ...amWehr, position: saalposition });
    t.after(() => p.ende());
    await p.oeffne();
    await raste(p, saal.id);
    const saalstand = await p.laden();
    strictEqual(saalstand.talwandel === true, wehrwahl !== 'unentschieden');
    const geheilt = wehrwahl === 'reinigen' ? [regent.id] : [];
    const quellbefall = wehrwahl !== 'reinigen';
    deepStrictEqual(saalstand.geheilt, geheilt);
    const saalrast = p.fassungen()[1];

    const ueberGrenze = async (von: typeof oental, nach: typeof oental, richtung: 1 | -1) => {
      const { breite, tiefe } = masseAus(von.bbox);
      const seite = randSeite(0, richtung * (tiefe / 2 + .25), breite / 2, tiefe / 2);
      const quelle = await p.laden();
      strictEqual(quelle.region, von.id);
      // Quellposition nach dem Fußweg zur Kante. Das Randangebot und die Fahrt übernimmt Main.
      ok((await p.fremdSpeichern({ ...quelle, position: [0, richtung * tiefe / 2] })).ok);
      await p.oeffne();
      await act(() => p.sicht().meldeRand(seite));
      const { uebergang, hinweis } = p.sicht();
      strictEqual(sichtbaresReiseangebot(uebergang, hinweis, false)?.nach, nach.id);
      await fahre(p, nach.id);
      deepStrictEqual((await p.laden()).position, grenzpunkt(nach, von));
      deepStrictEqual((await p.laden()).geheilt, geheilt);
      deepStrictEqual(p.fassungen()[1], saalrast);
    };
    await ueberGrenze(oental, fahlmoos, -1);

    const angebot = async () => {
      const stand = await p.laden();
      return beiGeber(moorauftraege, hinterauer.id, stand.auftraege, stand);
    };
    deepStrictEqual((await angebot()).map(e => e.auftrag.id), [kartenauftrag.id]);
    await act(() => p.sicht().nimmAuftrag(kartenauftrag.id));
    await act(() => p.sicht().findeFragment(kartenfund.id));
    await act(async () => { await p.sicht().schreibende(); });
    strictEqual((await angebot())[0].lage, 'erfuellt');
    // D887: Zwei Klicks vor dem Neuzeichnen zahlen einmal aus, und ein alter Knopf nimmt nichts erneut an.
    const beutelVorher = (await p.laden()).beutel;
    const alt = p.sicht();
    await act(() => { alt.holeAuftrag(kartenauftrag.id); alt.holeAuftrag(kartenauftrag.id); });
    await act(() => { alt.holeAuftrag(kartenauftrag.id); alt.nimmAuftrag(kartenauftrag.id); });
    await act(async () => { await p.sicht().schreibende(); });
    const nachher = await p.laden();
    strictEqual(nachher.auftraege[kartenauftrag.id], 'abgeholt');
    for (const [id, n] of Object.entries(kartenauftrag.belohnung))
      strictEqual((nachher.beutel[id] ?? 0) - (beutelVorher[id] ?? 0), n, id);
    strictEqual((await angebot())[0].auftrag.id, eiauftrag.id);
    strictEqual((await p.laden()).auftraege[eiauftrag.id], undefined);
    await act(() => p.sicht().nimmAuftrag(eiauftrag.id));
    await act(async () => { await p.sicht().schreibende(); });
    const vorbelegt = await p.laden();
    const [ersterMolch] = molche.erreichbar;
    const moorengpass = {
      ...vorbelegt, orte: [...vorbelegt.orte, hinterauer.id],
      gereinigt: quellbefall ? [ersterMolch] : [],
      besiegt: [...vorbelegt.besiegt, ...molche.bestand.filter(id => !quellbefall || id !== ersterMolch)],
    };
    await p.fremdSpeichern(moorengpass);
    await p.oeffne();
    const imMoor = await p.laden();
    const moorweg = molchweg(revierwelt, regeln, imMoor);
    strictEqual(moorweg?.art, quellbefall ? 'rast' : 'keinZuzug');
    const moorkarte = fahlmoosKapitelweg(imMoor.region, imMoor, () => moorweg)?.text ?? '';
    if (quellbefall) match(moorkarte, /Nordhang im Œntal.*selbst reinigen/);
    else doesNotMatch(moorkarte, /selbst reinigen/);
    await ueberGrenze(fahlmoos, oental, 1);

    const nordstand = await p.laden();
    const kartenhinweis = (stand: Spielstand, position = stand.position) =>
      fahlmoosNordhangweg(stand.region, stand, revierwelt, position);
    if (quellbefall) {
      const [nordmolch] = molche.quellen;
      ok(nordhangMolche(nordstand)?.has(nordmolch.id));
      const hauptweg = oentalWegtext(nordstand.region, nordstand);
      ok(hauptweg);
      const karteBeimNordhangausflug = kartenhinweis(nordstand) ?? hauptweg;
      match(karteBeimNordhangausflug.text, /Kirche am Nordhang.*nordwestlich.*1\/2/);
      match(kartenhinweis(nordstand, [-113.77, -1875.76])?.text ?? '', /Kirche am Nordhang/);
      const amMolch = kartenhinweis(nordstand, [-366.29, -1854.65])?.text ?? '';
      match(amMolch, /nordwestlich der Kirche.*1\/2/);
      doesNotMatch(amMolch, /(Geht|Halt dich) im Œntal vom Nordrand/);
      strictEqual(kartenhinweis(nordstand, [662, -694]), undefined);
      const gereinigt = vermerkeBegegnung({
        ...nordstand, gereinigt: [...nordstand.gereinigt, nordmolch.id],
        marke: { ladung: nordstand.marke.ladung - 1 },
      }, { art: 'gereinigt', gegnerId: nordmolch.id, region: oental.id, x: -366.29, z: -1854.65, zeit: 1 });
      await p.fremdSpeichern(gereinigt);
      await p.oeffne();
      const mitNordhangprobe = await p.laden();
      match(kartenhinweis(mitNordhangprobe)?.text ?? '', /Hinüber ins Fahlmoos.*Eiprobe/);
      strictEqual(kartenhinweis({ ...mitNordhangprobe, begegnungen: [] }), undefined);
      strictEqual(nordhangMolche(mitNordhangprobe), undefined);
    } else {
      strictEqual(nordhangMolche(nordstand), undefined);
      strictEqual(kartenhinweis(nordstand), undefined);
    }

    await ueberGrenze(oental, fahlmoos, -1);
    const zurueck = await p.laden();
    strictEqual(werteZiel(eiauftrag.ziel, zurueck).ist, quellbefall ? 2 : 0);
    strictEqual(zurueck.beutel['eiprobe-rein'], undefined);
    strictEqual((await angebot())[0].lage, quellbefall ? 'erfuellt' : 'angenommen');
    if (quellbefall) {
      await act(() => p.sicht().holeAuftrag(eiauftrag.id));
      await act(async () => { await p.sicht().schreibende(); });
      strictEqual((await p.laden()).beutel['eiprobe-rein'], 1);
    }
  });
}

test('Nach Rückfall bei gesperrter Sitzung löst ein alter Verlaufseintrag keine aufgegebene Fahrt ein', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne();
  await raste(p, saal.id);
  const vorher = p.fassungen();
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
  p.sperren.sitzung = true;
  await p.oeffne();
  strictEqual(p.sicht().ankunftFehler, true);
  await act(() => p.sicht().stilleSicherung());
  deepStrictEqual(p.fassungen(), vorher);
  await act(() => { p.sicht().verwerfeOffeneReise(); });
  const alterEintrag = p.adresse().href;
  await p.oeffne('/');
  p.sperren.sitzung = false;
  await p.oeffne(alterEintrag);
  strictEqual((await p.laden()).region, oental.id, 'Der aufgegebene Verlaufseintrag darf nicht mehr am Ziel schreiben');
  deepStrictEqual(p.fassungen(), vorher);
});

test('Rückfall nach gescheiterter Aufwachfahrt läuft weiter offline an der bestätigten Quellposition', async t => {
  const p = await profil(false, true);
  t.after(() => p.ende());
  await p.oeffne();
  const quelleGesichert = await p.laden();
  strictEqual(quelleGesichert.reviere.rasten, 1);
  strictEqual(quelleGesichert.letzteZuflucht, torfstadel.id);
  const fassungen = p.fassungen();
  const schreibungen = p.schreibungen.length;
  const quelladresse = new URL(p.adresse());
  const aufwachquelle = { platz: 1, region: oental.id, zuflucht: torfstadel.id };
  p.sperren.netz = true;

  await act(async () => { strictEqual(p.sicht().wacheAuf(), true); });
  const zieladresse = new URL(p.adresse());
  strictEqual(zieladresse.searchParams.get('region'), fahlmoos.id);
  strictEqual(zieladresse.searchParams.get('aufwachen'), torfstadel.id);
  ok(zieladresse.searchParams.get('reise'));
  strictEqual(Wiederaufnahme.aufwachenImVerlauf(p.verlauf(), quelladresse, aufwachquelle), false);

  await p.oeffne(zieladresse.href, { verlauf: null });
  deepStrictEqual(p.fassungen(), fassungen);
  strictEqual(p.schreibungen.length, schreibungen);
  strictEqual(p.sicht().ankunftFehler, true, 'Der Aufwachdialog muss auch ohne Zielwelt erreichbar sein');
  strictEqual(p.sicht().weltfehlerVorrang, false);
  strictEqual(p.sicht().welt, null);
  deepStrictEqual(p.netzversuche.slice(-1), ['/world/fahlmoos.json']);
  await act(() => p.sicht().stilleSicherung());
  deepStrictEqual(p.fassungen(), fassungen);
  await act(() => { strictEqual(new Aufwachwahl().ausloesen(p.sicht().fortsetzenAmZiel), true); });
  strictEqual(p.sitzung.has('brachland.reise'), false);

  const netzversuche = p.netzversuche.length;
  await p.oeffne('/');
  await p.oeffne();
  strictEqual(p.adresse().search, '');
  ok(p.sicht().welt, 'Die bekannte Quelle lädt aus ihrem Cache');
  deepStrictEqual(p.sicht().startposition, quelleGesichert.position);
  strictEqual(p.sicht().aufwachziel, null);
  strictEqual(p.sicht().aufwachFehler, false);
  strictEqual(p.netzversuche.length, netzversuche);
  strictEqual(p.schreibungen.length, schreibungen);
  deepStrictEqual(p.fassungen(), fassungen);
  deepStrictEqual(await p.laden(), quelleGesichert);

  // Die nächste reguläre Positionssicherung am geladenen Ort darf keine Rast ersetzen.
  await act(async () => { p.sicht().stilleSicherung(); await p.sicht().schreibende(); });
  strictEqual(p.schreibungen.length, schreibungen + 1);
  deepStrictEqual(await p.laden(), quelleGesichert);
  deepStrictEqual(p.fassungen()[1], fassungen[1]);

  // Selbst ein später wieder geöffneter Zieleintrag besitzt keine gültige Reise mehr.
  await p.oeffne(zieladresse.href, { verlauf: null });
  strictEqual(p.sicht().ankunftFehler, true);
  strictEqual(p.sitzung.has('brachland.reise'), false);
  strictEqual(p.schreibungen.length, schreibungen + 1);
  deepStrictEqual(await p.laden(), quelleGesichert);
  deepStrictEqual(p.fassungen()[1], fassungen[1]);
});

test('Eine vor der Abfahrt gescheiterte Aufwachfahrt bleibt auch nach Freigabe und Reload pausiert', async t => {
  const p = await profil(false, true);
  t.after(() => p.ende());
  await p.oeffne();
  const fassungen = p.fassungen();
  const schreibungen = p.schreibungen.length;
  p.sperren.netz = true;
  p.sperren.sitzung = true;
  await act(async () => { strictEqual(p.sicht().wacheAuf(), true); });
  strictEqual(p.sicht().aufwachFehler, true);
  strictEqual(p.adresse().search, '');
  strictEqual(p.sitzung.has('brachland.reise'), false);
  const marker = { platz: 1, region: oental.id, zuflucht: torfstadel.id };
  strictEqual(Wiederaufnahme.aufwachenImVerlauf(p.verlauf(), p.adresse(), marker), true);

  const netzversuche = p.netzversuche.length;
  p.sperren.sitzung = false;
  await p.oeffne();
  strictEqual(p.sicht().aufwachFehler, true);
  strictEqual(p.sicht().aufwachziel?.ort, torfstadel.id);
  strictEqual(p.sitzung.has('brachland.reise'), false, 'Reload löst keinen stillen Retry aus');
  strictEqual(p.adresse().search, '');
  await act(() => p.sicht().stilleSicherung());
  deepStrictEqual(p.fassungen(), fassungen);
  await act(() => { strictEqual(new Aufwachwahl().ausloesen(p.sicht().fortsetzenAnQuelle), true); });
  strictEqual(Wiederaufnahme.aufwachenImVerlauf(p.verlauf(), p.adresse(), marker), false);
  await p.oeffne('/');
  strictEqual(p.sicht().aufwachziel, null);
  strictEqual(p.sicht().aufwachFehler, false);
  strictEqual(p.netzversuche.length, netzversuche);
  strictEqual(p.schreibungen.length, schreibungen);
  deepStrictEqual(p.fassungen(), fassungen);
});

test('Bei schreibgeschützter Reisekennung bleiben Position, Luft und Fortschritt über Reload und Retry erhalten', async t => {
  const startstand: Spielstand = { ...anfang, beutel: { ...anfang.beutel, tauchzeug: 1 },
    fragmente: ['stauwehr'], tauchluft: { liter: 87, fuellung: 2 } };
  const p = await profil(false, false, startstand);
  t.after(() => p.ende());
  await p.oeffne();
  const vor = p.fassungen();
  p.sperren.sitzungSchreiben = true;
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), false); });
  strictEqual(p.adresse().search, '');
  strictEqual(p.sitzung.has('brachland.reise'), false);
  deepStrictEqual(p.fassungen(), vor);
  await act(async () => { p.sicht().stilleSicherung(); await p.sicht().schreibende(); });
  deepStrictEqual((await p.laden()).position, startstand.position);
  p.sperren.sitzungSchreiben = false;
  await p.oeffne();
  deepStrictEqual(p.sicht().stand?.tauchluft, startstand.tauchluft);
  await fahre(p, fahlmoos.id);
  const fahlmoosStand = await p.laden();
  strictEqual(fahlmoosStand.region, fahlmoos.id);
  deepStrictEqual(fahlmoosStand.position, grenzpunkt(fahlmoos, oental));
  deepStrictEqual(fahlmoosStand.tauchluft, startstand.tauchluft);
  deepStrictEqual(fahlmoosStand.fragmente, startstand.fragmente);
  await p.oeffne();
  deepStrictEqual(p.sicht().stand?.position, fahlmoosStand.position);
  deepStrictEqual(p.sicht().stand?.tauchluft, startstand.tauchluft);
  await fahre(p, oental.id);
  const zurueck = await p.laden();
  strictEqual(zurueck.region, oental.id);
  deepStrictEqual(zurueck.tauchluft, startstand.tauchluft);
  deepStrictEqual(zurueck.fragmente, startstand.fragmente);
});

test('Die Reise einer alten Quellansicht verschiebt keinen neueren Stand aus einem zweiten Tab', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne();
  const gesehen = await p.laden();
  const neuerStand: Spielstand = { ...gesehen, position: [853, 115], fragmente: ['stauwehr'],
    beutel: { ...gesehen.beutel, tauchzeug: 1 }, tauchluft: { liter: 77, fuellung: 2 } };
  strictEqual((await p.fremdSpeichern(neuerStand)).ok, true);
  const vor = p.fassungen();
  deepStrictEqual(p.sicht().stand?.position, gesehen.position);
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
  await p.oeffne();
  strictEqual(p.sicht().ankunftFehler, true);
  deepStrictEqual(p.fassungen(), vor);
  await p.oeffne('/');
  strictEqual(p.sicht().stand?.region, neuerStand.region);
  deepStrictEqual(p.sicht().stand?.position, neuerStand.position);
  deepStrictEqual(p.sicht().stand?.fragmente, neuerStand.fragmente);
  deepStrictEqual(p.sicht().stand?.tauchluft, neuerStand.tauchluft);
});

test('Die alte Reisekennung ohne Beleg kann einen neueren Quellstand nicht mehr verschieben', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne();
  const neuer = { ...await p.laden(), position: [853, 115] as [number, number] };
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
  const absicht = JSON.parse(p.sitzung.get('brachland.reise')!);
  strictEqual(absicht.length, 6);
  p.sitzung.set('brachland.reise', JSON.stringify(absicht.slice(0, 5)));
  strictEqual((await p.fremdSpeichern(neuer)).ok, true);
  const vor = p.fassungen();
  await p.oeffne();
  strictEqual(p.sicht().ankunftFehler, true);
  deepStrictEqual(p.fassungen(), vor);
});

test('Rückkehr entfernt das Reiseziel auch bei gesperrter Sitzung und gesperrtem Verlauf', async t => {
  const p = await profil();
  t.after(() => p.ende());
  await p.oeffne();
  const vor = p.fassungen();
  await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
  p.sperren.sitzung = p.sperren.verlauf = true;
  await p.oeffne();
  strictEqual(p.sicht().ankunftFehler, true);
  await act(() => { strictEqual(p.sicht().verwerfeOffeneReise(), false); });
  strictEqual(p.adresse().search, '');
  p.sperren.sitzung = p.sperren.verlauf = false;
  await p.oeffne();
  deepStrictEqual(p.fassungen(), vor);
});

for (const verlaufGesperrt of [false, true]) {
  test(`Rückkehr bei gesperrter Sitzung behält beide Bedienhilfen mit ${verlaufGesperrt ? 'gesperrtem' : 'freiem'} Verlauf`, async t => {
    const p = await profil();
    t.after(() => p.ende());
    const start = '?controller=1&aktionsblick=1';
    await p.oeffne('/' + start);
    const vor = p.fassungen();
    await act(async () => { strictEqual(await p.sicht().geheHinueber(fahlmoos.id), true); });
    p.sperren.sitzung = true;
    p.sperren.verlauf = verlaufGesperrt;
    await p.oeffne();
    strictEqual(p.sicht().ankunftFehler, true);
    await act(() => { strictEqual(p.sicht().verwerfeOffeneReise(), verlaufGesperrt ? false : undefined); });
    strictEqual(p.adresse().search, start);
    p.sperren.sitzung = p.sperren.verlauf = false;
    await p.oeffne();
    strictEqual(p.sicht().stand?.region, oental.id);
    deepStrictEqual(p.fassungen(), vor);
  });
}

test('Die Saalrast nach dem Wehrsieg trägt das Team unverändert über den abgebrochenen Zielcommit und Neustart', async t => {
  const wehrwegZumSaal = await wehrweg({ zurZuflucht: true, position: [1076, 880], blick: 0 });
  const position = wehrwegZumSaal.punkte.at(-1);
  ok(position);
  const rastTeam = wehrteam.map(({ kreatur, stufe, kp }) => ({
    kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' as const,
  }));
  // Rest-KP der acht regulären Wehrzüge nach der Begrenzung auf mindestens 0.
  const siegTeam = rastTeam.map((tier, i) => ({ ...tier, kp: [0, 0, 162][i] }));
  const p = await profil(false, false, { ...anfang, position, held: STANDARD_HELD, regenten: [regent.id], team: siegTeam });
  t.after(() => p.ende());

  await p.oeffne('/');
  deepStrictEqual(structuredClone(p.sicht().geladenesTeam), siegTeam);
  await raste(p, saal.id);
  const rast = p.fassungen();
  const vorFahrt = await p.laden();
  deepStrictEqual(vorFahrt.team, rastTeam);
  strictEqual(vorFahrt.talwandel, true);
  deepStrictEqual(rast[0], rast[1]);

  p.sperren.commit = true;
  await fahre(p, fahlmoos.id);
  strictEqual(p.sicht().ankunftFehler, true);
  deepStrictEqual(p.fassungen(), rast);
  p.sperren.commit = false;
  await p.oeffne();
  strictEqual(p.sicht().ankunftFehler, false);
  const angekommen = await p.laden();
  deepStrictEqual(angekommen, { ...vorFahrt, region: fahlmoos.id, position: grenzpunkt(fahlmoos, oental) });
  deepStrictEqual(p.fassungen()[1], rast[1]);

  await p.oeffne('/');
  strictEqual(p.adresse().search, '?region=fahlmoos');
  deepStrictEqual(structuredClone(p.sicht().geladenesTeam), rastTeam);
  deepStrictEqual((await p.laden()).team, rastTeam);
});
