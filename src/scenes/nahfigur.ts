/**
 * BRACHLAND — Feines Modell einer Figur, nur in ihrer Nähe (D920)
 *
 * In der Ferne steht das leichte Modell mit Umriss und Farben der feinen Figur (`tools/fernfigur.mjs`). Kommt die Kamera
 * näher, lädt die feine Fassung ohne Suspense, bindet sich an dasselbe Skelett und löst das leichte Netz ab, sobald ihre
 * Programme übersetzt sind. Weil beide dieselben Knochen tragen, läuft die Bewegung über den Wechsel hinweg weiter.
 * Den Schatten wirft immer die Hülle des Fernmodells, er ändert sich beim Wechsel nicht.
 * Ohne Pfad (alle anderen Bewohner) tut der Haken nichts.
 */
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { bindeAnSkelett, legeGestaltAn, nutzeSchattenhuelle, type HeldWahl } from '../spieler/held.js';
import { baueLidschlag } from '../spieler/lidschlag.js';

/** Meter zur Kamera: laden, zeigen, wieder ablösen. Bei 18 m ist die Figur rund 90 von 900 Bildpunkten hoch. */
export const NAH = { laden: 60, zeigen: 18, loesen: 22 } as const;
/** Ob die feine Fassung zu sehen ist. Zwischen den Grenzen bleibt es, wie es war, sonst flackerte der Wechsel. */
export const zeigtNah = (abstand: number, bisher: boolean): boolean => abstand < (bisher ? NAH.loesen : NAH.zeigen);

export interface Nahfigur { schritt(dt: number, abstand: number, gespraech: boolean): void }

export function useNahfigur(pfad: string | null, wahl: HeldWahl | null, fern: THREE.Object3D, gruppe: RefObject<THREE.Group | null>, ebene: number): Nahfigur | null {
  const { gl, camera, scene } = useThree();
  const stand = useRef<{ laedt: boolean; fein: THREE.Group | null; an: boolean; lid: ReturnType<typeof baueLidschlag>; lebt: boolean }>(null);
  useEffect(() => {
    if (pfad) nutzeSchattenhuelle(fern, ebene);
    const s = stand.current = { laedt: false, fein: null, an: false, lid: null, lebt: true } as NonNullable<typeof stand.current>;
    return () => {
      s.lebt = false;
      s.fein?.removeFromParent();
      s.fein?.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) { for (const t of [m.map, m.normalMap, m.roughnessMap]) t?.dispose(); m.dispose(); }
      });
      for (const o of leichteNetze(fern)) o.visible = true;
    };
  }, [pfad, fern, ebene]);
  return useMemo(() => pfad && wahl ? {
    schritt(dt, abstand, gespraech) {
      const s = stand.current;
      if (!s) return;
      if (!s.laedt && abstand < NAH.laden) {
        s.laedt = true;
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(pfad).then(async g => {
          const fein = bindeAnSkelett(g.scene, fern);
          if (!fein || !s.lebt) return;
          legeGestaltAn(fein, wahl);
          fein.traverse(o => { o.castShadow = false; if (o.name === 'Schattenhuelle') o.visible = false; });
          fein.name = 'Nahfigur';
          // Bilder und Programme vorher auf die Karte, sonst stockt das Bild beim ersten Zeigen.
          fein.traverse(o => { if (o instanceof THREE.Mesh) for (const t of Object.values(o.material as THREE.MeshStandardMaterial)) if (t instanceof THREE.Texture && t.image) gl.initTexture(t); });
          await gl.compileAsync(fein, camera, scene).catch(() => undefined);
          if (!s.lebt || !gruppe.current) return;
          fein.visible = false;
          gruppe.current.add(fein);
          s.lid = baueLidschlag(fein); s.fein = fein;
        }).catch(() => { /* ohne Datei bleibt das leichte Modell stehen */ });
      }
      if (!s.fein) return;
      const an = zeigtNah(abstand, s.an);
      if (an !== s.an) { s.an = an; s.fein.visible = an; for (const o of leichteNetze(fern)) o.visible = !an; }
      if (an) s.lid?.schritt(Math.min(dt, .1), gespraech);
    },
  } : null, [pfad, wahl?.name, fern, gruppe, ebene, gl, camera, scene]);
}

function leichteNetze(fern: THREE.Object3D): THREE.Object3D[] {
  const aus: THREE.Object3D[] = [];
  fern.traverse(o => { if (o.name === 'Fernfigur_Feet') aus.push(o); });
  return aus;
}
