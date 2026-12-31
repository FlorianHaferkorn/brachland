/** D1745, D1762. Einrichtung der einfachen Stuben und Zufluchten, wie `Stubenbild.tsx` erst mit dem offenen Fenster geladen und danach freigegeben. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { InnenArt } from '../world/stube.js';
import { baueEinrichtung, ladeEinrichtung } from '../world/stubeneinrichtung.js';

/** Himmelslicht: Die Fensterfläche strahlt in den ganzen Halbraum, am stärksten geradeaus. cd je Einheit von `fensterLicht`, Setzung. */
const HIMMEL = 7;
/** So lange wartet der Raum höchstens auf seine Bilder und Modelle; was später kommt, erscheint nach. */
const LADEN_MS = 8000;
/** So lange wartet er danach höchstens auf seine Grafikprogramme. */
const UEBERSETZEN_MS = 6000;

export default function Stubenmoebel({ id, art, fenster, himmel, spindOffen, fertig }: {
  id: string; art: InnenArt; fenster: { mitte: [number, number, number]; breite: number; hoehe: number };
  himmel: { farbe: THREE.Color; staerke: number }; spindOffen?: boolean; /** Bekommt die Neigung am Fenster, damit die Scheibe zum schiefen Rahmen passt. */ fertig?: (fensterstand: THREE.Matrix4) => void;
}) {
  const { scene, gl, camera } = useThree();
  const gebaut = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const laden = new AbortController(), e = baueEinrichtung(art, id, fenster, spindOffen);
    scene.add(gebaut.current = e.bau.gruppe);
    // Erst mit allen Karten übersetzen und dann zeigen, sonst entstünde jedes Grafikprogramm zweimal. Lichter bleiben an, ihre Zahl steckt in den Programmen.
    const verborgen = (ja: boolean) => { e.bau.gruppe.userData.verborgen = ja; for (const o of e.bau.gruppe.children) if (!(o instanceof THREE.Light)) o.visible = !ja; };
    const geladen = ladeEinrichtung(e, laden.signal);
    verborgen(true);
    void Promise.race([geladen.catch(grund => console.warn('Stube unvollständig', grund)), new Promise(ok => setTimeout(ok, LADEN_MS))]).then(async () => {
      if (laden.signal.aborted) return;
      verborgen(true);
      await Promise.race([gl.compileAsync(scene, camera), new Promise(ok => setTimeout(ok, UEBERSETZEN_MS))]).catch(() => {});
      if (laden.signal.aborted) return;
      verborgen(false); fertig?.(e.fensterstand);
    });
    return () => { laden.abort(); scene.remove(e.bau.gruppe); e.bau.loese(); };
  }, [scene, gl, camera, id, art, fenster, spindOffen, fertig]);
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
