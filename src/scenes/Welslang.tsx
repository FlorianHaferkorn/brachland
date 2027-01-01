/**
 * D1781: Der Flussvater als ganzes langes Tier, verwachsen mit dem Betonwehr (`?flut=1&welslang=1`). Er liegt fest: Die Szene dreht und hebt ihn nicht, nur
 * Vorderleib, Maul, Kiemen, Barteln und Schwanzende bewegen sich. Kampfwerte und Trefferkörper bleiben die der grossen Fassung (`content/regentenkampf/flussvater.json`).
 */
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, Mesh, Quaternion, SkinnedMesh, Sphere, Vector3, type Bone, type Group, type MeshStandardMaterial, type Object3D } from 'three';
import { FLUTPEGEL, WEHRUHR } from '../world/flutpegel.js';
import { teileSkelett } from '../world/gelenktier.js';
import { ALTWELS, AUFTRITT, auftrittsstand, fadenfront, ZERFALL, zerfallen, zieheAuftritt } from '../world/welslang.js';
import { pilzflocken, pilzleib, pilzwerte } from '../world/welspilz.js';
import { Altwels } from './Altwels.js';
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
  if (name === 'Aufbaeumen' || name === 'Sterben') return [w(0, 4.8, [5, 11], .9, .5, .2), w(1.3, 2.4, [4, 9], .8, .25, .25), w(-1.3, 2.4, [4, 9], .8, .25, .15)];
  if (name === 'Stauwelle') return [w(0, 4.8, [5, 11], .8, .6, .1), w(1.2, 2.4, [4, 8], .6, .2, .2), w(-1.2, 2.4, [4, 8], .6, .2, .1)];
  if (name === 'Schlickgriff') return [w(1.5, 2.3, [3, 8], 1.4, .5, .8), w(-1.5, 2.3, [3, 8], 1.4, .5, .8)];
  if (name === 'Klaerstrom') return [w(1.9, 2.0, [4, 9], .9, .5, .15), w(-1.9, 2.0, [4, 9], .9, .5, .15)];
  return [w(.9, 2.4, [2, 5], .8, .5, .3), w(-.9, 2.4, [2, 5], .8, .5, .2)];
}

/** Bartfaden, der ein Ziel in der Welt sucht (D1789): drei Gelenke, von der Spitze her nachgeführt, je höchstens `BIEGT` aus der Haltung der Bewegung. */
const BIEGT = 2.1, EIN = new Quaternion();
export function bartgriff(scene: Object3D, haut: SkinnedMesh, seite: 'L' | 'R') {
  const kette = ['Bartel_', 'Bartelmitte_', 'Bartelspitze_'].map(n => scene.getObjectByName(n + seite) as Bone), nr = haut.skeleton.bones.indexOf(kette[2]), inv = haut.skeleton.boneInverses[nr];
  const { position: P, skinIndex: I, skinWeight: W } = haut.geometry.attributes, v = new Vector3(), ende = new Vector3(); let weit = 0;
  for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === nr && W.getComponent(i, k) > .9) { v.fromBufferAttribute(P, i).applyMatrix4(haut.bindMatrix).applyMatrix4(inv); if (v.length() > weit) { weit = v.length(); ende.copy(v); } }
  const wurzel = new Vector3(), spitze = new Vector3(), gelenk = new Vector3(), a = new Vector3(), b = new Vector3(), ziel = new Vector3(), q = new Quaternion(), p = new Quaternion(), eigen = new Quaternion(), ruhe = kette.map(() => new Quaternion()), fest = kette.map(() => new Quaternion());
  kette[0].updateWorldMatrix(true, true); kette[0].getWorldPosition(wurzel);
  const laenge = kette[1].getWorldPosition(a).distanceTo(wurzel) + kette[2].getWorldPosition(b).distanceTo(a) + weit;
  return { laenge, wurzel: () => kette[0].getWorldPosition(wurzel), spitze: () => spitze.copy(ende).applyMatrix4(kette[2].matrixWorld),
    /** Führt die Spitze mit dem Anteil `g` zum Ziel; liefert den Restabstand. */
    greife(nach: Vector3, g: number): number {
      kette[0].updateWorldMatrix(true, true); kette[0].getWorldPosition(wurzel); ziel.copy(nach).sub(wurzel); const l = ziel.length(); ziel.multiplyScalar(Math.min(1, laenge * .94 / l)).add(wurzel); kette.forEach((k, i) => ruhe[i].copy(k.quaternion));
      for (let runde = 0; runde < 14; runde++) for (let i = 2; i >= 0; i--) { const k = kette[i]; k.getWorldPosition(gelenk); spitze.copy(ende).applyMatrix4(kette[2].matrixWorld); k.parent!.getWorldQuaternion(p).invert();
        a.copy(spitze).sub(gelenk).applyQuaternion(p).normalize(); b.copy(ziel).sub(gelenk).applyQuaternion(p).normalize(); k.quaternion.premultiply(q.setFromUnitVectors(a, b).slerp(EIN, .45));
        const zu = ruhe[i].angleTo(k.quaternion); if (zu > BIEGT) { eigen.copy(k.quaternion); k.quaternion.copy(ruhe[i]).slerp(eigen, BIEGT / zu); } k.updateWorldMatrix(false, true); }
      const rest = spitze.copy(ende).applyMatrix4(kette[2].matrixWorld).distanceTo(nach); kette.forEach((k, i) => { fest[i].copy(k.quaternion); k.quaternion.copy(ruhe[i]).slerp(fest[i], g); }); kette[0].updateWorldMatrix(false, true); return rest;
    } };
}

