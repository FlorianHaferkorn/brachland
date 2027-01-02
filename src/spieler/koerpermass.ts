/**
 * D1400 — Menschliche Maße und menschlicher Stand. Das gekaufte Skelett ist auf Helden gezeichnet: Schultergelenke 42 cm auseinander (Mann üblich 35 bis 37), Hüftgelenke 22 statt
 * 18 cm, Ober- und Unterarm zusammen 7 cm zu kurz, die Hand des Mannes 2 cm zu lang. Dazu stand jeder in Kampfbereitschaft: Knie 25° gebeugt, Füsse 29 cm auseinander, Arme nach
 * hinten abgespreizt, rechts eine Faust. Beides wird beim Laden berichtigt; Figur- und Bewegungsdateien bleiben, wie sie sind. Vergleichsmaße: Körperabschnitte nach de Leva (1996),
 * auf 1,79 m und 1,73 m gerechnet. Vorgabe seit 26.12.2026 (Freigabe Flo), `?koerper=0` zeigt den alten Stand.
 */
import * as THREE from 'three';
import GROESSEN from '../../content/koerpergroessen.json';

export type Koerperart = 'm' | 'w';
/** Zielmaße in Metern: Abstand der Schulter- und Hüftgelenke, Länge von Ober- und Unterarm; `hand` ist ein Faktor. */
export const MASSE: Readonly<Record<Koerperart, { schultern: number; hueften: number; oberarm: number; unterarm: number; hand: number }>> = {
  m: { schultern: .368, hueften: .186, oberarm: .285, unterarm: .265, hand: .91 },
  w: { schultern: .306, hueften: .184, oberarm: .266, unterarm: .256, hand: .97 },
};
/** Zusatz am Schlüssel in `griffe.json`: Griffe, gerechnet an der Hand mit diesen Maßen (`tools/griffe.ts`). */
export const MIT_MASS = '+mass';
export const koerperGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('koerper') !== '0';
export const KOERPER_AN = typeof location !== 'undefined' && koerperGewaehlt(location.search);
export function foersterstoffStufe(suche: string): 4 | 5 | false {
  const wert = new URLSearchParams(suche).get('foersterstoff');
  return wert === '5' ? 5 : wert === '4' ? 4 : false;
}
export const foersterstoffGewaehlt = (suche: string): boolean => !!foersterstoffStufe(suche);
export const FOERSTERSTOFF_STUFE = typeof location !== 'undefined' && foersterstoffStufe(location.search);
export const FOERSTERSTOFF_AN = !!FOERSTERSTOFF_STUFE;

/**
 * D1405: Eigener Bau einer Figur, auf die Maße oben. Am Förster gegen das Vorlagenbild gemessen (26.12.2026, Anteil an der Körperhöhe): Seine Schulterlinie lief waagrecht, der Kopf
 * samt Ohren war 9,4 statt 11,6 % breit, der Rumpf auf Brusthöhe 21,9 statt 20,7 %. `abfall` = so weit sinken die Schultern (Meter), `brust` = Faktor für Breite und Tiefe
 * zwischen Taille und Achsel, `kopf` = Faktor um das Kopfgelenk, `hals` = so viel länger wird der Hals. Die Figurdatei nennt ihren Bau (`extras.bau`).
 */
/** D1407: `arm` = Faktor für Ober- und Unterarm. Seine Fingerspitzen enden im Bild auf 38 % der Körperhöhe, unsere endeten auf 41 %. */
export type Bau = { abfall: number; brust: number; kopf: number; hals: number; arm: number; /** D1739: Faktor für den Umfang des Halses um das Halsgelenk. */ nacken?: number;
  /** D1767: Tiefe des Kopfs gegen seine Höhe und Breite. Gesetzt heisst auch: Lider und Mund gehen im neuen Kopfmaß mit. */ kopftiefe?: number;
  /** D1767: Körpergrösse gegen den ungekürzten Bau, aus `content/koerpergroessen.json`. Alles schrumpft um den Boden, Kontakte an Tresen und Boden bleiben in echten Metern. */ mal?: number;
  /** D1844: Breite von Handfläche, Fingern und Daumen gegen ihre Länge, am Zielbild gemessen. Die Länge steht in `masse.hand`. */ hand?: { breit: number; finger: number; daumen: number };
  /** D1767: eigene Gelenkabstände statt `MASSE`. */ masse?: Partial<typeof MASSE['m']>;
  /** D1767: Beine und Rumpf anders lang als am Grundskelett: zwischen `von` und `bis` (Höhe in Ruhelage) kommen `mehr` Meter dazu. */ hoehen?: readonly { von: number; bis: number; mehr: number }[]; /** Eigener Stand: Abstand der Knöchel (Meter), Drehung der Hand nach innen (Grad); er steht im Bild breit und zeigt den Handrücken. */ stand: { knoechel: number; drall: number; finger?: number; westenarm?: boolean; /** D1767: Um so viel kürzer sind die Beine gegenüber dem Grundskelett (Meter); so tief sinkt das Becken aller Clips. */ beine?: number;
  /** D1767: Versatz der verschränkten Hände im Brustraum (weiter hinüber, nach oben, nach hinten) und Senkung der Ellbogen, Meter. */ kreuz?: readonly [number, number, number, number] } };
const FOERSTER = { abfall: .034, brust: .96, kopf: 1.17, hals: -.014, arm: 1.07, stand: { knoechel: .25, drall: -20 } };
const FINGER_FOERSTER = .9;
const groesse = (bau: keyof typeof GROESSEN.groessen) => GROESSEN.groessen[bau].groesse / GROESSEN.groessen[bau].roh;
export const BAUTEN: Readonly<Record<string, Bau>> = {
  foerster: FOERSTER,
  // D1573: Nur die neue Schnittprobe. Setzung 220 mm einschliesslich
  // STAND.aussen am Spielbein. In Ruhe 10 % weniger Fingerbeugung.
  foersterSchnitt: { ...FOERSTER, stand: { ...FOERSTER.stand, knoechel: .2, finger: FINGER_FOERSTER } },
  // D1690 · Nur die lokale Schneiderfigur hat die breiten Westentaschen.
  // D1735 · Der Wirt im umgepassten Schnitt. Im Vorlagenbild (g150-wirt-ganz-01) ist sein Rumpf auf Brusthöhe 23,4 %
  // der Körperhöhe breit, der des Försters 20,7 %. Skelett und Stand sind dieselben.
  // D1844: Kopf samt Haar und Mimik um den Halsansatz verkleinern. 6 mm tiefer entsprechen 13 % vom Abstand Kinn–Kopfgelenk.
  wirtSchneider: { ...FOERSTER, mal: groesse('wirtSchneider'), abfall: 0, kopf: 1.38 * .87, hals: -.034, kopftiefe: .94, nacken: 1.25, brust: 1, arm: 1, masse: { schultern: .44, hueften: .21, oberarm: .295, unterarm: .262, hand: 1 }, hand: { breit: 1.05, finger: 1.26, daumen: .95 },
    hoehen: [{ von: .16, bis: .52, mehr: -.09 }, { von: .56, bis: .93, mehr: -.03 }, { von: 1, bis: 1.36, mehr: .092 }], stand: { ...FOERSTER.stand, knoechel: .25, finger: FINGER_FOERSTER, westenarm: true, beine: .12, kreuz: [.06, -.05, .015, .06] } },
  foersterSchneider: { ...FOERSTER, stand: { ...FOERSTER.stand, knoechel: .2, finger: FINGER_FOERSTER, westenarm: true } },
};
/** Verschiebt einen Punkt der Ruhelage (Arme waagrecht). Gelenke und Ecken gehen durch dieselbe Funktion und bleiben so beieinander; neben den Schultern ist sie eine reine Verschiebung. */
export function baue(p: THREE.Vector3, b: Bau): THREE.Vector3 {
  const x = Math.abs(p.x), rumpf = (1 - b.brust) * weich(1, 1.14, p.y) * (1 - weich(1.28, 1.4, p.y)) * (1 - weich(.2, .3, x));
  p.y -= b.abfall * weich(.05, .17, x) * weich(1.24, 1.4, p.y); p.x -= p.x * rumpf; p.z -= (p.z - .03) * rumpf;
  if (b.hoehen) { const y = p.y; for (const h of b.hoehen) p.y += h.mehr * weich(h.von, h.bis, y); }
  return b.mal ? p.multiplyScalar(b.mal) : p;
}

