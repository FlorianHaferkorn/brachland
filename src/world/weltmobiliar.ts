import * as THREE from 'three';
import punkte from '../../content/strassenpunkte.json';
import { nachMetern } from '../data/inhalte.js';
import { Strassenpunkte, type Strassenkulisse } from '../data/schema.js';
import { baueKollision } from '../spieler/kollision.js';
import { KOLLAPS_AN } from './echt.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { baueStrassenmobiliar, MAST_FALLLAENGE, type Strassenmobiliar } from './strassenmobiliar.js';

const PUNKTE = Strassenpunkte.parse(punkte);
const STRASSENRASTER = 64;
const MOBILIARRASTER = 192;
export const MOBILIAR_SICHTWEITE = 180;
const FAHRBAHN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified',
  'residential', 'living_street', 'service', 'track']);
type Punkt = readonly [number, number];
type Wegkante = { x: number; z: number; dx: number; dz: number; laenge: number; halbbreite: number };

function wegrand(weg: Wegkante, x: number, z: number) {
  const vor = Math.min(weg.laenge, Math.max(0, (x - weg.x) * weg.dx + (z - weg.z) * weg.dz));
  const px = weg.x + weg.dx * vor, pz = weg.z + weg.dz * vor;
  return { px, pz, abstandQ: (px - x) ** 2 + (pz - z) ** 2 };
}

/** Die OSM-Position bleibt erhalten, wenn der Kartenkörper sie zulässt. An
 * Kreuzungen oder bei Achsknoten wird der nächste freie Seitenraum verwendet. */
