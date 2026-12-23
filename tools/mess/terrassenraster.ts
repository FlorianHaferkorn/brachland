/**
 * D862. Raster der Gehwelt um einen Ausschnitt als JSON — Grundlage für die Wege der Bewohner.
 *
 *   m1-sperre.sh node --import tsx tools/mess/terrassenraster.ts oental 500 -760 800 -520 .cache/bewohner/raster.json
 *
 * Je Meter: Bodenhöhe, Wassertiefe, Schub der Kollision, Weg ja/nein. Dazu Bäche und Grundrisse im Ausschnitt.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ladeGehwelt } from './wegsuche.js';

const [region, x0, z0, x1, z1, aus] = process.argv.slice(2);
const w = await ladeGehwelt(region);
const { entpackeWelt } = await import('../../src/world/osm.js');
const welt = entpackeWelt(JSON.parse(readFileSync(`public/world/${region}.json`, 'utf8')).welt);
const [sued, west, nord, ost] = welt.bbox;
const meter = ([lat, lon]: readonly number[]) => [
  ((lon - west) / (ost - west) - .5) * 2 * w.halbB, ((nord - lat) / (nord - sued) - .5) * 2 * w.halbT];
const drin = ([x, z]: number[]) => x > +x0 - 20 && x < +x1 + 20 && z > +z0 - 20 && z < +z1 + 20;
const h: number[][] = [], t: number[][] = [], s: number[][] = [], weg: number[][] = [];
for (let z = +z0; z <= +z1; z++) {
  const a: number[] = [], b: number[] = [], c: number[] = [], d: number[] = [];
  for (let x = +x0; x <= +x1; x++) {
    a.push(+w.hoehe([x, z]).toFixed(2)); b.push(+w.tiefe([x, z]).toFixed(2));
    c.push(+w.schub([x, z]).toFixed(2)); d.push(w.aufWeg([x, z]) ? 1 : 0);
  }
  h.push(a); t.push(b); s.push(c); weg.push(d);
}
const linien = Object.fromEntries(Object.entries(welt as unknown as Record<string, unknown>)
  .filter(([, v]) => Array.isArray(v) && (v as { punkte?: unknown }[])[0]?.punkte)
  .map(([k, v]) => [k, (v as { punkte: number[][]; art?: string }[])
    .map(g => ({ art: g.art, punkte: g.punkte.map(meter).map(p => p.map(n => +n.toFixed(1))) })).filter(g => g.punkte.some(drin))]));
writeFileSync(aus, JSON.stringify({ x0: +x0, z0: +z0, x1: +x1, z1: +z1, hoehe: h, tiefe: t, schub: s, weg, linien }));
console.log('fertig', h.length, 'x', h[0].length, Object.entries(linien).map(([k, v]) => k + ':' + v.length).join(' '));
