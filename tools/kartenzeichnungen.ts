/**
 * BRACHLAND — Der alte Almweg für die Flurkarte (D916)
 *
 *   npx tsx tools/kartenzeichnungen.ts [--schreiben]
 *
 * Kürzester Weg auf dem Wegenetz von Brannburg zum Oberstollen, ab dem Ende des Asphalts. Das Kreuz sitzt am Lawinenstrich:
 * Das ist die Stelle, an der der Hang neben dem Weg am steilsten ist (über 50 m gemessen; Lawinen gehen bei 30 bis 45° ab).
 * Schreibt `content/kartenzeichnungen.json`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ladeSpielwelt } from './spielwelt.js';

type P = [number, number];
const { welt, feld, nachWelt } = await ladeSpielwelt('oental');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8'));
const start = region.enklave.ort as P, ziel = JSON.parse(readFileSync('content/fragmente/oberstollen.json', 'utf8')).ort as P;
const abstand = (a: P, b: P) => { const [x, z] = nachWelt(a), [u, v] = nachWelt(b); return Math.hypot(x - u, z - v); };

interface Knoten { ort: P; nachbarn: Map<string, { m: number; asphalt: boolean }> }
const netz = new Map<string, Knoten>(), name = (p: readonly number[]) => p.map(v => v.toFixed(6)).join();
for (const w of welt.wege) w.punkte.forEach((p, i) => {
  const k = name(p), hier = netz.get(k) ?? { ort: p as P, nachbarn: new Map() };
  netz.set(k, hier);
  if (!i) return;
  const v = name(w.punkte[i - 1]), dort = netz.get(v)!, kante = { m: abstand(dort.ort, hier.ort), asphalt: (w as { quelle?: { oberflaeche?: string } }).quelle?.oberflaeche === 'asphalt' };
  hier.nachbarn.set(v, kante); dort.nachbarn.set(k, kante);
});
const naechster = (p: P) => [...netz].reduce((a, b) => (abstand(b[1].ort, p) < abstand(a[1].ort, p) ? b : a))[0];
const von = naechster(start), nach = naechster(ziel);
const weit = new Map([[von, 0]]), vor = new Map<string, string>(), offen = new Set([von]);
while (offen.size) {
  const k = [...offen].reduce((a, b) => (weit.get(b)! < weit.get(a)! ? b : a));
  offen.delete(k);
  if (k === nach) break;
  for (const [n, { m }] of netz.get(k)!.nachbarn) if (weit.get(k)! + m < (weit.get(n) ?? Infinity)) { weit.set(n, weit.get(k)! + m); vor.set(n, k); offen.add(n); }
}
const kette: string[] = [];
for (let k: string | undefined = nach; k; k = vor.get(k)) kette.unshift(k);
if (kette[0] !== von) throw Error('Kein Weg zum Oberstollen');
const letzterAsphalt = kette.findLastIndex((k, i) => i > 0 && netz.get(kette[i - 1])!.nachbarn.get(k)!.asphalt);
const punkte = kette.slice(Math.max(0, letzterAsphalt)).map(k => netz.get(k)!.ort);

const neigung = ([x, z]: P) => Math.atan(Math.hypot(feld.hoehe(x + 25, z) - feld.hoehe(x - 25, z), feld.hoehe(x, z + 25) - feld.hoehe(x, z - 25)) / 50) * 180 / Math.PI;
const kreuz = punkte.reduce((a, b) => (neigung(nachWelt(b) as P) > neigung(nachWelt(a) as P) ? b : a));
const laenge = punkte.reduce((n, p, i) => n + (i ? abstand(punkte[i - 1], p) : 0), 0);
console.log(`${punkte.length} Punkte, ${Math.round(laenge)} m, Endpunkt ${abstand(punkte.at(-1)!, ziel).toFixed(0)} m vom Oberstollen, Kreuz bei ${neigung(nachWelt(kreuz) as P).toFixed(0)}° Hang`);
if (process.argv.includes('--schreiben')) {
  const rund = (p: P) => `[${p.map(v => Number(v.toFixed(6))).join(', ')}]`;
  writeFileSync('content/kartenzeichnungen.json', `[
  {
    "gegenstand": "flurkarte-west",
    "region": "oental",
    "legende": "alter Almweg",
    "kreuz": ${rund(kreuz)},
    "linie": [
${punkte.map(p => `      ${rund(p)}`).join(',\n')}
    ]
  }
]
`);
}
