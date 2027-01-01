/**
 * D1789 (`runde/story/szenen.md`, Szene 1, 8): der alte Wels, der vom Flussvater bleibt. Er liegt still auf dem Kies, der Länge nach am Hang; zu sehen ist er, sobald das gestaute Wasser abläuft.
 */
import { useMemo, useRef, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { Euler, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { useWasserUmgebung } from './WasserUmgebung.js';
import type { IUniform, MeshStandardMaterial } from 'three';
import { ALTWELS } from '../world/welslang.js';
import { useSpielbild } from './spielbild.js';

export const ALTWELS_MODELL = '/creatures/altwels.glb';

/** Lage auf dem Bett: −z zum Maul, die Hochachse auf dem Lot der Fläche unter dem ganzen Leib. */
export function altwelslage(x: number, z: number, kurs: number, hoeheAn: (x: number, z: number) => number, halb = 1.1): { y: number; dreh: Quaternion } {
  const vor = new Vector3(-Math.sin(kurs), 0, -Math.cos(kurs)), quer = new Vector3(Math.cos(kurs), 0, -Math.sin(kurs)), h = (l: number, q: number) => hoeheAn(x + vor.x * l + quer.x * q, z + vor.z * l + quer.z * q);
  const laengs = (h(halb, 0) - h(-halb, 0)) / (2 * halb), seitlich = (h(0, .3) - h(0, -.3)) / .6;
  const v = new Vector3(vor.x, laengs, vor.z).normalize(), q = new Vector3(quer.x, seitlich, quer.z), oben = new Vector3().crossVectors(q, v).normalize(), rechts = new Vector3().crossVectors(v, oben);
  return { y: (h(halb, 0) + h(0, 0) * 2 + h(-halb, 0)) / 4, dreh: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(rechts, oben, v.negate())) };
}

/** `tod`: Sekunden seit dem Fallen des Riesen. Der alte Wels tritt langsam hervor, während die Flocken abtreiben. */
export function Altwels({ x, z, kurs, ursprung, hoeheAn, tod }: { tod: IUniform<number>; x: number; z: number; kurs: number; ursprung: readonly [number, number, number]; hoeheAn: (x: number, z: number) => number }): ReactNode {
  const { scene } = useGLTF(ALTWELS_MODELL), haut = useMemo(() => { let m: Mesh | undefined; scene.traverse(o => { if (o instanceof Mesh) { o.castShadow = o.receiveShadow = true; o.renderOrder = -600; if (o.name === 'Haut') m = o; } }); return m!; }, [scene]);
  useWasserUmgebung(haut.material as MeshStandardMaterial, true);
  // Er ist immer durchsichtig gezeichnet, auch mit voller Deckung: Ein Wechsel baute im Spiel ein neues Programm und hielt das Bild 0,3 s an. Die ersten zwölf Bilder zeichnen ihn unsichtbar vor.
  const bilder = useRef(0);
  useSpielbild(() => { const warm = bilder.current++ < 12, da = Math.min(1, Math.max(0, (tod.value - ALTWELS.ab) / ALTWELS.dauer)); scene.visible = warm || da > 0; scene.traverse(o => { if (!(o instanceof Mesh)) return; const m = o.material as MeshStandardMaterial; m.opacity = da * da * (3 - 2 * da); if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } o.frustumCulled = !warm; o.castShadow = da > .5; }); });
  const lage = useMemo(() => { const { y, dreh } = altwelslage(x, z, kurs, hoeheAn); return { y, dreh: new Euler().setFromQuaternion(dreh) }; }, [x, z, kurs, hoeheAn]);
  return <primitive object={scene} position={[x - ursprung[0], lage.y - ursprung[1], z - ursprung[2]]} rotation={lage.dreh} dispose={null} />;
}
