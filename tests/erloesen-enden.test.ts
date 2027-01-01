/**
 * D1802: Die Mönche zählen jeden Eingriff, auch das Erlösen. Darum darf „nur erlösen“ kein Ende verschieben: Jeder Stand
 * eines ganzen Spiels hat dieselben offenen Enden, als wären seine Erlösten gereinigt. Eigener Prozess mit `?erloesen=1`.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Spielstand } from '../src/spiel/spielstand.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?erloesen=1') });
const { ladeBestand } = await import('../tools/durchspielen.js');
const { SPIELWEISEN, spieleAlles } = await import('../tools/gesamtlauf.js');
const { bilanzMitRevieren, SPIELWEISEN: RECHNUNG, zaehlerStand } = await import('../src/spiel/oekonomie.js');
const { Enden, Oekonomie, ReinigenDaten, Region, Revierkarte } = await import('../src/data/schema.js');
const { endenImAschefeld, endenlage } = await import('../src/spiel/enden.js');
const { ERLOESEN } = await import('../src/spiel/erloesung.js');
const { baueRevierwelt, regelnAus, unberuehrtAnteilVon, zaehlerStufe } = await import('../src/spiel/reviere.js');
const { eingriffe } = await import('../src/spiel/wanderfiguren.js');

const lies = (p: string) => JSON.parse(readFileSync('content/' + p, 'utf8'));
const alle = (ordner: string) => readdirSync('content/' + ordner).filter(n => n.endsWith('.json')).map(n => lies(`${ordner}/${n}`));
const KARTEN = alle('reviere').map(r => Revierkarte.parse(r)), WELT = baueRevierwelt(KARTEN, alle('regions').map(r => Region.parse(r)));
const ENDEN = endenImAschefeld(Enden.parse(lies('enden.json')));
const REGEL = (lies('wanderfiguren/zaehler.json').stationen as { bis?: { art: string; anzahl: number; gewichte: { getoetet: number; gereinigt: number }; unberuehrtMindestens: number } }[])
  .map(s => s.bis).find(b => b?.art === 'misstraut')!;

/** Derselbe Stand, als hätte die Marke die Tiere gerettet. Regenten bleiben, wie sie sind. */
function alsGereinigt(s: Spielstand): Spielstand {
  const tiere = new Set((s.erloest ?? []).filter(id => !id.startsWith('regent:')));
  return { ...s, erloest: (s.erloest ?? []).filter(id => !tiere.has(id)), gereinigt: [...s.gereinigt, ...tiere],
    begegnungen: (s.begegnungen ?? []).map(b => (tiere.has(b.gegnerId) && b.art === 'umgangen' ? { ...b, art: 'gereinigt' as const } : b)) };
}
const lage = (s: Spielstand) => endenlage(ENDEN, s, region => unberuehrtAnteilVon(WELT, { ...s, region }))
  .map(l => [l.ende.id, l.offen, l.faeden.map(f => f.haelt)]);

const bestand = await ladeBestand();
for (const wesen of SPIELWEISEN) {
  test(`${wesen.name}: Zähler und Enden wie beim Reinigen, am Schluss und auf dem Weg dorthin`, t => {
    let erloeste = 0, offen = 0;
    for (let saat = 1; saat <= 6; saat++) {
      const ganz = spieleAlles(bestand, wesen, saat).stand;
      erloeste += (ganz.erloest ?? []).filter(id => !id.startsWith('regent:')).length;
      // Unterwegs: nur die ersten Begegnungen, damit auch Stände knapp an den Schwellen dabei sind.
      for (const n of [2, 5, 10, 20, 40, 80, 160, 320, Infinity]) {
        const da = new Set((ganz.begegnungen ?? []).slice(0, n).map(b => b.gegnerId));
        const nur = (ids: readonly string[] = []) => (n === Infinity ? [...ids] : ids.filter(id => da.has(id) || id.startsWith('regent:')));
        const s: Spielstand = { ...ganz, begegnungen: (ganz.begegnungen ?? []).slice(0, n), besiegt: nur(ganz.besiegt), gereinigt: nur(ganz.gereinigt), erloest: nur(ganz.erloest) };
        const g = alsGereinigt(s);
        assert.equal(eingriffe(s, REGEL.gewichte), eingriffe(g, REGEL.gewichte), `Saat ${saat}, ${n} Begegnungen`);
        for (const { region } of KARTEN) assert.equal(unberuehrtAnteilVon(WELT, { ...s, region }), unberuehrtAnteilVon(WELT, { ...g, region }), `${region}, Saat ${saat}, ${n}`);
        assert.deepEqual(lage(s), lage(g), `Saat ${saat}, ${n} Begegnungen`);
        offen += lage(s).filter(l => l[1]).length;
      }
    }
    t.diagnostic(`${erloeste} erlöste Tiere, ${offen} offene Enden in 54 Ständen`);
    assert(erloeste > 0 && offen > 0);
  });
}

test('Rechnung: Jede Spielweise steht beim Zähler wie ohne die Regel', t => {
  const o = Oekonomie.parse(lies('oekonomie.json')), rein = ReinigenDaten.parse(lies('reinigen.json'));
  const marke = { start: rein.fassung.start, jeRegent: rein.fassung.jeRegent, ladung: rein.ladung, ladungVerhaertet: rein.verhaertet.ladung };
  // Reihenfolge und Verhärtete wie in `tools/oekonomiesim.ts` und `reviere.test.ts`.
  const reviere = [...KARTEN.find(k => k.region === 'oental')!.reviere]
    .sort((x, y) => Math.hypot(...x.kern) - Math.hypot(...y.kern))
    .map(r => ({ id: r.id, bestand: Object.values(r.tiere).reduce((a, b) => a + b, 0), verhaertete: r.verborgeneOrte.length + (r.id === 'oental-uferweg' ? 2 : 0) }));
  assert.equal(ERLOESEN.zaehltFuerMoenche, 'gereinigt');
  const g = { ...REGEL.gewichte, erloest: REGEL.gewichte.gereinigt };
  for (const w of RECHNUNG) {
    const [ohne, mit] = [undefined, { anteil: 44 / 290, laeuterung: ERLOESEN.zaehltFuerLaeuterung, eingriff: true }].map(nurErloesen => {
      const b = bilanzMitRevieren(w, 'oental', o, marke, reviere, regelnAus(o), { nurErloesen }), stand = zaehlerStand(b, g);
      return { stand, stufe: zaehlerStufe(stand, b.unberuehrt / b.reviere, REGEL), unberuehrt: b.unberuehrt };
    });
    t.diagnostic(`${w.name}: ${ohne.stand} ${ohne.stufe}, mit der Regel ${mit.stand} ${mit.stufe}`);
    assert.deepEqual(mit, ohne, w.name);
    if (w.name === 'Heiler') assert.deepEqual([mit.stand, mit.stufe], [44.5, 'abgewandt']);
  }
});
