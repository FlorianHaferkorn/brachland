/**
 * BRACHLAND — Mip-Ketten mit Deckungserhalt für Alpha-Test-Karten (D273)
 *
 * Eine Karte mit dünnen Strukturen (Halme, Nadeln, Blattränder) verliert beim Verkleinern ihre Fläche: Das
 * Mittel der Alphawerte sinkt unter die Schwelle des Alpha-Tests, die Struktur zerfällt in ausgefranste
 * Flecken (Stauwehr, 13.11.2026: Weide, Laub, Gras im Mittelfeld). Hier wird die Kette von Hand gebaut und
 * jede Stufe so skaliert, dass dieselbe Fläche den Schwellwert übersteigt wie bei voller Auflösung — mit
 * Deckel (`HOCH`), damit aus Rauschen keine Blobs werden. Die Farbe unter dem Rand wird nach aussen gefüllt
 * (Canvas speichert vormultipliziert, die Farbe unter Alpha 0 ginge sonst verloren: dunkle Säume).
 * Laub-/Nadelkarten verwenden diese Alphatest-Kette. Der Grasatlas nutzt weiter unten einen linearen,
 * mit der Deckung gewichteten Farbfilter für Pflanzenkarten.
 */
import * as THREE from 'three';

/** Obergrenze der Alpha-Skalierung je Stufe. */
const HOCH = 4;

/** Anteil der Texel mit Alpha ≥ Schwelle, optional mit Alpha-Skalierung `s`. */
function deckung(a: Uint8Array, schwelle: number, s = 1): number {
  const t = schwelle * 255;
  let n = 0;
  for (let i = 3; i < a.length; i += 4) if (a[i] * s >= t) n++;
  return n / (a.length / 4);
}

/** Eine Stufe (2×2-Mittel, Farbe nach Alpha gewichtet). */
function halbiere(src: Uint8Array, b: number, h: number): Uint8Array<ArrayBuffer> {
  const kb = Math.max(1, b >> 1), kh = Math.max(1, h >> 1), out = new Uint8Array(kb * kh * 4);
  for (let y = 0; y < kh; y++) for (let x = 0; x < kb; x++) {
    let a = 0, r = 0, g = 0, bl = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const sx = Math.min(b - 1, 2 * x + dx), sy = Math.min(h - 1, 2 * y + dy);
      const i = (sy * b + sx) * 4, al = src[i + 3];
      a += al; r += src[i] * al; g += src[i + 1] * al; bl += src[i + 2] * al;
    }
    const o = (y * kb + x) * 4;
    if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = bl / a; }
    out[o + 3] = a / 4;
  }
  return out;
}

/**
 * Farbe der durchsichtigen Pixel nach aussen füllen (4er-Nachbarschaft, `runden` Schritte). Jede Runde sieht nur die Nachbarn der zuletzt
 * gefüllten Pixel an. Das ganze Bild je Runde kostete beim Laden 1,1 s (Windows, 31.12.2026); das Ergebnis ist Byte für Byte dasselbe.
 */
export function fuelleFarbe(d: Uint8Array, b: number, h: number, runden: number): void {
  if (runden < 1) return;
  // 0 leer, 1 hat Farbe, 2 kommt dran, 3 Rahmen. Der Rahmen von einem Pixel erspart jede Randabfrage.
  const w = b + 2, deck = new Uint8Array(w * (h + 2)).fill(3);
  for (let y = 0, i = 3; y < h; y++) for (let x = 0, j = (y + 1) * w + 1; x < b; x++, j++, i += 4) deck[j] = d[i] > 0 ? 1 : 0;
  let dran: number[] = [];
  for (let y = 1; y <= h; y++) for (let j = y * w + 1, ende = j + b; j < ende; j++)
    if (deck[j] === 0 && (deck[j - 1] === 1 || deck[j + 1] === 1 || deck[j - w] === 1 || deck[j + w] === 1)) dran.push(j);
  for (let r = 0; dran.length; r++) {
    for (const j of dran) {
      const i = (j - w - 1 - 2 * (Math.floor(j / w) - 1)) * 4; let n = 0, rr = 0, gg = 0, bb = 0;
      if (deck[j - 1] === 1) { n++; rr += d[i - 4]; gg += d[i - 3]; bb += d[i - 2]; }
      if (deck[j + 1] === 1) { n++; rr += d[i + 4]; gg += d[i + 5]; bb += d[i + 6]; }
      if (deck[j - w] === 1) { const o = i - b * 4; n++; rr += d[o]; gg += d[o + 1]; bb += d[o + 2]; }
      if (deck[j + w] === 1) { const o = i + b * 4; n++; rr += d[o]; gg += d[o + 1]; bb += d[o + 2]; }
      d[i] = rr / n; d[i + 1] = gg / n; d[i + 2] = bb / n;
    }
    if (r + 1 >= runden) return;
    for (const j of dran) deck[j] = 1;
    const neu: number[] = [];
    for (const j of dran) for (const k of [j - 1, j + 1, j - w, j + w]) if (deck[k] === 0) { deck[k] = 2; neu.push(k); }
    dran = neu;
  }
}

