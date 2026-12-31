/**
 * D1781: Der Flussvater als ganzes langes Tier, verwachsen mit dem Betonwehr (`?flut=1&welslang=1`). Er liegt fest: Die Szene dreht und hebt ihn nicht, nur
 * Vorderleib, Maul, Kiemen, Barteln und Schwanzende bewegen sich. Kampfwerte und Trefferkörper bleiben die der grossen Fassung (`content/regentenkampf/flussvater.json`).
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, Mesh, Quaternion, SkinnedMesh, Sphere, Vector3, type Group, type MeshStandardMaterial, type Object3D } from 'three';
import { FLUTPEGEL } from '../world/flutpegel.js';
import { teileSkelett } from '../world/gelenktier.js';
import { nasserGlanz, welswasser, type Wasserdaten, type Wurf } from '../world/welswasser.js';
import { armzug, kampfclip, kampfzusatz, mischerstand, type Kampfzeiten, type Wehrkampf, type Wehrlage } from './Flussvater.js';
import { useSpielbild } from './spielbild.js';
import { useWasserUmgebung } from './WasserUmgebung.js';

export const WELSLANG_MODELL = '/creatures/flussvater-lang.glb';
/** Hülle im Raum des Modells: fasst Kopf, Barteln, Heck und Wurfwasser in jeder Haltung. */
export const LANGKUGEL = new Sphere(new Vector3(-2, -.5, 4.5), 21);
/** Gelenke, in denen er sich ins Ziel krümmt, mit Anteil; zusammen höchstens `KRUEMMT`. Ein Leib dieser Dicke biegt sich nur flach. */
const ZIELT = [['Leib_2', .25], ['Leib_3', .30], ['Nacken', .25], ['Kopf', .20]] as const, KRUEMMT = .34;
/** Läuft das Wasser ab, sinkt der Vorderleib um höchstens so viele Meter, dann liegt er auf dem Bett (Tiefe 4,4 m, Bauch 1,5 m unter der Achse). */
const SINKT = 2.6, VORDERLEIB = 12;
const klemme = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), wende = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));

/** Senkrechte und Querachse des Raums im Raum des Elterngelenks, aus der Ruhelage. */
function achsen(scene: Object3D, name: string) {
  const o = scene.getObjectByName(name)!, q = new Quaternion(); for (let e = o.parent; e && e !== scene; e = e.parent) q.premultiply(e.quaternion);
  const eigen = q.clone().multiply(o.quaternion); q.invert();
  return { o, hoch: new Vector3(0, 1, 0).applyQuaternion(q), quer: new Vector3(1, 0, 0).applyQuaternion(eigen).applyQuaternion(q) };
}
/** Das Wasser rechnet mit einem Leib längs −z (`welswasser.ts`). Seine Ebene liegt deshalb gedreht im Modell: Ursprung auf dem Vorderleib, −z zum Maul. */
export const WASSERLAGE = { ort: [-7.25, 0, 3.15], dreh: 2.27 } as const;
/** Hülle des Wassers in dieser Ebene. */
const WASSERKUGEL = new Sphere(new Vector3(0, 0, -2), 20);
/** Was ein Schlag aufwirft, in der Ebene des Wassers; der Trefferkörper des Kampfs sitzt bei z = −6,6. */
export function langwurf(name: string): Wurf[] {
  const vorn = (w: number, weit: number): [number, number, number] => [-Math.sin(w) * weit, 0, -6.6 - Math.cos(w) * weit];
  const w = (seite: number, weit: number, tempo: [number, number], faecher: number, anteil: number, schlamm: number): Wurf => ({ ort: vorn(seite, weit), richtung: seite, faecher, tempo, anteil, schlamm });
  if (name === 'Wehrschlag_L') return [w(1.1, 2.6, [4, 9], .7, 1, .35)];
  if (name === 'Wehrschlag_R') return [w(-1.1, 2.6, [4, 9], .7, 1, .15)];
  if (name === 'Wehrschlag_S') return [w(1.7, 2.2, [4, 8], .8, .5, .3), w(-1.7, 2.2, [4, 8], .8, .5, .1)];
  if (name === 'Stauwelle') return [w(0, 4.8, [5, 11], .8, .6, .1), w(1.2, 2.4, [4, 8], .6, .2, .2), w(-1.2, 2.4, [4, 8], .6, .2, .1)];
  if (name === 'Schlickgriff') return [w(1.5, 2.3, [3, 8], 1.4, .5, .8), w(-1.5, 2.3, [3, 8], 1.4, .5, .8)];
  if (name === 'Klaerstrom') return [w(1.9, 2.0, [4, 9], .9, .5, .15), w(-1.9, 2.0, [4, 9], .9, .5, .15)];
  return [w(.9, 2.4, [2, 5], .8, .5, .3), w(-.9, 2.4, [2, 5], .8, .5, .2)];
}

