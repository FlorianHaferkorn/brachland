/** D361/D366: Bodenstreu — deterministisch, Dichte nach Biom, Wasser frei, auf dem Gelände; unter der Krone geschlossen. */
import assert from 'node:assert/strict';
import { baumRaster, KRONE_UEBERGANG, kronenDeckung, wegstreuStandort, naechsteKrone, streuMatrizen, streuMatrizenSchritte, type StreuCache } from '../src/world/streukarten.js';
import type { Biom } from '../src/world/osm.js';
import { Vector3, Vector4, Quaternion } from 'three';

import { NodeIO } from '@gltf-transform/core';
import { baueWaldzweig } from '../src/world/streuung.js';
import { passeWaldholzAn } from '../src/world/waldholz.js';
import { attrappeGeometrie, type PropInstanz } from '../src/world/props.js';
import { baueKollision } from '../src/spieler/kollision.js';

// Auf der geneigten Waldparzelle liegt der Stamm in beiden Geländeachsen.
// Sein Rand blockiert die Figur, eine flach am Baum verwurzelte Wurzel nicht.
const hang = (x: number,z: number) => .21 * (x-4000) - .08 * (z-4000);
const waldholz: PropInstanz[] = [
  { art:'totholz', variante:0, position:[4000,0,4000], skalierung:1, drehung:0 },
  { art:'laubbaum', variante:1, position:[4010,0,4000], skalierung:1, drehung:0 },
  { art:'totholz', variante:4, position:[4012,0,4000], skalierung:1, drehung:0 },
  { art:'totholz', variante:2, position:[4020,0,4000], skalierung:1, drehung:0 },
];
passeWaldholzAn(waldholz,{ hoehe: hang, biom: ()=>'wald', wasserTiefe: ()=>0 },(x)=>x>4019);
assert.equal(waldholz[0].variante,9);
assert.ok(Math.abs(Math.tan(waldholz[0].bodenwinkel![0])-.21)<1e-8);
assert.ok(Math.abs(Math.tan(waldholz[0].bodenwinkel![1])+.08)<1e-8);
assert.ok(Math.abs(waldholz[2].position[0]-4010-.68)<1e-6);
assert.equal(waldholz[3].variante,2,'Weg bleibt frei');
const stammfeld = baueKollision([waldholz[0],waldholz[2]],undefined,0,0,[]);
assert.equal(stammfeld.anzahl,1);
assert.ok(stammfeld.schiebeRaus(4001.6,4000.03)[1]>4000.5,'Körper deckt auch das Stammende');
assert.deepEqual(stammfeld.schiebeRaus(4000,4000.70),[4000,4000.70]);
for (const [variante,laenge] of [[9,4.13],[10,3.14]]) {
  const geo=attrappeGeometrie('totholz',variante);
  geo.computeBoundingBox();
  assert.ok(Math.abs(geo.boundingBox!.max.x-geo.boundingBox!.min.x-laenge)<.02, 'Schaftlänge bleibt auch im Fern-LOD erhalten');
  assert.ok(geo.index!.count/3 < 50);
  geo.dispose();
}
// Eine Astspitze kann einen Scan formal auf y=0 stellen, während seine Enden
// in der Luft hängen. Deshalb die Unterseite der Rinde an beiden Enden prüfen.
const glb = await new NodeIO().read('public/props/totholz_bruchstamm.glb');
const ecken = glb.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION')!;
const ecke: [number, number, number] = [0, 0, 0];
for (const ende of [ecken.getMin(ecke)[0], ecken.getMax(ecke)[0]]) {
  const rand: number[] = [];
  for (let i = 0; i < ecken.getCount(); i++) {
    const [x,y] = ecken.getElement(i, ecke);
    if (Math.abs(x-ende) < .27) rand.push(y);
  }
  rand.sort((a,b)=>a-b);
  const unterseite = rand[Math.floor(rand.length * .05)];
  assert.ok(unterseite < .02 && unterseite > -.11, 'untere Rinde des Stammendes sitzt auf dem Boden');
}
const zweig=baueWaldzweig();
zweig.computeBoundingBox();
assert.equal(zweig.getAttribute('position').count/3,64);
assert.ok(zweig.boundingBox!.max.x-zweig.boundingBox!.min.x < .56 && zweig.boundingBox!.max.x > .2);
zweig.dispose();

