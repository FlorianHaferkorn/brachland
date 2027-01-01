/**
 * D1103: Wer einen erledigten Auftrag zurückbringt, bekommt ein Gespräch. Geprüft mit den echten Auftragsregeln: Jeder
 * Weg endet, zahlt genau einmal aus und nimmt höchstens Folgeaufträge an, die gerade offen sind — in jeder Lage der Welt,
 * die der Geber erleben kann. Wer mittendrin geht, holt im Ortsfenster ab.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Bewohner, Gespraech, questfassung } from '../src/data/schema.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { bemerkung } from '../src/bewohner/bemerkungen.js';
import { hoere, mitBewohner, NEUES_GEDAECHTNIS, RUHE_TAGE, vonBewohner } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { holeAb, lage, nimmAn, werteZiel, type Auftragsstand, type Taten } from '../src/spiel/auftraege.js';

const alle = <T>(ordner: string, s: { parse: (x: unknown) => T }, neu = false) => readdirSync(`content/${ordner}`).filter(f => f.endsWith('.json'))
  .map(f => s.parse(questfassung(JSON.parse(readFileSync(`content/${ordner}/${f}`, 'utf8')), neu)));
const AUFTRAEGE = alle('auftraege', Auftrag), GESPRAECHE = new Map(alle('gespraeche', Gespraech).map(g => [g.id, g]));
const NEUE_GESPRAECHE = new Map(alle('gespraeche', Gespraech, true).map(g => [g.id, g]));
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

const wegeGesamt = new Map<typeof GESPRAECHE, number>();
for (const gespraeche of [GESPRAECHE, NEUE_GESPRAECHE]) for (const geber of GEBER) test(`${gespraeche === GESPRAECHE ? 'Bestand' : 'Questsprache'} · ${geber}: jeder Auftrag wird im Gespräch zurückgebracht`, () => {
  const b = BEWOHNER.find(x => x.ort === geber)!, d = gespraeche.get(b.gespraech!)!;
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
    wegeGesamt.set(gespraeche, (wegeGesamt.get(gespraeche) ?? 0) + wege);
  }
  assert.deepEqual([...besucht].sort(), Object.keys(d.knoten).filter(k => k.startsWith('nach-')).sort(), 'jeder Knoten ist erreichbar');
});

test('Die Stille schreibt nach dem Sieg „vielleicht“ und zeigt erst nach der Heilung die Spur', () => {
  const schalen = JE.get('was-schon-geschluepft-ist')!, feder = JE.get('wer-zurueckkommt')!;
  const d = GESPRAECHE.get(BEWOHNER.find(b => b.ort === feder.geber)!.gespraech!)!;
  const sieg = welt([schalen, JE.get('was-unter-dem-torf-bruetet')!]);
  const heilung = welt([schalen, JE.get('was-unter-dem-torf-bruetet')!, feder]);
  for (const frueh of [false, true]) {
    let t = frueh ? heilung : sieg;
    let stand: Staende = { [schalen.id]: 'angenommen' };
    let s = beginne(d, augenblick(t, stand));
    function weiter(nach: string) {
      const wahl = s.lauf?.antworten.find(a => a.nach === nach &&
        (nach !== 'ende' || a.folgen?.some(f => f.art === 'auftrag' && f.auftrag === feder.id)));
      assert.ok(wahl, `${s.lauf?.knoten} → ${nach}`);
      s = antworte(d, wahl, augenblick(t, stand, { gedaechtnis: s.gedaechtnis }));
    }
    weiter('nach-schalen-leer');
    assert.deepEqual(s.wirkungen, [{ art: 'auftrag', tat: 'abschliessen', auftrag: schalen.id }]);
    stand = holeAb({ auftraege: stand, beutel: {} }, schalen)!.auftraege;
    weiter('nach-schalen-feder');
    assert.deepEqual(s.lauf!.fassung.zeilen, frueh ? [
      { tut: 'Sie schreibt in den Schlamm: War vor dem Moor da. Dann zieht sie Sie am Ärmel ein Stück weiter und zeigt auf eine Spur, drei lange Zehen nach vorn.' },
    ] : [
      { tut: 'Sie schreibt in den Schlamm: War vor dem Moor da. Wenn die Brutwärme aufhört, kommt es vielleicht wieder.' },
      { tut: 'Das „vielleicht“ streicht sie durch. Dann schreibt sie es noch einmal hin.' },
    ]);
    const annahme = { art: 'auftrag', tat: 'annehmen', auftrag: feder.id };
    const abschluss = { art: 'auftrag', tat: 'abschliessen', auftrag: feder.id };
    assert.deepEqual(s.lauf!.antworten.filter(a => a.folgen?.some(f => f.art === 'auftrag'))
      .map(a => a.text), [frueh ? '„Ein Kranich?“' : '„Ich sage es Ihnen, wenn die Wärme aufhört.“']);
    if (!frueh) {
      weiter('ende');
      assert.deepEqual(s.wirkungen, [annahme]);
      stand = nimmAn({ auftraege: stand }, feder.id)!.auftraege;
      assert.equal(lage(feder, stand, t), 'angenommen');
      t = heilung;
      s = beginne(d, augenblick(t, stand, { gedaechtnis: s.gedaechtnis }));
      assert.equal(s.lauf?.knoten, 'nach-spur-da');
      assert.match(s.lauf!.fassung.zeilen[0].tut!, /Spur im Schlamm, drei lange Zehen nach vorn/);
    }
    weiter('nach-spur-nickt');
    assert.deepEqual(s.wirkungen, frueh ? [annahme, abschluss] : [abschluss]);
    assert.deepEqual(s.lauf!.fassung.zeilen, [
      { tut: 'Sie nickt, dreimal, viermal. Dann sucht sie in ihrer Tasche und gibt Ihnen eine Wurzel, die scharf riecht, und eine Flasche Wasser.' },
      { tut: 'Neben die Spur schreibt sie: Einer. Bitte außen herum.' },
    ]);
  }
});

test('Die Stille nach dem Laden: Spur vor der Abholung, zwei Finger danach, nur ein Lohn', () => {
  const feder = JE.get('wer-zurueckkommt')!, id = feder.geber;
  const b = BEWOHNER.find(x => x.ort === id)!, d = GESPRAECHE.get(b.gespraech!)!;
  function lade(s: Spielstand) {
    const r = importiere(exportiere(s).text, ergaenzeStand);
    assert.ok(r.ok);
    return r.stand;
  }
  const blick = (s: Spielstand, tag = 0.5) => augenblick(s, s.auftraege, {
    tag, gedaechtnis: vonBewohner(s.bewohner, id),
  });
  const vor = lade({ ...LEERER_STAND, region: feder.region, orte: [id], fragmente: ['leere-schalen'],
    regenten: ['brutmutter'], geheilt: ['brutmutter'], auftraege: { [feder.vorher!]: 'abgeholt', [feder.id]: 'angenommen' } });
  const spur = beginne(d, blick(vor));
  assert.equal(spur.lauf?.knoten, 'nach-spur-da');
  assert.deepEqual(spur.wirkungen, []);
  const geste = 'Sie hält zwei Finger hoch und zeigt dann ins Schilf.';
  assert.notEqual(bemerkung(b, blick(vor), undefined)?.zeilen[0].tut, geste);

  // Abbruch merkt sich die Spur, lässt aber den Lohn im Ortsfenster verfügbar.
  const abbruch = beende({ ...blick(vor), gedaechtnis: spur.gedaechtnis });
  const offen = lade({ ...vor, bewohner: mitBewohner(vor.bewohner, 0.5, id, abbruch.gedaechtnis) });
  assert.equal(hatAnliegen(d, blick(offen)), false);
  assert.equal(blick(offen).auftrag(feder.id), 'erfuellt');
  assert.deepEqual(offen.beutel, vor.beutel);

  const wahl = spur.lauf!.antworten.find(a => a.nach === 'nach-spur-nickt')!;
  const nickt = antworte(d, wahl, { ...blick(vor), gedaechtnis: spur.gedaechtnis });
  assert.deepEqual(nickt.wirkungen, [{ art: 'auftrag', tat: 'abschliessen', auftrag: feder.id }]);
  const ende = beende({ ...blick(vor), gedaechtnis: nickt.gedaechtnis });
  const nach = lade({ ...vor, ...holeAb(vor, feder)!, bewohner: mitBewohner(vor.bewohner, 0.5, id, ende.gedaechtnis) });
  assert.deepEqual(nach.beutel, { ...vor.beutel, ...feder.belohnung });
  assert.equal(holeAb(nach, feder), null);
  assert.equal(hatAnliegen(d, blick(nach, 0.5 + RUHE_TAGE)), false);
  const morgen = blick(nach, 1.5);
  const zeichen = bemerkung(b, morgen, undefined);
  assert.ok(zeichen);
  assert.equal(zeichen.zeilen[0].tut, geste);
  const gesehen = lade({ ...nach, bewohner: mitBewohner(nach.bewohner, morgen.tag, id,
    hoere(morgen.gedaechtnis, zeichen, morgen.tag)) });
  assert.notEqual(bemerkung(b, blick(gesehen, 2.5), undefined)?.zeilen[0].tut, geste);
});

test('Pförtnerin: Bei beiden Unterschriften gibt es die Zaunbatterie nur einmal', () => {
  const d = NEUE_GESPRAECHE.get('pfoertnerin')!, a = JE.get('jemand-muss-unterschreiben')!;
  const angenommen = nimmAn({ auftraege: { 'ohne-abmeldung': 'abgeholt', 'fassung-null': 'abgeholt' } }, a.id)!;
  const taten = welt([a]);
  const jetzt = augenblick(taten, angenommen.auftraege);
  assert.equal(jetzt.auftrag(a.id), 'erfuellt');
  const start = beginne(d, jetzt);
  const austragen = start.lauf!.antworten.find(w => w.nach === 'nach-ablehnen-abgelehnt')!;
  const frage = antworte(d, austragen, { ...jetzt, gedaechtnis: start.gedaechtnis });
  assert.deepEqual(frage.wirkungen, [{ art: 'auftrag', tat: 'abschliessen', auftrag: a.id }]);
  const lohn = holeAb({ ...angenommen, beutel: {} }, a)!;
  assert.deepEqual(lohn.beutel, { zaunbatterie: 1, harzverband: 1 });
  assert.equal(lage(a, lohn.auftraege, taten), 'abgeholt');
  assert.equal(holeAb(lohn, a), null);
  assert.equal(frage.lauf!.antworten.length, 2);
  for (const wahl of frage.lauf!.antworten) {
    const ende = antworte(d, wahl, augenblick(taten, lohn.auftraege, { gedaechtnis: frage.gedaechtnis }));
    assert.deepEqual(ende.wirkungen, []);
    const wortlaut = ende.lauf!.fassung.zeilen.map(z => z.sagt).join(' ');
    assert.match(wortlaut, /Batterie/);
    assert.match(wortlaut, /Verband/);
  }
});

for (const [fassung, gespraeche] of [['Bestand', GESPRAECHE], ['Questsprache', NEUE_GESPRAECHE]] as const)
test(fassung + ' · Alle 40 Aufträge außerhalb des Stücks sind dabei, keiner fehlt', () => {
  const lohn = [...gespraeche.values()].filter(g => g.id !== 'magd').flatMap(g => Object.values(g.knoten).flatMap(k => k.folgen ?? []))
    .flatMap(f => (f.art === 'auftrag' && f.tat === 'abschliessen' ? [f.auftrag] : []));
  // Zwei haben zwei Schlüsse: Die Schmiedin bekommt das Glas oder nicht, bei Loferer läuft die Pumpe schon oder noch nicht.
  // Drei haben einen eigenen Schluss für den, der vor der Bitte schon fertig war (D1106).
  assert.deepEqual(lohn.filter((x, i) => lohn.indexOf(x) !== i).sort(),
    ['der-kern-im-stau', 'ein-gelege-ohne-fahl', 'ein-schwieriger-nachbar', 'streuner', 'trocken-bis-zum-fruehjahr']);
  assert.deepEqual([...new Set(lohn)].sort(), AUFTRAEGE.filter(a => a.geber !== 'dorf-magd').map(a => a.id).sort());
  assert.equal(new Set(lohn).size, 40);
});

for (const [fassung, gespraeche] of [['Bestand', GESPRAECHE], ['Questsprache', NEUE_GESPRAECHE]] as const)
test(fassung + ' · D1106: Wer das Ziel schon erreicht hat, wird dafür entlohnt und verspricht nicht, was er längst getan hat', () => {
  const kette = (a: Auftrag): Auftrag[] => (a.vorher ? [...kette(JE.get(a.vorher)!), JE.get(a.vorher)!] : []);
  const mit = (s: Schritt, id: string, tat: string) => s.wirkungen.some(w => w.art === 'auftrag' && w.auftrag === id && w.tat === tat);
  let zusagen = 0;
  const falsch = new Set<string>();
  for (const a of AUFTRAEGE.filter(x => x.geber !== 'dorf-magd')) {
    const d = gespraeche.get(BEWOHNER.find(x => x.ort === a.geber)!.gespraech!)!, vorn = kette(a);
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

test('Der Wegzähler hat in beiden Fassungen gezählt', () => {
  for (const gespraeche of [GESPRAECHE, NEUE_GESPRAECHE]) {
    const wege = wegeGesamt.get(gespraeche) ?? 0;
    console.log(`Rückkehrwege ${gespraeche === GESPRAECHE ? 'Bestand' : 'Questsprache'}: ${wege}`);
    assert(wege > 500);
  }
});

for (const [fassung, gespraeche] of [['Bestand', GESPRAECHE], ['Questsprache', NEUE_GESPRAECHE]] as const)
test(fassung + ' · Die Schmiedin erinnert sich auch nach der Gebietsheilung, wer das Glas behielt', () => {
  const d = gespraeche.get('schmiedin')!, q = JE.get('der-kern-im-stau')!;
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