export function Welslang({ ort, lage, kampf, tot }: { ort: readonly [number, number, number]; lage: React.RefObject<Wehrlage>; kampf?: React.RefObject<Wehrkampf | null>; /** Besiegt oder gereinigt: Er stirbt (Flo, 31.12.2026), sein Leib bleibt im Wehr. */ tot: boolean }): ReactNode {
  const { scene, animations } = useGLTF(WELSLANG_MODELL), ebene = useRef<Group>(null);
  const spiel = useMemo(() => {
    teileSkelett(scene);
    const mixer = new AnimationMixer(scene), haut = scene.getObjectByName('Haut') as SkinnedMesh, { Sterben: [sterben], ...zeiten } = haut.userData.kampf as Kampfzeiten, clip = (n: string) => mixer.clipAction(animations.find(c => c.name === n)!);
    const lauf = new Map([...kampfzusatz(animations, zeiten)].map(([n, c]) => { const a = mixer.clipAction(c); a.paused = true; return [n, { a, w: 0 }]; }));
    // Tropfen und Uhr in wahrer Grösse, dazu das Wellenfeld der grossen Fassung: deshalb ein Massstab knapp über eins.
    const wasser = welswasser(haut, { ...haut.userData.wasser as Wasserdaten, umriss: .9 }, 1.0001);
    const ruhe = clip('Ruhe'), ende = clip('Sterben'); ende.paused = true;
    const zielt = ZIELT.map(([n, w]) => ({ ...achsen(scene, n), w })), sinkt = [['Leib_0', 1], ['Nacken', -.7]].map(([n, w]) => ({ ...achsen(scene, n as string), w: w as number }));
    // Die Regendecke nimmt dem Tal das halbe Licht; die Farbkarte ist nach Fotos im Trockenen gemischt.
    const stoff = haut.material as MeshStandardMaterial; stoff.color.setScalar(2.6);
    return { mixer, zeiten, sterben, lauf, wasser, ruhe, ende, zielt, sinkt, roh: mischerstand([...new Set([...zielt, ...sinkt].map(g => g.o))]), stoffe: [nasserGlanz(stoff, true, .9, true)], name: '', platsch: 0, krumm: { auf: 0, tempo: 0 }, tod: -1, lief: false };
  }, [scene, animations]);
  useEffect(() => {
    scene.traverse(o => { if (!(o instanceof Mesh)) return; o.castShadow = o.receiveShadow = true; o.renderOrder = -600; if (o instanceof SkinnedMesh) o.boundingSphere = LANGKUGEL.clone(); });
    const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser; for (const n of [saum, strom, spritzer, schwall, feld, gischt]) n.geometry.boundingSphere = WASSERKUGEL.clone();
    spiel.ruhe.reset().play();
    return () => { spiel.mixer.stopAllAction(); };
  }, [scene, spiel]);
  useEffect(() => () => spiel.wasser.loese(), [spiel]);
  useWasserUmgebung(spiel.stoffe[0], true); useWasserUmgebung(spiel.wasser.feld.material, true);
  const dreh = useMemo(() => new Quaternion(), []);
  useSpielbild((_, bildzeit) => {
    const k = kampf?.current, dt = Math.min(k?.dt ?? bildzeit, .1), s = spiel, stirbt = tot || k?.phase === 'gefallen';
    // Wer ihn schon tot antrifft, sieht das Ende, nicht das Sterben.
    if (stirbt) s.tod = s.tod < 0 ? (s.lief ? 0 : s.sterben) : Math.min(s.sterben, s.tod + dt); else s.tod = -1; s.lief = true;
    const c = k && !stirbt ? kampfclip(k, s.zeiten, s.name) : null; s.platsch *= Math.exp(-dt * 1.6);
    if (c) { const a = s.lauf.get(c.name)!.a, hin = s.zeiten[c.name].length > 1 ? s.zeiten[c.name][0] : .5; if (s.name === c.name && a.time < hin && c.t >= hin) { s.platsch = 1; if (c.name !== 'Umschalten') s.wasser.wirf(langwurf(c.name)); } a.time = c.t; }
    s.name = c?.name ?? '';
    for (const [n, l] of s.lauf) { l.w += ((n === s.name ? 1 : 0) - l.w) * (1 - Math.exp(-dt * 14)); if (l.w < 1e-3) { if (n !== s.name) { if (l.w) l.a.stop(); l.w = 0; } } else { l.a.play(); l.a.paused = true; } l.a.setEffectiveWeight(l.w); }
    // Das Sterben löst die Ruhe in einer Sekunde ab.
    const weg = s.tod < 0 ? 0 : klemme(s.tod, 0, 1); s.ruhe.setEffectiveWeight(1 - weg); if (weg > 0) { s.ende.play(); s.ende.paused = true; s.ende.time = s.tod; s.ende.setEffectiveWeight(weg); } else if (s.ende.getEffectiveWeight() > 0) s.ende.stop();
    s.roh.vor(); s.mixer.update(dt); s.roh.nach();
    // Er krümmt sich träge zum Ziel, wie die Arme der alten Fassung ohne Nachfedern.
    armzug(s.krumm, k && !stirbt && k.phase !== 'betaeubt' ? klemme(wende(k.ziel - k.achse), -1, 1) * KRUEMMT : 0, dt);
    for (const { o, hoch, w } of s.zielt) o.quaternion.premultiply(dreh.setFromAxisAngle(hoch, s.krumm.auf * w));
    const ab = Math.asin(Math.min(SINKT, FLUTPEGEL[1]) / VORDERLEIB); if (ab > 0) for (const { o, quer, w } of s.sinkt) o.quaternion.premultiply(dreh.setFromAxisAngle(quer, -ab * w));
    if (!ebene.current) return;
    const pegel = -FLUTPEGEL[1], lebt = s.tod < 0 ? 1 : 1 - .8 * klemme(s.tod / s.sterben, 0, 1);
    s.wasser.schritt(dt, ebene.current, [pegel, pegel], (.14 + .86 * s.platsch) * lebt, ((lage.current === 'fern' ? .22 : .32) + 1.4 * s.platsch) * lebt);
  });
  const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser;
  return <group name="Welslang" position={[...ort]}><primitive object={scene} dispose={null} /><group ref={ebene} position={[...WASSERLAGE.ort]} rotation-y={WASSERLAGE.dreh}>{[saum, strom, spritzer, schwall, feld, gischt].map(n => <primitive key={n.name} object={n} dispose={null} />)}</group></group>;
}
