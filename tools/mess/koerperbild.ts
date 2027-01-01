/** D1769 · Proportionen einer Figur gegen ihr Zielbild.
 * node --import tsx tools/mess/koerperbild.ts [wirt …] [--fern] [--alt] [--bild <ordner>] [--modell <datei.glb>]
 * Stellt das ausgelieferte Modell in die Haltung des Bilds, löst die Kamera, liest dieselben Punkte ab und legt den Umriss darüber. */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { leseBindung } from '../../src/spieler/koerpermass.js';
import { ladeHeld, ladeStand } from './standmasse.js';

export type Paar = readonly [number, number];
/** Bildpunkte je Merkmal. Paare: erst Bild links, dann Bild rechts. `x`/`y` = nur diese Richtung ist im Bild ablesbar. */
export interface Vorlage {
  datei: string; groesse: Paar;
  /** Brennweite in Bildpunkten. Die Bildmitte liegt auf der waagrechten optischen Achse. */
  brennweite: number;
  /** Fusspunkte, Handgelenke und Ellbogen geben die Haltung vor. */
  punkte: Record<string, { bei: readonly Paar[]; achse?: 'x' | 'y'; ungenau?: number; grenze?: number }>;
}
/** Porträt: Kopf und Schultern aus der Nähe. `abstand` in m aus dem Verhältnis von Kopfhöhe zu Ohrbreite gegen das Ganzbild, `kopf` und `leib` = Drehung nach Bild rechts in Grad. */
export interface Portraet { datei: string; groesse: Paar; abstand: number; kopf?: number; leib?: number; punkte: Record<string, { bei: readonly Paar[]; achse?: 'x' | 'y'; ungenau?: number; /** Engere Grenze als `GRENZE`, für Maße am Gesicht. */ grenze?: number }> }
export interface Haltungsbild { datei: string; groesse: Paar; platte: { hinten: number; vorn: number }; scheitel: number; ohrbreite: number; links: number; gelenke: Record<string, Paar>; gesicht: Record<'nase' | 'kinn' | 'mund' | 'ohr_r' | 'ohr_l', Paar> }
export const VORLAGEN = JSON.parse(readFileSync(new URL('./koerperbild.json', import.meta.url), 'utf8')) as Record<string, { id: string; kopfmass?: { faktor: number; grund: string; ansatz: Record<'vorn' | 'portraet' | 'profil', Paar> }; offen?: Partial<Record<'nah' | 'fern', Partial<Record<'vorn' | 'portraet' | 'profil', number>>>>; vorn?: Vorlage; portraet?: Portraet; profil?: Portraet; /** D1844: Gelenke und Gesichtspunkte in einer freien Haltung, siehe `haltungsbild.ts`. */ haltung?: Haltungsbild }>;
// D1844: Nur die Messpunkte des Kopfes ändern ihren Maßstab. Die Schulterlinie und die Brennweite des Ganzbilds bleiben.
for (const v of Object.values(VORLAGEN)) {
  if (!v.kopfmass) continue;
  const { faktor, ansatz } = v.kopfmass;
  for (const art of ['vorn', 'portraet', 'profil'] as const) {
    const [x, y] = ansatz[art];
    for (const [name, punkt] of Object.entries(v[art]?.punkte ?? {})) {
      if (/^(scheitel|ohr|kinn|hals|kiefer|nase|hinterkopf)$/.test(name))
        punkt.bei = punkt.bei.map(([u, w]): Paar => [x + faktor * (u - x), y + faktor * (w - y)]);
    }
  }
}
export const GRENZE = .015;

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = v(0, 1, 0);
/** Bild links ist die rechte Seite der Figur (x > 0), sie blickt nach −Z in die Kamera. */
const SEITEN = ['r', 'l'] as const;

export interface Netz { P: Float32Array; I: ArrayLike<number>; teil: Uint8Array; name: string }
const RUMPF = 1, ARM = 2, BEIN = 3, KOPF = 4, HAND = 5;
const teilVon = (n: string) => /^(hand|index|middle|ring|pinky|thumb)/.test(n) ? HAND : /^(upperarm|lowerarm|unterarm|aermel|beuge_ell)/.test(n) ? ARM
  : /^(thigh|calf|foot|ball|beuge)/.test(n) ? BEIN : /^(Head|neck)/.test(n) ? KOPF : RUMPF;