export function Welslang({ ort, lage, kampf, tot, ziel, hoeheAn, freigeben }: { ort: readonly [number, number, number]; lage: React.RefObject<Wehrlage>; kampf?: React.RefObject<Wehrkampf | null>; /** Besiegt oder gereinigt: Er stirbt (Flo, 31.12.2026), danach zerfällt sein Leib und der Durchlass ist frei (D1789). */ tot: boolean; /** Figur im Raum der Szene; sie sucht der Bartfaden. */ ziel?: React.RefObject<Object3D | null>; hoeheAn?: (x: number, z: number) => number; /** Öffnet die Sperrkreise des Leibs. */ freigeben?: () => void }): ReactNode {
  const { scene, animations } = useGLTF(WELSLANG_MODELL), ebene = useRef<Group>(null);
  const spiel = useMemo(() => {
    teileSkelett(scene);
    const mixer = new AnimationMixer(scene), haut = scene.getObjectByName('Haut') as SkinnedMesh, { Sterben: [sterben, aufschlag], ...zeiten } = haut.userData.kampf as Kampfzeiten, clip = (n: string) => mixer.clipAction(animations.find(c => c.name === n)!);
    const lauf = new Map([...kampfzusatz(animations, zeiten)].map(([n, c]) => { const a = mixer.clipAction(c); a.paused = true; return [n, { a, w: 0 }]; }));
    // Tropfen und Uhr in wahrer Grösse, dazu das Wellenfeld der grossen Fassung: deshalb ein Massstab knapp über eins.
    const wasser = welswasser(haut, { ...haut.userData.wasser as Wasserdaten, umriss: .9 }, 1.0001);
    const ruhe = clip('Ruhe'), ende = clip('Sterben'); ende.paused = true;
    const zielt = ZIELT.map(([n, w]) => ({ ...achsen(scene, n), w })), sinkt = [['Leib_0', 1], ['Nacken', -.7]].map(([n, w]) => ({ ...achsen(scene, n as string), w: w as number }));
    // Die Regendecke nimmt dem Tal das halbe Licht; die Farbkarte ist nach Fotos im Trockenen gemischt.
    const stoff = haut.material as MeshStandardMaterial; stoff.color.setScalar(2.6);
    // D1789: Fäden und Zerfall im Stoff, für alle Teile dieselben Werte.
    const pilz = pilzwerte(), mass = { vorn: haut.userData.vorn as number, lang: haut.userData.lang as number }, nass = nasserGlanz(stoff, true, .9, true); scene.traverse(o => { if (o instanceof SkinnedMesh) pilzleib(o.material as MeshStandardMaterial, pilz, mass, o === haut); });
    const griff = { L: bartgriff(scene, haut, 'L'), R: bartgriff(scene, haut, 'R') };
    // Achse in Ruhe: Ort jedes Gelenks der Kette und seine Länge ab dem Maul (z der Bindung).
    scene.updateMatrixWorld(true); const pegel = { value: 0 }, achse = haut.skeleton.bones.flatMap((b, i) => (/^(Leib_|Schwanz_|Nacken|Kopf)/.test(b.name) ? [[mass.vorn - haut.skeleton.boneInverses[i].elements[14], ...b.getWorldPosition(new Vector3()).toArray()] as [number, number, number, number]] : [])).sort((a, b) => a[0] - b[0]), flocken = pilzflocken(achse, pilz, pegel);
    return { flocken, pegel, pilz, mass, griff, auftritt: auftrittsstand(), arm: { seite: 'L' as 'L' | 'R', g: 0, rest: 9, wo: new Vector3() }, aufschlag, schluss: ZERFALL.ab + ZERFALL.dauer + 12, frei: false, mixer, zeiten, sterben, lauf, wasser, ruhe, ende, zielt, sinkt, roh: mischerstand([...new Set([...zielt, ...sinkt].map(g => g.o))]), stoffe: [nass], name: '', platsch: 0, krumm: { auf: 0, tempo: 0 }, tod: -1, lief: false };
  }, [scene, animations]);
  useEffect(() => {
    scene.traverse(o => { if (!(o instanceof Mesh)) return; o.castShadow = o.receiveShadow = true; o.renderOrder = -600; if (o instanceof SkinnedMesh) o.boundingSphere = LANGKUGEL.clone(); });
    const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser; for (const n of [saum, strom, spritzer, schwall, feld, gischt]) n.geometry.boundingSphere = WASSERKUGEL.clone();
    spiel.ruhe.reset().play();
    return () => { spiel.mixer.stopAllAction(); WEHRUHR[0] = -1; };
  }, [scene, spiel]);
  useEffect(() => () => spiel.wasser.loese(), [spiel]);
  useWasserUmgebung(spiel.stoffe[0], true); useWasserUmgebung(spiel.wasser.feld.material, true);
  const dreh = useMemo(() => new Quaternion(), []), bein = useMemo(() => new Vector3(), []), [erlebt, setErlebt] = useState(false);
  useSpielbild((_, bildzeit) => {
    const k = kampf?.current, dt = Math.min(k?.dt ?? bildzeit, .1), s = spiel, stirbt = tot || k?.phase === 'gefallen';
    // Wer ihn schon tot antrifft, sieht das Ende, nicht das Sterben.
    if (stirbt) { const vor = s.tod; s.tod = s.tod < 0 ? (s.lief ? 0 : s.schluss) : Math.min(s.schluss, s.tod + dt); if (vor < 0 && s.tod === 0) setErlebt(true); if (vor < s.aufschlag && s.tod >= s.aufschlag && s.tod < s.sterben) { s.platsch = 1; s.wasser.wirf(langwurf('Sterben')); } } else s.tod = -1; s.lief = true; WEHRUHR[0] = s.tod;
    const fig = ziel?.current?.position, auf = zieheAuftritt(s.auftritt, dt, { abstand: fig ? Math.hypot(fig.x - s.griff.L.wurzel().x, fig.z - s.griff.L.wurzel().z) : Infinity, beruehrt: s.arm.g > .9 && s.arm.rest < .45, kaempft: !!k, tot: stirbt }, s.zeiten.Aufbaeumen.reduce((a, b) => a + b, 0));
    const c = k && !stirbt ? kampfclip(k, s.zeiten, s.name) : auf.phase === 'steigt' ? { name: 'Aufbaeumen', t: auf.t } : null; s.platsch *= Math.exp(-dt * 1.6);
    if (c) { const a = s.lauf.get(c.name)!.a, hin = s.zeiten[c.name].length > 1 ? s.zeiten[c.name][0] : .5; if (s.name === c.name && a.time < hin && c.t >= hin) { s.platsch = 1; if (c.name !== 'Umschalten') s.wasser.wirf(langwurf(c.name)); } a.time = c.t; }
    s.name = c?.name ?? '';
    for (const [n, l] of s.lauf) { l.w += ((n === s.name ? 1 : 0) - l.w) * (1 - Math.exp(-dt * 14)); if (l.w < 1e-3) { if (n !== s.name) { if (l.w) l.a.stop(); l.w = 0; } } else { l.a.play(); l.a.paused = true; } l.a.setEffectiveWeight(l.w); }
    // Das Sterben löst die Ruhe in einer Sekunde ab.
    const weg = s.tod < 0 ? 0 : klemme(s.tod, 0, 1); s.ruhe.setEffectiveWeight(1 - weg); if (weg > 0) { s.ende.play(); s.ende.paused = true; s.ende.time = Math.min(s.tod, s.sterben); s.ende.setEffectiveWeight(weg); } else if (s.ende.getEffectiveWeight() > 0) s.ende.stop();
    s.roh.vor(); s.mixer.update(dt); s.roh.nach();
    // Er krümmt sich träge zum Ziel, wie die Arme der alten Fassung ohne Nachfedern.
    armzug(s.krumm, k && !stirbt && k.phase !== 'betaeubt' ? klemme(wende(k.ziel - k.achse), -1, 1) * KRUEMMT : 0, dt);
    for (const { o, hoch, w } of s.zielt) o.quaternion.premultiply(dreh.setFromAxisAngle(hoch, s.krumm.auf * w));
    const ab = Math.asin(Math.min(SINKT, FLUTPEGEL[1]) / VORDERLEIB); if (ab > 0) for (const { o, quer, w } of s.sinkt) o.quaternion.premultiply(dreh.setFromAxisAngle(quer, -ab * w));
    // Der Bartfaden sucht erst am Boden, dann das Bein hinauf bis zur Klammer.
    const tastet = auf.phase === 'tastet' && !!fig; if (tastet && auf.t <= dt) { const l = s.griff.L.wurzel().distanceTo(fig), r = s.griff.R.wurzel().distanceTo(fig); s.arm.seite = l < r ? 'L' : 'R'; }
    s.arm.g += ((tastet ? 1 : 0) - s.arm.g) * (1 - Math.exp(-dt * (tastet ? 2.2 : 9)));
    if (s.arm.g > .004) { const g = s.griff[s.arm.seite];
      if (tastet) { const w = g.wurzel(), such = klemme(auf.t / AUFTRITT.sucht, 0, 1), hinauf = klemme((auf.t - AUFTRITT.sucht) / AUFTRITT.klettert, 0, 1), weit = Math.hypot(w.x - fig.x, w.z - fig.z) || 1, quer = .7 * (1 - such) * Math.sin(auf.t * 4.2) + .05 * Math.sin(auf.t * 7) * (1 - hinauf);
        bein.set(fig.x + (w.x - fig.x) / weit * .28 - (w.z - fig.z) / weit * quer, fig.y + .12 + (AUFTRITT.klammer - .12) * hinauf * hinauf * (3 - 2 * hinauf) + .10 * Math.abs(Math.sin(auf.t * 5)) * (1 - such), fig.z + (w.z - fig.z) / weit * .28 + (w.x - fig.x) / weit * quer);
        if (auf.t <= dt) s.arm.wo.copy(bein); else s.arm.wo.lerp(bein, 1 - Math.exp(-dt * 7)); }
      s.arm.rest = g.greife(s.arm.wo, s.arm.g * s.arm.g * (3 - 2 * s.arm.g)); }
    // Im Tod hält kein Muskel mehr die Bartfäden: Sie sinken neben dem Kopf auf den Grund.
    if (s.tod > 11 && s.tod < ZERFALL.ab + 4 && hoeheAn) { const g = klemme((s.tod - 11) / 3.5, 0, 1); for (const L of ['L', 'R'] as const) { const b = s.griff[L]; bein.copy(b.spitze()); bein.y = hoeheAn(bein.x, bein.z) + .1; b.greife(bein, g * g * (3 - 2 * g)); } }
    // Fäden: heller, wenn er sich regt; im Tod erlöschen sie vom Kopf zum Schwanz.
    const hell = stirbt ? 1.25 : auf.phase === 'steigt' ? 1.25 : tastet ? .6 : k ? .8 : .3; s.pilz.licht.value += (hell - s.pilz.licht.value) * (1 - Math.exp(-dt * 2)); s.pilz.uhr.value += dt; s.pilz.tod.value = s.tod; s.pilz.front.value = s.tod < 0 ? -3 : fadenfront(s.tod, s.mass.lang);
    const frei = s.tod > 0 && zerfallen(s.tod, s.mass.vorn - 8, s.mass.lang) > .8; if (frei && !s.frei) { s.frei = true; freigeben?.(); }
    s.pegel.value = -FLUTPEGEL[1]; s.flocken.visible = s.tod > ZERFALL.ab && s.tod < s.schluss;
    const weggefallen = s.tod >= ZERFALL.ab + ZERFALL.dauer; if (scene.visible === weggefallen) scene.visible = !weggefallen;
    if (!ebene.current) return; ebene.current.visible = s.tod < ZERFALL.ab + 2;
    const pegel = -FLUTPEGEL[1], lebt = s.tod < 0 ? 1 : 1 - .8 * klemme(s.tod / s.sterben, 0, 1);
    s.wasser.schritt(dt, ebene.current, [pegel, pegel], (.14 + .86 * s.platsch) * lebt, ((lage.current === 'fern' ? .22 : .32) + 1.4 * s.platsch) * lebt);
  });
  const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser;
  return <group name="Welslang" position={[...ort]}>{erlebt && hoeheAn && <Suspense fallback={null}><Altwels x={ort[0] + ALTWELS.ort[0]} z={ort[2] + ALTWELS.ort[1]} kurs={ALTWELS.kurs} ursprung={ort} hoeheAn={hoeheAn} tod={spiel.pilz.tod} /></Suspense>}<primitive object={spiel.flocken} dispose={null} /><primitive object={scene} dispose={null} /><group ref={ebene} position={[...WASSERLAGE.ort]} rotation-y={WASSERLAGE.dreh}>{[saum, strom, spritzer, schwall, feld, gischt].map(n => <primitive key={n.name} object={n} dispose={null} />)}</group></group>;
}
