import * as THREE from 'three';
import { bergfarbe } from './fernland.js';
import { KACHEL, LOD_STUFEN, type HoehenFeld, type Kachel } from './lod.js';
import { MASSSTAB } from './terrain.js';

/** Das Relief innerhalb der Region, jenseits der jeweils freigegebenen Bodenkacheln.
 * Ein gemeinsames Gitter mit der Schrittweite und der Diagonale der äußeren Nahstufe.
 * Keine zweite Bodenquelle, keine Kollision und keine Neuberechnung beim Gehen. */
export function baueZwischenland(feld: Pick<HoehenFeld, 'breiteMeter' | 'tiefeMeter' | 'hoehe'>, minimum: number) {
  const { breiteMeter: b, tiefeMeter: t } = feld;
  const schritt = LOD_STUFEN[3].schritt;
  const n = KACHEL / schritt;
  const nx = Math.ceil(b / KACHEL), nz = Math.ceil(t / KACHEL);
  const sx = Math.ceil(b / schritt), sz = Math.ceil(t / schritt);
  const spalten = sx + 1, anzahl = spalten * (sz + 1);
  const ort = new Float32Array(anzahl * 3), farben = new Float32Array(anzahl * 3);
  const farbe = new THREE.Color();
  for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) {
    const x = Math.min(b, i * schritt) - b / 2, z = Math.min(t, j * schritt) - t / 2;
    const h = feld.hoehe(x, z), p = 3 * (j * spalten + i);
    ort[p] = x; ort[p + 1] = h; ort[p + 2] = z;
    bergfarbe(minimum + h * MASSSTAB.stauchung / MASSSTAB.ueberhoehung, farbe).toArray(farben, p);
  }
  // Ein fester Indexbereich je Kachel. Nicht belegte Restzellen am Regionsrand
  // sowie die von Nahkacheln übernommenen Flächen enthalten nur Nullindizes.
  const block = n * n * 6;
  const voll = new (anzahl < 65535 ? Uint16Array : Uint32Array)(nx * nz * block);
  for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) {
    const k = Math.floor(j / n) * nx + Math.floor(i / n);
    const p = k * block + (j % n * n + i % n) * 6, a = j * spalten + i;
    voll[p] = a; voll[p + 1] = a + spalten; voll[p + 2] = a + 1;
    voll[p + 3] = a + 1; voll[p + 4] = a + spalten; voll[p + 5] = a + spalten + 1;
  }
  const geo = new THREE.BufferGeometry();
  const index = new THREE.BufferAttribute(voll.slice(), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', new THREE.BufferAttribute(ort, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const belegt = new Uint8Array(nx * nz), neu = belegt.slice();
  function uebernehme(nah: readonly Kachel[]) {
    neu.fill(0);
    for (const k of nah) neu[k.iz * nx + k.ix] = 1;
    let geaendert = false;
    for (let k = 0; k < belegt.length; k++) {
      if (neu[k] === belegt[k]) continue;
      const p = k * block;
      if (neu[k]) index.array.fill(0, p, p + block);
      else index.array.set(voll.subarray(p, p + block), p);
      index.addUpdateRange(p, block);
      belegt[k] = neu[k];
      geaendert = true;
    }
    if (geaendert) index.needsUpdate = true;
  }
  // Die Innenkante des Fernrings muss auch zwischen zwei Knoten auf genau
  // derselben Geraden liegen. Das feinere DEM dort erneut zu lesen erzeugt Risse.
  function randhoehe(x: number, z: number) {
    const u = THREE.MathUtils.clamp(x + b / 2, 0, b), v = THREE.MathUtils.clamp(z + t / 2, 0, t);
    const i = Math.min(sx - 1, Math.floor(u / schritt)), j = Math.min(sz - 1, Math.floor(v / schritt));
    const a = (u - i * schritt) / Math.min(schritt, b - i * schritt);
    const c = (v - j * schritt) / Math.min(schritt, t - j * schritt);
    const p = 3 * (j * spalten + i) + 1, q = p + spalten * 3;
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(ort[p], ort[p + 3], a),
      THREE.MathUtils.lerp(ort[q], ort[q + 3], a), c);
  }
  return { geo, uebernehme, randhoehe, schritt };
}
