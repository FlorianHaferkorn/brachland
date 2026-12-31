/**
 * D762: Der Flussvater am Wehr als bewegtes Modell. Eigener Lader wie bei der Marionette, weil das Netz Gelenke,
 * Karten und Clips trägt und nie mit einem Anbau zusammengelegt wird. Masse stehen in Metern (6,1 m lang, 3,3 m hoch
 * mit Filterbögen), Bodenursprung und Blick (−Z) entsprechen dem starren Modell.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { useSpielbild } from './spielbild.js';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, AnimationUtils, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, SRGBColorSpace, TextureLoader, Vector3, type AnimationAction, type AnimationClip, type Group, type Object3D } from 'three';
import { teileSkelett } from '../world/gelenktier.js';
import { WELSFEIN } from '../world/echt.js';
import { vorgabeAn } from '../spiel/region.js';
import { begrenzeFigur, FIGURGRENZE_AN, FLUSSVATER_WEITE, type Figurgrenze } from '../world/figurgrenze.js';
import { ladezeit } from './ladezeit.js';
import { nasserGlanz, SPIEGEL, wasserstand, welswasser, WELSKUGEL, type Wasserdaten, type Wurf } from '../world/welswasser.js';
import { useWasserUmgebung } from './WasserUmgebung.js';

/**
 * D843: Die feine Fassung liegt auf dem Bett auf, das Wasser reicht bis ans Kinn. Ihr Netz `Befall` trägt nur die Arme mit
 * Rippen, Wurzelwerk und Wehrstahl. Von weitem liegen sie auf dem Rücken, beim Herankommen richtet er sie auf; geheilt
 * ziehen sie sich zurück. Er taucht nicht ab wie die alte Fassung (D243): Unter ihm liegt das Bachbett.
 */
export const FLUSSVATER_MODELL = WELSFEIN ? '/creatures/flussvater-fein.glb' : '/creatures/flussvater-wehr.glb';
/** D1370, Vorgabe seit 30.12.2026 (Flo), zurück mit `?welshaut=0`: zweite Farbkarte für die feine Fassung (dunkler Rücken, helle Lippen, Rachen) und Spiegelung wie ein Wasserfilm. Netz, Normalen und Bewegung bleiben. */
export const WELSHAUT = WELSFEIN && vorgabeAn('welshaut') ? '/creatures/flussvater-haut.webp' : null;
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
  q.invert(); return { o, ruhe: o.quaternion.clone(), quer: new Vector3(1, 0, 0).applyQuaternion(q), hoch: new Vector3(0, 1, 0).applyQuaternion(q) };
}
const neigung = new Quaternion(), ort = new Vector3();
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

/**
 * D1311: Gelenke, die nach dem Mischer noch gedreht werden. Der Mischer schreibt nur, was sich geändert hat. Steht die Zeit (Pause, Trefferstopp),
 * bliebe die eigene Drehung vom letzten Bild stehen oder käme doppelt dazu. `vor` legt deshalb zurück, was der Mischer zuletzt geschrieben hat, `nach` merkt es sich.
 */
export function mischerstand(gelenke: Object3D[]) {
  const roh = gelenke.map(o => o.quaternion.clone());
  return { vor() { gelenke.forEach((o, i) => o.quaternion.copy(roh[i])); }, nach() { gelenke.forEach((o, i) => roh[i].copy(o.quaternion)); } };
}

/**
 * D1024: Lage im Echtzeitkampf (D905, `content/regentenkampf/flussvater.json`). `zeit` zählt ab Beginn der Phase, `dauer` ist die Länge einer
 * Betäubung; `ziel` und `achse` sind Blickwinkel wie in `src/kampf/echtzeit.ts` (positiv nach links).
 */
export interface Wehrkampf { move: string; phase: string; zeit: number; dauer?: number; ziel: number; achse: number; ansageziel?: number; dt?: number }
/** Ansage, Treffer und Ausklang je Bewegung in Sekunden, aus der Modelldatei (`userData.kampf`). */
export type Kampfzeiten = Record<string, number[]>;
const GRAD = Math.PI / 180, SEITE = 70 * GRAD, HINTEN = 125 * GRAD, klemme = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wende = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));
/** Kampfbewegungen als Zusatz auf die laufende Wehrhaltung: Nur bewegte Gelenke, alles andere atmet weiter. */
export const kampfzusatz = (animations: AnimationClip[], zeiten: Kampfzeiten) => new Map(Object.keys(zeiten).map(n => [n, AnimationUtils.makeClipAdditive(animations.find(c => c.name === n)!.clone())]));
/**
 * Bewegung und Stelle darin. Nach vorn und zur Seite schlägt der Arm, der dort liegt, nach hinten der Schwanz; die Wahl steht mit der Ansage fest
 * (`vorher`), auch wenn das Ziel danach wandert.
 */
