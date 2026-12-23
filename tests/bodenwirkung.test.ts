/**
 * BRACHLAND — Bodenwirkung (D579): Untergrund, Ereignisse und Bodenton renderfrei
 * (`src/spiel/untergrund.ts`, `src/spiel/bodenereignis.ts`, `src/ton/bodenton.ts` `planeBodenklang`).
 *
 * Geprüft: Daten passen zum Schema; jede Klasse hat Schritt-, Roll- und Landeband mit Dateien und Herkunft; die
 * Reihenfolge der Quellen (Wasser vor Haus vor Weg vor Biom, Nässe macht Schlamm); OSM-Oberfläche vor Wegart;
 * Zwischenspeicher je Zelle; **Physik** (D398) — Stärke wächst mit Tempo, Masse und Fallhöhe, eine Landung aus 1 m ist
 * stärker als ein Schritt im Gang; Schrittlänge steigt mit dem Tempo; der Melder zählt Schritte nach Strecke, schweigt,
 * solange die Fuss-IK meldet, erkennt Abbremsen und den Schalter; Ton lauter und tiefer mit Stärke, nie dieselbe Datei
 * zweimal; und an der echten Weltdatei Œntal: jeder Weg bekommt eine Klasse, eine Wohnstrasse ist Asphalt, und die
 * Abfrage ist billig genug für jeden Schritt.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Bodenwirkung, UNTERGRUND_KLASSEN } from '../src/data/schema.js';
import { baueUntergrund, wegKlasse, type Untergrundquellen } from '../src/spiel/untergrund.js';
import { BODENWIRKUNG, Bodenmelder, WARTESCHLANGE, schrittlaenge, setzeBodenwirkung, staerkeVon } from '../src/spiel/bodenereignis.js';
import { planeBodenklang } from '../src/ton/bodenton.js';
import { entpackeWelt } from '../src/world/osm.js';
import { MASSSTAB } from '../src/world/terrain.js';

const METER_JE_GRAD = 111_320; // wie world/terrain.ts

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}
const W = BODENWIRKUNG, U = W.untergrund;

// ---- Daten
const roh = JSON.parse(readFileSync('content/bodenwirkung.json', 'utf8'));
pruefe('Schema', Bodenwirkung.safeParse(roh).success);
const herkunft = readFileSync('assets/HERKUNFT.md', 'utf8');
for (const k of UNTERGRUND_KLASSEN) for (const e of ['schritt', 'rolle', 'landung']) {
  const b = W.ton.baender[`${k}-${e}`];
  pruefe(`Band ${k}-${e} vorhanden`, !!b);
  for (const f of b?.dateien ?? []) {
    pruefe(`${f} liegt`, existsSync(join('public', W.ordner, f)));
    pruefe(`${f} hat Herkunft`, herkunft.includes(f));
  }
}
pruefe('Signalfarbe (#cfe9f2) nirgends', !JSON.stringify(roh).toLowerCase().includes('#cfe9f2'));

// ---- Untergrund: eine kleine Welt in Metern (bbox so gewählt, dass 1° = 1000 m)
const bbox = [0, 0, 1, 1] as const;
const ll = (x: number, z: number): [number, number] => [1 - (z / 1000 + 0.5), x / 1000 + 0.5];
const welt: NonNullable<Untergrundquellen['welt']> = {
  bbox,
  wege: [
    { art: 'residential', breite: 5, punkte: [ll(-100, 0), ll(100, 0)], quelle: { oberflaeche: 'asphalt' } },
    { art: 'track', breite: 3.5, punkte: [ll(0, -100), ll(0, -20)] },
    { art: 'track', breite: 3.5, punkte: [ll(20, -100), ll(20, -20)], quelle: { oberflaeche: 'gravel' } },
    { art: 'path', breite: 1.6, punkte: [ll(-40, -100), ll(-40, -20)], quelle: { oberflaeche: 'paving_stones' } },
  ],
  gebaeude: [
    { punkte: [ll(50, 50), ll(56, 50), ll(56, 56), ll(50, 56)] },
    { punkte: [ll(70, 50), ll(76, 50), ll(76, 56), ll(70, 56)], hausnutzung: { zustand: 'ruine' } },
  ],
};
const q: Untergrundquellen = {
  biom: (x) => (x < -200 ? 'wald' : x > 200 ? 'moor' : x > 150 ? 'fels' : 'wiese'),
  wasserTiefe: (x, z) => (z > 300 ? 0.6 : z > 250 ? 0.1 : 0),
  nass: (_x, z) => (z > 200 && z <= 250 ? 0.8 : z > 150 && z <= 200 ? 0.4 : 0),
  welt, breiteMeter: 1000, tiefeMeter: 1000, aufbruch: false,
};
const ug = baueUntergrund(q, U);
const kl = (x: number, z: number) => ug.rechne(x, z).klasse;
pruefe('Wiese → Gras', kl(120, 120) === 'gras');
pruefe('Wald → Laub', kl(-300, 100) === 'laub');
pruefe('Moor → Schlamm', kl(300, 100) === 'schlamm');
pruefe('Fels → Stein', kl(180, 100) === 'stein');
pruefe('Wohnstrasse (surface=asphalt) → Asphalt', kl(30, 1) === 'asphalt', kl(30, 1));
pruefe('neben der Strasse wieder Gras', kl(30, 4) === 'gras');
pruefe('Feldweg ohne surface → nach Wegart (track → Erde) oder Grasnarbe', ['erde', 'gras'].includes(kl(1.5, -60)));
pruefe('Feldweg surface=gravel → Kies (Spur) oder Gras (Narbe)', ['kies', 'gras'].includes(kl(21.4, -60)));
pruefe('Pflasterweg → Stein', kl(-40, -60) === 'stein');
pruefe('Wegoberfläche geht vor Wegart', wegKlasse({ art: 'residential', quelle: { oberflaeche: 'gravel' } }, U) === 'kies'
  && wegKlasse({ art: 'residential' }, U) === 'asphalt' && wegKlasse({ art: 'unbekannt' }, U) === U.wegStandard);
pruefe('Haus ohne Nutzung → Hausboden (Holz)', kl(53, 53) === U.haus.ohne && ug.rechne(53, 53).herkunft === 'haus');
pruefe('Ruine → Schutt (Kies)', kl(73, 53) === U.haus.ruine);
pruefe('flaches Wasser', kl(0, 270) === 'wasser-flach');
pruefe('tiefes Wasser ab Watentiefe', kl(0, 320) === 'wasser-tief');
pruefe('Wasser geht vor Weg und Haus', ug.rechne(0, 320).herkunft === 'wasser');
pruefe('nasser Uferboden (0,8) → Schlamm', kl(120, 220) === 'schlamm');
pruefe('feuchter Boden (0,4) bleibt Gras, aber nass', kl(120, 180) === 'gras' && ug.rechne(120, 180).nass);
pruefe('trockene Wiese nicht nass', !ug.rechne(120, 120).nass);
pruefe('ohne Schneequelle kein Schnee', UNTERGRUND_KLASSEN.every(() => kl(0, 120) !== 'schnee'));
const mitSchnee = baueUntergrund({ ...q, schnee: () => 1 }, U);
pruefe('mit Schneedecke abseits der Wege Schnee', mitSchnee.rechne(120, 120).klasse === 'schnee' && mitSchnee.rechne(30, 1).klasse === 'asphalt');
// Aufbruch: irgendwo auf der Fahrbahn liegt das Schotterbett frei, aber nicht überall.
const mitAufbruch = baueUntergrund({ ...q, aufbruch: true }, U);
let kies = 0, asph = 0;
for (let x = -90; x < 90; x += 0.7) for (let z = -2.4; z <= 2.4; z += 0.6) {
  const k = mitAufbruch.rechne(x, z).klasse; if (k === 'kies') kies++; else if (k === 'asphalt') asph++;
}
pruefe('Aufbruch: Asphalt mit freiliegendem Schotter, beides vorhanden', kies > 0 && asph > kies, `${kies} Kies / ${asph} Asphalt`);
// Zwischenspeicher
const vor = ug.statistik();
ug.probe(30.1, 1.1); ug.probe(30.2, 1.2); ug.probe(30.3, 1.3);
const nach = ug.statistik();
pruefe('Zwischenspeicher: drei Abfragen in einer Zelle, eine Rechnung', nach.fehl - vor.fehl === 1 && nach.treffer - vor.treffer === 2);

// ---- Physik der Stärke (D398)
const s = W.staerke;
const gang = staerkeVon('schritt', 1.4, 70, s), lauf = staerkeVon('schritt', 4.2, 70, s), sprint = staerkeVon('schritt', 8.5, 70, s);
pruefe('Schritt: Gang um 1', Math.abs(gang - 1) < 0.05, gang.toFixed(2));
pruefe('Schritt: lauter mit Tempo', gang < lauf && lauf <= sprint);
pruefe('Schritt: schwerer ist stärker (√m)', Math.abs(staerkeVon('schritt', 1.4, 280, s) / gang - 2) < 0.05);
const l1 = staerkeVon('landung', 1, 70, s), l3 = staerkeVon('landung', 3, 70, s);
pruefe('Landung aus 1 m stärker als ein Schritt im Gang', l1 > gang * 1.5, `${l1.toFixed(2)} gegen ${gang.toFixed(2)}`);
pruefe('Landung wächst mit √h', l3 > l1 && Math.abs(Math.min(l3, s.max) / l1 - Math.min(Math.sqrt(3), s.max / l1)) < 0.01);
pruefe('Stärke in Grenzen', staerkeVon('landung', 50, 70, s) === s.max && staerkeVon('schritt', 0, 1, s) === s.min);
pruefe('Schrittlänge: Gang 0,72 m, Lauf 1,35 m, steigend', Math.abs(schrittlaenge(1.4) - 0.72) < 1e-9
  && Math.abs(schrittlaenge(4.2) - 1.35) < 1e-9 && schrittlaenge(2) > schrittlaenge(1.4) && schrittlaenge(20) === 2.1);

// ---- Melder
setzeBodenwirkung(true);
WARTESCHLANGE.length = 0;
const m = new Bodenmelder(70);
const dt = 1 / 60;
for (let i = 0; i < 600; i++) m.bewegung(i * 1.4 * dt, 0, 1.4, 0, true, dt); // 10 s Gang = 14 m
const schritte = WARTESCHLANGE.filter(e => e.art === 'schritt').length;
pruefe('Ohne IK: Schritte nach Strecke (14 m / 0,72 m ≈ 19)', schritte >= 18 && schritte <= 20, String(schritte));
pruefe('Ohne IK: Beine wechseln', WARTESCHLANGE[0].bein !== WARTESCHLANGE[1].bein);
WARTESCHLANGE.length = 0;
for (let i = 0; i < 120; i++) { m.bewegung(0, 0, 1.4, 0, true, dt); if (i % 25 === 0) m.aufsatz(0, 0, 0, i % 2); }
pruefe('Mit IK: nur IK-Aufsätze, keine doppelten aus der Strecke', WARTESCHLANGE.filter(e => e.art === 'schritt').length === 5,
  String(WARTESCHLANGE.length));
WARTESCHLANGE.length = 0;
for (let i = 0; i < 60; i++) m.bewegung(0, 0, 0, 0, false, dt);
pruefe('In der Luft keine Schritte', WARTESCHLANGE.length === 0);
const b = new Bodenmelder(70);
for (let i = 0; i < 30; i++) b.bewegung(0, 0, 8, 0, true, dt);
for (let i = 0; i < 20; i++) b.bewegung(0, 0, 8 - i * 0.45, 0, true, dt);
pruefe('Abbremsen aus dem Sprint erkannt (einmal)', WARTESCHLANGE.filter(e => e.art === 'bremsen').length === 1);
WARTESCHLANGE.length = 0;
m.landung(0, 0, 0.2, 0);
pruefe('Kleiner Hüpfer (< landungAb) ist keine Landung', WARTESCHLANGE.length === 0);
m.landung(0, 0, 2, 0); m.rolle(0, 0, 3, 0);
pruefe('Landung und Rolle gemeldet', WARTESCHLANGE.map(e => e.art).join() === 'landung,rolle');
WARTESCHLANGE.length = 0;
setzeBodenwirkung(false);
m.landung(0, 0, 2, 0);
pruefe('Schalter aus: nichts gemeldet', WARTESCHLANGE.length === 0);
setzeBodenwirkung(true);

// ---- Ton
const mitte = () => 0.5;
const leise = planeBodenklang('kies', { art: 'schritt', staerke: 1, masse: 70 }, mitte)!;
const laut = planeBodenklang('kies', { art: 'schritt', staerke: 2.5, masse: 70 }, mitte)!;
pruefe('Ton: Band nach Klasse und Ereignis', leise.band === 'kies-schritt' && planeBodenklang('wasser-tief', { art: 'landung', staerke: 2, masse: 70 }, mitte)!.band === 'wasser-tief-landung');
pruefe('Ton: Abbremsen nutzt das Schrittband', planeBodenklang('asphalt', { art: 'bremsen', staerke: 1, masse: 70 }, mitte)!.band === 'asphalt-schritt');
pruefe('Ton: stärker ist lauter und tiefer', laut.pegel > leise.pegel && laut.rate < leise.rate);
pruefe('Ton: schwerer ist tiefer', planeBodenklang('erde', { art: 'schritt', staerke: 1, masse: 400 }, mitte)!.rate
  < planeBodenklang('erde', { art: 'schritt', staerke: 1, masse: 70 }, mitte)!.rate);
pruefe('Ton: Pegel ≤ 1, Rate in Grenzen', [0.15, 1, 4].every(st => {
  const k = planeBodenklang('wasser-tief', { art: 'landung', staerke: st, masse: 70 }, Math.random)!;
  return k.pegel <= 1 && k.rate >= W.ton.rate.min && k.rate <= W.ton.rate.max;
}));
{
  const zuletzt: Record<string, number> = {};
  let wiederholt = false, vorher = '';
  for (let i = 0; i < 200; i++) {
    const k = planeBodenklang('gras', { art: 'schritt', staerke: 1, masse: 70 }, Math.random, zuletzt)!;
    if (k.datei === vorher) wiederholt = true; vorher = k.datei;
  }
  pruefe('Ton: nie zweimal dieselbe Datei hintereinander', !wiederholt);
}

// ---- Echte Welt: Œntal
const oental = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const [sued, west, nord, ost] = oental.bbox, mittelLat = (sued + nord) / 2;
const B = (ost - west) * METER_JE_GRAD * Math.cos(mittelLat * Math.PI / 180) / MASSSTAB.stauchung;
const T = (nord - sued) * METER_JE_GRAD / MASSSTAB.stauchung;
const n = oental.aufloesung;
const echt = baueUntergrund({
  biom: (x, z) => oental.biome[Math.max(0, Math.min(n - 1, Math.round((z / T + 0.5) * (n - 1))))][Math.max(0, Math.min(n - 1, Math.round((x / B + 0.5) * (n - 1))))],
  wasserTiefe: () => 0, welt: oental, breiteMeter: B, tiefeMeter: T, aufbruch: false,
}, U);
const zaehl = new Map<string, number>();
for (const w of oental.wege) { const k = wegKlasse(w, U); zaehl.set(k, (zaehl.get(k) ?? 0) + 1); }
pruefe('Œntal: jeder Weg hat eine Klasse', [...zaehl.values()].reduce((a, b2) => a + b2, 0) === oental.wege.length);
pruefe('Œntal: Asphalt, Kies und Erde kommen vor', (zaehl.get('asphalt') ?? 0) > 100 && (zaehl.get('kies') ?? 0) > 50 && (zaehl.get('erde') ?? 0) > 100,
  JSON.stringify(Object.fromEntries(zaehl)));
const strasse = oental.wege.find(w => w.art === 'residential' && w.quelle?.oberflaeche === 'asphalt' && w.punkte.length >= 2)!;
const xy = ([lat, lon]: readonly [number, number]) => [((lon - west) / (ost - west) - 0.5) * B, ((nord - lat) / (nord - sued) - 0.5) * T];
const [ax, az] = xy(strasse.punkte[0]), [bx, bz] = xy(strasse.punkte[1]);
const mitteStrasse = echt.rechne((ax + bx) / 2, (az + bz) / 2);
pruefe('Œntal: Mitte einer asphaltierten Wohnstrasse ist Asphalt (oder ein Haus, das auf ihr steht)',
  mitteStrasse.klasse === 'asphalt' || mitteStrasse.herkunft === 'haus', JSON.stringify(mitteStrasse));
// Kosten: ungespeicherte Rechnung und gespeicherte Abfrage
let zufall = 7;
const r = () => { zufall = (zufall * 16807) % 2147483647; return zufall / 2147483647; };
const N = 20000;
let t0 = performance.now();
for (let i = 0; i < N; i++) echt.rechne((r() - 0.5) * B, (r() - 0.5) * T);
const usRechne = (performance.now() - t0) * 1000 / N;
t0 = performance.now();
for (let i = 0; i < N; i++) echt.probe(12 + (i % 7) * 0.05, -40 + (i % 5) * 0.05);
const usProbe = (performance.now() - t0) * 1000 / N;
pruefe('Kosten: Rechnung unter 50 µs, gespeicherte Abfrage unter 5 µs', usRechne < 50 && usProbe < 5, `${usRechne.toFixed(1)} / ${usProbe.toFixed(2)} µs`);

console.log(`\nBodenwirkung — Œntal: ${echt.statistik().segmente} Wegsegmente; Abfrage ${usRechne.toFixed(1)} µs ungespeichert, ${usProbe.toFixed(2)} µs gespeichert; Stärke Gang/Lauf/Sprint ${gang.toFixed(2)}/${lauf.toFixed(2)}/${sprint.toFixed(2)}, Landung 1 m/3 m ${l1.toFixed(2)}/${l3.toFixed(2)}`);
console.log(`${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
