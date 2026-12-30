/** D1745. Einrichtung der einfachen Stuben, wie `Stubenbild.tsx` erst mit dem offenen Fenster geladen und danach freigegeben. */
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { InnenArt } from '../world/stube.js';
import { baueEinrichtung, ladeEinrichtung } from '../world/stubeneinrichtung.js';

/** Himmelslicht: Die Fensterfläche strahlt in den ganzen Halbraum, am stärksten geradeaus. cd je Einheit von `fensterLicht`, Setzung. */
const HIMMEL = 7;

export default function Stubenmoebel({ id, art, fenster, himmel, fertig }: {
  id: string; art: InnenArt; fenster: { mitte: [number, number, number]; breite: number; hoehe: number };
  himmel: { farbe: THREE.Color; staerke: number }; fertig?: () => void;
}) {
  const { scene } = useThree();
  useLayoutEffect(() => {
    const laden = new AbortController(), e = baueEinrichtung(art, id, fenster);
    void ladeEinrichtung(e, laden.signal).then(() => { if (!laden.signal.aborted) fertig?.(); });
    scene.add(e.bau.gruppe);
    return () => { laden.abort(); scene.remove(e.bau.gruppe); e.bau.loese(); };
  }, [scene, id, art, fenster, fertig]);
  const licht = useMemo(() => {
    const [x, y, z] = fenster.mitte, l = new THREE.SpotLight(himmel.farbe, HIMMEL * himmel.staerke, 0, 1.5, 1, 2);
    l.position.set(x, y, z + .1); l.target.position.set(x, y - .25, z + 1);
    return l;
  }, [fenster, himmel]);
  useEffect(() => () => licht.dispose(), [licht]);
  return <><primitive object={licht} /><primitive object={licht.target} /></>;
}
