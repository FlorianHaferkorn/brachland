/**
 * BRACHLAND: Schlüssel Nummer 3 liegt beim Fund am Stauwehr (D1786)
 *
 * Vierkantschlüssel mit Quergriff und Blechmarke, 12 cm breit, flach auf dem Boden neben dem Stein. Er kommt mit dem Fund
 * in den Beutel; wer den Text schon kennt, nimmt ihn im Vorbeigehen. Ob er liegt, entscheidet `src/spiel/schieberhaus.ts`.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSpielbild } from './spielbild.js';

/** Bückweite in m. */
const NAH = 1.6;
/** Neben dem Stein, dessen Fuß 26 cm breit ist. */
const VERSATZ = [.5, .34] as const;

function baueSchluessel(): THREE.BufferGeometry {
  const teil = (g: THREE.BufferGeometry, farbe: string) => { const t = g.index ? g.toNonIndexed() : g, c = new THREE.Color(farbe), n = t.attributes.position!.count, f = new Float32Array(3 * n); for (let i = 0; i < n; i++) c.toArray(f, 3 * i); t.setAttribute('color', new THREE.BufferAttribute(f, 3)); return t; };
  return mergeGeometries([
    teil(new THREE.CylinderGeometry(.006, .006, .12, 8).rotateZ(Math.PI / 2).translate(0, .009, 0), '#5d5a54'),
    teil(new THREE.BoxGeometry(.015, .015, .1).translate(0, .009, .05), '#6a6760'),
    teil(new THREE.CylinderGeometry(.013, .013, .03, 4, 1).rotateX(Math.PI / 2).translate(0, .011, .105), '#4b4843'),
    teil(new THREE.TorusGeometry(.014, .0015, 5, 14).rotateX(Math.PI / 2).translate(-.066, .006, .004), '#8a867c'),
    teil(new THREE.CylinderGeometry(.021, .021, .0015, 20).translate(-.096, .004, .012), '#a59f90'),
  ])!;
}

export function Schieberschluessel({ ort, hoehe, ziel, gelesen, nimm }: {
  ort?: readonly [number, number, number]; hoehe: (x: number, z: number) => number;
  ziel: React.RefObject<THREE.Object3D | null>; gelesen: boolean; nimm?: () => void;
}) {
  const form = useMemo(baueSchluessel, []), stoff = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .55 }), []);
  useEffect(() => () => { form.dispose(); stoff.dispose(); }, [form, stoff]);
  const lage = useMemo(() => { if (!ort) return null; const x = ort[0] + VERSATZ[0], z = ort[2] + VERSATZ[1]; return new THREE.Vector3(x, hoehe(x, z) + .004, z); }, [ort, hoehe]);
  // Eben erst gelesen: Der Fund und der Schlüssel kommen zusammen mit.
  const vorher = useRef(gelesen);
  useEffect(() => { if (gelesen && !vorher.current) nimm?.(); vorher.current = gelesen; }, [gelesen, nimm]);
  useSpielbild(() => { const p = ziel.current?.position; if (gelesen && lage && p && Math.hypot(p.x - lage.x, p.z - lage.z) < NAH) nimm?.(); });
  return lage && <mesh name="Schlüssel Nummer 3" geometry={form} material={stoff} position={lage} rotation={[0, .9, 0]} castShadow receiveShadow />;
}
