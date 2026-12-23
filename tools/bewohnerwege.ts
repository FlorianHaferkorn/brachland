/**
 * Rechnet die Fußwege der Bewohner neu (D1100): Knicke zwischen zwei Plätzen, gesucht mit `mess/wegsuche.ts` auf den
 * Kollisionen, Höhen und Gewässern der Welt. Nach jedem Umbau an Häusern oder Gelände erneut laufen lassen, wenn
 * `tests/bewohner-alltag.test.ts` einen versperrten Weg meldet.
 *
 *   npx tsx tools/bewohnerwege.ts dorf-wirt steinbruch-wart
 *   npx tsx tools/bewohnerwege.ts --pruefen fahlmoos   (schreibt nichts, meldet versperrte Stücke als JSON)
 *
 * Je Aufruf eine Region. Schreibt `punkte` in `content/bewohner/<id>.json`. Plätze und Zeiten bleiben von Hand gesetzt.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { wegZwischen } from '../src/bewohner/tageslauf.js';
import { Bewohner, Region } from '../src/data/schema.js';
import { masseAus } from '../src/spiel/reviere.js';
import { frei, ladeGehwelt, laenge, sucheWeg } from './mess/wegsuche.js';

type Punkt = readonly [number, number];

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
/** Eine Region: Umrechnung und Weltprobe. Gesucht wird mit 30 cm Luft mehr an Mauern: Zwischen zwei Rasterpunkten prüft die Suche nicht. */
async function ladeRegion(id: string) {
  const [sued, west, nord, ost] = Region.parse(lies(`content/regions/${id}.json`)).bbox;
  const { breite, tiefe } = masseAus([sued, west, nord, ost]);
  const nachWelt = ([lat, lon]: Punkt): Punkt => [((lon - west) / (ost - west) - .5) * breite, ((nord - lat) / (nord - sued) - .5) * tiefe];
  const nachGrad = ([x, z]: Punkt): number[] => [nord - (z / tiefe + .5) * (nord - sued), west + (x / breite + .5) * (ost - west)].map(g => +g.toFixed(7));
  const welt = await ladeGehwelt(id);
  const luftig = { ...welt, schub: ([x, z]: Punkt) => Math.max(...[[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]].map(([a, b]) => welt.schub([x + a, z + b]))) };
  return { nachWelt, nachGrad, welt, luftig };
}
const regionVon = (id: string): string => lies(`content/orte/${lies(`content/bewohner/${id}.json`).ort}.json`).region;
const pruefen = process.argv[2] === '--pruefen';
const ids = pruefen ? readdirSync('content/bewohner').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
  .filter(id => id !== 'dorf-magd' && regionVon(id) === process.argv[3]) : process.argv.slice(2);
if (!ids.length) throw new Error('Kein Bewohner genannt oder keiner in dieser Region');
// Die Weltproben setzen beim Laden die Adresse: je Aufruf nur eine Region.
const region = regionVon(ids[0]);
if (ids.some(id => regionVon(id) !== region)) throw new Error('Je Aufruf nur Bewohner einer Region: ' + ids.map(id => `${id} (${regionVon(id)})`).join(', '));
const { nachWelt, nachGrad, welt, luftig } = await ladeRegion(region);
if (pruefen) {
  let gemessen = 0;
  const versperrt: string[] = [];
  for (const b of ids.map(id => Bewohner.parse(lies(`content/bewohner/${id}.json`)))) for (const w of b.wege) for (const [von, nach] of [[w.von, w.nach], [w.nach, w.von]]) {
    const p = wegZwischen(b, von, nach, nachWelt);
    for (let i = 1; i < p.length; i++, gemessen++) if (!frei(welt, p[i - 1], p[i])) versperrt.push(`${b.id} ${von}–${nach}, Stück ${i}`);
  }
  console.log(JSON.stringify({ gemessen, versperrt }));
}
for (const id of pruefen ? [] : ids) {
  const pfad = `content/bewohner/${id}.json`, roh = lies(pfad), b = Bewohner.parse(roh);
  for (const [i, w] of b.wege.entries()) {
    const von = nachWelt(b.plaetze[w.von].ort), nach = nachWelt(b.plaetze[w.nach].ort);
    // Die Suche endet in einer Zelle neben dem Ziel. Die gibt es als Knick nur, wenn der gerade Schritt nicht reicht.
    let punkte: Punkt[] = frei(welt, von, nach) ? [] : sucheWeg(luftig, von, nach, 1.5).slice(1);
    while (punkte.length && frei(welt, punkte.at(-2) ?? von, nach)) punkte = punkte.slice(0, -1);
    const ganz = [von, ...punkte, nach];
    for (let k = 1; k < ganz.length; k++) if (!frei(welt, ganz[k - 1], ganz[k])) throw new Error(`${id} ${w.von}–${w.nach}: Stück ${k} ist versperrt`);
    roh.wege[i].punkte = punkte.map(p => nachGrad(p));
    console.log(id, `${w.von}–${w.nach}`, Math.round(laenge([von, ...punkte, nach])) + ' m', punkte.length + ' Knicke');
  }
  writeFileSync(pfad, JSON.stringify(roh, null, 2) + '\n');
}