export function weltStrassenobjekte(
  region: string,
  welt: Weltdaten,
  feld: HoehenFeld,
  bewohnt: readonly Punkt[],
  abschnitte?: readonly Strassenkulisse[],
) {
  const standorte = PUNKTE[region];
  if (!standorte?.length) return [];
  const zuMeter = (ort: [number, number]) => nachMetern(ort, welt.bbox);
  const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []);
  const verbaut = new Set(abschnitte?.flatMap(a => a.objekte.map(o => o.osmKnoten)));
  const ausgestaltet = abschnitte?.flatMap(a => (a.geschichte ?? []).map(o => ({
    art: o.art, ort: zuMeter(o.ort), text: o.art === 'strassenname' ? o.text : undefined,
  }))) ?? [];
  const wegraster = new Map<string, Wegkante[]>();
  for (const weg of welt.wege) {
    if (!FAHRBAHN.has(weg.art)) continue;
    const punkte = weg.punkte.map(zuMeter);
    for (let i = 1; i < punkte.length; i++) {
      const [x, z] = punkte[i - 1], [ex, ez] = punkte[i];
      const laenge = Math.hypot(ex - x, ez - z);
      if (laenge < .05) continue;
      const kante = { x, z, dx: (ex - x) / laenge, dz: (ez - z) / laenge, laenge, halbbreite: fahrbahnbreite(weg) / 2 };
      for (let ix = Math.floor((Math.min(x, ex) - 25) / STRASSENRASTER); ix <= Math.floor((Math.max(x, ex) + 25) / STRASSENRASTER); ix++) {
        for (let iz = Math.floor((Math.min(z, ez) - 25) / STRASSENRASTER); iz <= Math.floor((Math.max(z, ez) + 25) / STRASSENRASTER); iz++) {
          const schluessel = `${ix}:${iz}`;
          const kanten = wegraster.get(schluessel);
          if (kanten) kanten.push(kante); else wegraster.set(schluessel, [kante]);
        }
      }
    }
  }
  const kantenAn = (x: number, z: number) => wegraster.get(`${Math.floor(x / STRASSENRASTER)}:${Math.floor(z / STRASSENRASTER)}`) ?? [];
  const frei = (x: number, z: number) => {
    if (Math.abs(x) > feld.breiteMeter / 2 - 1 || Math.abs(z) > feld.tiefeMeter / 2 - 1 || feld.wasserTiefe(x, z) > .035) return false;
    if (kantenAn(x, z).some(w => wegrand(w, x, z).abstandQ < (w.halbbreite + .48) ** 2)) return false;
    const [fx, fz] = kollision.schiebeRaus(x, z);
    return Math.hypot(x - fx, z - fz) < .02;
  };
  const falllage = (x: number, z: number, vomWeg: number) => {
    const hoehe = hoeheAufFlaeche(feld, x, z);
    for (const abweichung of [0, .62, -.62, 1.28, -1.28]) {
      const winkel = vomWeg + abweichung, dx = Math.sin(winkel), dz = -Math.cos(winkel);
      const ende = hoeheAufFlaeche(feld, x + dx * MAST_FALLLAENGE, z + dz * MAST_FALLLAENGE);
      const neigung = (ende - hoehe) / MAST_FALLLAENGE;
      if (Math.abs(neigung) > .20) continue;
      const liegtFrei = [.48, 1.48, 2.48, 3.48, MAST_FALLLAENGE].every(abstand => {
        const px = x + dx * abstand, pz = z + dz * abstand;
        return frei(px + dz * .20, pz - dx * .20) && frei(px - dz * .20, pz + dx * .20)
          && Math.abs(hoeheAufFlaeche(feld, px, pz) - (hoehe + neigung * abstand)) <= .145;
      });
      if (liegtFrei) return { richtung: (winkel * 180 / Math.PI + 360) % 360, neigung: Math.atan(neigung) };
    }
  };
  const objekte: (Strassenmobiliar & { quelle: 'knoten' | 'weg'; osmId: number })[] = [];
  for (const o of standorte) {
    if (o.quelle === 'knoten' && verbaut.has(o.osmId)) continue;
    const [x, z] = zuMeter(o.ort);
    if (ausgestaltet.some(a => a.art === o.art && (o.art !== 'strassenname' || a.text === o.text)
      && Math.hypot(a.ort[0] - x, a.ort[1] - z) < 24)) continue;
    let kante: Wegkante | undefined;
    let rand = { px: 0, pz: 0, abstandQ: 24 ** 2 };
    for (const w of kantenAn(x, z)) {
      const h = wegrand(w, x, z);
      if (h.abstandQ < rand.abstandQ) { rand = h; kante = w; }
    }
    if (!kante) continue;
    const { dx, dz, halbbreite } = kante;
    const front = o.richtung === undefined ? undefined : o.richtung * Math.PI / 180;
    const seite = Math.sign((x - rand.px) * dz - (z - rand.pz) * dx)
      || (front === undefined ? (o.osmId % 2 ? 1 : -1) : Math.sign(-Math.cos(front) * dz + Math.sin(front) * dx)) || 1;
    const kandidaten: Punkt[] = o.quelle === 'knoten' ? [[x, z]] : [];
    for (const laengs of [0, 3, -3, 6, -6]) for (const seitlich of [seite, -seite]) {
      const quer = (halbbreite + (o.art === 'laterne' ? 1.0 : .82)) * seitlich;
      kandidaten.push([rand.px + dx * laengs + dz * quer, rand.pz + dz * laengs - dx * quer]);
    }
    const ort = kandidaten.find(([px, pz]) => frei(px, pz) && objekte.every(b => Math.hypot(px - b.x, pz - b.z) >= 1.35));
    if (!ort) continue;
    const [px, pz] = ort;
    const blick = o.art === 'laterne' ? Math.atan2(rand.px - px, pz - rand.pz) * 180 / Math.PI
      : o.richtung ?? Math.atan2(-dx, dz) * 180 / Math.PI;
    const pflegeRadius = KOLLAPS_AN ? 55 : 32;
    const gepflegt = bewohnt.some(([bx, bz]) => (px - bx) ** 2 + (pz - bz) ** 2 < pflegeRadius ** 2);
    const zeit = (Math.sin(o.osmId * .017 + px * .23 + pz * .19) + 1) / 2;
    const lage = KOLLAPS_AN && !gepflegt && o.art === 'laterne' && zeit > .18
      ? falllage(px, pz, Math.atan2(px - rand.px, rand.pz - pz)) : undefined;
    objekte.push({ ...o, x: px, z: pz, richtung: (blick + 360) % 360, verfall: gepflegt ? .21 + .25 * zeit : .57 + .43 * zeit,
      gepflegt, falllage: lage });
  }
  return objekte;
}

