/**
 * D1781: Der Flussvater als ganzes langes Tier, verwachsen mit dem Betonwehr (`?flut=1&welslang=1`). Er liegt fest: Die Szene dreht und hebt ihn nicht, nur
 * Vorderleib, Maul, Kiemen, Barteln und Schwanzende bewegen sich. Kampfwerte und Trefferkörper bleiben die der grossen Fassung (`content/regentenkampf/flussvater.json`).
 */
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import { AnimationMixer, BufferAttribute, BufferGeometry, Group as Gruppe, RepeatWrapping, Mesh, MeshStandardMaterial as Stoff, Quaternion, SkinnedMesh, Sphere, Vector3, type Bone, type Group, type MeshStandardMaterial, type Object3D } from 'three';
import { FLUTKAMPF } from '../world/flutkampf.js';
import { FELDOFFEN, FELDSTROM, FLUTPEGEL, WEHRUHR } from '../world/flutpegel.js';
import { teileSkelett } from '../world/gelenktier.js';
import { altwelsLiegt, ALTWELS, AUFTRITT, auftrittsstand, BRUCH, fadenfront, ZERFALL, zieheAuftritt } from '../world/welslang.js';
import { pilzflocken, pilzleib, pilzwerte } from '../world/welspilz.js';
import { legeRueckenAn, type Ruecktafel } from '../world/welsruecken.js';
import { bettmitte, treibeStuecke, uebernimm, zerlege } from '../world/welsbruch.js';
import { gischtwolke, sogschaum, strahl, wasserwand, wasserwurf } from '../world/wasserwurf.js';
import { durchfluss } from '../world/durchfluss.js';
import { uferwelle, wellentempo } from '../world/uferwelle.js';
import { Altwels } from './Altwels.js';
import { HAUTPEGEL, nasserGlanz, WELSFILM_AN, welswasser, type Wasserdaten, type Wurf } from '../world/welswasser.js';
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
/** D1813: Achse des Vorderleibs auf dem Wasser, vom Maul nach hinten [x, z]; längs davon steigt die Wand aus Wasser. Von der Mitte läuft die Welle ans Ufer. */
export const AUFPRALL = { von: [-15.2, 8.6], bis: [-6.2, 3.4], mitte: [-11, 6.2] } as const;
/** Wie viel Wasser ein Schlag hochwirft, 1 = der ganze Vorderleib fällt aus fünf Metern. */
const WUCHT: Record<string, number> = { Aufbaeumen: 1, Sterben: 1.15, Stauwelle: .75, Wehrschlag_L: .42, Wehrschlag_R: .42, Wehrschlag_S: .42 };
/** Wo Strahlen am Leib vorbeischiessen [x, y, z, Höhe]: an beiden Flanken, zuletzt über den Rücken. Nach dem Durchbruch das ganze Feld. */
const RITZEN = [[1.3, -1.1, 2.5, 1.5], [1.3, -1.1, -2.65, 1.5], [1.1, 1.25, .2, .3], [1.1, .95, -1.3, .3]] as const, LOCH = [-2.1, -1.4, -.7, 0, .7, 1.4, 2.1].map(z => [-.5, -1.4, z, 2.6] as const);
/** Sekunden nach dem Fallen, in denen er in die feste Haltung für den Bruch übernommen wird. */
const FEST_AB = 17.2;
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
    /** Wo die Spitze nach der Bewegung dieses Bildes liegt, ohne den Griff des vorigen. */
    frisch: () => { kette[0].updateWorldMatrix(true, true); return spitze.copy(ende).applyMatrix4(kette[2].matrixWorld); },
    /** Führt die Spitze mit dem Anteil `g` zum Ziel; liefert den Restabstand. */
    greife(nach: Vector3, g: number): number {
      kette[0].updateWorldMatrix(true, true); kette[0].getWorldPosition(wurzel); ziel.copy(nach).sub(wurzel); const l = ziel.length(); ziel.multiplyScalar(Math.min(1, laenge * .94 / l)).add(wurzel); kette.forEach((k, i) => ruhe[i].copy(k.quaternion));
      for (let runde = 0; runde < 14; runde++) for (let i = 2; i >= 0; i--) { const k = kette[i]; k.getWorldPosition(gelenk); spitze.copy(ende).applyMatrix4(kette[2].matrixWorld); k.parent!.getWorldQuaternion(p).invert();
        a.copy(spitze).sub(gelenk).applyQuaternion(p).normalize(); b.copy(ziel).sub(gelenk).applyQuaternion(p).normalize(); k.quaternion.premultiply(q.setFromUnitVectors(a, b).slerp(EIN, .45));
        const zu = ruhe[i].angleTo(k.quaternion); if (zu > BIEGT) { eigen.copy(k.quaternion); k.quaternion.copy(ruhe[i]).slerp(eigen, BIEGT / zu); } k.updateWorldMatrix(false, true); }
      const rest = spitze.copy(ende).applyMatrix4(kette[2].matrixWorld).distanceTo(nach); kette.forEach((k, i) => { fest[i].copy(k.quaternion); k.quaternion.copy(ruhe[i]).slerp(fest[i], g); }); kette[0].updateWorldMatrix(false, true); return rest;
    } };
}