export function kampfclip(k: Wehrkampf, zeiten: Kampfzeiten, vorher = ''): { name: string; t: number } | null {
  if (k.phase === 'gefallen') return { name: 'Betaeubt', t: Math.min(k.zeit, 1.1) };
  if (k.phase === 'betaeubt') return { name: Math.abs((k.dauer ?? 0) - zeiten.Umschalten[0]) < .05 ? 'Umschalten' : 'Betaeubt', t: k.zeit };
  const nr = ['vorlauf', 'aktiv', 'erholung'].indexOf(k.phase); if (nr < 0) return null;
  // Nur die Wahl des Arms hängt an der Ansage. zielzug folgt weiterhin dem laufenden Ziel.
  const rel = wende((k.ansageziel ?? k.ziel) - k.achse), stamm = k.move.charAt(0).toUpperCase() + k.move.slice(1);
  const behalten = k.ansageziel === undefined && vorher.startsWith(stamm + '_') && (nr > 0 || k.zeit > .05);
  const name = stamm in zeiten ? stamm : behalten ? vorher : `${stamm}_${Math.abs(rel) > HINTEN ? 'S' : rel > 0 ? 'L' : 'R'}`;
  const z = zeiten[name];
  return z ? { name, t: z.slice(0, nr).reduce((a, b) => a + b, 0) + Math.min(k.zeit, z[nr]) } : null;
}
/** Drehung um die Hochachse, die eine Bewegung aus ihrer gebauten Richtung ins Ziel dreht: Arme, Schwanz, Kopf. Näher als 25° vor dem Kopf läge er selbst im Weg. */
export function zielzug(name: string, ziel: number, achse: number): { arme: number; schwanz: number; kopf: number } {
  const rel = wende(ziel - achse);
  if (name === 'Wehrschlag_L') return { arme: klemme(rel, 25 * GRAD, HINTEN) - SEITE, schwanz: 0, kopf: 0 };
  if (name === 'Wehrschlag_R') return { arme: klemme(rel, -HINTEN, -25 * GRAD) + SEITE, schwanz: 0, kopf: 0 };
  if (name === 'Wehrschlag_S') return { arme: 0, schwanz: klemme(wende(rel - Math.PI), -.4, .4), kopf: 0 };
  if (name === 'Stauwelle') return { arme: klemme(rel, -SEITE, SEITE) * .5, schwanz: 0, kopf: klemme(rel, -SEITE, SEITE) * .16 };
  return { arme: 0, schwanz: 0, kopf: 0 };
}
/** Was ein Aufschlag aufwirft. Der Arm reicht gut drei Meter weit, der Schwall trägt den Schlag bis an den Rand seiner Reichweite. */
function wuerfe(name: string, k: Wehrkampf | null | undefined): Wurf[] {
  const z = zielzug(name, k?.ziel ?? 0, k?.achse ?? 0), seite = (f: number, w: number, tempo: [number, number], faecher: number, schlamm: number, weit = 1.8): Wurf => ({ ort: [.6 * f - Math.sin(w) * weit, 0, -1.5 - Math.cos(w) * weit], richtung: w, faecher, tempo, anteil: .5, schlamm });
  if (name === 'Wehrschlag_L') return [seite(-1, z.arme + SEITE, [3, 7], .6, .5)];
  if (name === 'Wehrschlag_R') return [seite(1, z.arme - SEITE, [3, 7], .6, .35)];
  if (name === 'Wehrschlag_S') return [{ ort: [Math.sin(z.schwanz) * 3.2, -.05, 3.4], richtung: Math.PI + z.schwanz, faecher: .8, tempo: [2.5, 6], anteil: 1, schlamm: .1 }];
  if (name === 'Stauwelle') return [{ ort: [0, -.05, -4.3], richtung: z.kopf * 3, faecher: .75, tempo: [4, 10], anteil: .5, schlamm: .05 }, { ...seite(1, -.6 + z.arme, [3, 8], .5, .1, 2), anteil: .25 }, seite(-1, .6 + z.arme, [3, 8], .5, .2, 2)];
  if (name === 'Schlickgriff') return [seite(1, -Math.PI / 2, [3, 7.5], 1.5, .85), seite(-1, Math.PI / 2, [3, 7.5], 1.5, .85)];
  if (name === 'Klaerstrom') return [1, -1].map(f => ({ ort: [.7 * f, -.05, -2.7] as [number, number, number], richtung: -f * 1.45, faecher: 1.4, tempo: [3, 9] as [number, number], anteil: .5, schlamm: .15 }));
  return [seite(1, -1.1, [1.5, 4], .7, .3), seite(-1, 1.1, [1.5, 4], .7, .5)];
}
/** Dreht den Zusatz eines Gelenks (alles seit `ruhe`) um die Hochachse des Tiers; `hoch` ist diese Achse im Raum des Elterngelenks. */
const zusatz = new Quaternion(), quer = new Quaternion(), achse = new Vector3();
/** Fallwinkel der Arme bis zum Aufschlag, gebaut (`w`) und je Zielrichtung in Grad, aus der Modelldatei (`userData.fall`): `tafel` über dem Grund des Staubeckens, `bach` über dem Bachbett ohne Becken. */
export type Fallmass = Record<string, { w: number; tafel: [number, number][]; bach?: [number, number][] }>;
/** Wie weit der Arm in Richtung `rel` fällt, gemessen am gebauten Schlag. */
export function fallmass(fall: Fallmass | undefined, name: string, rel: number, becken = true): number {
  const f = name.startsWith('Wehrschlag') ? fall?.[name.slice(-1)] : undefined; if (!f) return 1; const g = Math.abs(rel) / GRAD, t = becken ? f.tafel : f.bach ?? f.tafel; let i = 1; while (i < t.length - 1 && g > t[i][0]) i++;
  const [a, b] = [t[i - 1], t[i]]; return (a[1] + (b[1] - a[1]) * klemme((g - a[0]) / (b[0] - a[0]), 0, 1)) / f.w;
}
export function drehe(o: Object3D, ruhe: Quaternion, hoch: Vector3, w: number, kipp?: Vector3, mass = 1): void {
  zusatz.copy(o.quaternion).multiply(quer.copy(ruhe).invert());
  // Nur der Fall ins Ziel wird gestreckt oder gekürzt, nicht das Ausholen: Wie weit ein Arm fällt, bis er aufschlägt, hängt vom Ufer in dieser Richtung ab.
  if (kipp && mass !== 1) { const c = Math.min(1, Math.abs(zusatz.w)), l = Math.sqrt(1 - c * c), f = zusatz.w < 0 ? -1 : 1; if (l > 1e-4) { achse.set(zusatz.x, zusatz.y, zusatz.z).multiplyScalar(f / l); const g = achse.dot(kipp); if (g > 0) zusatz.setFromAxisAngle(achse, 2 * Math.acos(c) * (1 + (mass - 1) * g)); } }
  quer.setFromAxisAngle(hoch, w); o.quaternion.copy(quer).multiply(zusatz).multiply(quer.invert()).multiply(ruhe);
}

