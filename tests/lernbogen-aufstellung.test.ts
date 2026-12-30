/** D1546: Dieselben Nahmeldungen, Tierplätze und Kampfregeln wie im Spiel, ohne Browser. */
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { Vector3 } from 'three';
import { Auftrag, Kreatur, Region, Revierkarte } from '../src/data/schema.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { mitFestenKoerpern, mitFolgeAnsage, mitParadeLohn } from '../src/kampf/kampfbild.js';
import { PARADE, SCHRITT, SPIELERIN, WAFFEN, loeseBlock, puffere, ruesteAus, setzeBlockAn, simuliere } from '../src/kampf/echtzeit.js';
import { tastenVon } from '../src/spieler/eingabe.js';
import { rollrichtung } from '../src/kampf/freieaktionen.js';
import { GEGNER_WERTE, baueKampfwelt, wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { GRIFFWEITE, KEINE_ANNAEHERUNG, KLEINTIERE, istKleintier, naehere, reinigeKleintier } from '../src/spiel/kleintiere.js';
import { WEG, lehrbeginn } from '../src/spiel/lehrstrecke.js';
import { baueLernbogen } from '../src/spiel/lernbogen.js';
import { baueRevierwelt } from '../src/spiel/reviere.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';
import { spielstartAdresse } from '../src/spieler/controller.js';
import type { Einzeltier, Vorkommen } from '../src/world/vorkommen.js';
import { entpackeWelt } from '../src/world/osm.js';
import { bildeKreaturen } from '../tools/mess/wehrfang-probe.js';
import register from '../public/creatures/register.json';
import flussvater from '../content/regenten/flussvater.json';
import daten from '../content/strecken/weg-nach-brannburg/lernbogen.json';

const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueHeimatpruefung, berichtigeHeimatplaetze } = await import('../src/world/heimatplatz.js');
const { einzelvorkommen, verteileKreaturen } = await import('../src/world/vorkommen.js');
const lies = (pfad: string) => JSON.parse(readFileSync(pfad + '.json', 'utf8'));
const region = Region.parse(lies('content/regions/oental'));
const welt = entpackeWelt(lies('public/world/oental').welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const hoeheAn = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const pruefe = baueHeimatpruefung(welt, feld);
const [sued, west, nord, ost] = welt.bbox;
const meter = ([lat, lon]: number[]): [number, number] =>
  [((lon - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter];
const suche = '?lernbogen=1';
const plan = baueLernbogen(region.id, meter, suche)!;
const arten = region.kreaturen.map(id => Kreatur.parse(lies('content/creatures/' + id)));

const n = welt.aufloesung - 1;
const wild = berichtigeHeimatplaetze(verteileKreaturen(welt, arten,
  (i, j) => [(j / n - .5) * feld.breiteMeter, (i / n - .5) * feld.tiefeMeter],
  hoeheAn, feld.breiteMeter, feld.tiefeMeter), welt, feld);
const befallen = (id: string) => plan.nachId.has(id);
const leer = new Set<string>();
const taste = (a: string) => tastenVon(a)[0].replace(/^Key/, '').replace('ArrowDown', '↓');

test('Nur der Schalter im Œntal ergänzt die Strecke, der reguläre Start bleibt erhalten', () => {
  for (const aus of ['', '?lernbogen=0', '?lernbogen=2']) equal(baueLernbogen(region.id, meter, aus), undefined);
  equal(baueLernbogen('fahlmoos', meter, suche), undefined);
  equal(spielstartAdresse(suche), '/' + suche);
  const adresse = { pathname: '/', search: suche, hash: '' };
  equal(lehrbeginn(region.id, adresse, true)?.blick, WEG.start.blick * Math.PI / 180);
  equal(lehrbeginn(region.id, adresse, false), undefined);
  equal(lehrbeginn(region.id, { ...adresse, search: suche + '&absetzen=0,0,0' }, true), undefined);
});

test('Talweg, Fahrweg bis zum ersten Fuchs und Weiherabzweig bleiben außerhalb der Wildangriffe', () => {
  const weg = welt.wege.find(w => w.quelle?.osmId === 84842711)!;
  const punkte = [meter(WEG.start.ort), ...weg.punkte.slice(3).map(meter)];
  const { station, zugang, ufer, wende } = daten.weiher;
  const abzweig = [meter(WEG.stationen.find(s => s.id === station)!.ort), ...zugang, ufer, wende];
  for (const v of wild) {
    if (wildZustand(v.id, flussvater.befall, false) !== 'befallen' ||
        !wildbegegnungsArt(v.kreatur, region.id, true, false, false)) continue;
    const [x, , z] = v.position;
    // 10 m Laufziel + 6 s × 0,5 m/s Nachlauf + 4,5 m Begegnung (RegionsSzene, Kreaturen).
    const puffer = 10 + 6 * .5 + 4.5;
    ok(Math.hypot(x, z) > daten.uebungsradiusM + puffer, v.id);
    for (const linie of [punkte, abzweig]) for (let i = 1; i < linie.length; i++) {
      const [a, b] = linie[i - 1], dx = linie[i][0] - a, dz = linie[i][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      ok(Math.hypot(x - a - t * dx, z - b - t * dz) > puffer, v.id);
    }
  }
});

// Wie bei der Nordhangprobe die echten Aufrufer aus App ausführen. Die Grenze ist der Start des Kampfplatzes.
function anschluss() {
  const quelle = ts.createSourceFile('main.tsx', readFileSync('src/main.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const app = quelle.statements.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'App');
  ok(app?.body);
  const namen = ['einzeltiere', 'istBefallen', 'beginneKampf', 'begegne'];
  const teile = app.body.statements.filter(s => ts.isVariableStatement(s) &&
    s.declarationList.declarations.some(d => namen.includes(d.name.getText(quelle))));
  equal(teile.length, namen.length);
  const code = ts.transpileModule(teile.map(s => s.getText(quelle)).join('\n') + '\n({ einzeltiere, begegne });',
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const ruhe = { current: false };
  type Start = { id: string; wildplaetze: Einzeltier[]; aufstellung: NonNullable<ReturnType<typeof plan.kampf>>['aufstellung'] };
  const kaempfe = new Map<string, Start>(), klein = new Set<string>();
  const host = runInNewContext(code, {
    useCallback: (f: unknown) => f, useMemo: (f: () => unknown) => f(), welt, stand: LEERER_STAND,
    lernbogen: plan, STUECK: null, VERHAERTETE: [], mulde: {}, AKTIVE_REGION: region.id, regionGeheilt: false,
    gereinigte: leer, verbraucht: leer, flieht: leer, revierstand: {}, istVerhaertet: () => false,
    menueSchalter: { aktiv: () => false }, kampfLaeuftRef: ruhe, weltKampfRef: ruhe, aufwachSperre: ruhe,
    rastSchreibt: ruhe, ausstehendeUmweltniederlage: ruhe, KAMPFPLATZ: false, nordhang: null,
    regentenvorbereitung: false, regentenTeam: () => {}, auftragstiere: { jagd: leer }, fadenwirt: 'bestand',
    istKleintier, meldeKleintier: (id: string) => klein.add(id),
    starteWeltkampf: (k: Start) => { kaempfe.set(k.id, k); return true; },
  }) as { einzeltiere: Einzeltier[]; begegne: (v: Vorkommen, x: number, z: number) => boolean };
  return { ...host, kaempfe, klein };
}

test('Die Szene meldet an sechs Kampfstationen sieben Gegner und am Talweg nur den Hahn', () => {
  const host = anschluss();
  const tiere = einzelvorkommen(host.einzeltiere, id => arten.find(k => k.id === id)!.stufen.length, hoeheAn);
  const bild = bildeKreaturen(new Set(register.modelle));
  const position = new Vector3();
  const gemeldet = new Set<string>();
  const szene: Parameters<typeof bild>[0] = {
    vorkommen: [...wild, ...tiere], ziel: { current: { position } }, verbraucht: leer, hoeheAn,
    tiefeAn: feld.wasserTiefe, kollision: { schiebeRaus: (x, z) => [x, z] },
    onBegegnung(v, x, z) {
      if (befallen(v.id)) {
        deepStrictEqual([x, hoeheAn(x, z), z], v.position);
        gemeldet.add(v.id);
        equal(host.begegne(v, x, z), !!plan.nachId.get(v.id)?.art);
      } else {
        const krank = wildZustand(v.id, flussvater.befall, false) === 'befallen';
        equal(wildbegegnungsArt(v.kreatur, region.id, krank, false, false), null, v.id);
      }
      return false; // Auch den zweiten Fuchs einzeln erfassen.
    },
  };
  equal(tiere.length, 8);
  equal(plan.nachId.size, tiere.length);
  const besatz: string[][] = [];
  for (const [i, station] of WEG.stationen.entries()) {
    const [x, z] = meter(station.ort);
    const vorOrt = plan.tiere.filter(t => t.station === station.id);
    const p = i ? { x, z } : vorOrt[0];
    position.set(p.x, hoeheAn(p.x, p.z), p.z);
    gemeldet.clear();
    bild(szene, i, .01);
    bild(szene, i + .01, .01);
    deepStrictEqual([...gemeldet], vorOrt.map(t => t.id), station.id);
    for (const t of vorOrt) {
      equal(pruefe(t.kreatur, t.x, t.z), null, t.id);
      ok(t.ruht);
      const gruppe = host.kaempfe.get(t.id);
      if (!station.gegner.length) { equal(gruppe, undefined); continue; }
      ok(gruppe);
      const w = baueKampfwelt(x, z + 4, 0, gruppe.aufstellung, false, [t.x, t.z], false, gruppe.wildplaetze);
      deepStrictEqual(w.gegner.map(g => [g.x, g.z]), vorOrt.map(a => [a.x, a.z]));
      w.gegner.forEach((g, j) => equal(g.werte, GEGNER_WERTE[gruppe.aufstellung[j]]));
      if (t === vorOrt[0]) besatz.push(gruppe.aufstellung);
      equal(plan.kampf(t.id, () => false, leer), undefined, 'nach Heilung');
    }
  }
  deepStrictEqual([...host.klein], [plan.tiere[0].id]);
  equal(host.kaempfe.size, 7);
  deepStrictEqual(besatz, [['fuchs'], ['keiler'], ['keiler'], ['fuchs', 'fuchs'], ['wolf'], ['grathorn']]);
});

test('Leichter Hieb, seitliche Rolle und Block ohne Gegner mit den normalen Kosten', () => {
  const b = baueLernbogen(region.id, meter, suche)!;
  const w = baueKampfwelt(0, 0, WEG.start.blick * Math.PI / 180, []), s = w.spielerin;
  ruesteAus(s, 'klinge');
  s.ausdauerFremd = true;
  const voll = s.ausdauer.wert;
  const zeichen = () => b.zeichen(b.probe(s), taste, true);
  equal(zeichen(), 'J Hieb');
  equal(b.zeichen(b.probe(s), () => 'RB', true), 'RB Hieb');
  equal(b.zeichen(b.probe({ x: s.x + daten.uebungsradiusM + 1, z: s.z }), taste, true), '');
  equal(b.zeichen(b.probe(s, 'fremder-kampf'), taste, true), '');
  puffere(s, 'leicht');
  b.beobachte(w, simuliere(w, SCHRITT));
  equal(zeichen(), 'A+K Rolle');
  simuliere(w, s.schlag.vorlauf + s.schlag.aktiv);
  const { x, z } = s;
  puffere(s, 'rolle', ...rollrichtung(s.blick, 0, -1));
  b.beobachte(w, simuliere(w, SCHRITT));
  equal(zeichen(), 'U Block');
  simuliere(w, s.werte.rolle.dauer);
  ok(Math.abs(Math.hypot(s.x - x, s.z - z) - SPIELERIN.rolle.strecke) < .001);
  equal(s.ausdauer.wert, voll - WAFFEN.klinge.leicht[0].kosten - b.reserve);
  ok(setzeBlockAn(s));
  b.beobachte(w, simuliere(w, SCHRITT));
  equal(zeichen(), '');
  equal(s.leben, SPIELERIN.lebenMax);
});

test('Hahn im Steigrevier, ein Griff ohne Kampf, eine Ladung, keine Doppelbuchung', () => {
  const hahn = plan.tiere[0];
  const karte = Revierkarte.parse(lies('content/reviere/oental'));
  const revier = baueRevierwelt([karte], [region]).revierAn(region.id, hahn.x, hahn.z);
  equal(revier?.id, 'oental-steig');
  equal(hahn.kreatur, 'sporenhahn');
  ok(revier!.tiere[hahn.kreatur] > 0);
  const tier = { ...hahn, abstand: GRIFFWEITE };
  const voll = LEERER_STAND.marke.ladung;
  let a = naehere(KEINE_ANNAEHERUNG, tier, 0, 0, voll, true);
  equal(a.lage, 'haelt');
  a = naehere(a, tier, 0, KLEINTIERE.dauerS, voll, false);
  equal(a.lage, 'fertig');
  const neu = reinigeKleintier(LEERER_STAND, tier, region.id, 0)!;
  equal(neu.stand.marke.ladung, voll - 1);
  equal(reinigeKleintier({ ...LEERER_STAND, ...neu.stand }, tier, region.id, 1), null);
});

test('Der Hoffuchs wartet auch beim Fehlschlag. Erst ein echter Haltungsbruch führt zum Schnappen', () => {
  const b = baueLernbogen(region.id, meter, suche)!;
  const { x, z, id } = b.fuchs;
  const gruppe = b.kampf(id, befallen, leer)!;
  const w = baueKampfwelt(x, z + 4.5, 0, gruppe.aufstellung, false, [x, z], false, gruppe.plaetze);
  const s = w.spielerin, g = w.gegner[0];
  ruesteAus(s, 'klinge');
  mitFestenKoerpern(w);
  const hinweis = () => b.zeichen(b.probe(s, id), taste, true);
  function schritt() {
    w.friedlich = b.wartet(w);
    const treffer = simuliere(w, SCHRITT);
    b.beobachte(w, treffer);
    return treffer;
  }
  puffere(s, 'schwer');
  for (let i = 0; i < 5 / SCHRITT; i++) equal(schritt().length, 0);
  equal(hinweis(), 'W Nähern');
  equal(g.z, z);
  s.z = z + 2;
  schritt();
  equal(hinweis(), 'I Zweihandhieb');
  ruesteAus(s, 'axt');
  schritt();
  equal(hinweis(), 'J Axthieb');
  ruesteAus(s, 'klinge');
  puffere(s, 'schwer');
  const treffer = [];
  for (let i = 0; i < 2 / SCHRITT && !treffer.length; i++) treffer.push(...schritt());
  equal(treffer.length, 1);
  ok(treffer[0].gebrochen && !treffer[0].toedlich);
  equal(g.phase, 'betaeubt');
  equal(g.leben, GEGNER_WERTE.fuchs.lebenMax - WAFFEN.klinge.schwer.schaden);
  equal(g.leben, 12);
  equal(s.leben, SPIELERIN.lebenMax);
  equal(hinweis(), '↓+U Block');
  s.linie = 'unten';
  for (let i = 0; i < 3 / SCHRITT && treffer.length < 2; i++) {
    if (s.phase === 'bereit') ok(setzeBlockAn(s));
    treffer.push(...schritt());
  }
  equal(treffer.length, 2);
  ok(treffer[1].geblockt);
  equal(s.leben, SPIELERIN.lebenMax);
  equal(hinweis(), '');
});

test('Erstes Schnappen von unten blocken oder spät parieren, ein Fehler bleibt gefährlich', () => {
  const { x, z, id } = plan.fuchs;
  const g = plan.kampf(id, befallen, leer)!;
  for (const fall of ['block', 'parade', 'offen']) {
    const w = baueKampfwelt(x, z + 4.5, 0, g.aufstellung, false, [x, z], false, g.plaetze);
    const s = w.spielerin, fuchs = w.gegner[0];
    fuchs.werte = mitParadeLohn(mitFolgeAnsage(fuchs.werte), GEGNERBILD.zeichen.paradeOffen);
    mitFestenKoerpern(w);
    const b = baueLernbogen(region.id, meter, suche)!;
    const hinweis = () => b.zeichen(b.probe(s, id), taste, true);
    // Die Abwehr lässt sich auch unmittelbar wählen.
    ok(setzeBlockAn(s));
    equal(b.wartet(w), false);
    loeseBlock(s);
    equal(hinweis(), '↓+U Block');
    equal(b.zeichen(b.probe(s, id), taste, false), 'U Block');
    s.linie = 'unten';
    if (fall === 'block') ok(setzeBlockAn(s));
    const treffer = [];
    for (let i = 0; i < 3 / SCHRITT && !treffer.length; i++) {
      if (fall === 'parade' && s.phase === 'bereit' && fuchs.phase === 'vorlauf'
          && fuchs.schlag.vorlauf - fuchs.zeit < PARADE / 2) ok(setzeBlockAn(s));
      treffer.push(...simuliere(w, SCHRITT));
    }
    equal(treffer.length, 1);
    b.beobachte(w, treffer);
    equal(hinweis(), fall === 'offen' ? '↓+U Block' : '');
    equal(treffer[0].linie, 'unten');
    equal(!!treffer[0].geblockt, fall !== 'offen');
    equal(!!treffer[0].pariert, fall === 'parade');
    equal(treffer[0].schaden, fall === 'offen' ? fuchs.schlag.schaden : 0);
  }
});

test('Beide Füchse haben eigene Ausgänge, ein Überlebender bleibt, der Furtwolf zählt nicht für die Runde', () => {
  const [a, b] = plan.tiere.filter(t => t.station === 'halle');
  const gruppe = plan.kampf(b.id, befallen, leer)!;
  const w = baueKampfwelt(a.x, a.z + 4, 0, gruppe.aufstellung, false, [b.x, b.z], false, gruppe.plaetze);
  const folge = () => folgenDerBegegnung(LEERER_STAND, kampfbericht(w, gruppe.aufstellung),
    { region: region.id, begegnung: b.id, vorkommen: b.id, plaetze: gruppe.plaetze, zeit: 0 });
  w.gegner[0].phase = 'gefallen';
  const teil = folge();
  deepStrictEqual(teil.stand.besiegt, [a.id]);
  deepStrictEqual(plan.kampf(b.id, befallen, new Set(teil.stand.besiegt))?.plaetze, [b]);
  w.gegner[1].ausgang = 'gereinigt';
  deepStrictEqual(folge().stand.gereinigt, [b.id]);
  const wolf = plan.tiere.find(t => t.art === 'wolf')!;
  const runde = Auftrag.parse(lies('content/auftraege/die-runde'));
  equal(werteZiel(runde.ziel, { ...LEERER_STAND, gereinigt: [wolf.id] }).ist, 0);
});