type Lage = { ort: THREE.Vector3; dreh: THREE.Quaternion; eltern: string | null };
/** Ruhelage je Knochen im Raum der Bindung, Eltern vor Kindern. */
export type Bindung = Map<string, Lage>;
const _s = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export function leseBindung(sk: THREE.Skeleton): Bindung {
  const aus: Bindung = new Map(), nr = new Map(sk.bones.map((b, i) => [b, i]));
  const nimm = (b: THREE.Bone): void => {
    if (aus.has(b.name)) return;
    const e = b.parent as THREE.Bone | null, da = e && nr.has(e); if (da) nimm(e);
    const ort = new THREE.Vector3(), dreh = new THREE.Quaternion(); sk.boneInverses[nr.get(b)!]!.clone().invert().decompose(ort, dreh, _s);
    aus.set(b.name, { ort, dreh, eltern: da ? e.name : null });
  };
  sk.bones.forEach(nimm); return aus;
}

type Umbau = { neu: Bindung; /** Ruhelage vor `baue`: Die Ecken folgen erst ihr, dann gehen sie selbst durch `baue`. */ vor: Bindung; strecke: Map<string, Strecke> };
/** `quer` = Faktor rechtwinklig zur Achse, ohne Angabe 1. */
type Strecke = { achse: THREE.Vector3 | null; mal: number; tiefe?: number; quer?: number };
/** Neue Ruhelage: gleiche Drehungen, andere Orte. `strecke` sagt, wie sich die Ecken eines Knochens um sein Gelenk dehnen, entlang der Achse oder (`null`) rundum. */
export function neueBindung(alt: Bindung, art: Koerperart, bau?: Bau): Umbau {
  const M = { ...MASSE[art], ...bau?.masse }, neu: Bindung = new Map(), strecke: Umbau['strecke'] = new Map();
  const ort = (n: string) => alt.get(n)!.ort, setze = (n: string, nach: string, laenge: number) => { const a = ort(nach).clone().sub(ort(n)), l = a.length(); strecke.set(n, { achse: a.normalize(), mal: laenge / l }); };
  for (const s of ['l', 'r']) {
    if (!['clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'thigh_'].every(n => alt.has(n + s))) return { neu: alt, vor: alt, strecke };
    // Das Schlüsselbein wird so weit gekürzt, dass die Schulter seitlich auf ihrem Mass liegt.
    const k = ort('clavicle_' + s), o = ort('upperarm_' + s), mal = (M.schultern / 2 - Math.abs(k.x)) / (Math.abs(o.x) - Math.abs(k.x));
    strecke.set('clavicle_' + s, { achse: o.clone().sub(k).normalize(), mal });
    setze('upperarm_' + s, 'lowerarm_' + s, M.oberarm * (bau?.arm ?? 1)); setze('lowerarm_' + s, 'hand_' + s, M.unterarm * (bau?.arm ?? 1));
    for (const n of alt.keys()) if (n === 'hand_' + s || new RegExp(`^(index|middle|ring|pinky|thumb)_.*_${s}$`).test(n)) strecke.set(n, { achse: null, mal: M.hand });
    // D1844: Handfläche und Finger werden getrennt breiter, die Gelenke rücken mit der Handfläche auseinander.
    if (bau?.hand) for (const [n, d] of strecke) {
      const t = /^(hand|index|middle|ring|pinky|thumb)(?:_0([123]))?_([lr])$/.exec(n); if (!t || t[3] !== s) continue;
      const nach = t[1] === 'hand' ? 'middle_01_' + s : t[2] === '3' ? `${t[1]}_04_leaf_${s}` : `${t[1]}_0${Number(t[2]) + 1}_${s}`; if (!alt.has(nach)) continue;
      d.achse = ort(nach).clone().sub(ort(n)).normalize(); d.quer = d.mal * (t[1] === 'hand' ? bau.hand.breit : t[1] === 'thumb' ? bau.hand.daumen : bau.hand.finger);
    }
  }
  if (bau && alt.has('Head')) strecke.set('Head', { achse: null, mal: bau.kopf, tiefe: bau.kopftiefe });
  if (bau?.nacken && alt.has('neck_01')) strecke.set('neck_01', { achse: null, mal: bau.nacken });
  for (const [n, l] of alt) {
    const p = new THREE.Vector3();
    if (!l.eltern) p.copy(l.ort);
    else { p.copy(l.ort).sub(ort(l.eltern)); dehne(p, strecke.get(l.eltern)); p.add(neu.get(l.eltern)!.ort); if (/^thigh_/.test(n)) p.x = Math.sign(l.ort.x) * M.hueften / 2; if (bau && n === 'Head') p.y += bau.hals; }
    neu.set(n, { ort: p, dreh: l.dreh, eltern: l.eltern });
  }
  if (!bau) return { neu, vor: neu, strecke };
  return { neu: new Map([...neu].map(([n, l]) => [n, { ...l, ort: baue(l.ort.clone(), bau) }])), vor: neu, strecke };
}
function dehne(v: THREE.Vector3, d?: Strecke): THREE.Vector3 { return !d ? v : d.achse ? (d.quer === undefined ? v.addScaledVector(d.achse, (d.mal - 1) * v.dot(d.achse)) : v.multiplyScalar(d.quer).addScaledVector(d.achse, (d.mal / d.quer - 1) * v.dot(d.achse))) : v.multiplyScalar(d.mal).setZ(v.z * (d.tiefe ?? 1)); }

/** Bindungen mit neuen Maßen. Ein Klon teilt sie mit seiner Vorlage, daran wird ein schon umgebautes Skelett erkannt. */
const umgebaut = new WeakSet<THREE.Matrix4>(), gezogen = new WeakSet<THREE.BufferGeometry>();

const ausgepackt = new WeakSet<THREE.BufferGeometry>();
/**
 * D1728: Gepackte Netze (`KHR_mesh_quantization`, die `-leicht`-Bewohner) speichern ihre Ecken verkleinert und verschoben, der Rückweg steckt je Netz in den Bindematrizen. Das Körpermaß
 * rechnet in Metern und verwarf ihn, die Leute standen 27 m hoch da. Hier kommen die Ecken in Meter, die Bindung wird starr. Netze ohne diesen Faktor bleiben unberührt.
 */
function packeAus(figur: THREE.Object3D): void {
  const fertig = new Map<THREE.Skeleton, { sk: THREE.Skeleton; auf: THREE.Matrix4 } | null>(), welt = new THREE.Matrix4();
  figur.updateWorldMatrix(true, true); welt.copy(figur.matrixWorld).invert();
  figur.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    let e = fertig.get(m.skeleton);
    if (e === undefined) {
      const { bones, boneInverses } = m.skeleton, i = bones.findIndex(b => !bones.includes(b.parent as THREE.Bone)); e = null;
      if (Math.abs(Math.cbrt(boneInverses[i]!.determinant()) - 1) > 1e-3) {
        // Die Wurzel steht beim Laden in Ruhe, dort ist Knochen mal Bindung genau der Rückweg der Packung.
        const auf = welt.clone().multiply(bones[i]!.matrixWorld).multiply(boneInverses[i]!), zu = auf.clone().invert();
        e = { sk: new THREE.Skeleton(bones, boneInverses.map(b => b.clone().multiply(zu))), auf };
      }
      fertig.set(m.skeleton, e);
    }
    if (!e) return;
    m.skeleton = e.sk; const g = m.geometry; if (ausgepackt.has(g)) return; ausgepackt.add(g);
    const lage = m.bindMatrix.clone().invert().multiply(e.auf).multiply(m.bindMatrix), v = new THREE.Vector3(), null_ = new THREE.Vector3().applyMatrix4(lage);
    const wandle = (P: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, versatz: boolean) => {
      const aus = new Float32Array(P.count * 3);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(lage); if (!versatz) v.sub(null_); v.toArray(aus, 3 * k); }
      return new THREE.BufferAttribute(aus, 3);
    };
    g.setAttribute('position', wandle(g.getAttribute('position'), true));
    if (g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map(P => wandle(P, !g.morphTargetsRelative) as THREE.BufferAttribute);
    g.boundingBox = null; g.boundingSphere = null; g.userData.meter = true; // Die Gesichtsform rechnet sonst mit dem Maß der Packung.
  });
}

