/**
 * D1320/D1323 — feine Waffen, Vorgabe seit D1324 (`?waffenfein=0` zeigt die alten): Lenker, Spalthammer, Fanggabel, für die
 * Gegner Gatterblatt, Einsatzaxt und Jagdspiess, dazu auf Vorrat Dienstmesser und Wechselklinge. Eigene Datei je Schmiedestufe aus `tools/waffenspiel.py`, mit gebackener Farbe, Rauheit, Hohlraum und Relief. Länge, Griffpunkt und Masse sind die der
 * Modelle in `waffen.glb`; Kampfwerte liest hier nichts. Geladen wird nur die Stufe, die jemand trägt.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';

export const feinGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('waffenfein') !== '0';
export const WAFFENFEIN = typeof location !== 'undefined' && feinGewaehlt(location.search);
/** Waffen, die es fein gibt, mit der höchsten Stufe. */
const FEIN: Partial<Record<string, number>> = { klinge: 3, axt: 3, speer: 3, hirschfaenger: 2, messer: 2, gatterblatt: 0, einsatzaxt: 0, jagdspiess: 0 };
export const feinePfad = (art: string, stufe: number) => `/figuren/kampf/fein/${art}-${Math.min(FEIN[art] ?? 0, Math.max(0, Math.floor(stufe)))}.glb`;

/** Faktor auf die gerechnete Himmelshelligkeit: Der gemalte Himmel des Spiels steht heller im Bild als sein Licht. */
export const SPIEGELSTAERKE = 1.5;
const stoffe = new Set<THREE.MeshStandardMaterial>();
const spiegel = { karte: null as THREE.Texture | null, staerke: 0 };
/** `karte` weglassen, um nur die Stärke nachzuführen (`Waffenlicht.tsx`). */
export function setzeSpiegel(karte: THREE.Texture | null | undefined, staerke: number): void {
  if (karte !== undefined) spiegel.karte = karte;
  spiegel.staerke = staerke;
  for (const m of stoffe) haengeSpiegelEin(m);
}
function haengeSpiegelEin(m: THREE.MeshStandardMaterial): void {
  if (m.envMap !== spiegel.karte) { m.envMap = spiegel.karte; m.needsUpdate = true; }
  // Leder bekäme sein Himmelslicht sonst doppelt: Die Halbkugel beleuchtet es schon, die Karte noch einmal.
  m.envMapIntensity = spiegel.staerke * (/Steel/.test(m.name) ? 1 : 0.4);
}

const geladen = new Map<string, Promise<THREE.Object3D>>();

/**
 * Geschliffener Stahl glänzt gerichtet: Die Riefen laufen längs, der Glanz zieht sich deshalb quer über das Blatt.
 * Im Bildraum liegt u längs, also steht die Richtung um 90 Grad gedreht. Leder und Gefäss bleiben ohne Richtung.
 */
export function bereiteFein(o: THREE.Object3D): THREE.Object3D {
  o.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return;
    m.castShadow = true; m.receiveShadow = true;
    const alt = m.material as THREE.MeshStandardMaterial;
    for (const b of [alt.map, alt.normalMap, alt.roughnessMap]) if (b) b.anisotropy = 8;
    if (!/Steel/.test(alt.name) || alt instanceof THREE.MeshPhysicalMaterial) { stoffe.add(alt); haengeSpiegelEin(alt); return; }
    const stahl = new THREE.MeshPhysicalMaterial();
    THREE.MeshStandardMaterial.prototype.copy.call(stahl, alt);
    stahl.defines = { STANDARD: '', PHYSICAL: '' };
    stahl.anisotropy = 0.6; stahl.anisotropyRotation = Math.PI / 2;
    m.material = stahl; stoffe.add(stahl); haengeSpiegelEin(stahl);
  });
  return o;
}

export function ladeFein(art: string, stufe: number): Promise<THREE.Object3D> {
  const pfad = feinePfad(art, stufe);
  let p = geladen.get(pfad);
  if (!p) {
    p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(pfad).then(g => bereiteFein(g.scene));
    p.catch(() => geladen.delete(pfad));
    geladen.set(pfad, p);
  }
  return p;
}

const FAUST = ['middle', 'ring'] as const, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Vector3();
/**
 * Mitte der geschlossenen rechten Faust im Raum der Hand, aus Mittel- und Ringfinger: zwischen Grund- und Endgelenk, 5 mm
 * zum Handteller hin. `null`, solange die Finger gestreckt sind (Ruhepose vor dem ersten Clip) oder Knochen fehlen.
 */
export function faustmitte(hand: THREE.Object3D): THREE.Vector3 | null {
  const mitte = new THREE.Vector3();
  for (const f of FAUST) {
    const [g1, g2, g3] = [1, 2, 3].map(i => hand.getObjectByName(`${f}_0${i}_r`));
    if (!g1 || !g2 || !g3) return null;
    g3.updateWorldMatrix(true, false);
    hand.worldToLocal(g1.getWorldPosition(_a)); hand.worldToLocal(g2.getWorldPosition(_b)); hand.worldToLocal(g3.getWorldPosition(_c));
    const knick = _a.distanceTo(_c) / (_a.distanceTo(_b) + _b.distanceTo(_c));
    if (knick > 0.9) return null;
    _m.addVectors(_a, _c).multiplyScalar(0.5);
    mitte.add(_m).addScaledVector(_c.subVectors(_m, _b).normalize(), 0.005);
  }
  return mitte.multiplyScalar(1 / FAUST.length);
}
/**
 * Setzt den Griff in die Faust. Seit D175 lag die Waffe wie an der alten Figur ohne Finger: bei ihr 4 cm, bei ihm 2 cm
 * neben den gekrümmten Fingern. Verschoben wird nur quer zur Waffenachse; Richtung, Reichweite und Griffstelle bleiben.
 * Bei der Axt wandert die Gleitlage mit (`gleiteAmStiel` setzt die Gruppe je Bild auf `gleitBasis` zurück).
 * Einmal, vor dem ersten Zeichnen mit geschlossener Faust (alle Clips halten sie gleich). Rückgabe stellt zurück.
 */
