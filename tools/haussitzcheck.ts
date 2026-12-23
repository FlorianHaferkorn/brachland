/**
 * Maßstab und Geländesitz aller Häuser beider Regionen (G-153), an der gebauten Geometrie gemessen.
 *
 * `npx tsx tools/haussitzcheck.ts [oental|fahlmoos] [--liste] [--ohne]`
 * `--ausbau` misst den Hausausbau D759 mit (Türen zur Straße).
 * `--ohne` rechnet ohne Hausplanum (Stand D712), `--liste` nennt die schlechtesten Häuser mit Index und Ort.
 *
 * Gezählt wird je Gebäude mit mindestens einem Messpunkt über der Grenze:
 * - Tür verschüttet: Gelände in Türbreite, 12–72 cm davor, mehr als 25 cm über der Schwelle (Grenze aus D712).
 * - Tür schwebt: Gelände dort mehr als 45 cm unter der Schwelle (drei Stufen zu 15 cm).
 * - EG-Fenster verschüttet: Gelände 30 cm vor der Scheibe mehr als 25 cm über der Fensterunterkante.
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
(globalThis as { location?: unknown }).location = { search: '?weltlook=1' + (args.includes('--ohne') ? '&hausplanum=0' : '') + (args.includes('--ausbau') ? '&hausausbau=1' : '') };
const { entpackeWelt } = await import('../src/world/osm.js');
const { aufsatzboden, baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueGebaeude, HAUSSITZPROBE } = await import('../src/world/terrain.js');

const p = (w: number[], q: number) => [...w].sort((a, b) => a - b)[Math.min(w.length - 1, Math.floor(q * w.length))] ?? NaN;

export const GRENZE = { zu: .25, schwebt: .45, fenster: .25 };
for (const region of args.filter(a => !a.startsWith('--')).length ? args.filter(a => !a.startsWith('--')) : ['oental', 'fahlmoos']) {
  const welt = entpackeWelt(JSON.parse(readFileSync(`public/world/${region}.json`, 'utf8')).welt);
  const lod2 = JSON.parse(readFileSync(`public/world/${region}-lod2.json`, 'utf8')) as (typeof welt.gebaeude[number]['lod2'] | null)[];
  welt.gebaeude.forEach((g, i) => { if (lod2[i]) g.lod2 = lod2[i]!; });
  const start = performance.now();
  const feld = baueHoehenfeld(welt);
  const boden = aufsatzboden(feld);
  const index = new Map(welt.gebaeude.map((g, i) => [g.punkte, i]));
  HAUSSITZPROBE.liste = [];
  // In Paketen: Alle Häuser auf einmal halten über 300 MB Eckpunkte, die hier niemand braucht.
  let dreiecke = 0;
  const nur = args.find(a => a.startsWith('--kamera='))?.slice(9).split(',').map(i => welt.gebaeude[+i]) ?? welt.gebaeude;
  for (let i = 0; i < nur.length; i += 60) {
    const geo = baueGebaeude(welt, boden, nur.slice(i, i + 60), [], undefined, region === 'fahlmoos');
    dreiecke += (geo?.getAttribute('position').count ?? 0) / 3;
    geo?.dispose();
  }
  const dauer = performance.now() - start;
  const proben = HAUSSITZPROBE.liste;
  HAUSSITZPROBE.liste = null;
  const zu = new Map<number, number>(), schwebt = new Map<number, number>(), fenster = new Map<number, number>();
  const merke = (m: Map<number, number>, i: number, w: number) => m.set(i, Math.max(m.get(i) ?? -Infinity, w));
  let tueren = 0, scheiben = 0;
  const geschosse: number[] = [], traufen: number[] = [], niedrig: number[] = [];
  const auf = (q: typeof proben[number], u: number, v: number) => hoeheAufFlaeche(feld, q.x - q.nz * u + q.nx * v, q.z + q.nx * u + q.nz * v);
  for (const q of proben) {
    const i = index.get(q.haus.punkte) ?? -1;
    if (q.art === 'haus') {
      geschosse.push(q.geschoss!); traufen.push(q.traufe!);
      if (q.ebenen! > 1 && q.geschoss! < 2.4) niedrig.push(i);
    } else if (q.art === 'tuer') {
      tueren++;
      const h = [-q.halb, 0, q.halb].flatMap(u => [.12, .42, .72].map(v => auf(q, u, v)));
      merke(zu, i, Math.max(...h) - q.y); merke(schwebt, i, q.y - Math.min(...h));
    } else { scheiben++; merke(fenster, i, Math.max(auf(q, -q.halb, .3), auf(q, 0, .3), auf(q, q.halb, .3)) - q.y); }
  }
  const kamera = args.find(a => a.startsWith('--kamera='))?.slice(9).split(',').map(Number) ?? [];
  for (const i of kamera) for (const q of proben) if (q.art === 'tuer' && index.get(q.haus.punkte) === i) {
    // Schräg vor der Tür auf Augenhöhe, 11 m Abstand; Figur steht 3 m hinter der Kamera.
    const u = 5, v = 10, x = q.x - q.nz * u + q.nx * v, z = q.z + q.nx * u + q.nz * v, y = Math.max(auf(q, u, v) + 1.8, q.y + 1.4);
    const gx = x + (x - q.x) * .3, gz = z + (z - q.z) * .3;
    console.log(`KAMERA ${region}-${i}=${gx.toFixed(1)},${gz.toFixed(1)},0;${[x, y, z, q.x, q.y + 1.6, q.z].map(w => w.toFixed(2)).join(',')}`);
  }
  const zeile = (name: string, m: Map<number, number>, grenze: number) => {
    const w = [...m.values()], schlecht = [...m].filter(([, v]) => v > grenze).sort((a, b) => b[1] - a[1]);
    console.log(`  ${name.padEnd(24)} ${String(schlecht.length).padStart(5)} von ${w.length} Gebäuden über ${grenze * 100} cm · p95 ${p(w, .95).toFixed(2)} m · max ${Math.max(...w).toFixed(2)} m`);
    if (args.includes('--liste')) for (const [i, v] of schlecht.slice(0, 12)) {
      const q = proben.find(e => e.art === 'haus' && index.get(e.haus.punkte) === i);
      console.log(`      ${i} ${v.toFixed(2)} m bei ${q?.x.toFixed(0)},${q?.z.toFixed(0)} ${welt.gebaeude[i]?.art}`);
    }
  };
  console.log(`\n${region}: ${welt.gebaeude.length} Gebäude, ${tueren} Türen, ${scheiben} EG-Fenster · Bau ${(dauer / 1000).toFixed(1)} s · ${(dreiecke / 1000).toFixed(0)} Tsd. Dreiecke`);
  zeile('Tür verschüttet', zu, GRENZE.zu);
  zeile('Tür schwebt', schwebt, GRENZE.schwebt);
  zeile('EG-Fenster verschüttet', fenster, GRENZE.fenster);
  console.log(`  Geschosshöhe             p5 ${p(geschosse, .05).toFixed(2)} · Median ${p(geschosse, .5).toFixed(2)} · p95 ${p(geschosse, .95).toFixed(2)} · max ${Math.max(...geschosse).toFixed(2)} m · mehrgeschossig unter 2,40 m: ${niedrig.length}`);
  console.log(`  Traufe über EG-Boden     p5 ${p(traufen, .05).toFixed(2)} · Median ${p(traufen, .5).toFixed(2)} · p95 ${p(traufen, .95).toFixed(2)} · max ${Math.max(...traufen).toFixed(2)} m`);
}
