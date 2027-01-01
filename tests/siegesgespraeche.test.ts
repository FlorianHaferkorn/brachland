/**
 * D1791: Was die Leute zum Flussvater sagen, nach der freigegebenen Szene 1 (D1777). Vorher erklären Pegelwartin und
 * Zähler, warum man hinmuss; nachher bedanken sie sich. Geprüft ist, wann jedes Gespräch kommt und dass es nur einmal kommt.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Gespraech, questfassung, type Gespraechsantwort } from '../src/data/schema.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { antworte, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';

const LEER = { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] };
const SIEG = { ...LEER, regenten: ['flussvater'] }, HEIL = { ...SIEG, geheilt: ['flussvater'] };
const lies = (id: string, neu: boolean) => Gespraech.parse(questfassung(JSON.parse(readFileSync(`content/gespraeche/${id}.json`, 'utf8')), neu));
const lage = (z: Partial<Augenblick> = {}): Augenblick => ({ welt: LEER, auftrag: () => 'abgeholt', gedaechtnis: NEUES_GEDAECHTNIS,
  andere: () => NEUES_GEDAECHTNIS, tag: .5, jetztMs: 1e9, waffe: false, tut: 'stehen', ...z });
/** Alles, was man auf allen Wegen ab diesem Gesprächsbeginn zu hören bekommt. */
function gehoert(d: Gespraech, a: Augenblick): { knoten: Set<string>; text: string } {
  const knoten = new Set<string>(); let text = '';
  const gehe = (s: Schritt, tiefe: number) => {
    if (!s.lauf) return;
    assert(tiefe < 10, 'Gespräch endet nicht');
    knoten.add(s.lauf.knoten);
    text += s.lauf.fassung.zeilen.map(z => z.sagt ?? '').join(' ') + '\n';
    for (const w of s.lauf.antworten as Gespraechsantwort[]) gehe(antworte(d, w, { ...a, gedaechtnis: s.gedaechtnis }), tiefe + 1);
  };
  gehe(beginne(d, a), 0);
  return { knoten, text };
}

for (const neu of [false, true]) {
  const name = neu ? 'Questsprache' : 'Bestand';
  for (const [id, erster] of [['schmiedin', 'sieg-teller'], ['bursche', 'sieg-heimgehen']] as const)
    test(`${name} · ${id}: spricht nach dem Flussvater genau einmal davon, jeder Knoten ist erreichbar`, () => {
      const d = lies(id, neu), a = lage({ welt: SIEG });
      assert.equal(beginne(d, lage()).lauf!.knoten, 'still', 'vorher kein Wort davon');
      const s = beginne(d, a);
      assert.equal(s.lauf!.knoten, erster);
      assert.equal(beginne(d, { ...a, gedaechtnis: s.gedaechtnis }).lauf!.knoten, 'still');
      assert.deepEqual([...gehoert(d, a).knoten].sort(), Object.keys(d.knoten).filter(k => k.startsWith('sieg-')).sort());
    });

  test(`${name} · Wer etwas abholen will, wird vom Gespräch nach dem Sieg nicht aufgehalten`, () => {
    for (const [id, auftrag] of [['schmiedin', 'der-kern-im-stau'], ['bursche', 'wer-wirklich-kommt']] as const)
      assert.match(beginne(lies(id, neu), lage({ welt: SIEG, auftrag: x => (x === auftrag ? 'erfuellt' : 'abgeholt') })).lauf!.knoten, /^nach-/);
  });

  test(`${name} · Die Pegelwartin sagt vorher, warum man zum Wehr muss, und schläft nachher`, () => {
    const d = lies('pegelwartin', neu), platz = 'station-1';
    const vorher = gehoert(d, lage({ platz })).text, nachher = gehoert(d, lage({ platz, welt: SIEG })).text;
    for (const s of ['staut er den ganzen Fluss auf', 'Darum schlafen wir alle hier oben im Saal', 'Der Pilz, der in ihnen wächst, kommt von ihm']) assert(vorher.includes(s), s);
    assert(!vorher.includes('Heute schlafe ich') && nachher.includes('Heute schlafe ich'));
  });

  test(`${name} · Der Zähler sagt vorher, dass der Flussvater nicht zu heilen ist, und zählt nachher neu`, () => {
    const d = lies('zaehler', neu);
    const vorher = gehoert(d, lage({ platz: 'station-3' })).text, nachher = gehoert(d, lage({ platz: 'station-1', welt: SIEG })).text;
    for (const s of ['für ihn ist es zu spät', 'Brot ins Wasser', 'Pass auf den Schwanz auf']) assert(vorher.includes(s), s);
    assert(nachher.includes('Morgen fange ich bei eins an'));
  });

  test(`${name} · Die Magd erklärt am klaren Wasser, was VERIDIA wollte, ohne das Wort Pilz`, () => {
    // Ihr Gedächtnis kennt den Spieler schon, der Weg zur Mulde ist erledigt.
    const d = lies('magd', neu), g = { ...NEUES_GEDAECHTNIS, gespraeche: 3 };
    const { text } = gehoert(d, lage({ welt: HEIL, gedaechtnis: g }));
    assert(text.includes('hat VERIDIA etwas ins Wasser gesetzt'), text);
    assert.doesNotMatch(text, /Pilz/);
  });

  test(`${name} · Niemand sagt mehr, dass die Stadt unter Wasser steht (D1772)`, () => {
    assert.doesNotMatch(JSON.stringify([lies('zaehler', neu), lies('pegelwartin', neu)]), /(Dorf|Stadt|Tal)[^.“]* unter Wasser/);
  });
}
