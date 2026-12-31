/** D1804: Ab dem Sieg über den Regenten wandert nichts Krankes mehr nach. Der Auftrag „Ein Gelege ohne Fahl“ bleibt lösbar. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Oekonomie, Region, ReinigenDaten, Revierkarte } from '../src/data/schema.js';
import { werteZiel } from '../src/spiel/auftraege.js';
import { molchweg, nordhangMolche, reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { bilanzMitRevieren, SPIELWEISEN } from '../src/spiel/oekonomie.js';
import { baueRevierwelt, LEERER_REVIERSTAND, regelnAus, type Begegnung } from '../src/spiel/reviere.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const lies = (p: string) => JSON.parse(readFileSync('content/' + p, 'utf8'));
const o = Oekonomie.parse(lies('oekonomie.json'));
const heute = regelnAus(o), neu = regelnAus(o, true);
const regionen = ['oental', 'fahlmoos', 'aschefeld'].map(id => Region.parse(lies(`regions/${id}.json`)));
const karten = regionen.map(r => Revierkarte.parse(lies(`reviere/${r.id}.json`)));
const welt = baueRevierwelt(karten, regionen);
const REGENT: Record<string, string> = Object.fromEntries(regionen.map(r => [r.id, r.regent!]));

/** Alle Tiere der ersten vier Reviere einer Region getötet: genug für leere Reviere und für Nachschub. */
function gejagt(region: string): Spielstand {
  const karte = karten.find(k => k.region === region)!;
  const begegnungen: Begegnung[] = karte.reviere.slice(0, 4).flatMap(r =>
    Array.from({ length: Object.values(r.tiere).reduce((a, b) => a + b, 0) }, (_, i) =>
      ({ art: 'getoetet' as const, gegnerId: `${r.id}-${i}`, region, x: r.kern[0], z: r.kern[1], zeit: i })));
  return { ...structuredClone(LEERER_STAND), region, begegnungen, reviere: structuredClone(LEERER_REVIERSTAND) };
}
const rasten = (s: Spielstand, n: number, regeln = neu): Spielstand => {
  for (let i = 0; i < n; i++) s = { ...s, reviere: reviereBeiRast(welt, regeln, s, REGENT[s.region!]) };
  return s;
};
const summe = (s: Spielstand, feld: 'zugewandert' | 'verhaertet') => Object.values(s.reviere.je).reduce((n, r) => n + (r[feld] ?? 0), 0);

test('Vorgabe aus: Der Datenwert zählt erst mit dem Schalter', () => {
  assert.equal(o.reviere!.neuerBefallBis, 'sieg');
  assert.deepEqual([heute.neuerBefallBis, neu.neuerBefallBis], ['heilung', 'sieg']);
  assert.match(readFileSync('src/data/inhalte.ts', 'utf8'), /regelnAus\(Oekonomie\.parse\(OEKONOMIE_ROH\), schalterAn\('befallsende'\)\)/);
  for (const r of regionen) {
    const s = { ...gejagt(r.id), regenten: [r.regent!] };
    assert.deepEqual(rasten(s, 6, heute).reviere, rasten({ ...s, regenten: [] }, 6, heute).reviere, r.id);
  }
});

test('Mit der Regel endet neuer Befall mit dem Sieg, nur in dieser Region', () => {
  for (const r of regionen) {
    const s = gejagt(r.id), besiegt = { ...s, regenten: [r.regent!] };
    const andere = { ...s, regenten: Object.values(REGENT).filter(id => id !== r.regent) };
    // Jedes zweite leere Revier holt einen Verhärteten nach. Das Fahlmoos hat nur ein Revier, also nie einen.
    assert.equal(summe(rasten(s, 6), 'verhaertet'), r.id === 'fahlmoos' ? 0 : 2, r.id);
    assert.deepEqual(rasten(s, 6).reviere, rasten(s, 6, heute).reviere, 'vor dem Sieg wie heute');
    assert.deepEqual(rasten(andere, 6).reviere, rasten(s, 6).reviere, 'der Sieg nebenan ändert hier nichts');
    const danach = rasten(besiegt, 6);
    assert.deepEqual([summe(danach, 'verhaertet'), summe(danach, 'zugewandert')], [0, 0], r.id);
    assert.equal(danach.reviere.leerFolge.length, rasten(s, 6).reviere.leerFolge.length, 'leer wird weiter vermerkt');
  }
  assert(summe(rasten(gejagt('oental'), 6), 'zugewandert') > 0);
});

