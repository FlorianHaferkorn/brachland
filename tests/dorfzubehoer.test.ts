/** D1621 · Anschlüsse und Auflage des Hauszubehörs in Weltmetern. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { imPolygon, type LoD2Koerper } from '../src/world/osm.js';
import daten from '../content/dorfheute.json';
import { amtlichesZubehoer, dachzubehoer, nutzbeet, regenfass, werkstatthof } from '../src/world/dorfzubehoer.js';
import type { Achse, Dorfteil } from '../src/world/dorfteil.js';

const mass = daten.zubehoer;
const nahe = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);
const skalar = (a: Achse, b: Achse) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function pruefeAchsen(teile: Dorfteil[]) {
  for (const { ort, x, y, z } of teile) {
    assert.ok(ort.every(Number.isFinite));
    nahe(skalar(x, y), 0);
    nahe(skalar(x, z), 0);
    nahe(skalar(y, z), 0);
    assert.ok(skalar([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], z) > 0);
  }
}
const welt = (u: number, v: number): [number, number] => [u, v];
const grund = () => 10;
const anschluss = { u: 7, vWand: -2, seite: -1, y: 13, welt, grund };
const fass: Dorfteil[] = [];
const knie = regenfass(fass, anschluss)!;
const koerper = fass[0];
nahe(koerper.ort[1] - koerper.y[1] / 2, grund());
nahe(koerper.y[1], mass.fassHoehe);
assert.ok(knie - .06 - .053 > grund() + mass.fassHoehe, 'Der erste Bogen bleibt oberhalb des Randes');
assert.ok(Math.abs(koerper.ort[2] - (anschluss.vWand - .28)) + .053 < mass.fassDurchmesser / 2, 'Strahl fällt ins Fass');
assert.equal(koerper.form,'fass');
nahe(knie-.24,grund()+mass.fassHoehe-.05);
assert.ok(Math.abs(koerper.ort[2] - (anschluss.vWand - .33)) + .053 < .49*mass.fassDurchmesser, 'Rohrende frei im Fass');
pruefeAchsen(fass);
const leer: Dorfteil[] = [];
for (const fehler of [{ y: 11.5 }, { frei: (x: number) => x < 7.2 }, { grund: (x: number) => x }]) {
  assert.equal(regenfass(leer, { ...anschluss, ...fehler }), undefined);
}
const wand = { x: 0, z: 0, nx: 0, nz: 1, grund };
assert.equal(nutzbeet(leer, { ...wand, frei: x => x > -.8 }), false);
assert.equal(nutzbeet(leer, { ...wand, grund: x => x * .2 }), false);
const beet: Dorfteil[] = [];
assert.ok(nutzbeet(beet, { ...wand, grund: x => 5 + .05 * x }));
const erde = beet[0];
nahe(erde.ort[1] - erde.y[1] / 2, 5 - .05 * mass.beetBreite / 2);
for (const blatt of beet.filter(t => t.form === 'blatt')) {
  const wurzel = blatt.ort[1] - blatt.y[1] / 2;
  assert.ok(Math.abs(wurzel - erde.ort[1]) <= erde.y[1] / 2);
}
pruefeAchsen(beet);

// Torwand im lokalen Maß der Musterhalle, Achse u = -x.
const hof = { ...wand, laenge: 12.153, eingangU: 6.0765, tuerBreite: 2.6 };
const anbau: Dorfteil[] = [];
werkstatthof(anbau,hof);
pruefeAchsen(anbau);
const scheite = anbau.filter(t => t.form === 'rohr');
assert.equal(scheite.length,57);
nahe(scheite[0].ort[1] - scheite[0].z[1]/2,grund()+.12);
for (const stueck of scheite.slice(10)) {
  const [x,y] = stueck.ort;
  const kontakte = scheite.filter(t => t.ort[1] < y && Math.abs(Math.hypot(x-t.ort[0],y-t.ort[1]) - Math.sqrt(3)*.10) < 1e-8);
  assert.ok(kontakte.length === 2 || (kontakte.length === 1 && anbau.some(t =>
    t.form === 'quader' && t.y[1] > 1 && Math.abs(Math.abs(t.ort[0]-x) - (.04 + Math.sqrt(3)*.05)) < 1e-8)),
    'Jedes obere Scheit liegt zwischen zwei Scheiten oder zwischen Scheit und Pfosten');
}
assert.ok(anbau.some(t => t.form === 'blatt'));
for (const t of anbau) {
  const halb = (Math.abs(t.x[0]) + Math.abs(t.y[0]) + Math.abs(t.z[0]))/2;
  assert.ok(-t.ort[0]-halb > hof.laenge || -t.ort[0]+halb <= hof.eingangU-hof.tuerBreite/2-.65+1e-8,
    'Fass und Zufahrt bleiben frei');
}
werkstatthof(leer,{...hof, frei: () => false});
werkstatthof(leer,{...hof, grund: x => 2*x});
assert.deepEqual(leer,[]);

const dach = { minU: -8, maxU: 8, minV: -4, maxV: 4, mv: 0, welt,
  haut: (_u: number, v: number) => 8 - .5 * Math.abs(v), solar: true, schuessel: true };
for (const winkel of [.4, 2.4]) {
  const c = Math.cos(winkel), s = Math.sin(winkel);
  const teile: Dorfteil[] = [];
  dachzubehoer(teile, { ...dach, welt: (u, v) => [u * c - v * s, u * s + v * c] });
  pruefeAchsen(teile);
  const platten = teile.filter(t => Math.abs(Math.hypot(...t.z) - mass.modulLaenge) < 1e-8);
  assert.equal(platten.length, 2);
  for (const platte of platten) {
    nahe(Math.hypot(...platte.x), mass.modulBreite);
    assert.ok(platte.y[2] > 0, 'Solarfläche ist der südlicheren Traufe zugewandt');
    nahe(Math.abs(platte.z[1]) / Math.hypot(platte.z[0], platte.z[2]), .5);
    const [x, y, z] = platte.ort;
    const hoehe = y - dach.haut(0, -s * x + c * z);
    nahe(hoehe / Math.hypot(1, .5), .08);
  }
  const mast = teile.find(t => t.form === 'rohr')!;
  const [x, y, z] = mast.ort;
  assert.ok(y - mast.y[1] / 2 < dach.haut(0, -s * x + c * z), 'Mast durchdringt die Deckung');
}
dachzubehoer(leer, { ...dach, minU: 6 });
dachzubehoer(leer, { ...dach, haut: () => NaN });
dachzubehoer(leer, { ...dach, schuessel: false, haut: (u, v) => u > 7 ? NaN : dach.haut(u, v) });
assert.deepEqual(leer, [], 'Keine Teilbauten bei Platzmangel oder unterbrochener Auflage');
// Schmale durchgehende Dachlücke zwischen zwei Stützproben.
const kerbe: LoD2Koerper = { t: 4, f: 4, w: 0, d: 1000, grundriss: [], wandabschluesse: [],
  dachflaechen: [[[0,0,4], [3,0,4], [3,4,4], [1.32,4,4], [1.32,.1,4], [1.31,.1,4], [1.31,4,4], [0,4,4]]] };
amtlichesZubehoer(leer, kerbe, welt, 0, true, false);
assert.deepEqual(leer, [], 'Keine Modulbrücke über dem Einschnitt');

// Echte Dachhöhen aus dem Œntal. Prüfen über den Abstand der amtlichen Punkte zur
// Montageebene, unabhängig von der Berechnung des Flächenvektors im Generator.
const lod: ({ koerper?: LoD2Koerper[] } | null)[] =
  JSON.parse(readFileSync(new URL('../public/world/oental-lod2.json', import.meta.url), 'utf8'));
const ort = (lat: number, lon: number): [number, number] =>
  [(lon - 12.0815) * 111320 * Math.cos(47.733 * Math.PI / 180), (47.733 - lat) * 111320];
const haeuser = lod.flatMap(k => k?.koerper?.length ? [k.koerper[0]] : []);
assert.ok(haeuser.length >= 9);
for (const haus of haeuser) {
  const teile: Dorfteil[] = [];
  amtlichesZubehoer(teile, haus, ort, 25, true, true);
  pruefeAchsen(teile);
  const rahmen = teile.filter(t => Math.abs(Math.hypot(...t.z) - mass.modulLaenge) < 1e-8);
  assert.equal(rahmen.length, 2);
  for (const t of rahmen) {
    const [x, y, z] = t.ort;
    assert.ok(haus.dachflaechen.some(ring =>
      imPolygon([x, z], ring.map(([lat, lon]) => ort(lat, lon))) &&
      ring.every(([lat, lon, h]) => {
        const [u, v] = ort(lat, lon);
        const abstand = skalar(t.y, [x - u, y - 25 - h, z - v]) / Math.hypot(...t.y);
        return Math.abs(abstand - .08) <= .012;
      })
    ), 'Rahmen über der vermessenen Dachhaut');
  }
}
console.log('Dorfzubehör · Dachneigung, amtliche Dachflächen, Mast, Rohrmund, Boden und Freihaltung geprüft.');

// Auch bei angehobener Schwelle stehen beide Werkbankwangen auf dem Garagenboden.
const { sektionaltor } = await import('../src/world/dorfwand.js');
const { Color } = await import('three');
const tor = { x: 7, z: 8, nx: 0, nz: 1, unten: 17.12, oben: 19.42, breite: 2.6 };
const blech = new Color(), raum = new Color(), bank = new Color();
const boden: number[] = [], wangen: number[] = [];
sektionaltor((a,b,c,d,farbe,n) => {
  if (farbe === raum && n[1] === 1) boden.push(a[1],b[1],c[1],d[1]);
  if (farbe === bank && n[1] === -1 && a[1] < tor.unten+.5) wangen.push(a[1],b[1],c[1],d[1]);
},tor,true,blech,raum,bank);
assert.deepEqual(boden,Array(4).fill(tor.unten));
assert.deepEqual(wangen,Array(8).fill(tor.unten));
