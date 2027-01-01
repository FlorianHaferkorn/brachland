/** D1806. Die Klippensuche lässt Felder aus und fragt an Netzecken nur eine Höhe ab. Das Ergebnis bleibt Bit für Bit dasselbe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findeKlippen, KLIPPEN_VARIANTEN, KLIPPE_AB_GRAD, type Klippe } from '../src/world/klippen.js';
import { baueHoehenfeld, hoeheAufFlaeche, type HoehenFeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { mulberry } from '../src/world/props.js';

const RASTER = 14;

/** Die Fassung bis zum 01.01.2027: jedes Feld mit vier Höhen. Nur als Vergleich. */
function alteSuche(
  feld: HoehenFeld, hoeheAn: (x: number, z: number) => number, seed = 3,
): Klippe[] {
  const zufall = mulberry(seed);
  const raus: Klippe[] = [];
  const halbB = feld.breiteMeter / 2, halbT = feld.tiefeMeter / 2;

  const spalten = Math.floor((halbB * 2 - 2 * RASTER) / RASTER);
  const reihen = Math.floor((halbT * 2 - 2 * RASTER) / RASTER);
  const xVon = (i: number) => -halbB + RASTER + i * RASTER;
  const zVon = (j: number) => -halbT + RASTER + j * RASTER;

  /** Neigung je Zelle, einmal gerechnet — die Nachbarschaftsprüfung liest sie mehrfach. */
  const grade = new Float32Array(spalten * reihen);
  const gefaelleX = new Float32Array(spalten * reihen);
  const gefaelleZ = new Float32Array(spalten * reihen);
  for (let i = 0; i < spalten; i++)
    for (let j = 0; j < reihen; j++) {
      const x = xVon(i), z = zVon(j);
      const hx = hoeheAn(x + 2, z) - hoeheAn(x - 2, z);
      const hz = hoeheAn(x, z + 2) - hoeheAn(x, z - 2);
      const k = i * reihen + j;
      gefaelleX[k] = hx; gefaelleZ[k] = hz;
      grade[k] = Math.atan(Math.hypot(hx, hz) / 4) * 180 / Math.PI;
    }

  const steil = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < spalten && j < reihen && grade[i * reihen + j] >= KLIPPE_AB_GRAD;

  for (let i = 0; i < spalten; i++)
    for (let j = 0; j < reihen; j++) {
      if (!steil(i, j)) continue;
      const nachbarn = Number(steil(i - 1, j)) + Number(steil(i + 1, j))
                     + Number(steil(i, j - 1)) + Number(steil(i, j + 1));
      if (nachbarn < 2) continue;

      const k = i * reihen + j;
      const x = xVon(i), z = zVon(j);
      const grad = grade[k];
      // Falllinie: Die Wand steht quer dazu, mit dem Rücken zum Berg.
      const richtung = Math.atan2(gefaelleX[k], gefaelleZ[k]);
      // Höhe der Wand aus dem Gefälle: steiler heißt höher, gedeckelt bei 14 m.
      const hoehe = Math.min(14, 2.5 + (grad - KLIPPE_AB_GRAD) * 0.5 + zufall() * 3);
      const a = x + (zufall() - 0.5) * RASTER * 0.5;
      const b = z + (zufall() - 0.5) * RASTER * 0.5;
      const breite = 10 + zufall() * 12;
      const drehung = richtung + (zufall() - 0.5) * 0.4;
      const variante = Math.floor(zufall() * KLIPPEN_VARIANTEN);
      const radius = breite * 0.28;
      const gx = (hoeheAn(a + radius, b) - hoeheAn(a - radius, b)) / (2 * radius);
      const gz = (hoeheAn(a, b + radius) - hoeheAn(a, b - radius)) / (2 * radius);
      const laenge = Math.hypot(gx, 1, gz);
      let fuss = hoeheAn(a, b);
      // Auch die seitlichen Auflager müssen im Gelände liegen. Auf einem konvexen
      // Hang reicht die Mitte allein nicht, selbst nach Ausrichtung an der Hangnormalen.
      for (let k = 0; k < 8; k++) {
        const winkel = k * Math.PI / 4;
        const u = Math.cos(winkel) * breite * 0.5;
        const v = Math.sin(winkel) * breite * 0.22;
        const dx = Math.cos(drehung) * u + Math.sin(drehung) * v;
        const dz = -Math.sin(drehung) * u + Math.cos(drehung) * v;
        fuss = Math.min(fuss, hoeheAn(a + dx, b + dz) - dx * gx - dz * gz);
      }
      raus.push({ position: [a, fuss - hoehe * 0.35, b], hoehe, breite, drehung, variante,
        bodennormale: [-gx / laenge, 1 / laenge, -gz / laenge] });
    }
  return raus;
}