/** Instanzen und Schildseiten bleiben im statischen Kachelverband. */
export function baueWeltStrassenmobiliar(
  region: string,
  welt: Weltdaten,
  feld: HoehenFeld,
  bewohnt: readonly Punkt[],
  abschnitte?: readonly Strassenkulisse[],
) {
  const kacheln = new Map<string, { x: number; z: number; objekte: Strassenmobiliar[] }>();
  for (const o of weltStrassenobjekte(region, welt, feld, bewohnt, abschnitte)) {
    const x = Math.floor(o.x / MOBILIARRASTER) * MOBILIARRASTER;
    const z = Math.floor(o.z / MOBILIARRASTER) * MOBILIARRASTER;
    const schluessel = `${x}:${z}`;
    const kachel = kacheln.get(schluessel);
    if (kachel) kachel.objekte.push(o); else kacheln.set(schluessel, { x, z, objekte: [o] });
  }
  return [...kacheln.values()].map(({ x, z, objekte }) => ({ x, z, groesse: MOBILIARRASTER,
    ...baueStrassenmobiliar(objekte, (px, pz) => hoeheAufFlaeche(feld, px, pz), true, KOLLAPS_AN),
  }));
}

/** Je eine leere Probe für den instanzierten Mast und die nicht instanzierte Schildfläche.
 * Beide verwenden das wirkliche Material im Hauptpass und erhalten damit dessen Lampen,
 * Schatten, Ausgabefarbraum und Tonwertkurve. Die beiden Programme kommen in getrennte Ladebilder. */
export function baueMobiliarVorlauf(kacheln: ReturnType<typeof baueWeltStrassenmobiliar>) {
  const gruppe = new THREE.Group();
  gruppe.name = 'Materialvorlauf Straßenmobiliar';
  const geruest = kacheln.flatMap(k => k.gruppe.children).find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  const schildkacheln = kacheln.map(k => ({
    x: k.x, z: k.z, groesse: k.groesse,
    schilder: k.gruppe.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> =>
      o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.map !== null),
  })).filter(k => k.schilder.length);
  const schild = schildkacheln[0]?.schilder[0];
  const leer = new THREE.BufferGeometry();
  leer.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  // Ohne Normalen kompiliert three.js eine eigene Flat-Shading-Variante.
  leer.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  leer.setAttribute('uv', new THREE.Float32BufferAttribute([], 2));
  leer.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
  const mastprobe = geruest && new THREE.InstancedMesh(geruest.geometry, geruest.material, 0);
  const proben: THREE.Mesh[] = [];
  if (mastprobe) proben.push(mastprobe);
  if (schild) proben.push(new THREE.Mesh(leer, schild.material));

  let naechste = 0;
  let hauptkamera: THREE.Camera | undefined;
  for (const probe of proben) {
    probe.visible = false;
    probe.receiveShadow = true;
    probe.frustumCulled = false;
    probe.onAfterRender = (_gl, _szene, kamera, _geometrie, material) => {
      if (!probe.visible || kamera !== hauptkamera || material !== probe.material) return;
      probe.visible = false;
      naechste++;
    };
    gruppe.add(probe);
  }

  // Kacheln nur auf dem Weg zum Sichtkreis vorziehen. Ein Atlas je Bild, jeder höchstens einmal.
  const unbesucht = new Set(schildkacheln);
  const offen: THREE.Texture[] = [];
  let letzteX = Infinity, letzteZ = Infinity, startFertig = false;
  return {
    gruppe,
    schritt(gl: THREE.WebGLRenderer, kamera: THREE.Camera): boolean {
      hauptkamera = kamera;
      if (naechste < proben.length) {
        proben[naechste].visible = true;
        return false;
      }
      const { x, z } = kamera.position;
      if (unbesucht.size && (x - letzteX) ** 2 + (z - letzteZ) ** 2 >= 16 ** 2) {
        letzteX = x;
        letzteZ = z;
        // Beim Laden ist Zeit für die Kacheln einer weiteren Sprintstrecke.
        // Unterwegs genügt der kürzere Vorsprung auf die Sichtgrenze.
        const reichweite = MOBILIAR_SICHTWEITE + (startFertig ? 48 : MOBILIARRASTER);
        for (const k of unbesucht) {
          const dx = Math.max(0, k.x - x, x - k.x - k.groesse);
          const dz = Math.max(0, k.z - z, z - k.z - k.groesse);
          if (dx * dx + dz * dz > reichweite ** 2) continue;
          for (const netz of k.schilder) {
            const atlas = netz.material.map;
            if (atlas && netz !== schild) offen.push(atlas);
          }
          unbesucht.delete(k);
        }
      }
      const atlas = offen.pop();
      if (atlas) gl.initTexture(atlas);
      if (offen.length === 0) startFertig = true;
      return startFertig;
    },
    freigeben() {
      leer.dispose();
      mastprobe?.dispose();
    },
  };
}
