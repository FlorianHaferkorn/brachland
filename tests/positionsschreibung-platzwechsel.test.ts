import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { act, createElement, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { neueSpielplatzbindung, type Platzwechsel } from '../src/spiel/spielplatz.js';
import { ladePlatz, schluessel, schreibePlatz, verpacke, type Ablage, type Platz } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { neueSeitennavigation } from '../src/spiel/wiederaufnahme.js';
import { neueTauchluft } from '../src/spieler/tauchen.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';

const teamVorher = [{ kreatur: 'sporenhahn', stufe: 3, erfahrung: 0, kp: 24, zustand: 'rein' }] satisfies Spielstand['team'];
const teamAktuell = [{ ...teamVorher[0], erfahrung: 14, kp: 17 },
  { kreatur: 'moderotter', stufe: 1, erfahrung: 0, kp: 12, zustand: 'rein' }] satisfies Spielstand['team'];
const quelle: Spielstand = { ...LEERER_STAND, team: teamVorher, beutel: { kraeutersud: 2, tauchzeug: 1 },
  tauchluft: { liter: 84, fuellung: 2 }, position: [18, 19] };
const ziel: Spielstand = { ...LEERER_STAND, beutel: { kraeutersud: 5 }, position: [3, 5], fragmente: ['stauwehr'] };
const fund = 'absetzbecken';
const position: Spielstand['position'] = [85, 67];

function parse(pfad: string) {
  return ts.createSourceFile(pfad, readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
}

function deklaration(quelltext: readonly ts.Statement[], name: string) {
  const auswahl = quelltext.filter(s => (ts.isFunctionDeclaration(s) && s.name?.text === name)
    || (ts.isVariableStatement(s) && s.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name)));
  strictEqual(auswahl.length, 1, 'Quellanker ' + name);
  return auswahl[0].getText().replace(/^export /, '');
}

const main = parse('src/main.tsx').statements;
const app = main.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App')?.body?.statements;
ok(app);
const autosave = app.filter(s => ts.isExpressionStatement(s) && s.getText().startsWith('sichereStillRef.current = '));
strictEqual(autosave.length, 1);

function baueApp() {
  const quellsicherung = deklaration(app!, 'mitGesicherterQuelle');
  return ts.transpileModule(`
    ${deklaration(parse('src/data/inhalte.ts').statements, 'ausKaempferId')}
    ${['schreibeImDokument', 'letzteSchreibung', 'speichereImDokument'].map(n => deklaration(main, n)).join('\n')}
    function AppProbe() {
      const [stand, setStand] = useState(einstieg);
      const standRef = useRef(stand);
      standRef.current = stand;
      const spielerRef = useRef(null), spielerSprung = useRef(null);
      const kaempferAus = team => team.map(k => ({ id: k.kreatur + '-s1-l' + k.stufe, kp: k.kp, zustand: k.zustand }));
      const teamRef = useRef(kaempferAus(einstieg.team)), erfahrungRef = useRef(einstieg.team.map(k => k.erfahrung));
      const tauchluft = useRef(neueTauchluft(einstieg.tauchluft));
      const sichereStillRef = useRef(null);
      const ausstehendeUmweltniederlage = useRef(false), aufwachSperre = useRef(false);
      const ankunftOffen = false, ankunftFehler = false;
      const sichereMannschaft = team => {
        teamRef.current = kaempferAus(team);
        erfahrungRef.current = team.map(k => k.erfahrung);
        sichere({}, teamRef.current);
      };
      ${['speichereStand', 'standMit', 'sichere', 'verbrauche', 'findeFragment', 'oeffneOrt'].map(n => deklaration(app!, n)).join('\n')}
      ${quellsicherung}
      ${autosave[0].getText()}
      useLayoutEffect(() => zeige({
        stand, verbrauche, findeFragment, oeffneOrt, sichereMannschaft, autosave: sichereStillRef.current,
        position: ([x, z]) => { spielerRef.current = { position: { x, z } }; },
        schreibende: () => letzteSchreibung,
        wechslePlatz: platz => mitGesicherterQuelle(() => wechsleSpielplatz(platz, () => letzteSchreibung, id => id === 'oental')),
      }));
      return null;
    }
    AppProbe;
  `, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}

type Sicht = {
  stand: Spielstand;
  verbrauche(id: string): void;
  oeffneOrt(id: string): void;
  findeFragment(id: string): void;
  sichereMannschaft(team: Spielstand['team']): void;
  autosave(): void;
  position(position: Spielstand['position']): void;
  schreibende(): Promise<void>;
  wechslePlatz(platz: Platz): Promise<Platzwechsel>;
};

const speicher = () => {
  const daten = new Map<string, string>();
  return { getItem: (k: string) => daten.get(k) ?? null, setItem: (k: string, v: string) => { daten.set(k, v); },
    removeItem: (k: string) => { daten.delete(k); } };
};

function profil() {
  const roh = new Map<string, unknown>();
  const sitzung = speicher();
  const dauerhaft = speicher();
  for (const [platz, stand] of [[1, quelle], [2, ziel]] as const) {
    for (const fassung of ['aktuell', 'rast'] as const) roh.set(schluessel(platz, fassung), verpacke(stand, new Date(platz)));
  }
  const ablage: Ablage = {
    lies: async k => structuredClone(roh.get(k)),
    schreibe: async (k, h) => { roh.set(k, structuredClone(h)); },
    schluessel: async () => [...roh.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      roh.set(aktuell, structuredClone(huelle));
      if (raste || !roh.has(rast)) roh.set(rast, structuredClone(huelle));
    },
  };
  let verweigerteAuftraege = 0;
  const versuche: { platz: Platz; stand: Spielstand; ok: boolean }[] = [];
  let dokumentnr = 0;
  let navigationen = 0;
  const dokument = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
  const globals = globalThis as Record<string, unknown>;
  const dom = { document: dokument, window: { document: dokument, HTMLIFrameElement: class {} }, IS_REACT_ACT_ENVIRONMENT: true };
  const vorher = Object.fromEntries(Object.keys(dom).map(k => [k, globals[k]]));
  Object.assign(globals, dom);
  const container = { nodeType: 1, tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: { ...dokument, defaultView: dom.window }, addEventListener() {}, removeEventListener() {} };
  let wurzel: ReturnType<typeof createRoot> | undefined;

  const kampf = { current: false };
  async function laden() {
    if (wurzel) await act(() => wurzel?.unmount());
    const seitennavigation = neueSeitennavigation(() => {});
    seitennavigation.uebernimmDokument(sitzung, `doc-${++dokumentnr}`);
    let sichtbar: Sicht | undefined;
    let problem: 'aktuell' | null = null;
    const bindung = neueSpielplatzbindung({
      dauerhaft: () => dauerhaft, sitzung: () => sitzung, speicherproblem: () => problem,
      leseZielregion: async platz => {
        const l = await ladePlatz(ablage, platz, ergaenzeStand, undefined, true);
        return l.art === 'geladen' ? l.stand.region : undefined;
      },
      belegeAbfahrt: () => seitennavigation.beginneReise() && seitennavigation.fahreAb() ? seitennavigation.brichReiseAb : undefined,
      neuStarten: adresse => { strictEqual(adresse, '/'); navigationen++; },
    });
    const geladen = await ladePlatz(ablage, bindung.aktiverPlatz(), ergaenzeStand);
    ok(geladen.art === 'geladen');
    const AppProbe = runInNewContext(baueApp(), { STUECK: null, SCHIEBERORT: null,
      useState, useRef, useCallback, useLayoutEffect, neueRastschreibung, neueTauchluft, BEWEGUNG,
      seitennavigation, wechsleSpielplatz: bindung.wechsle, speicherproblem: () => problem, fremderStand: () => false,
      schreibeBestaetigt: async (stand: Spielstand) => (await bindung.schreibe(async platz => {
        const verweigert = verweigerteAuftraege > 0;
        if (verweigert) verweigerteAuftraege--;
        const ok = !verweigert && (await schreibePlatz(ablage, platz, stand)).ok;
        versuche.push({ platz, stand: structuredClone(stand), ok });
        problem = ok ? null : 'aktuell';
        return ok;
      })) ?? false,
      einstieg: geladen.stand, AKTIVE_REGION: geladen.stand.region, MESSADRESSE: false, KAMPFPLATZ: false, BEWOHNER_AN: false, mitUhr: (s: unknown) => s, lebensvorrat: { current: 1 }, ausStand, mitVorrat, VOLL, sturz,
      menueSchalter: { aktiv: () => false }, orttasten: { aktiv: () => false }, fundtasten: { oeffne: () => {} },
      kampfLaeuftRef: kampf, weltKampfRef: { current: null },
      setErstsatz: () => {}, setBlicktHinein: () => {}, beginneEinblick: () => false, setOrtOffen: () => {}, lehrankunft: () => undefined, HIESIGE_WANDERFIGUREN: [],
      setFragment: () => {}, aufwachSperre: { current: false }, ausstehendeUmweltniederlage: { current: null },
      ankunftOffen: false, ankunftFehler: false, zeige: (sicht: Sicht) => { sichtbar = sicht; },
    }) as () => null;
    wurzel = createRoot(container as unknown as Element);
    await act(() => wurzel?.render(createElement(AppProbe)));
    return { platz: bindung.aktiverPlatz, sicht: () => { ok(sichtbar); return sichtbar; } };
  }

  return {
    kampf, laden, versuche, sperren: (anzahl = 1) => { verweigerteAuftraege = anzahl; }, navigationen: () => navigationen,
    fassungen: (platz: Platz) => ['aktuell', 'rast'].map(f => structuredClone(roh.get(`platz-${platz}/${f}`))),
    async stand(platz: Platz) {
      const l = await ladePlatz(ablage, platz, ergaenzeStand, undefined, true);
      ok(l.art === 'geladen');
      return l.stand;
    },
    async ende() {
      if (wurzel) await act(() => wurzel?.unmount());
      for (const [k, v] of Object.entries(vorher)) {
        if (v === undefined) delete globals[k];
        else globals[k] = v;
      }
    },
  };
}

type Dokument = Awaited<ReturnType<ReturnType<typeof profil>['laden']>>;

async function warte(a: Dokument) {
  await act(async () => {
    let auftrag: Promise<void>;
    do { auftrag = a.sicht().schreibende(); await auftrag; } while (auftrag !== a.sicht().schreibende());
  });
}

async function vorbereiten(a: Dokument) {
  await act(() => a.sicht().sichereMannschaft(teamAktuell));
  await warte(a);
  await act(() => a.sicht().verbrauche('kraeutersud'));
  await warte(a);
}

test('Still-Autosave nach verweigerter Fundschreibung sichert Mannschaft, Verbrauch und Entdeckung zusammen', async t => {
  const p = profil();
  t.after(() => p.ende());
  await vorbereiten(await p.laden());
  const a = await p.laden();
  const vorher = p.fassungen(1);
  p.sperren();
  await act(() => {
    a.sicht().findeFragment(fund);
    a.sicht().position(position);
    a.sicht().autosave();
  });
  await warte(a);
  deepStrictEqual(p.versuche.slice(-2).map(v => [v.ok, v.stand.fragmente]), [[false, [fund]], [true, [fund]]]);
  deepStrictEqual(p.fassungen(1)[1], vorher[1]);
  const reload = await p.laden();
  deepStrictEqual(reload.sicht().stand.team, teamAktuell);
  deepStrictEqual(reload.sicht().stand.fragmente, [fund]);
  strictEqual(reload.sicht().stand.beutel.kraeutersud, 1);
  deepStrictEqual(reload.sicht().stand.position, position);
});

test('Still-Autosave wiederholt eine verweigerte Vollschreibung mit den neuen Mannschaftswerten', async t => {
  const p = profil();
  t.after(() => p.ende());
  const alt = await p.laden();
  await act(() => alt.sicht().findeFragment(fund));
  await warte(alt);
  await act(() => alt.sicht().verbrauche('kraeutersud'));
  await warte(alt);
  const a = await p.laden();
  p.sperren();
  await act(() => {
    a.sicht().sichereMannschaft(teamAktuell);
    a.sicht().position(position);
    a.sicht().autosave();
  });
  await warte(a);
  deepStrictEqual(p.versuche.slice(-2).map(v => [v.ok, v.stand.team]), [[false, teamAktuell], [true, teamAktuell]]);
  const reload = await p.laden();
  deepStrictEqual(reload.sicht().stand.team, teamAktuell);
  deepStrictEqual(reload.sicht().stand.position, position);
  deepStrictEqual(reload.sicht().stand.fragmente, [fund]);
  strictEqual(reload.sicht().stand.beutel.kraeutersud, 1);
});

test('Ein Fund am Weg wartet, bis der Kampf vorbei ist (D941)', async t => {
  const p = profil();
  t.after(() => p.ende());
  const a = await p.laden();
  p.kampf.current = true;
  await act(() => a.sicht().findeFragment(fund));
  await warte(a);
  deepStrictEqual(a.sicht().stand.fragmente.includes(fund), false);
  p.kampf.current = false;
  await act(() => a.sicht().findeFragment(fund));
  await warte(a);
  deepStrictEqual((await p.stand(1)).fragmente.includes(fund), true);
});

async function pruefePlatzwechsel() {
  const p = profil();
  try {
    await vorbereiten(await p.laden());
    const a = await p.laden();
    const zielVorher = p.fassungen(2);
    p.sperren();
    let wechsel: Promise<Platzwechsel> | undefined;
    await act(() => {
      a.sicht().findeFragment(fund);
      a.sicht().position(position);
      wechsel = a.sicht().wechslePlatz(2);
    });
    deepStrictEqual(await wechsel, { ok: true });
    strictEqual(p.navigationen(), 1);
    const neu = await p.laden();
    strictEqual(neu.platz(), 2);
    deepStrictEqual(neu.sicht().stand, ziel);
    deepStrictEqual(p.fassungen(2), zielVorher);
    strictEqual(p.versuche.at(-2)?.ok, false);
    deepStrictEqual(p.versuche.at(-2)?.stand.fragmente, [fund]);
    const quelleNachWechsel = await p.stand(1);
    deepStrictEqual(quelleNachWechsel.team, teamAktuell);
    strictEqual(quelleNachWechsel.beutel.kraeutersud, 1);
    deepStrictEqual(quelleNachWechsel.position, position);
    deepStrictEqual(quelleNachWechsel.fragmente, [fund], 'Die Quellsicherung muss den fehlgeschlagenen Fund erneut sichern');
    const vorAltemAufruf = p.versuche.length;
    await act(() => a.sicht().autosave());
    strictEqual(p.versuche.length, vorAltemAufruf, 'Alter Dokument-Autosave bleibt gesperrt');
    await act(() => {
      neu.sicht().position([25, 27]);
      neu.sicht().autosave();
    });
    await warte(neu);
    deepStrictEqual(await p.stand(2), { ...ziel, position: [25, 27] });
    deepStrictEqual(await p.stand(1), quelleNachWechsel);
  } finally { await p.ende(); }
}

test('Wechsel auf älteren Platz erhält einen zuvor nicht geschriebenen Fund im Quellplatz', async () => {
  await pruefePlatzwechsel();
});

test('Verweigert die Quelle auch den Wiederholungsauftrag, bleibt die Auswahl bis zur nächsten Bestätigung unverändert', async t => {
  const p = profil();
  t.after(() => p.ende());
  await vorbereiten(await p.laden());
  const a = await p.laden();
  const vorher = [p.fassungen(1), p.fassungen(2)];
  p.sperren(2);
  let wechsel: Promise<Platzwechsel> | undefined;
  await act(() => {
    a.sicht().findeFragment(fund);
    wechsel = a.sicht().wechslePlatz(2);
  });
  strictEqual((await wechsel)?.ok, false);
  strictEqual(a.platz(), 1);
  strictEqual(p.navigationen(), 0);
  deepStrictEqual([p.fassungen(1), p.fassungen(2)], vorher);
  deepStrictEqual(p.versuche.slice(-2).map(v => [v.ok, v.stand.fragmente]), [[false, [fund]], [false, [fund]]]);
  await act(async () => { strictEqual((await a.sicht().wechslePlatz(2)).ok, true); });
  strictEqual(p.navigationen(), 1);
  deepStrictEqual((await p.stand(1)).fragmente, [fund]);
  deepStrictEqual(p.fassungen(2), vorher[1]);
});

test('Erstbesuch und Rückkehr schreiben die Position am Gesprächsort und behalten die Rast', async t => {
  const p = profil();
  t.after(() => p.ende());
  const a = await p.laden();
  const rast = p.fassungen(1)[1];
  for (const punkt of [position, [83, 66] as [number, number]]) {
    a.sicht().position(punkt);
    await act(() => a.sicht().oeffneOrt('dorf-wirt'));
    await warte(a);
    const stand = await p.stand(1);
    deepStrictEqual(stand.orte, ['dorf-wirt']);
    deepStrictEqual(stand.position, punkt);
    deepStrictEqual(stand.team, teamVorher);
    const vorher = p.fassungen(1), versuche = p.versuche.length;
    await act(() => a.sicht().oeffneOrt('dorf-wirt'));
    await warte(a);
    strictEqual(p.versuche.length, versuche, 'Öffnen ohne Bewegung ändert auch den Zeitstempel nicht');
    deepStrictEqual(p.fassungen(1), vorher);
    deepStrictEqual(p.fassungen(1)[1], rast);
  }
});
