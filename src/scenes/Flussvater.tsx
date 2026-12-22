/**
 * D762: Der Flussvater am Wehr als bewegtes Modell. Eigener Lader wie bei der Marionette, weil das Netz Gelenke,
 * Karten und Clips trägt und nie mit einem Anbau zusammengelegt wird. Masse stehen in Metern (6,1 m lang, 3,3 m hoch
 * mit Filterbögen), Bodenursprung und Blick (−Z) entsprechen dem starren Modell.
 */
import { useEffect, useMemo, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, Mesh, type AnimationAction } from 'three';

export const FLUSSVATER_MODELL = '/creatures/flussvater-wehr.glb';
export type Wehrlage = 'fern' | 'nah' | 'geheilt';
/** Fern staut er, beim Herankommen stellt er sich, gereinigt liegt er ruhig in der Strömung. */
export const WEHRCLIP: Record<Wehrlage, string> = { fern: 'Stauen', nah: 'Wehrhaltung', geheilt: 'Geheilt' };
const BLENDE = 1.2;

export function Flussvater({ lage }: { lage: React.RefObject<Wehrlage> }): ReactNode {
  const { scene, animations } = useGLTF(FLUSSVATER_MODELL);
  const spiel = useMemo(() => {
    const mixer = new AnimationMixer(scene), aktionen = new Map<Wehrlage, AnimationAction>();
    for (const [l, name] of Object.entries(WEHRCLIP) as [Wehrlage, string][]) {
      const clip = animations.find(c => c.name === name);
      if (!clip) throw new Error('Clip des Flussvaters fehlt: ' + name);
      aktionen.set(l, mixer.clipAction(clip));
    }
    return { mixer, aktionen, jetzt: null as Wehrlage | null };
  }, [scene, animations]);
  useEffect(() => {
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      // Barteln und Bögen verlassen die Hülle der Ruhepose; es ist genau ein Objekt.
      o.frustumCulled = false;
    });
    return () => { spiel.mixer.stopAllAction(); spiel.jetzt = null; };
  }, [scene, spiel]);
  useFrame((_, dt) => {
    const soll = lage.current;
    if (soll !== spiel.jetzt) {
      const neu = spiel.aktionen.get(soll)!.reset().play();
      if (spiel.jetzt) neu.crossFadeFrom(spiel.aktionen.get(spiel.jetzt)!, BLENDE, false);
      spiel.jetzt = soll;
    }
    spiel.mixer.update(Math.min(dt, .1));
  });
  return <primitive object={scene} dispose={null} />;
}
