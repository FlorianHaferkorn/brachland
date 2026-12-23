/**
 * BRACHLAND — Waffen aus Teilmodellen (D596, A-72): `public/figuren/kampf/waffenteile.glb` gegen `content/waffenteile.json`.
 *
 * Gelesen wird nur das JSON der Datei (Knoten, Extras, POSITION-Grenzen × Knoten-TRS), ohne Meshopt zu entpacken — wie
 * `tests/waffenmodelle.test.ts`. Geprüft:
 *  - jeder Kopf und jeder Schaft der Axt hat ein Modell mit Normalen, UV und Herkunft in den Daten;
 *  - Masse je Teil ±2 % gegen die Daten, Kopfschwerpunkt ±1 cm gegen `schwerpunkt` (Physik D398: die Daten rechnen mit
 *    den Teilen, die man sieht);
 *  - jede Kombination Kopf × Schaft: die sichtbare Spitze (Geometrie) liegt um die Δ-Spitze des Baukastens vor der
 *    Referenz (±5 mm) — Baukasten §7, Länge ↔ Reichweite; die Extras stimmen mit der Geometrie (±2 mm);
 *  - die Referenz Spaltkopf + Stiel trifft die Axt aus `waffen.glb`: Masse ±0,5 %, Spitze und Ende ±1 mm, `griff_links`
 *    gleich, die rechte Hand (Ursprung) im Stiel;
 *  - jede Gestalt-Variante aus den Daten hat ihren Knoten an jedem Teil; der Probe-Schalter `?axtbau=` liest sich richtig;
 *  - Dreiecke je Teil im Budget, Karten im Format (D598: 2048² bzw. Maske 1024²; D596 1024²/512²).
 */
import { readFileSync } from 'node:fs';
import type { Waffenbaukasten } from '../src/data/schema.js';
import { baulage, gestaltKnoten, knotenName, liesTeilwahl, sollSpitze, stahlbild, type KopfExtras, type SchaftExtras } from '../src/kampf/teilbau.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

interface Knoten { name: string; mesh?: number; scale?: number[]; translation?: number[]; rotation?: number[]; extras?: Record<string, unknown> }
interface Datei {
  nodes: Knoten[]; meshes: { primitives: { attributes: Record<string, number>; indices?: number; material?: number }[] }[];
  accessors: { min: number[]; max: number[]; normalized?: boolean; componentType: number; count: number }[]; materials: { name: string }[];
}
const lies = (pfad: string): Datei => { const b = readFileSync(pfad); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
const TEILER: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5126: 1 };
function grenzen(g: Datei, k: Knoten) {
  const s = k.scale ?? [1, 1, 1], t = k.translation ?? [0, 0, 0];
  return g.meshes[k.mesh!].primitives.map(p => {
    const a = g.accessors[p.attributes.POSITION];
    const d = a.normalized ? TEILER[a.componentType] : 1;
    return { mat: g.materials[p.material ?? -1]?.name ?? '', lo: a.min.map((v, i) => v / d * s[i] + t[i]), hi: a.max.map((v, i) => v / d * s[i] + t[i]) };
  });
}

const K = JSON.parse(readFileSync('content/waffenteile.json', 'utf8')) as Waffenbaukasten;
const T = lies('public/figuren/kampf/waffenteile.glb');
const W = lies('public/figuren/kampf/waffen.glb');
const knoten = new Map(T.nodes.filter(k => k.mesh !== undefined).map(k => [k.name, k]));
const axt = K.familien.axt;

