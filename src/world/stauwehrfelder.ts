import { Box3, BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshStandardMaterial, Sphere, Vector3 } from 'three';
import type { Frustum, FrustumArray } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { hangpruefung } from './hangsicht.js';
import { begrenzeStarresNetz } from './kachelgruppen.js';
import type { GLTF } from 'three-stdlib';
type GLTFParser = GLTF['parser'];
import SICHTFELDER from '../../public/bauten/stauwehr-sicht.json';

type Feldplan = { raster?: number; boxen: number[][]; laeufe: number[]; schatten?: { ab: number; bytes: number; anzahl: number } };
const pruefungen = new WeakMap<GLTFParser, Promise<boolean>>();

/** Der Browser prüft die bereits geladenen Bytes außerhalb des Renderlaufs. Andere GLBs behalten ihre ganzen Netze. */
export function passendeStauwehrfelder(parser: GLTFParser): Promise<boolean> {
  const bekannt = pruefungen.get(parser);
  if (bekannt) return bekannt;
  async function pruefe(): Promise<boolean> {
    if (!globalThis.crypto?.subtle) return false;
    const json = parser.json;
    const aufbau = JSON.stringify([json.accessors, json.bufferViews, json.meshes, json.nodes]);
    const binaer: ArrayBuffer = await parser.getDependency('buffer', 0);
    const sha = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      b => b.toString(16).padStart(2, '0')).join('');
    const [a, b] = await Promise.all([sha(new TextEncoder().encode(aufbau).buffer), sha(binaer)]);
    return a === SICHTFELDER.aufbau && b === SICHTFELDER.binaer;
  }
  const neu = pruefe().catch(() => false);
  pruefungen.set(parser, neu);
  return neu;
}

/** Die vier Netze behalten Originalattribute, Familienhierarchie und Material. Nur der Index wird je XZ-Feld
 * zusammenhängend kopiert. Bei vollständiger Sicht bleibt es beim einzelnen ursprünglichen Zeichenaufruf. */
export function teileStauwehrnetz(netz: Mesh, rand: number, buendeln = false): (() => void) | undefined {
  const plan = (SICHTFELDER.netze as Record<string, Feldplan>)[netz.name];
  return plan && teileNetzfelder(netz, plan, rand, false, buendeln);
}

// Innerhalb eines Feldes liegen meist ganze Äste hintereinander. Die Hüllen
// aller Eckpunkte erlauben es, unsichtbare Enden eines Laufs abzuschneiden.
// Keine neuen Meshes, keine Umsortierung an der Sichtgrenze.
const SCHRITT = 96 * 3;
function unterteile(quelle: BufferGeometry, index: BufferAttribute, ab: number, anzahl: number, rand: number) {
  const pos = quelle.getAttribute('position'), p = new Vector3();
  // Die gepackte GLB verwendet normalisierte Int16. Nur die sechs
  // Extremwerte dekodieren, statt jede Ecke dreimal zu normalisieren.
  const roh = pos.normalized && pos.array instanceof Int16Array ? pos.array : null;
  const schritt = 'data' in pos ? pos.data.stride : pos.itemSize;
  const versatz = 'offset' in pos ? pos.offset : 0;
  const normalisiere = (v: number) => Math.max(-1, v / 32767);
  const teil = [];
  for (let i = ab; i < ab + anzahl; i += SCHRITT) {
    const lokal = new Box3(), ende = Math.min(ab + anzahl, i + SCHRITT);
    if (roh) {
      let x = Infinity, y = Infinity, z = Infinity, X = -Infinity, Y = -Infinity, Z = -Infinity;
      for (let j = i; j < ende; j++) {
        const k = index.array[j] * schritt + versatz;
        x = Math.min(x, roh[k]); X = Math.max(X, roh[k]);
        y = Math.min(y, roh[k+1]); Y = Math.max(Y, roh[k+1]);
        z = Math.min(z, roh[k+2]); Z = Math.max(Z, roh[k+2]);
      }
      lokal.min.set(normalisiere(x), normalisiere(y), normalisiere(z));
      lokal.max.set(normalisiere(X), normalisiere(Y), normalisiere(Z));
    } else {
      for (let j = i; j < ende; j++) lokal.expandByPoint(p.fromBufferAttribute(pos, index.array[j]));
    }
    lokal.expandByScalar(rand);
    teil.push({ lokal, welt: lokal.clone() });
  }
  return teil;
}