test('Was vor dem Sieg nachkam, bleibt bis zur Heilung', () => {
  const vorher = rasten(gejagt('oental'), 6);
  const danach = rasten({ ...vorher, regenten: ['flussvater'] }, 6);
  for (const feld of ['verhaertet', 'zugewandert'] as const) assert.equal(summe(danach, feld), summe(vorher, feld));
});

test('Ausnahme: „Ein Gelege ohne Fahl“ bekommt seine Molche wie heute, gleich welcher Regent besiegt ist', () => {
  const gelege = Auftrag.parse(lies('auftraege/ein-gelege-ohne-fahl.json'));
  const zug = lies('fahlmoos-zuwanderung.json') as { bestand: string[]; quellen: { id: string }[] };
  const leer: Spielstand = { ...structuredClone(LEERER_STAND), region: 'fahlmoos', besiegt: zug.bestand,
    auftraege: { 'die-karte-hinter-glas': 'abgeholt', [gelege.id]: 'angenommen' } };
  for (const regenten of [[], ['flussvater'], ['brutmutter'], ['flussvater', 'brutmutter'], ['flussvater', 'brutmutter', 'werksleib']]) {
    const s = { ...leer, regenten };
    assert.deepEqual(molchweg(welt, neu, s), { art: 'rast', noch: 3 }, regenten.join());
    const da = rasten(s, 3);
    assert.deepEqual(da.reviere, rasten(s, 3, heute).reviere, regenten.join());
    const molche = da.reviere.zuwanderer!.map(v => v.id);
    assert.equal(molche.length, 2);
    const fertig = { ...da, gereinigt: molche };
    assert(werteZiel(gelege.ziel, fertig).erfuellt);
    assert.equal(rasten(fertig, 6).reviere.zuwanderer!.length, 2, 'danach kommt keiner mehr');
    // Tötet man auch die beiden, kommen die nächsten, bis die sechs Quellen am Nordhang leer sind.
    let weiter = da;
    for (let i = 0; i < 2; i++) weiter = rasten({ ...weiter, besiegt: [...zug.bestand, ...weiter.reviere.zuwanderer!.map(v => v.id)] }, 1);
    assert.equal(weiter.reviere.zuwanderer!.length, zug.quellen.length);
  }
});

/**
 * Lässt sich der Auftrag von hier aus noch erfüllen? Gespielt wie im Spiel: erst die lebenden Molche im Moor, dann bis zu vier
 * Rasten auf Nachschub warten, zuletzt die Quellen am Nordhang selbst reinigen (`nordhangMolche`).
 */
function loesbar(s: Spielstand, regeln: typeof neu, zug: { bestand: string[] }, ziel: Auftrag['ziel']): { ja: boolean; rasten: number; nordhang: number } {
  let gerastet = 0, nordhang = 0;
  const raus = (ja: boolean) => ({ ja, rasten: gerastet, nordhang });
  for (;;) {
    if (werteZiel(ziel, s).erfuellt) return raus(true);
    const fort = new Set([...s.besiegt, ...s.gereinigt]);
    const da = s.geheilt.includes('brutmutter') ? undefined
      : [...zug.bestand, ...(s.reviere.zuwanderer ?? []).filter(v => v.region === 'fahlmoos').map(v => v.id)].find(id => !fort.has(id));
    if (da) { s = { ...s, gereinigt: [...s.gereinigt, da] }; continue; }
    const vorher = s.reviere.zuwanderer?.length ?? 0;
    let gewartet = s;
    for (let i = 0; i < 4 && (gewartet.reviere.zuwanderer?.length ?? 0) === vorher; i++) { gewartet = rasten(gewartet, 1, regeln); gerastet++; }
    if ((gewartet.reviere.zuwanderer?.length ?? 0) > vorher) { s = gewartet; continue; }
    const quelle = [...nordhangMolche({ ...s, region: 'oental' }) ?? []][0];
    if (!quelle) return raus(false);
    nordhang++; s = { ...s, gereinigt: [...s.gereinigt, quelle] };
  }
}