/** Setzt die Gelenke aller Skelette unter `figur` auf menschliche Maße und zieht Haut und Kleid mit. Mehrfach aufgerufen geschieht nichts. */
export function menschlicheMasse(figur: THREE.Object3D, art: Koerperart): void {
  packeAus(figur);
  const neu = new Map<THREE.Skeleton, { sk: THREE.Skeleton; alt: Bindung; um: Umbau } | null>();
  figur.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    let e = neu.get(m.skeleton); const bau = BAUTEN[(m.userData.bau ?? m.parent?.userData.bau) as string];
    if (e === undefined) {
      const { bones, boneInverses } = m.skeleton, alt = leseBindung(m.skeleton), um = neueBindung(alt, art, bau); e = null;
      if (um.neu !== alt && !boneInverses.some(i => umgebaut.has(i))) {
        const eins = new THREE.Vector3(1, 1, 1), welt = (l: Lage) => new THREE.Matrix4().compose(l.ort, l.dreh, eins);
        for (const b of bones) { // Das Nahmodell hängt an den Knochen des Fernmodells; die sind dann schon versetzt.
          const l = um.neu.get(b.name)!; if (!l.eltern || b.userData.menschlich) continue;
          b.position.copy(l.ort).applyMatrix4(welt(um.neu.get(l.eltern)!).invert()); b.userData.menschlich = true;
        }
        e = { sk: new THREE.Skeleton(bones, bones.map(b => { const i = welt(um.neu.get(b.name)!).invert(); umgebaut.add(i); return i; })), alt, um };
      }
      neu.set(m.skeleton, e);
    }
    if (!e) return;
    zieheMit(m, e.alt, e.um, bau); m.skeleton = e.sk;
  });
}

const weich = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * Jede Ecke folgt ihren Knochen in die neue Ruhelage, gewichtet wie in der Bewegung. Nur an der Hüfte zählt der Ort und nicht das Gewicht: Jacke und Hose
 * hängen dort verschieden an Becken und Schenkel und rückten sonst verschieden weit, die Hose stach durch.
 */
function zieheMit(m: THREE.SkinnedMesh, alt: Bindung, { vor: neu, strecke }: Umbau, bau?: Bau): void {
  const g = m.geometry, P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
  if (!P || !J || !W || gezogen.has(g)) return; gezogen.add(g);
  const unter = (n: string | null, art: RegExp): boolean => !!n && (art.test(n) || unter(alt.get(n)!.eltern, art)), bein = (n: string) => unter(n, /^thigh_/);
  const je = m.skeleton.bones.map(b => { const a = alt.get(b.name)!, n = neu.get(b.name)!, d = strecke.get(b.name); return bein(b.name) || (!d && a.ort.distanceTo(n.ort) < 1e-6) ? null : { a: a.ort, n: n.ort, d }; });
  const arme = m.skeleton.bones.map(b => unter(b.name, /^upperarm_/)), huefte = alt.get('thigh_l')!.ort, enger = Math.abs(huefte.x) - Math.abs(neu.get('thigh_l')!.ort.x);
  const aus = new Float32Array(P.count * 3), v = new THREE.Vector3(), q = new THREE.Vector3(), s = new THREE.Vector3(), zurueck = m.bindMatrix.clone().invert(); let bewegt = false;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix); s.set(0, 0, 0); let summe = 0, arm = 0;
    for (let k = 0; k < 4; k++) {
      const w = W.getComponent(i, k); if (w <= 0) continue; const b = je[J.getComponent(i, k)]; summe += w; if (arme[J.getComponent(i, k)]) arm += w; if (!b) continue;
      dehne(q.copy(v).sub(b.a), b.d).add(b.n).sub(v); s.addScaledVector(q, w); bewegt = true;
    }
    const seitlich = enger * (1 - weich(.02, .2, v.y - huefte.y)) * weich(.01, .08, Math.abs(v.x)) * (1 - arm / (summe || 1)); if (seitlich) { s.x -= Math.sign(v.x) * seitlich * (summe || 1); bewegt = true; }
    v.addScaledVector(s, 1 / (summe || 1)); if (bau) { baue(v, bau); bewegt = true; } v.applyMatrix4(zurueck).toArray(aus, 3 * i);
  }
  if (!bewegt) return;
  const kopf = m.skeleton.bones.findIndex(b => b.name === 'Head'), dk = strecke.get('Head');
  if ((bau?.kopftiefe || bau?.mal) && dk && g.morphTargetsRelative && g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map(M => {
    const ziel = new Float32Array(M.count * 3);
    for (let i = 0; i < M.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (J.getComponent(i, k) === kopf) w += W.getComponent(i, k); v.fromBufferAttribute(M, i); if (bau.kopftiefe) { dehne(q.copy(v), dk); v.lerp(q, w); } v.multiplyScalar(bau.mal ?? 1).toArray(ziel, 3 * i); }
    return new THREE.BufferAttribute(ziel, 3);
  });
  g.setAttribute('position', new THREE.BufferAttribute(aus, 3)); g.boundingBox = null; g.boundingSphere = null;
}

