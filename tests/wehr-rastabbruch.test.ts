import './alteregel.js';
import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { holeAb } from '../src/spiel/auftraege.js';
import { act, createElement, StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { Auftrag, Oekonomie, Ort, Regent, Region, Revierkarte, SpielstandDaten } from '../src/data/schema.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { regentAbgeschlossen, regentenfortschritt } from '../src/spiel/heilung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { neueRastschreibung, uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { baueRevierwelt, ladungNachRast, regelnAus, unberuehrtAnteilVon } from '../src/spiel/reviere.js';
import { AKTUELLE_VERSION, erkenneVersion, ladePlatz, schluessel, schreibePlatz, verpacke, type Ablage, type Huelle } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';
import * as Wiederaufnahme from '../src/spiel/wiederaufnahme.js';
import { adresseFuer } from '../src/spiel/region.js';
import { lehrankunft } from '../src/spiel/lehrstrecke.js';
import { sollSichern } from '../src/spiel/spielphase.js';
import { stationVon } from '../src/spiel/wanderfiguren.js';
import { neueTauchluft } from '../src/spieler/tauchen.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { RegentenEingabe, regentenAktionen } from '../src/ui/regentenEingabe.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const oental = Region.parse(lies('content/regions/oental.json'));
const fahlmoos = Region.parse(lies('content/regions/fahlmoos.json'));
const flussvater = Regent.parse(lies('content/regenten/flussvater.json'));
const brutmutter = Regent.parse(lies('content/regenten/brutmutter.json'));
const saal = Ort.parse(lies('content/orte/terrasse-saal.json'));
const torfstadel = Ort.parse(lies('content/orte/torfstadel.json'));
const hinterauer = Ort.parse(lies('content/orte/torfhuette-stecherin.json'));
const torfkern = Auftrag.parse(lies('content/auftraege/was-unter-dem-torf-bruetet.json'));
const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const welt = baueRevierwelt([oental, fahlmoos].map(r => Revierkarte.parse(lies(`content/reviere/${r.id}.json`))), [oental, fahlmoos]);
const aktuell = schluessel(1, 'aktuell');
const rast = schluessel(1, 'rast');
const vorDemWehr: Spielstand = { ...LEERER_STAND, position: [18, -1940], marke: { ladung: 0 },
  beutel: { tauchzeug: 1, ...Object.fromEntries(flussvater.reinkulturen.map(id => [id, 2])) },
  tauchluft: { liter: 87, fuellung: 2 } };

function quelle(pfad: string) {
  return ts.createSourceFile(pfad, readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
}

function deklaration(quelltext: readonly ts.Statement[], name: string) {
  const gefunden = quelltext.filter(s => (ts.isFunctionDeclaration(s) && s.name?.text === name)
    || (ts.isVariableStatement(s) && s.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name)));
  strictEqual(gefunden.length, 1, 'Quellanker ' + name);
  return gefunden[0].getText().replace(/^export /, '');
}

const main = quelle('src/main.tsx');
const app = main.statements.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App')?.body?.statements;
ok(app);
const speicher = quelle('src/spiel/spielstand.ts').statements;
const autosave = app.filter(s => ts.isExpressionStatement(s) && s.getText().startsWith('sichereStillRef.current = '));
strictEqual(autosave.length, 1);
const seitenwechsel = app.filter(s => ts.isExpressionStatement(s) && s.getText().includes("const weg = () => jetztSichern('pagehide')"));
strictEqual(seitenwechsel.length, 1);
const talwandelProp: string[] = [];
function sucheTalwandelProp(knoten: ts.Node) {
  if (ts.isJsxAttribute(knoten) && knoten.name.getText() === 'talwandelBestaetigt'
    && knoten.initializer && ts.isJsxExpression(knoten.initializer) && knoten.initializer.expression) {
    talwandelProp.push(knoten.initializer.expression.getText());
  }
  ts.forEachChild(knoten, sucheTalwandelProp);
}
sucheTalwandelProp(main);
strictEqual(talwandelProp.length, 1);

function baueAufrufer() {
  return ts.transpileModule(`
  ${['platzbasis', 'letzterLadeversuch', 'hatEinstiegGeprueft', 'fremdeSchreibung', 'fremderStand',
    'letzteMeldungen', 'problem', 'hoerer', 'speicherproblem', 'ladeStand', 'schreibePaar',
    'schreibeBestaetigt', 'schreibeMitPlatzbeleg', 'reisebeleg'].map(n => deklaration(speicher, n)).join('\n')}
  ${['schreibeImDokument', 'letzteSchreibung', 'speichereImDokument'].map(n => deklaration(main.statements, n)).join('\n')}
  ${deklaration(quelle('src/data/inhalte.ts').statements, 'ausKaempferId')}
  function AppProbe() {
    const [stand, setStand] = useState(einstieg);
    const standRef = useRef(stand);
    standRef.current = stand;
    const tauchluft = useRef(neueTauchluft(einstieg.tauchluft));
    const [team, setTeam] = useState(() => einstieg.team.map(k => ({
      id: k.kreatur + '-s1-l' + k.stufe, kp: k.kp, maxKp: 40, zustand: k.zustand ?? 'rein',
    })));
    const teamRef = useRef(team);
    teamRef.current = team;
    const erfahrungRef = useRef(einstieg.team.map(k => k.erfahrung));
    const spielerRef = useRef(null), spielerSprung = useRef(null);
    const [ortOffen, setOrtOffen] = useState(null);
    const schliesseOrtsfenster = useCallback(() => setOrtOffen(null), []);
    const [rastmeldung, setRastmeldung] = useState(undefined);
    const [regententasten] = useState(() => new RegentenEingabe());
    const [regentenvorbereitung, setRegentenvorbereitung] = useState(false);
    const [regentKampf, setRegentKampf] = useState(null);
    const beimRegenten = () => true;
    const sichereStillRef = useRef(null);
    const kampfLaeuftRef = useRef(false), weltKampfRef = useRef(null);
    const setErstsatz = () => {}, setQuittung = () => {}, setBlicktHinein = () => {}, beginneEinblick = () => false;
    const ausstehendeUmweltniederlage = useRef(false), aufwachSperre = useRef(false);
    const ankunftOffen = false, ankunftFehler = false;
    ${['speichereStand', 'standMit', 'sichere', 'rastSchreibt', 'raste', 'waehleRegentenaktion', 'beendeRegent', 'oeffneOrt', 'holeAuftrag', 'bereinigeAufwachverlauf', 'geheHinueber'].map(n => deklaration(app!, n)).join('\n')}
    ${autosave[0].getText()}
    ${seitenwechsel[0].getText()}
    useLayoutEffect(() => regententasten.nachCommit(), [regententasten, stand, regentKampf, regentenvorbereitung]);
    useLayoutEffect(() => zeige({
      stand, luft: tauchluft.current, trocken: ${talwandelProp[0]}, rastmeldung,
      setOrtOffen, raste, waehleRegentenaktion, beendeRegent,
      geheZu: (x, z) => { spielerRef.current = { position: { x, z } }; },
      team, oeffneOrt, holeAuftrag, geheHinueber, autosave: sichereStillRef.current, schreibende: () => letzteSchreibung, speicherproblem,
    }));
    return null;
  }
  ({ AppProbe, ladeStand });
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}

type Sicht = {
  stand: Spielstand;
  luft: NonNullable<Spielstand['tauchluft']>;
  trocken: boolean;
  rastmeldung?: { ort: string; stand: Spielstand };
  setOrtOffen(id: string): void;
  raste(): void;
  team: Array<{ kp: number; maxKp: number }>;
  oeffneOrt(id: string): void;
  holeAuftrag(id: string): void;
  geheHinueber(id: string): Promise<boolean>;
  waehleRegentenaktion(aktion: 'reinigen' | 'umschreiben'): void;
  beendeRegent(ende: 'sieg'): void;
  autosave(): void;
  geheZu(x: number, z: number): void;
  schreibende(): Promise<void>;
  speicherproblem(): 'rast' | 'aktuell' | null;
};

function spaeter<T>() {
  let freigeben!: (wert: T) => void;
  const wartet = new Promise<T>(resolve => { freigeben = resolve; });
  return { wartet, freigeben };
}

/** Der Browserrand ist nachgebildet. Der ausgeführte Spielstand-Code nutzt echte Paar-Schreiblogik. */
function probe(anfang = vorDemWehr, streng = true) {
  const roh = new Map<string, Huelle>([
    [aktuell, verpacke(anfang, new Date('2026-12-17T02:05:00Z'))],
    [rast, verpacke(anfang, new Date('2026-12-17T02:04:00Z'))],
  ]);
  const ablage: Ablage = {
    lies: async k => structuredClone(roh.get(k)),
    schreibe: async (k, wert) => { roh.set(k, structuredClone(wert as Huelle)); },
    schluessel: async () => [...roh.keys()],
  };
  let sperre: { wurdeVorgemerkt: (stand: Spielstand) => void; darfCommitten: Promise<boolean> } | undefined;
  let verweigereNaechsteAktuelle = false;
  const schreibungen: Array<{ aktuell: Spielstand; rast?: Spielstand }> = [];
  function transaktion() {
    const vorgemerkt = new Map<string, Huelle>();
    const anfragen: Promise<unknown>[] = [];
    let abgebrochen = false;
    const done = (async () => {
      let anzahl: number;
      do {
        anzahl = anfragen.length;
        await Promise.all(anfragen);
        await new Promise<void>(resolve => setImmediate(resolve));
      } while (anzahl !== anfragen.length);
      if (abgebrochen) throw new DOMException('Fixture-Transaktion abgebrochen', 'AbortError');
      for (const [k, h] of vorgemerkt) roh.set(k, h);
      const a = vorgemerkt.get(aktuell);
      if (a) schreibungen.push({ aktuell: a.spiel, rast: vorgemerkt.get(rast)?.spiel });
    })();
    function frage<T>(fn: () => T | Promise<T>): Promise<T> {
      const p = Promise.resolve().then(fn);
      anfragen.push(p);
      return p;
    }
    return {
      done,
      abort() { abgebrochen = true; },
      store: {
        get: (k: string) => frage(() => ablage.lies(k)),
        getKey: (k: string) => frage(() => roh.has(k) ? k : undefined),
        put: (h: Huelle, k: string) => frage(async () => {
          if (k === aktuell && verweigereNaechsteAktuelle) {
            verweigereNaechsteAktuelle = false;
            throw new DOMException('Fixture: aktuelle Fassung abgebrochen', 'AbortError');
          }
          if (k === rast && sperre) {
            const warte = sperre;
            sperre = undefined;
            const ersteFassung = vorgemerkt.get(aktuell);
            ok(ersteFassung, 'Die aktuelle Hülle muss schon vorgemerkt sein');
            warte.wurdeVorgemerkt(ersteFassung.spiel);
            if (!await warte.darfCommitten) throw new DOMException('Fixture: zweite Hülle abgebrochen', 'AbortError');
          }
          vorgemerkt.set(k, structuredClone(h));
          return k;
        }),
      },
    };
  }

  const dokument = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
  const globals = globalThis as Record<string, unknown>;
  const dom = { document: dokument, window: Object.assign(new EventTarget(), { document: dokument, HTMLIFrameElement: class {} }), IS_REACT_ACT_ENVIRONMENT: true };
  const vorher = Object.fromEntries(Object.keys(dom).map(k => [k, globals[k]]));
  Object.assign(globals, dom);
  const container = { nodeType: 1, tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: { ...dokument, defaultView: dom.window }, addEventListener() {}, removeEventListener() {} };
  let wurzel: ReturnType<typeof createRoot> | undefined;
  let sichtbar: Sicht | undefined;
  let seitennavigation = Wiederaufnahme.neueSeitennavigation(() => {});
  const sitzung = new Map<string, string>();
  const sessionStorage = {
    getItem: (id: string) => sitzung.get(id) ?? null,
    setItem: (id: string, wert: string) => { sitzung.set(id, wert); },
    removeItem: (id: string) => { sitzung.delete(id); },
  };
  let nummer = 0;
  let location = new URL('https://brachland.test/');

  async function laden() {
    if (wurzel) await act(() => wurzel?.unmount());
    const region = roh.get(aktuell)?.spiel.region === fahlmoos.id ? fahlmoos : oental;
    location = new URL('https://brachland.test/?region=' + region.id);
    seitennavigation = Wiederaufnahme.neueSeitennavigation(() => {});
    seitennavigation.uebernimmDokument(sessionStorage, 'qa-' + ++nummer);
    const umfeld = {
      ...Wiederaufnahme,
      useCallback, useEffect, useLayoutEffect, useRef, useState, createElement, regentenfortschritt, neueRastschreibung, uebernimmRastErholung,
      regentenAktionen, RegentenEingabe, neueTauchluft, BEWEGUNG, markenFassung, markenLadung, ladungNachRast,
      reviereBeiRast, ergaenzeStand, schreibePlatz, AKTUELLE_VERSION, erkenneVersion, ladePlatz, schluessel, verpacke, SpielstandDaten, LEERER_STAND,
      REVIERWELT: welt, REVIERREGELN: regeln, AKTIVE_REGION: region.id, REGENT_ID: region.regent,
      ORTE: new Map([[saal.id, saal], [torfstadel.id, torfstadel], [hinterauer.id, hinterauer]]),
      STUECK: null, SCHIEBERORT: null, holeAb, AUFTRAEGE: [torfkern], GEGENSTAENDE: new Map(), HIESIGE_WANDERFIGUREN: [],
      adresseFuer, lehrankunft, stationVon, unberuehrtAnteilVon, sollSichern,
      ...dom, setInterval, clearInterval, location, URLSearchParams, sessionStorage, aktiverPlatz: () => 1,
      REGENTEN: new Map([[flussvater.id, flussvater], [brutmutter.id, brutmutter]]),
      ORTSPARAMETER: new URLSearchParams(), MESSADRESSE: false, KAMPFPLATZ: false, BEWOHNER_AN: false, WETTER_AN: false, mitUhr: (s: unknown) => s, lebensvorrat: { current: 1 }, ausStand, mitVorrat, VOLL, sturz, saalgehen: { current: false },
      seitennavigation, spielplatz: { hatLesbareWahl: () => true, schreibe: async <T>(fn: (platz: 1) => Promise<T>) => await fn(1) },
      ablage, hole: async () => ({ transaction: transaktion }), LADEN: 'spielstand', console,
      einstieg: anfang, zeige: (sicht: Sicht) => { sichtbar = sicht; }, setHinweis: () => {},
    };
    const api = runInNewContext(baueAufrufer(), umfeld) as { AppProbe: () => null; ladeStand: () => Promise<Spielstand | null> };
    const stand = await api.ladeStand();
    ok(stand);
    umfeld.einstieg = stand;
    wurzel = createRoot(container as unknown as Element);
    const app = createElement(api.AppProbe);
    await act(() => wurzel?.render(streng ? createElement(StrictMode, null, app) : app));
  }

  return {
    laden, schreibungen,
    verbergeSeite() {
      seitennavigation.seiteVerbergen(false);
      dom.window.dispatchEvent(new Event('pagehide'));
    },
    verweigereNaechsteAktuelle() { verweigereNaechsteAktuelle = true; },
    sicht() { ok(sichtbar); return sichtbar; },
    fassungen() { return [aktuell, rast].map(k => { const h = roh.get(k); ok(h); return structuredClone(h); }); },
    halteRast() {
      const vorgemerkt = spaeter<Spielstand>(), entscheidung = spaeter<boolean>();
      sperre = { wurdeVorgemerkt: vorgemerkt.freigeben, darfCommitten: entscheidung.wartet };
      return { vorgemerkt: vorgemerkt.wartet, abbrechen: () => entscheidung.freigeben(false), bestaetigen: () => entscheidung.freigeben(true) };
    },
    async ende() {
      if (wurzel) await act(() => wurzel?.unmount());
      for (const [k, wert] of Object.entries(vorher)) {
        if (wert === undefined) delete globals[k];
        else globals[k] = wert;
      }
    },
  };
}

async function warteAufSpeicherung(p: ReturnType<typeof probe>) {
  await act(async () => {
    let auftrag: Promise<void>;
    do {
      auftrag = p.sicht().schreibende();
      await auftrag;
    } while (p.sicht().schreibende() !== auftrag);
  });
}

async function rasten(p: ReturnType<typeof probe>, ort = saal.id) {
  await act(() => p.sicht().setOrtOffen(ort));
  await act(() => p.sicht().raste());
}

function pruefeHeilung(stand: Spielstand, geheilt: boolean) {
  deepStrictEqual(stand.regenten, [flussvater.id]);
  deepStrictEqual(stand.geheilt, geheilt ? [flussvater.id] : []);
  for (const id of flussvater.reinkulturen) strictEqual(stand.beutel[id], geheilt ? 1 : 2);
}

for (const frueh of [false, true]) {
  test(`${frueh ? 'Direkte Reinigung' : 'Sieg am Wehr'}: erster Rastabbruch, Reload und Talwandel ohne doppelte Folgen`, async t => {
    const p = probe();
    t.after(() => p.ende());
    await p.laden();
    await act(async () => {
      if (frueh) p.sicht().waehleRegentenaktion('reinigen');
      else p.sicht().beendeRegent('sieg');
      await p.sicht().schreibende();
    });
    await warteAufSpeicherung(p);
    const vorher = p.fassungen();
    pruefeHeilung(vorher[0].spiel, frueh);
    strictEqual(vorher[0].spiel.besiegt.includes('regent:flussvater'), !frueh);
    strictEqual(vorher[0].spiel.talwandel, undefined);
    strictEqual(regentAbgeschlossen(flussvater.id, vorher[1].spiel), false);

    const abbruch = p.halteRast();
    await rasten(p);
    const vorgemerkt = await abbruch.vorgemerkt;
    strictEqual(vorgemerkt.talwandel, true);
    strictEqual(vorgemerkt.reviere.rasten, 1);
    deepStrictEqual(vorgemerkt.tauchluft, { liter: 300, fuellung: 3 });
    deepStrictEqual(p.fassungen(), vorher);
    strictEqual(p.sicht().stand.talwandel, undefined);
    strictEqual(p.sicht().trocken, false);
    strictEqual(p.sicht().rastmeldung, undefined);
    abbruch.abbrechen();
    await act(async () => { await p.sicht().schreibende(); });
    strictEqual(p.sicht().speicherproblem(), 'rast');
    strictEqual(p.sicht().rastmeldung, undefined);
    deepStrictEqual(p.fassungen(), vorher);

    await act(async () => { p.sicht().autosave(); await p.sicht().schreibende(); });
    const nachAutosave = p.fassungen();
    pruefeHeilung(nachAutosave[0].spiel, frueh);
    strictEqual(nachAutosave[0].spiel.talwandel, undefined);
    strictEqual(nachAutosave[0].spiel.reviere.rasten, 0);
    deepStrictEqual(nachAutosave[0].spiel.tauchluft, vorher[0].spiel.tauchluft);
    deepStrictEqual(nachAutosave[0].spiel.marke, vorher[0].spiel.marke);
    deepStrictEqual(nachAutosave[1], vorher[1]);
    await p.laden();
    pruefeHeilung(p.sicht().stand, frueh);
    strictEqual(p.sicht().stand.talwandel, undefined);

    const erneut = p.halteRast();
    await rasten(p);
    deepStrictEqual(await erneut.vorgemerkt, vorgemerkt);
    await act(async () => {
      p.sicht().autosave();
      erneut.bestaetigen();
      await p.sicht().schreibende();
    });
    const nachRast = p.fassungen();
    const meldung = p.sicht().rastmeldung;
    ok(meldung);
    strictEqual(meldung.ort, saal.id);
    strictEqual(meldung.stand.letzteZuflucht, saal.id);
    strictEqual(meldung.stand.talwandel, true);
    strictEqual(p.sicht().trocken, true);
    strictEqual(p.sicht().speicherproblem(), null);
    for (const h of nachRast) {
      pruefeHeilung(h.spiel, frueh);
      strictEqual(h.spiel.talwandel, true);
      strictEqual(h.spiel.reviere.rasten, 1);
      deepStrictEqual(h.spiel.tauchluft, vorgemerkt.tauchluft);
      strictEqual(talwandelBeiRast(h.spiel), null);
    }
    strictEqual(p.schreibungen.filter(s => s.rast?.talwandel === true).length, 1);
    await p.laden();
    strictEqual(p.sicht().stand.talwandel, true);
    strictEqual(p.sicht().trocken, true);
    deepStrictEqual(p.sicht().luft, vorgemerkt.tauchluft);
    await act(async () => {
      p.sicht().waehleRegentenaktion(frueh ? 'reinigen' : 'umschreiben');
      await p.sicht().schreibende();
    });
    await warteAufSpeicherung(p);
    const nachHeilung = p.fassungen();
    pruefeHeilung(nachHeilung[0].spiel, true);
    strictEqual(nachHeilung[0].spiel.talwandel, true);
    deepStrictEqual(nachHeilung[1], nachRast[1]);
    await p.laden();
    pruefeHeilung(p.sicht().stand, true);
    strictEqual(regentenfortschritt(flussvater, p.sicht().stand, 'umschreiben'), null);
  });
}

test('Positions-Autosave zwischen früher Reinigung und React-Commit hält die bestätigte Reinigung beim Rastabbruch fest', async t => {
  const p = probe(vorDemWehr, false);
  t.after(() => p.ende());
  await p.laden();
  await act(() => {
    p.sicht().waehleRegentenaktion('reinigen');
    p.sicht().geheZu(61, 62);
    p.sicht().autosave();
  });
  await warteAufSpeicherung(p);
  deepStrictEqual(p.sicht().stand.geheilt, [flussvater.id]);
  ok(p.schreibungen.some(s => s.aktuell.geheilt.includes(flussvater.id)), 'Die Reinigung muss bestätigt worden sein');
  deepStrictEqual(p.fassungen()[0].spiel.position, [61, 62]);

  const abbruch = p.halteRast();
  await rasten(p);
  strictEqual((await abbruch.vorgemerkt).talwandel, true);
  abbruch.abbrechen();
  await warteAufSpeicherung(p);
  await p.laden();
  pruefeHeilung(p.sicht().stand, true);
  strictEqual(p.sicht().stand.talwandel, undefined);
});

test('Positions-Autosave nach später Heilung hält Marke, Revier und den neuen Ort zusammen', async t => {
  const p = probe(vorDemWehr, false);
  t.after(() => p.ende());
  await p.laden();
  await act(() => p.sicht().beendeRegent('sieg'));
  await warteAufSpeicherung(p);
  await rasten(p);
  await warteAufSpeicherung(p);
  const ersteRast = p.fassungen()[1];
  strictEqual(ersteRast.spiel.talwandel, true);
  strictEqual(ersteRast.spiel.reviere.rasten, 1);
  await p.laden();
  await act(() => {
    p.sicht().waehleRegentenaktion('umschreiben');
    p.sicht().geheZu(71, 72);
    p.sicht().autosave();
  });
  await warteAufSpeicherung(p);
  deepStrictEqual(p.fassungen()[1], ersteRast);
  await p.laden();
  pruefeHeilung(p.sicht().stand, true);
  strictEqual(p.sicht().stand.talwandel, true);
  deepStrictEqual(p.sicht().stand.position, [71, 72]);
  deepStrictEqual(p.sicht().stand.marke, ersteRast.spiel.marke);
  deepStrictEqual(p.sicht().stand.reviere, ersteRast.spiel.reviere);
  deepStrictEqual(p.sicht().stand.tauchluft, ersteRast.spiel.tauchluft);
  await rasten(p);
  await warteAufSpeicherung(p);
  const zweiteRast = p.fassungen()[1].spiel;
  strictEqual(zweiteRast.reviere.rasten, 2);
  strictEqual(talwandelBeiRast(zweiteRast), null);
  pruefeHeilung(zweiteRast, true);
});

const amStadel: Spielstand = {
  ...vorDemWehr, region: fahlmoos.id, position: [-538, 576], letzteZuflucht: saal.id,
  team: [{ kreatur: 'sporenhahn', stufe: 3, erfahrung: 14, kp: 7, zustand: 'rein' }],
  regenten: [flussvater.id], geheilt: [flussvater.id], orte: [torfstadel.id],
  auftraege: { [torfkern.id]: 'angenommen' },
};

async function ersterSiegImMoor(p: ReturnType<typeof probe>) {
  await p.laden();
  await act(() => p.sicht().beendeRegent('sieg'));
  await warteAufSpeicherung(p);
  const stand = p.fassungen()[0].spiel;
  deepStrictEqual(stand.regenten, [flussvater.id, brutmutter.id]);
  strictEqual(stand.besiegt.includes('regent:brutmutter'), true);
  strictEqual(stand.marke.ladung, 0);
  strictEqual(stand.team[0].kp, 7);
}

const folgeaktionen: Array<[string, (p: ReturnType<typeof probe>) => void]> = [
  ['Still-Autosave', p => p.sicht().autosave()],
  ['erneuter Ortsbesuch', p => p.sicht().oeffneOrt(torfstadel.id)],
  ['erster Ortsbesuch', p => p.sicht().oeffneOrt(hinterauer.id)],
  ['Torfkern-Gespräch', p => p.sicht().holeAuftrag(torfkern.id)],
  ['pagehide', p => p.verbergeSeite()],
];

for (const [name, aktion] of folgeaktionen) {
  test(`Stadel nach dem ersten Sieg: ${name} speichert die abgebrochene Erholung nicht`, async t => {
    const p = probe(amStadel);
    t.after(() => p.ende());
    await ersterSiegImMoor(p);
    const vor = p.fassungen();
    const sperre = p.halteRast();
    await rasten(p, torfstadel.id);
    const geplant = await sperre.vorgemerkt;
    strictEqual(geplant.marke.ladung, markenFassung(geplant));
    strictEqual(geplant.team[0].kp, 40);
    strictEqual(geplant.letzteZuflucht, torfstadel.id);
    strictEqual(geplant.talwandel, true);
    deepStrictEqual(p.fassungen(), vor);
    sperre.abbrechen();
    await warteAufSpeicherung(p);
    strictEqual(p.sicht().speicherproblem(), 'rast');
    await act(() => {
      p.sicht().geheZu(-540, 579);
      aktion(p);
    });
    await warteAufSpeicherung(p);
    const [aktuellDanach, rastDanach] = p.fassungen();
    strictEqual(aktuellDanach.spiel.marke.ladung, 0);
    deepStrictEqual(aktuellDanach.spiel.team, vor[0].spiel.team);
    strictEqual(aktuellDanach.spiel.letzteZuflucht, saal.id);
    strictEqual(aktuellDanach.spiel.talwandel, undefined);
    strictEqual(aktuellDanach.spiel.reviere.rasten, 0);
    deepStrictEqual(aktuellDanach.spiel.tauchluft, vor[0].spiel.tauchluft);
    deepStrictEqual(aktuellDanach.spiel.regenten, vor[0].spiel.regenten);
    deepStrictEqual(aktuellDanach.spiel.position, [-540, 579]);
    deepStrictEqual(rastDanach, vor[1]);
    if (name === 'erster Ortsbesuch') ok(aktuellDanach.spiel.orte.includes(hinterauer.id));
    if (name === 'Torfkern-Gespräch') strictEqual(aktuellDanach.spiel.beutel.torfkern, 1);
    strictEqual(p.sicht().stand.marke.ladung, 0);
    strictEqual(p.sicht().team[0].kp, 7);
    strictEqual(p.sicht().speicherproblem(), 'rast');
    await act(async () => { strictEqual(await p.sicht().geheHinueber(oental.id), false); });
    await p.laden();
    deepStrictEqual(p.sicht().stand, aktuellDanach.spiel);
  });
}

test('Stadel nach dem ersten Sieg: bestätigte Erholung übersteht ein eingereihtes Gespräch und einen verweigerten Folgeauftrag', async t => {
  const p = probe(amStadel, false);
  t.after(() => p.ende());
  await ersterSiegImMoor(p);
  const sperre = p.halteRast();
  await rasten(p, torfstadel.id);
  const vorgesehen = await sperre.vorgemerkt;
  strictEqual(p.sicht().team[0].kp, 7);
  strictEqual(p.sicht().stand.marke.ladung, 0);
  await act(() => {
    p.sicht().geheZu(-542, 581);
    p.sicht().holeAuftrag(torfkern.id);
  });
  const vor = p.fassungen();
  strictEqual(vor[0].spiel.beutel.torfkern, undefined);
  p.verweigereNaechsteAktuelle();
  sperre.bestaetigen();
  await warteAufSpeicherung(p);
  const [bestaetigt, rastDanach] = p.fassungen();
  deepStrictEqual(bestaetigt.spiel, vorgesehen);
  deepStrictEqual(rastDanach.spiel, vorgesehen);
  strictEqual(p.sicht().speicherproblem(), 'aktuell');
  strictEqual(p.sicht().team[0].kp, 40);
  await act(() => p.verbergeSeite());
  await warteAufSpeicherung(p);
  const [nachRetry, rastNachRetry] = p.fassungen();
  deepStrictEqual(nachRetry.spiel, { ...vorgesehen,
    position: [-542, 581], beutel: { ...vorgesehen.beutel, torfkern: 1 },
    auftraege: { ...vorgesehen.auftraege, [torfkern.id]: 'abgeholt' },
  });
  deepStrictEqual(rastNachRetry, rastDanach);
  strictEqual(p.sicht().speicherproblem(), null);
  strictEqual(p.schreibungen.filter(s => s.rast?.talwandel).length, 1);
  await p.laden();
  deepStrictEqual(p.sicht().stand, nachRetry.spiel);
});

test('Stadel nach dem ersten Sieg: ein älterer Gesprächsknopf liest die inzwischen bestätigte Mannschaft', async t => {
  const p = probe(amStadel);
  t.after(() => p.ende());
  await ersterSiegImMoor(p);
  const alteSchaltflaeche = p.sicht().holeAuftrag;
  await rasten(p, torfstadel.id);
  await warteAufSpeicherung(p);
  const davor = p.fassungen();
  strictEqual(davor[0].spiel.team[0].kp, 40);
  await act(() => alteSchaltflaeche(torfkern.id));
  await warteAufSpeicherung(p);
  const danach = p.fassungen();
  deepStrictEqual(danach[0].spiel, { ...davor[0].spiel,
    beutel: { ...davor[0].spiel.beutel, torfkern: 1 },
    auftraege: { ...davor[0].spiel.auftraege, [torfkern.id]: 'abgeholt' },
  });
  deepStrictEqual(danach[1], davor[1]);
});

test('Stadel: ein älterer Teamstand ohne Befallseintrag übernimmt die bestätigte Erholung', async t => {
  const alterEintrag = { kreatur: 'sporenhahn', stufe: 3, erfahrung: 14, kp: 7 };
  const p = probe({ ...amStadel, team: [alterEintrag] });
  t.after(() => p.ende());
  await p.laden();
  strictEqual(p.sicht().stand.team[0].zustand, undefined);
  await rasten(p, torfstadel.id);
  await warteAufSpeicherung(p);
  strictEqual(p.sicht().team[0].kp, 40);
  strictEqual(p.sicht().stand.team[0].kp, 40);
  strictEqual(p.fassungen()[0].spiel.team[0].kp, 40);
});
