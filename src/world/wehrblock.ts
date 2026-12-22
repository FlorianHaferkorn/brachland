import { Matrix3, Vector3, type BufferGeometry, type Mesh } from 'three';
import type { Bauwerk } from './bauwerke.js';
import type { Aufsatzboden } from './terrain.js';

/**
 * Wasserblock1 aus tools/szenenbau.py steckt seit dem Uferprofil nur hinten im
 * Hang. Ab LOD1 fehlt der Kontakt ganz. Die fünf Blöcke teilen sich ein Netz.
 * Vor dem Einhängen am Bauwerksursprung mit aktueller Klonmatrix aufrufen.
 * Nur die zurückgegebene Kopie gehört dem Aufrufer.
 */
export function betteWehrblockEin(netz: Mesh, bau: Bauwerk, boden: Aufsatzboden): BufferGeometry | undefined {
  if (bau.name !== 'stauwehr' || netz.name !== 'Wasserbloecke') return;
  const g = netz.geometry, p = g.getAttribute('position');
  const ort = new Vector3(), fuss = new Vector3(0, Infinity, 0);
  const innen = new Uint8Array(p.count);
  // Blender (9, 27.5) wird lokal (9, -27.5). Nächster Block über 6 m entfernt.
  for (let i = 0; i < p.count; i++) {
    ort.fromBufferAttribute(p, i).applyMatrix4(netz.matrixWorld);
    if ((ort.x - 9) ** 2 + (ort.z + 27.5) ** 2 > 4) continue;
    innen[i] = 1;
    if (ort.y < fuss.y) fuss.copy(ort);
  }
  if (!Number.isFinite(fuss.y)) return;
  // Bei einem anderen Export keine Dreiecke an der Auswahlgrenze auseinanderziehen.
  const ind = g.index?.array;
  for (let i = 0; i < (ind?.length ?? p.count); i += 3) {
    const a = innen[ind?.[i] ?? i];
    if (a !== innen[ind?.[i+1] ?? i+1] || a !== innen[ind?.[i+2] ?? i+2]) return;
  }

  fuss.add(new Vector3(bau.ursprung.x, bau.h0, bau.ursprung.z));
  if (fuss.y <= boden.tiefsteFlaeche(fuss.x, fuss.z)) return;
  // 20 cm landwärts halten die Unterseite aus dem Wasser. Fünf Zentimeter
  // Einstand an der tiefsten sichtbaren Geländestufe, ohne Nachführen im Bild.
  const dz = -.20;
  const dy = boden.tiefsteFlaeche(fuss.x, fuss.z + dz) - .05 - fuss.y;
  if (!Number.isFinite(dy) || dy >= 0) return;
  const versatz = new Vector3(0, dy, dz).applyMatrix3(new Matrix3().setFromMatrix4(netz.matrixWorld).invert());
  const kopie = g.clone(), neu = kopie.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (innen[i]) {
    ort.fromBufferAttribute(p, i).add(versatz);
    neu.setXYZ(i, ort.x, ort.y, ort.z);
  }
  kopie.computeBoundingBox();
  kopie.computeBoundingSphere();
  return kopie;
}
