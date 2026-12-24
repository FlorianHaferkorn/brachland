/** D1204: Wer nach einem Halt zurückliegt, holt auf seinem Weg auf und nicht quer durch Häuser. An den echten Wegen aller Leute. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Nachlauf, type Ort } from '../src/bewohner/nachlauf.js';
import { baueFahrplan, type Punkt } from '../src/bewohner/tageslauf.js';
import { Bewohner, Region } from '../src/data/schema.js';
import { masseAus } from '../src/spiel/reviere.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const zurStrecke = (p: Ort, a: Punkt, b: Punkt) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a[0] - dx * t, p.z - a[1] - dz * t);
};
/** Der Plan geht mit `v` los, die Figur steht `halt` Sekunden lang nach `ab` Metern und holt dann mit dem 1,3-fachen auf. */
function laufe(punkte: readonly Punkt[], v: number, ab: number, halt: number) {
  const n = new Nachlauf(), hier: Ort = { x: punkte[0][0], z: punkte[0][1] }, dt = 1 / 60;
  const meter = [0]; for (let i = 1; i < punkte.length; i++) meter.push(meter[i - 1] + Math.hypot(punkte[i][0] - punkte[i - 1][0], punkte[i][1] - punkte[i - 1][1]));
  const bei = (w: number): Ort => { let i = 1; while (i < meter.length - 1 && meter[i] < w) i++; const t = Math.min(1, (w - meter[i - 1]) / (meter[i] - meter[i - 1] || 1));
    return { x: punkte[i - 1][0] + (punkte[i][0] - punkte[i - 1][0]) * t, z: punkte[i - 1][1] + (punkte[i][1] - punkte[i - 1][1]) * t }; };
  let neben = 0, schnell = 0, plan = bei(0);
  for (let t = 0; t < meter.at(-1)! / v + 60; t += dt) {
    plan = bei(Math.min(meter.at(-1)!, t * v)); n.merke(plan, hier);
    const steht = t > ab / v && t < ab / v + halt, weit = Math.hypot(plan.x - hier.x, plan.z - hier.z);
    if (!steht) schnell = Math.max(schnell, n.gehe(plan, hier, v * (weit > .6 ? 1.3 : 1) * dt).schritt / dt);
    neben = Math.max(neben, Math.min(...punkte.slice(1).map((p, i) => zurStrecke(hier, punkte[i], p))));
  }
  return { neben, schnell, rest: Math.hypot(plan.x - hier.x, plan.z - hier.z) };
}

test('Alle Leute bleiben nach einem Halt von 7 s auf ihrem Weg und kommen an', () => {
  let wege = 0;
  for (const f of readdirSync('content/bewohner').filter(f => f.endsWith('.json'))) {
    const b = Bewohner.parse(lies('content/bewohner/' + f)), [sued, west, nord, ost] = Region.parse(lies(`content/regions/${lies(`content/orte/${b.ort}.json`).region}.json`)).bbox;
    const { breite, tiefe } = masseAus([sued, west, nord, ost]);
    const m = ([la, lo]: Punkt): Punkt => [((lo - west) / (ost - west) - .5) * breite, ((nord - la) / (nord - sued) - .5) * tiefe];
    for (const a of b.ablaeufe) for (const x of baueFahrplan(b, a, m).abschnitte) {
      if (!x.strecke) continue;
      const lang = x.strecke.meter.at(-1)!, v = lang / (x.bis - x.von);
      for (const ab of [0, lang / 3, lang * 2 / 3]) {
        const e = laufe(x.strecke.punkte, v, ab, 7); wege++;
        assert(e.neben < .3, `${b.id} nach ${x.platz}: ${e.neben.toFixed(2)} m neben dem Weg`);
        assert(e.rest < .05 && e.schnell < v * 1.3 + 1e-6, `${b.id} nach ${x.platz}: ${JSON.stringify(e)}`);
      }
    }
  }
  assert(wege > 100);
});
test('Um eine Ecke geht er außen herum, in der Luftlinie wären es Meter daneben', () => {
  assert(laufe([[0, 0], [10, 0], [10, 20]], 1.2, 6, 9).neben < .3);
});
test('Kommt der Plan zurück, läuft er den Umweg nicht nach; springt der Plan, vergisst er die Spur', () => {
  const n = new Nachlauf(), hier = { x: 0, z: 0 };
  for (let x = 0; x <= 6; x += .1) n.merke({ x, z: 0 }, hier);
  for (let x = 6; x >= 2; x -= .1) n.merke({ x, z: 0 }, hier);
  const plan = { x: 2, z: 0 }; n.gehe(plan, hier, 2.6);
  assert(Math.abs(hier.x - 2) < .5, String(hier.x));
  const h = { x: 0, z: 0 }, k = new Nachlauf();
  for (let x = 0; x <= 6; x += .1) k.merke({ x, z: 0 }, h);
  k.merke({ x: 0, z: 9 }, h); k.gehe({ x: 0, z: 9 }, h, 1);
  assert.deepEqual([h.x, h.z], [0, 1]);
});