/** Netze, deren Rücken schon an der Tafel liegt; die Datei bleibt im Zwischenspeicher und darf nur einmal verformt werden. */
const angelegt = new WeakSet<Object3D>();

export function Welslang({ ort, lage, kampf, tot, gerastet = false, tafel = null, ziel, hoeheAn, freigeben }: { /** D1812: Schütztafel über dem Durchlass, an deren Unterkante der Rücken liegt. */ tafel?: Ruecktafel | null; /** D1812: Seit dem Sieg wurde gerastet (`Spielstand.talwandel`); dann ist der alte Wels fort. */ gerastet?: boolean; ort: readonly [number, number, number]; lage: React.RefObject<Wehrlage>; kampf?: React.RefObject<Wehrkampf | null>; /** Besiegt oder gereinigt: Er stirbt (Flo, 31.12.2026), danach zerfällt sein Leib und der Durchlass ist frei (D1789). */ tot: boolean; /** Figur im Raum der Szene; sie sucht der Bartfaden. */ ziel?: React.RefObject<Object3D | null>; hoeheAn?: (x: number, z: number) => number; /** Öffnet die Sperrkreise des Leibs. */ freigeben?: () => void }): ReactNode {
  const { scene, animations } = useGLTF(WELSLANG_MODELL), ebene = useRef<Group>(null), gelaende = useRef(hoeheAn);
  const kachel = useTexture('/creatures/flussvater-feinhaut.webp');
  const spiel = useMemo(() => {
    kachel.wrapS = kachel.wrapT = RepeatWrapping;
    kachel.flipY = false;
    kachel.needsUpdate = true;
    teileSkelett(scene);
    if (tafel && !angelegt.has(scene)) { angelegt.add(scene); scene.updateMatrixWorld(true); legeRueckenAn(['Haut', 'Augen', 'Anlage'].map(n => scene.getObjectByName(n) as SkinnedMesh), scene.getObjectByName('Haut') as SkinnedMesh, tafel); }
    const mixer = new AnimationMixer(scene), haut = scene.getObjectByName('Haut') as SkinnedMesh, { Sterben: [sterben, aufschlag], ...zeiten } = haut.userData.kampf as Kampfzeiten, clip = (n: string) => mixer.clipAction(animations.find(c => c.name === n)!);
    const lauf = new Map([...kampfzusatz(animations, zeiten)].map(([n, c]) => { const a = mixer.clipAction(c); a.paused = true; return [n, { a, w: 0 }]; }));
    // Tropfen und Uhr in wahrer Grösse, dazu das Wellenfeld der grossen Fassung: deshalb ein Massstab knapp über eins.
    const wasser = welswasser(haut, { ...haut.userData.wasser as Wasserdaten, umriss: .9 }, 1.0001, true);
    const ruhe = clip('Ruhe'), ende = clip('Sterben'); ende.paused = true;
    const zielt = ZIELT.map(([n, w]) => ({ ...achsen(scene, n), w })), sinkt = [['Leib_0', 1], ['Nacken', -.7]].map(([n, w]) => ({ ...achsen(scene, n as string), w: w as number }));
    // D1850. Die Grundfarbe ist für den nassen Leib unter dem Wehrlicht gebacken.
    const stoff = haut.material as MeshStandardMaterial; stoff.color.setScalar(WELSFILM_AN ? 1 : 2.6);
    // D1789: Fäden und Zerfall im Stoff, für alle Teile dieselben Werte.
    const pilz = pilzwerte(), mass = { vorn: haut.userData.vorn as number, lang: haut.userData.lang as number }, nass = nasserGlanz(stoff, true, .9, true, kachel); scene.traverse(o => { if (o instanceof SkinnedMesh) pilzleib(o.material as MeshStandardMaterial, pilz, mass, o === haut); });
    // D1813: Für den Bruch liegt derselbe Leib in Stücken bereit, mit eigenem Stoff ohne Gelenke. `warm` zeichnet jeden neuen Stoff einmal beim Laden, sonst stockt das Bild im Tod.
    const bruchnetze = ['Haut', 'Augen', 'Anlage'].map(n => { const quelle = scene.getObjectByName(n) as SkinnedMesh, neu = new Stoff().copy(quelle.material as MeshStandardMaterial); neu.userData = {}; if (n === 'Haut') nasserGlanz(neu, true, .9, true, kachel); return { quelle, bricht: n === 'Haut', stoff: pilzleib(neu, pilz, mass, n === 'Haut', true) }; });
    const stuecke = zerlege(bruchnetze, mass.vorn), bruch = new Gruppe(), warm = new Gruppe(); bruch.name = 'Bruchstücke'; bruch.visible = false; for (const st of stuecke) bruch.add(st.gruppe);
    for (const { stoff } of bruchnetze) { const g = new BufferGeometry(); for (const [n, w] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['leib', 4], ['innen', 1]] as const) g.setAttribute(n, new BufferAttribute(new Float32Array(3 * w), w)); const n = new Mesh(g, stoff); n.frustumCulled = false; n.castShadow = n.receiveShadow = true; warm.add(n); }
    const wurf = wasserwurf(), sog = wasserwurf(900, 'Sogschaum'), durch = durchfluss(), welle = uferwelle(AUFPRALL.mitte, (x, z) => (gelaende.current ? gelaende.current(ort[0] + x, ort[2] + z) - ort[1] : -9), -.6);
    const griff = { L: bartgriff(scene, haut, 'L'), R: bartgriff(scene, haut, 'R') };
    // Achse in Ruhe: Ort jedes Gelenks der Kette und seine Länge ab dem Maul (z der Bindung).
    scene.updateMatrixWorld(true); const pegel = { value: 0 }, achse = haut.skeleton.bones.flatMap((b, i) => (/^(Leib_|Schwanz_|Nacken|Kopf)/.test(b.name) ? [[mass.vorn - haut.skeleton.boneInverses[i].elements[14], ...b.getWorldPosition(new Vector3()).toArray()] as [number, number, number, number]] : [])).sort((a, b) => a[0] - b[0]), flocken = pilzflocken(achse, pilz, pegel);
    return { bruchstoff: bruchnetze[0].stoff, stuecke, bruch, warm, bilder: 0, fest: false, wurf, sog, durch, zieht: 0, dampft: 0, welle, rinnt: 0, wellenweg: 99, bricht: false, flocken, pegel, pilz, mass, griff, auftritt: auftrittsstand(), arm: { seite: 'L' as 'L' | 'R', g: 0, rest: 9, wo: new Vector3() }, treibt: 0, aufschlag, schluss: ZERFALL.ab + ZERFALL.dauer + 12, frei: false, mixer, zeiten, sterben, lauf, wasser, ruhe, ende, zielt, sinkt, roh: mischerstand([...new Set([...zielt, ...sinkt].map(g => g.o))]), stoffe: [nass], name: '', platsch: 0, krumm: { auf: 0, tempo: 0 }, tod: -1, lief: false };
    // Ort und Gelände liegen fest; ihre Funktion wird bei jedem Sieg neu gebildet und darf ihn nicht neu aufbauen, sonst gälte er als längst tot.
  }, [scene, animations, kachel]);
  useEffect(() => {
    scene.traverse(o => { if (!(o instanceof Mesh)) return; o.castShadow = o.receiveShadow = true; o.renderOrder = -600; if (o instanceof SkinnedMesh) o.boundingSphere = LANGKUGEL.clone(); });
    const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser; for (const n of [saum, strom, spritzer, schwall, feld, gischt]) n.geometry.boundingSphere = WASSERKUGEL.clone();
    spiel.ruhe.reset().play();
    return () => { spiel.mixer.stopAllAction(); WEHRUHR[0] = -1; };
  }, [scene, spiel]);
  useEffect(() => () => { spiel.wasser.loese(); spiel.wurf.loese(); spiel.sog.loese(); spiel.durch.loese(); spiel.welle.loese(); for (const o of [spiel.bruch, spiel.warm]) o.traverse(n => { if (n instanceof Mesh) n.geometry.dispose(); }); }, [spiel]);
  useWasserUmgebung(spiel.stoffe[0], true); useWasserUmgebung(spiel.bruchstoff, true); useWasserUmgebung(spiel.durch.stoff, true); useWasserUmgebung(spiel.wasser.feld.material, true);
  const dreh = useMemo(() => new Quaternion(), []), bein = useMemo(() => new Vector3(), []);
  useSpielbild((_, bildzeit) => {
    const k = kampf?.current, dt = Math.min(k?.dt ?? bildzeit, .1), s = spiel, stirbt = tot || k?.phase === 'gefallen';
    /** Wasser hochwerfen; `welle`: Der Leib schlägt auf, nicht nur ab. */
    const schlage = (kraft: number, welle: boolean) => { s.wurf.wirf(wasserwand(AUFPRALL.von, AUFPRALL.bis, -FLUTPEGEL[1], kraft)); if (welle) { s.welle.los(kraft); s.wellenweg = 0; } };
    // Wer ihn schon tot antrifft, sieht das Ende, nicht das Sterben.
    if (stirbt) { const vor = s.tod; s.tod = s.tod < 0 ? (s.lief ? 0 : s.schluss) : Math.min(s.schluss, s.tod + dt); if (vor < s.aufschlag && s.tod >= s.aufschlag && s.tod < s.sterben) { s.platsch = 1; s.wasser.wirf(langwurf('Sterben')); schlage(WUCHT.Sterben, true); } if (vor < s.aufschlag - 2.4 && s.tod >= s.aufschlag - 2.4 && s.tod < s.sterben) schlage(.45, false); } else s.tod = -1; s.lief = true; WEHRUHR[0] = s.tod;
    const fig = ziel?.current?.position, auf = zieheAuftritt(s.auftritt, dt, { abstand: fig ? Math.hypot(fig.x - s.griff.L.wurzel().x, fig.z - s.griff.L.wurzel().z) : Infinity, beruehrt: s.arm.g > .9 && s.arm.rest < .45, kaempft: !!k, tot: stirbt }, s.zeiten.Aufbaeumen.reduce((a, b) => a + b, 0));
    const c = k && !stirbt ? kampfclip(k, s.zeiten, s.name) : auf.phase === 'steigt' ? { name: 'Aufbaeumen', t: auf.t } : null; s.platsch *= Math.exp(-dt * 1.6);
    if (c) { const a = s.lauf.get(c.name)!.a, hin = s.zeiten[c.name].length > 1 ? s.zeiten[c.name][0] : .5; if (s.name === c.name && a.time < hin && c.t >= hin) { s.platsch = 1; if (c.name !== 'Umschalten') { s.wasser.wirf(langwurf(c.name)); schlage(WUCHT[c.name] ?? .3, true); } } if (c.name === 'Aufbaeumen' && s.name === c.name && a.time < .5 && c.t >= .5) schlage(.45, false); a.time = c.t; }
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
    // D1824: Lauert er, liegen die Spitzen der Bartfäden auf dem Wasser und treiben; der Ansatz am Maul bleibt darüber. Im Kampf und bei sinkendem See hebt sie die Bewegung.
    HAUTPEGEL.value = ort[1] - FLUTPEGEL[1]; s.treibt += ((WELSFILM_AN && s.tod < 0 && !k && auf.phase !== 'steigt' && FLUTPEGEL[1] < .05 ? 1 : 0) - s.treibt) * (1 - Math.exp(-dt * 1.4));
    if (s.treibt > .01) for (const L of ['L', 'R'] as const) { if (s.arm.g > .004 && s.arm.seite === L) continue; const b = s.griff[L], t = s.pilz.uhr.value * .5 + (L === 'L' ? 0 : 2.1); bein.copy(b.frisch()); bein.set(bein.x + .32 * Math.sin(t), HAUTPEGEL.value + .03 + .03 * Math.sin(t * 2.7), bein.z + .32 * Math.sin(t * .73 + 1)); b.greife(bein, s.treibt * s.treibt * (3 - 2 * s.treibt)); }
    // Im Tod hält kein Muskel mehr die Bartfäden: Sie sinken neben dem Kopf auf den Grund.
    if (s.tod > 11 && s.tod < BRUCH.bricht && hoeheAn) { const g = klemme((s.tod - 11) / 3.5, 0, 1); for (const L of ['L', 'R'] as const) { const b = s.griff[L]; bein.copy(b.spitze()); bein.y = hoeheAn(bein.x, bein.z) + .1; b.greife(bein, g * g * (3 - 2 * g)); } }
    // Fäden: heller, wenn er sich regt; im Tod erlöschen sie vom Kopf zum Schwanz.
    const hell = stirbt ? 1.25 : auf.phase === 'steigt' ? 1.25 : tastet ? .6 : k ? .8 + 1.0 * FLUTKAMPF[3] : .3; s.pilz.licht.value += (hell - s.pilz.licht.value) * (1 - Math.exp(-dt * 2)); s.pilz.uhr.value += dt; s.pilz.tod.value = s.tod; s.pilz.front.value = s.tod < 0 ? -3 : fadenfront(s.tod, s.mass.lang);
    const pegelstand = -FLUTPEGEL[1], frei = s.tod > BRUCH.bricht + BRUCH.fort; if (frei && !s.frei) { s.frei = true; freigeben?.(); }
    s.pegel.value = pegelstand; s.flocken.visible = s.tod > BRUCH.bricht && s.tod < s.schluss;
    // D1813: In der Stille nach dem letzten Aufschlag wird aus dem Leib mit Gelenken einer aus festen Stücken.
    if (s.tod >= FEST_AB && s.tod < s.schluss && !s.fest) { scene.updateMatrixWorld(true); s.fest = uebernimm(s.stuecke, scene, 5000); }
    const gebrochen = s.fest && s.tod >= BRUCH.knackt, vorbei = s.tod >= ZERFALL.ab + ZERFALL.dauer; scene.visible = !gebrochen && !vorbei; s.bruch.visible = gebrochen && !vorbei;
    if (s.bruch.visible && hoeheAn) { treibeStuecke(s.stuecke, dt, s.tod, FELDSTROM[1], (x, z) => hoeheAn(ort[0] + x, ort[2] + z) - ort[1], pegelstand); for (const st of s.stuecke) if (st.abschnitt) st.gruppe.visible = s.tod < st.frei + 11; }
    // Strahlen, solange er das Feld verstopft; dann bricht es auf, und der Rest geht in den Sturzbach unterhalb über.
    if (s.tod >= BRUCH.knackt && s.tod < BRUCH.bricht || s.tod >= BRUCH.bricht && FELDSTROM[1] > 6) { const offen = FELDOFFEN[1], jung = s.tod < BRUCH.bricht, alt = klemme((s.tod - BRUCH.knackt) / (BRUCH.bricht - BRUCH.knackt), 0, 1), hoch = Math.max(.6, pegelstand + 3.3), v = Math.sqrt(2 * 9.81 * (jung ? 2 : .8 * hoch));
      if (!jung && !s.bricht) { s.bricht = true; s.wurf.wirf(strahl(LOCH, v * 1.15, 620, .46, -3.6)); s.wurf.wirf(gischtwolke(130, 1, bettmitte)); s.platsch = 1; }
      s.rinnt += dt * (jung ? 60 + 340 * alt : 420 * offen * Math.min(1, FELDSTROM[1] / 40)); const n = Math.floor(s.rinnt); s.rinnt -= n; if (n) s.wurf.wirf(strahl(jung ? RITZEN.slice(0, alt < .45 ? 2 : 4) : LOCH.map(([x, , z]) => [x - .9, hoch * .54 - 3.3, z, hoch * .95] as const), v, n, jung ? .10 + .16 * alt : .40, -3.6)); }
    if (FELDSTROM[1] > 6 && s.tod >= BRUCH.bricht && hoeheAn) { const m = FELDSTROM[1]; s.dampft += dt * 9 * m / 50; const g = Math.floor(s.dampft); s.dampft -= g; if (g) s.wurf.wirf(gischtwolke(g, 0, bettmitte));
      s.zieht += dt * 150; const n = Math.floor(s.zieht); s.zieht -= n; if (n) s.sog.wirf(sogschaum(n, m, (x, z) => hoeheAn(ort[0] + x, ort[2] + z) - ort[1] < pegelstand - .12)); }
    if (s.tod < 0) s.bricht = false;
    // Die Welle läuft der Figur um die Beine.
    if (s.wellenweg < 26) { const vor = s.wellenweg; s.wellenweg += wellentempo * dt; if (fig) { const x = fig.x - ort[0], z = fig.z - ort[2], weg = Math.hypot(x - AUFPRALL.mitte[0], z - AUFPRALL.mitte[1]) - 1.5; if (vor < weg && s.wellenweg >= weg && fig.y - ort[1] < pegelstand + .45) s.wurf.wirf(Array.from({ length: 70 }, (_, i) => { const w = i * 2.4, r = .25 + .25 * Math.random(), v = 1 + 2.2 * Math.random(); return { sorte: i % 9 ? 0 : 1, ort: [x + Math.cos(w) * r, Math.max(fig.y - ort[1], pegelstand) + .1, z + Math.sin(w) * r], tempo: [Math.cos(w) * v * .5, v, Math.sin(w) * v * .5], dick: i % 9 ? .008 + .012 * Math.random() : .05 + .05 * Math.random(), spaeter: .25 * Math.random(), grund: pegelstand } as const; }).map(q => ({ ...q, ort: [...q.ort] as [number, number, number], tempo: [...q.tempo] as [number, number, number] }))); } }
    s.wurf.schritt(dt, pegelstand); s.sog.schritt(dt, pegelstand); s.welle.schritt(dt, pegelstand); s.durch.schritt(dt, s.tod < 0 ? -1 : s.tod - BRUCH.bricht, pegelstand, FELDSTROM[1], hoeheAn && ((x, z) => hoeheAn(ort[0] + x, ort[2] + z) - ort[1])); s.warm.visible = s.bilder++ < 12; if (s.warm.visible) s.wurf.netz.visible = s.sog.netz.visible = s.durch.netz.visible = s.welle.netz.visible = s.flocken.visible = true;
    if (!ebene.current) return; ebene.current.visible = s.tod < BRUCH.bricht;
    const pegel = -FLUTPEGEL[1], lebt = s.tod < 0 ? 1 : 1 - .8 * klemme(s.tod / s.sterben, 0, 1);
    s.wasser.schritt(dt, ebene.current, [pegel, pegel], ((WELSFILM_AN ? .30 : .14) + (WELSFILM_AN ? .70 : .86) * s.platsch) * lebt, ((lage.current === 'fern' ? .22 : .32) + 1.4 * s.platsch) * lebt);
    // Der Schwall eines Schlags entsteht erst im Kampf; auch er wird beim Laden einmal gezeichnet.
    if (s.bilder <= 13) { const w = s.bilder < 13, n = s.wasser.schwall; n.visible = w; n.frustumCulled = !w; }
  });
  const { saum, strom, spritzer, schwall, feld, gischt } = spiel.wasser;
  return <group name="Welslang" position={[...ort]}>{altwelsLiegt(true, gerastet) && hoeheAn && <Suspense fallback={null}><Altwels x={ort[0] + ALTWELS.ort[0]} z={ort[2] + ALTWELS.ort[1]} kurs={ALTWELS.kurs} ursprung={ort} hoeheAn={hoeheAn} tod={spiel.pilz.tod} /></Suspense>}<primitive object={spiel.flocken} dispose={null} />{[spiel.bruch, spiel.warm, spiel.wurf.netz, spiel.sog.netz, spiel.durch.netz, spiel.welle.netz].map(n => <primitive key={n.name || 'warm'} object={n} dispose={null} />)}<primitive object={scene} dispose={null} /><group ref={ebene} position={[...WASSERLAGE.ort]} rotation-y={WASSERLAGE.dreh}>{[saum, strom, spritzer, schwall, feld, gischt].map(n => <primitive key={n.name} object={n} dispose={null} />)}</group></group>;
}
