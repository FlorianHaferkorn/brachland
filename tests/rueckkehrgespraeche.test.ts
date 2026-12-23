/**
 * D1103: Wer einen erledigten Auftrag zurückbringt, bekommt ein Gespräch. Geprüft mit den echten Auftragsregeln: Jeder
 * Weg endet, zahlt genau einmal aus und nimmt höchstens Folgeaufträge an, die gerade offen sind — in jeder Lage der Welt,
 * die der Geber erleben kann. Wer mittendrin geht, holt im Ortsfenster ab.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Bewohner, Gespraech } from '../src/data/schema.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { holeAb, lage, nimmAn, type Auftragsstand, type Taten } from '../src/spiel/auftraege.js';

const alle = <T>(ordner: string, s: { parse: (x: unknown) => T }) => readdirSync(`content/${ordner}`).filter(f => f.endsWith('.json'))
  .map(f => s.parse(JSON.parse(readFileSync(`content/${ordner}/${f}`, 'utf8'))));
const AUFTRAEGE = alle('auftraege', Auftrag), GESPRAECHE = new Map(alle('gespraeche', Gespraech).map(g => [g.id, g]));
const BEWOHNER = alle('bewohner', Bewohner);
const JE = new Map(AUFTRAEGE.map(a => [a.id, a]));
/** Die Magd gehört dem Stück und hat ihr eigenes Gespräch. */
const GEBER = [...new Set(AUFTRAEGE.map(a => a.geber))].filter(g => g !== 'dorf-magd').sort();
const LEER: Taten = { besiegt: [], gereinigt: [], gefangen: [], fragmente: [], regenten: [], geheilt: [] } as unknown as Taten;
type Staende = Record<string, Exclude<Auftragsstand, 'unbekannt'>>;

/** Was geschehen ist, wenn genau diese Ziele erreicht sind. Eine Heilung setzt den Regenten voraus. */
function welt(erreicht: readonly Auftrag[]): Taten {
  const t = { ...LEER, besiegt: [] as string[], gereinigt: [] as string[], fragmente: [] as string[], regenten: [] as string[], geheilt: [] as string[] };
  for (const { ziel: z } of erreicht) {
    if (z.art === 'finde') t.fragmente.push(z.fragment);
    else if (z.art === 'regent') { t.regenten.push(z.regent); t.besiegt.push(`regent:${z.regent}`); }
    else if (z.art === 'heile') { t.geheilt.push(z.regent); t.regenten.push(z.regent); }
    else for (let i = 0; i < z.anzahl; i++) (z.art === 'reinige' ? t.gereinigt : t.besiegt).push(`${z.kreatur}:${i}`);
  }
  return { ...t, regenten: [...new Set(t.regenten)] } as Taten;
}
const teilmengen = <T>(x: readonly T[]): T[][] => x.reduce<T[][]>((r, e) => [...r, ...r.map(m => [...m, e])], [[]]);

function augenblick(t: Taten, staende: Staende, z: Partial<Augenblick> = {}): Augenblick {
  return { welt: { fragmente: t.fragmente, regenten: t.regenten, geheilt: t.geheilt, auftraege: staende, besiegt: t.besiegt, gereinigt: t.gereinigt, begegnungen: [] } as unknown as Augenblick['welt'],
    auftrag: id => lage(JE.get(id)!, staende, t), gedaechtnis: NEUES_GEDAECHTNIS, tag: .5, jetztMs: 1e9, waffe: false, tut: 'stehen', ...z };
}

