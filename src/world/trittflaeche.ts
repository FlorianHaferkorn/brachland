/** Gemeinsame Trittfläche der Figuren: Terrain und tatsächlich gezeichnete Straßen-/Gehwegdreiecke. */
import type { BufferGeometry } from 'three';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';

const modelle = new WeakMap<BufferGeometry, ReturnType<typeof indiziere>>();
const felder = new WeakMap<HoehenFeld, ReturnType<typeof neuerBoden>>();

function indiziere(g: BufferGeometry, fachweite = 4) {
  const p = g.getAttribute('position'), index = g.index;
  const raster = new Map<number, Map<number, number[]>>();
  const ecken = (i: number) => index ? index.getX(i) : i;
  for (let i = 0, ende = index?.count ?? p.count; i < ende; i += 3) {
    const a = ecken(i), b = ecken(i + 1), c = ecken(i + 2);
    const ax = p.getX(a), bx = p.getX(b), cx = p.getX(c), az = p.getZ(a), bz = p.getZ(b), cz = p.getZ(c);
    for (let x = Math.floor(Math.min(ax,bx,cx)/fachweite); x <= Math.floor(Math.max(ax,bx,cx)/fachweite); x++) {
      let zeile = raster.get(x);
      if (!zeile) raster.set(x, zeile = new Map());
      for (let z = Math.floor(Math.min(az,bz,cz)/fachweite); z <= Math.floor(Math.max(az,bz,cz)/fachweite); z++) {
        let fach = zeile.get(z);
        if (!fach) zeile.set(z, fach = []);
        fach.push(i);
      }
    }
  }
  return (x: number, z: number, h: number) => {
    const fach = raster.get(Math.floor(x/fachweite))?.get(Math.floor(z/fachweite));
    if (!fach) return h;
    for (const i of fach) {
      const a = ecken(i), b = ecken(i+1), c = ecken(i+2);
      const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b)-ax, bz = p.getZ(b)-az, cx = p.getX(c)-ax, cz = p.getZ(c)-az;
      const det = bx*cz-bz*cx;
      if (Math.abs(det) < 1e-9) continue; // senkrechte Bordflanke
      const u = ((x-ax)*cz-(z-az)*cx)/det, v = (bx*(z-az)-bz*(x-ax))/det;
      if (u >= -1e-7 && v >= -1e-7 && u+v <= 1.0000001)
        h = Math.max(h, p.getY(a) + u*(p.getY(b)-p.getY(a)) + v*(p.getY(c)-p.getY(a)));
    }
    return h;
  };
}
function neuerBoden(feld: HoehenFeld) {
  const aktiv = new Set<readonly BufferGeometry[]>();
  const nachbarn: BufferGeometry[] = [];
  let zuletztX = NaN, zuletztZ = NaN;
  const nah = (x: number, z: number) => {
    const ix = Math.floor(x / 16), iz = Math.floor(z / 16);
    if (ix === zuletztX && iz === zuletztZ) return nachbarn;
    zuletztX = ix; zuletztZ = iz;
    nachbarn.length = 0;
    for (const gruppe of aktiv) for (const g of gruppe) {
      const box = g.boundingBox!;
      if (box.max.x >= ix*16 && box.min.x <= (ix+1)*16 && box.max.z >= iz*16 && box.min.z <= (iz+1)*16) nachbarn.push(g);
    }
    return nachbarn;
  };
  // Die drei exakten Höhen der Gitterecken wiederverwenden, wenn mehrere Sohlenpunkte dieselbe Zelle treffen.
  const xCache = new Float64Array(16).fill(NaN), zCache = new Float64Array(16), hCache = new Float64Array(16);
  let stelle = 0;
  const raster = { ...feld, hoehe(x: number, z: number) {
    for (let i = 0; i < xCache.length; i++) if (xCache[i] === x && zCache[i] === z) return hCache[i];
    const h = feld.hoehe(x,z);
    xCache[stelle] = x; zCache[stelle] = z; hCache[stelle] = h;
    stelle = (stelle+1) % xCache.length;
    return h;
  } };
  return {
    anmelden(flaechen: readonly BufferGeometry[], vermessen = false) {
      for (const g of flaechen) {
        if (!g.boundingBox) g.computeBoundingBox();
        // Der vermessene Straßenkörper enthält Bord- und Einfahrtsdreiecke im
        // Dezimeterbereich. Beim Laden indizieren, bevor die erste Sohle ihn berührt.
        if (vermessen && !modelle.has(g)) modelle.set(g, indiziere(g, 1));
      }
      aktiv.add(flaechen); zuletztX = NaN;
      return () => { aktiv.delete(flaechen); zuletztX = NaN; };
    },
    hoehe(x: number, z: number) {
      let h = hoeheAufFlaeche(raster, x, z);
      for (const g of nah(x,z)) {
        const box = g.boundingBox!;
        if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
        let query = modelle.get(g);
        if (!query) modelle.set(g, query = indiziere(g));
        h = query(x, z, h);
      }
      return h;
    },
  };
}
export function trittflaeche(feld: HoehenFeld) {
  let boden = felder.get(feld);
  if (!boden) felder.set(feld, boden = neuerBoden(feld));
  return boden;
}
