/** D1804: Ab dem Sieg über den Regenten wandert nichts Krankes mehr nach. Der Auftrag „Ein Gelege ohne Fahl“ bleibt lösbar. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Oekonomie, Region, ReinigenDaten, Revierkarte } from '../src/data/schema.js';
import { werteZiel } from '../src/spiel/auftraege.js';
import { molchweg, reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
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

test('Ökonomie: Endet neuer Befall mit dem Sieg, bleiben Waffen- und Markenstufen in jeder Spielweise gleich', () => {
  const rein = ReinigenDaten.parse(lies('reinigen.json'));
  const marke = { start: rein.fassung.start, jeRegent: rein.fassung.jeRegent, ladung: rein.ladung, ladungVerhaertet: rein.verhaertet.ladung };
  const reviere = karten[0].reviere.map(r => ({ id: r.id, bestand: Object.values(r.tiere).reduce((a, b) => a + b, 0), verhaertete: r.verborgeneOrte.length }));
  for (const w of SPIELWEISEN) {
    const ohne = bilanzMitRevieren(w, 'oental', o, marke, reviere, heute);
    for (const rast of [0, 5, 10, 15, 20]) {
      const mit = bilanzMitRevieren(w, 'oental', o, marke, reviere, heute, rast);
      assert.deepEqual([mit.waffen, mit.markenStufe, mit.umbau], [ohne.waffen, ohne.markenStufe, ohne.umbau], `${w.name}, Sieg nach ${rast} Rasten`);
      assert(mit.nachgewachsen <= ohne.nachgewachsen && mit.nachgewandert <= ohne.nachgewandert);
    }
  }
});
