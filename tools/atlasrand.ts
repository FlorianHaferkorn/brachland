/**
 * BRACHLAND — Leerraum in Texturatlanten auffüllen (D741).
 *
 * Zwischen den UV-Inseln eines Scans liegt meist Schwarz. In der Entfernung mittelt die Grafikkarte über viele Texel
 * und zieht dieses Schwarz in schmale Halme und Blätter hinein: Gras wird dunkel, seine Normale kippt weg. Das
 * Werkzeug setzt Farbe, Normale und Rauheit der Inseln nach aussen fort. Im Innern der Inseln ändert sich nichts
 * ausser der erneuten WebP-Kompression, am Rand verschwindet der dunkle Saum von einem Texel; Geometrie, Lagen und Alphamaske bleiben gleich.
 *
 *   npx tsx tools/atlasrand.ts --pruefe public/bauten-ziel/*.glb     nur messen
 *   npx tsx tools/atlasrand.ts public/bauten-ziel/felsmulde-pflanzen.glb
 */
import { NodeIO, type Document, type Material, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Ab dieser relativen Abweichung der Farbe in Mip-Stufe 4 wird neu geschrieben. */
export const SCHWELLE = .06;
const linear = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
const zuSrgb = (v: number) => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055));

export interface Bild { b: number; h: number; daten: Float32Array }

/** Deckt alle Texel ab, deren Mitte in einem UV-Dreieck liegt, dazu die drei Ecken (für Dreiecke unter einem Texel). */
export function deckeAb(maske: Uint8Array, b: number, h: number, uv: ArrayLike<number>) {
  const setze = (x: number, y: number) => { maske[((y % h + h) % h) * b + (x % b + b) % b] = 1; };
  for (let i = 0; i + 5 < uv.length; i += 6) {
    const [ax, ay, bx, by, cx, cy] = [uv[i]! * b, uv[i + 1]! * h, uv[i + 2]! * b, uv[i + 3]! * h, uv[i + 4]! * b, uv[i + 5]! * h];
    setze(Math.floor(ax), Math.floor(ay)); setze(Math.floor(bx), Math.floor(by)); setze(Math.floor(cx), Math.floor(cy));
    const f = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!f) continue;
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++)
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
        const px = x + .5, py = y + .5;
        const u = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / f, v = ((cx - bx) * (py - by) - (cy - by) * (px - bx)) / f;
        if (u >= 0 && v >= 0 && u + v <= 1) setze(x, y);
      }
  }
}

/** Nimmt schwarzen Leerraum und den einen Texel Saum daneben, der schon damit vermischt ist, aus der Maske. */
export function ohneSchwarz(maske: Uint8Array, b: number, h: number, istSchwarz: (i: number) => boolean) {
  const schwarz = Uint8Array.from(maske, (_, i) => Number(istSchwarz(i)));
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    const i = y * b + x;
    if (maske[i] && (schwarz[i] || (x && schwarz[i - 1]) || (x < b - 1 && schwarz[i + 1]) || (y && schwarz[i - b]) || (y < h - 1 && schwarz[i + b]))) maske[i] = 0;
  }
}

/** Setzt die drei Farbkanäle ausserhalb der Maske aus den nächstgröberen Mittelwerten der Maske fort. */
export function fuelleRand(bild: Bild, maske: Uint8Array): void {
  const stufen: { b: number; h: number; farbe: Float32Array; g: Float32Array }[] = [];
  let farbe = new Float32Array(bild.daten.length), g = Float32Array.from(maske);
  for (let i = 0; i < maske.length; i++) if (maske[i]) for (let c = 0; c < 3; c++) farbe[i * 3 + c] = bild.daten[i * 3 + c]!;
  let { b, h } = bild;
  stufen.push({ b, h, farbe, g });
  while (b > 1 || h > 1) {
    const nb = Math.max(1, b >> 1), nh = Math.max(1, h >> 1), nf = new Float32Array(nb * nh * 3), ng = new Float32Array(nb * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nb; x++) {
      const k = y * nb + x;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const q = Math.min(h - 1, y * 2 + dy) * b + Math.min(b - 1, x * 2 + dx), w = g[q]!;
        if (!w) continue;
        ng[k] += w; for (let c = 0; c < 3; c++) nf[k * 3 + c] += farbe[q * 3 + c]! * w;
      }
      if (ng[k]) { for (let c = 0; c < 3; c++) nf[k * 3 + c] /= ng[k]!; ng[k] = Math.min(1, ng[k]!); }
    }
    b = nb; h = nh; farbe = nf; g = ng; stufen.push({ b, h, farbe, g });
  }
  for (let s = stufen.length - 2; s >= 0; s--) {
    const fein = stufen[s]!, grob = stufen[s + 1]!;
    for (let y = 0; y < fein.h; y++) for (let x = 0; x < fein.b; x++) {
      const k = y * fein.b + x;
      if (fein.g[k]) continue;
      const q = Math.min(grob.h - 1, y >> 1) * grob.b + Math.min(grob.b - 1, x >> 1);
      for (let c = 0; c < 3; c++) fein.farbe[k * 3 + c] = grob.farbe[q * 3 + c]!;
      fein.g[k] = 1;
    }
  }
  for (let i = 0; i < maske.length; i++) if (!maske[i]) for (let c = 0; c < 3; c++) bild.daten[i * 3 + c] = stufen[0]!.farbe[i * 3 + c]!;
}