test('„Ein Gelege ohne Fahl“ ist mit der Regel überall lösbar, wo es das ohne sie ist, auch nach frühem Sieg über den Flussvater', t => {
  const { ziel, id } = Auftrag.parse(lies('auftraege/ein-gelege-ohne-fahl.json'));
  const zug = lies('fahlmoos-zuwanderung.json') as { bestand: string[]; quellen: { id: string }[] };
  const nordhang = welt.revier('oental-nordhang')!, tiere = Object.values(nordhang.tiere).reduce((a, b) => a + b, 0);
  const jagdtal = gejagt('oental').begegnungen!.filter(b => welt.revierAn('oental', b.x, b.z)!.id !== nordhang.id);
  let staende = 0, ohneRegel = 0, andererWeg = 0;
  for (const regenten of [[], ['flussvater'], ['flussvater', 'brutmutter']]) for (const geheilt of [[], ['flussvater'], ['brutmutter']])
    for (const leben of [0, 1, 2]) for (const quellen of [0, 1, 2, 6]) for (const gerastet of [0, 1, 3, 8])
      for (const tot of [0, 2, 6, 8, 9, 10, 11, 12, 16, tiere]) for (const rein of [0, 4, 5, 40]) {
        if (geheilt.some(r => !regenten.includes(r)) || tot + rein > tiere) continue;
        // Erst das Œntal mit frühem Sieg, dort rasten, dann ins Moor. Jede Regel rechnet den ganzen Weg selbst.
        const hier = (art: Begegnung['art'], n: number): Begegnung[] => Array.from({ length: n }, (_, i) => ({ art, gegnerId: `${art}-${i}`, region: 'oental', x: nordhang.kern[0], z: nordhang.kern[1], zeit: i }));
        const tal: Spielstand = { ...structuredClone(LEERER_STAND), region: 'oental', regenten: regenten.slice(0, 1), geheilt: geheilt.filter(r => r === 'flussvater'),
          begegnungen: [...jagdtal, ...hier('getoetet', tot), ...hier('gereinigt', rein)], reviere: structuredClone(LEERER_REVIERSTAND) };
        const [ohne, mit] = [heute, neu].map(regeln => loesbar({ ...rasten(tal, gerastet, regeln), region: 'fahlmoos', regenten, geheilt,
          besiegt: [...zug.bestand.slice(leben), ...zug.quellen.slice(quellen).map(q => q.id)], auftraege: { 'die-karte-hinter-glas': 'abgeholt', [id]: 'angenommen' } }, regeln, zug, ziel));
        staende++; ohneRegel += Number(ohne.ja); andererWeg += Number(ohne.nordhang !== mit.nordhang);
        assert.equal(mit.ja, ohne.ja, JSON.stringify({ regenten, geheilt, leben, quellen, gerastet, tot, rein, ohne, mit }));
      }
  assert(ohneRegel > 0 && ohneRegel < staende, 'die Probe kennt lösbare und unlösbare Stände (A-81)');
  assert(andererWeg > 0, 'die Probe trifft den Grenzfall, in dem der Nordhang ohne Nachschub als leer gilt');
  t.diagnostic(`${staende} Stände, ${ohneRegel} lösbar, in ${andererWeg} davon anderer Weg (Nordhang statt Rast oder umgekehrt)`);
});

/**
 * Waffenstufen mit dem Tausch der Schmiedin, Sieg nach so vielen Rasten (gerechnet am 31.12.2026). Angenommen von der Leitung,
 * solange `tausch` und `ausruestung` aus sind (A-93). Untergrenze: Keine der drei Waffen darf darunter fallen.
 */
