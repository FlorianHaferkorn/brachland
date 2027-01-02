/** D1859: Häuser wie gebaut. Ohne Schalter bleibt das Hausnetz gleich, mit Schalter trägt jedes Vordach und liegt der Spritzschutz vor der Wand. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { HausfussDaten } from '../src/data/schema.js';
import { ausAnteil, HAUSFUSS, planeHausfuss, steineImFeld } from '../src/world/hausfuss.js';
import { baueSockelkante, baueStufe, baueVordach, sicherePodest, vordachfolge, type Vordachart } from '../src/world/eingangsbau.js';
import { fuelleViereck, MASCHE, MASKE } from '../src/world/fussmaske.js';
import { rasenzugaenge, RASENRASTER } from '../src/world/dorfrasen.js';
import type { HausQuad } from '../src/world/hausbauteil.js';

assert.ok(HausfussDaten.safeParse(HAUSFUSS).success);
assert.equal(ausAnteil({ a: .5, b: .3 }, .49), 'a'); assert.equal(ausAnteil({ a: .5, b: .3 }, .7), 'b'); assert.equal(ausAnteil({ a: .5, b: .3 }, .9), undefined);

// Winkelhaus im Umlauf des Generators: Außennormale (dz, -dx).
const ring: [number, number][] = [[0, 0], [10, 0], [10, 5], [5, 5], [5, 9], [0, 9], [0, 0]], innen = (x: number, z: number) => x > 0 && z > 0 && ((x < 10 && z < 5) || (x < 5 && z < 9));
const hang = (x: number, z: number) => .04 * x - .03 * z, luecken = [undefined, undefined, undefined, [1, 2.4] as [number, number]];
const arten = new Set<string>(); let felder = 0;
for (let s = 0; s < 60; s++) for (const zeit of ['hof', 'nachkrieg', 'siebziger', 'neu'] as const) {
  const plan = planeHausfuss(ring, luecken, zeit, s % 3, (s + .5) / 60, hang, () => true);
  if (!plan) continue;
  arten.add(plan.art);
  assert.ok(HAUSFUSS.streifen.anteil[zeit][plan.art as never] !== undefined, `${plan.art} passt zur Bauzeit ${zeit}`);
  for (const f of plan.felder) {
    felder++;
    for (const q of [f.von, f.bis]) {
      assert.ok(Math.abs(q[0][1] - hang(q[0][0], q[0][2]) - HAUSFUSS.streifen.hubM) < 1e-9, 'das Bett folgt dem Gelände');
      for (const p of q.slice(1)) assert.ok(!innen(p[0], p[2]), 'kein Streifen im Haus, auch nicht in der einspringenden Ecke');
    }
    const m = [(f.von[1][0] + f.bis[1][0]) / 2, (f.von[1][2] + f.bis[1][2]) / 2];
    // Wand 3 läuft von (5,5) nach (5,9) und hat ihre Tür zwischen 1,0 und 2,4 m.
    assert.ok(!(m[0] > 5 && m[0] < 5.45 && m[1] > 6.02 && m[1] < 7.38), 'vor der Tür liegt nichts');
  }
  for (const q of plan.steine) {
    const det = new THREE.Vector3(...q.x).cross(new THREE.Vector3(...q.y)).dot(new THREE.Vector3(...q.z));
    assert.ok(Math.abs(det) > 1e-5 && !innen(q.ort[0], q.ort[2]));
    if (plan.art === 'kies') assert.ok(q.ort[1] - q.y[1] / 2 < hang(q.ort[0], q.ort[2]) - .08, 'der Randstein steckt im Boden');
  }
  assert.deepEqual(plan, planeHausfuss(ring, luecken, zeit, s % 3, (s + .5) / 60, hang, () => true), 'gleiche Saat, gleicher Streifen');
}
assert.deepEqual([...arten].sort(), ['kies', 'pflaster', 'platten']);
assert.equal(planeHausfuss(ring, [], 'neu', 0, .1, hang, () => false), undefined, 'vor Straße und Nachbarhaus entfällt der Streifen');
assert.ok(!planeHausfuss(ring, [], 'neu', 0, .1, (x, z) => z < 0 ? z * 2 : 0, () => true)?.felder.some(f => f.von[2][2] < -.1 && f.von[0][0] > .6 && f.von[0][0] < 9), 'an der Böschung hält kein Kies');
{
  const plan = planeHausfuss(ring, [], 'neu', 0, .1, hang, () => true)!; let n = 0;
  for (const f of plan.felder) steineImFeld(f, 'kies', (x, y, z, g) => { n++; assert.ok(Math.abs(y - hang(x, z)) < .05 && g[0] >= .02 && g[0] <= .06, 'Körnung 16/32 und etwas Überkorn, auf dem Bett'); });
  assert.ok(n > 1500, `${n} Steine`);
}

// Vordächer: Jeder Balken berührt einen anderen oder die Wand, und niemand stößt sich den Kopf.
const farbe = new THREE.Color(), stoff = { dach: farbe, holz: farbe, schalung: farbe, beton: farbe, blech: farbe, stahl: farbe };
function netz(baue: (quad: HausQuad) => unknown) {
  const ecken: number[][][] = []; const r = baue((a, b, c, d, _f, n) => {
    ecken.push([a, b, c, d]);
    assert.ok([a, b, c, d].flat().every(Number.isFinite) && Math.hypot(...n!) > .1);
  });
  return { ecken, punkte: ecken.flat(), r };
}
for (const art of ['holz', 'beton', 'stahl'] as Vordachart[]) {
  const { punkte, ecken, r } = netz(q => baueVordach(q, [0, 0], [1, 0], [0, 1], art, 1, 2.1, 5, stoff));
  assert.equal(r, true);
  assert.ok(punkte.some(p => Math.abs(p[2]) < .03), `${art} hat Wandanschluss`);
  for (const p of punkte) if (p[1] < 2.1) assert.ok(Math.abs(p[0]) > .5 + .1, `${art} lässt die Tür frei`);
  assert.equal(netz(q => baueVordach(q, [0, 0], [1, 0], [0, 1], art, 1, 2.1, 2.3, stoff)).ecken.length, 0, 'zu niedrige Wand trägt kein Vordach');
  if (art !== 'holz') continue;
  // Das Kopfband reicht in Wandstiel und Kragholz hinein: Enden an der Wand und unter der Fußpfette.
  const schraeg = ecken.filter(e => { const [a, b, c] = e.map(p => new THREE.Vector3(...p as [number, number, number])), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); return Math.abs(Math.abs(n.y) - Math.SQRT1_2) < .12 && Math.abs(n.x) < .01; }).flat();
  assert.ok(Math.min(...schraeg.map(p => p[2])) < .1 && Math.max(...schraeg.map(p => p[2])) > .6, 'Kopfband zwischen Stiel und Kragholz');
}

// Niedrige Wand: Passt die geloste Bauart nicht, kommt eine andere derselben Bauzeit oder keine. Das alte Vordach ohne Tragwerk nie.
for (const zeit of ['hof', 'nachkrieg', 'siebziger', 'neu'] as const) for (const wurf of [.05, .5, .95]) {
  const folge = vordachfolge(zeit, wurf);
  assert.deepEqual([...folge].sort(), Object.keys(HAUSFUSS.vordach.anteil[zeit]).sort(), 'nur Bauarten der Bauzeit, jede einmal');
  assert.equal(folge[0], ausAnteil<Vordachart>(HAUSFUSS.vordach.anteil[zeit], wurf));
  const gebaut = folge.find(art => netz(q => baueVordach(q, [0, 0], [1, 0], [0, 1], art, 1, 2.1, 2.1 + .78, stoff)).r);
  assert.equal(gebaut, zeit === 'nachkrieg' || zeit === 'siebziger' ? 'beton' : undefined);
}
assert.match(readFileSync('src/world/terrain.ts', 'utf8'), /if \(!wieGebaut && wohnhaus && !schaulaubeSteht/);

// Stufe: 10 cm breiter als die Öffnung je Seite, unter der Schwelle, mit Gründung. Auf gleicher Höhe keine.
{
  const { punkte, r } = netz(q => baueStufe(q, [0, 0], [1, 0], [0, 1], 1, .12, () => 0, farbe, farbe));
  assert.ok(r && Math.max(...punkte.map(p => p[1])) < .12 && Math.min(...punkte.map(p => p[1])) < -.1);
  assert.ok(Math.abs(Math.max(...punkte.map(p => p[0])) - .6) < 1e-9);
  assert.equal(netz(q => baueStufe(q, [0, 0], [1, 0], [0, 1], 1, .03, () => 0, farbe, farbe)).r, undefined);
}
// Geländer: Stammstück vom Wehr, mindestens 90 cm über dem Podest. Verbogene Pfosten ragen höchstens 21 cm herein, 60 cm Durchgang bleiben.
for (let saat = 0; saat < 40; saat++) for (const stufen of [1, 2, 4]) {
  const { punkte } = netz(q => sicherePodest(q, [0, 0], [1, 0], [0, 1], .6, 1, stufen, () => 0, farbe, saat));
  assert.ok(Math.max(...punkte.map(p => p[1])) >= 1.9 && punkte.every(p => Math.abs(p[0]) > .3));
}
for (const gedaemmt of [true, false]) for (const p of netz(q => baueSockelkante(q, [0, 0], [1, 0], [0, 1], 8, [3, 4.2], 0, .5, gedaemmt, farbe, farbe)).punkte)
  assert.ok(!(p[0] > 3.001 && p[0] < 4.199) && p[2] >= 0 && p[2] <= .03, 'Sockelkante spart die Tür aus');

// Grasmaske: nur das Viereck samt Rand, unabhängig vom Umlauf. Dorfrasen sperrt dieselbe Linie.
for (const ecken of [[[1, 1], [5, 1], [5, 1.5], [1, 1.5]], [[1, 1.5], [5, 1.5], [5, 1], [1, 1]]] as [number, number][][]) {
  const karte = new Uint8Array(MASKE * MASKE); fuelleViereck(karte, 0, 0, ecken, .05, 200);
  const an = (x: number, z: number) => karte[Math.floor(z / MASCHE) * MASKE + Math.floor(x / MASCHE)];
  assert.equal(an(3, 1.25), 200); assert.equal(an(3, 1.9), 0); assert.equal(an(3, .7), 0); assert.equal(an(5.4, 1.25), 0);
}
{
  const plan = planeHausfuss(ring, [], 'neu', 0, .1, hang, () => true)!, z = rasenzugaenge(); z.streifen(plan);
  const q = plan.felder[0].von[1]; assert.ok(z.belegt(Math.floor(q[0] / RASENRASTER), Math.floor(q[2] / RASENRASTER)) && !z.belegt(Math.floor(-3 / RASENRASTER), 0));
}

// Vorgabe aus: Jeder Anschluss hängt am Schalter.
const terrain = readFileSync('src/world/terrain.ts', 'utf8'), echt = readFileSync('src/world/echt.ts', 'utf8');
assert.match(echt, /HAUSFUSS_AN = suche\.get\('hausfuss'\) === '1'/);
assert.match(terrain, /const wieGebaut = HAUSFUSS_AN && !bleibt && kalk && !!zeit, zugangNeu = HAUSZUGANG_AN && !bleibt;/);
for (const ruf of ['baueSockelkante(quadNach', 'baueStufe(quadNach', 'baueVordach(quadNach', 'planeHausfuss(p,']) {
  const i = terrain.indexOf(ruf); assert.ok(i > 0 && terrain.slice(i - 900, i).includes('wieGebaut'), `${ruf} nur mit Schalter`);
}
console.log(`Hausfuß: ${felder} Felder, ${arten.size} Streifenarten, 3 Vordächer`);
