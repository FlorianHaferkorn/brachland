/**
 * Modelle beim Bauen verlustfrei packen (D895).
 *
 * Ein Teil der GLB-Dateien liegt mit rohen Eckpunkten vor. Im fertigen Bau (`dist/`) werden deren Puffer mit
 * `EXT_meshopt_compression` gepackt. Jeder Ladeweg des Spiels liest das bereits. `public/` bleibt unberührt, neue Modelle
 * sind ohne Zutun dabei.
 *
 * Verlustfrei heißt hier: Nach dem Packen wird jeder Puffer wieder entpackt und Byte für Byte verglichen. Stimmt einer
 * nicht, bleibt er roh. Es wird nichts gerundet, umsortiert oder weggelassen.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import type { Plugin } from 'vite';

const ERWEITERUNG = 'EXT_meshopt_compression';
interface Ansicht { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number; extensions?: Record<string, unknown> }
interface Gltf {
  buffers?: { byteLength: number; uri?: string; extensions?: Record<string, unknown> }[];
  bufferViews?: Ansicht[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: unknown }[];
  meshes?: { primitives: { indices?: number; mode?: number }[] }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}
const BREITE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TEILE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

export function zerlege(glb: Uint8Array): { json: Gltf; bin: Uint8Array } {
  const sicht = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (sicht.getUint32(0, true) !== 0x46546c67 || sicht.getUint32(4, true) !== 2) throw new Error('kein GLB 2.0');
  const n = sicht.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + n))) as Gltf;
  return { json, bin: 20 + n < glb.byteLength ? glb.subarray(28 + n, 28 + n + sicht.getUint32(20 + n, true)) : new Uint8Array() };
}
function fuege(json: Gltf, bin: Uint8Array): Uint8Array {
  const auf4 = (n: number) => (n + 3) & ~3, text = new TextEncoder().encode(JSON.stringify(json));
  const a = auf4(text.length), b = auf4(bin.length), glb = new Uint8Array(28 + a + b).fill(0x20, 20, 20 + a), sicht = new DataView(glb.buffer);
  [0x46546c67, 2, glb.length, a, 0x4e4f534a].forEach((x, i) => sicht.setUint32(i * 4, x, true));
  glb.set(text, 20);
  sicht.setUint32(20 + a, b, true); sicht.setUint32(24 + a, 0x004e4942, true);
  glb.set(bin, 28 + a);
  return glb;
}

/** Wie eine Pufferansicht gepackt werden kann, oder `null`: Bilder, gemischte und ungerade Ansichten bleiben roh. */
function form(json: Gltf, i: number, indizes: ReadonlySet<number>): { count: number; size: number; mode: 'ATTRIBUTES' | 'INDICES' } | null {
  const v = json.bufferViews![i], nutzer = (json.accessors ?? []).map((a, k) => ({ ...a, k })).filter(a => a.bufferView === i);
  if (!nutzer.length || nutzer.some(a => a.sparse)) return null;
  const alsIndex = nutzer.filter(a => indizes.has(a.k)).length;
  if (alsIndex && alsIndex < nutzer.length) return null;
  const groessen = new Set(nutzer.map(a => v.byteStride ?? BREITE[a.componentType] * TEILE[a.type]));
  if (groessen.size !== 1) return null;
  const size = [...groessen][0], count = v.byteLength / size;
  if (!Number.isInteger(count)) return null;
  if (alsIndex) return size === 2 || size === 4 ? { count, size, mode: 'INDICES' } : null;
  return size % 4 === 0 && size <= 256 ? { count, size, mode: 'ATTRIBUTES' } : null;
}

/** Gepackte Fassung oder dieselbe Datei, wenn nichts zu holen ist oder sie schon gepackt vorliegt. */
export async function packe(glb: Uint8Array): Promise<Uint8Array> {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const { json, bin } = zerlege(glb);
  if (json.extensionsUsed?.includes(ERWEITERUNG) || json.buffers?.length !== 1 || json.buffers[0].uri || !json.bufferViews) return glb;
  const indizes = new Set((json.meshes ?? []).flatMap(m => m.primitives.flatMap(p => p.indices ?? [])));
  const stuecke: Uint8Array[] = [];
  let laenge = 0, ersatz = 0, gepackt = 0;
  const lege = (b: Uint8Array) => { const ab = laenge; stuecke.push(b); laenge = (laenge + b.length + 3) & ~3; return ab; };
  const ansichten = json.bufferViews.map((v, i): Ansicht => {
    const roh = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), f = form(json, i, indizes);
    if (f) {
      // Der Packer verlangt einen eigenen, ausgerichteten Puffer.
      const klein = MeshoptEncoder.encodeGltfBuffer(roh.slice(), f.count, f.size, f.mode, 0), zurueck = new Uint8Array(roh.length);
      MeshoptDecoder.decodeGltfBuffer(zurueck, f.count, f.size, klein, f.mode);
      if (klein.length < roh.length * .95 && Buffer.compare(zurueck, roh) === 0) {
        gepackt++;
        const ab = ersatz; ersatz = (ersatz + v.byteLength + 3) & ~3;
        return { ...v, buffer: 1, byteOffset: ab, extensions: { ...v.extensions,
          [ERWEITERUNG]: { buffer: 0, byteOffset: lege(klein), byteLength: klein.length, byteStride: f.size, count: f.count, mode: f.mode } } };
      }
    }
    return { ...v, byteOffset: lege(roh) };
  });
  if (!gepackt) return glb;
  const neu = new Uint8Array(laenge);
  let ab = 0;
  for (const s of stuecke) { neu.set(s, ab); ab = (ab + s.length + 3) & ~3; }
  const mit = (l: string[] | undefined) => [...(l ?? []), ERWEITERUNG];
  const fertig = fuege({ ...json, bufferViews: ansichten, extensionsUsed: mit(json.extensionsUsed), extensionsRequired: mit(json.extensionsRequired),
    buffers: [{ byteLength: laenge }, { byteLength: ersatz, extensions: { [ERWEITERUNG]: { fallback: true } } }] }, neu);
  return fertig.length < glb.length ? fertig : glb;
}

/** Vite: nach dem Schreiben und vor der Liste des Offline-Speichers, sonst passen deren Prüfsummen nicht. */
export function modellpacken(): Plugin {
  let ziel = 'dist';
  return {
    name: 'brachland-modellpacken', apply: 'build', enforce: 'post',
    configResolved(c) { ziel = c.build.outDir; },
    async writeBundle() {
      let vorher = 0, nachher = 0, zahl = 0;
      for (const name of readdirSync(ziel, { recursive: true, encoding: 'utf8' })) {
        if (!name.endsWith('.glb')) continue;
        const pfad = join(ziel, name), alt = readFileSync(pfad), neu = await packe(alt);
        if (neu === alt) continue;
        writeFileSync(pfad, neu); zahl++; vorher += alt.length; nachher += neu.length;
      }
      console.log(`Modelle gepackt: ${zahl}, ${(vorher / 1e6).toFixed(2)} → ${(nachher / 1e6).toFixed(2)} MB`);
    },
  };
}
