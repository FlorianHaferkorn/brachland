/**
 * D762: Der Flussvater am Wehr als bewegtes Modell. Eigener Lader wie bei der Marionette, weil das Netz Gelenke,
 * Karten und Clips trägt und nie mit einem Anbau zusammengelegt wird. Masse stehen in Metern (6,1 m lang, 3,3 m hoch
 * mit Filterbögen), Bodenursprung und Blick (−Z) entsprechen dem starren Modell.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useSpielbild } from './spielbild.js';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, Mesh, Quaternion, Vector3, type AnimationAction, type Object3D } from 'three';
import { TIERFEIN } from '../world/gelenktier.js';
import { begrenzeFigur, FIGURGRENZE_AN, FLUSSVATER_WEITE, type Figurgrenze } from '../world/figurgrenze.js';
import { ladezeit } from './ladezeit.js';

/**
 * D843: Die feine Fassung liegt auf dem Bett auf, das Wasser reicht bis ans Kinn. Ihr Netz `Befall` trägt nur die Arme mit
 * Rippen, Wurzelwerk und Wehrstahl. Von weitem liegen sie auf dem Rücken, beim Herankommen richtet er sie auf; geheilt
 * ziehen sie sich zurück. Er taucht nicht ab wie die alte Fassung (D243): Unter ihm liegt das Bachbett.
 */
export const FLUSSVATER_MODELL = TIERFEIN ? '/creatures/flussvater-fein.glb' : '/creatures/flussvater-wehr.glb';
export type Wehrlage = 'fern' | 'nah' | 'geheilt';
/** Fern staut er, beim Herankommen stellt er sich, gereinigt liegt er ruhig in der Strömung. */
export const WEHRCLIP: Record<Wehrlage, string> = { fern: 'Stauen', nah: 'Wehrhaltung', geheilt: 'Geheilt' };
const BLENDE = 1.2;
/** Sekunden, in denen die Arme nach der Heilung vergehen. */
const SCHWUND = 5;
/** Neigung der angelegten Arme nach hinten, Radiant. */
const ANGELEGT = 1.15;
/** Gelenk mit Ruhelage und der Querachse des Tiers im Raum seines Elternteils. */
function armgelenk(scene: Object3D, name: string) {
  const o = scene.getObjectByName(name)!, q = new Quaternion();
  for (let e = o.parent; e && e !== scene; e = e.parent) q.premultiply(e.quaternion);
  return { o, ruhe: o.quaternion.clone(), quer: new Vector3(1, 0, 0).applyQuaternion(q.invert()) };
}
const neigung = new Quaternion(), ort = new Vector3();

export function Flussvater({ lage }: { lage: React.RefObject<Wehrlage> }): ReactNode {
  const { scene, animations } = useGLTF(FLUSSVATER_MODELL);
  const grenze = useRef<Figurgrenze>(null);
  const spiel = useMemo(() => {
    const mixer = new AnimationMixer(scene), aktionen = new Map<Wehrlage, AnimationAction>();
    for (const [l, name] of Object.entries(WEHRCLIP) as [Wehrlage, string][]) {
      const clip = animations.find(c => c.name === name);
      if (!clip) throw new Error('Clip des Flussvaters fehlt: ' + name);
      aktionen.set(l, mixer.clipAction(clip));
    }
    const befall = scene.getObjectByName('Befall'), arme = befall ? ['Filterbogen_L', 'Filterbogen_R'].map(n => armgelenk(scene, n)) : [];
    return { mixer, aktionen, jetzt: null as Wehrlage | null, befall, arme, schwund: 0, auf: 0 };
  }, [scene, animations]);
  useEffect(() => {
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      // Barteln und Bögen verlassen die Hülle der Ruhepose; es ist genau ein Objekt.
      o.frustumCulled = false;
    });
    // Die Kugel fasst auch aufgestellte Arme und Barteln; sie ersetzt die Hülle der Ruhepose.
    grenze.current = FIGURGRENZE_AN ? begrenzeFigur(scene, new Vector3(0, 1.5, 0), 7) : null;
    return () => { grenze.current?.loese(); grenze.current = null; scene.visible = true; spiel.mixer.stopAllAction(); spiel.jetzt = null; };
  }, [scene, spiel]);
  useSpielbild(({ camera }, dt) => {
    if (grenze.current) {
      const ruht = ladezeit() !== null && scene.getWorldPosition(ort).distanceTo(camera.position) > FLUSSVATER_WEITE;
      grenze.current.ruhe(ruht); scene.visible = !ruht;
      if (ruht) return;
    }
    const soll = lage.current;
    if (soll !== spiel.jetzt) {
      const neu = spiel.aktionen.get(soll)!.reset().play();
      if (spiel.jetzt) neu.crossFadeFrom(spiel.aktionen.get(spiel.jetzt)!, BLENDE, false);
      // Wer ihn schon geheilt antrifft, sieht keinen Umbau.
      else spiel.schwund = soll === 'geheilt' ? 1 : 0;
      spiel.jetzt = soll;
    }
    for (const a of spiel.arme) a.o.quaternion.copy(a.ruhe);
    spiel.mixer.update(Math.min(dt, .1));
    if (!spiel.befall) return;
    spiel.auf += ((soll === 'fern' ? 0 : 1) - spiel.auf) * Math.min(1, dt * .7);
    spiel.schwund = soll === 'geheilt' ? Math.min(1, spiel.schwund + dt / SCHWUND) : 0;
    spiel.befall.visible = spiel.schwund < 1;
    for (const a of spiel.arme) {
      a.o.scale.setScalar(Math.max(.02, 1 - spiel.schwund ** 2));
      a.o.quaternion.premultiply(neigung.setFromAxisAngle(a.quer, ANGELEGT * (1 - spiel.auf)));
    }
  });
  return <primitive object={scene} dispose={null} />;
}
