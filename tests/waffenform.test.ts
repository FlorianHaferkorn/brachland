/**
 * BRACHLAND — Form und Stoff der Waffenmodelle (D595).
 *
 * D595 baut Schliff, Axtkopf, Wicklungen und Fasen als Geometrie und backt Farbe, Normale und Rauheit/Metall vom
 * Hochnetz auf das Spielnetz (`tools/waffenmodelle.py`, `tools/waffenstoffe.py`). Was dabei leise kaputtgehen kann,
 * hält dieser Test fest — nur aus dem JSON der Datei und den Kopfzeilen der Karten, ohne Meshopt zu entpacken:
 *  - jedes Modell trägt Normalen und UV (sonst greifen die Karten nicht, `src/kampf/waffenstoff.ts`; bis D595 warf das
 *    Packen das UV still weg, `tools/waffenmodelle_pack.mjs` `prune({ keepAttributes: true })`);
 *  - Dreiecke je Modell unter dem Budget (kein LOD: eine Waffe ist höchstens dreimal im Bild) und über dem Stand D575
 *    (die Wicklungen als Band, nicht als Hülse);
 *  - die drei Karten sind WebP in 1024² (die Datei hat sie nicht eingebettet);
 *  - Leder und Draht wiegen wie vor D595 (A-66 (3)): die Gesamtmasse aus den Knoten-Extras steht auf dem Stand D575.
 */
import { readFileSync } from 'node:fs';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

interface Prim { attributes: Record<string, number>; indices?: number; material?: number }
const buf = readFileSync('public/figuren/kampf/waffen.glb');
const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')) as {
  nodes: { name: string; mesh?: number; extras?: { masse_kg?: number } }[];
  meshes: { primitives: Prim[] }[]; accessors: { count: number }[]; images?: unknown[];
};

// Dreiecke je Modell: D575 (Stand vor D595) und Obergrenze D595. Die Saufeder ist am teuersten (zwei Lederwicklungen
// und ein Riemen als Band, vier Abbindungen); 4.500 sind für eine Hauptwaffe ohne LOD wenig (Figur ≈ 20.000).
const D575: Record<string, number> = {
  Hirschfaenger: 1496, Messer: 1776, Raeucherkanne: 480, Klinge: 1540, Klinge3: 1628, Axt: 1488, Axt3: 1436, Speer: 1308, Speer3: 1352,
};
const OBERGRENZE = 4500;
// Masse kg (Knoten-Extras), Stand D575 — D595 hält sie (Werkzeug bricht bei ±2 % ab; hier ±0,5 % gegen D575).
const MASSE_D575: Record<string, number> = {
  Hirschfaenger: 0.596, Messer: 1.404, Raeucherkanne: 0.805, Klinge: 1.220, Klinge3: 1.231, Axt: 2.113, Axt3: 2.121, Speer: 1.568, Speer3: 2.093,
};

const knoten = new Map(g.nodes.filter(k => k.mesh !== undefined).map(k => [k.name, k]));
for (const [name, alt] of Object.entries(D575)) {
  const k = knoten.get(name);
  pruefe(`${name}: Modell vorhanden`, !!k);
  if (!k) continue;
  const prims = g.meshes[k.mesh!].primitives;
  pruefe(`${name}: Normalen und UV in jeder Primitive`, prims.every(p => p.attributes.NORMAL !== undefined && p.attributes.TEXCOORD_0 !== undefined));
  const dreiecke = prims.reduce((s, p) => s + (p.indices !== undefined ? g.accessors[p.indices].count / 3 : 0), 0);
  pruefe(`${name}: ${dreiecke} Dreiecke ≤ ${OBERGRENZE}`, dreiecke <= OBERGRENZE, String(dreiecke));
  pruefe(`${name}: mehr Form als D575 (${alt} Dreiecke)`, dreiecke > alt, String(dreiecke));
  const kg = k.extras?.masse_kg;
  pruefe(`${name}: Masse ${kg} kg wie D575 (${MASSE_D575[name]} kg ±0,5 %)`, kg !== undefined && Math.abs(kg / MASSE_D575[name] - 1) <= 0.005);
}
pruefe('Karten nicht in der Datei eingebettet', !g.images?.length);

/** Breite und Höhe einer WebP-Datei (VP8, VP8L, VP8X) aus dem Kopf. */
function webpMass(pfad: string): [number, number] {
  const b = readFileSync(pfad);
  const art = b.toString('ascii', 12, 16);
  if (art === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (art === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (art === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  return [0, 0];
}
for (const karte of ['farbe', 'normal', 'orm']) {
  const [b, h] = webpMass(`public/material/waffen-${karte}.webp`);
  pruefe(`waffen-${karte}.webp 1024² (${b}×${h})`, b === 1024 && h === 1024);
}

console.log(`\nWaffenform (D595) — ${knoten.size} Modelle`);
console.log(`${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
