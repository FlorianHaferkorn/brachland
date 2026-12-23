/** D1100: Der Alltag im Dorf. Jeder Weg ist gangbar, jeder kommt an, und die Texte passen zur Uhrzeit. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Bewohner, Ort, Region } from '../src/data/schema.js';
import { aufenthalt, baueFahrplan, wegZwischen, type Punkt } from '../src/bewohner/tageslauf.js';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { beimGeber } from '../src/spiel/auftragspeilung.js';
import { masseAus } from '../src/spiel/reviere.js';
import { frei, ladeGehwelt } from '../tools/mess/wegsuche.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const [sued, west, nord, ost] = Region.parse(lies('content/regions/oental.json')).bbox;
const { breite, tiefe } = masseAus([sued, west, nord, ost]);
const meter = ([lat, lon]: Punkt): Punkt => [((lon - west) / (ost - west) - .5) * breite, ((nord - lat) / (nord - sued) - .5) * tiefe];
const alle = readdirSync('content/bewohner').filter(f => f.endsWith('.json')).map(f => Bewohner.parse(lies(`content/bewohner/${f}`)));
/** Die Magd prüft `bewohner.test.ts`; ihr Tag gehört zum Stück. */
const dorf = alle.filter(b => b.ablaeufe.length && b.id !== 'dorf-magd');
const ortVon = (id: string) => Ort.parse(lies(`content/orte/${id}.json`));
const wo = (b: Bewohner, anteil: number) => aufenthalt(b, baueFahrplan(b, b.ablaeufe.at(-1)!, meter), anteil * TAG_SEKUNDEN, meter);

test('Sieben Leute haben einen Tag, und niemand verschwindet darin', () => {
  assert.deepEqual(dorf.map(b => b.id), ['dorf-alte', 'dorf-bursche', 'dorf-foerster', 'dorf-schmied', 'dorf-wirt', 'hof-tremmel', 'steinbruch-wart']);
  for (const b of dorf) for (const a of b.ablaeufe) for (const k of a.bloecke) for (const s of k.stationen) {
    assert.notEqual(s.tut, 'drinnen', `${b.id}: Wer im Haus ist, gibt keinen Auftrag`);
    // Diese drei zeigen Eimer daneben. Nur der Wirt holt Wasser.
    if (b.id !== 'dorf-wirt') assert(!['sitzen', 'abstellen', 'schoepfen', 'waschen', 'schmecken'].includes(s.tut), `${b.id}: ${s.tut}`);
  }
});

test('Jeder Fußweg ist in der Welt frei, in beide Richtungen', async () => {
  const welt = await ladeGehwelt('oental'), versperrt: string[] = [];
  for (const b of dorf) for (const w of b.wege) for (const [von, nach] of [[w.von, w.nach], [w.nach, w.von]]) {
    const p = wegZwischen(b, von, nach, meter);
    for (let i = 1; i < p.length; i++) if (!frei(welt, p[i - 1], p[i])) versperrt.push(`${b.id} ${von}–${nach}, Stück ${i}`);
  }
  assert.deepEqual(versperrt, [], 'neu rechnen mit: npx tsx tools/bewohnerwege.ts <id>');
});

test('Kein Sprung über den ganzen Tag, auch nicht um Mitternacht, und alle Plätze kommen vor', () => {
  for (const b of dorf) {
    const f = baueFahrplan(b, b.ablaeufe.at(-1)!, meter), besucht = new Set<string>();
    let vor = aufenthalt(b, f, TAG_SEKUNDEN - 1, meter);
    for (let s = 0; s < TAG_SEKUNDEN; s++) {
      const h = aufenthalt(b, f, s, meter);
      assert(Math.hypot(h.x - vor.x, h.z - vor.z) < b.tempo.leer + .15, `${b.id} springt bei ${s} s`);
      if (h.tempo === 0) besucht.add(h.platz);
      vor = h;
    }
    const gebraucht = b.ablaeufe.at(-1)!.bloecke.flatMap(k => k.stationen.map(s => s.platz));
    assert.deepEqual([...besucht].sort(), [...new Set(gebraucht)].sort(), b.id);
  }
});

test('Niemand geht weiter als 90 m vom Ort auf der Karte weg', () => {
  for (const b of dorf) {
    const heim = meter(ortVon(b.ort).ort), f = baueFahrplan(b, b.ablaeufe.at(-1)!, meter);
    let weit = 0;
    for (let s = 0; s < TAG_SEKUNDEN; s += 5) { const h = aufenthalt(b, f, s, meter); weit = Math.max(weit, Math.hypot(h.x - heim[0], h.z - heim[1])); }
    assert(weit < 90, `${b.id}: ${Math.round(weit)} m`);
  }
});

test('Die Alte ist abends beim Wirt, tagsüber am Zaun, und der Wirt ist da, wenn er aufmacht', () => {
  const alte = dorf.find(b => b.id === 'dorf-alte')!, wirt = dorf.find(b => b.id === 'dorf-wirt')!;
  for (const t of [.82, .95, .1, .19]) {
    const a = wo(alte, t), w = meter(ortVon('dorf-wirt').ort), d = Math.hypot(a.x - w[0], a.z - w[1]);
    assert(d > 1.5 && d < 5, `${t}: ${d.toFixed(1)} m`);
  }
  for (const t of [.3, .5, .7]) { const a = wo(alte, t), h = meter(ortVon('dorf-alte').ort); assert(Math.hypot(a.x - h[0], a.z - h[1]) < 15); }
  // Sein Gespräch gilt ab 5:16 Uhr und spielt in der Stube. Vorher holt er Wasser für den Tee.
  for (let t = .22; t < 1; t += .02) assert.equal(wo(wirt, t).platz, 'tuer', t.toFixed(2));
  assert.equal(wo(wirt, .125).platz, 'bach');
});

test('Der Wart geht zweimal seine Runde und macht dazwischen Brotzeit', () => {
  const b = dorf.find(x => x.id === 'steinbruch-wart')!;
  for (const t of [.44, .49]) assert.equal(wo(b, t).platz, 'huette');
  const bruch = (von: number, bis: number) => { for (let t = von; t < bis; t += .002) if (wo(b, t).platz === 'bruch') return true; return false; };
  assert(bruch(.22, .38) && !bruch(.42, .5) && bruch(.5, .72));
});

test('„Abholen“ zeigt auf den Geber, wo er gerade ist', () => {
  const gaenge = new Map([['dorf-magd', { jetzt: () => ({ x: -62, z: 21 }) }]]);
  const ziel = { x: 597, z: -566, name: 'Abholen · Die Magd', geber: 'dorf-magd' };
  assert.deepEqual(beimGeber(ziel, gaenge, 0), { ...ziel, x: -62, z: 21 });
  assert.deepEqual(beimGeber({ ...ziel, geber: 'dorf-alte' }, gaenge, 0), { ...ziel, geber: 'dorf-alte' });
  assert.deepEqual(beimGeber({ ...ziel, geber: undefined }, gaenge, 0), { ...ziel, geber: undefined });
});
