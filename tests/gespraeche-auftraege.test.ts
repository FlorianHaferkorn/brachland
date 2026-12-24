/**
 * D919, D1102: die Auftragsgespräche — jeder Weg endet, die Zusage nimmt den richtigen Auftrag an, keines versperrt das
 * Ortsfenster. Die Rückkehr (Knoten `nach-…`, D1103) prüft `rueckkehrgespraeche.test.ts`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Bewohner, Gespraech, type Gespraechsantwort } from '../src/data/schema.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';

/** Uhrzeit eines neuen Spiels, aus der Quelle gelesen, damit eine Änderung dort hier auffällt. */
const MORGEN = Number(readFileSync('src/bewohner/benutzeBewohner.ts', 'utf8').match(/const MORGEN = ([\d.]+)/)![1]);
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
/** Gespräch, Auftrag, Geber und was der Spieler schon haben könnte, bevor er fragt. */
const LISTE: [string, string, string, { fragmente?: string[]; regenten?: string[] }][] = [
  ['wirt', 'was-der-tresen-weiss', 'dorf-wirt', { fragmente: ['absetzbecken'] }],
  ['schmiedin', 'der-kern-im-stau', 'dorf-schmied', { regenten: ['flussvater'] }],
  ['tremmel', 'streuner', 'hof-tremmel', {}],
  ['alte', 'was-im-heft-steht', 'dorf-alte', { fragmente: ['opferstock'] }],
  ['bursche', 'wer-wirklich-kommt', 'dorf-bursche', { fragmente: ['mulde-im-heu'] }],
  ['foerster', 'ein-schwieriger-nachbar', 'dorf-foerster', {}],
  ['wart', 'was-noch-drin-liegt', 'steinbruch-wart', { fragmente: ['stollenmund'] }],
  ['werkstor', 'das-stehende-wasser', 'werk-schichtbuch', { fragmente: ['stauwehr'] }],
  ['hinterauer', 'die-karte-hinter-glas', 'torfhuette-stecherin', { fragmente: ['diensthuette-hochrunst'] }],
  ['loferer', 'der-graben-zieht-nicht', 'moosrain-grabenmeister', { fragmente: ['schoepfwerk'] }],
  ['schreiberin', 'die-zweite-anlage', 'filzenkontor-schreiberin', { fragmente: ['brutkasten-zwei'] }],
  ['stille', 'was-schon-geschluepft-ist', 'kranichrain-stille', { fragmente: ['leere-schalen'] }],
  ['kolbinger', 'das-kesselbuch', 'gleis-heizer', { fragmente: ['kesselbuch'] }],
  ['pfoertnerin', 'ohne-abmeldung', 'werkstor-pfoertnerin', { fragmente: ['stechuhr'] }],
  ['estner', 'kies-ohne-rechnung', 'kieswerk-kranfuehrerin', { fragmente: ['wiegezettel'] }],
  ['kuester', 'die-elfte-zeile', 'kirche-kuester', { fragmente: ['sterbebuch'] }],
];
const WELT = { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] };
const lage = (quest: string, z: Partial<Augenblick> = {}): Augenblick => ({ welt: WELT, auftrag: id => (id === quest ? 'offen' : 'gesperrt'),
  gedaechtnis: NEUES_GEDAECHTNIS, tag: .5, jetztMs: 1e9, waffe: false, tut: 'stehen', ...z });