/** Winkel des entspannten Stands in Grad, Längen in Metern. Links trägt, rechts ist das Spielbein. */
export const STAND = {
  knie: 4, knoechel: { m: .17, w: .145 }, vor: .045, aussen: .02, fuss: [8, 15], becken: 2.2, schub: .014,
  armAb: { m: 9, w: 8 }, armVor: 3, ellbogen: 17, einwaerts: 5, drall: 28, atem: .5,
} as const;
/** Ohne Waffe hängt die rechte Hand wie die linke; in den Dateien ist sie überall zur Faust geschlossen. */
const FREIE_HAND = ['Walk', 'Run', 'Run_Paket', 'Gruss', 'Koerper_Gang', 'Koerper_Laufschritt', 'Koerper_Sprint', 'Koerper_Anlauf', 'Koerper_Abstoppen'];
/** So viel Grad gehen die Oberarme im Gang an den Körper. */
const GANG_ARM: Record<string, number> = { Walk: 4, Koerper_Gang: 4, Koerper_Laufschritt: 3 };
/** Ohne Waffe bleibt das Handgelenk gerade. In den Dateien war die rechte Hand im Gang geknickt, als trüge sie ein Tablett, und im Lauf bis 178° gegen den Unterarm verdreht, die linke gar nicht. */
const HAND_GERADE = (clip: string) => clip !== 'Gruss';

/** Gehen mit fast gestrecktem Standbein: So weit bleibt das Knie des tragenden Beins mindestens gebeugt, Grad. In den Dateien ging jeder in halber Hocke. */
const GEHT = ['Walk', 'Koerper_Gang'], GEHKNIE = 9;

/**
 * D1401: Eine ruhende Hand schliesst sich vom Zeige- zum kleinen Finger zunehmend, weil die Beugesehnen sie halten; keine zwei Finger stehen gleich. In den Dateien waren alle gestreckt und gespreizt.
 * Beugung je Gelenk in Grad (Grund, Mitte, Ende), `quer` = Neigung zum Daumen. Am Bild eingestellt, eine Messquelle liegt nicht vor. Im Lauf schliesst sich die Hand weiter.
 */
export const RUHEHAND = { index: { beuge: [17, 25, 11], quer: 2 }, middle: { beuge: [23, 32, 15], quer: 0 }, ring: { beuge: [27, 38, 17], quer: -2 }, pinky: { beuge: [31, 37, 16], quer: -5 } } as const;
const LAUFFAUST = 1.6;
// D1690 · Idle_Ruhig, linke Hand auf dem rechten Oberarm. Setzungen
// aus der Kontaktprobe am angezogenen Förster. Die Wölbung des Ärmels
// verlangt je Finger einen anderen Anteil der Ruhebeugung.
const AUFLAGE: Record<keyof typeof RUHEHAND, number> = { index: 1.47, middle: .902, ring: .722, pinky: .90 };

/** Fingerstellung der ruhenden Hand je Seite, `mal` = wie weit geschlossen. Beide Hände unterscheiden sich leicht. */
export function ruhehand(b: Bindung, s: 'l' | 'r', mal: number | 'auflage', anliegend = false, angelegt = false): Map<string, THREE.Quaternion> {
  const aus = new Map<string, THREE.Quaternion>(), o = (n: string) => b.get(n + '_' + s)?.ort; if (!o('middle_01') || !o('index_01') || !o('pinky_01') || !o('thumb_02')) return aus;
  const f = o('middle_01')!.clone().sub(o('hand')!).normalize(), quer = o('index_01')!.clone().sub(o('pinky_01')!); quer.addScaledVector(f, -quer.dot(f)).normalize();
  const hohl = f.clone().cross(quer); hohl.multiplyScalar(Math.sign(o('thumb_02')!.clone().sub(o('index_01')!).dot(hohl)) || 1);
  const stelle = (name: string, ziele: THREE.Vector3[]) => { let elter = b.get('hand_' + s)!.dreh.clone(), weg = f; ziele.forEach((z, k) => {
    const n = `${name}_0${k + 1}_${s}`, l = b.get(n); if (!l) return;
    // Das Endglied zeigt zur Fingerkuppe, seine Achse kann vom Mittelglied abweichen.
    const kind = angelegt && k === 2 ? b.get(`${name}_04_leaf_${s}`) : b.get(`${name}_0${k + 2}_${s}`);
    if (kind) weg = kind.ort.clone().sub(l.ort);
    const q = hin(weg, z).multiply(l.dreh); aus.set(n, elter.clone().invert().multiply(q)); elter = q; }); };
  // D1575: Nur im Stand des Försters die Finger fast parallel hängen lassen.
  // Setzungen zur Vorlage: 1/5 der Spreizung und Daumenrichtungen im Handrahmen
  // (längs, zum Daumen, in die Hohlhand). Die Gliedlängen bleiben erhalten.
  for (const [name, { beuge, quer: neig }] of Object.entries(RUHEHAND)) {
    const winkel = neig * grad * (angelegt ? 0 : anliegend ? .2 : 1);
    const gerade = f.clone().multiplyScalar(Math.cos(winkel)).addScaledVector(quer, Math.sin(winkel));
    const anteil = mal === 'auflage' ? AUFLAGE[name as keyof typeof RUHEHAND] : mal;
    let g = 0;
    stelle(name, beuge.map(w => { g += w * anteil * (s === 'r' ? 1.1 : 1); return gerade.clone().multiplyScalar(Math.cos(g * grad)).addScaledVector(hohl, Math.sin(g * grad)); }));
  }
  const daumen = (v: number, q: number, h: number) => f.clone().multiplyScalar(v).addScaledVector(quer, q).addScaledVector(hohl, h);
  // Folgeprobe: weniger Abspreizung am Sattelgelenk, Kuppe leicht zur Hohlhand.
  stelle('thumb', mal === 'auflage' ? [daumen(.94, .18, .12), daumen(.99, -.095, .495), daumen(.96, -.15, .57)]
    : angelegt ? [daumen(.97, .23, .065), daumen(.99, .02, .075), daumen(.96, -.16, .16)]
    : anliegend ? [daumen(.94, .36, .12), daumen(.99, .06, .12), daumen(.96, -.15, .16)]
    : [daumen(.72, .5, .48), daumen(.86, .2, .46), daumen(.88, -.05, .47)]);
  return aus;
}

type Haltung = { q: Map<string, THREE.Quaternion>; becken: THREE.Vector3 };
const grad = Math.PI / 180, um = (a: THREE.Vector3, g: number) => new THREE.Quaternion().setFromAxisAngle(a, g * grad);
const hin = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());