export function teileNetzfelder(netz: Mesh, plan: Feldplan, rand: number, bereitsSortiert = false, buendeln = false,
  fein = /^(WaldHolz|WaldLaub|WaldNadeln)(-Schattentiefe)?$/.test(netz.name)
    && (typeof location === 'undefined' || new URLSearchParams(location.search).get('waldfein') !== '0')): (() => void) | undefined {
  const quelle = netz.geometry, ind = quelle.getIndex();
  if (!ind || Array.isArray(netz.material)) return;
  const raster = plan.raster ?? 9;
  const anzahl = plan.boxen.map(() => 0);
  for (const lauf of plan.laeufe) anzahl[lauf % raster] += Math.floor(lauf / raster) * 3;
  if (anzahl.reduce((a, b) => a + b, 0) !== ind.count) return;
  let summe = 0;
  const beginn = anzahl.map(n => { const ab = summe; summe += n; return ab; });
  let index = ind;
  if (!bereitsSortiert) {
    const zeiger = [...beginn], original = ind.array;
    const ziel = original instanceof Uint32Array ? new Uint32Array(summe) : new Uint16Array(summe);
    let von = 0;
    for (const lauf of plan.laeufe) {
      const feld = lauf % raster, ende = von + Math.floor(lauf / raster) * 3;
      ziel.set(original.subarray(von, ende), zeiger[feld]);
      zeiger[feld] += ende - von;
      von = ende;
    }
    index = new BufferAttribute(ziel, 1);
  }
  const pruefeGanz = netz.intersectsFrustum;
  const teile: Mesh[] = [], huellen: Box3[] = [], welt: Box3[] = [];
  const stand = new Matrix4();
  const laengen: number[] = [];
  const abschnitte: ReturnType<typeof unterteile>[] = [];
  const anfaenge: number[] = [];
  const von = new Uint32Array(plan.boxen.length);
  const bereiche = new Uint32Array(plan.boxen.length);
  const maske = new Uint8Array(plan.boxen.length);
  for (const [feld, grenzen] of plan.boxen.entries()) {
    if (!anzahl[feld]) continue;
    const g = new BufferGeometry();
    for (const [name, attribut] of Object.entries(quelle.attributes)) g.setAttribute(name, attribut);
    g.setIndex(index);
    g.setDrawRange(beginn[feld], anzahl[feld]);
    g.boundingBox = new Box3(new Vector3().fromArray(grenzen), new Vector3().fromArray(grenzen, 3)).expandByScalar(rand);
    g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere());
    const teil = new Mesh(g, netz.material);
    teil.name = netz.name + '-Feld' + feld;
    teil.castShadow = netz.castShadow;
    teil.receiveShadow = netz.receiveShadow;
    teil.customDepthMaterial = netz.customDepthMaterial;
    teil.layers.mask = netz.layers.mask;
    teil.renderOrder = netz.renderOrder;
    teil.matrixAutoUpdate = false;
    // Der Elternknoten behält für Spielabfragen die vollständige Kollisionsgeometrie.
    teil.raycast = () => {};
    const nummer = teile.length;
    teil.intersectsFrustum = () => maske[nummer] !== 0;
    if (buendeln) {
      // Three sammelt die Farbliste vor dem Sonnenpass. Die Sonne zeichnet
      // sofort, der schon vorgemerkte Farbbereich muss danach erhalten bleiben.
      const start = beginn[feld], laenge = anzahl[feld];
      let farbe = 0, farbstart = 0;
      teil.intersectsFrustum = () => {
        if (!maske[nummer]) return false;
        farbe = g.drawRange.count;
        farbstart = g.drawRange.start;
        g.setDrawRange(von[nummer], bereiche[nummer]);
        return true;
      };
      teil.onAfterShadow = () => g.setDrawRange(farbstart, farbe);
      teil.onAfterRender = () => g.setDrawRange(start, laenge);
    }
    huellen.push(g.boundingBox);
    anfaenge.push(beginn[feld]);
    if (fein && buendeln) abschnitte.push(unterteile(quelle, index, beginn[feld], anzahl[feld], rand));
    laengen.push(anzahl[feld]);
    welt.push(g.boundingBox.clone());
    teile.push(teil);
    netz.add(teil);
  }
  // Three prüft ein Mesh vor seinen Kindern, auch im Schattenpass. Die Maske wird für jede Kamera neu bestimmt.

  if (!bereitsSortiert) netz.userData.starreSpiegelfelder = true;
  netz.intersectsFrustum = function (sicht: Frustum | FrustumArray) {
    const verdeckt = hangpruefung(sicht);
    sicht = netz.userData.spiegelfeldSicht ?? sicht;
    maske.fill(0);
    if (!pruefeGanz.call(netz, sicht)) return false;
    if (!stand.equals(netz.matrixWorld)) {
      stand.copy(netz.matrixWorld);
      for (let i = 0; i < huellen.length; i++) welt[i].copy(huellen[i]).applyMatrix4(stand);
      for (const feld of abschnitte) for (const teil of feld) teil.welt.copy(teil.lokal).applyMatrix4(stand);
    }
    let sichtbar = 0, erster = -1;
    for (let i = 0; i < huellen.length; i++) {
      if (!sicht.intersectsBox(welt[i]) || verdeckt?.(welt[i])) { erster = -1; continue; }
      let ab = anfaenge[i], ende = ab + laengen[i];
      const feld = abschnitte[i];
      if (feld) {
        let links = 0, rechts = feld.length - 1;
        while (links <= rechts && (!sicht.intersectsBox(feld[links].welt) || verdeckt?.(feld[links].welt))) links++;
        if (links > rechts) { erster = -1; continue; }
        while (rechts > links && (!sicht.intersectsBox(feld[rechts].welt) || verdeckt?.(feld[rechts].welt))) rechts--;
        if (rechts < feld.length - 1) ende = ab + (rechts + 1) * SCHRITT;
        ab += links * SCHRITT;
      }
      if (ende - ab === laengen[i]) sichtbar++;
      // Kurze abgeschnittene Enden zwischen benachbarten Feldern mitzeichnen,
      // damit kleine Lücken keinen eigenen Zeichenaufruf kosten.
      if (!buendeln || erster < 0 || ab > von[erster] + bereiche[erster] + 3 * 768) {
        erster = i;
        maske[i] = 1;
        von[i] = ab;
      }
      bereiche[erster] = ende - von[erster];
    }
    if (sichtbar !== teile.length) return false;
    maske.fill(0);
    return true;
  };
  return () => {
    netz.intersectsFrustum = pruefeGanz;
    delete netz.userData.starreSpiegelfelder;
    for (const teil of teile) {
      netz.remove(teil);
      // Gemeinsame GLB-Attribute gehören dem Elternnetz. Das freigegebene Feld
      // soll beim Renderer keine fremden Vertexpuffer löschen.
      for (const name of Object.keys(teil.geometry.attributes)) teil.geometry.deleteAttribute(name);
      if (bereitsSortiert) teil.geometry.setIndex(null);
      teil.geometry.dispose();
    }
  };
}