const MIT_TAUSCH: Record<string, Record<number, number[]>> = {
  Schlächter: { 0: [3, 2, 1], 10: [3, 3, 0], 20: [3, 3, 1] },
  Gemischt: { 0: [3, 1, 1], 10: [3, 1, 1], 20: [3, 2, 0] },
  Heiler: { 0: [1, 0, 0], 10: [1, 0, 0], 20: [1, 0, 0] },
  Umgeher: { 0: [0, 0, 0], 10: [0, 0, 0], 20: [0, 0, 0] },
};

test('Ökonomie: Endet neuer Befall mit dem Sieg, bleiben ohne Tausch alle Stufen gleich, mit Tausch die Hauptwaffe und die Marke', () => {
  const rein = ReinigenDaten.parse(lies('reinigen.json'));
  const marke = { start: rein.fassung.start, jeRegent: rein.fassung.jeRegent, ladung: rein.ladung, ladungVerhaertet: rein.verhaertet.ladung };
  const spanJeFederstahl: number = o.tausch?.find(t => t.gibt.federstahl === 1 && Object.keys(t.nimmt).join() === 'chitinspan')?.nimmt.chitinspan ?? 0;
  assert(spanJeFederstahl > 0, 'die Schmiedin tauscht Chitinspan gegen Federstahl');
  // Reihenfolge und Verhärtete wie in `tools/oekonomiesim.ts` und `reviere.test.ts`.
  const reviere = [...karten[0].reviere]
    .sort((x, y) => Math.hypot(...x.kern) - Math.hypot(...y.kern))
    .map(r => ({ id: r.id, bestand: Object.values(r.tiere).reduce((a, b) => a + b, 0), verhaertete: r.verborgeneOrte.length + (r.id === 'oental-uferweg' ? 2 : 0) }));
  for (const w of SPIELWEISEN) {
    const ohne = bilanzMitRevieren(w, 'oental', o, marke, reviere, heute);
    for (const rast of [0, 5, 10, 15, 20]) {
      const mit = bilanzMitRevieren(w, 'oental', o, marke, reviere, heute, { siegNachRasten: rast });
      assert.deepEqual([mit.waffen, mit.markenStufe, mit.umbau], [ohne.waffen, ohne.markenStufe, ohne.umbau], `${w.name}, Sieg nach ${rast} Rasten`);
      // Mit dem Tausch der Schmiedin (Chitinspan gegen Federstahl) fehlen bei frühem Sieg Stufen an der zweiten und dritten Waffe.
      // Das ist angenommen, solange der Tausch aus ist (D1804, A-93). Fällt der Regent nach der letzten Rast, fehlt nichts.
      const [a, b] = [Infinity, rast].map(siegNachRasten => bilanzMitRevieren(w, 'oental', o, marke, reviere, heute, { siegNachRasten, spanJeFederstahl }));
      assert.deepEqual([b.waffen[0], b.markenStufe], [a.waffen[0], a.markenStufe], `${w.name} mit Tausch, Sieg nach ${rast} Rasten`);
      if (rast === 20) assert.deepEqual(b.waffen, a.waffen, `${w.name} mit Tausch`);
      const grenze = MIT_TAUSCH[w.name][rast];
      if (grenze) assert(b.waffen.every((x, i) => x >= grenze[i]), `${w.name} mit Tausch, Sieg nach ${rast} Rasten: ${b.waffen} statt mindestens ${grenze}`);
      assert(mit.vorrat.chitinspan <= ohne.vorrat.chitinspan);
      if (w.toetetRest && rast === 0) assert(mit.vorrat.chitinspan < ohne.vorrat.chitinspan, 'Chitinspan aus nachgewachsenen Tieren zählt mit');
      assert(mit.nachgewachsen <= ohne.nachgewachsen && mit.nachgewandert <= ohne.nachgewandert);
    }
  }
});