/** Clips, in denen die Figur steht und geht wie ein Mensch; alle anderen gehen unverändert durch. `b` = Ruhelage mit den neuen Maßen. */
export function baueHaltung(clips: readonly THREE.AnimationClip[], b: Bindung, art: Koerperart, bau?: Bau, foersterhand: boolean | 4 | 5 = false): THREE.AnimationClip[] {
  const eigen = bau?.stand, mal = bau?.mal ?? 1;
  const lokal = (n: string) => { const l = b.get(n)!, e = l.eltern ? b.get(l.eltern)! : null; return e ? e.dreh.clone().invert().multiply(l.dreh) : l.dreh.clone(); };
  const ruhe = new Map([...b.keys()].map(n => [n, lokal(n)])), finger = [...b.keys()].filter(n => /^(index|middle|ring|pinky|thumb)_.*_l$/.test(n));
  const welt = (h: Haltung, n: string): THREE.Quaternion => { const l = b.get(n)!; return l.eltern ? welt(h, l.eltern).multiply(h.q.get(n)!) : h.q.get(n)!.clone(); };
  const setzeWelt = (h: Haltung, n: string, q: THREE.Quaternion) => { const e = b.get(n)!.eltern; h.q.set(n, (e ? welt(h, e).invert() : new THREE.Quaternion()).multiply(q)); };
  const wurzel = b.get(b.get('pelvis')!.eltern ?? 'pelvis')!, wurzelWelt = new THREE.Matrix4().compose(wurzel.ort, wurzel.dreh, new THREE.Vector3(1, 1, 1)), wurzelInvers = wurzelWelt.clone().invert();
  const ort = (h: Haltung, n: string): THREE.Vector3 => { const l = b.get(n)!; if (n === 'pelvis' || !l.eltern) return h.becken.clone(); const e = b.get(l.eltern)!; return l.ort.clone().sub(e.ort).applyQuaternion(welt(h, l.eltern).multiply(e.dreh.clone().invert())).add(ort(h, l.eltern)); };
  /** Finger der linken Hand gespiegelt auf die rechte: Die Drehung gegen die Ruhelage wird an der Körpermitte gespiegelt. */
  const spiegleFinger = (h: Haltung) => { for (const n of finger) { const r = n.replace(/_l$/, '_r'); if (!b.has(r)) continue; const pl = b.get(b.get(n)!.eltern!)!.dreh, pr = b.get(b.get(r)!.eltern!)!.dreh, d = pl.clone().multiply(h.q.get(n)!).multiply(ruhe.get(n)!.clone().invert()).multiply(pl.clone().invert()); d.set(d.x, -d.y, -d.z, d.w); h.q.set(r, pr.clone().invert().multiply(d).multiply(pr).multiply(ruhe.get(r)!)); } };
  const fingerpose = (s: 'l' | 'r', mal: number | 'auflage', anliegend = false) =>
    ruhehand(b, s, mal, anliegend, anliegend && foersterhand === 5);
  const locker = new Map([1, LAUFFAUST].map(m => {
    const beugung = m === 1 ? eigen?.finger ?? 1 : m;
    return [m, new Map([...fingerpose('l', beugung), ...fingerpose('r', beugung)])] as const;
  }));
  const standfinger = foersterhand ? new Map([...fingerpose('l', FINGER_FOERSTER, true), ...fingerpose('r', FINGER_FOERSTER, true)]) : locker.get(1)!;
  const setzeFinger = (h: Haltung, hand: Map<string, THREE.Quaternion>) => { for (const [n, q] of hand) h.q.set(n, q.clone()); };
  const richtung = (von: string, nach: string) => b.get(nach)!.ort.clone().sub(b.get(von)!.ort);
  const stelleBeine = (h: Haltung, wiege: THREE.Vector3) => {
    const a = richtung('thigh_l', 'calf_l').length(), u = richtung('calf_l', 'foot_l').length(), hoch = b.get('foot_l')!.ort.y, seite = Math.sign(b.get('thigh_l')!.ort.x), S = { ...STAND, schub: mal * STAND.schub, aussen: mal * STAND.aussen, vor: mal * STAND.vor };
    const lang = Math.sqrt(a * a + u * u + 2 * a * u * Math.cos(S.knie * grad)), knoechel = mal * (eigen?.knoechel ?? S.knoechel[art]) / 2;
    // Links trägt: Das Becken schiebt sich darüber und sinkt auf der Seite des Spielbeins.
    h.becken.set(seite * S.schub + wiege.x, 0, b.get('pelvis')!.ort.z + wiege.z); setzeWelt(h, 'pelvis', um(Z, seite * S.becken).multiply(welt(h, 'pelvis')));
    const hl = ort(h, 'thigh_l'), fl = new THREE.Vector3(seite * knoechel, hoch, b.get('foot_l')!.ort.z); h.becken.y = hoch - hl.y + Math.sqrt(Math.max(.01, lang * lang - (hl.x - fl.x) ** 2 - (hl.z - fl.z) ** 2));
    for (const [s, v] of [['l', seite], ['r', -seite]] as const) {
      const frei = s === 'r', fuss = um(Y, -v * S.fuss[frei ? 1 : 0]), hue = ort(h, 'thigh_' + s), ziel = new THREE.Vector3(v * (knoechel + (frei ? S.aussen : 0)), hoch, b.get('foot_' + s)!.ort.z - (frei ? S.vor : 0));
      const w = ziel.clone().sub(hue), d = Math.min(w.length(), (a + u) * .9998), achse = w.normalize(), vorn = new THREE.Vector3(0, 0, -1).applyQuaternion(fuss); vorn.addScaledVector(achse, -vorn.dot(achse)).normalize();
      const c = (a * a + d * d - u * u) / (2 * a * d), ober = achse.clone().multiplyScalar(c).addScaledVector(vorn, Math.sqrt(Math.max(0, 1 - c * c))), knie = hue.clone().addScaledVector(ober, a), unter = hue.clone().addScaledVector(achse, d).sub(knie);
      for (const [n, k, r] of [['thigh_', 'calf_', ober], ['calf_', 'foot_', unter]] as const) setzeWelt(h, n + s, hin(richtung(n + s, k + s).applyQuaternion(fuss), r).multiply(fuss).multiply(b.get(n + s)!.dreh));
      setzeWelt(h, 'foot_' + s, fuss.clone().multiply(b.get('foot_' + s)!.dreh)); if (b.has('ball_' + s)) h.q.set('ball_' + s, ruhe.get('ball_' + s)!.clone());
    }
  };
  const stelleArme = (h: Haltung, atem: number) => {
    const S = { ...STAND, drall: eigen?.drall ?? STAND.drall }; for (const s of ['l', 'r'] as const) {
      const v = Math.sign(b.get('upperarm_' + s)!.ort.x), ab = (S.armAb[art] + atem) * grad, ober = new THREE.Vector3(v * Math.sin(ab), -Math.cos(ab), -Math.sin(S.armVor * grad)).normalize();
      h.q.get('clavicle_' + s)!.slerp(ruhe.get('clavicle_' + s)!, .7);
      const unter = ober.clone().applyQuaternion(um(X, S.ellbogen)).applyQuaternion(um(Z, -v * S.einwaerts));
      const oq = hin(richtung('upperarm_' + s, 'lowerarm_' + s), ober), uq = hin(richtung('lowerarm_' + s, 'hand_' + s), unter), innen = (r: THREE.Vector3, g: number) => new THREE.Quaternion().setFromAxisAngle(r.clone().normalize(), v * g * grad);
      setzeWelt(h, 'upperarm_' + s, innen(ober, S.drall * .35).multiply(oq).multiply(b.get('upperarm_' + s)!.dreh));
      setzeWelt(h, 'lowerarm_' + s, innen(unter, S.drall * .5).multiply(uq).multiply(b.get('lowerarm_' + s)!.dreh));
      setzeWelt(h, 'hand_' + s, innen(unter, S.drall).multiply(uq).multiply(b.get('hand_' + s)!.dreh));
    }
  };
  // D1690 · Das unveränderte Idle_Ruhig liefert Handorte, Ellbogenebene
  // und Drall des bisherigen Försters. Im Brustraum die Auflagen um
  // Stoffstärke und Handballen versetzen (Setzungen in m). Der Schnitt
  // teilt dessen Körperbau. Die Längen kommen aus der Bindung.
  function verschraenke(h: Haltung, lies: (name: string, t: number) => THREE.Quaternion) {
    const brust = welt(h, 'spine_03'), kreuz = eigen?.kreuz ?? [0, 0, 0, 0];
    for (const s of ['l', 'r'] as const) {
      const o = 'upperarm_' + s, u = 'lowerarm_' + s, hand = 'hand_' + s;
      for (const n of ['clavicle_' + s, o, u]) h.q.set(n, lies(n, 0));
      const a = ort(h, o), e = ort(h, u), w = ort(h, hand);
      const oben = e.clone().sub(a), unten = w.clone().sub(e);
      const lang = oben.length(), kurz = unten.length();
      const links = s === 'l';
      const ziel = w.add((links ? new THREE.Vector3(.022, -.040, -.009)
        : new THREE.Vector3(-.054, -.062, -.003)).add(new THREE.Vector3(kreuz[0] * (links ? -1 : 1), kreuz[1], kreuz[2])).multiplyScalar(mal).applyQuaternion(brust));
      const achse = ziel.clone().sub(a), d = achse.length();
      achse.normalize();
      const pol = oben.clone().add(new THREE.Vector3(0, mal * ((links ? -.017 : -.018) - kreuz[3]), 0).applyQuaternion(brust));
      pol.addScaledVector(achse, -pol.dot(achse)).normalize();
      const fuss = (lang * lang + d * d - kurz * kurz) / (2 * d);
      const neu = achse.multiplyScalar(fuss).addScaledVector(pol, Math.sqrt(Math.max(0, lang * lang - fuss * fuss)));
      const oq = hin(oben, neu).multiply(welt(h, o));
      const uq = hin(unten, ziel.sub(a).sub(neu)).multiply(welt(h, u));
      setzeWelt(h, o, oq);
      setzeWelt(h, u, uq);
      // Die Knöchel bestimmen die Handebene. Die linke Hand liegt
      // am Ärmel an, die rechte schließt sich unter dem Gegenarm.
      // Setzung der linken Handachsen nach Kuppenkontakt, ohne den
      // Ort des Handgelenks oder den Unterarm zu verändern.
      const achsen = (f: THREE.Vector3, quer: THREE.Vector3) => {
        const z = f.normalize().clone().cross(quer).normalize();
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, z.clone().cross(f), z));
      };
      const basis = achsen(richtung(hand, 'middle_01_' + s), richtung('pinky_01_' + s, 'index_01_' + s));
      const griff = links ? achsen(new THREE.Vector3(-1, .457, -.21), new THREE.Vector3(0, .32, -1))
        : achsen(new THREE.Vector3(1, .44, .012), new THREE.Vector3(0, 1, .22));
      setzeWelt(h, hand, brust.clone().multiply(griff).multiply(basis.invert()).multiply(b.get(hand)!.dreh));
      setzeFinger(h, fingerpose(s, links ? 'auflage' : 1.28, true));
    }
  }
  /** Hebt das Becken je Bild so weit, wie das kürzere der beiden Beine reicht, glättet das über den Schritt und streckt die Knie; die Füsse bleiben, wo sie sind. */
  const richteGang = (hs: Haltung[]) => {
    const a = richtung('thigh_l', 'calf_l').length(), u = richtung('calf_l', 'foot_l').length(), lang = Math.sqrt(a * a + u * u + 2 * a * u * Math.cos(GEHKNIE * grad)), n = hs.length - 1, S = ['l', 'r'] as const;
    const frei = hs.map(h => Math.min(...S.map(s => { const w = ort(h, 'thigh_' + s).sub(ort(h, 'foot_' + s)); return Math.sqrt(Math.max(0, lang * lang - w.x * w.x - w.z * w.z)) - w.y; })));
    const r = Math.max(1, Math.round(n / 24)), bei = (l: number[], i: number) => l[((i % n) + n) % n]!, tief = frei.map((_, i) => Math.min(...Array.from({ length: 2 * r + 1 }, (_, k) => bei(frei, i + k - r))));
    hs.forEach((h, i) => {
      let hub = 0; for (let k = -r; k <= r; k++) hub += bei(tief, i + k) / (2 * r + 1);
      const fuss = S.map(s => ({ p: ort(h, 'foot_' + s), q: welt(h, 'foot_' + s) })), bein = S.map(s => ({ knie: ort(h, 'calf_' + s).sub(ort(h, 'thigh_' + s)), ober: welt(h, 'thigh_' + s), unter: welt(h, 'calf_' + s), unterweg: ort(h, 'foot_' + s).sub(ort(h, 'calf_' + s)) }));
      h.becken.y += hub;
      S.forEach((s, j) => {
        const { knie, ober, unter, unterweg } = bein[j]!, hue = ort(h, 'thigh_' + s), w = fuss[j]!.p.clone().sub(hue), d = Math.min(w.length(), (a + u) * .9998), achse = w.normalize(), vorn = knie.clone().addScaledVector(achse, -knie.dot(achse)).normalize();
        const k = (a * a + d * d - u * u) / (2 * a * d), o = achse.clone().multiplyScalar(k).addScaledVector(vorn, Math.sqrt(Math.max(0, 1 - k * k))), kn = hue.clone().addScaledVector(o, a);
        setzeWelt(h, 'thigh_' + s, hin(knie, o).multiply(ober)); setzeWelt(h, 'calf_' + s, hin(unterweg, fuss[j]!.p.clone().sub(kn)).multiply(unter)); setzeWelt(h, 'foot_' + s, fuss[j]!.q);
      });
    });
  };
  const westenarm = eigen?.westenarm;
  if (eigen?.beine || mal !== 1) {
    // D1767 · Die Drehungen der Clips bleiben, ihr Beckenweg gilt für längere Beine: Höhe über dem Knöchel und Weg in der Ebene im Verhältnis der Beinlängen.
    const kn = b.get('foot_l')!.ort.y, lang = b.get('thigh_l')!.ort.y - kn, m = lang / (lang / mal + (eigen?.beine ?? 0)), p = new THREE.Vector3();
    clips = clips.map(c => { const t = c.tracks.find(s => s.name === 'pelvis.position'); if (!t) return c; const spur = t.clone();
      for (let i = 0; i < spur.values.length; i += 3) { p.fromArray(spur.values, i).applyMatrix4(wurzelWelt); p.set(p.x * m, kn + (p.y - kn / mal) * m, p.z * m).applyMatrix4(wurzelInvers).toArray(spur.values, i); }
      const neu = c.clone(); neu.tracks = c.tracks.map(s => s === t ? spur : s);
      // Kürzere Beine machen kürzere Schritte. Damit der Fuss beim selben Tempo nicht rutscht, folgen sie entsprechend schneller aufeinander.
      if (/^(Walk|Run)/.test(c.name)) { neu.tracks = neu.tracks.map(s => { const n = s.clone(); n.times = n.times.map(v => v * m); return n; }); neu.duration = c.duration * m; }
      return neu; });
  }
  // D1690 · Die Hand einiger Waffenclips klappt bis 158° zurück in
  // die eigene Manschette. Nur am Bewohner die Abweichung der Mittelhand
  // von der Unterarmachse begrenzen. 68° als Setzung nach der Kontaktprobe,
  // die Drehung um die Achse bleibt erhalten. Die Clipbank bleibt gemeinsam.
  function handAmBund(clip: THREE.AnimationClip) {
    const neu = clip.clone();
    for (const s of ['l', 'r']) {
      const hand = 'hand_' + s, arm = 'lowerarm_' + s;
      const spur = neu.tracks.find(t => t.name === hand + '.quaternion');
      if (!spur || !b.has('middle_01_' + s)) continue;
      const achse = richtung(arm, hand).normalize().applyQuaternion(b.get(arm)!.dreh.clone().invert());
      const ruecken = richtung(hand, 'middle_01_' + s).normalize().applyQuaternion(b.get(hand)!.dreh.clone().invert());
      const q = new THREE.Quaternion(), ziel = new THREE.Vector3(), korrektur = new THREE.Quaternion();
      for (let i = 0; i < spur.values.length; i += 4) {
        q.fromArray(spur.values, i);
        ziel.copy(ruecken).applyQuaternion(q);
        const winkel = ziel.angleTo(achse);
        if (winkel <= 68 * grad) continue;
        korrektur.setFromUnitVectors(ziel, achse).rotateTowards(new THREE.Quaternion(), 68 * grad);
        q.premultiply(korrektur).normalize().toArray(spur.values, i);
      }
    }
    return neu;
  }
  // Nur beim Förster. Die gemeinsame Waffenbank führt den Arm teilweise
  // durch den Schädel oder die andere Faust. Ausweichbewegung der Schulter
  // um den kürzesten Hebelwinkel, Knochenlängen und Beugewinkel bleiben.
  // Hüllradien in m als Setzung am bekleideten Schnittkörper.
  function armraum(h: Haltung) {
    const kopf = ort(h, 'Head'), hals = ort(h, 'neck_01');
    const scheitel = kopf.clone().sub(hals).normalize();
    const mitte = kopf.clone().addScaledVector(scheitel, .080);
    const arme = ['l', 'r'].map(s => {
      const name = 'upperarm_' + s, a = ort(h, name), e = ort(h, 'lowerarm_' + s), w = ort(h, 'hand_' + s);
      const hand = [w, ort(h, 'middle_01_' + s), ort(h, 'middle_03_' + s), ort(h, 'thumb_03_' + s), ort(h, 'pinky_03_' + s)];
      return { name, a, e, w, hand, punkte: [e, ...hand], dreh: new THREE.Quaternion(), ziel: new THREE.Quaternion() };
    });
    const weg = new THREE.Vector3(), achse = new THREE.Vector3(), delta = new THREE.Quaternion();
    const lot = new THREE.Vector3(), strecke = new THREE.Line3();
    function schiebe(arm: typeof arme[number], punkt: THREE.Vector3, ziel: THREE.Vector3, radius: number) {
      const abstand = weg.subVectors(punkt, ziel).length();
      if (abstand >= radius) return;
      weg.normalize();
      achse.subVectors(punkt, arm.a).cross(weg);
      const hebel = achse.length();
      if (hebel < .025) return;
      delta.setFromAxisAngle(achse.normalize(), Math.min(.09, (radius - abstand) / hebel));
      arm.dreh.premultiply(delta);
      for (const p of arm.punkte) p.sub(arm.a).applyQuaternion(delta).add(arm.a);
    }
    function loese() {
      for (const arm of arme) {
        delta.copy(arm.dreh).invert().premultiply(arm.ziel);
        arm.dreh.copy(arm.ziel);
        for (const p of arm.punkte) p.sub(arm.a).applyQuaternion(delta).add(arm.a);
      }
      for (let i = 0; i < 3; i++) for (const arm of arme) {
        const andere = arme[arm === arme[0] ? 1 : 0];
        // Die freie Hand weicht dem anderen Ärmel aus.
        for (const p of arm.hand) for (const a of [andere.a, andere.w]) {
          strecke.set(a, andere.e).closestPointToPoint(p, true, lot);
          schiebe(arm, p, lot, p === arm.w ? .120 : .128);
        }
        for (const p of [kopf, mitte]) for (const a of [arm.a, arm.w]) {
          strecke.set(a, arm.e).closestPointToPoint(p, true, lot);
          schiebe(arm, lot, p, .195);
        }
      }
    }
    function uebertrage() {
      for (const arm of arme) setzeWelt(h, arm.name, arm.ziel.multiply(welt(h, arm.name)));
    }
    return { arme, loese, uebertrage };
  }
  // Den Ausweichweg über benachbarte Zeitpunkte verteilen. Bei einer
  // Kreuzung könnte die kürzeste Seite sonst zwischen zwei Bildern wechseln.
  function ausweichen(hs: Haltung[]) {
    const folge = hs.map(armraum), neutral = new THREE.Quaternion();
    const ende = folge.length - 1;
    const schleife = folge[0].arme.every(({ name }) => hs[0].q.get(name)!.angleTo(hs[ende].q.get(name)!) < .01);
    let vorher = folge[ende];
    for (const f of folge) {
      f.arme.forEach((arm, j) => arm.ziel.copy(vorher.arme[j].dreh).slerp(neutral, .35));
      f.loese();
      vorher = f;
    }
    for (let r = 0; r < 24; r++) {
      for (const f of folge) f.loese();
      for (let i = 0; i <= ende; i++) {
        const a = folge[i ? i - 1 : schleife ? ende - 1 : 0], b = folge[i < ende ? i + 1 : schleife ? 1 : ende];
        folge[i].arme.forEach((arm, j) => {
          arm.ziel.slerpQuaternions(a.arme[j].dreh, b.arme[j].dreh, .5)
            .slerp(arm.dreh, .25).slerp(neutral, .035);
        });
      }
    }
    for (const f of folge) f.uebertrage();
  }
  return clips.map(original => {
    const waffe = westenarm && /^(Axt|Klinge|Messer|Hirsch|Speer)_/.test(original.name);
    const c = westenarm && (waffe || original.name === 'Koerper_Schwimmen') ? handAmBund(original) : original;
    const steht = c.name === 'Idle' || c.name === 'Idle_Ruhig'; if (!steht && !waffe && !FREIE_HAND.includes(c.name)) return c;
    const laufarm = westenarm && c.name === 'Koerper_Laufschritt';
    const spuren = new Map(c.tracks.map(t => [t.name, t])), leser = new Map<string, THREE.Interpolant>(), neu = c.clone();
    const lies = (n: string, t: number): THREE.Quaternion => { const sp = spuren.get(n + '.quaternion'); if (!sp) return ruhe.get(n)!.clone(); let l = leser.get(n); if (!l) leser.set(n, l = new THREE.QuaternionLinearInterpolant(sp.times, sp.values, 4, new Float32Array(4))); return new THREE.Quaternion().fromArray(l.evaluate(t) as unknown as number[]).normalize(); };
    const beckenspur = spuren.get('pelvis.position'), bl = beckenspur && new THREE.LinearInterpolant(beckenspur.times, beckenspur.values, 3, new Float32Array(3)), beckenBei = (t: number) => bl ? new THREE.Vector3().fromArray(bl.evaluate(t) as unknown as number[]).applyMatrix4(wurzelWelt) : b.get('pelvis')!.ort.clone();
    const zahl = Math.max(2, Math.round(c.duration * (steht ? 15 : waffe ? 60 : 30)) + 1), geht = GEHT.includes(c.name), zeiten = Float32Array.from({ length: zahl }, (_, i) => i / (zahl - 1) * c.duration), mitte = new THREE.Vector3(); for (const t of zeiten) mitte.addScaledVector(beckenBei(t), 1 / zahl);
    const werte = new Map([...b.keys()].map(n => [n, new Float32Array(4 * zahl)])), becken = new Float32Array(3 * zahl), vor = new Map<string, THREE.Quaternion>();
    const vorlage = (t: number): Haltung => ({ q: new Map([...b].map(([n, l]) => [n, l.eltern ? lies(n, t) : l.dreh.clone() /* Über der Wurzel sitzt noch ein gedrehter Halter: Sie zählt mit ihrer Ruhelage und behält ihre Spur. */])), becken: beckenBei(t) });
    let gekreuzt: Map<string, THREE.Quaternion> | undefined;
    const hs = [...zeiten].map(t => {
      const h = vorlage(t);
      if (waffe) return h;
      if (steht) {
        const wiege = h.becken.clone().sub(mitte).multiplyScalar(.6), q = welt(h, 'pelvis'), soll = b.get('pelvis')!.dreh; setzeWelt(h, 'pelvis', q.slerp(soll, .85)); stelleBeine(h, wiege);
        h.q.set('spine_01', um(Z, -Math.sign(b.get('thigh_l')!.ort.x) * STAND.becken * 1.3).multiply(new THREE.Quaternion())); setzeWelt(h, 'spine_01', h.q.get('spine_01')!.clone().multiply(welt(h, 'pelvis')).multiply(lies('spine_01', t)));
        if (westenarm && c.name === 'Idle_Ruhig') {
          // Einmal im Brustraum lösen. Beim Atmen trägt der Brustkorb
          // die aufgelegten Arme mit, die Kontaktstellen bleiben beisammen.
          if (!gekreuzt) {
            verschraenke(h, lies);
            gekreuzt = new Map([...h.q].filter(([n]) =>
              /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(n)));
          } else for (const [n, q] of gekreuzt) h.q.set(n, q.clone());
        }
        if (c.name === 'Idle') { stelleArme(h, STAND.atem * Math.sin(2 * Math.PI * t / c.duration)); setzeFinger(h, standfinger); }
      } else {
        // D1690 · Die dicken Ärmel brauchen beim Pendeln Platz am Armloch
        // und an den Taschen. Setzung nach der Schnittprobe in Grad. Die
        // Schulter dreht den ganzen Arm, Gelenklängen und Schritt bleiben.
        const einwaerts = westenarm && GANG_ARM[c.name] ? -5 : GANG_ARM[c.name];
        for (const s of ['l', 'r'] as const) if (einwaerts) setzeWelt(h, 'upperarm_' + s, um(Z, -Math.sign(b.get('upperarm_' + s)!.ort.x) * einwaerts).multiply(welt(h, 'upperarm_' + s)));
        // Die Faust braucht beim Rückschwung Abstand zur eigenen Armbeuge.
        // Setzung nach der Kontaktprobe. Den Ellenbogen um 12 % des
        // Winkels zur Bindelage öffnen, den Takt des Arms beibehalten.
        if (laufarm) for (const n of ['lowerarm_l', 'lowerarm_r']) h.q.get(n)!.slerp(ruhe.get(n)!, .12);
        if (HAND_GERADE(c.name)) for (const s of ['l', 'r']) h.q.set('hand_' + s, ruhe.get('hand_' + s)!.clone());
        if (c.name === 'Gruss') spiegleFinger(h); else setzeFinger(h, locker.get(/Run|Laufschritt|Sprint|Anlauf/.test(c.name) ? LAUFFAUST : 1)!);
      }
      return h;
    });
    if (waffe) ausweichen(hs);
    if (geht) richteGang(hs);
    hs.forEach((h, i) => {
      h.becken.applyMatrix4(wurzelInvers).toArray(becken, 3 * i);
      for (const [n, q] of h.q) { const v = vor.get(n); if (v && v.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); vor.set(n, q); q.toArray(werte.get(n)!, 4 * i); }
    });
    const eigen = waffe ? ['upperarm_l', 'upperarm_r'] : steht ? [...b].filter(([n, l]) => l.eltern && spuren.has(n + '.quaternion')).map(([n]) => n) : [...finger.map(n => n.replace(/_l$/, '_r')), ...(c.name === 'Gruss' ? [] : finger), 'upperarm_l', 'upperarm_r', ...(laufarm ? ['lowerarm_l', 'lowerarm_r'] : []), ...(HAND_GERADE(c.name) ? ['hand_l', 'hand_r'] : []), ...(geht ? ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] : [])].filter(n => b.has(n));
    const ersetzt = new Set([...eigen.map(n => n + '.quaternion'), ...(steht || geht ? ['pelvis.position'] : [])]);
    neu.tracks = [...c.tracks.filter(t => !ersetzt.has(t.name)), ...eigen.map(n => new THREE.QuaternionKeyframeTrack(n + '.quaternion', zeiten as unknown as number[], werte.get(n)! as unknown as number[])), ...(steht || geht ? [new THREE.VectorKeyframeTrack('pelvis.position', zeiten as unknown as number[], becken as unknown as number[])] : [])];
    if (laufarm) {
      // D1690 · Der rechte Stiefel streift im Vorschwung die linke Wade.
      // Bei 11–14/96 des Laufschritts braucht er bis 1,5° Abduktion.
      // Setzung mit Reserve 2° nur am freien Bein. Originalzeiten erhalten.
      neu.tracks = neu.tracks.map(spur => {
        if (spur.name !== 'thigh_r.quaternion') return spur;
        const bein = spur.clone();
        bein.times.forEach((t, i) => {
          const phase = t / c.duration;
          const frei = THREE.MathUtils.smoothstep(phase, .02, .10) * (1 - THREE.MathUtils.smoothstep(phase, .16, .24));
          if (!frei) return;
          const h = vorlage(t);
          setzeWelt(h, 'thigh_r', um(Z, 2 * frei).multiply(welt(h, 'thigh_r')));
          h.q.get('thigh_r')!.toArray(bein.values, 4 * i);
        });
        return bein;
      });
    }
    return neu;
  });
}

