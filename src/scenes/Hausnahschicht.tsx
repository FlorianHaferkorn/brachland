/** D759: zeichnet die nächsten Fenster des Hausausbaus als drei `InstancedMesh` (Kreuzstock, linker und rechter Laden). */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { anstrichMaterial, fensterGeometrie, fensterMatrix, ladenGeometrie, ladenMatrix, NAH_FENSTER, NAH_RADIUS, type Fensterplatz } from '../world/hausausbau.js';

type Quelle = React.RefObject<{ je: Map<string, Fensterplatz[]>; stand: number }>;

export function Hausnahschicht({ quelle, licht }: { quelle: Quelle; licht: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial }) {
  const [fenster, links, rechts] = useMemo(() => {
    const rahmen = licht(anstrichMaterial(.10)), laden = licht(anstrichMaterial(.16));
    return ([[fensterGeometrie(), rahmen], [ladenGeometrie(-1), laden], [ladenGeometrie(1), laden]] as const).map(([g, m]) => {
      const netz = new THREE.InstancedMesh(g, m, NAH_FENSTER);
      // Den Schatten wirft der einfache Laden im Hauskörper; dieselbe Fläche zweimal in die Schattenkarte kostet nur Zeit.
      netz.name = 'Hausnahschicht'; netz.count = 0; netz.receiveShadow = true;
      return netz;
    });
  }, [licht]);
  useEffect(() => () => { for (const n of [fenster, links, rechts]) { n.geometry.dispose(); (n.material as THREE.Material).dispose(); n.dispose(); } }, [fenster, links, rechts]);
  const letzte = useRef({ stand: -1, ort: new THREE.Vector3(Infinity, 0, 0), zeit: 0 });
  useFrame(({ camera }) => {
    const l = letzte.current, q = quelle.current, jetzt = performance.now();
    if (!q || jetzt - l.zeit < 250 || (q.stand === l.stand && camera.position.distanceToSquared(l.ort) < 9)) return;
    l.zeit = jetzt; l.stand = q.stand; l.ort.copy(camera.position);
    const nah: { f: Fensterplatz; d: number }[] = [];
    for (const liste of q.je.values()) for (const f of liste) {
      const dx = f.ort[0] - l.ort.x, dy = f.ort[1] - l.ort.y, dz = f.ort[2] - l.ort.z, d = dx * dx + dy * dy + dz * dz;
      // Von der Rückseite einer Wand aus ist das Fenster nie zu sehen; einen Meter Spielraum für die nächste Bewegung.
      if (d < NAH_RADIUS ** 2 && dx * f.normal[0] + dz * f.normal[1] < 3) nah.push({ f, d });
    }
    nah.sort((a, b) => a.d - b.d);
    const m = new THREE.Matrix4(), zahl = [0, 0];
    fenster.count = Math.min(nah.length, NAH_FENSTER);
    for (let i = 0; i < fenster.count; i++) {
      const { f } = nah[i];
      fenster.setMatrixAt(i, fensterMatrix(f, m)); fenster.setColorAt(i, f.rahmenfarbe);
      for (const laden of f.laeden) {
        const s = laden.seite < 0 ? 0 : 1, netz = s ? rechts : links;
        netz.setMatrixAt(zahl[s], ladenMatrix(f, laden, m)); netz.setColorAt(zahl[s]++, f.ladenfarbe);
      }
    }
    links.count = zahl[0]; rechts.count = zahl[1];
    for (const n of [fenster, links, rechts]) {
      n.visible = n.count > 0;
      n.instanceMatrix.needsUpdate = true; if (n.instanceColor) n.instanceColor.needsUpdate = true;
      if (n.count) n.computeBoundingSphere();
    }
  });
  return <><primitive object={fenster} /><primitive object={links} /><primitive object={rechts} /></>;
}