type Haltung = { arm: [number, number]; ell: [number, number]; bein: [number, number] };
/** Aufrechter, gerader Stand mit den Armen und Beinen des Bilds. Schultern, Hals und Kopf bleiben, wie der Ruhestand des Spiels sie hält. */
function stelle(scene: T.Object3D, bind: ReturnType<typeof leseBindung>, h: Haltung) {
  const k = (n: string) => scene.getObjectByName(n)!, ort = (n: string) => k(n).getWorldPosition(v());
  const drehe = (n: string, q: T.Quaternion) => { const o = k(n); o.quaternion.copy(o.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)); o.updateMatrixWorld(true); };
  const richte = (n: string, bis: string, r: T.Vector3) => drehe(n, new T.Quaternion().setFromUnitVectors(ort(bis).sub(ort(n)).normalize(), r.normalize()).multiply(k(n).getWorldQuaternion(new T.Quaternion())));
  SEITEN.forEach((s, i) => {
    const a = Math.sign(bind.get('thigh_' + s)!.ort.x), sin = Math.sin(h.bein[i]) * a, cos = -Math.cos(h.bein[i]);
    richte('thigh_' + s, 'calf_' + s, v(sin, cos, -.03)); richte('calf_' + s, 'foot_' + s, v(sin, cos, .05));
    drehe('foot_' + s, new T.Quaternion().setFromAxisAngle(Y, -a * .30).multiply(bind.get('foot_' + s)!.dreh));
    const ab = a * h.arm[i], unten = a * h.ell[i];
    richte('upperarm_' + s, 'lowerarm_' + s, v(Math.sin(ab), -Math.cos(ab), -.05)); richte('lowerarm_' + s, 'hand_' + s, v(Math.sin(unten), -Math.cos(unten), -.28));
  });
  scene.updateMatrixWorld(true);
  return ort;
}

export interface Figur { netze(): Netz[]; ort(n: string): T.Vector3; stelle(h: Haltung): void; scene: T.Object3D }
export async function ladeFigur(id: string, schneider: boolean, fern = false, aendere?: (scene: T.Object3D) => void, datei?: string): Promise<Figur> {
  const { scene, clips } = await (id.startsWith('dorf-') ? ladeStand(id, schneider, fern, datei) : ladeHeld(id as 'm' | 'w', fern, datei));
  return figur(scene, clips, aendere);
}
export function figur(scene: T.Object3D, clips: T.AnimationClip[], aendere?: (scene: T.Object3D) => void): Figur {
  let sk: T.Skeleton | undefined;
  scene.traverse(o => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton.bones.some(b => b.name === 'hand_l')) sk ??= m.skeleton; });
  const bind = leseBindung(sk!), mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clips.find(c => c.name === 'Idle')!).play(); mixer.setTime(0); aendere?.(scene); scene.updateMatrixWorld(true);
  // Der Ruhestand ruht auf einem Bein und schwingt in der Wirbelsäule. Fürs Bild steht der Rumpf aufrecht, die Schultern bleiben am Schlüsselbein, wo der Clip sie hält.
  for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']) { const k = scene.getObjectByName(n)!; k.quaternion.copy(k.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(bind.get(n)!.dreh)); k.updateMatrixWorld(true); }
  scene.updateMatrixWorld(true);
  return {
    scene, ort: n => scene.getObjectByName(n)!.getWorldPosition(v()), stelle: h => void stelle(scene, bind, h),
    netze() {
      const aus: Netz[] = [], p = v();
      scene.traverse(o => {
        const m = o as T.SkinnedMesh; if (!m.isSkinnedMesh || m.name.startsWith('Schattenhuelle')) return;
        const g = m.geometry, n = g.attributes.position!.count, P = new Float32Array(3 * n), teil = new Uint8Array(n), J = g.attributes.skinIndex!, W = g.attributes.skinWeight!;
        for (let i = 0; i < n; i++) {
          m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).toArray(P, 3 * i); let best = 0;
          for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > best) { best = W.getComponent(i, k); teil[i] = teilVon(m.skeleton.bones[J.getComponent(i, k)]!.name); }
        }
        aus.push({ P, I: g.index?.array ?? Uint32Array.from({ length: n }, (_, i) => i), teil, name: m.name });
      });
      return aus;
    },
  };
}