const hoehe = (x: number, z: number) => 0.2 * x + 0.05 * z;
const zaehle = (biom: Biom) => streuMatrizen(0, 0, 30, hoehe, () => biom).reduce((n, l) => n + l.length, 0);
const wald = zaehle('wald'), wiese = zaehle('wiese'), wasser = zaehle('wasser');
assert.ok(wald > 700, `Wald zu dünn (${wald})`);
assert.ok(wiese < wald / 5, `Wiese zu dicht (${wiese} gegen ${wald})`);
assert.equal(wasser, 0, 'Streu im Wasser');
const a = streuMatrizen(5, 7, 20, hoehe, () => 'wald'), b = streuMatrizen(5, 7, 20, hoehe, () => 'wald');
assert.deepEqual(a.map(l => l.map(m => m.elements.join())), b.map(l => l.map(m => m.elements.join())), 'nicht deterministisch');
// Lage: auf dem Gelände (1,5 cm darüber) und nach der Neigung gekippt.
const p = new Vector3(), q = new Quaternion(), s = new Vector3();
for (const m of a.flat()) {
  m.decompose(p, q, s);
  assert.ok(Math.abs(p.y - hoehe(p.x, p.z) - 0.015) < 1e-6, 'nicht auf dem Gelände');
  const n = new Vector3(0, 0, 1).applyQuaternion(q);
  const soll = new Vector3(-0.2, 1, -0.05).normalize();
  assert.ok(n.dot(soll) > 0.999, 'nicht nach der Neigung gekippt');
  assert.ok(s.x >= 0.72 - 1e-6 && s.x <= 1.37 + 1e-6 && s.y >= 0.67 - 1e-6 && s.y <= 1.16 + 1e-6, 'Kartengrösse ausserhalb der Streckung');
}
// Häufung: in 5-m-Feldern streut die Dichte deutlich (Inseln und Lücken), statt gleichmässig zu tupfen.
const felder = new Map<string, number>();
for (const m of streuMatrizen(0, 0, 60, hoehe, () => 'wald').flat()) {
  m.decompose(p, q, s); const k = `${Math.floor(p.x / 5)}:${Math.floor(p.z / 5)}`; felder.set(k, (felder.get(k) ?? 0) + 1);
}
const werte = [...felder.values()], mittel = werte.reduce((a, b) => a + b, 0) / werte.length;
const vk = Math.sqrt(werte.reduce((a, b) => a + (b - mittel) ** 2, 0) / werte.length) / mittel;
assert.ok(vk > 0.45, `zu gleichmässig verteilt (Variationskoeffizient ${vk.toFixed(2)})`);
// D362/D366: Bäume — unter der Krone eine geschlossene Decke ihrer Art, scharfer Rand, auf der Wiese draussen nichts.
const KRONE = 4.5;
const raster = baumRaster([{ x: 0, z: 0, nadel: true, krone: KRONE }, { x: 30, z: 0, nadel: false, krone: KRONE }]);
const deckungUnterKrone = (biom: Biom) => {
  const karten = streuMatrizen(0, 0, 45, hoehe, () => biom, raster).map(l => l.map(m => {
    m.decompose(p, q, s); return [p.x, p.z, 0.36 * Math.min(s.x, s.y)] as const;
  }));
  // Gedeckt heisst: ein Punkt liegt im dichten Kern (36 % der Kantenlänge) einer Karte.
  let gedeckt = 0, proben = 0;
  for (let i = 0; i < 400; i++) {
    const w = i * 2.399, r = KRONE * 0.85 * Math.sqrt((i + 0.5) / 400);
    const x = 30 + r * Math.cos(w), z = r * Math.sin(w);
    proben++;
    if (karten.flat().some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) gedeckt++;
  }
  return { karten, anteil: gedeckt / proben };
};
const wald45 = deckungUnterKrone('wald'), wiese45 = deckungUnterKrone('wiese');
assert.ok(wald45.anteil > 0.9, `Laubdecke unter der Krone nicht geschlossen (${(wald45.anteil * 100).toFixed(0)} %)`);
assert.ok(wiese45.anteil > 0.9, `auf der Wiese unter der Krone nicht geschlossen (${(wiese45.anteil * 100).toFixed(0)} %)`);
// Art folgt dem Baum: unter der Buche Laub, unter der Fichte Nadeln (Zweige höchstens ein Zehntel).
let laub = 0, nadel = 0, anderes = 0, nadelFichte = 0, fichte = 0;
wald45.karten.forEach((liste, art) => liste.forEach(([x, z]) => {
  if (Math.hypot(x - 30, z) < KRONE - 1) { if (art === 0) laub++; else if (art === 1) nadel++; else anderes++; }
  if (Math.hypot(x, z) < KRONE - 1) { fichte++; if (art === 1) nadelFichte++; }
}));
assert.ok(laub > 0.85 * (laub + nadel + anderes), `unter der Buche nicht Laub (${laub}/${laub + nadel + anderes})`);
assert.ok(nadelFichte > 0.85 * fichte, `unter der Fichte nicht Nadeln (${nadelFichte}/${fichte})`);
// D1092: Im Gebüsch liegt fern der Bäume kein Laub und kein Zweig, nahe am Kronenrand schon.
const gebuesch = deckungUnterKrone('gebuesch').karten;
const fernVomBaum = gebuesch.filter((_, art) => art !== 2).flat().filter(([x, z]) => Math.min(Math.hypot(x, z), Math.hypot(x - 30, z)) > KRONE + 5.5);
assert.equal(fernVomBaum.length, 0, `${fernVomBaum.length} Laubkarten auf offener Fläche`);
assert.ok(gebuesch.flat().some(([x, z]) => { const r = Math.min(Math.hypot(x, z), Math.hypot(x - 30, z)) - KRONE; return r > 1 && r < 4; }), 'am Kronenrand fehlt verwehtes Laub');
// Scharfer Rand: auf der Wiese liegt jenseits von Krone + 1 m keine Karte mehr (Übergang 1,5 m).
const draussen = wiese45.karten.flat().filter(([x, z]) => Math.min(Math.hypot(x, z), Math.hypot(x - 30, z)) > KRONE + 1);
assert.equal(draussen.length, 0, `${draussen.length} Karten auf der Wiese ausserhalb der Kronen`);
// Im Wald bleibt zwischen den Kronen Streu in Inseln, aber deutlich dünner als die Decke.
const dichte = (r0: number, r1: number) => wald45.karten.flat().filter(([x, z]) => {
  const d = Math.min(Math.hypot(x, z), Math.hypot(x - 30, z)); return d >= r0 && d < r1;
}).length;
const unter = dichte(0, KRONE - 1) / (2 * Math.PI * (KRONE - 1) ** 2);
const zwischen = dichte(KRONE + 2, 45) / (Math.PI * 45 * 45 - 2 * Math.PI * (KRONE + 2) ** 2);
assert.ok(unter > 3 * zwischen, `Decke nicht dichter als die Inseln (${unter.toFixed(2)} gegen ${zwischen.toFixed(2)} je m²)`);
assert.ok(kronenDeckung(-1) === 1 && kronenDeckung(1) === 0 && kronenDeckung(0) > 0.3 && kronenDeckung(0) < 0.7, 'Übergang am Kronenrand');
console.log(`streukarten: Deckung unter der Krone Wald ${(wald45.anteil * 100).toFixed(0)} %, Wiese ${(wiese45.anteil * 100).toFixed(0)} %; `
  + `Decke ${unter.toFixed(2)}/m² gegen Inseln ${zwischen.toFixed(2)}/m²; Häufung VK ${vk.toFixed(2)}; Wald ${wald}, Wiese ${wiese}, Wasser ${wasser} (ohne Bäume, 30-m-Kreis)`);

