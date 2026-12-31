/** D1745, D1762. Einrichtung der einfachen Stuben und Zufluchten, wie `Stubenbild.tsx` erst mit dem offenen Fenster geladen und danach freigegeben. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { InnenArt } from '../world/stube.js';
import { baueEinrichtung, ladeEinrichtung } from '../world/stubeneinrichtung.js';

/** Himmelslicht: Die Fensterfläche strahlt in den ganzen Halbraum, am stärksten geradeaus. cd je Einheit von `fensterLicht`, Setzung. */
const HIMMEL = 7;

export default function Stubenmoebel({ id, art, fenster, himmel, spindOffen, fertig }: {
  id: string; art: InnenArt; fenster: { mitte: [number, number, number]; breite: number; hoehe: number };
  himmel: { farbe: THREE.Color; staerke: number }; spindOffen?: boolean; fertig?: () => void;
}) {
  const { scene } = useThree();
  const gebaut = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const laden = new AbortController(), e = baueEinrichtung(art, id, fenster, spindOffen);
    void ladeEinrichtung(e, laden.signal).then(() => { if (!laden.signal.aborted) fertig?.(); });
    scene.add(gebaut.current = e.bau.gruppe);
    return () => { laden.abort(); scene.remove(e.bau.gruppe); e.bau.loese(); };
  }, [scene, id, art, fenster, spindOffen, fertig]);
  // Durch ein offenes Tor steht derselbe Himmel wie im Fenster, je m² mit gleich viel Licht (D1762).
  useLayoutEffect(() => {
    const lichter: THREE.SpotLight[] = [];
    for (const o of gebaut.current!.children) if (o instanceof THREE.Mesh && o.userData.draussen) {
      (o.material as THREE.MeshBasicMaterial).color.copy(himmel.farbe).multiplyScalar(o.userData.draussen);
      if (o.userData.draussen !== 1) continue;
      const { width, height } = (o.geometry as THREE.PlaneGeometry).parameters;
      const tor = new THREE.SpotLight(himmel.farbe, HIMMEL * himmel.staerke * width * height / (fenster.breite * fenster.hoehe), 0, 1.5, 1, 2);
      tor.position.copy(o.position).setZ(o.position.z + .2); tor.target.position.copy(o.position).add(new THREE.Vector3(.3, -.5, 1));
      lichter.push(tor);
    }
    for (const l of lichter) scene.add(l, l.target);
    return () => { for (const l of lichter) { scene.remove(l, l.target); l.dispose(); } };
  }, [scene, id, art, fenster, spindOffen, fertig, himmel]);
  const licht = useMemo(() => {
    const [x, y, z] = fenster.mitte, l = new THREE.SpotLight(himmel.farbe, HIMMEL * himmel.staerke, 0, 1.5, 1, 2);
    l.position.set(x, y, z + .1); l.target.position.set(x, y - .25, z + 1);
    return l;
  }, [fenster, himmel]);
  useEffect(() => () => licht.dispose(), [licht]);
  return <><primitive object={licht} /><primitive object={licht.target} /></>;
}
