/**
 * BRACHLAND — ungebackene Texel schließen (D1721).
 * Flächen unter etwa einem Texel trifft beim Backen in Blender kein Abtastpunkt, dort bleibt das Bild schwarz. Im Spiel
 * stehen dann schwarze Ziegelkanten auf dem Dach, dazu Rauheit 0 und eine ungültige Normale. Die Lücken bekommen
 * hier den gewichteten Mittelwert ihrer gebackenen Umgebung (Push-Pull über eine Bildpyramide), Normalen zeigen gerade.
 */
import type { Document, Texture } from '@gltf-transform/core';
import sharp from 'sharp';

/** `leer[i] = 1`, wo nichts gebacken wurde. Verändert nur diese Texel. */
export function schliesse(bild: Uint8Array, breite: number, hoehe: number, leer: Uint8Array): void {
  type Stufe = { b: number; h: number; f: Float32Array; g: Float32Array };
  const f0 = new Float32Array(breite * hoehe * 3), g0 = new Float32Array(breite * hoehe);
  for (let i = 0; i < leer.length; i++) if (!leer[i]) { g0[i] = 1; for (let c = 0; c < 3; c++) f0[3 * i + c] = bild[3 * i + c]; }
  const stufen: Stufe[] = [{ b: breite, h: hoehe, f: f0, g: g0 }];
  for (let s = stufen[0]; s.b > 1 || s.h > 1; s = stufen.at(-1)!) {
    const b = Math.ceil(s.b / 2), h = Math.ceil(s.h / 2), f = new Float32Array(b * h * 3), g = new Float32Array(b * h);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.b; x++) {
      const i = y * s.b + x, j = (y >> 1) * b + (x >> 1), w = s.g[i];
      g[j] += w; for (let c = 0; c < 3; c++) f[3 * j + c] += w * s.f[3 * i + c];
    }
    for (let j = 0; j < g.length; j++) if (g[j] > 0) { for (let c = 0; c < 3; c++) f[3 * j + c] /= g[j]; g[j] = Math.min(1, g[j]); }
    stufen.push({ b, h, f, g });
  }
  for (let n = stufen.length - 2; n >= 0; n--) {
    const s = stufen[n], o = stufen[n + 1];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.b; x++) {
      const i = y * s.b + x; if (s.g[i] > 0) continue;
      const j = (y >> 1) * o.b + (x >> 1); s.g[i] = 1;
      for (let c = 0; c < 3; c++) s.f[3 * i + c] = o.f[3 * j + c];
    }
  }
  for (let i = 0; i < leer.length; i++) if (leer[i]) for (let c = 0; c < 3; c++) bild[3 * i + c] = Math.round(f0[3 * i + c]);
}

const roh = async (daten: Uint8Array) => {
  const { data, info } = await sharp(daten).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw Error('Textur hat ' + info.channels + ' Kanäle');
  return { bild: new Uint8Array(data), b: info.width, h: info.height };
};
const png = (bild: Uint8Array, b: number, h: number) => sharp(bild, { raw: { width: b, height: h, channels: 3 } }).png({ compressionLevel: 3 }).toBuffer();

/** Schließt Farbe, Rauheit und Normale je Werkstoff. Maßgeblich ist, wo die Farbe exakt schwarz blieb. `quelle` ersetzt ein Bild vor dem Schließen. */
export const texturluecken = (quelle?: (t: Texture) => Uint8Array | undefined) => async (doc: Document): Promise<void> => {
  const fertig = new Set<Texture>();
  for (const m of doc.getRoot().listMaterials()) {
    const farbe = m.getBaseColorTexture();
    if (!farbe || fertig.has(farbe)) continue;
    const lies = (t: Texture) => roh(quelle?.(t) ?? t.getImage()!);
    const f = await lies(farbe), leer = new Uint8Array(f.b * f.h);
    let zahl = 0;
    for (let i = 0; i < leer.length; i++) if (!(f.bild[3 * i] | f.bild[3 * i + 1] | f.bild[3 * i + 2])) { leer[i] = 1; zahl++; }
    if (!zahl || zahl === leer.length) continue;
    const setze = async (t: Texture, x: { bild: Uint8Array; b: number; h: number }) => { t.setImage(await png(x.bild, x.b, x.h)).setMimeType('image/png'); fertig.add(t); };
    schliesse(f.bild, f.b, f.h, leer); await setze(farbe, f);
    const rau = m.getMetallicRoughnessTexture(), normal = m.getNormalTexture();
    if (rau && !fertig.has(rau)) { const r = await lies(rau); if (r.b === f.b && r.h === f.h) { schliesse(r.bild, r.b, r.h, leer); await setze(rau, r); } }
    if (normal && !fertig.has(normal)) {
      const n = await lies(normal);
      if (n.b === f.b && n.h === f.h) { for (let i = 0; i < leer.length; i++) if (leer[i]) n.bild.set([128, 128, 255], 3 * i); await setze(normal, n); }
    }
    console.log(`Lücken geschlossen: ${farbe.getName() || m.getName()} · ${(100 * zahl / leer.length).toFixed(1)} % der Texel`);
  }
};
