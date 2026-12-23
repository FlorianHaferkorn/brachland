/**
 * D762: Der Flussvater am Wehr als bewegtes Modell. Eigener Lader wie bei der Marionette, weil das Netz Gelenke,
 * Karten und Clips trägt und nie mit einem Anbau zusammengelegt wird. Masse stehen in Metern (6,1 m lang, 3,3 m hoch
 * mit Filterbögen), Bodenursprung und Blick (−Z) entsprechen dem starren Modell.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3, type AnimationAction, type Group, type Object3D } from 'three';
import { TIERFEIN, teileSkelett } from '../world/gelenktier.js';
import { nasserGlanz, SPIEGEL, wasserstand, welswasser, WELSKUGEL, type Wasserdaten } from '../world/welswasser.js';
import { useWasserUmgebung } from './WasserUmgebung.js';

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
const neigung = new Quaternion();
/**
 * D1022: Die Arme wiegen mehrere hundert Kilo und tragen Stahl. Sie fahren aus der Ruhe an und kommen ohne Nachfedern zum Stehen
 * (Masse mit Dämpfung, Kreisfrequenz `ZUG`); vorher sprangen sie im ersten Bild mit 46° je Sekunde los.
 */
export interface Armzug { auf: number; tempo: number }
const ZUG = 1.5;
export function armzug(z: Armzug, soll: number, dt: number): void {
  for (let rest = Math.min(dt, .25); rest > 1e-6; rest -= 1 / 60) { const t = Math.min(rest, 1 / 60); z.tempo += (ZUG * ZUG * (soll - z.auf) - 2 * ZUG * z.tempo) * t; z.auf += z.tempo * t; }
}
/** Abspieltempo je Lage. Ein Fisch dieser Masse atmet neun- bis zwölfmal in der Minute (Atemtakt fällt mit Masse hoch −¼), die Clips allein ergäben fünfzehn. */
export const ZEITMASS: Record<Wehrlage, number> = { fern: .62, nah: .78, geheilt: .68 };
/** Pegel neu messen, so viele Sekunden nach einem Wechsel der Lage: Nach der Heilung baut die Szene das Wasser tiefer neu auf. */
const MESSEN = [.2, 1.5, 5, 12];
const TROCKEN = new MeshStandardMaterial();

