/** D804: Lässt sich jeder Auftrag auf der echten Karte erfüllen? Gezählt wird der Bestand, nicht die Absicht. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Kreatur, Regent, Region } from '../src/data/schema.js';
import { lage, werteZiel, type Taten } from '../src/spiel/auftraege.js';
import { auftragstiereAus, brauchtBruecke, brueckeAktiv, brueckentier, giltAuftrag, mitAufnahmen, wirdGereinigt } from '../src/spiel/aufnahmebruecke.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { entpackeWelt } from '../src/world/osm.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/') });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');
const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const alle = <T>(ordner: string, schema: { parse: (x: unknown) => T }) =>
  readdirSync('content/' + ordner).filter(n => n.endsWith('.json')).sort().map(n => schema.parse(lies(`content/${ordner}/${n}`)));
const auftraege = alle('auftraege', Auftrag), kreaturen = alle('creatures', Kreatur), regenten = alle('regenten', Regent);

const bestand = Object.fromEntries(['oental', 'fahlmoos'].map(id => {
  const region = Region.parse(lies(`content/regions/${id}.json`));
  const welt = entpackeWelt(lies(`public/world/${id}.json`).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), r = welt.aufloesung - 1;
  const tiere = verteileKreaturen(welt, kreaturen.filter(k => region.kreaturen.includes(k.id)),
    (i, j) => [(j / r - .5) * feld.breiteMeter, (i / r - .5) * feld.tiefeMeter],
    (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter);
  const befall = regenten.find(x => x.id === region.regent)!.befall;
  return [id, { tiere, krank: tiere.filter(v => wildZustand(v.id, befall, false) === 'befallen') }];
}));

/** Begleittiere der Wegelager. Sie stehen in `main.tsx` und kommen mit der Rast zurück. */
const lager = readFileSync('src/main.tsx', 'utf8').match(/const WEGELAGER[\s\S]*?\n\];/)![0];
const lagertiere = (kreatur: string) => [...lager.matchAll(/aufstellung: \[([^\]]*)\]/g)]
  .flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => KREATUR_DER_ART[x[1]])).filter(k => k === kreatur).length;

for (const a of auftraege) {
  const z = a.ziel;
  if (z.art !== 'besiege' && z.art !== 'reinige') continue;
  test(`${a.id}: ${z.anzahl} × ${z.kreatur} ${z.art} ist auf der Karte möglich`, t => {
    const wild = bestand[a.region][z.art === 'reinige' ? 'krank' : 'tiere'].filter(v => v.kreatur === z.kreatur).length;
    const n = wild + (a.region === 'oental' ? lagertiere(z.kreatur) : 0);
    t.diagnostic(`${n} vorhanden`);
    assert(n >= z.anzahl, `${n} vorhanden, ${z.anzahl} verlangt`);
  });
}

test('Jede Vorbedingung führt auf einen Auftrag derselben Region zurück, ohne Kreis', () => {
  const nach = new Map(auftraege.map(a => [a.id, a]));
  for (const a of auftraege) {
    const weg = new Set<string>();
    for (let b: Auftrag | undefined = a; b; b = b.vorher ? nach.get(b.vorher) : undefined) {
      assert(!weg.has(b.id), 'Kreis bei ' + b.id); weg.add(b.id);
      assert.equal(b.region, a.region);
      if (b.vorher) assert(nach.has(b.vorher), b.vorher);
    }
  }
});

test('Brücke A-39 (1): Vorgabe an (D808), zählt nur befallene Tiere ohne Echtzeitkampf', () => {
  assert(brueckeAktiv('') && !brueckeAktiv('?aufnahme=0'));
  assert(brauchtBruecke('firnhase') && brauchtBruecke('alpenmurmel'));
  assert(!brauchtBruecke('wurzelkeiler') && !brauchtBruecke('k7-wolf') && !brauchtBruecke('myzelmolch'));
  const auftrag = auftraege.find(a => a.id === 'die-zahl-am-morgen')!;
  assert.equal(brueckentier(auftrag.ziel), 'firnhase');
  const hasen = bestand.oental.krank.filter(v => v.kreatur === 'firnhase').slice(0, 2).map(v => v.id);
  const taten: Taten = { besiegt: [], gefangen: [...hasen, 'wurzelkeiler:1:1'], gereinigt: [], fragmente: [], regenten: [], geheilt: [] };
  const angenommen = { 'die-zahl-am-morgen': 'angenommen' } as const;
  assert.equal(lage(auftrag, angenommen, taten), 'angenommen');
  assert.equal(lage(auftrag, angenommen, mitAufnahmen(taten, id => hasen.includes(id))), 'erfuellt');
  assert.equal(werteZiel(auftrag.ziel, mitAufnahmen(taten, () => false)).ist, 0);
  assert.deepEqual(mitAufnahmen(taten, () => true).gereinigt, hasen);
});

for (const [id, begegnung] of [['ein-gelege-ohne-fahl', 'myzelmolch'], ['ein-schwieriger-nachbar', 'keiler'],
  ['eine-fuer-den-hof', 'runde'], ['die-zahl-am-morgen', 'runde']] as const) {
  test(`A-39 (1): ${id} ist in der Vorgabe erfüllbar`, () => {
    const a = auftraege.find(x => x.id === id)!, z = a.ziel;
    assert(z.art === 'reinige');
    const krank = bestand[a.region].krank.filter(v => v.kreatur === z.kreatur).slice(0, z.anzahl).map(v => v.id);
    assert.equal(krank.length, z.anzahl);
    // So wie main.tsx die Auftragstiere bestimmt: Nur Brückentiere kommen über den Auftrag in den Rundenkampf.
    const tiere = auftragstiereAus([a], { [id]: 'angenommen' }, brueckeAktiv(''));
    assert.equal(wildbegegnungsArt(z.kreatur, a.region, true, false, giltAuftrag(tiere, z.kreatur, true)), begegnung);
    // D881: Reinigen geht ohne Regentenvorbereitung; ein gesundes Tier stellt sich dafür nicht.
    assert.equal(wirdGereinigt(tiere, z.kreatur, true), begegnung === 'runde');
    assert.equal(giltAuftrag(tiere, z.kreatur, false), false);
    const leer: Taten = { besiegt: [], gefangen: [], gereinigt: [], fragmente: [], regenten: [], geheilt: [] };
    const taten = begegnung === 'runde' ? mitAufnahmen({ ...leer, gefangen: krank }, v => krank.includes(v)) : { ...leer, gereinigt: krank };
    const staende = { ...(a.vorher ? { [a.vorher]: 'abgeholt' as const } : {}), [id]: 'angenommen' as const };
    assert.equal(lage(a, staende, leer), 'angenommen');
    assert.equal(lage(a, staende, taten), 'erfuellt');
    assert.equal(lage(a, staende, { ...leer, gereinigt: krank }), 'erfuellt');
  });
}
