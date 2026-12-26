/**
 * D1400 — Menschliche Maße und menschlicher Stand. Das gekaufte Skelett ist auf Helden gezeichnet: Schultergelenke 42 cm auseinander (Mann üblich 35 bis 37), Hüftgelenke 22 statt
 * 18 cm, Ober- und Unterarm zusammen 7 cm zu kurz, die Hand des Mannes 2 cm zu lang. Dazu stand jeder in Kampfbereitschaft: Knie 25° gebeugt, Füsse 29 cm auseinander, Arme nach
 * hinten abgespreizt, rechts eine Faust. Beides wird beim Laden berichtigt; Figur- und Bewegungsdateien bleiben, wie sie sind. Vergleichsmaße: Körperabschnitte nach de Leva (1996),
 * auf 1,79 m und 1,73 m gerechnet. Vorgabe seit 26.12.2026 (Freigabe Flo), `?koerper=0` zeigt den alten Stand.
 */
import * as THREE from 'three';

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

type Umbau = { neu: Bindung; strecke: Map<string, { achse: THREE.Vector3 | null; mal: number }> };
/** Neue Ruhelage: gleiche Drehungen, andere Orte. `strecke` sagt, wie sich die Ecken eines Knochens um sein Gelenk dehnen, entlang der Achse oder (`null`) rundum. */
export function neueBindung(alt: Bindung, art: Koerperart): Umbau {
  const M = MASSE[art], neu: Bindung = new Map(), strecke: Umbau['strecke'] = new Map();
  const ort = (n: string) => alt.get(n)!.ort, setze = (n: string, nach: string, laenge: number) => { const a = ort(nach).clone().sub(ort(n)), l = a.length(); strecke.set(n, { achse: a.normalize(), mal: laenge / l }); };
  for (const s of ['l', 'r']) {
    if (!['clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'thigh_'].every(n => alt.has(n + s))) return { neu: alt, strecke };
    // Das Schlüsselbein wird so weit gekürzt, dass die Schulter seitlich auf ihrem Mass liegt.
    const k = ort('clavicle_' + s), o = ort('upperarm_' + s), mal = (M.schultern / 2 - Math.abs(k.x)) / (Math.abs(o.x) - Math.abs(k.x));
    strecke.set('clavicle_' + s, { achse: o.clone().sub(k).normalize(), mal });
    setze('upperarm_' + s, 'lowerarm_' + s, M.oberarm); setze('lowerarm_' + s, 'hand_' + s, M.unterarm);
    for (const n of alt.keys()) if (n === 'hand_' + s || new RegExp(`^(index|middle|ring|pinky|thumb)_.*_${s}$`).test(n)) strecke.set(n, { achse: null, mal: M.hand });
  }
  for (const [n, l] of alt) {
    const p = new THREE.Vector3();
    if (!l.eltern) p.copy(l.ort);
    else { p.copy(l.ort).sub(ort(l.eltern)); dehne(p, strecke.get(l.eltern)); p.add(neu.get(l.eltern)!.ort); if (/^thigh_/.test(n)) p.x = Math.sign(l.ort.x) * M.hueften / 2; }
    neu.set(n, { ort: p, dreh: l.dreh, eltern: l.eltern });
  }
  return { neu, strecke };
}
function dehne(v: THREE.Vector3, d?: { achse: THREE.Vector3 | null; mal: number }): THREE.Vector3 { return !d ? v : d.achse ? v.addScaledVector(d.achse, (d.mal - 1) * v.dot(d.achse)) : v.multiplyScalar(d.mal); }

/** Bindungen mit neuen Maßen. Ein Klon teilt sie mit seiner Vorlage, daran wird ein schon umgebautes Skelett erkannt. */
const umgebaut = new WeakSet<THREE.Matrix4>(), gezogen = new WeakSet<THREE.BufferGeometry>();

/** Setzt die Gelenke aller Skelette unter `figur` auf menschliche Maße und zieht Haut und Kleid mit. Mehrfach aufgerufen geschieht nichts. */
export function menschlicheMasse(figur: THREE.Object3D, art: Koerperart): void {
  const neu = new Map<THREE.Skeleton, { sk: THREE.Skeleton; alt: Bindung; um: Umbau } | null>();
  figur.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    let e = neu.get(m.skeleton);
    if (e === undefined) {
      const { bones, boneInverses } = m.skeleton, alt = leseBindung(m.skeleton), um = neueBindung(alt, art); e = null;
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
    zieheMit(m, e.alt, e.um); m.skeleton = e.sk;
  });
}

const weich = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * Jede Ecke folgt ihren Knochen in die neue Ruhelage, gewichtet wie in der Bewegung. Nur an der Hüfte zählt der Ort und nicht das Gewicht: Jacke und Hose
 * hängen dort verschieden an Becken und Schenkel und rückten sonst verschieden weit, die Hose stach durch.
 */
function zieheMit(m: THREE.SkinnedMesh, alt: Bindung, { neu, strecke }: Umbau): void {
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
    v.addScaledVector(s, 1 / (summe || 1)).applyMatrix4(zurueck).toArray(aus, 3 * i);
  }
  if (!bewegt) return;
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

type Haltung = { q: Map<string, THREE.Quaternion>; becken: THREE.Vector3 };
const grad = Math.PI / 180, um = (a: THREE.Vector3, g: number) => new THREE.Quaternion().setFromAxisAngle(a, g * grad);
const hin = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());

