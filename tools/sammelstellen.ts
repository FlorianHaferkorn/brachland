/**
 * BRACHLAND — Fundorte der Kräuter aus dem Gelände (D907)
 *
 *   npx tsx tools/sammelstellen.ts oental|fahlmoos [--schreiben]
 *
 * Sucht entlang der Wege (Pfad, Feldweg, Fußweg), wo ein Kraut wirklich wachsen würde: Fichtenspitzen am Waldrand neben
 * einer Fichte, Baldrian auf nassem Boden am Bach oder Graben, Schafgarbe auf trockener, flacher Wiese. Jede Stelle ist
 * vom Weg aus in gerader Linie zu Fuß zu erreichen: kein Haus, kein tiefes Wasser, keine steile Stufe dazwischen. Reihenfolge und Auswahl
 * hängen nur am Gelände, zwei Läufe geben dasselbe. Schreibt den Teil der Region in `content/sammelstellen.json`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ladeSpielwelt } from './spielwelt.js';

const [region, schreiben] = process.argv.slice(2);
if (region !== 'oental' && region !== 'fahlmoos') throw Error('Region oental oder fahlmoos angeben');
const PFAD = 'content/sammelstellen.json';
const daten = JSON.parse(readFileSync(PFAD, 'utf8'));
const w = await ladeSpielwelt(region);
const { propsWieSzene } = await import('../src/world/szenenprops.js');
const { baueTerrain } = await import('../src/world/terrain.js');
const { imPolygon } = await import('../src/world/osm.js');
const { welt, feld } = w;
const [sued, west, nord, ost] = welt.bbox;
type P = [number, number];
const meter = (punkte: readonly (readonly [number, number])[]) => punkte.map(q => w.nachWelt(q) as P);
const d = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const strecke = (p: P, a: P, b: P) => {
  const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0;
  return d(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
};

/** Zellenraster, damit die Suche nicht jede Strecke mit jedem Punkt vergleicht. */
const ZELLE = 25, schluessel = (x: number, z: number) => `${Math.floor(x / ZELLE)},${Math.floor(z / ZELLE)}`;
const wasser = new Map<string, [P, P][]>();
for (const l of welt.linien.map(x => meter(x.punkte))) for (let i = 1; i < l.length; i++) {
  const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.ceil(d(a, b) / 10)), zellen = new Set<string>();
  for (let k = 0; k <= n; k++) zellen.add(schluessel(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n));
  for (const s of zellen) wasser.set(s, [...wasser.get(s) ?? [], [a, b]]);
}
const umgebung = <T,>(m: Map<string, T[]>, [x, z]: P) => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => m.get(schluessel(x + i * ZELLE, z + j * ZELLE)) ?? []));
const zumBach = (p: P) => Math.min(Infinity, ...umgebung(wasser, p).map(([a, b]) => strecke(p, a, b)));
const nadeln = new Map<string, P[]>();
for (const p of propsWieSzene(welt, baueTerrain(welt), feld)) if (p.art === 'nadelbaum' && p.variante <= 4) { // 5 und 6 sind Tannen
  const o: P = [p.position[0], p.position[2]], s = schluessel(...o); nadeln.set(s, [...nadeln.get(s) ?? [], o]);
}
const haeuser = welt.gebaeude.map(g => { const punkte = meter(g.punkte); return { punkte, x: punkte[0][0], z: punkte[0][1] }; });
const nassTiefe = (p: P) => feld.wasserTiefe(p[0], p[1]);
const gefaelle = ([x, z]: P) => Math.hypot(feld.hoehe(x + 1, z) - feld.hoehe(x - 1, z), feld.hoehe(x, z + 1) - feld.hoehe(x, z - 1)) / 2;
/** Vom Weg in gerader Linie: halbe Meter, höchstens 35° Stufe, höchstens knöcheltief, durch kein Haus. */
const zuFuss = (a: P, b: P) => {
  const n = Math.ceil(d(a, b) / 0.5);
  if (haeuser.some(h => Math.abs(h.x - b[0]) < 80 && Math.abs(h.z - b[1]) < 80
    && (imPolygon(b, h.punkte) || h.punkte.some((q, i) => strecke(q, a, b) < 2 || strecke(b, q, h.punkte[(i + 1) % h.punkte.length]) < 4)))) return false;
  let vor = feld.hoehe(...a);
  for (let k = 1; k <= n; k++) {
    const p: P = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], h = feld.hoehe(...p);
    if (Math.abs(h - vor) > 0.35 || nassTiefe(p) > 0.15) return false;
    vor = h;
  }
  return true;
};
const passt: Record<string, (p: P) => boolean> = {
  fichtenspitzen: p => { const s = Math.min(Infinity, ...umgebung(nadeln, p).map(q => d(p, q))); return s > 1.2 && s < 2.2 && gefaelle(p) < 0.4; },
  baldrianwurzel: p => { const s = zumBach(p); return s > 1.5 && s < 6 && ['wiese', 'gebuesch', 'moor'].includes(feld.biom(...p)) && gefaelle(p) < 0.3; },
  schafgarbe: p => feld.biom(...p) === 'wiese' && zumBach(p) > 24 && gefaelle(p) < 0.2,
};
const kandidaten: Record<string, { p: P; weg: P }[]> = Object.fromEntries(Object.keys(passt).map(k => [k, []]));
const rand = 60;
for (const g of welt.wege) if (['path', 'track', 'footway'].includes(g.art)) for (let i = 1, punkte = meter(g.punkte); i < punkte.length; i++) {
  const [a, b] = [punkte[i - 1], punkte[i]], l = d(a, b); if (l < 1) continue;
  const quer: P = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  for (let s = 0; s < l; s += 12) for (const seite of [-1, 1]) for (const ab of [3, 5, 8]) {
    const weg: P = [a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l];
    const p: P = [weg[0] + quer[0] * seite * (g.breite / 2 + ab), weg[1] + quer[1] * seite * (g.breite / 2 + ab)];
    if (Math.abs(p[0]) > feld.breiteMeter / 2 - rand || Math.abs(p[1]) > feld.tiefeMeter / 2 - rand || nassTiefe(p) > 0.02) continue;
    for (const k in passt) if (passt[k](p)) kandidaten[k].push({ p, weg });
  }
}
/** Weit auseinander und nah an den Leuten: Die erste liegt der Zuflucht am nächsten, jede weitere dort, wo noch keine ist. */
const anzahl = daten.jeRegion as number;
const stellen = Object.entries(kandidaten).flatMap(([gegenstand, liste]) => {
  const gewaehlt: P[] = [];
  const naehe = (p: P) => Math.min(...w.bewohnt.map(q => d(p, q as P)));
  const reihe = liste.filter(k => { const n = naehe(k.p); return n > 25 && n < 700; });
  while (gewaehlt.length < anzahl) {
    let bester: P | null = null, wert = -Infinity;
    for (const k of reihe) {
      const v = gewaehlt.length ? Math.min(...gewaehlt.map(q => d(k.p, q))) : -naehe(k.p);
      if (v > wert && (!gewaehlt.length || v > daten.abstandM) && zuFuss(k.weg, k.p)) { wert = v; bester = k.p; }
    }
    if (!bester) break;
    gewaehlt.push(bester);
  }
  console.log(`${region} ${gegenstand}: ${liste.length} Kandidaten, ${reihe.length} nah genug, ${gewaehlt.length} gewählt`);
  return gewaehlt.map((p, i) => ({ id: `${region}-${gegenstand}-${i + 1}`, region, gegenstand,
    ort: [Number((nord - (p[1] / feld.tiefeMeter + 0.5) * (nord - sued)).toFixed(6)), Number((west + (p[0] / feld.breiteMeter + 0.5) * (ost - west)).toFixed(6))] }));
});
if (schreiben === '--schreiben') {
  daten.stellen = [...daten.stellen.filter((s: { region: string }) => s.region !== region), ...stellen].sort((a, b) => a.id < b.id ? -1 : 1);
  writeFileSync(PFAD, JSON.stringify(daten, null, 2).replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]') + '\n');
} else console.log(stellen);