const fertig = new WeakMap<readonly THREE.AnimationClip[], Map<string, THREE.AnimationClip[]>>();
/** Die Clips für eine Figur dieser Körperart; ohne Schalter die Vorlage selbst. `figur` liefert die Ruhelage, umgebaut oder nicht. */
export function haltungFuer(clips: THREE.AnimationClip[], figur: THREE.Object3D, art: Koerperart, an = KOERPER_AN, stoffprobe: boolean | 4 | 5 = FOERSTERSTOFF_STUFE): THREE.AnimationClip[] {
  if (!an) return clips;
  let je = fertig.get(clips); if (!je) fertig.set(clips, je = new Map()); let kennung: unknown; figur.traverse(o => { kennung ??= o.userData.bau; });
  const foersterhand = art === 'm' && (kennung === 'foerster' || kennung === 'foersterSchnitt') && stoffprobe;
  const eigen = BAUTEN[kennung as string], wer = art + (eigen ? kennung : '') + (foersterhand === 5 ? '+standhand5' : foersterhand ? '+standhand' : ''), da = je.get(wer); if (da) return da;
  let sk: THREE.Skeleton | undefined; figur.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton.bones.some(b => b.name === 'thigh_l') && m.skeleton.bones.some(b => b.name === 'hand_l')) sk ??= m.skeleton; });
  if (!sk) return clips;
  const alt = leseBindung(sk), b = sk.boneInverses.some(i => umgebaut.has(i)) ? alt : neueBindung(alt, art).neu, neu = b.get('pelvis')?.eltern ? baueHaltung(clips, b, art, eigen, foersterhand) : clips;
  je.set(wer, neu); return neu;
}
