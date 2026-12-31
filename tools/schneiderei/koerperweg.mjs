/**
 * D1767 · Weg einer Stoffecke vom Körper des Försters zum Körper einer anderen Figur, im ruhenden Stand (m, Spielachsen,
 * vorn −Z). Dieselbe Rechnung wie `weg` in figur.py: Kleidung, die auf dem Körper der Figur gefallen ist, kommt mit
 * grundlage.py in die Lage am Förster, läuft dort durch die Einbaukette und kehrt hiermit genau zurück.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as T from 'three';

const STREUUNG = .030, ZELLE = .050; // m, wie in figur.py
const HAND = /^(hand|index|middle|ring|pinky|thumb)/, ARM = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/;

/** Ecken im Stand und Gewichte aus einem `koerper.glb` von koerper.mjs. Der Stand liegt dort als Formziel. */
export async function standkoerper(datei) {
  const roh = await readFile(datei), n = roh.readUInt32LE(12), j = JSON.parse(roh.subarray(20, 20 + n).toString()), haut = j.meshes[0].primitives[0];
  const feld = k => {
    const a = j.accessors[k], b = j.bufferViews[a.bufferView], ab = 28 + n + (b.byteOffset ?? 0) + (a.byteOffset ?? 0), schritt = b.byteStride ?? 12;
    return Array.from({ length: a.count }, (_, i) => [0, 4, 8].map(k => roh.readFloatLE(ab + i * schritt + k)));
  };
  const p = feld(haut.attributes.POSITION), d = feld(haut.targets[0].POSITION);
  return { P: p.map(([x, y, z], i) => new T.Vector3(-(x + d[i][0]), y + d[i][1], -(z + d[i][2]))), G: haut.extras.gewichte };
}

export async function koerperweg(grund, figur) {
  const [A, B] = [await standkoerper(join(grund, 'koerper.glb')), await standkoerper(join(figur, 'koerper.glb'))];
  assert.equal(A.P.length, B.P.length, 'Körper mit verschiedenen Ecken');
  const anteil = art => A.G.map(g => g.reduce((s, [b, w]) => s + (art.test(b) ? w : 0), 0));
  const hand = anteil(HAND), arm = anteil(ARM), id = (x, y, z) => x + ',' + y + ',' + z;
  const gitter = nur => {
    const m = new Map();
    A.P.forEach((p, i) => { if (!nur(i)) return; const k = id(Math.floor(p.x / ZELLE), Math.floor(p.y / ZELLE), Math.floor(p.z / ZELLE)); if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    return m;
  };
  // Die Hand hängt neben dem Oberschenkel und wandert anders als er. Weste und Hose folgen nur dem Rumpf und den Beinen.
  const felder = [gitter(i => hand[i] < .5), gitter(i => arm[i] < .35)];
  /** `rumpf`: Weste und Hose. */
  return (p, rumpf) => {
    const feld = felder[rumpf ? 1 : 0], k = [p.x, p.y, p.z].map(v => Math.floor(v / ZELLE)), sum = new T.Vector3();
    for (let r = 2; r < 9; r++) {
      sum.set(0, 0, 0); let w = 0;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const i of feld.get(id(k[0] + a, k[1] + b, k[2] + c)) ?? []) {
        const g = Math.exp(-A.P[i].distanceToSquared(p) / (2 * STREUUNG ** 2));
        w += g; sum.addScaledVector(B.P[i], g).addScaledVector(A.P[i], -g);
      }
      if (w > 1e-12) return sum.divideScalar(w);
    }
    throw new Error('Kein Körper bei ' + p.toArray());
  };
}