for (const [id, quest, geber, schon] of LISTE) test(`${id}: alle Wege enden, die Zusage nimmt „${quest}“ an`, () => {
  const d = Gespraech.parse(lies(`content/gespraeche/${id}.json`)), a = lage(quest);
  assert.equal(lies(`content/auftraege/${quest}.json`).geber, geber);
  let wege = 0, zusagen = 0, absagen = 0;
  const besucht = new Set<string>();
  const gehe = (s: Schritt, bisher: string[], angenommen: string[]) => {
    const neu = [...angenommen, ...s.wirkungen.map(w => { assert.equal(w.art, 'auftrag'); return w.art === 'auftrag' ? w.auftrag : ''; })];
    if (!s.lauf) { wege++; if (neu.length) { assert.deepEqual(neu, [quest]); zusagen++; } else absagen++; return; }
    assert(!bisher.includes(s.lauf.knoten), `Kreis: ${[...bisher, s.lauf.knoten].join(' → ')}`);
    besucht.add(s.lauf.knoten);
    assert(s.lauf.antworten.length > 0);
    for (const w of s.lauf.antworten as Gespraechsantwort[]) gehe(antworte(d, w, { ...a, gedaechtnis: s.gedaechtnis }), [...bisher, s.lauf.knoten], neu);
  };
  // Ein neues Spiel beginnt am Morgen: Wer gleich hingeht, muss das Gespräch schon bekommen.
  assert.equal(beginne(d, lage(quest, { tag: MORGEN })).lauf!.knoten, 'anfang');
  gehe(beginne(d, a), [], []);
  assert(zusagen > 0, 'keine Zusage möglich');
  assert(absagen > 0, 'keine Absage möglich');
  assert(wege < 200);
  // D1106: Wer das Ziel schon erreicht hat, geht andere Wege; auch die enden, und auch dort wird nur dieser Auftrag angenommen.
  const fertig: Augenblick = { ...a, erreicht: () => true };
  const geheFertig = (s: Schritt, tiefe: number) => {
    for (const w of s.wirkungen) assert(w.art === 'auftrag' && (w.auftrag === quest || w.tat !== 'abschliessen'));
    if (!s.lauf || s.lauf.knoten.startsWith('nach-')) return;
    assert(tiefe < 20, 'Kreis');
    besucht.add(s.lauf.knoten);
    for (const w of s.lauf.antworten as Gespraechsantwort[]) geheFertig(antworte(d, w, { ...fertig, gedaechtnis: s.gedaechtnis }), tiefe + 1);
  };
  geheFertig(beginne(d, fertig), 0);
  assert.deepEqual([...besucht].sort(), Object.keys(d.knoten).filter(k => k !== 'still' && !k.startsWith('nach-')).sort());

  const still = (z: Partial<Augenblick>) => assert.equal(beginne(d, lage(quest, z)).lauf!.knoten, 'still');
  // Wer einmal weggeht, bekommt beim nächsten Mal wieder das Fenster mit allen Aufträgen und dem Tausch.
  still({ gedaechtnis: beende({ ...a, gedaechtnis: beginne(d, a).gedaechtnis }).gedaechtnis });
  for (const l of ['gesperrt', 'angenommen', 'abgeholt'] as const) still({ auftrag: () => l });
  if (schon.fragmente || schon.regenten) still({ welt: { ...WELT, ...schon } });
});

test('Der Wirt hat vor sechs zu, die Alte zählt bei Tag: nachts gilt das Ortsfenster', () => {
  for (const [id, quest] of LISTE.filter(([x]) => x === 'wirt' || x === 'alte'))
    assert.equal(beginne(Gespraech.parse(lies(`content/gespraeche/${id}.json`)), lage(quest, { tag: .9 })).lauf!.knoten, 'still');
});

test('Verknüpft mit Fenster: Anliegen nur beim ersten Mal, danach sind Aufträge und Tausch erreichbar', () => {
  for (const [id, quest, geber] of LISTE) {
    const b = Bewohner.parse(lies(`content/bewohner/${geber}.json`)), d = Gespraech.parse(lies(`content/gespraeche/${id}.json`)), a = lage(quest);
    assert.deepEqual([b.gespraech, b.fenster], [id, true]);
    assert.equal(hatAnliegen(d, a), true);
    assert.equal(hatAnliegen(d, { ...a, gedaechtnis: beginne(d, a).gedaechtnis }), false);
  }
  const quelle = readFileSync('src/bewohner/benutzeBewohner.ts', 'utf8');
  assert.match(quelle, /if \(b\?\.fenster && \(STUECK \|\| !hatAnliegen\(d, augenblick\(id\)\)\)\) return false;/);
});
