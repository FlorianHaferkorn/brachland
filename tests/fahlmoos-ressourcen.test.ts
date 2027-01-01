import assert from 'node:assert/strict';
import { ausStand, mitVorrat, sturz, VOLL } from '../src/kampf/lebensvorrat.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { after, test, type TestContext } from 'node:test';
import { registerHooks } from 'node:module';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Kaempfer, Team } from '../src/engine/battle.js';
import { waehleMove } from '../src/engine/battle.js';
import type { KampfEnde } from '../src/ui/BattleScreen.js';
import {
  blickAuf, drehe, loeseBlock, neueMarke, PARADE, puffere, ruesteAus, setzeBlockAn, simuliere, ZIELEN,
} from '../src/kampf/echtzeit.js';
import { giltAuftrag, wirdGereinigt } from '../src/spiel/aufnahmebruecke.js';
import { baueKampfwelt, wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { kampfbericht, type Kampfbericht } from '../src/kampf/kampfende.js';
import { neuerKampfabschluss } from '../src/kampf/kampfabschluss.js';
import { drueckeReinigen, reinigenLage } from '../src/kampf/markengriff.js';
import { holeAb, lage, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung, materialVonGetoeteten, teileBeute, SCHMIEDE_WAEHRUNG } from '../src/spiel/begegnungen.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { verhaerteterZu } from '../src/spiel/verhaertete.js';
import { nordhangMolche, fahlmoosMolchhinweis, istZugvorkommen, molchweg, reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { fehlende, regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { MARIONETTE, marionettenLage } from '../src/spiel/befall.js';
import { laeuterung, markenFassung, markenLadung } from '../src/spiel/marke.js';
import { neueSeitennavigation } from '../src/spiel/wiederaufnahme.js';
import { neueRastschreibung, uebernimmRastErholung } from '../src/spiel/rastschreibung.js';
import { ladungNachRast, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { angebot, bezahlbar, bezahle, MAX_STUFE } from '../src/spiel/schmiede.js';
import { ladePlatz, oeffne, schluessel, schreibePlatz, type Ablage, type Fassung } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { RegentenEingabe, regentenAktionen } from '../src/ui/regentenEingabe.js';
import { regionaleVorkommen, vorkommenSaatId } from '../src/world/vorkommen-id.js';
import type { Vorkommen } from '../src/world/vorkommen.js';
// @ts-expect-error Der bestehende Browserhelfer hat keine MJS-Typdeklaration.
import { spieleMolch } from '../tools/mess/moorbegegnung.mjs';
import { ladeMoorweg, ladeMoorroute, type Punkt } from '../tools/mess/moorweg-probe.js';
import {
  fangeWehrtier, fuehreWehrkampf, istErsteWehrrast, liesKampfbild, pruefeSiegstand, wehrteam,
} from '../tools/mess/wehrkampf.mjs';
import { ladeWehrvorkommen } from '../tools/mess/wehrkampf-daten.js';

interface Dokument {
  nodeType: number;
  activeElement: Knoten;
  hidden: boolean;
  body: Knoten;
  defaultView: EventTarget;
  createElement: (tag: string) => Knoten;
  createTextNode: (text: string) => Knoten;
}

/** Kleines Host-DOM für echte React-Commits im Node-Prozess. */
class Knoten extends EventTarget {
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
  readonly style = {};
  readonly attribute = new Map<string, string>();
  readonly childNodes: Knoten[] = [];
  parentNode: Knoten | null = null;
  nodeValue: string | null = null;

  constructor(readonly nodeName: string, readonly ownerDocument: Dokument, readonly nodeType = 1) { super(); }

  get tagName() { return this.nodeName.toUpperCase(); }
  get localName() { return this.nodeName.toLowerCase(); }
  get children(): Knoten[] { return this.childNodes.filter(k => k.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  querySelectorAll(tag: string) { return alle(this).slice(1).filter(k => k.nodeName === tag); }
  querySelector(tag: string) { return this.querySelectorAll(tag)[0] ?? null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected(): boolean { return this === this.ownerDocument.body || !!this.parentNode?.isConnected; }
  get textContent(): string { return this.nodeValue ?? this.childNodes.map(k => k.textContent).join(''); }
  set textContent(text: string) {
    for (const kind of [...this.childNodes]) this.removeChild(kind);
    if (text) this.appendChild(this.ownerDocument.createTextNode(text));
  }
  setAttribute(name: string, wert: string) { this.attribute.set(name, String(wert)); }
  getAttribute(name: string) { return this.attribute.get(name) ?? null; }
  removeAttribute(name: string) { this.attribute.delete(name); }
  appendChild(kind: Knoten) { return this.insertBefore(kind, null); }
  insertBefore(kind: Knoten, vor: Knoten | null) {
    kind.parentNode?.removeChild(kind);
    this.childNodes.splice(vor ? this.childNodes.indexOf(vor) : this.childNodes.length, 0, kind);
    kind.parentNode = this;
    return kind;
  }
  removeChild(kind: Knoten) {
    this.childNodes.splice(this.childNodes.indexOf(kind), 1);
    kind.parentNode = null;
    if (kind.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    return kind;
  }
  contains(kind: unknown): boolean { return this === kind || this.childNodes.some(k => k.contains(kind)); }

  click() {
    if (this.attribute.has('disabled')) return;
    const event = Object.assign(new Event('click', { bubbles: true, cancelable: true }), { button: 0 });
    Object.defineProperty(event, 'target', { value: this });
    this.ownerDocument.body.firstChild?.dispatchEvent(event);
  }
}

const welt = await ladeMoorweg();

const daten = await import('../src/data/inhalte.js');
// Die normale Komponente bleibt unverändert. Ohne Bild-Prop wird ihre
// dekorative Bühne nicht benötigt. Der Stub meldet jeden Render als Fehler.
const grafik = registerHooks({
  load(url, kontext, weiter) {
    if (!url.endsWith('/src/ui/Kampfbuehne.tsx')) return weiter(url, kontext);
    return { format: 'module', source: 'export function Kampfbuehne(){throw Error("Unerwartete Bühne");}', shortCircuit: true };
  },
});
const { Kampfbildschirm } = await import('../src/ui/BattleScreen.js').finally(() => grafik.deregister());

function alle(k: Knoten): Knoten[] { return [k, ...k.childNodes.flatMap(alle)]; }

type KampfOptionen = { seed: number; fangbar: boolean };

async function kampfUI(t: TestContext, team: Team, gegner: Kaempfer, optionen: KampfOptionen, beutel: Record<string, number>) {
  const fenster = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  const dokument = Object.assign(new EventTarget(), {
    nodeType: 9, defaultView: fenster, hidden: false,
    createElement: (tag: string): Knoten => new Knoten(tag, dokument),
    createTextNode: (text: string): Knoten => Object.assign(new Knoten('#text', dokument, 3), { nodeValue: text }),
  }) as unknown as EventTarget & Dokument;
  dokument.body = dokument.activeElement = dokument.createElement('body');
  Object.assign(fenster, { document: dokument });
  const dom = { document: dokument, window: fenster, IS_REACT_ACT_ENVIRONMENT: true };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  Object.assign(globals, dom);
  const anker = dokument.body.appendChild(dokument.createElement('div'));
  const root = createRoot(anker as unknown as Element);
  let ende: KampfEnde | undefined;
  let gemountet = true;
  const entsorge = async () => {
    if (!gemountet) return;
    gemountet = false;
    await act(() => root.unmount());
    for (const name of Object.keys(dom)) {
      if (alt[name]) Object.defineProperty(globals, name, alt[name]);
      else delete globals[name];
    }
  };
  t.after(entsorge);
  await act(() => root.render(createElement(Kampfbildschirm, { team, gegner, ...optionen, beutel,
    onEnde: ergebnis => { ende = ergebnis; },
    onVerbraucht: () => { throw Error('In dieser Folge wird kein Mittel aus dem Beutel benötigt.'); },
  })));
  const auftakt = alle(anker).find(k => k.nodeType === 1 && k.textContent === 'REGENT');
  if (auftakt) await act(() => auftakt.parentNode?.click());
  const drueckeKnopf = async (text: string, passt: (k: Knoten) => boolean) => {
    const knoepfe = alle(anker).filter(k => k.nodeName === 'button' && !k.attribute.has('disabled') && passt(k));
    assert.equal(knoepfe.length, 1, 'Eindeutiger aktiver Knopf ' + text);
    await act(() => knoepfe[0].click());
  };
  const druecke = (text: string) => drueckeKnopf(text, k =>
    k.textContent === text || k.firstChild?.textContent === text || k.textContent.startsWith(text + ' —'));
  return {
    druecke, entsorge, ergebnis: () => ende,
    async wechsle(name: string) {
      await druecke('Wechseln');
      await drueckeKnopf(name, k => k.firstChild?.firstChild?.textContent.trim() === name);
    },
    fangGesperrt: () => alle(anker).some(k => k.nodeName === 'button'
      && k.attribute.has('disabled') && k.textContent === 'nicht fangbar'),
    lies: () => liesKampfbild(anker.children[0] as unknown as Element),
  };
}



const moor = daten.REGIONEN.get('fahlmoos')!;
const brutmutter = daten.REGENTEN.get(moor.regent)!;
const hinterauer = daten.ORTE.get('torfhuette-stecherin')!;
const torfstadel = daten.ORTE.get('torfstadel')!;
const auftrag = (id: string) => {
  const a = daten.AUFTRAEGE.find(a => a.id === id);
  assert(a);
  return a;
};
const karte = auftrag('die-karte-hinter-glas');
const ei = auftrag('ein-gelege-ohne-fahl');
const kern = auftrag('was-unter-dem-torf-bruetet');
const bericht = auftrag('wenn-die-brutwaerme-nachlaesst');
const frisch: Spielstand = { ...LEERER_STAND, region: moor.id, position: [...welt.huette], orte: [hinterauer.id] };
const route = ladeMoorroute();
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');
const { MIT_MODELL } = await import('../src/world/kreaturgestalt.js');
const weltdaten = entpackeWelt(JSON.parse(readFileSync(new URL('../public/world/fahlmoos.json', import.meta.url), 'utf8')).welt);
const feld = baueHoehenfeld(weltdaten, undefined, undefined, moor.nahhoehen);
const raster = weltdaten.aufloesung - 1;
const wild = regionaleVorkommen(verteileKreaturen(weltdaten, daten.STREUNENDE.filter(k => moor.kreaturen.includes(k.id)),
  (i, j) => [(j / raster - .5) * feld.breiteMeter, (i / raster - .5) * feld.tiefeMeter],
  (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter), moor.id);

function ablage() {
  const daten = new Map<string, unknown>();
  let fehler = false;
  const a: Ablage = {
    lies: async k => structuredClone(daten.get(k)),
    schreibe: async (k, wert) => { daten.set(k, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      if (fehler) { fehler = false; throw Error('Simulierter Abbruch der Speichertransaktion'); }
      const kopie = structuredClone(huelle);
      daten.set(aktuell, kopie);
      if (raste || !daten.has(rast)) daten.set(rast, kopie);
    },
  };
  return {
    a,
    abbrechen: () => { fehler = true; },
    speichere: neueRastschreibung(async (stand, opt) => {
      try { return (await schreibePlatz(a, 1, stand, opt)).ok; } catch { return false; }
    }),
    async lies(art: Fassung) {
      const o = oeffne(await a.lies(schluessel(1, art)), ergaenzeStand);
      assert(o.art === 'ok', 'Gültige Fassung ' + art);
      return o.huelle.spiel;
    },
  };
}

type Akteur = {
  lies: () => Spielstand;
  team: () => Kaempfer[];
  kampf: () => Kaempfer | null;
  kampfOptionen: () => KampfOptionen;
  anOrt: (punkt: Punkt, ort?: string) => void;
  nehme: (a: typeof karte) => void;
  hole: (a: typeof karte) => void;
  fund: (id: string) => void;
  beginne: (v: Vorkommen) => boolean;
  wildende: (b: Kampfbericht) => void;
  rueckzug: (b: Kampfbericht) => void;
  molchhinweis: () => string | undefined;
  fangEnde: (e: KampfEnde) => void;
  regentEnde: (e: KampfEnde) => void;
  waehle: (a: 'stellen' | 'vorbereiten' | 'umschreiben') => void;
  rast: () => void;
  warte: () => Promise<void>;
  erwacht: () => number;
};

/** Originale App-Aufrufer in einer kleinen Host-Umgebung, ohne Figurenrenderer und Input-Attrappen im Spiel. */
function aktionshost(anfang: Spielstand, speichere: ReturnType<typeof ablage>['speichere'], karteWelt = weltdaten): Akteur {
  const region = daten.REGIONEN.get(anfang.region);
  assert(region);
  const gelege = daten.regentOrt(region.regent, karteWelt.bbox);
  assert(gelege);
  const pfad = new URL('../src/main.tsx', import.meta.url);
  const baum = ts.createSourceFile(pfad.pathname, readFileSync(pfad, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const app = baum.statements.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App');
  assert(app?.body);
  const holeQuelle = (name: string) => {
    const s = app.body!.statements.filter(s => ts.isVariableStatement(s) &&
      s.declarationList.declarations.some(d => d.name.getText(baum) === name));
    assert.equal(s.length, 1, 'App-Anker ' + name);
    return s[0].getText(baum);
  };
  let kampfAttribute: ts.JsxAttributes | undefined;
  function sucheKampfAttribute(knoten: ts.Node): void {
    if (ts.isJsxSelfClosingElement(knoten) && knoten.tagName.getText(baum) === 'Kampfbildschirm') {
      kampfAttribute = knoten.attributes;
    }
    ts.forEachChild(knoten, sucheKampfAttribute);
  }
  sucheKampfAttribute(app);
  assert(kampfAttribute);
  const kampfAusdruck = (name: string) => {
    const attr = kampfAttribute!.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(baum) === name);
    assert(attr && ts.isJsxAttribute(attr) && attr.initializer && ts.isJsxExpression(attr.initializer));
    assert(attr.initializer.expression);
    return attr.initializer.expression.getText(baum);
  };
  const aufwachpunkt = baum.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === 'aufwachpunkt');
  assert(aufwachpunkt);
  const quelle = `
    ${aufwachpunkt.getText(baum)}
    let stand = anfang, team = anfang.team.map(e => {
      const k = baueKaempfer(e.kreatur, e.stufe, e.zustand);
      k.kp = e.kp;
      return k;
    }), standRef = { current: stand }, teamRef = { current: team };
    let ortOffen = null, begegnung = null, regentKampf = null, regentenvorbereitung = false, weltKampf = null;
    const weltKampfRef = { current: null }, erfahrungRef = { current: anfang.team.map(e => e.erfahrung) }, spielerSprung = { current: null };
    const spielerRef = { current: { position: { x: stand.position[0], z: stand.position[1] } } };
    const rastSchreibt = { current: false }, tauchluft = { current: undefined };
    const kampfLaeuftRef = { current: false }, ausstehendeUmweltniederlage = { current: null }, aufwachSperre = { current: false };
    const lagerRuhe = new Set(), menueSchalter = { aktiv: () => false }, orttasten = { aktiv: () => false };
    const fundtasten = { oeffne() {}, istAktiv: () => false };
    const regentenPad = { schliesse() {} }, regententasten = new RegentenEingabe();
    const REGION = region, AKTIVE_REGION = REGION.id, REGENT_ID = REGION.regent;
    const START_KREATUR = 'grathorn', TEAM_MAX = 6, KAMPFPLATZ = false, MESSADRESSE = false, OBERFLAECHE = true, BEWOHNER_AN = false, WETTER_AN = false, REGENT_PHASE = 0;
    const weltRef = { current: weltdaten }, ZUFLUCHT_PROBE = null;
    const ORTSPARAMETER = new URLSearchParams(), REGENTENTEXTE = REGENTEN.get(REGENT_ID).ortstexte;
    let wartet = Promise.resolve();
    const speichereStand = (s, o) => wartet = speichere(s, o);
    const setStand = v => { stand = typeof v === 'function' ? v(stand) : v; standRef.current = stand; };
    const setTeam = v => { team = v; teamRef.current = v; };
    const setFragment = () => {}, setHinweis = () => {}, setQuittung = () => {}, setRastmeldung = () => {};
    const setBegegnung = v => { begegnung = v; }, setRegentKampf = v => { regentKampf = v; };
    const setRegentenvorbereitung = v => { regentenvorbereitung = v; }, setRegentenwahl = () => {};
    const setWeltKampf = v => { weltKampf = v; }, setUmweltniederlage = () => {};
    const schliesseOrtsfenster = () => { ortOffen = null; };
    const starteWeltkampf = v => {
      weltKampfRef.current = weltKampf = { ...v, abschluss: neuerKampfabschluss() };
      return true;
    };
    const lernbogen = undefined, verbraucht = new Set(stand.besiegt);
    const gereinigte = { has: id => stand.gereinigt.includes(id) };
    const auftragstiere = { jagd: new Set(), pflege: new Set() };
    const istBefallen = id => !stand.geheilt.includes(REGENT_ID)
      && !gereinigte.has(id)
      && (istZugvorkommen(id, AKTIVE_REGION, stand.reviere)
        || wildZustand(vorkommenSaatId(id), REGENTEN.get(REGENT_ID).befall, false) === 'befallen');
    const beimRegenten = () => {
      const p = spielerRef.current.position;
      return Math.hypot(p.x - gelege[0], p.z - gelege[1]) <= 18;
    };
    const belohne = () => { throw Error('Kein Wildsieg vorgesehen'); };
    ${['standMit', 'sichere', 'findeFragment', 'nimmAuftrag', 'holeAuftrag', 'regentenTeam', 'nordhang', 'fadenwirt', 'beginneKampf',
      'beendeKampf', 'waehleRegentenaktion', 'beendeRegent', 'wacheAuf', 'kampfVorbei', 'raste'].map(holeQuelle).join('\n')}
    const sichereRef = { current: sichere };
    const liegenRef = { current: null };
    const meldeBegegnungRef = { current(e) {
      setStand(alt => {
        const neu = vermerkeBegegnung(alt, e);
        if (neu !== alt) void speichereStand(neu);
        return neu;
      });
    } };
    const auftragslage = a => lage(a, stand.auftraege, fahlmoosAuftragstaten(AKTIVE_REGION, stand));
    result = {
      lies: () => stand, team: () => team, kampf: () => regentKampf ?? begegnung?.gegner ?? null,
      kampfOptionen: () => ({ seed: ${kampfAusdruck('seed')}, fangbar: ${kampfAusdruck('fangbar')} }),
      anOrt([x, z], id) { spielerSprung.current = null; spielerRef.current.position = { x, z }; ortOffen = id ?? null; },
      nehme(a) { assert.equal(auftragslage(a), 'offen'); nimmAuftrag(a.id); },
      hole(a) { assert.equal(auftragslage(a), 'erfuellt'); holeAuftrag(a.id); },
      fund: findeFragment,
      beginne(v) { return beginneKampf(v, v.position[0], v.position[2]); },
      wildende(b) { assert(weltKampf); kampfVorbei(weltKampf, { art: 'regulaer', sieg: b.sieg, bericht: b }); },
      rueckzug(b) {
        assert(weltKampf);
        weltKampf.abschluss.bindeLeser(() => b);
        kampfVorbei(weltKampf, { art: 'rueckzug' });
      },
      molchhinweis() {
        ${holeQuelle('molchkampfhilfe')}
        return molchkampfhilfe;
      },
      fangEnde: beendeKampf, regentEnde: beendeRegent,
      waehle(a) { waehleRegentenaktion(a); regententasten.nachCommit(); },
      rast: raste, warte: () => wartet, erwacht: () => Number(!!spielerSprung.current),
    };
  `;
  const sandbox = {
    MARIONETTE, marionettenLage,
    ...daten, URLSearchParams, anfang, speichere, assert, weltdaten: karteWelt, region, gelege, useCallback: (f: unknown) => f,
    seitennavigation: neueSeitennavigation(() => {}), uebernimmRastErholung,
    useMemo: (f: () => unknown) => f(),
    lage, holeAb, nimmAn, fahlmoosAuftragstaten, nordhangMolche, fahlmoosMolchhinweis, neuerKampfabschluss, regentenAktionen, regentenfortschritt, RegentenEingabe,
    giltAuftrag, wirdGereinigt, wildbegegnungsArt, wildZustand, vorkommenSaatId, istZugvorkommen, verhaerteterZu, folgenDerBegegnung, materialVonGetoeteten, teileBeute, SCHMIEDE_WAEHRUNG,
    vermerkeBegegnung, ladungNachRast, markenLadung, markenFassung, BEWEGUNG, reviereBeiRast, result: undefined,
    lebensvorrat: { current: 1 }, ausStand, mitVorrat, VOLL, sturz, saalgehen: { current: false },
  };
  runInNewContext(ts.transpileModule(quelle, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, sandbox);
  assert(sandbox.result);
  return sandbox.result as Akteur;
}

const molchHalte = route.abschnitte.filter(a => a.art === 'molch');
const fangIds = ['sporenhahn:121:253', 'sporenhahn:142:253', 'sporenhahn:172:253', 'sporenhahn:111:288', 'sporenhahn:108:286'];

async function molchKampf(id: string, start: Punkt, stand: Spielstand, verlust = false) {
  const v = wild.find(v => vorkommenSaatId(v.id) === id);
  assert(v);
  const x = v.position[0], z = v.position[2];
  assert(Math.hypot(start[0] - x, start[1] - z) <= 4.5);
  const w = baueKampfwelt(start[0], start[1], blickAuf(start[0], start[1], x, z), ['myzelmolch'], false, [x, z]);
  w.richtung = true;
  w.marke = neueMarke();
  w.marke.ladung = markenLadung(stand);
  const s = w.spielerin, tier = w.gegner[0];
  s.linie = 'unten';
  ruesteAus(s, 'klinge');
  w.ziel = tier.id;
  let zeit = 0, abgang: number | undefined, block = false;
  function schritt(ms: number) {
    zeit += ms;
    s.y = welt.hoehe([s.x, s.z]);
    tier.y = welt.hoehe([tier.x, tier.z]);
    drehe(s, blickAuf(s.x, s.z, tier.x, tier.z), ZIELEN.drehrate, ms / 1_000);
    if (block && s.phase !== 'block') setzeBlockAn(s);
    if (!block) loeseBlock(s);
    simuliere(w, ms / 1_000, welt.kollision.schiebeRaus);
    for (const e of w.marke!.ereignisse.splice(0)) if (e.art === 'gereinigt') abgang = zeit;
  }
  if (verlust) {
    while (s.leben > 0 && zeit < 60_000) schritt(25);
    assert.equal(s.phase, 'gefallen');
  } else {
    await spieleMolch({
      lies() {
        if (abgang !== undefined && zeit - abgang > 1_500) return null;
        const l = reinigenLage(w)!;
        return {
          ich: s.phase, eigeneKP: Math.round(s.leben), tier: tier.phase,
          angriffsname: ['vorlauf', 'aktiv'].includes(tier.phase) ? tier.schlag.name : undefined,
          distanz: Number(Math.hypot(tier.x - s.x, tier.z - s.z).toFixed(1)), zielLeben: tier.leben / tier.werte.lebenMax * 100,
          greifbar: l.stufe === 'greifbar', kanal: l.stufe === 'kanal',
          parierfenster: tier.phase === 'vorlauf' && tier.schlag.vorlauf - tier.zeit <= PARADE,
          reinmeldung: abgang !== undefined,
        };
      },
      druecke(taste: string) {
        if (taste === 'j') puffere(s, 'leicht');
        else { assert.equal(taste, 'f'); assert.equal(drueckeReinigen(w), 'begonnen'); }
      },
      halte(taste: string, aktiv: boolean) { assert.equal(taste, 'u'); block = aktiv; },
      warte: schritt,
      uhr: () => zeit,
    });
    assert(tier.leben > 0);
  }
  return kampfbericht(w, ['myzelmolch']);
}

async function rundenKampf(t: TestContext, a: Akteur, erwartetesEnde: KampfEnde) {
  const team: Team = { kaempfer: a.team(), aktiv: Math.max(0, a.team().findIndex(k => k.kp > 0)) };
  const gegner = a.kampf();
  assert(gegner && gegner.maxKp === 500);
  const ui = await kampfUI(t, team, gegner, a.kampfOptionen(), a.lies().beutel);
  const zuege: { aktion: string; kp: number }[] = [];
  for (let n = 0; n < 40 && !ui.lies().ende; n++) {
    const move = waehleMove(team.kaempfer[team.aktiv], gegner);
    assert(move);
    await ui.druecke(move.name);
    zuege.push({ aktion: move.name, kp: ui.lies().kp });
  }
  assert.equal(ui.ergebnis(), undefined);
  await ui.druecke('Weiter');
  assert.equal(ui.ergebnis(), erwartetesEnde);
  await ui.entsorge();
  a.regentEnde(erwartetesEnde);
  return zuege;
}

function fangstelle(v: Vorkommen): Punkt {
  const [x, , z] = v.position;
  const punkte: Punkt[] = [[x, z], [x + 2, z], [x - 2, z], [x, z + 2], [x, z - 2], [x + 3, z], [x - 3, z]];
  const punkt = punkte.find(p => welt.wasser(p) < 1.35 && Math.hypot(...welt.kollision.schiebeRaus(...p).map((w, i) => w - p[i])) < .01);
  assert(punkt && Math.hypot(punkt[0] - x, punkt[1] - z) < 4.5, 'Keine örtlich gültige Fangstelle ' + v.id);
  return punkt;
}

async function erarbeiteEiprobe(s: Akteur) {
  const startLadung = markenLadung(s.lies());

  const startLaeuterung = laeuterung(s.lies());
  s.anOrt(welt.huette, hinterauer.id);
  s.nehme(karte);
  assert.throws(() => s.hole(karte));
  const fragment = daten.FRAGMENTE.get('diensthuette-hochrunst');
  assert(fragment?.region === moor.id);
  s.anOrt(daten.nachMetern(fragment.ort, weltdaten.bbox));
  s.fund(fragment.id);
  s.anOrt(welt.huette, hinterauer.id);
  s.hole(karte);
  s.nehme(ei);
  assert.throws(() => s.hole(ei));
  for (const [i, halt] of molchHalte.entries()) {
    const v = wild.find(v => v.id === halt.id);
    assert(v);
    const punkt = route.punkte[halt.bis];
    s.anOrt(punkt);
    assert(s.beginne(v));
    const b = await molchKampf(vorkommenSaatId(v.id), punkt, s.lies());
    assert(b.sieg && b.gegner[0].ausgang === 'gereinigt');
    s.wildende(b);
    await s.warte();
    assert.equal(werteZiel(ei.ziel, s.lies()).ist, i + 1);
    assert.equal(markenLadung(s.lies()), startLadung - i - 1);
    assert.equal(laeuterung(s.lies()), startLaeuterung + i + 1);
  }
  s.anOrt(welt.huette, hinterauer.id);
  s.hole(ei);
}

test('Leerer Fortschritt bei Hinterauer reicht mit lokalen Fängen bis zur bestätigten Brutmutter-Heilung', async t => {
  const a = ablage(), s = aktionshost(frisch, a.speichere);
  await a.speichere(frisch);
  const startRast = await a.lies('rast');
  assert.equal(s.lies().regenten.length, 0);
  assert.equal(s.lies().team.length, 0);
  assert.deepEqual(s.lies().fragmente, []);
  assert.deepEqual(fehlende(brutmutter, s.lies()), brutmutter.reinkulturen);
  await erarbeiteEiprobe(s);
  s.nehme(kern);
  s.nehme(bericht);
  assert.deepEqual(fehlende(brutmutter, s.lies()), ['torfkern']);
  assert.throws(() => s.hole(kern));

  const gelegeHalt = route.punkte.at(-1)!;
  s.anOrt(gelegeHalt);
  s.waehle('vorbereiten');
  assert.deepEqual(Array.from(s.team(), k => daten.ausKaempferId(k.id).kreatur), ['grathorn']);
  for (const id of fangIds) {
    const v = wild.find(v => vorkommenSaatId(v.id) === id);
    assert(v && MIT_MODELL.has(v.kreatur) && daten.KREATUREN.get(v.kreatur)?.fangbar);
    assert.equal(wildZustand(vorkommenSaatId(v.id), brutmutter.befall, false), 'rein');
    assert.equal(wildbegegnungsArt(v.kreatur, moor.id, false, true, false), 'runde');
    const punkt = fangstelle(v);
    s.anOrt(punkt);
    assert(s.beginne(v));
    const gegner = s.kampf();
    assert(gegner);
    const ui = await kampfUI(t, { kaempfer: s.team(), aktiv: 0 }, gegner, s.kampfOptionen(), s.lies().beutel);
    await ui.druecke('Fangen — 20 %');
    assert(ui.lies().ende?.endsWith('ist jetzt bei dir'));
    await ui.druecke('Weiter');
    assert.equal(ui.ergebnis(), 'gefangen');
    await ui.entsorge();
    s.fangEnde('gefangen');
    assert(s.lies().gefangen.includes(v.id));
    t.diagnostic(JSON.stringify({ gefangen: v.id, art: gegner.name, stufe: v.stufe, punkt }));
  }
  assert.equal(s.lies().team.length, 6);
  s.anOrt(gelegeHalt);
  s.waehle('stellen');
  // Unabhängige Gegenprobe für den vollen Kader, vor dem eigentlichen Sieg.
  const zuViel = ablage(), vollerStand = structuredClone(s.lies());
  const voll = aktionshost(vollerStand, zuViel.speichere);
  await zuViel.speichere(vollerStand);
  voll.anOrt(gelegeHalt);
  voll.waehle('vorbereiten');
  const siebtes = wild.find(v => vorkommenSaatId(v.id) === 'sporenhahn:205:254');
  assert(siebtes);
  voll.anOrt(fangstelle(siebtes));
  assert(voll.beginne(siebtes));
  const gesund = voll.kampf();
  assert(gesund);
  const optionen = voll.kampfOptionen();
  const fehlgriff = await kampfUI(t, { kaempfer: voll.team(), aktiv: 0 }, gesund, optionen, voll.lies().beutel);
  assert.equal(optionen.fangbar, false);
  assert(fehlgriff.fangGesperrt());
  await fehlgriff.entsorge();
  // Auch eine bereits eingereihte Abschlussmeldung darf das freie Tier nicht entfernen.
  voll.fangEnde('gefangen');
  await voll.warte();
  const danach = await zuViel.lies('aktuell');
  assert.equal(danach.team.length, 6);
  assert(!danach.gefangen.includes(siebtes.id));
  assert(!danach.besiegt.includes(siebtes.id));
  assert(danach.gesehen.includes(siebtes.kreatur));
  t.diagnostic(JSON.stringify({ vollesTeam: siebtes.id, fangbar: optionen.fangbar,
    faelschlichBesiegt: danach.besiegt.includes(siebtes.id) }));

  const zuege = await rundenKampf(t, s, 'sieg');
  t.diagnostic(JSON.stringify({ brutmutter: zuege, ladung: markenLadung(s.lies()), fassung: markenFassung(s.lies()) }));
  assert(s.lies().besiegt.includes('regent:brutmutter'));
  assert.equal(markenFassung(s.lies()), markenFassung(frisch) + 2);
  assert.equal(markenLadung(s.lies()), markenLadung(frisch) - 2);
  assert.deepEqual(fehlende(brutmutter, s.lies()), ['torfkern']);

  s.anOrt(welt.huette, hinterauer.id);
  s.hole(kern);
  assert.deepEqual(fehlende(brutmutter, s.lies()), []);
  s.anOrt(gelegeHalt);
  s.waehle('umschreiben');
  s.anOrt(welt.huette, hinterauer.id);
  s.hole(bericht);
  await s.warte();
  const aktuell = await ladePlatz(a.a, 1, ergaenzeStand);
  assert.equal(aktuell.art, 'geladen');
  assert.deepEqual(aktuell.stand.geheilt, ['brutmutter']);
  assert.deepEqual(aktuell.stand.gereinigt, molchHalte.map(h => h.id));
  assert.equal(aktuell.stand.auftraege[bericht.id], 'abgeholt');
  assert.deepEqual(aktuell.stand.beutel, frisch.beutel);
  assert.deepEqual(await a.lies('rast'), startRast);
  assert.equal(s.erwacht(), 0);
});

test('Leere Marke: Torfhütte füllt nicht auf, Stadelrast schreibt beide Fassungen', async () => {
  const leer = { ...frisch, marke: { ladung: 0 } };
  const a = ablage(), s = aktionshost(leer, a.speichere);
  await a.speichere(leer);
  s.anOrt(welt.huette, hinterauer.id);
  s.rast();
  await s.warte();
  assert.equal(markenLadung(s.lies()), 0);
  assert.equal(markenLadung(await a.lies('aktuell')), 0);

  a.abbrechen();
  s.anOrt(welt.stadel, torfstadel.id);
  s.rast();
  await s.warte();
  // Eine abgebrochene Erholung darf auch in der laufenden Partie nichts freischalten.
  assert.equal(markenLadung(s.lies()), 0);
  assert.equal(s.lies().letzteZuflucht, leer.letzteZuflucht);
  assert.equal(s.lies().reviere.rasten, 0);
  for (const f of ['aktuell', 'rast'] as const) {
    const stand = await a.lies(f);
    assert.equal(markenLadung(stand), 0);
    assert.equal(stand.reviere.rasten, 0);
  }
  s.anOrt(welt.stadel, torfstadel.id);
  s.rast();
  await s.warte();
  assert.equal(markenLadung(s.lies()), markenFassung(leer));
  assert.equal(s.lies().letzteZuflucht, torfstadel.id);
  for (const f of ['aktuell', 'rast'] as const) {
    const stand = await a.lies(f);
    assert.equal(markenLadung(stand), markenFassung(leer));
    assert.equal(stand.letzteZuflucht, torfstadel.id);
    assert.equal(stand.reviere.rasten, 1);
  }
});

test('Eine Wildniederlage verbraucht weder das nächste Tier noch die zuvor verdiente Reinigung', async () => {
  const a = ablage(), s = aktionshost(frisch, a.speichere);
  await a.speichere(frisch);
  s.anOrt(welt.stadel, torfstadel.id);
  s.rast();
  await s.warte();
  for (const [i, halt] of molchHalte.entries()) {
    const v = wild.find(v => v.id === halt.id);
    assert(v);
    const punkt = route.punkte[halt.bis];
    s.anOrt(punkt);
    assert(s.beginne(v));
    const b = await molchKampf(vorkommenSaatId(v.id), punkt, s.lies(), i === 1);
    assert.equal(b.sieg, i === 0);
    s.wildende(b);
    await s.warte();
  }
  const stand = await a.lies('aktuell');
  assert.equal(s.erwacht(), 1);
  assert.deepEqual(stand.position, welt.aufwachen);
  assert.deepEqual(stand.gereinigt, [molchHalte[0].id]);
  assert(!stand.besiegt.includes(molchHalte[1].id));
  assert(!stand.gefangen.includes(molchHalte[1].id));
  assert.equal(markenLadung(stand), markenLadung(frisch) - 1);
  assert.deepEqual(stand.beutel, frisch.beutel);
});

test('Echte Brutmutter-Niederlage mit dem Starter behält Marke, Reinkulturen und Position', async t => {
  const stand = { ...frisch, beutel: { 'regelkarte-inkubator': 1, 'eiprobe-rein': 1 } };
  const a = ablage(), s = aktionshost(stand, a.speichere);
  await a.speichere(stand);
  const gelege = route.punkte.at(-1)!;
  s.anOrt(gelege);
  s.waehle('stellen');
  await rundenKampf(t, s, 'niederlage');
  await s.warte();
  const aktuell = await a.lies('aktuell');
  assert.deepEqual(aktuell.position, gelege);
  assert.deepEqual(aktuell.regenten, []);
  assert.deepEqual(aktuell.beutel, stand.beutel);
  assert.equal(markenLadung(aktuell), markenLadung(stand));
  assert.equal(s.team()[0].kp, s.team()[0].maxKp);
  assert.equal(s.erwacht(), 0);
});

test('Kein Kaufweg und kein Preis der echten Schmiede kann Reinkulturen aufbrauchen', () => {
  assert.deepEqual([...daten.ORTE.values()].filter(o => o.schmied).map(o => o.id), ['dorf-schmied']);
  const beutel = Object.fromEntries([...brutmutter.reinkulturen, 'harzverband', 'herzfunke'].map(id => [id, 3]));
  for (const waffe of ['klinge', 'axt', 'speer'] as const) {
    for (let stufe = 0; stufe < MAX_STUFE; stufe++) {
      const kauf = angebot(waffe, stufe)!;
      assert(!bezahlbar(kauf, frisch.beutel));
      assert(bezahlbar(kauf, beutel));
      const bezahlt = bezahle(kauf, beutel);
      for (const id of brutmutter.reinkulturen) {
        assert.equal(bezahlt[id], beutel[id]);
        assert.equal(daten.GEGENSTAENDE.get(id)?.wirkung.art, 'komponente');
      }
    }
  }
});

test('Verbrauchter Fahlmoos-Bestand erholt sich nur, solange befallene Herkunftstiere übrig sind', () => {
  const besiegt = wild.filter(v => v.kreatur === 'myzelmolch'
    && wildZustand(vorkommenSaatId(v.id), brutmutter.befall, false) === 'befallen').map(v => v.id);
  assert.equal(besiegt.length, 64);
  const stand: Spielstand = {
    ...frisch, besiegt, letzteZuflucht: torfstadel.id,
    auftraege: { [karte.id]: 'abgeholt', [ei.id]: 'angenommen' },
  };
  const durchRast = (s: Spielstand) => ({
    ...s, reviere: reviereBeiRast(daten.REVIERWELT, daten.REVIERREGELN, s, brutmutter.id),
  });
  const weg = (s: Spielstand) => molchweg(daten.REVIERWELT, daten.REVIERREGELN, s);
  const nachDrei = durchRast(durchRast(durchRast(stand)));
  assert.deepEqual(weg(stand), { art: 'rast', noch: 3 });
  assert.equal(nachDrei.reviere.zuwanderer?.length, 2);
  assert.deepEqual(weg(nachDrei), { art: 'beide' });
  assert.equal(werteZiel(ei.ziel, nachDrei).ist, 0);
  const zugVorHeilung = { ...nachDrei, geheilt: ['flussvater'] };
  const zugewandert = nachDrei.reviere.zuwanderer![0];
  assert.deepEqual(weg(zugVorHeilung), { art: 'beide' });
  assert.match(fahlmoosMolchhinweis(zugVorHeilung, zugewandert.id) ?? '', /Eiprobe/);

  const talGeheilt = { ...stand, regenten: ['flussvater'], geheilt: ['flussvater'] };
  const weitereRasten = Array.from({ length: 6 }).reduce<Spielstand>(s => durchRast(s), talGeheilt);
  assert.deepEqual(weg(weitereRasten), { art: 'keinZuzug' });
  assert.equal(weitereRasten.reviere.zuwanderer?.length ?? 0, 0);
  assert.equal(werteZiel(ei.ziel, weitereRasten).ist, 0);
});


test('Zwei letzte Molche bleiben mit Rückzug und bestätigter Rast für die Eiprobe erreichbar', async () => {
  const molche = welt.molche.map(v => v.id);
  const letzte = molchHalte.map(h => h.id);
  assert.equal(molche.length, 64);
  assert.equal(letzte.length, 2);
  assert(letzte.every(id => molche.includes(id)));
  const knapp: Spielstand = {
    ...frisch, orte: [], regenten: ['flussvater'], geheilt: ['flussvater'],
    marke: { ladung: 0 }, besiegt: molche.filter(id => !letzte.includes(id)),
    auftraege: { [karte.id]: 'abgeholt' },
  };
  const a = ablage(), s = aktionshost(knapp, a.speichere);
  await a.speichere(knapp);
  const erster = wild.find(v => v.id === letzte[0]);
  assert(erster);
  const anker: Punkt = [erster.position[0], erster.position[2]];
  const kampfpunkt = route.punkte[molchHalte[0].bis];
  s.anOrt(kampfpunkt);
  assert(s.beginne(erster));
  assert.equal(s.lies().auftraege[ei.id], undefined);
  assert.match(s.molchhinweis() ?? '', /Eiprobe.*Kampf zurück.*Torfstadel/);

  // D687 prüft den räumlich bestätigten Rückzug. Hier folgt sein echter Abschluss mit unversehrtem Tier.
  const unversehrt = baueKampfwelt(kampfpunkt[0], kampfpunkt[1], blickAuf(...kampfpunkt, ...anker), ['myzelmolch'], false, anker);
  unversehrt.marke = neueMarke();
  unversehrt.marke.ladung = 0;
  s.rueckzug(kampfbericht(unversehrt, ['myzelmolch']));
  await s.warte();
  assert.equal(s.molchhinweis(), undefined);
  assert.deepEqual((await a.lies('aktuell')).besiegt, knapp.besiegt);
  assert.equal(werteZiel(ei.ziel, s.lies()).ist, 0);

  s.anOrt(welt.stadel, torfstadel.id);
  s.rast();
  await s.warte();
  const rast = await a.lies('rast');
  assert.equal(rast.letzteZuflucht, torfstadel.id);
  assert.equal(markenLadung(rast), markenFassung(knapp));
  assert.equal(rast.reviere.zuwanderer?.length ?? 0, 0);
  assert.deepEqual(await a.lies('aktuell'), rast);

  for (const [i, halt] of molchHalte.entries()) {
    const v = wild.find(k => k.id === halt.id);
    assert(v);
    const punkt = route.punkte[halt.bis];
    s.anOrt(punkt);
    assert(s.beginne(v));
    assert.match(s.molchhinweis() ?? '', /Eiprobe.*Reinige ihn mit der Marke/);
    const b = await molchKampf(vorkommenSaatId(v.id), punkt, s.lies());
    assert(b.sieg && b.gegner[0].ausgang === 'gereinigt');
    s.wildende(b);
    await s.warte();
    assert.equal(werteZiel(ei.ziel, await a.lies('aktuell')).ist, i + 1);
    assert.equal(s.lies().beutel['eiprobe-rein'], undefined);
  }

  s.anOrt(welt.huette, hinterauer.id);
  s.nehme(ei);
  s.hole(ei);
  await s.warte();
  const abgeschlossen = await a.lies('aktuell');
  assert.equal(abgeschlossen.beutel['eiprobe-rein'], 1);
  assert.deepEqual(abgeschlossen.gereinigt, letzte);
  assert.deepEqual(abgeschlossen.besiegt, knapp.besiegt);
});

test('Hinweis berücksichtigt nur lebende befallene Molche und den noch fehlenden Nachweis', () => {
  const [erster, zweiter] = molchHalte.map(h => h.id);
  const molche = welt.molche.map(v => v.id);
  const knapp = { ...frisch, besiegt: molche.filter(id => id !== erster && id !== zweiter) };
  assert.equal(fahlmoosMolchhinweis(frisch, erster), undefined);
  const nurLadungFehlt = fahlmoosMolchhinweis({ ...frisch, marke: { ladung: 0 } }, erster) ?? '';
  assert.match(nurLadungFehlt, /Kampf zurück.*Torfstadel/);
  assert.doesNotMatch(nurLadungFehlt, /Eiprobe/);
  assert.match(fahlmoosMolchhinweis({ ...knapp, gereinigt: [erster] }, zweiter) ?? '', /Eiprobe/);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, gereinigt: [erster] }, erster), undefined);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, besiegt: molche }, zweiter), undefined);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, gefangen: [zweiter] }, zweiter), undefined);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, geheilt: ['brutmutter'] }, erster), undefined);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, region: 'oental' }, erster), undefined);
  assert.equal(fahlmoosMolchhinweis({ ...knapp, auftraege: { [ei.id]: 'abgeholt' } }, erster), undefined);
  const dritter = molche.find(id => id !== erster && id !== zweiter)!;
  const erfuellt = { ...knapp, besiegt: [], gereinigt: [erster, zweiter], marke: { ladung: 0 } };
  assert.equal(fahlmoosMolchhinweis(erfuellt, dritter), undefined);
});