/** Laufende Kampfbewegungen: Jede bekommt ihren Anteil weich, abgebrochene klingen aus. */
export function kampfspiel(mixer: AnimationMixer, animations: AnimationClip[], zeiten: Kampfzeiten | undefined, fall: Fallmass | undefined, scene: Object3D, wirf: (w: Wurf[]) => void, becken: boolean) {
  if (!zeiten) return null;
  const wehr = animations.find(c => c.name === WEHRCLIP.nah)!, stand = (n: string) => { const s = wehr.tracks.find(t => t.name === n + '.quaternion'); return s ? new Quaternion().fromArray(s.values as unknown as number[]) : scene.getObjectByName(n)!.quaternion.clone(); };
  const gelenk = (n: string) => ({ ...armgelenk(scene, n), ruhe: stand(n) }), teile = { arme: ['Filterbogen_L', 'Filterbogen_R'].map((n, i) => { const g = gelenk(n); return { ...g, kipp: g.quer.clone().multiplyScalar(-Math.cos(SEITE)).addScaledVector(g.quer.clone().cross(g.hoch), (i ? -1 : 1) * Math.sin(SEITE)) }; }), schwanz: gelenk('Schwanz_1'), kopf: gelenk('Kopf') };
  const lauf = new Map([...kampfzusatz(animations, zeiten)].map(([n, clip]) => { const a = mixer.clipAction(clip); a.paused = true; return [n, { a, w: 0 }]; }));
  let name = '', platsch = 0;
  return {
    /** Vor dem Mischer: Stelle und Anteil setzen. Die Stelle kommt aus dem Kampf, nicht aus der eigenen Uhr, so trifft der Schlag auch nach einem Trefferstopp auf den Punkt. */
    stelle(k: Wehrkampf | null | undefined, dt: number) {
      const c = k ? kampfclip(k, zeiten, name) : null; platsch *= Math.exp(-dt * 1.6);
      if (c) { const vor = lauf.get(c.name)!.a, hin = zeiten[c.name].length > 1 ? zeiten[c.name][0] : .5; if (name === c.name && vor.time < hin && c.t >= hin) { platsch = 1; if (c.name !== 'Umschalten') wirf(wuerfe(c.name, k)); } vor.time = c.t; }
      name = c?.name ?? '';
      for (const [n, l] of lauf) { l.w += ((n === name ? 1 : 0) - l.w) * (1 - Math.exp(-dt * 14)); if (l.w < 1e-3) { if (n !== name) { if (l.w) l.a.stop(); l.w = 0; } } else { l.a.play(); l.a.paused = true; } l.a.setEffectiveWeight(l.w); }
      return platsch;
    },
    /** Anteil einer laufenden Bewegung, 0…1. */
    anteil: (n: string) => lauf.get(n)?.w ?? 0,
    /** Nach dem Mischer: ins Ziel drehen. */
    ziele(k: Wehrkampf | null | undefined) {
      if (!k || !name) return; const z = zielzug(name, k.ziel, k.achse);
      if (name === 'Wehrschlag_L' || name === 'Wehrschlag_R') { const i = name === 'Wehrschlag_L' ? 0 : 1, g = teile.arme[i]; drehe(g.o, g.ruhe, g.hoch, z.arme, g.kipp, fallmass(fall, name, wende(k.ziel - k.achse), becken)); } else if (z.arme) for (const g of teile.arme) drehe(g.o, g.ruhe, g.hoch, z.arme);
      if (z.schwanz || z.kopf) { const [v, a] = zeiten[name], T = zeiten[name].reduce((s, x) => s + x, 0), t = lauf.get(name)!.a.time, q = (x: number) => { const y = klemme(x, 0, 1); return y * y * (3 - 2 * y); }, huelle = q(t / (.55 * v)) * q((T - .1 - t) / (T - v - a - .2));
        for (const [g, w] of [[teile.schwanz, z.schwanz], [teile.kopf, z.kopf]] as const) if (w) g.o.quaternion.premultiply(quer.setFromAxisAngle(g.hoch, w * huelle)); }
    },
  };
}

