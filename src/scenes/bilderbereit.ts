import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { holeBilder } from '../world/bildspeicher.js';

/** Zeigt ein GLB in einer zweiten Leinwand erst, wenn seine Bilder wieder da sind (D1109). Wartet wie `useGLTF` über `Suspense`. */
export function useBilderBereit(szene: THREE.Object3D): void {
  const gezeigt = useRef<THREE.Object3D | null>(null);
  if (gezeigt.current !== szene) {
    const p = holeBilder(szene);
    if (p) throw p;
  }
  useEffect(() => { gezeigt.current = szene; }, [szene]);
}