// ---- Teile: Modell, Masse, Schwerpunkt, Herkunft
const OBERGRENZE = { kopf: 2500, schaft: 2500, gestalt: 1500 };
for (const art of ['kopf', 'schaft'] as const) {
  for (const t of axt[art]) {
    const n = knotenName('axt', art, t.id), k = knoten.get(n);
    pruefe(`${n}: Modell vorhanden`, !!k);
    if (!k) continue;
    pruefe(`${n}: ohne Drehung`, !k.rotation || Math.abs(Math.abs(k.rotation[3]) - 1) < 1e-6);
    const prims = T.meshes[k.mesh!].primitives;
    pruefe(`${n}: Normalen und UV`, prims.every(p => p.attributes.NORMAL !== undefined && p.attributes.TEXCOORD_0 !== undefined));
    const dreiecke = prims.reduce((s, p) => s + (p.indices !== undefined ? T.accessors[p.indices].count / 3 : 0), 0);
    pruefe(`${n}: ${dreiecke} Dreiecke ≤ ${OBERGRENZE[art]}`, dreiecke <= OBERGRENZE[art]);
    const x = k.extras as { masse_kg?: number; schwerpunkt_m?: number; sitz_m?: number };
    pruefe(`${n}: Masse ${x.masse_kg} kg = Daten ${t.masse} kg ±2 %`, typeof x.masse_kg === 'number' && Math.abs(x.masse_kg / t.masse - 1) <= 0.02);
    if (art === 'kopf') {
      const vorSpitze = -((x.schwerpunkt_m ?? 9) + (x.sitz_m ?? 0));
      pruefe(`${n}: Schwerpunkt ${(vorSpitze * 100).toFixed(1)} cm vor der Schaftspitze = Daten ${(t.schwerpunkt * 100).toFixed(1)} cm ±1 cm`, Math.abs(vorSpitze - t.schwerpunkt) <= 0.01);
    }
    pruefe(`${n}: Herkunft in den Daten (ein Satz)`, typeof t.herkunft === 'string' && t.herkunft.length > 40);
  }
}

// ---- Kombinationen: Lage, Spitze ↔ Reichweite, Extras ↔ Geometrie
const yLo = (k: Knoten) => Math.min(...grenzen(T, k).map(p => p.lo[1]));
const yHi = (k: Knoten) => Math.max(...grenzen(T, k).map(p => p.hi[1]));
const axtW = W.nodes.find(k => k.name === 'Axt')!;
const refLo = Math.min(...grenzen(W, axtW).map(p => p.lo[1])), refHi = Math.max(...grenzen(W, axtW).map(p => p.hi[1]));
let kombis = 0;
for (const kopf of axt.kopf) for (const schaft of axt.schaft) {
  const kk = knoten.get(knotenName('axt', 'kopf', kopf.id)), ks = knoten.get(knotenName('axt', 'schaft', schaft.id));
  if (!kk || !ks) continue;
  kombis++;
  const lage = baulage(kk.extras as unknown as KopfExtras, ks.extras as unknown as SchaftExtras);
  const name = `${kopf.id} + ${schaft.id}`;
  // Geometrie: Kopf an seinem Ort; der Stiel, falls gesägt, endet an der Säge
  const stielOben = lage.saege ?? yLo(ks);
  const spitze = Math.min(lage.kopfY + yLo(kk), stielOben);
  const soll = sollSpitze(K, 'axt', { kopf: kopf.id, schaft: schaft.id }, refLo);
  pruefe(`${name}: Spitze ${spitze.toFixed(3)} = Referenz − Δ-Spitze ${soll.toFixed(3)} (±5 mm, Reichweite folgt der Länge)`, Math.abs(spitze - soll) <= 0.005);
  pruefe(`${name}: Spitze aus den Extras = Geometrie (±2 mm)`, Math.abs(lage.spitze - spitze) <= 0.002, `${lage.spitze.toFixed(4)} / ${spitze.toFixed(4)}`);
  pruefe(`${name}: Stiel endet im Auge (Oberkante ${stielOben.toFixed(4)} unter der Keiloberkante ${lage.kopfY.toFixed(4)})`, stielOben >= lage.kopfY - 0.0002 && stielOben <= lage.kopfY + 0.01);
  pruefe(`${name}: Ende ${yHi(ks).toFixed(3)} = Extras ${lage.ende}`, Math.abs(yHi(ks) - lage.ende) <= 0.002);
  pruefe(`${name}: Masse ${lage.masse.toFixed(3)} kg = Daten ${(kopf.masse + schaft.masse).toFixed(3)} ±2 %`, Math.abs(lage.masse / (kopf.masse + schaft.masse) - 1) <= 0.02);
  if (kopf.id === axt.referenz.kopf && schaft.id === axt.referenz.schaft) {
    const wx = axtW.extras as { masse_kg: number; griff_links: number };
    pruefe(`Referenz: Masse ${lage.masse.toFixed(3)} kg wie Axt in waffen.glb (${wx.masse_kg}) ±0,5 %`, Math.abs(lage.masse / wx.masse_kg - 1) <= 0.005);
    pruefe(`Referenz: Spitze ${spitze.toFixed(4)} wie Axt (${refLo.toFixed(4)}) ±1 mm`, Math.abs(spitze - refLo) <= 0.001);
    pruefe(`Referenz: Ende ${yHi(ks).toFixed(4)} wie Axt (${refHi.toFixed(4)}) ±1 mm`, Math.abs(yHi(ks) - refHi) <= 0.001);
    pruefe(`Referenz: griff_links ${lage.griffLinks} wie Axt (${wx.griff_links})`, lage.griffLinks === wx.griff_links);
    const st = grenzen(T, ks)[0];
    pruefe('Referenz: rechte Hand (Ursprung) liegt im Stiel', st.lo[1] <= 0 && st.hi[1] >= 0 && st.lo[0] <= 0 && st.hi[0] >= 0);
    pruefe('Referenz: linke Hand liegt im Stiel, ≤ 3 cm vor dem Ende', lage.griffLinks <= st.hi[1] && st.hi[1] - lage.griffLinks <= 0.03);
  }
}
pruefe(`alle ${axt.kopf.length} × ${axt.schaft.length} Kombinationen gebaut`, kombis === axt.kopf.length * axt.schaft.length, String(kombis));

