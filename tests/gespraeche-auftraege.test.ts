/**
 * D919, D1102: die Auftragsgespräche — jeder Weg endet, die Zusage nimmt den richtigen Auftrag an, keines versperrt das
 * Ortsfenster. Die Rückkehr (Knoten `nach-…`, D1103) prüft `rueckkehrgespraeche.test.ts`, die Gespräche nach dem
 * Flussvater (Knoten `sieg-…`, D1791) `siegesgespraeche.test.ts`.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Bewohner, Gespraech, questfassung, type Gespraechsantwort } from '../src/data/schema.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { antworte, antwortenVon, beende, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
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

for (const neu of [false, true]) for (const [id, quest, geber, schon] of LISTE) test(`${neu ? 'Questsprache' : 'Bestand'} · ${id}: alle Wege enden, die Zusage nimmt „${quest}“ an`, () => {
  const d = Gespraech.parse(questfassung(lies(`content/gespraeche/${id}.json`), neu)), a = lage(quest);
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
  assert.deepEqual([...besucht].sort(), Object.keys(d.knoten).filter(k => k !== 'still' && !/^(nach|sieg)-/.test(k)).sort());

  const still = (z: Partial<Augenblick>) => assert.equal(beginne(d, lage(quest, z)).lauf!.knoten, 'still');
  // Wer einmal weggeht, bekommt beim nächsten Mal wieder das Fenster mit allen Aufträgen und dem Tausch.
  still({ gedaechtnis: beende({ ...a, gedaechtnis: beginne(d, a).gedaechtnis }).gedaechtnis });
  for (const l of ['gesperrt', 'angenommen', 'abgeholt'] as const) still({ auftrag: () => l });
  // Nach dem Flussvater kommt bei manchen zuerst einmal ein Gespräch `sieg-…` (D1791), danach das Fenster.
  const danach = { welt: { ...WELT, ...schon } }, erst = beginne(d, lage(quest, danach));
  if (erst.lauf!.knoten.startsWith('sieg-')) still({ ...danach, gedaechtnis: erst.gedaechtnis });
  else if (schon.fragmente || schon.regenten) still(danach);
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

test('Zwei angebotene Antworten unterscheiden sich im Gespräch oder in der Folge', () => {
  const doppelte = (neu: boolean) => {
    const stellen: string[] = [];
    for (const datei of readdirSync('content/gespraeche').filter(f => f.endsWith('.json'))) {
      const d = Gespraech.parse(questfassung(lies('content/gespraeche/' + datei), neu));
      for (const [id, knoten] of Object.entries(d.knoten)) {
        const wahl = antwortenVon(d, knoten);
        for (const [i, a] of wahl.entries()) for (const b of wahl.slice(i + 1)) {
          if (a.nach !== b.nach || JSON.stringify(a.folgen) !== JSON.stringify(b.folgen)) continue;
          // Etwa die Frage nach dem Dachs vor und nach dem Fund am Bau.
          const gegensatz = a.wenn?.some(x => b.wenn?.some(y =>
            (x.art === 'nicht' && JSON.stringify(x.b) === JSON.stringify(y)) ||
            (y.art === 'nicht' && JSON.stringify(y.b) === JSON.stringify(x))));
          if (!gegensatz) stellen.push(d.id + '/' + id);
        }
      }
    }
    return stellen.sort();
  };
  assert.deepEqual(doppelte(false), [
    'aschesammlerin/s3-wieder', 'bursche/wann', 'hinterauer/anfang', 'hinterauer/nach-kalt-da',
    'kolbinger/nach-feuer-aus', 'kuester/helfen', 'loferer/pumpe', 'stille/nach-schalen-da',
    'werkstor/anfang', 'werkstor/nach-runde-da',
  ]);
  assert.deepEqual(doppelte(true), []);
});

test('Mitwarten am Tor und Mithorchen am Hang bleiben der Figur bis zur Rückkehr im Gedächtnis', () => {
  for (const [figur, bitte, weg, rueckkehr, erinnerung] of [
    ['werkstor', 'das-stehende-wasser', ['verspaetet'], 'die-runde', /mit mir gewartet/],
    ['bursche', 'wer-wirklich-kommt', ['was', 'warten', 'wann', 'horchen'], 'wer-wirklich-kommt', /gestanden/],
  ] as const) {
    const d = Gespraech.parse(questfassung(lies('content/gespraeche/' + figur + '.json'), true));
    const a = lage(bitte);
    let s = beginne(d, a);
    for (const nach of weg) {
      const wahl = s.lauf?.antworten.find(x => x.nach === nach);
      assert(wahl, nach);
      s = antworte(d, wahl, { ...a, gedaechtnis: s.gedaechtnis });
    }
    const rueckblick = (gedaechtnis: Augenblick['gedaechtnis']) => beginne(d, {
      ...a, gedaechtnis, tag: 1.5, auftrag: id => id === rueckkehr ? 'erfuellt' : 'abgeholt',
    }).lauf!.fassung.zeilen.map(z => z.sagt).join(' ');
    assert.match(rueckblick(beende({ ...a, gedaechtnis: s.gedaechtnis }).gedaechtnis), erinnerung);
    assert.doesNotMatch(rueckblick(NEUES_GEDAECHTNIS), erinnerung);
  }
});
