/** D1806. Wegetest, Haustest und Bodenhöhe am Haus rechnen weniger. Verglichen wird mit der langsamen Rechnung über alle Stücke. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BAUWERKE, TERRASSEN } from '../src/world/bauwerke.js';
import { dorfwiesenAnteil, hofflaeche, torwegrand, blockanteil } from '../src/world/dorfwiese.js';
import { abstandZumRing, baueWegabstand, baueWeltplanum, type Ring } from '../src/world/hausplanum.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt, fahrbahnbreite, type Weltdaten } from '../src/world/osm.js';
import { hausTest, mulberry, wegTest } from '../src/world/props.js';
import { baueWasserfeld } from '../src/world/wasserfeld.js';
import dorf from '../content/dorfheute.json';

const weich = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const genau = (x: number, z: number, [ax, az]: readonly number[], [bx, bz]: readonly number[]) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const lade = (region: string) => entpackeWelt(JSON.parse(readFileSync(`public/world/${region}.json`, 'utf8')).welt);
const nachWelt = (w: Weltdaten, B: number, T: number) => ([lat, lon]: readonly number[]): [number, number] =>
  [((lon - w.bbox[1]) / (w.bbox[3] - w.bbox[1]) - .5) * B, ((w.bbox[2] - lat) / (w.bbox[2] - w.bbox[0]) - .5) * T];

for (const region of ['oental', 'fahlmoos', 'aschefeld']) test(`Wege, Häuser und Bodenhöhe in ${region} wie in der langsamen Rechnung`, () => {
  const welt = lade(region), feld = baueHoehenfeld(welt), B = feld.breiteMeter, T = feld.tiefeMeter, ort = nachWelt(welt, B, T), w = mulberry(1806);
  const wege = welt.wege.map(q => ({ q, halb: fahrbahnbreite(q) / 2 + .6, p: q.punkte.map(ort) })), ringe = welt.gebaeude.map(g => g.punkte.map(ort));
  // Die Hälfte der Feldwege gilt als lose Spur, so kommen beide Zweige des Feldrains vor.
  const lose = new Set(welt.wege.filter((q, i) => q.art === 'track' && i % 2)), breite = (q: Weltdaten['wege'][number]) => fahrbahnbreite(q);
  const test = wegTest(welt, feld, false, undefined, undefined, true, undefined, q => lose.has(q)), amHaus = hausTest(welt, feld, 1.6), imHaus = hausTest(welt, feld);
  const punkte: [number, number][] = Array.from({ length: 150 }, () => [(w() - .5) * B, (w() - .5) * T]);
  for (let i = 0; i < 500; i++) { const p = wege[Math.floor(w() * wege.length)].p, [x, z] = p[Math.floor(w() * p.length)]; punkte.push([x + (w() - .5) * 14, z + (w() - .5) * 14]); }
  for (let i = 0; i < 500; i++) { const p = ringe[Math.floor(w() * ringe.length)], [x, z] = p[Math.floor(w() * p.length)]; punkte.push([x + (w() - .5) * 12, z + (w() - .5) * 12]); }
  let drauf = 0, rain = 0, geformt = 0, drin = 0;

  const wasser = baueWasserfeld(welt, B, T), natur = feld.hausplanum!.natur, grund = { hoehe: natur, breiteMeter: B, tiefeMeter: T, nass: feld.nass };
  const planum = baueWeltplanum(welt, grund, wasser, BAUWERKE, TERRASSEN), amWeg = baueWegabstand(wege.map(({ p, q }) => ({ punkte: p as Ring, halb: breite(q) / 2 })));
  const plaetze = welt.gebaeude.flatMap(g => planum.platz(g.punkte) ?? []);
  const kreise = [...BAUWERKE.flatMap(b => b.frei ? [{ x: b.frei.x, z: b.frei.z, r: Math.max(b.frei.props, b.frei.haeuser, b.boden?.radius ?? 0) }] : []), ...TERRASSEN.map(t => ({ x: t.x, z: t.z, r: t.rAussen }))];
  for (const k of kreise) for (let i = 0; i < 20; i++) { const a = w() * 6.283, r = k.r + w() * 7; punkte.push([k.x + Math.cos(a) * r, k.z + Math.sin(a) * r]); }

  for (const [x, z] of punkte) {
    let belegt = false, kante = 15, naechster = 2.5, gesperrt = false, osm: number | undefined, gefunden = false;
    for (const { q, halb, p } of wege) for (let k = 1; k < p.length; k++) {
      const d = genau(x, z, p[k - 1], p[k]); if (d < halb) belegt = true; kante = Math.min(kante, d - halb + .6);
      if (!lose.has(q)) { if (d < halb + .5) gesperrt = true; continue; }
      const rad = Math.min(.73, .52 * breite(q) / 2) + .32; if (d - rad < naechster) { naechster = d - rad; osm = q.quelle?.osmId; gefunden = true; }
    }
    const wo = `${region} bei ${x}, ${z}`, f = test.zumFeldrain!(x, z); if (belegt) drauf++;
    assert.equal(test(x, z), belegt, wo); assert.ok(Object.is(test.zurWegkante!(x, z), kante), wo);
    if (gesperrt || !gefunden) assert.equal(f, undefined, wo); else { rain++; assert.ok(Object.is(f!.rand, naechster) && f!.osmWeg === osm, wo); }

    const innen = ringe.some(r => abstandZumRing(x, z, r) === 0); if (innen) drin++;
    assert.equal(imHaus(x, z), innen, wo); assert.equal(amHaus(x, z), ringe.some(r => abstandZumRing(x, z, r) < 1.6), wo);

    // Die Formel aus D740, ungekürzt.
    let wirkung = 0, summe = 0, gewicht = 0, form = 1;
    for (const p of plaetze) { const d = abstandZumRing(x, z, p.ring); if (d >= p.weite) continue; const v = 1 - weich((d - 2.2) / (p.weite - 2.2)), g = v / (.02 + d * d); wirkung = Math.max(wirkung, v); summe += p.y * g; gewicht += g; }
    for (const k of kreise) form = Math.min(form, weich((Math.hypot(x - k.x, z - k.z) - k.r) / 6));
    const q = wasser.querAn(x, z, 5); if (q) form = Math.min(form, weich((q.abstand - q.halbe - 1.5) / 3.5));
    form = Math.min(form, 1 - weich(feld.nass(x, z) * 3), weich(amWeg(x, z) / 1.6));
    const h = natur(x, z), g = amWeg(x, z) * .75, soll = gewicht ? h + Math.max(-g, Math.min(g, (summe / gewicht - h) * wirkung * form)) : h; if (soll !== h) geformt++;
    assert.ok(Object.is(planum.hoehe(x, z), soll), `${wo}: ${planum.hoehe(x, z)} statt ${soll}`);
  }
  assert.ok(drauf > 100 && drin > 50 && geformt > 50 && (region === 'aschefeld' || rain > 5), `${region}: zu wenige Treffer, sonst prüft der Vergleich nichts (${drauf}, ${drin}, ${geformt}, ${rain})`);
});

test('Der Torweg zählt außerhalb seines Rahmens voll mit 1', () => {
  const { mitte: [mx, mz], radienM: [rx, rz], saumbreiteM } = dorf.muster.wiese; let wirkt = 0;
  for (let x = mx - rx - 1; x <= mx + rx + 1; x += .11) for (let z = mz - rz - 1; z <= mz + rz + 1; z += .13) {
    const hof = hofflaeche(x, z), t = Math.min(1, Math.max(0, torwegrand(x, z) / saumbreiteM)), soll = hof ? hof * (t * t * (3 - 2 * t)) : blockanteil(x, z);
    assert.ok(Object.is(dorfwiesenAnteil(x, z), soll), `bei ${x}, ${z}`); if (hof && t < 1) wirkt++;
  }
  assert.ok(wirkt > 1000);
});