// Das wandernde Suchfenster muss auch am Kreisrand und nach einem Sprung
// dieselben Karten in derselben Reihenfolge ergeben wie die volle Aussaat.
const cache = {};
for (const [x, z] of [[0, 0], [15.2, -.7], [-.3, 1], [440, -200], [0, 0]]) {
  const normal = streuMatrizen(x, z, 18, hoehe, () => 'wald', raster);
  assert.deepEqual(streuMatrizen(x, z, 18, hoehe, () => 'wald', raster, cache), normal);
}

// Auch während der zweiten, feineren Kronenschicht darf ein Teleport die Arbeit
// verwerfen. Ein halbfertiges Fenster darf die letzte fertige Lage nicht ersetzen.
const laufCache: StreuCache = {};
streuMatrizen(0, 0, 18, hoehe, () => 'wald', raster, laufCache);
const startInseln = laufCache.inseln, startKronen = laufCache.kronen;
let biomproben = 0;
const probebiom = (): Biom => { biomproben++; return 'wald'; };
const abgebrochen = streuMatrizenSchritte(16, 2, 18, hoehe, probebiom, raster, laufCache);
for (let schritt = 0; schritt < 28; schritt++) {
  biomproben = 0;
  assert.equal(abgebrochen.next().done, false);
  assert.ok(biomproben <= 64, 'Ein Teilschritt bearbeitet zu viele Saatzellen');
  assert.equal(laufCache.inseln, startInseln);
  assert.equal(laufCache.kronen, startKronen);
}
abgebrochen.return([[], [], [], []]);
const neustart = streuMatrizenSchritte(-21, 4, 18, hoehe, probebiom, raster, laufCache);
let ergebnis;
do {
  biomproben = 0;
  ergebnis = neustart.next();
  assert.ok(biomproben <= 64);
} while (!ergebnis.done);
assert.deepEqual(ergebnis.value, streuMatrizen(-21, 4, 18, hoehe, () => 'wald', raster));
assert.notEqual(laufCache.inseln, startInseln);
assert.notEqual(laufCache.kronen, startKronen);

