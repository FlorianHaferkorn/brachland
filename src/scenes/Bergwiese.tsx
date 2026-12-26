/** Überständer der Bergwiese um die Spielfigur (D1461, `?bergwiese=0` schaltet sie ab): Rispen, Altgras und Blüten in Gruppen, nah und fern als eigene Netze. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SPIELPAUSE } from './spielbild.js';
import { bestandsanteil, WIESE_NAH, WIESE_WEIT, WIESENARTEN, WIESENZELLE, wieseInZelle, WINDRICHTUNG, type Wiesenpflanze } from '../world/bergwiese.js';
import { wiesenmaterial, wiesennetz } from '../world/bergwiesenbau.js';
import { BEWEGUNG } from '../spieler/tempo.js';
import type { Grasbestand } from '../spiel/schleichen.js';
import type { Krautstandort } from '../world/hofkraut.js';

/** Neu gesammelt wird nach so vielen Metern; die Zellen dazwischen bleiben gemerkt. */
const EINSATZ = .015, NEU_AB = 3, PLATZ = { nah: 320, fern: 1100 } as const;
const WIND = Math.atan2(-WINDRICHTUNG[1], WINDRICHTUNG[0]);

export function Bergwiese({ ort, ziel, gras }: { gras?: Grasbestand; ort: Krautstandort; ziel: React.RefObject<THREE.Object3D | null> }) {
  const bau = useMemo(() => {
    const zeit = { value: 0 }, gruppe = new THREE.Group(), stoff = wiesenmaterial(zeit); gruppe.name = 'Bergwiese';
    const netze = (['nah', 'fern'] as const).map(stufe => WIESENARTEN.map((art, i) => {
      const n = new THREE.InstancedMesh(wiesennetz(art, 1461 + i, stufe === 'fern'), stoff, PLATZ[stufe]);
      n.instanceMatrix.setUsage(THREE.DynamicDrawUsage); n.count = 0; n.frustumCulled = false; n.receiveShadow = true; gruppe.add(n); return n;
    }));
    return { zeit, gruppe, netze, entsorge: () => { stoff.dispose(); for (const n of netze.flat()) { n.geometry.dispose(); n.dispose(); } } };
  }, []);
  useEffect(() => bau.entsorge, [bau]);
  const spitzen = useMemo(() => gras && bau.netze[0].map((n, i) => {
    if (WIESENARTEN[i] !== 'rispe' && WIESENARTEN[i] !== 'altgras') return 0;
    n.geometry.computeBoundingBox();
    return n.geometry.boundingBox!.max.y;
  }), [gras, bau]);
  const zellen = useMemo(() => new Map<number, Wiesenpflanze | null>(), [ort]);
  const lauf = useRef({ x: Infinity, z: Infinity, ort: null as Krautstandort | null, pflanzen: [] as Wiesenpflanze[] });
  useEffect(() => {
    if (!gras) return;
    const l = lauf.current;
    return () => { gras.leere(); l.ort = null; };
  }, [gras]);
  const h = useMemo(() => ({ sicht: new THREE.Frustum(), pv: new THREE.Matrix4(), kugel: new THREE.Sphere(new THREE.Vector3(), .9), m: new THREE.Matrix4() }), []);
  useFrame(({ camera }, dt) => {
    if (!SPIELPAUSE.an) bau.zeit.value += dt;
    const mitte = ziel.current?.position, l = lauf.current; if (!mitte) return;
    if (l.ort !== ort || Math.hypot(l.x - mitte.x, l.z - mitte.z) >= NEU_AB) {
      l.x = mitte.x; l.z = mitte.z; l.ort = ort; l.pflanzen = [];
      const weit = WIESE_WEIT + NEU_AB, r = Math.ceil(weit / WIESENZELLE), cx = Math.floor(l.x / WIESENZELLE), cz = Math.floor(l.z / WIESENZELLE), gesehen = new Set<number>();
      for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
        if (Math.hypot(ix - cx, iz - cz) > r) continue;
        const s = (ix + 65536) * 131072 + iz + 65536; gesehen.add(s);
        let p = zellen.get(s); if (p === undefined) { p = wieseInZelle(ix, iz, ort); zellen.set(s, p); }
        if (p) l.pflanzen.push(p);
      }
      if (gras && spitzen) {
        gras.leere();
        for (const p of l.pflanzen) {
          if (spitzen[p.art] && Math.hypot(p.x - l.x, p.z - l.z) <= NEU_AB + BEWEGUNG.schleichen.halmAbstand)
            gras.setze(p.x, p.y, p.z, spitzen[p.art] * p.mass - EINSATZ);
        }
      }
      for (const k of zellen.keys()) if (!gesehen.has(k)) zellen.delete(k);
    }
    camera.updateMatrixWorld(); h.sicht.setFromProjectionMatrix(h.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const n of bau.netze.flat()) n.count = 0;
    for (const p of l.pflanzen) {
      const weit = Math.hypot(p.x - mitte.x, p.z - mitte.z); if (weit > WIESE_WEIT || p.los > bestandsanteil(weit)) continue;
      h.kugel.center.set(p.x, p.y + .4, p.z); if (!h.sicht.intersectsSphere(h.kugel)) continue;
      const n = bau.netze[Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < WIESE_NAH ? 0 : 1][p.art];
      if (n.count >= n.instanceMatrix.count) continue;
      const g = p.mass * (1 - THREE.MathUtils.smoothstep(weit, WIESE_WEIT * .72, WIESE_WEIT)); if (g < .05) continue;
      h.m.makeRotationY(WIND + p.dreh).scale(SKALA.setScalar(g)).setPosition(p.x, p.y - EINSATZ, p.z); n.setMatrixAt(n.count++, h.m);
    }
    for (const n of bau.netze.flat()) { n.visible = n.count > 0; if (n.count) { n.instanceMatrix.clearUpdateRanges(); n.instanceMatrix.addUpdateRange(0, n.count * 16); n.instanceMatrix.needsUpdate = true; } }
  });
  return <primitive object={bau.gruppe} />;
}
const SKALA = new THREE.Vector3();