/** Waagrechte Kamera vor der Figur: Abstand zur Körpermitte und Höhe in Metern, `quer` in Bildpunkten. */
export interface Kamera { f: number; abstand: number; hoehe: number; quer: number; b: number; h: number }
export const projiziere = (k: Kamera, x: number, y: number, z: number): [number, number, number] => { const t = k.abstand + z, m = k.f / t; return [k.quer - x * m, k.h / 2 + (k.hoehe - y) * m, t]; };

export interface Maske { b: number; h: number; teil: Uint8Array; tiefe: Float32Array }
export function male(netze: Netz[], k: Kamera): Maske {
  const teil = new Uint8Array(k.b * k.h), tiefe = new Float32Array(k.b * k.h).fill(1e9);
  for (const n of netze) {
    const Q = new Float32Array(n.P.length); for (let i = 0; i < n.P.length; i += 3) Q.set(projiziere(k, n.P[i]!, n.P[i + 1]!, n.P[i + 2]!), i);
    for (let j = 0; j < n.I.length; j += 3) {
      const a = 3 * n.I[j]!, b = 3 * n.I[j + 1]!, c = 3 * n.I[j + 2]!, ax = Q[a]!, ay = Q[a + 1]!, bx = Q[b]! - ax, by = Q[b + 1]! - ay, cx = Q[c]! - ax, cy = Q[c + 1]! - ay, f = bx * cy - by * cx; if (Math.abs(f) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - .5)), x1 = Math.min(k.b - 1, Math.floor(ax + Math.max(0, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - .5)), y1 = Math.min(k.h - 1, Math.floor(ay + Math.max(0, by, cy) - .5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + .5 - ax, V = y + .5 - ay, u = (X * cy - V * cx) / f, w = (bx * V - by * X) / f; if (u < 0 || w < 0 || u + w > 1) continue;
        const t = Q[a + 2]! + u * (Q[b + 2]! - Q[a + 2]!) + w * (Q[c + 2]! - Q[a + 2]!), o = y * k.b + x; if (t < tiefe[o]!) { tiefe[o] = t; teil[o] = n.teil[a / 3]!; }
      }
    }
  }
  return { b: k.b, h: k.h, teil, tiefe };
}

/** Äusserste belegte Spalten einer Zeile, auf Wunsch nur bestimmte Körperteile. */
export function rand(m: Maske, y: number, nur?: (t: number) => boolean): Paar | null {
  y = Math.round(y); let l = -1, r = -1; if (y < 0 || y >= m.h) return null;
  for (let x = 0; x < m.b; x++) { const t = m.teil[y * m.b + x]!; if (t && (!nur || nur(t))) { if (l < 0) l = x; r = x + 1; } }
  return l < 0 ? null : [l, r];
}
/**
 * Punkte, die am Umriss selbst liegen, für Bild und Modell nach derselben Regel: Scheitel (erste Zeile ab 30 Punkten Breite), Sohle, grösste Kopfbreite über dem Kinn, Halsansatz und
 * Schulterpunkt (die Kante wird flacher als 38°, danach zuletzt wieder steiler als 45°), Schritt (oberste Lücke zwischen den Beinen).
 */
export function umrisspunkte(m: Maske, kinn: number): Record<string, Paar[]> {
  const zeilen = Array.from({ length: m.h }, (_, y) => rand(m, y)), breit = (y: number) => zeilen[y] ? zeilen[y]![1] - zeilen[y]![0] : 0;
  let oben = 0, unten = m.h - 1; while (breit(oben) < 30) oben++; while (!breit(unten)) unten--;
  const aus: Record<string, Paar[]> = { scheitel: [[(zeilen[oben]![0] + zeilen[oben]![1]) / 2, oben]], sohle: [[0, unten + 1]] };
  let ohr = oben; for (let y = oben; y < kinn - .15 * (kinn - oben); y++) if (breit(y) > breit(ohr)) ohr = y;
  aus.ohr = [[zeilen[ohr]![0], ohr], [zeilen[ohr]![1], ohr]];
  const paare: Record<'hals' | 'schulter', Paar[]> = { hals: [], schulter: [] }, hoch = unten - oben, R = Math.round(hoch * .005);
  for (const s of [0, 1] as const) {
    const w = (y: number) => (s ? 1 : -1) * (zeilen[y]?.[s] ?? 0); let y = ohr; for (let q = ohr; q < kinn + .04 * hoch; q++) if (w(q) < w(y)) y = q;
    const steigung = (q: number) => (w(q + R) - w(q - R)) / (2 * R), ende = y + .25 * hoch;
    while (y < ende && steigung(y) < 1.28) y++; paare.hals.push([zeilen[y]![s], y]);
    // Von unten gesucht: Zwischen Kragen und Schulter wird die Kante am Kragenrand kurz steil, das ist noch nicht der Schulterpunkt (D1767).
    let q = Math.min(Math.round(y + .12 * hoch), m.h - R - 1); while (q > y && steigung(q) < 1) q--; paare.schulter.push([zeilen[q + 1]![s], q + 1]);
  }
  Object.assign(aus, paare);
  const mitte = Math.round((aus.ohr[0]![0] + aus.ohr[1]![0]) / 2); let y = Math.round(unten - .12 * hoch), x = mitte; const frei = (a: number, q: number) => !m.teil[q * m.b + a];
  if (frei(x, y)) { for (;;) { const naechste = [0, -1, 1, -2, 2, -3, 3].map(d => x + d).find(a => frei(a, y - 1)); if (naechste === undefined || y < oben + .3 * hoch) break; x = naechste; y--; } aus.schritt = [[x, y]]; }
  return aus;
}
/** Kieferrand einer Bildzeile: von der Gesichtsmitte nach aussen bis zum ersten Sprung nach hinten über 6 mm. Der Umriss zeigt ihn nicht, dahinter stehen Hals und Kragen. */
export function kieferrand(m: Maske, mitte: number, y: number, seite: -1 | 1): number {
  const o = Math.round(y) * m.b; let x = Math.round(mitte); while (x > 0 && x < m.b - 1 && m.tiefe[o + x + seite]! - m.tiefe[o + x]! < .006) x += seite; return seite > 0 ? x + 1 : x;
}
/** Netz mit dem Gesicht. Fernfassungen haben kein eigenes Kopfnetz, dort zählt das Netz mit den meisten Ecken am Kopf. */
const kopfnetz = (netze: Netz[]) => netze.find(q => /^Kopf/.test(q.name)) ?? netze.map(n => ({ n, z: n.teil.reduce((s, t) => s + Number(t === KOPF), 0) })).sort((a, b) => b.z - a.z)[0]!.n;
/** Kinnspitze: tiefster Hautpunkt des Kiefers auf der Mittellinie. Von der vordersten Stelle unter dem Mund bis das Profil 12 mm zurückspringt. */
function kinnpunkt(netze: Netz[], kopf: T.Vector3): T.Vector3 {
  const n = kopfnetz(netze), tab = new Map<number, number>(), x0 = kopf.x;
  // Schnitt der Fläche mit der Mittelebene. Ecken allein reichen nicht, die Fernfassung hat dort zu wenige.
  const P = n.P, I = n.I, setze = (y: number, z: number) => { const k = Math.round(y / .003); tab.set(k, Math.min(tab.get(k) ?? 9, z)); };
  for (let j = 0; j < I.length; j += 3) {
    const s: [number, number][] = [];
    for (const [u, w] of [[0, 1], [1, 2], [2, 0]] as const) { const a = 3 * I[j + u]!, b = 3 * I[j + w]!, da = P[a]! - x0, db = P[b]! - x0; if (da * db < 0) { const t = da / (da - db); s.push([P[a + 1]! + t * (P[b + 1]! - P[a + 1]!), P[a + 2]! + t * (P[b + 2]! - P[a + 2]!)]); } }
    if (s.length === 2) { const q = Math.max(1, Math.ceil(Math.abs(s[0]![0] - s[1]![0]) / .002)); for (let i = 0; i <= q; i++) setze(s[0]![0] + (s[1]![0] - s[0]![0]) * i / q, s[0]![1] + (s[1]![1] - s[0]![1]) * i / q); }
  }
  const y0 = Math.round(kopf.y / .003); let best = y0; for (let y = y0 + 6; y > y0 - 34; y--) if ((tab.get(y) ?? 9) < (tab.get(best) ?? 9) - .0005) best = y;
  let y = best; const vorn = tab.get(best)!; while (y > y0 - 60 && (tab.get(y - 1) ?? tab.get(y - 2) ?? vorn) < vorn + .012) y--;
  return v(x0, y * .003, tab.get(y) ?? vorn);
}

export interface Messung { /** Gestelltes Netz unter der Kamera, nur beim Porträt. */ netze?: Netz[]; kamera: Kamera; haltung: Haltung; maske: Maske; ist: Record<string, Paar[]>; fehler: { name: string; dx: number; dy: number; anteil: number; grenze?: number }[]; schlimmste: number }
export function miss(fig: Figur, b: Vorlage, kinnFest?: number): Messung {
  const soll = (n: string) => b.punkte[n]?.bei, [B, H] = b.groesse, oben = soll('scheitel')![0]![1], unten = soll('sohle')![0]![1], hoch = unten - oben;
  const haltung: Haltung = { arm: [.15, .15], ell: [.08, .08], bein: [.08, .08] };
  let kamera: Kamera = { f: b.brennweite, abstand: b.brennweite * 1.8 / hoch, hoehe: .9, quer: B / 2, b: B, h: H }, maske!: Maske, netze!: Netz[], kinn = 0;
  const bild = (p: T.Vector3) => projiziere(kamera, p.x, p.y, p.z);
  for (let runde = 0; runde < 5; runde++) {
    // Haltung: Winkel in der Bildebene, die Gelenk für Gelenk auf den abgelesenen Punkt zeigen.
    SEITEN.forEach((s, i) => {
      const a = i ? 1 : -1, hin = (von: T.Vector3, ziel: Paar) => { const [x, y] = bild(von); return Math.atan2(a * (ziel[0] - x), ziel[1] - y); };
      const e = soll('ellbogen')?.[i], w = soll('handgelenk')?.[i], f = soll('fuss')?.[i];
      // Der Arm als Ganzes zeigt zum Handgelenk, der Knick entspricht dem im Bild.
      if (w) { const ganz = hin(fig.ort('upperarm_' + s), w), schulter = bild(fig.ort('upperarm_' + s)), knick = e ? Math.atan2(a * (e[0] - schulter[0]), e[1] - schulter[1]) - Math.atan2(a * (w[0] - e[0]), w[1] - e[1]) : 0; haltung.arm[i] = ganz + knick * .48; haltung.ell[i] = ganz - knick * .52; }
      if (f) haltung.bein[i] = hin(fig.ort('thigh_' + s), f);
    });
    fig.stelle(haltung); netze = fig.netze(); const kp = kinnpunkt(netze, fig.ort('Head'));
    for (let r = 0; r < 6; r++) {
      maske = male(netze, kamera); kinn = bild(kp)[1]; const u = umrisspunkte(maske, kinn), o = u.scheitel![0]![1], q = u.sohle![0]![1], m = kamera.abstand / kamera.f;
      const falsch = [o - oben, q - unten]; kamera = { ...kamera };
      if (Math.abs(falsch[0]!) + Math.abs(falsch[1]!) < 1.01 && r) break;
      kamera.abstand *= (q - o) / hoch; kamera.hoehe -= m * ((q - H / 2) * hoch / (q - o) + H / 2 - unten);
      const paare = ['ohr', 'hals', 'schulter'].filter(n => soll(n)); kamera.quer += paare.reduce((z, n) => z + (soll(n)![0]![0] + soll(n)![1]![0] - u[n]![0]![0] - u[n]![1]![0]) / 2, 0) / paare.length;
    }
    if (runde === 4) {
      const u = umrisspunkte(maske, kinn), ist: Record<string, Paar[]> = { ...u, saum: u.schritt!, kinn: [[bild(kp)[0], kinnFest ?? kinn]] }, g = (n: string) => SEITEN.map(s => bild(fig.ort(n + '_' + s)).slice(0, 2) as unknown as Paar);
      ist.ellbogen = g('lowerarm'); ist.handgelenk = g('hand'); ist.knie = g('calf'); ist.huefte = g('thigh'); ist.fuss = g('foot');
      for (const [n, nur] of [['oberarm', undefined], ['achsel', (t: number) => t === RUMPF], ['taille', (t: number) => t === RUMPF || t === BEIN], ['becken', (t: number) => t === BEIN || t === RUMPF], ['wade', undefined]] as const) {
        const p = soll(n); if (p) ist[n] = p.map((q, i) => [rand(maske, q[1], nur as (t: number) => boolean)?.[i as 0 | 1] ?? NaN, q[1]]);
      }
      // D1844: Hand. Kuppe = unterste Zeile, Rand = äussere Kante in der abgelesenen Zeile. Vorher mass hier nichts, und die Hand des Wirts war 14 % zu kurz.
      const hand = (t: number) => t === HAND, x0 = Math.round(kamera.quer);
      if (soll('handkuppe')) ist.handkuppe = SEITEN.map((_, i) => { let tief = NaN; for (let y = 0; y < H; y++) for (let x = i ? x0 : 0; x < (i ? B : x0); x++) if (hand(maske.teil[y * B + x]!)) tief = y + 1; return [soll('handkuppe')![i]![0], tief] as const; });
      if (soll('handrand')) ist.handrand = soll('handrand')!.map((q, i) => [rand(maske, q[1], hand)?.[i as 0 | 1] ?? NaN, q[1]]);
      const fehler = Object.entries(b.punkte).filter(([n]) => n !== 'fuss' && ist[n]).map(([name, p]) => {
        const d = p.bei.map((q, i) => { const w = ist[name]![i]!; return [p.achse === 'y' ? 0 : w[0] - q[0], p.achse === 'x' ? 0 : w[1] - q[1]]; }), k = d.reduce((x, y) => Math.hypot(...x) >= Math.hypot(...y) ? x : y);
        return { name, dx: k[0]! / hoch, dy: k[1]! / hoch, anteil: Math.hypot(...k) / hoch };
      });
      return { kamera, haltung, maske, ist, fehler, schlimmste: Math.max(...fehler.map(e => e.anteil)) };
    }
  }
  throw Error('unerreichbar');
}

/**
 * Kopf und Schultern gegen ein Porträt. Scheitel und Kinn lösen Brennweite und Höhe der Kamera, das Ohr die Lage quer; Kopf und Leib drehen sich im Profil getrennt um den Hals.
 * Gemessen werden die Schulterlinie (oberster Punkt in der Bildspalte), Ohr, Nasenspitze und Hinterkopf.
 */
export function missPortraet(fig: Figur, b: Portraet): Messung {
  const haltung: Haltung = { arm: [.16, .16], ell: [.06, .06], bein: [.08, .08] }, [B, H] = b.groesse, kopf = fig.scene.getObjectByName('Head')!, hals = fig.scene.getObjectByName('neck_01')!;
  fig.stelle(haltung); const ruhe = fig.netze(), nr = ruhe.indexOf(kopfnetz(ruhe)), P = ruhe[nr]!.P, vorher = [hals, kopf].map(o => o.quaternion.clone()), ko = fig.ort('Head'), kinn = kinnpunkt(ruhe, ko);
  const such = (wert: (x: number, y: number, z: number) => number) => { let best = 0, w = -Infinity; for (let i = 0; i < P.length; i += 3) { const q = wert(P[i]!, P[i + 1]!, P[i + 2]!); if (q > w) { w = q; best = i / 3; } } return best; };
  const amKopf = (y: number) => y > ko.y, nase = such((x, y, z) => amKopf(y) && Math.abs(x - ko.x) < .02 ? -z : -9), ohr = [such((x, y) => amKopf(y) ? x : -9), such((x, y) => amKopf(y) ? -x : -9)], ki = such((x, y, z) => -Math.hypot(x - kinn.x, y - kinn.y, z - kinn.z));
  let scheitelY = 0, sohleY = 9; for (const n of ruhe) for (let i = 1; i < n.P.length; i += 3) { scheitelY = Math.max(scheitelY, n.P[i]!); sohleY = Math.min(sohleY, n.P[i]!); }
  const um = (o: T.Object3D, g: number) => { const q = new T.Quaternion().setFromAxisAngle(Y, g * Math.PI / 180).multiply(o.getWorldQuaternion(new T.Quaternion())); o.quaternion.copy(o.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)); o.updateMatrixWorld(true); };
  const leib = b.leib ?? 0, dreh = (b.kopf ?? 0) - leib; um(hals, dreh * .4); um(kopf, dreh * .6);
  // Die ganze Figur dreht um die senkrechte Achse durch den Hals.
  const roh = fig.netze(), m0 = fig.ort('neck_01'), c = Math.cos(leib * Math.PI / 180), s = Math.sin(leib * Math.PI / 180), netze = roh.map(n => { const Q = new Float32Array(n.P); for (let i = 0; i < Q.length; i += 3) { const x = Q[i]! - m0.x, z = Q[i + 2]! - m0.z; Q[i] = m0.x + x * c + z * s; Q[i + 2] = m0.z - x * s + z * c; } return { ...n, P: Q }; }); hals.quaternion.copy(vorher[0]!); kopf.quaternion.copy(vorher[1]!); fig.scene.updateMatrixWorld(true);
  const Q = netze[nr]!.P, ecke = (i: number) => projiziere(kamera, Q[3 * i]!, Q[3 * i + 1]!, Q[3 * i + 2]!).slice(0, 2) as unknown as Paar, soll = (n: string) => b.punkte[n]?.bei, oben = soll('scheitel')![0]![1], unten = soll('kinn')![0]![1];
  let kamera: Kamera = { f: 2400, abstand: b.abstand - m0.z, hoehe: ko.y, quer: B / 2, b: B, h: H }, maske!: Maske;
  for (let r = 0; r < 14; r++) {
    maske = male(netze, kamera); let o = 0; while (o < H && !((rand(maske, o)?.[1] ?? 0) - (rand(maske, o)?.[0] ?? 0) >= 100)) o++; const k = ecke(ki)[1]; if (Math.abs(o - oben) + Math.abs(k - unten) < 1.2 && r > 2) break;
    const m = (unten - oben) / (k - o), alt = kamera.abstand / kamera.f; kamera = { ...kamera, f: kamera.f * m }; kamera.hoehe += alt * ((H / 2 - k) - (H / 2 - unten) / m);
    const g = soll('ohr')!; kamera.quer += g.length > 1 ? (g[0]![0] + g[1]![0] - ecke(ohr[0]!)[0] - ecke(ohr[1]!)[0]) / 2 : g[0]![0] - ecke(ohr[0]!)[0];
  }
  const spalte = (x: number) => { for (let y = 0; y < H; y++) if (maske.teil[y * B + Math.min(B - 1, Math.max(0, Math.round(x)))]) return y; return H; }, kopfzeilen = Array.from({ length: Math.round((unten - oben) * .55) }, (_, i) => rand(maske, oben + 20 + i)?.[0] ?? B);
  const ist: Record<string, Paar[]> = { scheitel: [[B / 2, oben]], kinn: [ecke(ki)], ohr: ohr.map(ecke), nase: [ecke(nase)], hinterkopf: [[Math.min(...kopfzeilen), (oben + unten) / 2]], schulterlinie: (soll('schulterlinie') ?? []).map(q => [q[0], spalte(q[0])]), kiefer: (soll('kiefer') ?? []).map(q => [kieferrand(maske, ecke(ki)[0], q[1], q[0] < ecke(ki)[0] ? -1 : 1), q[1]]) };
  const hoch = (scheitelY - sohleY) * kamera.f / kamera.abstand, fehler: Messung['fehler'] = Object.entries(b.punkte).filter(([n]) => ist[n]).map(([name, p]) => {
    const d = p.bei.map((q, i) => { const w = ist[name]![i]!; return [p.achse === 'y' ? 0 : w[0] - q[0], p.achse === 'x' ? 0 : w[1] - q[1]]; }), k = d.reduce((x, y) => Math.hypot(...x) >= Math.hypot(...y) ? x : y);
    return { name, dx: k[0]! / hoch, dy: k[1]! / hoch, anteil: Math.hypot(...k) / hoch };
  });
  for (const e of fehler) e.grenze = b.punkte[e.name]!.grenze ?? GRENZE;
  return { netze, kamera, haltung, maske, ist, fehler, schlimmste: Math.max(...fehler.map(e => e.anteil)) };
}