/** Mittlere Farbe der abgedeckten Fläche, in der Mip-Stufe `stufe` gelesen (gewichtet mit den Texeln der Maske). */
export function mittel(bild: Bild, maske: Uint8Array, stufe: number): [number, number, number] {
  let { b, h, daten } = bild;
  for (let s = 0; s < stufe && b > 1 && h > 1; s++) {
    const nb = b >> 1, nh = h >> 1, n = new Float32Array(nb * nh * 3);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nb; x++) for (let c = 0; c < 3; c++)
      n[(y * nb + x) * 3 + c] = (daten[(2 * y * b + 2 * x) * 3 + c]! + daten[(2 * y * b + 2 * x + 1) * 3 + c]!
        + daten[((2 * y + 1) * b + 2 * x) * 3 + c]! + daten[((2 * y + 1) * b + 2 * x + 1) * 3 + c]!) / 4;
    daten = n; b = nb; h = nh;
  }
  const r: [number, number, number] = [0, 0, 0]; let g = 0;
  for (let y = 0; y < bild.h; y++) for (let x = 0; x < bild.b; x++) if (maske[y * bild.b + x]) {
    const k = (Math.min(h - 1, Math.floor(y * h / bild.h)) * b + Math.min(b - 1, Math.floor(x * b / bild.b))) * 3;
    for (let c = 0; c < 3; c++) r[c] += daten[k + c]!; g++;
  }
  return g ? r.map(x => x / g) as [number, number, number] : r;
}

interface Nutzung { art: 'farbe' | 'daten'; ordnung: number; materialien: Material[] }

function nutzungen(doc: Document) {
  const je = new Map<Texture, Nutzung>();
  const merke = (t: Texture | null, art: Nutzung['art'], ordnung: number, m: Material) => {
    if (!t) return;
    const n = je.get(t) ?? { art, ordnung, materialien: [] };
    if (n.ordnung !== ordnung) throw Error(`${m.getName()}: eine Textur mit zwei UV-Sätzen`);
    n.materialien.push(m); je.set(t, n);
  };
  for (const m of doc.getRoot().listMaterials()) {
    merke(m.getBaseColorTexture(), 'farbe', m.getBaseColorTextureInfo()?.getTexCoord() ?? 0, m);
    merke(m.getNormalTexture(), 'daten', m.getNormalTextureInfo()?.getTexCoord() ?? 0, m);
    merke(m.getMetallicRoughnessTexture(), 'daten', m.getMetallicRoughnessTextureInfo()?.getTexCoord() ?? 0, m);
  }
  return je;
}