export function fasseAn(gruppe: THREE.Object3D): () => void {
  const alt = gruppe.position.clone(), quer = new THREE.Vector3();
  // Die Gruppe selbst ist ausserhalb des Kampfs verborgen; gezeichnet wird später das erste nicht ausgeblendete Kind.
  const netz = gruppe.children.find(c => c.visible)?.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
  if (!netz) return () => {};
  const los = () => { netz.onBeforeRender = () => {}; };
  netz.onBeforeRender = () => {
    const m = gruppe.parent && faustmitte(gruppe.parent);
    if (!m) return;
    const achse = new THREE.Vector3(0, 1, 0).applyQuaternion(gruppe.quaternion), weg = m.sub(gruppe.position);
    quer.copy(weg.addScaledVector(achse, -weg.dot(achse)));
    gruppe.position.add(quer);
    (gruppe.userData.gleitBasis as THREE.Vector3 | undefined)?.add(quer);
    los();
  };
  return () => {
    los();
    const basis = gruppe.userData.gleitBasis as THREE.Vector3 | undefined;
    if (basis) gruppe.position.copy(basis.sub(quer)); else gruppe.position.copy(alt);
  };
}

/** D1338 · Nur die Kopie in der Scheide. Die gezogene Waffe und der
 * Ladespeicher teilen sich weiter die ursprünglichen Netze und Stoffe. */
export function klingeInScheide(kopie: THREE.Object3D): () => void {
  const aufraeumen: (() => void)[] = [];
  kopie.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const netz: THREE.BufferGeometry = o.geometry.clone();
    const stoff: THREE.MeshStandardMaterial = o.material.clone();
    // Nach Meshopt-Normalenquantisierung erst auf Einheitslänge bringen.
    // Der abgeleitete Tangentenrahmen des Shaders schrumpft an schmalen
    // UV-Inseln. computeTangents lässt kollabierte UV-Flächen an der
    // Blattspitze aus und nutzt dort die angrenzenden Dreiecke.
    const alt = netz.attributes.normal, normal = new THREE.Float32BufferAttribute(3 * alt.count, 3);
    const n = new THREE.Vector3();
    for (let i = 0; i < alt.count; i++) {
      n.fromBufferAttribute(alt, i).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    netz.setAttribute('normal', normal);
    if (!netz.attributes.tangent) {
      netz.computeTangents();
      // GLTFLoader kehrt Y nur bei abgeleiteten Tangenten um.
      stoff.normalScale.y *= -1;
    }
    // Ungeschliffene Beschläge wie baueWaffen in RegionsSzene. Untere
    // Rauheitsgrenze erst hinter der ORM-Karte, auch bei Verkleinerung.
    if (stoff instanceof THREE.MeshPhysicalMaterial) stoff.anisotropy = 0;
    stoff.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        roughnessFactor = max(roughnessFactor, 0.45);
        metalnessFactor = min(metalnessFactor, 0.6);`);
    };
    o.geometry = netz;
    o.material = stoff;
    stoffe.add(stoff);
    haengeSpiegelEin(stoff);
    aufraeumen.push(() => { stoffe.delete(stoff); stoff.dispose(); netz.dispose(); });
  });
  return () => { for (const weg of aufraeumen) weg(); };
}

/**
 * Legt die feine Waffe in Hand und Körperkopie und blendet die einfachen Modelle aus. Rückgabe räumt wieder auf.
 * `versatz`: Verschiebung längs der Waffe je Träger (die Axt am Rücken sitzt wie vor D429).
 */
export function legeFein(art: string, stufe: number, hand: THREE.Object3D, koerper: THREE.Object3D | undefined, versatz = { hand: 0, koerper: 0 }, scheide = false): () => void {
  if (!WAFFENFEIN || FEIN[art] === undefined) return () => {};
  let lebt = true, zurueck = () => {}, loeseKlinge = () => {};
  const eigene: THREE.Object3D[] = [], verdeckt: THREE.Object3D[] = [];
  ladeFein(art, stufe).then(modell => {
    if (!lebt) return;
    for (const [g, y] of [[hand, versatz.hand], [koerper, versatz.koerper]] as const) {
      if (!g) continue;
      for (const c of g.children) if (c.visible) { c.visible = false; verdeckt.push(c); }
      const k = modell.clone();
      if (scheide && art === 'klinge' && g === koerper) loeseKlinge = klingeInScheide(k);
      k.position.y += y; g.add(k); eigene.push(k);
    }
    if (!hand.userData.griff) zurueck = fasseAn(hand);   // D1327: mit gerechnetem Griff liegt der Stiel schon im Handteller
  }).catch(() => { /* ohne Datei bleibt das einfache Modell */ });
  return () => { lebt = false; zurueck(); loeseKlinge(); for (const k of eigene) k.removeFromParent(); for (const c of verdeckt) c.visible = true; };
}
