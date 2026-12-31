/**
 * D1802: Verbaut sich jemand mit der Regel „nur erlösen“ den Weg? Dieselben Läufe wie `durchspielen.test.ts`, mit
 * `?erloesen=1`: Regenten enden im Kampf, Tiere der Stufe 3 zählen für keine Rettung.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?erloesen=1') });
const { AUFTRAEGE, LAGER, ladeBestand, REGIONEN, spieleDurch, WESEN } = await import('../tools/durchspielen.js');
const { nurErloesbar } = await import('../src/spiel/erloesung.js');
const { wildZustand } = await import('../src/spiel/heilung.js');
const { vorkommenSaatId } = await import('../src/world/vorkommen-id.js');
const { REGENTEN, KREATUREN, REGIONEN: KARTEN } = await (await import('../tools/spielwelt.js')).ladeSpielinhalte();

const bestand = await ladeBestand(), LAEUFE = 12;
const OHNE_MOLCHE = ['ein-gelege-ohne-fahl', 'was-unter-dem-torf-bruetet', 'wenn-die-brutwaerme-nachlaesst', 'wer-zurueckkommt'];
const krank = (region: string) => bestand[region].filter(t =>
  wildZustand(vorkommenSaatId(t.id), REGENTEN.get(KARTEN.get(region)!.regent)!.befall, false) === 'befallen');
const erloesbar = (t: { id: string; kreatur: string; mutation?: number }) =>
  nurErloesbar({ id: t.id, mutation: t.mutation!, ursprung: KREATUREN.get(t.kreatur)!.ursprung }, true);

for (const a of AUFTRAEGE) {
  const z = a.ziel;
  if (z.art !== 'reinige') continue;
  test(`${a.id}: ${z.anzahl} × ${z.kreatur} sind noch zu retten`, t => {
    const alle = krank(a.region).filter(v => v.kreatur === z.kreatur), rettbar = alle.filter(v => !erloesbar(v)).length;
    const lager = a.region === 'oental' ? LAGER.flatMap(l => l.tiere).filter(k => k === z.kreatur).length : 0;
    t.diagnostic(`${rettbar} von ${alle.length} befallenen rettbar, ${lager} an Lagern`);
    assert(rettbar + lager >= z.anzahl);
  });
}

test('Es gibt in den Karten Tiere der Stufe 3, sonst prüfte dieser Lauf nichts', t => {
  for (const region of REGIONEN) {
    const alle = krank(region), n = alle.filter(erloesbar).length;
    t.diagnostic(`${region}: ${n} von ${alle.length} befallenen nur zu erlösen`);
  }
  assert(REGIONEN.some(r => krank(r).some(erloesbar)));
});

const enden = new Set<string>();
for (const wesen of WESEN) {
  test(`${wesen.name}: ${LAEUFE} Läufe ohne Sackgasse, mit offenem Ende und haltbarem Spielstand`, () => {
    let erloeste = 0;
    for (let saat = 1; saat <= LAEUFE; saat++) {
      const lauf = spieleDurch(bestand, wesen, saat);
      assert.deepEqual(lauf.offen.map(o => o.split(' ')[0]), wesen.name === 'jagt alles' ? OHNE_MOLCHE : [], `Saat ${saat}`);
      assert.deepEqual([lauf.wartet, lauf.speicherfehler], [{}, []], `Saat ${saat}`);
      assert(lauf.enden.size > 0, `Saat ${saat}: kein Ende`);
      lauf.enden.forEach(e => enden.add(e));
      // Kein Regent wird ohne Kampf fertig, und jeder ist als erlöst gebucht.
      for (const r of lauf.stand.regenten) assert(lauf.stand.besiegt.includes('regent:' + r) && lauf.stand.erloest!.includes('regent:' + r), r);
      const tiere = lauf.stand.erloest!.filter(i => !i.startsWith('regent:'));
      assert(tiere.every(i => !lauf.stand.gereinigt.includes(i) && !lauf.stand.besiegt.includes(i)));
      erloeste += tiere.length;
    }
    if (wesen.name === 'reinigt alles') assert(erloeste > 0, 'kein Tier erlöst');
  });
}

test('Alle drei Enden bleiben erspielbar', () => assert.deepEqual([...enden].sort(), ['uebernehmen', 'vollenden', 'zurueckdrehen']));