/** Zielbild mit dem Umriss des Modells (gelb), den Sollpunkten (rot) und den Punkten des Modells (blau). */
export async function lege(b: Vorlage | Portraet, m: Messung, ziel: string, titel = '', gross = 1): Promise<void> {
  const { default: sharp } = await import('sharp'), [B, H] = b.groesse, px = await sharp(b.datei).removeAlpha().raw().toBuffer(), t = m.maske.teil;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < B - 1; x++) { const o = y * B + x, a = t[o]!; const n = [o - 1, o + 1, o - B, o + B].map(i => t[i]!); if (a && n.some(e => !e)) px.set([255, 220, 0], 3 * o); else if (a === ARM && n.some(e => e === RUMPF || e === BEIN)) px.set([255, 140, 0], 3 * o); }
  const kreis = (p: Paar, f: string, r: number) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="none" stroke="${f}" stroke-width="1.6"/>`;
  const zeichen = Object.entries(b.punkte).filter(([n]) => m.ist[n] && n !== 'fuss').flatMap(([n, p]) => p.bei.flatMap((q, i) => { const w = m.ist[n]![i]!, s: Paar = [p.achse === 'y' ? w[0] : q[0], p.achse === 'x' ? w[1] : q[1]]; return [`<line x1="${s[0]}" y1="${s[1]}" x2="${w[0]}" y2="${w[1]}" stroke="#fff" stroke-width="1.2"/>`, kreis(s, '#ff3030', 4), kreis(w, '#30b0ff', 3)]; })).join('');
  await sharp(px, { raw: { width: B, height: H, channels: 3 } }).composite([{ input: Buffer.from(`<svg width="${B}" height="${H}">${zeichen}<text x="10" y="24" font-size="20" font-family="Helvetica" fill="#fff">${titel}</text></svg>`) }]).png().toBuffer().then(p => sharp(p).resize(Math.round(B * gross)).jpeg({ quality: 92 }).toFile(ziel));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wert = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; }, ordner = wert('--bild');
  const namen = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !['--bild', '--modell', '--stellung'].includes(l[i - 1]!)), fern = process.argv.includes('--fern');
  for (const n of namen.length ? namen : Object.keys(VORLAGEN)) {
    const { id, ...bilder } = VORLAGEN[n]!;
    for (const art of ['vorn', 'portraet', 'profil'] as const) {
      const b = bilder[art]; if (!b) continue;
      const fig = await ladeFigur(id, !process.argv.includes('--alt'), fern, undefined, wert('--modell')), m = art === 'vorn' ? miss(fig, b as Vorlage) : missPortraet(fig, b as Portraet);
      console.log(n, art, 'schlimmste Abweichung', (100 * m.schlimmste).toFixed(2), '% der Körpergrösse, Kamera', Object.entries(m.kamera).map(([k, w]) => k + ' ' + w.toFixed(2)).join(', '));
      console.table(Object.fromEntries(m.fehler.map(f => [f.name, { 'quer %': +(100 * f.dx).toFixed(2), 'hoch %': +(100 * f.dy).toFixed(2), 'gesamt %': +(100 * f.anteil).toFixed(2), ok: f.anteil <= (f.grenze ?? GRENZE) }])));
      const ohne = Object.keys(b.punkte).filter(q => !m.ist[q]); if (ohne.length) console.log('abgelesen, am Modell noch ohne Messung:', ohne.join(', '));
      // Haltung und Kamera für `ZIEL=<datei>` in heldbild.mjs: Spielbild und Zielbild in derselben Ansicht.
      if (art === 'vorn' && wert('--stellung')) { const knochen: Record<string, number[]> = {}; fig.stelle(m.haltung); fig.scene.traverse(o => { if ((o as T.Bone).isBone) knochen[o.name] = [...o.quaternion.toArray(), ...o.position.toArray()]; }); writeFileSync(wert('--stellung')!, JSON.stringify({ kamera: m.kamera, knochen })); }
      if (ordner) await lege(b, m, `${ordner}/${n}-${art}${fern ? '-fern' : ''}.jpg`, `${n}: Zielbild, gelb Umriss Spielmodell`);
    }
  }
}