export interface AlphaMipOptionen {
  /** Schwelle des Alpha-Tests im Material (0…1) — die Kette erhält die Deckung für genau sie. */
  schwelle: number;
  /** Anzahl Stufen (1 = nur volle Auflösung). 0 = vollständige Kette bis 1×1. */
  stufen?: number;
  /** Zeile 0 unten statt oben (wie `flipY` bei geladenen Texturen). */
  spiegelY?: boolean;
  /** Blattatlanten erhalten die Deckung innerhalb jeder Kachel. */
  atlas?: readonly [spalten: number, zeilen: number];
}

/** Zählt Alpha pro Kachel einmal. So bleibt ein lichter Zweig auch in
 * groben Mipstufen licht, wenn in der Nachbarkachel dichtes Laub liegt. */
function kachelAlpha(q: Uint8Array, breite: number, x0: number, y0: number, b: number, h: number, hist: Uint32Array) {
  hist.fill(0);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + b; x++) hist[q[(y * breite + x) * 4 + 3]]++;
}

function atlasAlphaMips(q: Uint8Array<ArrayBuffer>, b: number, h: number, spalten: number, zeilen: number,
  schwelle: number, stufen: number) {
  const kette: MipStufe[] = [{data: q, width: b, height: h}];
  const soll = new Float64Array(spalten * zeilen), histogramm = new Uint32Array(256);
  const grenze = THREE.MathUtils.clamp(Math.ceil(schwelle * 255), 1, 255);
  const kb = b / spalten, kh = h / zeilen;
  for (let j = 0; j < zeilen; j++) for (let i = 0; i < spalten; i++) {
    kachelAlpha(q, b, i * kb, j * kh, kb, kh, histogramm);
    let deckend = 0;
    for (let a = grenze; a < 256; a++) deckend += histogramm[a];
    soll[j * spalten + i] = deckend / (kb * kh);
  }
  while (kette.length < stufen && (b % (spalten * 2)) === 0 && (h % (zeilen * 2)) === 0) {
    const naechste = halbiere(q, b, h);
    b >>= 1; h >>= 1;
    q = naechste;
    const bA = b / spalten, hA = h / zeilen, aus = new Uint8Array(q);
    for (let j = 0; j < zeilen; j++) for (let i = 0; i < spalten; i++) {
      const x0 = i * bA, y0 = j * hA;
      kachelAlpha(q, b, x0, y0, bA, hA, histogramm);
      const ziel = Math.round(soll[j * spalten + i] * bA * hA);
      let a = 255, deckend = histogramm[a];
      // Das Histogramm legt die Alphagrenze für die gewünschte Zahl an
      // deckenden Texeln fest. Gleiche Alpha-Werte bleiben zusammen.
      if (ziel > 0) {
        while (a > 1 && deckend < ziel) deckend += histogramm[--a];
        if (deckend - ziel > ziel - (deckend - histogramm[a])) a++;
      } else {
        while (a > 1 && !histogramm[a]) a--;
        a++;
      }
      const skala = THREE.MathUtils.clamp((grenze + 1e-4) / a, 1 / HOCH, ziel > 0 ? HOCH : 1);
      for (let y = y0; y < y0 + hA; y++) for (let x = x0; x < x0 + bA; x++) {
        const index = (y * b + x) * 4 + 3;
        aus[index] = Math.min(255, q[index] * skala);
      }
    }
    kette.push({data: aus, width: b, height: h});
  }
  return kette;
}

/** Ein Bild laden und als RGBA lesen, Farbe nach aussen gefüllt. */
export async function ladeRgba(url: string, randfarbeFuellen = true): Promise<{ data: Uint8Array<ArrayBuffer>; b: number; h: number }> {
  const bild = await fetch(url).then((r) => r.blob()).then((bl) => createImageBitmap(bl, { premultiplyAlpha: 'none' }));
  const c = document.createElement('canvas');
  c.width = bild.width; c.height = bild.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bild, 0, 0);
  const data = new Uint8Array(c.width * c.height * 4);
  data.set(g.getImageData(0, 0, c.width, c.height).data);
  if (randfarbeFuellen) fuelleFarbe(data, c.width, c.height, 4);
  bild.close();
  return { data, b: c.width, h: c.height };
}