type Schattenindizes = ReadonlyMap<string, Uint32Array>;
let schattenladung: Promise<Schattenindizes | null> | undefined;

/** Datei und Sichtfelder werden gemeinsam gebacken. Bei einem älteren Asset
 * übernimmt weiterhin die unveränderte Originalgeometrie den Schatten. */
export async function entpackeSchattenindizes(paket: ArrayBuffer): Promise<Schattenindizes | null> {
  const hash = await crypto.subtle.digest('SHA-256', paket);
  if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') !== SICHTFELDER.schattenSha) return null;
  await MeshoptDecoder.ready;
  const indizes = new Map<string, Uint32Array>();
  for (const [name, feld] of Object.entries(SICHTFELDER.netze) as [string, Feldplan][]) {
    if (!feld.schatten) continue;
    const { ab, bytes, anzahl } = feld.schatten, ziel = new Uint32Array(anzahl);
    MeshoptDecoder.decodeGltfBuffer(new Uint8Array(ziel.buffer), anzahl, 4, new Uint8Array(paket, ab, bytes), 'INDICES');
    indizes.set(name, ziel);
  }
  return indizes;
}

export function ladeStauwehrSchatten(): Promise<Schattenindizes | null> {
  return schattenladung ??= fetch(import.meta.env.BASE_URL + 'bauten/stauwehr-schattenindex.bin?v=' + SICHTFELDER.schattenSha.slice(0, 16))
    .then(r => r.ok ? r.arrayBuffer().then(entpackeSchattenindizes) : null).catch(() => null);
}

/** Ein Positionsattribut für Farbe und Tiefe, ein zusätzlicher Index für alle
 * Schattenfelder zusammen. Die Sonnenkamera sieht Ebene 1, die Spielkamera nur Ebene 0. */
export function nutzeStauwehrSchatten(netz: Mesh, indizes: Uint32Array, ebene: number, buendeln = false): (() => void) | undefined {
  const plan = (SICHTFELDER.netze as Record<string, Feldplan>)[netz.name];
  const mat = netz.material;
  if (!plan?.schatten || !netz.castShadow || !(mat instanceof MeshStandardMaterial) || mat.transparent
    || mat.alphaTest || mat.alphaHash || mat.alphaMap || mat.displacementMap || netz.customDepthMaterial
    || netz.geometry.index?.count !== indizes.length) return;
  const geo = new BufferGeometry();
  geo.setAttribute('position', netz.geometry.attributes.position);
  geo.setIndex(new BufferAttribute(indizes, 1));
  geo.boundingBox = netz.geometry.boundingBox;
  geo.boundingSphere = netz.geometry.boundingSphere;
  const schatten = new Mesh(geo, mat);
  schatten.name = netz.name + '-Schattentiefe';
  schatten.layers.set(ebene);
  schatten.raycast = () => {};
  schatten.castShadow = true;
  schatten.matrixAutoUpdate = false;
  begrenzeStarresNetz(schatten);
  const abbauen = teileNetzfelder(schatten, plan, 0, true, buendeln);
  if (!abbauen) { geo.deleteAttribute('position'); geo.dispose(); return; }
  const werfer = [netz, ...netz.children.filter(o => o instanceof Mesh && o.name.startsWith(netz.name + '-Feld'))]
    .filter(o => o.castShadow);
  for (const o of werfer) o.castShadow = false;
  netz.add(schatten);
  return () => {
    netz.remove(schatten);
    for (const o of werfer) o.castShadow = true;
    abbauen();
    geo.deleteAttribute('position');
    geo.dispose();
  };
}