export async function bearbeite(datei: string, schreiben: boolean): Promise<string[]> {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(datei), zeilen: string[] = [];
  const je = nutzungen(doc), masken = new Map<Material, { maske: Uint8Array; befund: boolean }>();
  let geaendert = 0;
  // Farbe zuerst: Bei Alphamasken zählt nur der sichtbare Teil der Karte, auch für Normale und Rauheit.
  for (const [textur, n] of [...je].sort((a, b) => Number(b[1].art === 'farbe') - Number(a[1].art === 'farbe'))) {
    const { data, info } = await sharp(Buffer.from(textur.getImage()!)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: b, height: h } = info, maske = new Uint8Array(b * h);
    for (const netz of doc.getRoot().listMeshes()) for (const p of netz.listPrimitives()) {
      if (!n.materialien.includes(p.getMaterial()!)) continue;
      const uv = p.getAttribute(`TEXCOORD_${n.ordnung}`), ix = p.getIndices();
      if (!uv) continue;
      const anzahl = ix ? ix.getCount() : uv.getCount(), liste = new Float32Array(anzahl * 2), e: number[] = [];
      for (let i = 0; i < anzahl; i++) { uv.getElement(ix ? ix.getScalar(i) : i, e); liste[i * 2] = e[0]!; liste[i * 2 + 1] = e[1]!; }
      deckeAb(maske, b, h, liste);
    }
    const farbe = masken.get(n.materialien[0]!);
    if (n.art === 'farbe') {
      if (n.materialien.some(m => m.getAlphaMode() !== 'OPAQUE')) for (let i = 0; i < maske.length; i++) if (data[i * 4 + 3]! < 128) maske[i] = 0;
      ohneSchwarz(maske, b, h, i => Math.max(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!) < 10);
      for (const m of n.materialien) masken.set(m, { maske, befund: false });
    } else if (farbe?.maske.length === maske.length) maske.set(farbe.maske);
    const belegt = maske.reduce((s, x) => s + x, 0) / maske.length;
    if (!belegt || belegt > .995) continue;
    const bild: Bild = { b, h, daten: new Float32Array(b * h * 3) };
    for (let i = 0; i < b * h; i++) for (let c = 0; c < 3; c++) bild.daten[i * 3 + c] = n.art === 'farbe' ? linear[data[i * 4 + c]!]! : data[i * 4 + c]! / 255;
    const nah = mittel(bild, maske, 0), fern = mittel(bild, maske, 4);
    // Farbe relativ, Datenkarten absolut: In einer Normalkarte ist .5 die Null.
    const fehler = Math.max(...nah.map((v, c) => Math.abs(fern[c]! - v) / (n.art === 'farbe' ? Math.max(v, .01) : 1)));
    if (n.art === 'farbe' ? fehler < SCHWELLE : fehler < SCHWELLE / 2 && !farbe?.befund) continue;
    if (n.art === 'farbe') for (const m of n.materialien) masken.get(m)!.befund = true;
    fuelleRand(bild, maske);
    const danach = mittel(bild, maske, 4), z = (v: number[]) => v.map(x => x.toFixed(3)).join('/');
    zeilen.push(`  ${n.materialien[0]!.getName()} ${n.art} ${b}px belegt ${(belegt * 100).toFixed(0)} % · nah ${z(nah)} · Mip 4 ${z(fern)} → ${z(danach)}`);
    if (!schreiben) continue;
    for (let i = 0; i < b * h; i++) if (!maske[i]) for (let c = 0; c < 3; c++) {
      const v = bild.daten[i * 3 + c]!; data[i * 4 + c] = n.art === 'farbe' ? zuSrgb(v) : Math.round(v * 255);
    }
    let durchsichtig = false;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { durchsichtig = true; break; }
    const roh = sharp(data, { raw: { width: b, height: h, channels: 4 } });
    // `exact` behält die Farbe unter durchsichtigen Texeln; ohne den Schalter setzt WebP sie wieder auf Schwarz.
    textur.setImage(new Uint8Array(await (durchsichtig ? roh : roh.removeAlpha()).webp({ quality: 88, alphaQuality: 100, exact: true, effort: 5 }).toBuffer())).setMimeType('image/webp');
    geaendert++;
  }
  if (schreiben && geaendert) await io.write(datei, doc);
  return zeilen;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), pruefe = args.includes('--pruefe'), dateien = args.filter(a => !a.startsWith('--'));
  if (!dateien.length) throw Error('Mindestens eine GLB-Datei angeben.');
  let befunde = 0;
  for (const d of dateien) {
    const vorher = statSync(d).size, z = await bearbeite(d, !pruefe);
    befunde += z.length;
    if (z.length) console.log(`${d}${pruefe ? '' : ` ${(vorher / 1048576).toFixed(2)} → ${(statSync(d).size / 1048576).toFixed(2)} MiB`}\n${z.join('\n')}`);
  }
  console.log(`${dateien.length} Dateien, ${befunde} Texturen mit dunklem oder falschem Rand`);
}