/** Mip-Kette bauen und in `ziel` einsetzen (Grösse darf von der des Platzhalters abweichen). */
export function setzeAlphaMips(
  ziel: THREE.DataTexture, roh: Uint8Array<ArrayBuffer>, b: number, h: number, opt: AlphaMipOptionen,
): void {
  let ist = roh;
  if (opt.spiegelY) {
    ist = new Uint8Array(roh.length);
    for (let y = 0; y < h; y++) ist.set(roh.subarray(y * b * 4, (y + 1) * b * 4), (h - 1 - y) * b * 4);
  }
  const volle = Math.floor(Math.log2(Math.min(b, h))) + 1;
  const stufen = Math.min(opt.stufen || volle, volle);
  const raster = opt.atlas;
  if (raster && raster.every(n => Number.isInteger(n) && n > 0) && b % raster[0] === 0 && h % raster[1] === 0) {
    uebernehmeStufen(ziel, atlasAlphaMips(ist, b, h, raster[0], raster[1], opt.schwelle, stufen));
    return;
  }
  const sollDeckung = deckung(ist, opt.schwelle);
  const kette: { data: Uint8Array<ArrayBuffer>; width: number; height: number }[] = [];
  let bb = b, hh = h;
  for (let s = 0; s < stufen; s++) {
    let aus = ist;
    if (s > 0) {
      let lo = 1, hi = HOCH;
      for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (deckung(ist, opt.schwelle, mid) < sollDeckung) lo = mid; else hi = mid; }
      aus = new Uint8Array(ist);
      for (let i = 3; i < aus.length; i += 4) aus[i] = Math.min(255, ist[i] * hi);
    }
    kette.push({ data: aus, width: bb, height: hh });
    ist = halbiere(ist, bb, hh); bb = Math.max(1, bb >> 1); hh = Math.max(1, hh >> 1);
  }
  uebernehmeStufen(ziel, kette);
}

type MipStufe = { data: Uint8Array<ArrayBuffer>; width: number; height: number };

function uebernehmeStufen(ziel: THREE.DataTexture, kette: MipStufe[]): void {
  ziel.dispose();   // andere Grösse als der 1×1-Platzhalter: der GPU-Speicher wird neu angelegt
  ziel.image = kette[0];
  ziel.mipmaps = kette;
  ziel.generateMipmaps = false;
  ziel.minFilter = THREE.LinearMipmapLinearFilter;
  ziel.magFilter = THREE.LinearFilter;
  ziel.needsUpdate = true;
}

/** Flächenfilter für gescanntes Gras: lineare, mit der Deckung gewichtete Lichtmenge.
 * Die GPU decodiert sRGB vor der Interpolation. Beide Grasmaterialien teilen das
 * Ergebnis anschließend durch Alpha, um die beleuchtbare Blattfarbe zu erhalten.
 * Der übergebene Bildpuffer wird als Stufe null wiederverwendet.
 */
export function setzeHorstMips(
  ziel: THREE.DataTexture, roh: Uint8Array<ArrayBuffer>, breite: number, hoehe: number, stufen: number,
): void {
  const linear = Float32Array.from({ length: 256 }, (_, i) => {
    const s = i / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  const srgb = Uint8Array.from({ length: 65536 }, (_, i) => {
    const l = i / 65535;
    return Math.round(255 * (l <= .0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - .055));
  });
  const gewichtet = new Uint8Array(256 * 256);
  for (let alpha = 0; alpha < 256; alpha++)
    for (let c = 0; c < 256; c++) gewichtet[alpha * 256 + c] = srgb[Math.round(linear[c] * alpha * 257)];
  for (let i = 0; i < roh.length; i += 4) {
    const zeile = roh[i + 3] * 256;
    for (let c = 0; c < 3; c++) roh[i + c] = gewichtet[zeile + roh[i + c]];
  }
  const kette = [{ data: roh, width: breite, height: hoehe }];
  while (kette.length < stufen && (breite > 1 || hoehe > 1)) {
    const quelle = kette[kette.length - 1].data;
    const b = Math.max(1, breite >> 1), h = Math.max(1, hoehe >> 1), data = new Uint8Array(b * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
      const a = (2 * y * breite + 2 * x) * 4;
      const rechts = a + (breite > 1 ? 4 : 0), unten = a + (hoehe > 1 ? breite * 4 : 0);
      const diagonal = unten + rechts - a, zielpixel = (y * b + x) * 4;
      for (let c = 0; c < 3; c++) {
        const summe = linear[quelle[a + c]] + linear[quelle[rechts + c]]
          + linear[quelle[unten + c]] + linear[quelle[diagonal + c]];
        data[zielpixel + c] = srgb[Math.round(summe * (65535 / 4))];
      }
      data[zielpixel + 3] = Math.round((quelle[a + 3] + quelle[rechts + 3] + quelle[unten + 3] + quelle[diagonal + 3]) / 4);
    }
    kette.push({ data, width: b, height: h }); breite = b; hoehe = h;
  }
  uebernehmeStufen(ziel, kette);
}

/** Durchsichtiger 1×1-Platzhalter: bis das Bild da ist, bleibt die Karte unsichtbar statt kaputt. */
export function leereKarte(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}