// Randzellen und unmittelbar benachbarte, gleich weit entfernte Bäume:
// Die Reihenfolge der alten 3 × 3-Suche entscheidet über Laub oder Nadeln.
const baumliste = [
  { x: 1, z: 0, nadel: false, krone: 3 }, { x: -1, z: 0, nadel: true, krone: 3 },
  { x: 4, z: -8, nadel: true, krone: 6 }, { x: -17, z: 1, nadel: false, krone: 10 },
];
const nachbarn = baumRaster(baumliste);
for (const x of [-24, -16.01, -8, -0.01, 0, 1.25, 8, 24]) for (const z of [-16, -8, -0.01, 0, 1.25, 8, 24]) {
  const ix = Math.floor(x / 8), iz = Math.floor(z / 8);
  let soll: { rand: number; nadel: boolean } | null = null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const b of baumliste) {
    if (Math.floor(b.x / 8) !== ix + dx || Math.floor(b.z / 8) !== iz + dz) continue;
    const rand = Math.hypot(b.x - x, b.z - z) - b.krone;
    if (!soll || rand < soll.rand) soll = { rand, nadel: b.nadel };
  }
  assert.deepEqual(naechsteKrone(nachbarn, x, z), soll);
  assert.deepEqual(naechsteKrone(nachbarn, x, z, true), soll && soll.rand < KRONE_UEBERGANG / 2 ? soll : null);
}

// Der kartierte Weg schneidet beide Streuschichten auch unter einer geschlossenen Krone.
const randstreu = wegstreuStandort(x => Math.abs(x) - 1.75, (_x, z) => z > 7 ? .3 : 0);
const streuprobe = (x: number, cache?: Parameters<typeof streuMatrizen>[6]) =>
  streuMatrizen(x, 0, 15, hoehe, () => 'wald', raster, cache, randstreu);
const muster = streuprobe(0).flat();
assert.ok(muster.length > 10);
assert.ok(muster.every(m => Math.abs(m.elements[12]) >= 1.93 && m.elements[14] <= 7));
const fern = (m: import('three').Matrix4) => Math.abs(m.elements[12]) > 4.35 && m.elements[14] <= 7;
assert.deepEqual(muster.filter(fern), streuMatrizen(0, 0, 15, hoehe, () => 'wald', raster).flat().filter(fern));
const moorCache = {};
for (const x of [0, 5, -2]) assert.deepEqual(streuprobe(x, moorCache), streuprobe(x));

// Die von Hand ausgestattete Hofstreu bleibt im ganzen sichtbaren 45-m-Ring
// bitgleich. Dahinter gelten die Regeln wieder, auch wenn Wasser den Weg kreuzt.
const hofstreu = wegstreuStandort(() => -2, () => .8, new Vector4(-5, -5, 5, 5));
const ohneMaske = streuMatrizen(0, 0, 45, hoehe, () => 'wald', raster);
assert.deepEqual(streuMatrizen(0, 0, 45, hoehe, () => 'wald', raster, undefined, hofstreu), ohneMaske);
assert.equal(hofstreu(58, 0), false);
assert.equal(hofstreu(0, -58), false);
