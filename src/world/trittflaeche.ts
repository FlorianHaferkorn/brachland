/** Gemeinsame Trittfläche der Figuren: Terrain und tatsächlich gezeichnete Straßen-/Gehwegdreiecke. */
import { BACHWERTE } from '../engine/bachfein.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { BufferAttribute, BufferGeometry, type Matrix4 } from 'three';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';

const modelle = new WeakMap<BufferGeometry, ReturnType<typeof indiziere>>();
const felder = new WeakMap<HoehenFeld, ReturnType<typeof neuerBoden>>();

/** Materialkennung aus wasserlauf.w, nur auf Wunsch am Aufsetzpunkt. */
export interface Wasserprobe { kennung?: number }

export function indiziere(g: BufferGeometry, fachweite = 4) {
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
  const lauf = PHYSIK_AKTIV ? g.getAttribute('wasserlauf') : undefined;
  const gang = BACHFEIN.pegel && g.getAttribute('bachgang');
  const film = gang && g.getAttribute('wasserlauf');
  const profil = gang && g.getAttribute('bachprofil');
  const tempo = (i: number) => {
    if (!profil || !lauf || lauf.getW(i) < 6) return 1;
    const { faktor, hub } = bachstand();
    const zuwachs = hub * (profil.getX(i) + hub * profil.getY(i));
    return faktor / (1 + Math.hypot(lauf.getX(i),lauf.getY(i)) * zuwachs / BACHWERTE.abfluss);
  };
  return (x: number, z: number, h: number, strom?: [number, number], probe?: Wasserprobe) => {
    const fach = raster.get(Math.floor(x/fachweite))?.get(Math.floor(z/fachweite));
    if (!fach) return h;
    for (const i of fach) {
      const a = ecken(i), b = ecken(i+1), c = ecken(i+2);
      const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b)-ax, bz = p.getZ(b)-az, cx = p.getX(c)-ax, cz = p.getZ(c)-az;
      const det = bx*cz-bz*cx;
      if (Math.abs(det) < 1e-9) continue; // senkrechte Bordflanke
      const u = ((x-ax)*cz-(z-az)*cx)/det, v = (bx*(z-az)-bz*(x-ax))/det;
      if (u >= -1e-7 && v >= -1e-7 && u+v <= 1.0000001) {
        let y = p.getY(a) + u*(p.getY(b)-p.getY(a)) + v*(p.getY(c)-p.getY(a));
        // D1707. Nur die Höhe bewegt sich. Der XZ-Index bleibt gültig.
        if (gang && film && film.getW(a) > 3.5) {
          const plus = bachstand().hub * ((1-u-v)*gang.getX(a) + u*gang.getX(b) + v*gang.getX(c));
          if (film.getW(a) >= 6 && (1-u-v)*film.getZ(a) + u*film.getZ(b) + v*film.getZ(c) + plus < 0) continue;
          y += plus;
        }
        // Dieselbe Strömung wie im Shader. Nur das oberste Dreieck zählt.
        if (strom && y > h) {
          const wa = profil ? (1-u-v)*tempo(a) : 1-u-v;
          const wb = profil ? u*tempo(b) : u, wc = profil ? v*tempo(c) : v;
          strom[0] = lauf ? wa*lauf.getX(a) + wb*lauf.getX(b) + wc*lauf.getX(c) : 0;
          strom[1] = lauf ? wa*lauf.getY(a) + wb*lauf.getY(b) + wc*lauf.getY(c) : 0;
        }
        if (probe && y > h) {
          const band = g.getAttribute('wasserlauf');
          probe.kennung = band && (band.getW(a) * (1-u-v) + band.getW(b) * u + band.getW(c) * v);
        }
        h = Math.max(h, y);
      }
    }
    return h;
  };
}
/**
 * Dieselben Dreiecke für Wassertiefe und Ufer. Nur fertig gebaute, unveränderte
 * LOD0-Flächen in gemeinsamen Koordinaten anmelden. Bei anderer Stufe, Senke
 * oder Entladung das Lot zusammen mit der betreffenden Geometrie verwerfen.
 * Kein Treffer lässt die Entscheidung beim Aufrufer. Eine fehlende Kachel
 * darf weder als trockene Stelle noch als Nulllinie ausgelegt werden.
 */
export function baueWasserlot(wasser: readonly BufferGeometry[], grund: (x: number, z: number) => number) {
  const netze = wasser.map(g => indiziere(g));
  return (x: number, z: number, trittY?: number, probe?: Wasserprobe) => {
    let pegelY = -Infinity;
    const strom: [number, number] | undefined = PHYSIK_AKTIV ? [0, 0] : undefined;
    for (const netz of netze) pegelY = netz(x, z, pegelY, strom, probe);
    if (!Number.isFinite(pegelY)) return undefined;
    const bodenY = grund(x, z);
    if (!Number.isFinite(bodenY) || (trittY !== undefined && !Number.isFinite(trittY))) return undefined;
    // Eine erhöhte Trittfläche kann trocken sein, während unter ihr Wasser liegt.
    // Die Uferlinie bleibt der Schnitt des Geländes mit der Wasseroberfläche.
    const uferHoehe = bodenY - pegelY;
    return {
      pegelY, bodenY, uferHoehe, ...(strom && { strom }),
      tiefe: Math.max(0, -uferHoehe),
      watTiefe: Math.max(0, pegelY - Math.max(bodenY, trittY ?? bodenY)),
    };
  };
}

/** D943: Ein verschobenes oder gepacktes Netz als Trittfläche in Weltkoordinaten; nur Lage und Dreiecke. */
export function trittnetz(g: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const p = g.getAttribute('position'), lage = new Float32Array(p.count * 3), e = matrix.elements;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    lage[i*3] = e[0]*x + e[4]*y + e[8]*z + e[12];
    lage[i*3+1] = e[1]*x + e[5]*y + e[9]*z + e[13];
    lage[i*3+2] = e[2]*x + e[6]*y + e[10]*z + e[14];
  }
  const aus = new BufferGeometry();
  aus.setAttribute('position', new BufferAttribute(lage, 3)); aus.setIndex(g.index);
  return aus;
}

type Belag = 'stein' | 'holz';
type Auflage = { belag?: Belag };

function neuerBoden(feld: HoehenFeld) {
  const stoff = new WeakMap<BufferGeometry, (g: BufferGeometry, y: number) => Belag | undefined>();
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
    anmelden(flaechen: readonly BufferGeometry[], vermessen = false,
      belag?: (g: BufferGeometry, y: number) => Belag | undefined) {
      for (const g of flaechen) {
        if (belag) stoff.set(g, belag);
        if (!g.boundingBox) g.computeBoundingBox();
        // Der vermessene Straßenkörper enthält Bord- und Einfahrtsdreiecke im
        // Dezimeterbereich. Beim Laden indizieren, bevor die erste Sohle ihn berührt.
        if (vermessen && !modelle.has(g)) modelle.set(g, indiziere(g, 1));
      }
      aktiv.add(flaechen); zuletztX = NaN;
      return () => {
        if (belag) for (const g of flaechen) stoff.delete(g);
        aktiv.delete(flaechen); zuletztX = NaN;
      };
    },
    hoehe(x: number, z: number, auflage?: Auflage) {
      let h = hoeheAufFlaeche(raster, x, z);
      for (const g of nah(x,z)) {
        const box = g.boundingBox!;
        if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
        let query = modelle.get(g);
        if (!query) modelle.set(g, query = indiziere(g));
        const oben = query(x, z, h);
        if (auflage && oben > h) auflage.belag = stoff.get(g)?.(g, oben);
        h = oben;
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
