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
import { holeAb, lage, nimmAn, werteZiel, type Auftragsstand, type Taten } from '../src/spiel/auftraege.js';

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
    auftrag: id => lage(JE.get(id)!, staende, t), erreicht: id => werteZiel(JE.get(id)!.ziel, t).erfuellt, gedaechtnis: NEUES_GEDAECHTNIS, tag: .5, jetztMs: 1e9, waffe: false, tut: 'stehen', ...z };
}

let wegeGesamt = 0;
for (const geber of GEBER) test(`${geber}: jeder Auftrag wird im Gespräch zurückgebracht`, () => {
  const b = BEWOHNER.find(x => x.ort === geber)!, d = GESPRAECHE.get(b.gespraech!)!;
  const seine = AUFTRAEGE.filter(a => a.geber === geber), besucht = new Set<string>();
  // Die vorherigen Aufträge sind abgeholt, dieser ist angenommen.
  const davor = (a: Auftrag): Staende => (a.vorher ? { ...davor(JE.get(a.vorher)!), [a.vorher]: 'abgeholt' } : {});
  for (const a of seine) for (const mit of teilmengen(seine.filter(x => x !== a))) for (const weg of ['Sieg', 'Sieg und Heilung', 'Reinigung']) for (const gehoert of [false, true]) {
    // Alle drei Wege ans Wehr getrennt prüfen. `gehoert`: Eine Wanderfigur hat davon erzählt (D1108).
    const andere = () => ({ ...NEUES_GEDAECHTNIS, merker: (gehoert ? { dienstag: .1 } : {}) as Record<string, number> });
    const w = welt([a, ...mit]);
    const t = weg === 'Sieg' ? w : { ...w, geheilt: w.regenten,
      besiegt: weg === 'Reinigung' ? w.besiegt.filter(id => !id.startsWith('regent:')) : w.besiegt };
    const start: Staende = { ...davor(a), [a.id]: 'angenommen' };
    assert.equal(lage(a, start, t), 'erfuellt', a.id);
    const anfang = beginne(d, augenblick(t, start, { andere }));
    assert.match(anfang.lauf!.knoten, /^nach-.*-da$/, a.id);
    assert.equal(hatAnliegen(d, augenblick(t, start, { andere })), true);

    // Wer immer gleich wieder geht, hört jedes Anliegen einmal. Danach öffnet das Ortsfenster, und dort liegt der Lohn noch.
    let g = NEUES_GEDAECHTNIS, anlaeufe = 0;
    for (; hatAnliegen(d, augenblick(t, start, { andere, gedaechtnis: g })); anlaeufe++) {
      const s = beginne(d, augenblick(t, start, { andere, gedaechtnis: g })), weg = beende(augenblick(t, start, { andere, gedaechtnis: s.gedaechtnis }));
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
      const z = augenblick(t, neu, { andere, gedaechtnis: s.gedaechtnis });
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
  // Drei haben einen eigenen Schluss für den, der vor der Bitte schon fertig war (D1106).
  assert.deepEqual(lohn.filter((x, i) => lohn.indexOf(x) !== i).sort(),
    ['der-kern-im-stau', 'ein-gelege-ohne-fahl', 'ein-schwieriger-nachbar', 'streuner', 'trocken-bis-zum-fruehjahr']);
  assert.deepEqual([...new Set(lohn)].sort(), AUFTRAEGE.filter(a => a.geber !== 'dorf-magd').map(a => a.id).sort());
  assert.equal(new Set(lohn).size, 40);
});

test('D1106: Wer das Ziel schon erreicht hat, wird dafür entlohnt und verspricht nicht, was er längst getan hat', () => {
  const kette = (a: Auftrag): Auftrag[] => (a.vorher ? [...kette(JE.get(a.vorher)!), JE.get(a.vorher)!] : []);
  const mit = (s: Schritt, id: string, tat: string) => s.wirkungen.some(w => w.art === 'auftrag' && w.auftrag === id && w.tat === tat);
  let zusagen = 0;
  const falsch = new Set<string>();
  for (const a of AUFTRAEGE.filter(x => x.geber !== 'dorf-magd')) {
    const d = GESPRAECHE.get(BEWOHNER.find(x => x.ort === a.geber)!.gespraech!)!, vorn = kette(a);
    // Entweder steht nur noch diese Bitte aus, oder der Spieler bringt gerade den Auftrag davor zurück.
    for (const fertig of [false, true]) for (const zurueck of vorn.length ? [false, true] : [false]) {
      const staende = Object.fromEntries(vorn.map((x, i) => [x.id, zurueck && i === vorn.length - 1 ? 'angenommen' : 'abgeholt'])) as Staende;
      const z = augenblick(welt(fertig ? [...vorn, a] : vorn), staende);
      const geh = (s: Schritt, k: string, text: string, zugesagt: boolean, bezahlt: boolean) => {
        const neu = mit(s, a.id, 'annehmen'), lohn = bezahlt || mit(s, a.id, 'abschliessen');
        if (neu) zusagen++;
        if (!s.lauf) { if ((zugesagt || neu) && lohn !== fertig) falsch.add(`${d.id}/${k}: ${text}, ${a.id} ${fertig ? 'erreicht' : 'offen'}`); return; }
        for (const w of s.lauf.antworten) geh(antworte(d, w, { ...z, gedaechtnis: s.gedaechtnis }), s.lauf.knoten, w.text, zugesagt || neu, lohn);
      };
      geh(beginne(d, z), 'einstieg', '', false, false);
    }
  }
  assert.deepEqual([...falsch], []);
  assert(zusagen > 40, `${zusagen} Zusagen`);
});

test('Der Wegzähler hat gezählt', () => { console.log(`Rückkehrwege: ${wegeGesamt}`); assert(wegeGesamt > 500); });

test('Die Schmiedin erinnert sich auch nach der Gebietsheilung, wer das Glas behielt', () => {
  const d = GESPRAECHE.get('schmiedin')!, q = JE.get('der-kern-im-stau')!;
  const start: Staende = { [q.vorher!]: 'abgeholt', [q.id]: 'angenommen' };
  const sieg = welt([q]);
  for (const [t, ziel] of [
    [sieg, 'nach-kern-glas'],
    [{ ...sieg, geheilt: ['flussvater'] }, 'nach-kern-glas'],
    [{ ...sieg, besiegt: [], geheilt: ['flussvater'] }, 'nach-kern-gelassen'],
  ] as const) {
    const a = augenblick(t, start), einstieg = beginne(d, a);
    assert.equal(einstieg.lauf!.knoten, 'nach-kern-da');
    const frage = einstieg.lauf!.antworten.find(x => x.nach === 'nach-kern-fertig')!;
    const nachfrage = antworte(d, frage, { ...a, gedaechtnis: einstieg.gedaechtnis });
    for (const schritt of [einstieg, nachfrage]) {
      const wahl = schritt.lauf!.antworten.filter(x => x.nach !== 'nach-kern-fertig');
      assert.deepEqual(wahl.map(x => x.nach), [ziel], schritt.lauf!.knoten);
      const antwort = antworte(d, wahl[0], { ...a, gedaechtnis: schritt.gedaechtnis });
      assert.equal(antwort.wirkungen.filter(w => w.art === 'auftrag' && w.auftrag === q.id && w.tat === 'abschliessen').length, 1);
    }
  }
});