export function Flussvater({ lage }: { lage: React.RefObject<Wehrlage> }): ReactNode {
  const { scene, animations } = useGLTF(FLUSSVATER_MODELL);
  const spiel = useMemo(() => {
    const mixer = new AnimationMixer(scene), aktionen = new Map<Wehrlage, AnimationAction>();
    for (const [l, name] of Object.entries(WEHRCLIP) as [Wehrlage, string][]) {
      const clip = animations.find(c => c.name === name);
      if (!clip) throw new Error('Clip des Flussvaters fehlt: ' + name);
      aktionen.set(l, mixer.clipAction(clip));
    }
    const befall = scene.getObjectByName('Befall'), arme = befall ? ['Filterbogen_L', 'Filterbogen_R'].map(n => armgelenk(scene, n)) : [];
    // D1022: Nur die neue Fassung trägt Spanten; ohne sie bleibt alles, wie es war.
    const haut = scene.getObjectByName('Haut'), daten = haut?.userData.wasser as Wasserdaten | undefined; if (daten) teileSkelett(scene);
    return { mixer, aktionen, jetzt: null as Wehrlage | null, befall, arme, schwund: 0, zug: { auf: 0, tempo: 0 }, triefen: 0, seit: 0, stand: [SPIEGEL, SPIEGEL],
      gewichte: { fern: { auf: 0, tempo: 0 }, nah: { auf: 0, tempo: 0 }, geheilt: { auf: 0, tempo: 0 } } as Record<Wehrlage, Armzug>,
      stoffe: daten ? [haut, befall].map(o => nasserGlanz((o as Mesh).material as MeshStandardMaterial)) : [],
      wasser: daten ? welswasser(haut as SkinnedMesh, daten) : null };
  }, [scene, animations]);
  useEffect(() => {
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      // Barteln und Bögen verlassen die Hülle der Ruhepose; es ist genau ein Objekt. Die feine Fassung bekommt eine Kugel, die jede Haltung fasst (geprüft im Test).
      if (spiel.wasser && o instanceof SkinnedMesh) o.boundingSphere = WELSKUGEL.clone(); else o.frustumCulled = false;
    });
    return () => { spiel.mixer.stopAllAction(); spiel.jetzt = null; };
  }, [scene, spiel]);
  useEffect(() => () => spiel.wasser?.loese(), [spiel]);
  // Nasse Haut spiegelt denselben Himmel wie das Wasser daneben. Ohne Karte bliebe sie im Baumschatten stumpf und schwarz.
  const szene = useThree(z => z.scene);
  useWasserUmgebung(spiel.stoffe[0] ?? TROCKEN, !!spiel.stoffe[0]); useWasserUmgebung(spiel.stoffe[1] ?? TROCKEN, !!spiel.stoffe[1]);
  const gruppe = useRef<Group>(null);
  useFrame((_, dt) => {
    const soll = lage.current;
    if (soll !== spiel.jetzt) {
      if (spiel.wasser) {
        // D1022: Alle Lagen laufen mit, ihre Anteile wechseln mit derselben Trägheit wie die Arme. So hebt er den Kopf in rund drei Sekunden statt in 1,2.
        if (!spiel.jetzt) for (const [l, a] of spiel.aktionen) { a.reset().setEffectiveTimeScale(ZEITMASS[l]).play(); spiel.gewichte[l].auf = l === soll ? 1 : 0; }
        spiel.seit = 0;
      } else {
        const neu = spiel.aktionen.get(soll)!.reset().play();
        if (spiel.jetzt) neu.crossFadeFrom(spiel.aktionen.get(spiel.jetzt)!, BLENDE, false);
      }
      // Wer ihn schon geheilt antrifft, sieht keinen Umbau.
      if (!spiel.jetzt) spiel.schwund = soll === 'geheilt' ? 1 : 0;
      spiel.jetzt = soll;
    }
    for (const a of spiel.arme) a.o.quaternion.copy(a.ruhe);
    if (spiel.wasser) for (const [l, a] of spiel.aktionen) { armzug(spiel.gewichte[l], l === soll ? 1 : 0, dt); a.setEffectiveWeight(Math.max(0, spiel.gewichte[l].auf)); }
    spiel.mixer.update(Math.min(dt, .1));
    if (!spiel.befall) return;
    armzug(spiel.zug, soll === 'fern' ? 0 : 1, dt);
    spiel.schwund = soll === 'geheilt' ? Math.min(1, spiel.schwund + dt / SCHWUND) : 0;
    spiel.befall.visible = spiel.schwund < 1;
    for (const a of spiel.arme) {
      a.o.scale.setScalar(Math.max(.02, 1 - spiel.schwund ** 2));
      a.o.quaternion.premultiply(neigung.setFromAxisAngle(a.quer, ANGELEGT * (1 - spiel.zug.auf)));
    }
    if (!spiel.wasser || !gruppe.current) return;
    // Beim Heben läuft das Wasser aus dem Wurzelwerk, danach tropft es nach. Angelegt liegen die Bögen im Wasser und geben keines ab.
    spiel.triefen = Math.max(spiel.triefen * Math.exp(-dt / 9), Math.min(1, Math.max(0, spiel.zug.tempo) * 2.2));
    const vorher = spiel.seit; spiel.seit += dt;
    if (MESSEN.some(t => vorher < t && spiel.seit >= t)) spiel.stand = wasserstand(szene, gruppe.current) ?? spiel.stand;
    spiel.wasser.schritt(Math.min(dt, .1), gruppe.current, spiel.stand, (1 - spiel.schwund) * spiel.zug.auf * (.34 + .66 * spiel.triefen), soll === 'geheilt' ? .45 : soll === 'nah' ? 1 : .75);
  });
  return <group ref={gruppe}>
    <primitive object={scene} dispose={null} />
    {spiel.wasser && <><primitive object={spiel.wasser.saum} dispose={null} /><primitive object={spiel.wasser.strom} dispose={null} /></>}
  </group>;
}