// ---- Gestalten: jede Variante an jedem Teil
for (const g of K.gestalten) {
  if (g.ort === 'zeug' || !g.varianten) continue;
  for (const v of g.varianten) {
    pruefe(`Gestalt ${g.id}/${v.id}: Herkunft`, v.herkunft.length > 30);
    const teile = g.ort === 'kopf' ? axt.kopf : axt.schaft;
    for (const t of teile) {
      const n = g.id === 'gravur' ? (v.id === 'kerbe' ? `Gestalt_axt_kerbe1_${t.id}` : `Gestalt_axt_${v.id}_${t.id}`)
        : `Gestalt_axt_${g.id === 'brennen' ? 'brand' : g.id}_${v.id}_${t.id}`;
      pruefe(`${n}: Knoten vorhanden`, knoten.has(n));
    }
  }
}
for (const t of axt.kopf) for (let i = 1; i <= 7; i++) pruefe(`Kerbe ${i} am ${t.id}`, knoten.has(`Gestalt_axt_kerbe${i}_${t.id}`));
// Wicklungen sitzen an der linken Hand (z 0,46…0,60), über dem Stiel
for (const s of axt.schaft) for (const v of ['leder', 'schnur', 'kabel']) {
  const k = knoten.get(`Gestalt_axt_wicklung_${v}_${s.id}`);
  if (!k) continue;
  pruefe(`Wicklung ${v} am ${s.id}: an der linken Hand (y 0,46…0,60)`, Math.abs(yLo(k) - 0.46) < 0.01 && Math.abs(yHi(k) - 0.60) < 0.01, `${yLo(k).toFixed(3)}…${yHi(k).toFixed(3)}`);
}