/**
 * D1313: Schwanz des grossen Welses im Becken. Er liegt im Bogen in den Kolk hinein, Buckel und Flosse kommen aus dem Wasser (Studie 02 links), und schlägt
 * langsam wie bei einem Fisch, der auf der Stelle steht. Je Gelenk: Bogen zur Seite (+ = zu seiner Rechten), Hub, Ausschlag und Verzug der Welle in Radiant.
 */
export const SCHWANZLAGE = [['Schwanz_1', .70, .14, .05, 0], ['Schwanz_2', .66, .18, .09, .9], ['Schwanz_3', .46, .14, .14, 1.8]] as const;
/** Schläge je Sekunde: Ein Wels von 15 m schlägt beim Stehen in der Strömung rund einmal in sechs Sekunden (Takt fällt mit der Länge). */
const SCHWANZTAKT = 1 / 6;

export function Flussvater({ lage, kampf, groesse = 1 }: { lage: React.RefObject<Wehrlage>; /** D1024: ohne Kampf leer. */ kampf?: React.RefObject<Wehrkampf | null>; /** D1313: Massstab im Staubecken. */ groesse?: number }): ReactNode {
  const { scene, animations } = useGLTF(FLUSSVATER_MODELL);
  const hautkarte = WELSHAUT ? useLoader(TextureLoader, WELSHAUT) : null;   // Der Schalter steht beim Laden fest, die Reihenfolge der Hooks bleibt gleich.
  const grenze = useRef<Figurgrenze>(null);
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
    if (hautkarte && haut) {
      const stoff = (haut as Mesh).material as MeshStandardMaterial, alt = stoff.map!;
      hautkarte.flipY = false; hautkarte.colorSpace = SRGBColorSpace; hautkarte.wrapS = alt.wrapS; hautkarte.wrapT = alt.wrapT; hautkarte.anisotropy = alt.anisotropy; hautkarte.needsUpdate = true;
      stoff.map = hautkarte; stoff.normalScale.setScalar(.55);   // Welshaut ist glatt und schuppenlos, die Falten bleiben flach.
    }
    const wasser = daten ? welswasser(haut as SkinnedMesh, daten, groesse) : null;
    const gross = groesse > 1, schwanz = gross ? SCHWANZLAGE.map(([n, ...w]) => ({ ...armgelenk(scene, n), w })) : [];
    return { mixer, aktionen, jetzt: null as Wehrlage | null, befall, arme, schwanz, takt: 0, roh: mischerstand(['Filterbogen_L', 'Filterbogen_R', 'Schwanz_1', 'Kopf', ...(gross ? ['Schwanz_2', 'Schwanz_3'] : [])].flatMap(n => scene.getObjectByName(n) ?? [])), schwund: 0, zug: { auf: 0, tempo: 0 }, triefen: 0, seit: 0, stand: [SPIEGEL, SPIEGEL], standY: null as number | null,
      gewichte: { fern: { auf: 0, tempo: 0 }, nah: { auf: 0, tempo: 0 }, geheilt: { auf: 0, tempo: 0 } } as Record<Wehrlage, Armzug>,
      stoffe: daten ? [haut, befall].map(o => nasserGlanz((o as Mesh).material as MeshStandardMaterial, !!hautkarte && o === haut)) : [],
      wasser, kampf: wasser && kampfspiel(mixer, animations, haut?.userData.kampf as Kampfzeiten | undefined, haut?.userData.fall as Fallmass | undefined, scene, wasser.wirf, groesse > 1) };
  }, [scene, animations, groesse, hautkarte]);
  useEffect(() => {
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      // D1360: Er ist groß und dicht. Zuerst gezeichnet, spart er Boden und Laub hinter sich. Durchscheinendes behält seinen Platz.
      if (![o.material].flat().some(m => m.transparent)) o.renderOrder = -600;
      // Barteln und Bögen verlassen die Hülle der Ruhepose; es ist genau ein Objekt. Die feine Fassung bekommt eine Kugel, die jede Haltung fasst (geprüft im Test).
      if (spiel.wasser && o instanceof SkinnedMesh) o.boundingSphere = WELSKUGEL.clone(); else o.frustumCulled = false;
    });
    // Die Kugel fasst auch aufgestellte Arme und Barteln; sie ersetzt die Hülle der Ruhepose.
    grenze.current = FIGURGRENZE_AN ? begrenzeFigur(scene, spiel.wasser ? WELSKUGEL.center : new Vector3(0, 1.5, 0), spiel.wasser ? WELSKUGEL.radius : 7) : null;
    return () => { grenze.current?.loese(); grenze.current = null; scene.visible = true; spiel.mixer.stopAllAction(); spiel.jetzt = null; };
  }, [scene, spiel]);
  useEffect(() => () => spiel.wasser?.loese(), [spiel]);
  // Nasse Haut spiegelt denselben Himmel wie das Wasser daneben. Ohne Karte bliebe sie im Baumschatten stumpf und schwarz.
  const szene = useThree(z => z.scene);
  useWasserUmgebung(spiel.stoffe[0] ?? TROCKEN, !!spiel.stoffe[0]); useWasserUmgebung(spiel.stoffe[1] ?? TROCKEN, !!spiel.stoffe[1]);
  // Die Bugwelle spiegelt wie das Becken, in dem sie läuft.
  useWasserUmgebung(spiel.wasser?.feld.material ?? TROCKEN, !!spiel.wasser && groesse > 1);
  const gruppe = useRef<Group>(null);
  useSpielbild(({ camera }, bildzeit) => {
    const dt = kampf?.current?.dt ?? bildzeit;
    if (grenze.current) {
      // Mit ihm ruhen Wassersaum, Fäden und Spritzer; sie hängen in derselben Gruppe.
      const ruht = ladezeit() !== null && scene.getWorldPosition(ort).distanceTo(camera.position) > FLUSSVATER_WEITE;
      grenze.current.ruhe(ruht); (gruppe.current ?? scene).visible = !ruht;
      if (ruht) return;
    }
    const soll = kampf?.current && lage.current !== 'geheilt' ? 'nah' : lage.current;
    if (soll !== spiel.jetzt) {
      if (spiel.wasser) {
        // D1022: Alle Lagen laufen mit, ihre Anteile wechseln mit derselben Trägheit wie die Arme. So hebt er den Kopf in rund drei Sekunden statt in 1,2.
        if (!spiel.jetzt) for (const [l, a] of spiel.aktionen) { a.reset().setEffectiveTimeScale(ZEITMASS[l] * groesse ** -.75).play(); spiel.gewichte[l].auf = l === soll ? 1 : 0; }
        spiel.seit = 0;
      } else {
        const neu = spiel.aktionen.get(soll)!.reset().play();
        if (spiel.jetzt) neu.crossFadeFrom(spiel.aktionen.get(spiel.jetzt)!, BLENDE, false);
      }
      // Wer ihn schon geheilt antrifft, sieht keinen Umbau.
      if (!spiel.jetzt) spiel.schwund = soll === 'geheilt' ? 1 : 0;
      spiel.jetzt = soll;
    }
    spiel.roh.vor();
    if (spiel.wasser) for (const [l, a] of spiel.aktionen) { armzug(spiel.gewichte[l], l === soll ? 1 : 0, dt); a.setEffectiveWeight(Math.max(0, spiel.gewichte[l].auf)); }
    const platsch = spiel.kampf?.stelle(kampf?.current, dt) ?? 0;
    spiel.mixer.update(Math.min(dt, .1)); spiel.roh.nach();
    spiel.kampf?.ziele(kampf?.current);
    spiel.takt = (spiel.takt + dt * SCHWANZTAKT * Math.PI * 2) % (Math.PI * 2);
    // Schlägt er mit dem Schwanz, streckt er ihn dafür.
    const liegt = 1 - (spiel.kampf?.anteil('Wehrschlag_S') ?? 0);
    for (const { o, hoch, quer: q, w: [bogen, hub, schlag, verzug] } of spiel.schwanz) o.quaternion.premultiply(neigung.setFromAxisAngle(q, -hub * liegt)).premultiply(neigung.setFromAxisAngle(hoch, (bogen + schlag * Math.sin(spiel.takt - verzug)) * liegt));
    if (!spiel.befall) return;
    armzug(spiel.zug, soll === 'fern' ? 0 : 1, dt / Math.sqrt(groesse));
    spiel.schwund = soll === 'geheilt' ? Math.min(1, spiel.schwund + dt / SCHWUND) : 0;
    spiel.befall.visible = spiel.schwund < 1;
    for (const a of spiel.arme) {
      a.o.scale.setScalar(Math.max(.02, 1 - spiel.schwund ** 2));
      a.o.quaternion.premultiply(neigung.setFromAxisAngle(a.quer, ANGELEGT * (1 - spiel.zug.auf)));
    }
    if (!spiel.wasser || !gruppe.current) return;
    // Beim Heben läuft das Wasser aus dem Wurzelwerk, danach tropft es nach. Angelegt liegen die Bögen im Wasser und geben keines ab.
    spiel.triefen = Math.max(spiel.triefen * Math.exp(-dt / 9), platsch, Math.min(1, Math.max(0, spiel.zug.tempo) * 2.2));
    const vorher = spiel.seit; spiel.seit += dt;
    if (MESSEN.some(t => vorher < t && spiel.seit >= t)) { const neu = wasserstand(szene, gruppe.current); if (neu) { spiel.stand = neu; spiel.standY = null; } }
    // D1028: Im Staubecken taucht er auf. Der gemessene Spiegel bleibt, wo er ist, das Tier steigt.
    const y = gruppe.current.matrixWorld.elements[13], hub = y - (spiel.standY ??= y);
    spiel.wasser.schritt(Math.min(dt, .1), gruppe.current, hub ? spiel.stand.map(h => h - hub / groesse) : spiel.stand, (1 - spiel.schwund) * spiel.zug.auf * (groesse > 1 ? .62 + .38 * spiel.triefen : .34 + .66 * spiel.triefen), (soll === 'geheilt' ? .45 : soll === 'nah' ? 1 : .75) + platsch);
  });
  return <group ref={gruppe} scale={groesse}>
    <primitive object={scene} dispose={null} />
    {spiel.wasser && <><primitive object={spiel.wasser.saum} dispose={null} /><primitive object={spiel.wasser.strom} dispose={null} /><primitive object={spiel.wasser.spritzer} dispose={null} /><primitive object={spiel.wasser.schwall} dispose={null} /><primitive object={spiel.wasser.feld} dispose={null} /><primitive object={spiel.wasser.gischt} dispose={null} /></>}
  </group>;
}