let wegeGesamt = 0;
for (const geber of GEBER) test(`${geber}: jeder Auftrag wird im Gespräch zurückgebracht`, () => {
  const b = BEWOHNER.find(x => x.ort === geber)!, d = GESPRAECHE.get(b.gespraech!)!;
  const seine = AUFTRAEGE.filter(a => a.geber === geber), besucht = new Set<string>();
  // Die vorherigen Aufträge sind abgeholt, dieser ist angenommen.
  const davor = (a: Auftrag): Staende => (a.vorher ? { ...davor(JE.get(a.vorher)!), [a.vorher]: 'abgeholt' } : {});
  for (const a of seine) for (const mit of teilmengen(seine.filter(x => x !== a))) for (const heil of [false, true]) {
    // `heil`: Der Regent ist gereinigt, auch wenn kein Auftrag dieses Gebers danach fragt.
    const w = welt([a, ...mit]), t = heil ? { ...w, geheilt: w.regenten } : w, start: Staende = { ...davor(a), [a.id]: 'angenommen' };
    assert.equal(lage(a, start, t), 'erfuellt', a.id);
    const anfang = beginne(d, augenblick(t, start));
    assert.match(anfang.lauf!.knoten, /^nach-.*-da$/, a.id);
    assert.equal(hatAnliegen(d, augenblick(t, start)), true);

    // Wer immer gleich wieder geht, hört jedes Anliegen einmal. Danach öffnet das Ortsfenster, und dort liegt der Lohn noch.
    let g = NEUES_GEDAECHTNIS, anlaeufe = 0;
    for (; hatAnliegen(d, augenblick(t, start, { gedaechtnis: g })); anlaeufe++) {
      const s = beginne(d, augenblick(t, start, { gedaechtnis: g })), weg = beende(augenblick(t, start, { gedaechtnis: s.gedaechtnis }));
      assert.deepEqual([...s.wirkungen, ...weg.wirkungen], []);
      g = weg.gedaechtnis;
      assert(anlaeufe < seine.length + 1, `${a.id}: Fenster versperrt`);
    }

    let wege = 0;
    const gehe = (s: Schritt, staende: Staende, bisher: string[], bezahlt: string[]) => {
      let neu = staende;
      const lohn = [...bezahlt];
      for (const w of s.wirkungen) {
        assert(w.art === 'auftrag' && w.tat !== 'beenden');
        const auf = JE.get(w.auftrag)!, l = lage(auf, neu, t);
        assert.equal(auf.geber, geber);
        if (w.tat === 'annehmen') {
          assert.equal(l, 'offen', `${bisher.join(' → ')}: „${w.auftrag}“ ist ${l}`);
          neu = { ...neu, ...nimmAn({ auftraege: neu }, w.auftrag)!.auftraege };
        } else {
          assert.equal(l, 'erfuellt', `${bisher.join(' → ')}: „${w.auftrag}“ ist ${l}`);
          neu = holeAb({ auftraege: neu, beutel: {} }, auf)!.auftraege;
          lohn.push(w.auftrag);
        }
      }
      if (!s.lauf) {
        wege++;
        assert(lohn.includes(a.id), `${bisher.join(' → ')}: kein Lohn für „${a.id}“`);
        assert.equal(new Set(lohn).size, lohn.length, 'zweimal bezahlt');
        return;
      }
      const k = s.lauf.knoten;
      assert(!bisher.includes(k), `Kreis: ${[...bisher, k].join(' → ')}`);
      besucht.add(k);
      // Ein Knoten mit Antworten in den Daten darf nie auf das nackte „[Gehen.]“ zurückfallen.
      assert.equal(s.lauf.antworten.some(x => x.text === '[Gehen.]'), d.knoten[k].antworten.length === 0, `${k}: keine Antwort passt`);
      const z = augenblick(t, neu, { gedaechtnis: s.gedaechtnis });
      for (const w of s.lauf.antworten) gehe(antworte(d, w, z), neu, [...bisher, k], lohn);
    };
    gehe(anfang, start, [], []);
    assert(wege > 0 && wege < 2000, `${a.id}: ${wege} Wege`);
    wegeGesamt += wege;
  }
  assert.deepEqual([...besucht].sort(), Object.keys(d.knoten).filter(k => k.startsWith('nach-')).sort(), 'jeder Knoten ist erreichbar');
});

test('Alle 40 Aufträge außerhalb des Stücks sind dabei, keiner fehlt', () => {
  const lohn = [...GESPRAECHE.values()].filter(g => g.id !== 'magd').flatMap(g => Object.values(g.knoten).flatMap(k => k.folgen ?? []))
    .flatMap(f => (f.art === 'auftrag' && f.tat === 'abschliessen' ? [f.auftrag] : []));
  // Zwei haben zwei Schlüsse: Die Schmiedin bekommt das Glas oder nicht, bei Loferer läuft die Pumpe schon oder noch nicht.
  assert.deepEqual(lohn.filter((x, i) => lohn.indexOf(x) !== i).sort(), ['der-kern-im-stau', 'trocken-bis-zum-fruehjahr']);
  assert.deepEqual([...new Set(lohn)].sort(), AUFTRAEGE.filter(a => a.geber !== 'dorf-magd').map(a => a.id).sort());
  assert.equal(new Set(lohn).size, 40);
});

test('Der Wegzähler hat gezählt', () => { console.log(`Rückkehrwege: ${wegeGesamt}`); assert(wegeGesamt > 500); });