// ---- Schalter ?axtbau=
const w = liesTeilwahl(K, '?axtbau=bartaxt,lang,federstahl,hart&gestalt=kabel,kerben3,hofzeichen,spirale');
pruefe('?axtbau liest Kopf, Stiel, Material, Härtung', !!w && w.kopf === 'bartaxt' && w.schaft === 'lang' && w.material === 'federstahl' && w.haertung === 'hart' && w.fehler.length === 0, JSON.stringify(w));
pruefe('?gestalt liest Wicklung, Kerben, Zeichen, Brand', !!w && w.gestalt.wicklung === 'kabel' && w.gestalt.kerben === 3 && w.gestalt.hofzeichen && !w.gestalt.schmiedmarke && w.gestalt.brand === 'spirale');
const gk = w ? gestaltKnoten(w) : { schaft: [], kopf: [] };
pruefe('Gestaltknoten des Schalters gibt es alle', [...gk.schaft, ...gk.kopf].every(n => knoten.has(n)) && gk.kopf.length === 4 && gk.schaft.length === 2, JSON.stringify(gk));
// D599: Ziernägel (Gestalt `beschlag`) und Meisterstück (nur Stoff, kein Knoten)
const wm = liesTeilwahl(K, '?axtbau=bartaxt,lang,federstahl,hart&gestalt=messing,meisterstueck,leder');
pruefe('?gestalt liest Ziernägel und Meisterstück', !!wm && wm.gestalt.beschlag === 'messing' && wm.gestalt.meister && wm.gestalt.wicklung === 'leder' && wm.fehler.length === 0, JSON.stringify(wm?.gestalt));
const gm = wm ? gestaltKnoten(wm) : { schaft: [], kopf: [] };
pruefe('Ziernägel als Knoten am Schaft, Meisterstück ohne Knoten', gm.schaft.includes('Gestalt_axt_beschlag_messing_lang') && gm.kopf.length === 0 && gm.schaft.every(n => knoten.has(n)), JSON.stringify(gm));
pruefe('ohne meisterstueck kein Meisterstück', !!w && !w.gestalt.meister);
const r = liesTeilwahl(K, '?axtbau=');
pruefe('?axtbau= leer → Referenz, Altstahl, zäh', !!r && r.kopf === 'spaltkopf' && r.schaft === 'mittel' && r.material === 'altstahl' && r.haertung === 'zaeh');
const f = liesTeilwahl(K, '?axtbau=keule,mittel,gold&gestalt=glitzer');
pruefe('Unbekanntes fällt auf die Referenz und steht in fehler', !!f && f.kopf === 'spaltkopf' && f.material === 'altstahl' && f.fehler.length === 3, JSON.stringify(f?.fehler));
pruefe('ohne ?axtbau kein Bau', liesTeilwahl(K, '?kampf=axtmann') === null);
// ---- Aussehen: jedes Material und jede Härtung hat Werte; Altstahl zeigt den Back unverändert
for (const m of K.material) pruefe(`Material ${m.id}: Aussehen mit Quelle`, !!m.aussehen && m.aussehen.quelle.length > 20);
for (const h of K.haertung) pruefe(`Härtung ${h.id}: Anlassfarbe mit Quelle`, !!h.anlass && h.anlass.quelle.length > 20);
// A-74 (2), Flo 06.12.2026: Anlauffarben nur bis Purpur — Blau bleibt die Signalfarbe des Befalls (Blau-Anteil ≤ 1,05 × Rot)
for (const h of K.haertung) if (h.anlass) pruefe(`Härtung ${h.id}: Anlassfarbe höchstens Purpur, kein Blau (${h.anlass.ton.join('/')})`, h.anlass.ton[2] <= 1.05 * h.anlass.ton[0]);
{
  const glsl = readFileSync('src/kampf/teilwaffe.ts', 'utf8');
  const farben = [...glsl.slice(glsl.indexOf('TEILSTOFF_FARBE = `'), glsl.indexOf('`;', glsl.indexOf('TEILSTOFF_FARBE = `'))).matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map(m => m.slice(1).map(Number));
  pruefe(`Stahlschicht: keine Farbe mit Blau über Rot (A-74 (2), ${farben.length} Farben)`, farben.length > 5 && farben.every(([r, , b]) => b <= 1.1 * r));
  // D597 R5 / A-74 (1): überholt = schwarz geschmiedet, Basis lin 0,03–0,06
  const schwarz = /tSchwarz = mix\(vec3\(([\d.]+), ([\d.]+), ([\d.]+)\), vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/.exec(glsl);
  pruefe('Stufe 3 schwarz geschmiedet: Grundfarbe lin 0,03–0,06 (R5)', !!schwarz && schwarz.slice(1).map(Number).every(v => v >= 0.03 && v <= 0.06));
}
const alt = stahlbild(K, 'altstahl', 'zaeh');
pruefe('Altstahl legt nichts über den Back', alt.ueberholt === 0 && alt.bunt === 0 && alt.naht === 0 && alt.haertling === 0);

// ---- Karten
function webpMass(pfad: string): [number, number] {
  const b = readFileSync(pfad);
  const a = b.toString('ascii', 12, 16);
  if (a === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (a === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (a === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  return [0, 0];
}
for (const [karte, px] of [['farbe', 2048], ['normal', 2048], ['orm', 2048], ['maske', 1024]] as const) {   // D598: 2048² (R13)
  const [b, h] = webpMass(`public/material/waffenteile-axt-${karte}.webp`);
  pruefe(`waffenteile-axt-${karte}.webp ${px}² (${b}×${h})`, b === px && h === px);
}

// Die Laufzeit unterscheidet die Stoffe am Namen — das Packen darf sie nicht zusammenlegen (dedup, D596).
for (const n of ['Teilstoff', 'Kohle', 'Kerbe']) pruefe(`Material '${n}' steht einzeln in der Datei`, T.materials.filter(m => m.name === n).length === 1);
for (const [name, k] of knoten) if (name.startsWith('Teil_')) pruefe(`${name}: ein Primitiv, Material Teilstoff`, grenzen(T, k).length === 1 && grenzen(T, k)[0].mat === 'Teilstoff');

console.log(`\nTeilbau (D596) — ${knoten.size} Knoten, ${kombis} Kombinationen`);
console.log(`${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
