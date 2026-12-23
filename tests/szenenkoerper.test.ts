/** D944: Mauern, Felsen und Stämme der Felsmulde halten Figur und Wolf auf; Wege zu Wolf und Becken bleiben offen. */
import { test } from 'node:test';
import { deepEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as { location?: unknown }).location = { search: '?weltlook=1' };
const { BAUWERKE, SZENEN_KOERPER, szenenKoerper } = await import('../src/world/bauwerke.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { kameraVersperrt } = await import('../src/kampf/sichtlinie.js');
const { berechneKoerper } = await import('../tools/szenenkoerper.js');

const { denkeGegner, neuerKaempfer, SPIELERIN, WACHWOLF } = await import('../src/kampf/echtzeit.js');

const mulde = BAUWERKE.find(b => b.name === 'felsmulde')!;
const feld = baueKollision([], undefined, 0, 0);
const frei = (x: number, z: number) => { const [a, b] = feld.schiebeRaus(x, z); return a === x && b === z; };
const stueck = JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8'));
const welt = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')) as { bbox: [number, number, number, number] };
const [s, w, n, o] = welt.bbox, breite = (o - w) * 111320 * Math.cos((s + n) * Math.PI / 360), tiefe = (n - s) * 111320;
const meter = ([lat, lon]: [number, number]): [number, number] => [((lon - w) / (o - w) - .5) * breite, ((n - lat) / (n - s) - .5) * tiefe];

test('koerper.json passt zu den Modellen (sonst: npx tsx tools/szenenkoerper.ts)', async () => {
  deepEqual(await berechneKoerper(), JSON.parse(readFileSync('public/bauten-ziel/koerper.json', 'utf8')));
});
test('Die Ostmauer hält auf, ihr Bogen lässt durch', () => {
  // Schritte von 10 cm quer durch die Mauer, wie die Figur sie geht.
  const quer = (z: number) => { let x = -793, y = z; for (let i = 0; i < 60; i++) [x, y] = feld.schiebeRaus(x - 0.1, y); return x; };
  ok(quer(597) > -795, 'Mauer'); ok(quer(601.5) < -798, 'Bogen');
});
test('Wolfsplatz und Becken sind frei und zu Fuss erreichbar', () => {
  const R = 0.25, start: [number, number] = [-775, 594], ziele = [meter(stueck.wolf.mulde.ort), meter(stueck.eimer.becken)];
  const k = (i: number, j: number) => i * 10007 + j, gesehen = new Set<number>([0]), stapel: [number, number][] = [[0, 0]];
  const nah = ziele.map(() => Infinity);
  while (stapel.length) {
    const [i, j] = stapel.pop()!, x = start[0] + i * R, z = start[1] + j * R;
    ziele.forEach((q, a) => { nah[a] = Math.min(nah[a], Math.hypot(x - q[0], z - q[1])); });
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const X = start[0] + a * R, Z = start[1] + b * R;
      if (gesehen.has(k(a, b)) || Math.hypot(X + 800, Z - 600) > 32 || !frei(X, Z)) continue;
      gesehen.add(k(a, b)); stapel.push([a, b]);
    }
  }
  ok(nah.every(d => d < 0.4), nah.map(d => d.toFixed(2)).join(' '));
  for (const [x, z] of ziele) ok(frei(x, z), `${x}/${z}`);
});
test('Alles liegt im Freihalte-Radius, die Kamera übergeht es', () => {
  ok(SZENEN_KOERPER.length > 300 && SZENEN_KOERPER.every(([x, z]) => Math.hypot(x - mulde.frei!.x, z - mulde.frei!.z) < 40));
  const sperre = kameraVersperrt(feld, () => 0), [x, z] = SZENEN_KOERPER[100];
  ok(!frei(x + .01, z)); ok(!sperre(x + .01, 5, z));
});
test('Über die Stützmauer: von unten hält sie auf, von oben und im Sprung nicht', () => {
  const kante = SZENEN_KOERPER.find(([x, z]) => Math.abs(x + 787) < .1 && Math.abs(z - 594.6) < .1)!;
  const geht = (fuss: number) => { const [x, z] = feld.schiebeRaus(kante[0] + .3, kante[1], fuss); return x === kante[0] + .3 && z === kante[1]; };
  ok(!geht(kante[2] - .8)); ok(geht(kante[2])); ok(geht(kante[2] + .5));
});
test('Der Wachwolf bleibt in der Mulde nirgends hängen', () => {
  // Von 24 Seiten auf eine Figur zu, die diesseits oder jenseits der Stützmauer steht (Hangfilm: 3 s an einem Stein der Krone).
  const haengt: string[] = []; let laengste = 0;
  for (const [fx, fz] of [[-790, 594], [-783, 604.6], [-789, 600]] as const) for (let i = 0; i < 24; i++) {
    const w = i * Math.PI / 12, s = neuerKaempfer('s', SPIELERIN, fx, fz), g = neuerKaempfer('g', WACHWOLF, fx + 6 * Math.sin(w), fz + 6 * Math.cos(w));
    if (!frei(g.x, g.z)) continue;
    g.posten = { x: fx, z: fz }; let t = 0;
    while (t < 30 && g.phase === 'bereit') { denkeGegner(g, s, 1 / 60, (x, z) => feld.schiebeRaus(x, z)); t += 1 / 60; g.seitSchlag += 1 / 60; }
    laengste = Math.max(laengste, t); if (t >= 30) haengt.push(`${fx}/${fz} von ${i * 15}° bei ${g.x.toFixed(1)}/${g.z.toFixed(1)}`);
  }
  deepEqual(haengt, []); console.log(`# längster Weg ${laengste.toFixed(1)} s`);
});
test('Die Oberkanten folgen dem Gelände, auf dem das Spiel die Szene aufstellt', () => {
  const [hoch] = szenenKoerper(() => 500), [ohne] = SZENEN_KOERPER; equal(+(hoch[2] - ohne[2]).toFixed(6), +(500 - mulde.h0).toFixed(6));
  ok(/szenenKoerper\(basisfeld\.hoehe\)/.test(readFileSync('src/scenes/RegionsSzene.tsx', 'utf8')));
});
test('Ohne Szenenkörper bleibt das Feld wie vorher', () => {
  equal(baueKollision([], undefined, 0, 0, []).anzahl, 0);
});
