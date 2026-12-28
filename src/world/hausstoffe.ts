/** D1721. D298-Atlas (CC0, assets/HERKUNFT.md) für alle Hausblätter.
 * Nur Albedo in sRGB. Die OpenGL-Normale und ARM (R Verdeckung, G Rauheit,
 * B Metallanteil) sind lineare Daten. Optische Setzungen nach hausbau/stoffe.py.
 */
import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
import { ladeOberflaeche, type Stoffprobe } from './hausoberflaeche.js';

/** D1666 liest Stoffnummer und Höhe über Sockel in m. Die Trocknungszeiten,
 * Wind, Spritzwasser und die Spiegelung laufen über dasselbe mitRegenfilm
 * wie bei den übrigen Häusern. Nummern nach regenmaterial.ts, stoffwahl. */
function regenattribute(g: THREE.BufferGeometry, lage: THREE.Matrix4) {
  const ort = new THREE.Vector3();
  const farbe = g.getAttribute('color'), p = g.getAttribute('position');
  const rollen = new Float32Array(p.count), zustand = new Float32Array(p.count*2);
  for (let i=0; i<p.count; i++) {
    const art = Math.round(farbe.getX(i)*255);
    rollen[i] = art <= 2 ? 0 : art <= 4 ? 3 : art <= 7 ? 2 : art <= 15 ? 1 :
      art <= 19 ? 3.72 : art <= 21 ? 5 : 1;
    zustand[2*i+1] = ort.fromBufferAttribute(p,i).applyMatrix4(lage).y;
  }
  g.setAttribute('rolle', new THREE.BufferAttribute(rollen, 1));
  g.setAttribute('zustand', new THREE.BufferAttribute(zustand, 2));
}

/** Eine Maske je Haus für alle drei Stufen. Die Scans bleiben im Werkstoffvorrat. */
export async function ladeHausstoffe(basis: string, probe: Stoffprobe) {
  const herstellen = await ladeOberflaeche(basis,probe);
  return (gruppe: THREE.Object3D): THREE.MeshStandardMaterial[] => {
    const b: Hausblatt = gruppe.userData.blatt;
    const naegel = gruppe.userData.naegel;
    if (!Array.isArray(naegel) || naegel.length !== 4) throw Error('Haus ohne Nagelmaße');
    const materialien = new Map<string, THREE.MeshStandardMaterial>();
    gruppe.updateMatrixWorld(true);
    const zurueck = gruppe.matrixWorld.clone().invert();
    const alt = new Set<THREE.Material>();
    gruppe.traverse(teil => {
      if (!(teil instanceof THREE.Mesh)) return;
      const g = teil.geometry;
      if (!g.getAttribute('position') || !g.getAttribute('uv') || g.getAttribute('color')?.itemSize !== 4) {
        throw Error('Unvollständige Hausgeometrie');
      }
      g.computeVertexNormals();
      const lage = zurueck.clone().multiply(teil.matrixWorld);
      regenattribute(g,lage);
      const glas = g.userData.scheibe === true;
      const art = g.userData.gruppe;
      if (!g.getAttribute('_himmel') || glas !== (art==='glas')) throw Error('Haus ohne passende Verdeckung');
      const key = art + ':' + lage.elements.join(',');
      if (!materialien.has(key)) materialien.set(key,herstellen(art,b,naegel,lage));
      alt.add(teil.material);
      teil.material = materialien.get(key)!;
      teil.castShadow = !glas;
      teil.receiveShadow = true;
    });
    for (const m of alt) m.dispose();
    return [...materialien.values()];
  };
}
