/**
 * D745: Schreibt die Standorte des alten Stauwehrwalds als Daten (`content/stauwehr-baeume.json`).
 * Die Weltbäume (D364) stehen damit an denselben Füßen, mit Rindenscan, Detailstufen und Wind.
 *
 *   npx tsx tools/wehrbaeume.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?ziel=stauwehr') });
const { pruefeWehr } = await import('./wehrwald.js');
const { baeume } = await pruefeWehr();
const { BAUWERKE } = await import('../src/world/bauwerke.js');
// Farnhorste: Knotenlage der alten Modelle; das GLB steht am Ursprung des Bauwerks, Y-oben.
const { x: x0, z: z0 } = BAUWERKE.find(b => b.name === 'stauwehr')!.ursprung;
const glb = readFileSync('public/bauten/stauwehr-gruen.glb');
const knoten = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')).nodes as { name?: string; translation?: number[] }[];
const horste = knoten.filter(k => /^Farn\d+$/.test(k.name ?? '')).map(k => `[${(x0 + k.translation![0]).toFixed(2)}, ${(z0 + k.translation![2]).toFixed(2)}]`);
/**
 * Die alten Kronen waren schmale Büschel, echte Altbäume brauchen Platz. Mit 9,5 m Mindestabstand
 * (gut 100 Bäume je Hektar, lichter Auwald) fällt Sonne bis auf die Krautschicht. Die höchsten Bäume bleiben stehen.
 */
const ABSTAND = 9.5;
const bleibt: typeof baeume = [], faellt: typeof baeume = [];
for (const b of [...baeume].sort((a, c) => c.holz - a.holz || a.x - c.x))
  (bleibt.some(c => Math.hypot(b.x - c.x, b.z - c.z) < ABSTAND) ? faellt : bleibt).push(b);
const zeile = (b: (typeof baeume)[number]) => `[${b.x.toFixed(2)}, ${b.z.toFixed(2)}, ${b.holz.toFixed(1)}]`;
const liste = (nadel: boolean) => bleibt.filter(b => b.nadel === nadel).sort((a, b) => a.x - b.x || a.z - b.z).map(zeile);
const nadel = liste(true), laub = liste(false);
writeFileSync('content/stauwehr-baeume.json',
  `{\n  "nadelbaum": [\n    ${nadel.join(',\n    ')}\n  ],\n  "laubbaum": [\n    ${laub.join(',\n    ')}\n  ],\n  "farnhorst": [\n    ${horste.join(',\n    ')}\n  ],\n  "gelichtet": [\n    ${faellt.map(zeile).join(',\n    ')}\n  ]\n}\n`);
console.log(`Nadelbäume ${nadel.length}, Laubbäume ${laub.length}, gelichtet ${faellt.length}, Farnhorste ${horste.length}`);
