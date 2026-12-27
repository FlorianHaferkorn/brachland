/** D1620. Nur die Druckvorlage glätten. Das Raster der Spielwelt bleibt unverändert. */
import type { Biom, Weltdaten } from '../world/osm.js';

export type Ecke = readonly [x: number, y: number];

/** Die Wasserstempel aus osm.ts sind für die Welt eine ganze Zelle breit.
 * Wo Gewässer als Linien und Seen vorliegen, läuft der Landdruck unter ihnen
 * bis zum nächsten Ufer weiter. Ohne Vektordaten bleibt der Wasserumriss. */
export function landdruck(welt: Pick<Weltdaten, 'biome' | 'linien' | 'flaechen'>): Biom[][] {
  const { biome } = welt;
  if (!welt.linien.length && !welt.flaechen.some(f => f.biom === 'wasser')) return biome;
  const land = biome.map(zeile => zeile.slice());
  const breite = land[0].length;
  const ufer: number[] = [];
  for (let y = 0; y < land.length; y++) for (let x = 0; x < breite; x++) {
    if (land[y][x] === 'wasser') continue;
    if (land[y][x - 1] === 'wasser' || land[y][x + 1] === 'wasser'
      || land[y - 1]?.[x] === 'wasser' || land[y + 1]?.[x] === 'wasser') ufer.push(y * breite + x);
  }
  for (const ort of ufer) {
    const x = ort % breite, y = Math.floor(ort / breite);
    function fuelle(i: number, j: number) {
      if (land[j]?.[i] !== 'wasser') return;
      land[j][i] = land[y][x];
      ufer.push(j * breite + i);
    }
    fuelle(x - 1, y); fuelle(x + 1, y); fuelle(x, y - 1); fuelle(x, y + 1);
  }
  return land;
}

/** Jede Grenzkante einmal je Seite, eigenes Gebiet rechts. Beim diagonalen
 * Kontakt rechts abbiegen, damit Einzelinseln und Lichtungen getrennt bleiben.
 * Ein Ring enthält die Startkoordinate nur einmal. */
export function umrisse(land: Biom[][]): Map<Biom, Ecke[][]> {
  const spalten = land[0].length + 1;
  const schritt = [1, spalten, -1, -spalten];
  const kanten = new Map<Biom, Set<number>>();
  const grad = new Uint8Array(spalten * (land.length + 1));
  land.forEach((zeile, y) => zeile.forEach((biom, x) => {
    const a = y * spalten + x;
    function kante(start: number, richtung: number) {
      let rand = kanten.get(biom);
      if (!rand) kanten.set(biom, rand = new Set());
      rand.add(start * 4 + richtung);
      grad[start]++;
    }
    if (land[y - 1]?.[x] !== biom) kante(a, 0);
    if (zeile[x + 1] !== biom) kante(a + 1, 1);
    if (land[y + 1]?.[x] !== biom) kante(a + spalten + 1, 2);
    if (zeile[x - 1] !== biom) kante(a + spalten, 3);
  }));

  const ergebnis = new Map<Biom, Ecke[][]>();
  for (const [biom, rand] of kanten) {
    const ringe: Ecke[][] = [];
    for (const anfang of rand) {
      const ring: Ecke[] = [];
      let kante = anfang;
      do {
        rand.delete(kante);
        const ort = kante >> 2, r = kante % 4;
        ring.push([ort % spalten, Math.floor(ort / spalten)]);
        const weiter = (ort + schritt[r]) * 4;
        kante = weiter + (r + 1) % 4;
        if (kante !== anfang && !rand.has(kante)) kante = weiter + r;
        if (kante !== anfang && !rand.has(kante)) kante = weiter + (r + 3) % 4;
      } while (kante !== anfang);
      // Gleiche Rechnung von beiden Seiten. Knoten mit mehr als zwei
      // Gebieten und der Kartenrahmen bleiben fest. Auch zwischen den
      // Ecken gilt die Schranke, weil die Strecken linear interpolieren.
      let zug = ring;
      for (let pass = 0; pass < 2; pass++) {
        zug = ring.map(([x, y], i): Ecke => {
          if (!x || !y || x === spalten - 1 || y === land.length || grad[y * spalten + x] !== 2) return [x, y];
          const a = zug[(i + zug.length - 1) % zug.length], b = zug[(i + 1) % zug.length];
          const dx = (a[0] + 2 * zug[i][0] + b[0]) / 4 - x;
          const dy = (a[1] + 2 * zug[i][1] + b[1]) / 4 - y;
          const teiler = Math.max(1, Math.hypot(dx, dy) / .49);
          return [x + dx / teiler, y + dy / teiler];
        });
      }
      ringe.push(zug);
    }
    ergebnis.set(biom, ringe);
  }
  return ergebnis;
}

/** Setzung in Druckpixeln. Auch dünne Gräben bleiben im Überblick unterscheidbar. */
export function wasserstrich(meter: number, pixelJeMeter: number) {
  const mass = meter * pixelJeMeter;
  return Math.max(mass, 2 + Math.sqrt(mass));
}