/** Die Netzabfrage bis zum 01.01.2027: immer drei Ecken. Örtliche Zusätze kommen unverändert dazu. */
function alteFlaeche(feld: HoehenFeld, x: number, z: number, s = 2) {
  const ux = -feld.breiteMeter / 2, uz = -feld.tiefeMeter / 2, x0 = Math.floor((x - ux) / s) * s + ux, z0 = Math.floor((z - uz) / s) * s + uz;
  const fx = (x - x0) / s, fz = (z - z0) / s, f = feld.hoehe;
  if (fx + fz <= 1) { const h = f(x0, z0); return h + (f(x0 + s, z0) - h) * fx + (f(x0, z0 + s) - h) * fz; }
  const h = f(x0 + s, z0 + s); return h + (f(x0, z0 + s) - h) * (1 - fx) + (f(x0 + s, z0) - h) * (1 - fz);
}
const gleich = (a: readonly Klippe[], b: readonly Klippe[], wo: string) => {
  const zahlen = (k: Klippe) => [...k.position, k.hoehe, k.breite, k.drehung, k.variante, ...k.bodennormale];
  assert.equal(a.length, b.length, wo); a.forEach((k, i) => zahlen(k).forEach((v, j) => assert.ok(Object.is(v, zahlen(b[i])[j]), `${wo}: Wand ${i}, Wert ${j}`)));
};

test('Gleiche Wände auf erfundenen Hängen, vom einzelnen Zacken bis zur vollen Flanke', () => {
  let waende = 0, leer = 0, gespart = 0;
  for (let saat = 1; saat <= 60; saat++) {
    // Je Feld eine eigene Neigung. So kommen alle Nachbarschaften vor, auch am Rand und an den Ecken.
    const w = mulberry(saat), anteil = (saat % 12) / 11, feld = { breiteMeter: 14 * (4 + saat % 9) + saat % 3, tiefeMeter: 14 * (3 + saat % 7) + 5 };
    const neigung = new Map<string, [number, number]>();
    const hang = (x: number, z: number) => {
      const i = Math.round((x + feld.breiteMeter / 2) / RASTER), j = Math.round((z + feld.tiefeMeter / 2) / RASTER), k = `${i}:${j}`;
      let n = neigung.get(k); if (!n) { const steil = mulberry(saat * 7919 + i * 131 + j)() < anteil, r = w() * 6.283, g = steil ? .9 + w() : w() * .8; n = [Math.cos(r) * g, Math.sin(r) * g]; neigung.set(k, n); }
      return n[0] * (x - i * RASTER) + n[1] * (z - j * RASTER);
    };
    // Erst alle Felder in fester Reihenfolge belegen, damit beide Suchen denselben Hang sehen.
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) hang(i * RASTER - feld.breiteMeter / 2, j * RASTER - feld.tiefeMeter / 2);
    let fragen = 0, alteFragen = 0;
    const neu = findeKlippen(feld as HoehenFeld, (x, z) => { fragen++; return hang(x, z); }, saat), alt = alteSuche(feld as HoehenFeld, (x, z) => { alteFragen++; return hang(x, z); }, saat);
    gleich(neu, alt, `Saat ${saat}`); waende += alt.length; if (!alt.length) leer++; assert.ok(fragen <= alteFragen); gespart += alteFragen - fragen;
  }
  assert.ok(waende > 400 && leer > 3 && gespart > 500, `Der Vergleich braucht volle und leere Hänge: ${waende} Wände, ${leer} leer, ${gespart} Fragen gespart`);
});

test('Gleiche Wände und gleiche Höhen in Œntal, Fahlmoos und Aschefeld', () => {
  for (const [region, mindestens] of [['oental', 3000], ['fahlmoos', 0], ['aschefeld', 0]] as const) {
    const feld = baueHoehenfeld(entpackeWelt(JSON.parse(readFileSync(`public/world/${region}.json`, 'utf8')).welt)); let neuFragen = 0, altFragen = 0;
    const neu = findeKlippen(feld, (x, z) => { neuFragen++; return hoeheAufFlaeche(feld, x, z); }), alt = alteSuche(feld, (x, z) => { altFragen++; return hoeheAufFlaeche(feld, x, z); });
    gleich(neu, alt, region); assert.ok(alt.length >= mindestens && neuFragen < altFragen * .65, `${region}: ${neuFragen} statt ${altFragen} Abfragen`);
    // Ecke, Kante, knapp daneben und frei im Dreieck, ohne die örtlichen Feinraster an Bach und Wehr.
    const ohne = { hoehe: feld.hoehe, breiteMeter: feld.breiteMeter, tiefeMeter: feld.tiefeMeter } as HoehenFeld, w = mulberry(1806), B = feld.breiteMeter / 2, T = feld.tiefeMeter / 2;
    for (let i = 0; i < 20_000; i++) {
      const a = Math.floor(w() * B) * 2 - B, b = Math.floor(w() * T) * 2 - T, art = i % 5, x = art === 1 || art === 4 ? a + w() * 2 : art === 3 ? a + 1e-13 : a, z = art === 2 || art === 4 ? b + w() * 2 : b;
      assert.ok(Object.is(hoeheAufFlaeche(ohne, x, z), alteFlaeche(ohne, x, z)), `${region} bei ${x}, ${z}`);
    }
  }
});