/** Clips, in denen die Figur steht und geht wie ein Mensch; alle anderen gehen unverändert durch. `b` = Ruhelage mit den neuen Maßen. */
export function baueHaltung(clips: readonly THREE.AnimationClip[], b: Bindung, art: Koerperart): THREE.AnimationClip[] {
  const lokal = (n: string) => { const l = b.get(n)!, e = l.eltern ? b.get(l.eltern)! : null; return e ? e.dreh.clone().invert().multiply(l.dreh) : l.dreh.clone(); };
  const ruhe = new Map([...b.keys()].map(n => [n, lokal(n)])), finger = [...b.keys()].filter(n => /^(index|middle|ring|pinky|thumb)_.*_l$/.test(n));
  const welt = (h: Haltung, n: string): THREE.Quaternion => { const l = b.get(n)!; return l.eltern ? welt(h, l.eltern).multiply(h.q.get(n)!) : h.q.get(n)!.clone(); };
  const setzeWelt = (h: Haltung, n: string, q: THREE.Quaternion) => { const e = b.get(n)!.eltern; h.q.set(n, (e ? welt(h, e).invert() : new THREE.Quaternion()).multiply(q)); };
  const wurzel = b.get(b.get('pelvis')!.eltern ?? 'pelvis')!, wurzelWelt = new THREE.Matrix4().compose(wurzel.ort, wurzel.dreh, new THREE.Vector3(1, 1, 1)), wurzelInvers = wurzelWelt.clone().invert();
  const ort = (h: Haltung, n: string): THREE.Vector3 => { const l = b.get(n)!; if (n === 'pelvis' || !l.eltern) return h.becken.clone(); const e = b.get(l.eltern)!; return l.ort.clone().sub(e.ort).applyQuaternion(welt(h, l.eltern).multiply(e.dreh.clone().invert())).add(ort(h, l.eltern)); };
  /** Finger der linken Hand gespiegelt auf die rechte: Die Drehung gegen die Ruhelage wird an der Körpermitte gespiegelt. */
  const spiegleFinger = (h: Haltung) => { for (const n of finger) { const r = n.replace(/_l$/, '_r'); if (!b.has(r)) continue; const pl = b.get(b.get(n)!.eltern!)!.dreh, pr = b.get(b.get(r)!.eltern!)!.dreh, d = pl.clone().multiply(h.q.get(n)!).multiply(ruhe.get(n)!.clone().invert()).multiply(pl.clone().invert()); d.set(d.x, -d.y, -d.z, d.w); h.q.set(r, pr.clone().invert().multiply(d).multiply(pr).multiply(ruhe.get(r)!)); } };
  const richtung = (von: string, nach: string) => b.get(nach)!.ort.clone().sub(b.get(von)!.ort);
  const stelleBeine = (h: Haltung, wiege: THREE.Vector3) => {
    const a = richtung('thigh_l', 'calf_l').length(), u = richtung('calf_l', 'foot_l').length(), hoch = b.get('foot_l')!.ort.y, seite = Math.sign(b.get('thigh_l')!.ort.x), S = STAND;
    const lang = Math.sqrt(a * a + u * u + 2 * a * u * Math.cos(S.knie * grad)), knoechel = S.knoechel[art] / 2;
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
    const S = STAND; for (const s of ['l', 'r'] as const) {
      const v = Math.sign(b.get('upperarm_' + s)!.ort.x), ab = (S.armAb[art] + atem) * grad, ober = new THREE.Vector3(v * Math.sin(ab), -Math.cos(ab), -Math.sin(S.armVor * grad)).normalize();
      h.q.get('clavicle_' + s)!.slerp(ruhe.get('clavicle_' + s)!, .7);
      const unter = ober.clone().applyQuaternion(um(X, S.ellbogen)).applyQuaternion(um(Z, -v * S.einwaerts));
      const oq = hin(richtung('upperarm_' + s, 'lowerarm_' + s), ober), uq = hin(richtung('lowerarm_' + s, 'hand_' + s), unter), innen = (r: THREE.Vector3, g: number) => new THREE.Quaternion().setFromAxisAngle(r.clone().normalize(), v * g * grad);
      setzeWelt(h, 'upperarm_' + s, innen(ober, S.drall * .35).multiply(oq).multiply(b.get('upperarm_' + s)!.dreh));
      setzeWelt(h, 'lowerarm_' + s, innen(unter, S.drall * .5).multiply(uq).multiply(b.get('lowerarm_' + s)!.dreh));
      setzeWelt(h, 'hand_' + s, innen(unter, S.drall).multiply(uq).multiply(b.get('hand_' + s)!.dreh));
    }
  };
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
  return clips.map(c => {
    const steht = c.name === 'Idle' || c.name === 'Idle_Ruhig'; if (!steht && !FREIE_HAND.includes(c.name)) return c;
    const spuren = new Map(c.tracks.map(t => [t.name, t])), leser = new Map<string, THREE.Interpolant>(), neu = c.clone();
    const lies = (n: string, t: number): THREE.Quaternion => { const sp = spuren.get(n + '.quaternion'); if (!sp) return ruhe.get(n)!.clone(); let l = leser.get(n); if (!l) leser.set(n, l = new THREE.QuaternionLinearInterpolant(sp.times, sp.values, 4, new Float32Array(4))); return new THREE.Quaternion().fromArray(l.evaluate(t) as unknown as number[]).normalize(); };
    const beckenspur = spuren.get('pelvis.position'), bl = beckenspur && new THREE.LinearInterpolant(beckenspur.times, beckenspur.values, 3, new Float32Array(3)), beckenBei = (t: number) => bl ? new THREE.Vector3().fromArray(bl.evaluate(t) as unknown as number[]).applyMatrix4(wurzelWelt) : b.get('pelvis')!.ort.clone();
    const zahl = Math.max(2, Math.round(c.duration * (steht ? 15 : 30)) + 1), geht = GEHT.includes(c.name), zeiten = Float32Array.from({ length: zahl }, (_, i) => i / (zahl - 1) * c.duration), mitte = new THREE.Vector3(); for (const t of zeiten) mitte.addScaledVector(beckenBei(t), 1 / zahl);
    const werte = new Map([...b.keys()].map(n => [n, new Float32Array(4 * zahl)])), becken = new Float32Array(3 * zahl), vor = new Map<string, THREE.Quaternion>();
    const hs = [...zeiten].map(t => {
      const h: Haltung = { q: new Map([...b].map(([n, l]) => [n, l.eltern ? lies(n, t) : l.dreh.clone() /* Über der Wurzel sitzt noch ein gedrehter Halter: Sie zählt mit ihrer Ruhelage und behält ihre Spur. */])), becken: beckenBei(t) };
      if (steht) {
        const wiege = h.becken.clone().sub(mitte).multiplyScalar(.6), q = welt(h, 'pelvis'), soll = b.get('pelvis')!.dreh; setzeWelt(h, 'pelvis', q.slerp(soll, .85)); stelleBeine(h, wiege);
        h.q.set('spine_01', um(Z, -Math.sign(b.get('thigh_l')!.ort.x) * STAND.becken * 1.3).multiply(new THREE.Quaternion())); setzeWelt(h, 'spine_01', h.q.get('spine_01')!.clone().multiply(welt(h, 'pelvis')).multiply(lies('spine_01', t)));
        if (c.name === 'Idle') { stelleArme(h, STAND.atem * Math.sin(2 * Math.PI * t / c.duration)); spiegleFinger(h); }
      } else {
        for (const s of ['l', 'r'] as const) if (GANG_ARM[c.name]) setzeWelt(h, 'upperarm_' + s, um(Z, -Math.sign(b.get('upperarm_' + s)!.ort.x) * GANG_ARM[c.name]!).multiply(welt(h, 'upperarm_' + s)));
        if (HAND_GERADE(c.name)) for (const s of ['l', 'r']) h.q.set('hand_' + s, ruhe.get('hand_' + s)!.clone());
        spiegleFinger(h);
      }
      return h;
    });
    if (geht) richteGang(hs);
    hs.forEach((h, i) => {
      h.becken.applyMatrix4(wurzelInvers).toArray(becken, 3 * i);
      for (const [n, q] of h.q) { const v = vor.get(n); if (v && v.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); vor.set(n, q); q.toArray(werte.get(n)!, 4 * i); }
    });
    const eigen = steht ? [...b].filter(([n, l]) => l.eltern && spuren.has(n + '.quaternion')).map(([n]) => n) : [...finger.map(n => n.replace(/_l$/, '_r')), 'upperarm_l', 'upperarm_r', ...(HAND_GERADE(c.name) ? ['hand_l', 'hand_r'] : []), ...(geht ? ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] : [])].filter(n => b.has(n));
    const ersetzt = new Set([...eigen.map(n => n + '.quaternion'), ...(steht || geht ? ['pelvis.position'] : [])]);
    neu.tracks = [...c.tracks.filter(t => !ersetzt.has(t.name)), ...eigen.map(n => new THREE.QuaternionKeyframeTrack(n + '.quaternion', zeiten as unknown as number[], werte.get(n)! as unknown as number[])), ...(steht || geht ? [new THREE.VectorKeyframeTrack('pelvis.position', zeiten as unknown as number[], becken as unknown as number[])] : [])];
    return neu;
  });
}

const fertig = new WeakMap<readonly THREE.AnimationClip[], Map<Koerperart, THREE.AnimationClip[]>>();
/** Die Clips für eine Figur dieser Körperart; ohne Schalter die Vorlage selbst. `figur` liefert die Ruhelage, umgebaut oder nicht. */
export function haltungFuer(clips: THREE.AnimationClip[], figur: THREE.Object3D, art: Koerperart, an = KOERPER_AN): THREE.AnimationClip[] {
  if (!an) return clips;
  let je = fertig.get(clips); if (!je) fertig.set(clips, je = new Map()); const da = je.get(art); if (da) return da;
  let sk: THREE.Skeleton | undefined; figur.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton.bones.some(b => b.name === 'thigh_l') && m.skeleton.bones.some(b => b.name === 'hand_l')) sk ??= m.skeleton; });
  if (!sk) return clips;
  const alt = leseBindung(sk), b = sk.boneInverses.some(i => umgebaut.has(i)) ? alt : neueBindung(alt, art).neu, neu = b.get('pelvis')?.eltern ? baueHaltung(clips, b, art) : clips;
  je.set(art, neu); return neu;
}