after(() => welt.entsorge());

test('Der erspielte Wehrkader gewinnt nach Rast und Überfahrt auch ohne zusätzlichen Fang am Gelege', async t => {
  const { STANDARD_HELD } = await import('../src/spieler/held.js');
  const { ankunft, nachbarAn } = await import('../src/spiel/region.js');
  const oental = daten.REGIONEN.get('oental'), saal = daten.ORTE.get('terrasse-saal');
  assert(oental && saal?.art === 'zuflucht' && saal.region === oental.id);
  const oentalWelt = entpackeWelt(JSON.parse(readFileSync(new URL('../public/world/oental.json', import.meta.url), 'utf8')).welt);
  const wehrWild = await ladeWehrvorkommen(daten);
  const halt: Punkt = [1076, 880];
  const anfang: Spielstand = { ...LEERER_STAND, held: STANDARD_HELD, region: oental.id, position: [...halt] };
  const a = ablage(), tal = aktionshost(anfang, a.speichere, oentalWelt);
  await a.speichere(anfang);

  // Die belegten D670-Halte setzen nur die Position des CPU-Hosts. Fang, Sieg,
  // Teamveränderungen und Rast laufen über die ursprünglichen Handler.
  tal.fund('stauwehr');
  tal.waehle('vorbereiten');
  for (const tier of wehrteam.slice(1)) {
    assert(tier.id && tier.name && tier.punkt);
    const v = wehrWild.find(v => vorkommenSaatId(v.id) === tier.id);
    assert(v && MIT_MODELL.has(v.kreatur) && v.stufe === tier.stufe);
    assert(Math.hypot(tier.punkt[0] - v.position[0], tier.punkt[1] - v.position[2]) < 4.5);
    tal.anOrt(tier.punkt);
    assert(tal.beginne(v));
    const gegner = tal.kampf();
    assert(gegner && tal.kampfOptionen().fangbar);
    const ui = await kampfUI(t, { kaempfer: tal.team(), aktiv: 0 }, gegner, tal.kampfOptionen(), tal.lies().beutel);
    try {
      await fangeWehrtier(ui, { name: tier.name, kp: tier.kp });
      assert.equal(ui.ergebnis(), 'gefangen');
      tal.fangEnde('gefangen');
      await tal.warte();
      assert((await a.lies('aktuell')).gefangen.includes(v.id));
    } finally { await ui.entsorge(); }
  }

  const vorWehrsieg = await a.lies('aktuell');
  const kader = wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' }));
  assert.deepEqual(vorWehrsieg.team, kader);
  tal.anOrt(halt);
  tal.waehle('stellen');
  const flussvater = tal.kampf();
  assert(flussvater && !tal.kampfOptionen().fangbar);
  const wehrHud = await kampfUI(t, { kaempfer: tal.team(), aktiv: 0 }, flussvater, tal.kampfOptionen(), tal.lies().beutel);
  try {
    assert.equal((await fuehreWehrkampf(wehrHud)).length, 8);
    assert.equal(wehrHud.ergebnis(), 'sieg');
    tal.regentEnde('sieg');
    await tal.warte();
  } finally { await wehrHud.entsorge(); }

  const nachWehrsieg = await a.lies('aktuell');
  pruefeSiegstand(vorWehrsieg, nachWehrsieg);
  assert.deepEqual(nachWehrsieg.team, kader.map((e, i) => ({ ...e, kp: [0, 0, 162][i] })));
  assert.deepEqual(nachWehrsieg.beutel, anfang.beutel);
  tal.anOrt(daten.nachMetern(saal.ort, oentalWelt.bbox), saal.id);
  tal.rast();
  await tal.warte();
  const rast = await a.lies('rast');
  const rastHuelle = await a.a.lies(schluessel(1, 'rast'));
  assert(istErsteWehrrast(rast, nachWehrsieg));
  assert.deepEqual(rast.team, kader);
  assert.deepEqual(await a.lies('aktuell'), rast);

  // Main übernimmt bei der regulären Ankunft den Quellstand und ändert
  // Region und Position. Die echte Reise- und Neustartfolge prüft QA separat.
  assert.equal(nachbarAn(oental, 'nord'), moor.id);
  const position = ankunft(moor, rast.region, welt.breite, welt.tiefe);
  const angekommen = { ...rast, region: moor.id, position };
  await a.speichere(angekommen);
  const geladen = await ladePlatz(a.a, 1, ergaenzeStand);
  assert.equal(geladen.art, 'geladen');
  assert.deepEqual(geladen.stand, angekommen);
  const s = aktionshost(geladen.stand, a.speichere);

  await erarbeiteEiprobe(s);
  s.nehme(kern);
  await s.warte();
  const amGelege = route.punkte.at(-1)!;
  s.anOrt(amGelege);
  s.waehle('stellen');
  const gegner = s.kampf();
  assert(gegner && gegner.maxKp === 500 && !s.kampfOptionen().fangbar);
  const vorBrutmutter = await a.lies('aktuell');
  assert.deepEqual(vorBrutmutter.team, kader);
  assert.deepEqual(vorBrutmutter.gefangen, vorWehrsieg.gefangen);

  type Zug = readonly [art: 'wechsel' | 'angriff', name: string, gegnerKP: number];
  const zuege: readonly Zug[] = [
    ['wechsel', 'Dickichtbrecher', 500], ['wechsel', 'Witterfuchs', 500],
    ['angriff', 'Sensorsprung', 441], ['angriff', 'Sensorsprung', 379],
    ['angriff', 'Sensorsprung', 325], ['angriff', 'Sensorsprung', 207],
    ['wechsel', 'Grathorn', 207],
    ['angriff', 'Plattenstoß', 146], ['angriff', 'Plattenstoß', 146],
    ['angriff', 'Sensorsprung', 21], ['angriff', 'Dickichtsturm', 0],
  ];
  const ui = await kampfUI(t, { kaempfer: s.team(), aktiv: 0 }, gegner, s.kampfOptionen(), s.lies().beutel);
  try {
    for (const [art, name, kp] of zuege) {
      if (art === 'wechsel') await ui.wechsle(name);
      else await ui.druecke(name);
      assert.equal(ui.lies().kp, kp, name);
    }
    assert.equal(ui.lies().ende, 'Gegner besiegt');
    assert.equal(ui.ergebnis(), undefined);
    await ui.druecke('Weiter');
    assert.equal(ui.ergebnis(), 'sieg');
    s.regentEnde('sieg');
    await s.warte();
  } finally { await ui.entsorge(); }

  const sieg = await a.lies('aktuell');
  assert.deepEqual(sieg.team, kader.map((e, i) => ({ ...e, kp: [0, 0, 95][i] })));
  assert.deepEqual(sieg.regenten, [...vorBrutmutter.regenten, brutmutter.id]);
  assert.deepEqual(sieg.besiegt, [...vorBrutmutter.besiegt, 'regent:brutmutter']);
  for (const feld of ['gefangen', 'gereinigt', 'geheilt', 'marke', 'beutel', 'auftraege', 'reviere', 'talwandel'] as const) {
    assert.deepEqual(sieg[feld], vorBrutmutter[feld], feld);
  }
  assert.deepEqual(sieg.position, amGelege);
  assert.deepEqual(await a.a.lies(schluessel(1, 'rast')), rastHuelle);
  t.diagnostic(JSON.stringify({ nachWehrsieg: nachWehrsieg.team, rast: rast.team,
    ankunft: position, vorBrutmutter: vorBrutmutter.team, zuege, nachBrutmutter: sieg.team,
    gefangen: sieg.gefangen, beutel: sieg.beutel, marke: sieg.marke }));
});
