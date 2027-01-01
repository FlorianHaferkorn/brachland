/**
 * D1803: Kein Weg im Œntal braucht den Gleiter. Vom Spielstart zu Fuß zu jedem Geber, jedem Fundstück eines Auftrags, zum
 * Flussvater, zum Grathorn am Quelltopf und zum Übergang ins Fahlmoos. Die Suche schwimmt nicht, klettert nicht und fällt
 * nicht (`tools/mess/wegsuche.ts`). Das Fahlmoos dauert dafür zu lange und ist einmal gemessen (Ledger D1803).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { laenge, ladeGehwelt, sucheWeg } from '../tools/mess/wegsuche.js';

const welt = await ladeGehwelt('oental'); // setzt die Adresse, muss vor den Inhalten laden
const { AUFTRAEGE, FRAGMENTE, ORTE, REGENTEN, REGIONEN, nachMetern, regionsMasse } = await (await import('../tools/spielwelt.js')).ladeSpielinhalte();
const { ankunft } = await import('../src/spiel/region.js');
const { LOHN } = await import('../src/spiel/regentenlohn.js');
const { verhaerteterZu } = await import('../src/spiel/verhaertete.js');
const { default: strecke } = await import('../content/strecken/weg-nach-brannburg.json');

const region = REGIONEN.get('oental')!, { breite, tiefe } = regionsMasse(region.bbox);
const meter = (ort: readonly number[]) => nachMetern(ort as [number, number], region.bbox) as [number, number];
const ziele = new Map<string, [number, number]>();
for (const a of AUFTRAEGE.filter(x => x.region === region.id)) {
  ziele.set('Geber ' + a.geber, meter(ORTE.get(a.geber)!.ort));
  if (a.ziel.art === 'finde') ziele.set('Fundstück ' + a.ziel.fragment, meter(FRAGMENTE.get(a.ziel.fragment)!.ort));
}
ziele.set('Flussvater', meter(REGENTEN.get('flussvater')!.ort));
ziele.set('Quelltopf', meter(verhaerteterZu(LOHN.gleiter.von)!.ort));
ziele.set('Übergang ins Fahlmoos', ankunft(region, 'fahlmoos', breite, tiefe));

const start = meter(strecke.start.ort);
for (const [name, ziel] of ziele) {
  test(`${name}: zu Fuß vom Spielstart`, t => {
    const weg = sucheWeg(welt, start, ziel, 8);
    assert(weg.length > 1);
    t.diagnostic(Math.round(laenge(weg)) + ' m');
  });
}
