/** D1769 · Proportionen einer Figur gegen ihr Zielbild.
 * node --import tsx tools/mess/koerperbild.ts [wirt …] [--fern] [--alt] [--bild <ordner>] [--modell <datei.glb>]
 * Stellt das ausgelieferte Modell in die Haltung des Bilds, löst die Kamera, liest dieselben Punkte ab und legt den Umriss darüber. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

export interface Netz {
  P: Float32Array; I: ArrayLike<number>; teil: Uint8Array; name: string; farbe?: Uint8Array;
  /** Optionaler GLB-Stoff an den baryzentrischen Koordinaten. Falsch verwirft transparente Haarkarten. */
  muster?: (rgb: Uint8Array, ziel: number, a: number, b: number, c: number, u: number, w: number) => boolean;
}

/** D1836 · Rand eines Kleidungsstücks in der maßstäblichen Ansicht. Die dritte
 * Koordinate der Projektion trennt die sichtbare Hälfte (≥ 0) von der Gegenseite.
 * Schneide an der Trennebene und an jeder Bildspalte, damit die Dichte des
 * gepackten Netzes die Lage des Saums nicht bestimmt. */
export function stoffrand(n: Netz, gehoert: (i: number) => boolean, bild: (x: number, y: number, z: number) => [number, number, number]) {
  const ecken: Paar[] = [], oben = new Map<number, number>(), unten = new Map<number, number>();
  const punkte = Array.from(n.teil, (_, i) => gehoert(i) ? bild(n.P[3 * i], n.P[3 * i + 1], n.P[3 * i + 2]) : null);
  for (let j = 0; j < n.I.length; j += 3) {
    for (let k = 0; k < 3; k++) {
      const a = punkte[n.I[j + k]], b = punkte[n.I[j + (k + 1) % 3]];
      if (!a || !b || a[2] < 0 && b[2] < 0) continue;
      const t = a[2] === b[2] ? 0 : a[2] / (a[2] - b[2]), schnitt: Paar = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      const [x, y] = a[2] < 0 ? schnitt : a, [u, v] = b[2] < 0 ? schnitt : b;
      ecken.push([x, y], [u, v]);
      for (let s = Math.ceil(Math.min(x, u)); s <= Math.max(x, u); s++) {
        const w = x === u ? y : y + (v - y) * (s - x) / (u - x);
        oben.set(s, Math.min(oben.get(s) ?? Infinity, w));
        unten.set(s, Math.max(unten.get(s) ?? -Infinity, w));
      }
    }
  }
  if (!ecken.length) throw Error('Stoff fehlt in der gewählten Ansicht');
  const extrem = (achse: 0 | 1, vorzeichen: 1 | -1) => ecken.reduce((a, b) => vorzeichen * a[achse] > vorzeichen * b[achse] ? a : b);
  return { links: extrem(0, -1), rechts: extrem(0, 1), hoch: extrem(1, -1), tief: extrem(1, 1), oben, unten, ecken };
}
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
export function male(netze: Netz[], k: Kamera, rgb?: Uint8Array, pixelProMeter?: number, flaechen?: Int32Array): Maske {
  const teil = new Uint8Array(k.b * k.h), tiefe = new Float32Array(k.b * k.h).fill(1e9);
  for (const n of netze) {
    const Q = new Float32Array(n.P.length);
    for (let i = 0; i < n.P.length; i += 3) Q.set(pixelProMeter
      ? [k.quer - n.P[i] * pixelProMeter, k.h / 2 + (k.hoehe - n.P[i + 1]) * pixelProMeter, n.P[i + 2]]
      : projiziere(k, n.P[i], n.P[i + 1], n.P[i + 2]), i);
    for (let j = 0; j < n.I.length; j += 3) {
      const a = 3 * n.I[j]!, b = 3 * n.I[j + 1]!, c = 3 * n.I[j + 2]!, ax = Q[a]!, ay = Q[a + 1]!, bx = Q[b]! - ax, by = Q[b + 1]! - ay, cx = Q[c]! - ax, cy = Q[c + 1]! - ay, f = bx * cy - by * cx; if (Math.abs(f) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - .5)), x1 = Math.min(k.b - 1, Math.floor(ax + Math.max(0, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - .5)), y1 = Math.min(k.h - 1, Math.floor(ay + Math.max(0, by, cy) - .5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + .5 - ax, V = y + .5 - ay, u = (X * cy - V * cx) / f, w = (bx * V - by * X) / f; if (u < 0 || w < 0 || u + w > 1) continue;
        const t = Q[a + 2]! + u * (Q[b + 2]! - Q[a + 2]!) + w * (Q[c + 2]! - Q[a + 2]!), o = y * k.b + x;
        if (t < tiefe[o]!) {
          if (rgb && n.muster && !n.muster(rgb, 3 * o, a / 3, b / 3, c / 3, u, w)) continue;
          if(flaechen) flaechen[o]=j/3;
          tiefe[o] = t; teil[o] = n.teil[a / 3]!;
          if (rgb && n.farbe) for (let d = 0; d < 3; d++) rgb[3 * o + d] = (1 - u - w) * n.farbe[a + d] + u * n.farbe[b + d] + w * n.farbe[c + d];
        }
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

/** D1840 · Wie G150 oben rechts von schräg hinten. Geometrievergleich
 * mit den Eckfarben der GLB, ohne Stoffkarten, Spiellicht oder Spielkamera. */
async function stoffreihe(ordner: string, vergleich?: string) {
  const { default: sharp } = await import('sharp'), { baueKleiderfall } = await import('../../src/spieler/kleiderfall.js');
  const { FIGUR } = await import('../../src/figur/werte.js'), { clip, tempo } = FIGUR.gang.aufnahmen[0];
  const ziel = ordner + (vergleich?'/haeutung20.jpg':'/reihe.jpg');
  // D1840 nah4, identische Kamera und Ausschnitte. Spalte im
  // zugehörigen Sechserstreifen und Versatz in halber Auflösung.
  const felder=[
    {name:'Gang',clip,spalte:0,x:34,y:35,w:398,h:609,winkel:0},
    {name:'Laufschritt',clip:'Koerper_Laufschritt',spalte:2,x:27,y:29,w:398,h:609,winkel:0},
    {name:'Laufschritt hinten',clip:'Koerper_Laufschritt',spalte:3,x:67,y:29,w:293,h:609,winkel:3*Math.PI/4},
    {name:'Landung',clip:'Koerper_Landung_Hart',spalte:3,x:35,y:176,w:321,h:468,winkel:0},
    {name:'Sprint',clip:'Koerper_Sprint',spalte:0,x:0,y:29,w:390,h:609,winkel:0},
    {name:'Hieb',clip:'Axt_Hieb',spalte:0,x:0,y:29,w:390,h:609,winkel:0},
    ...[0,.2,.5,1].map(t=>({name:'Halt + '+t.toFixed(1)+' s',clip,spalte:0,x:34,y:35,w:398,h:609,winkel:0}))
  ];
  const details:{input:Buffer;left:number;top:number}[]=[];
  if (!vergleich && existsSync(ziel)) throw Error('Reihe schon vorhanden. Mit --bild einen neuen Ordner wählen.');
  const b = 390, h = 650, k: Kamera = { b: 2 * b, h: 2 * h, f: 3120, abstand: 3, hoehe: 1.2, quer: b };
  const winkel = 3 * Math.PI / 4, licht = v(-1, 2, -1).normalize();
  const blick = v(0, k.hoehe, -k.abstand), p = v(), richtung = v(), farbe = new T.Color();
  // Auf_Gang bei 1,85 s im Stützwechsel, Knöchel auf 104 und 106 mm.
  const hz = 60, halt = 111, bilder = [-24, -12, 0, 6, 18, 72];
  const links = 110, oben = 100, breite = links + b * bilder.length, hoehe = oben + 2 * h;
  const tafeln: { input: Buffer; left: number; top: number }[] = [];
  let titel = '<text x="20" y="37">D1840   ·   Brachgängerin   /   Gang und plötzlicher Halt   /   Rechenansicht mit festgehaltener Endpose</text>';
  for (const neu of [false, true]) {
    const { scene, clips } = await ladeHeld('w', false, vergleich ? (neu ? vergleich : ordner+'/vor-sprint.glb') : 'public/figuren/held/gangkleid/w-waldlaeufer-fein.glb', true);
    const mixer = new T.AnimationMixer(scene), stoff = neu ? baueKleiderfall(scene,true) : null;
    if (neu && !stoff?.verforme) throw Error('Stoffbindung fehlt');
    if (!vergleich) mixer.clipAction(clips.find(c => c.name === clip)!).play();
    const top = oben + (neu ? h : 0);
    titel += `<text x="20" y="${top + h / 2}">${neu ? 'Neu' : 'Alt'}</text>`;
    for (let n = 0; n < (vergleich ? felder.length : halt + bilder.at(-1)!+1); n++) {
      if(vergleich && !neu && n>=6) continue;
      const feld=felder[n], d=vergleich?clips.find(c=>c.name===feld.clip)!:null;
      const drehung=vergleich?feld.winkel:winkel;
      if(d){ mixer.stopAllAction(); mixer.clipAction(d).play(); }
      // Dieselbe Pose ab dem Halt isoliert den Nachlauf des Stoffs.
      const zeit = d ? n>=6?halt/hz:n===4?.344:n===5?.354:(n===0?87:n===3?Math.round((Math.ceil(d.duration*hz)-1)*feld.spalte/5):
        Math.round(d.duration*hz*(1+feld.spalte/6)))/hz : Math.min(n, halt) / hz;
      if(d){
        const gang=[...FIGUR.gang.aufnahmen,...FIGUR.gang.stufen].find(s=>s.clip===feld.clip);
        const dauer=zeit+(n>=6?[0,.2,.5,1][n-6]:0);
        const schritte=stoff?Math.ceil(120*dauer):0;
        for(let j=0;j<=schritte;j++){
          const t=schritte?Math.min(zeit,dauer*j/schritte):zeit;
          mixer.setTime(t);
          scene.position.z=-(gang?.tempo??0)*t;
          scene.updateMatrixWorld(true);
          stoff?.schritt(j?dauer/schritte:0,scene.position,scene.rotation.y);
        }
      }else{
        mixer.setTime(zeit);
        scene.position.z = -tempo * zeit;
        scene.updateMatrixWorld(true);
        stoff?.schritt(n ? 1 / hz : 0, scene.position, scene.rotation.y);
      }
      const spalte = vergleich ? n : bilder.indexOf(n - halt);
      if (spalte < 0) continue;
      const netze: Netz[] = [];
      scene.traverseVisible(o => {
        if (!(o instanceof T.SkinnedMesh) || o.name.startsWith('Schattenhuelle')) return;
        const { position, color, _lage } = o.geometry.attributes, zahl = position.count;
        const P = new Float32Array(3 * zahl), rgb = new Uint8Array(P.length);
        const I = o.geometry.index?.array ?? Uint32Array.from({ length: zahl }, (_, i) => i);
        for (let i = 0; i < zahl; i++) {
          o.getVertexPosition(i, p);
          stoff?.verforme?.(o, i, p);
          p.applyMatrix4(o.matrixWorld).sub(scene.position).applyAxisAngle(Y, drehung).toArray(P, i * 3);
        }
        const flaeche = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(P, 3)).setIndex(o.geometry.index);
        flaeche.computeVertexNormals();
        if(vergleich && o.userData.grundhaut){
          // Wie im gepackten Netz teilen die getrennten Kartenränder
          // an der Passe eine Normale. Für beide Bildhälften gleich.
          const doppelt=new Map<string,number>(), nor=flaeche.attributes.normal;
          const {position,uv,_stueck}=o.geometry.attributes;
          for(let i=0;i<zahl;i++){
            if(_stueck.getX(i)!==0||uv.getX(i)*.15>.7||Math.abs(uv.getY(i)*.15-1.31)>.02) continue;
            const key=[position.getX(i),position.getY(i),position.getZ(i)].join();
            const j=doppelt.get(key);
            if(j===undefined){doppelt.set(key,i);continue;}
            const n=v().fromBufferAttribute(nor,i).add(v().fromBufferAttribute(nor,j)).normalize();
            for(const e of [i,j]) nor.setXYZ(e,n.x,n.y,n.z);
          }
        }
        for (let i = 0; i < zahl; i++) {
          // Helligkeit nur zur Formprüfung. Die Tiefenstaffel folgt lagenstoff.ts.
          const cos = richtung.fromBufferAttribute(flaeche.attributes.normal, i).dot(licht);
          // Kopf, Haar und Hände nutzen Atlastöne statt Stofffarben. Im
          // Formvergleich diese Flächen einheitlich neutral zeichnen.
          if (_lage) farbe.fromBufferAttribute(color, i);
          else farbe.setRGB(.085, .085, .085);
          farbe.multiplyScalar(1 + 3 * Math.max(0, cos)).convertLinearToSRGB().multiplyScalar(255);
          rgb[3 * i] = Math.min(255, farbe.r); rgb[3 * i + 1] = Math.min(255, farbe.g); rgb[3 * i + 2] = Math.min(255, farbe.b);
          const lage = _lage?.getX(i) ?? 0, tiefe = .2 * (lage - Math.floor(lage + .5));
          if (tiefe > .001) p.fromArray(P, 3 * i).addScaledVector(richtung.subVectors(p, blick).normalize(), tiefe).toArray(P, 3 * i);
        }
        netze.push({ P, I, teil: new Uint8Array(zahl).fill(1), name: o.name, farbe: rgb });
      });
      const rgb = Buffer.alloc(3 * k.b * k.h, 228), left = links + b * spalte;
      if(vergleich) {
        const width=feld.w*2,height=feld.h*2;
        male(netze,k,rgb);
        // Originalraster beibehalten, damit auch die vertikale Projektion stimmt.
        const ausschnitt=await sharp(rgb,{raw:{width:k.b,height:k.h,channels:3}})
          .extend({right:100,background:'#e4e4e4'}).png().toBuffer();
        const input=await sharp(ausschnitt).extract({left:feld.x*2,top:feld.y*2,width,height}).png().toBuffer();
        const x=810*(n>=6?n-6:2*(n%2)+Number(neu))+(796-width)/2,y=1280*Math.min(3,Math.floor(n/2));
        const text=n>=6?feld.name:feld.name+' · '+(neu?'Nachher':'Vorher')+' · '+zeit.toFixed(3)+' s';
        details.push({input,left:x,top:y+48},{left:x,top:y,input:Buffer.from(`<svg width="${width}" height="48"><text fill="white" x="8" y="33" font-family="Helvetica" font-size="26">${text}</text></svg>`)});
        continue;
      }
      male(netze, k, rgb);
      const input = await sharp(rgb, { raw: { width: k.b, height: k.h, channels: 3 } }).resize(b).png().toBuffer();
      tafeln.push({ input, left, top });
      if (!neu) {
        const zeitMs = Math.round(1000 * (n - halt) / hz);
        const text = zeitMs ? (zeitMs < 0 ? 'Gang   ' : '+') + zeitMs + ' ms' : 'Halt';
        titel += `<text x="${left + b / 2}" y="83" text-anchor="middle">${text}</text>`;
      }
    }
    stoff?.loese();
  }
  if(vergleich){
    await sharp({create:{width:3240,height:5120,channels:3,background:'#252729'}}).composite(details).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(ziel);
    return;
  }
  const schild = `<svg width="${breite}" height="${hoehe}" font-family="Helvetica" font-size="26" fill="#ffffff">${titel}<path d="M0 ${oben + h} H${breite}" stroke="#252729" stroke-width="4"/></svg>`;
  tafeln.push({ input: Buffer.from(schild), left: 0, top: 0 });
  mkdirSync(ordner, { recursive: true });
  await sharp({ create: { width: breite, height: hoehe, channels: 3, background: '#252729' } }).composite(tafeln).jpeg({ quality: 95 }).toFile(ziel);
}

/** D1841 · Standvergleich G150, ohne Browser. Die Mappe enthält ausschließlich
 * Ansichten, kein Ausschnitt der Studie gelangt ins Modell. Das Rechenlicht
 * ist diffus und kamerafest, ohne Tonwertkurve, Schlagschatten oder PBR. */
async function gangtafel(ordner: string, datei = 'public/figuren/held/gangkleid/w-waldlaeufer-fein.glb', saumspalte?: Buffer[]):Promise<void> {
  const saumlicht=process.argv.includes('--saumlicht');
  const vorher=saumlicht && !saumspalte;
  const neu=saumlicht && !vorher;
  if(vorher) {
    saumspalte=[];
    await gangtafel(ordner,datei,saumspalte);
    datei=ordner+'/vor-saum.glb';
  }
  const stofflicht=process.argv.includes('--stofflicht');
  const deckung=saumlicht || stofflicht || process.argv.includes('--deckung');
  const { FIGUR }=await import('../../src/figur/werte.js');
  const himmel=new T.Color(...FIGUR.stoffschatten.ton);
  let schatten=0;
  // LICHT=dreh, 2023 Pixel vom Scheitel bis zur Sohle auf
  // 2200 Bildzeilen. Die neue Kamera liefert 1000 Pixel Figur.
  const voll=stofflicht || process.argv.includes('--voll');
  const bildhoehe=voll?2200:1088, pixel=saumlicht?.625:1950/bildhoehe;
  const nah=1-T.MathUtils.smoothstep(pixel,.95,1.32);
  const { gangstand, GLIEDER } = await import('./gliedmass.js');
  const { default: sharp } = await import('sharp'), { NodeIO, GLB_BUFFER } = await import('@gltf-transform/core');
  const { scene } = await gangstand(datei, 'Auf_Stand'), s = GLIEDER.brachgaengerin.schulter!;
  const { json, resources } = await new NodeIO().readAsJSON(datei);
  const bild = async (name: string, stapel = false) => {
    const index = json.images?.find(i => i.name === name)?.bufferView;
    if (index === undefined) throw Error('GLB-Bild fehlt: ' + name);
    const feld = json.bufferViews![index], start = feld.byteOffset ?? 0;
    const { data, info } = await sharp(resources[GLB_BUFFER].subarray(start, start + feld.byteLength))
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const b = info.width, h = stapel ? b : info.height;
    // Näherung der Mipfilterung in der Spielkamera. Über mindestens
    // den frontalen Fußabdruck mitteln, den Saum separat abtasten.
    const ungefiltert = data;
    const ebenen = new Map<number,Buffer>();
    if(deckung && (name==='Lagen farbe' || name==='Lagen normale')) {
      for(const [lage,mm] of [[0,50],[1,120],[2,120],[3,100],[4,270],[5,400],[9,146],[11,100]]) {
        const scan=data.subarray(4*lage*b*b,4*(lage+1)*b*b);
        const sigma=Math.max(lage===1||lage===2 ? 4 : 0,pixel*b/mm)/Math.sqrt(12);
        ebenen.set(lage,await sharp(scan,{raw:{width:b,height:b,channels:4}}).blur(Math.max(.3,sigma)).raw().toBuffer());
      }
    }
    if(deckung && name==='Abrieb Jacke') {
      // Mipstufen kanalweise mitteln, Alpha ist eine Messgröße.
      const kette=[data];
      for(let n=b;n>128;n/=2) {
        const d=Buffer.alloc(n*n), q=kette.at(-1)!;
        for(let y=0;y<n/2;y++) for(let x=0;x<n/2;x++) for(let c=0;c<4;c++){
          const i=8*(y*n+x)+c;
          d[4*(y*n/2+x)+c]=Math.round((q[i]+q[i+4]+q[i+4*n]+q[i+4*n+4])/4);
        }
        kette.push(d);
      }
      return (u:number,v:number,texel=.72)=>{
        const lod=T.MathUtils.clamp(Math.log2(pixel*texel),0,2.99), j=Math.floor(lod);
        const ebene=(h:number)=>{
          const n=b>>h, d=kette[h], x=u*n-.5,y=v*n-.5,a=x-Math.floor(x),b0=y-Math.floor(y);
          const i=4*(Math.floor(x)+n*Math.floor(y));
          return [0,1,2,3].map(c=>(1-b0)*((1-a)*d[i+c]+a*d[i+c+4])+b0*((1-a)*d[i+c+4*n]+a*d[i+c+4*n+4]));
        };
        const grob=ebene(j+1);
        return ebene(j).map((w,c)=>T.MathUtils.lerp(w,grob[c],lod-j));
      };
    }
    return (u: number, w: number, lage = 0, roh=false) => {
      const probe = !roh && ebenen.get(lage);
      const data = probe || ungefiltert;
      if(probe) lage=0;
      const i = 4 * (Math.floor(b * (u - Math.floor(u))) + b * (h * lage + Math.floor(h * (w - Math.floor(w)))));
      if (!(i >= 0 && i < data.length)) throw Error('Bildlage fehlt: ' + name + ' ' + lage);
      if (!stapel) return data.subarray(i, i + 4);
      // Lineare Abtastung der Stoff-, Lehm- und Faltenkarten wie im Material.
      const x=(u-Math.floor(u))*b-.5,y=(w-Math.floor(w))*h-.5, a=x-Math.floor(x), c=y-Math.floor(y);
      const an=(j:number,k:number)=>4*((Math.floor(x)+j+b)%b+b*(lage*h+(Math.floor(y)+k+h)%h));
      const l=an(0,0),r=an(1,0),s=an(0,1),t=an(1,1);
      return [0,1,2,3].map(d=>(1-c)*((1-a)*data[l+d]+a*data[r+d])+c*((1-a)*data[s+d]+a*data[t+d]));
    };
  };
  const farbe = await bild('Lagen farbe', true), faden = await bild('Lagen normale', true);
  const rau = await bild('Lagen rau', true), naht = await bild('Abrieb Jacke');
  const fall = json.images?.some(b=>b.name==='Feinfall') ? await bild('Feinfall',true) : null;
  const haut = await bild('Kopf Farbe'), haar = await bild('Haarfoto rein');
  // Die drei Kanäle der Haarkarten sind Daten für den Haarschattierer.
  // Nur die Deckung ablesen, dazu der Grundton der Waldläuferin D1822.
  const { haarbraun } = await import('../../src/spieler/held.js');
  const haarton = new T.Color(haarbraun({ koerper: 'w', haarfarbe: '#423325' }, true));
  const schulter = scene.getObjectByName('upperarm_r')!.getWorldPosition(v()).lerp(scene.getObjectByName('upperarm_l')!.getWorldPosition(v()), .5);
  const grund = new Map<T.SkinnedMesh, Float32Array>();
  let sohle = Infinity;
  scene.traverseVisible(o => {
    if (!(o instanceof T.SkinnedMesh) || o.name.startsWith('Schattenhuelle')) return;
    const p = v(), P = new Float32Array(3 * o.geometry.attributes.position.count);
    for (let i = 0; i < P.length; i += 3) {
      o.getVertexPosition(i / 3, p).applyMatrix4(o.matrixWorld).sub(schulter).toArray(P, i);
      sohle = Math.min(sohle, p.y);
    }
    grund.set(o, P);
  });

  // Gleicher Fadenlauf und gleiche Materialwahl wie lagenstoff.ts. Die
  // Tangenten stammen vom Netz in der Pose einschließlich Knotenmatrix.
  // heldbild.mjs, LICHT=dreh. Die Netze sind bereits in Blickrichtung gedreht.
  const lampen = [[.9,3.3,-3.4,.62],[1.9,2.9,-2.9,.62],[-.2,3.6,-3.2,.5],[-2.6,2,-2.6,.4]]
    .map(([x,y,z,k])=>v(x,y-.92,z).normalize().multiplyScalar(k));
  const boden = new T.Color('#8c8a88');
  const linear = Array.from({ length: 256 }, (_, i) => new T.Color().setRGB(i/255, 0, 0, T.SRGBColorSpace).r);
  function ansicht(winkel: number): Netz[] {
    return Array.from(grund, ([o, ruhend]) => {
      const g = o.geometry, { uv, uv1, color, _lage, _gewebe, _falte, _profil } = g.attributes;
      const P = ruhend.slice(), p = v(), I = g.index!.array;
      for (let i = 0; i < P.length; i += 3) {
        p.fromArray(ruhend, i).applyAxisAngle(Y, winkel).toArray(P, i);
      }
      const form = _profil ? P.slice() : P;
      const bogen=v(),e1=v(),e2=v(),querachse=v(),senkrecht=v(),seitenachse=v();
      const netz = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(P, 3)).setAttribute('uv', uv).setIndex(g.index);
      netz.computeVertexNormals();
      if (_lage) netz.computeTangents();
      const { normal, tangent } = netz.attributes;
      if (_lage) for (let i = 0; i < P.length; i += 3) {
        const l = _lage.getX(i / 3), tiefe = .2 * (l - Math.round(l));
        if (tiefe > .001) P[i + 2] += tiefe;
      }
      const n = v(), t = v(), b = v(), rgb = new T.Color(), ton=new T.Color();
      const atlas = o.name.startsWith('Kopf') ? haut : haar;
      const muster: Netz['muster'] = (aus, ziel, i, j, k, f, h) => {
        const lies = (a: T.BufferAttribute | T.InterleavedBufferAttribute, c: number) =>
          (1 - f - h) * a.getComponent(i, c) + f * a.getComponent(j, c) + h * a.getComponent(k, c);
        const lage = _lage ? Math.round(_gewebe?.getX(i) ?? _lage.getX(i)) : 0;
        const fein=_profil?.itemSize===4;
        const faktor = fein && lage===0 ? 3 : fein && (lage===1 || lage===2) ? 100/120 : lage===9 ? (fein?150/146:.15/.271) : 1;
        const u = lies(uv, 0) * faktor, w = lies(uv, 1) * faktor;
        const hemd = fein && lage===3 && w>5 && lies(_falte,3)>.5;
        const matt = fein && (lage===0 || lage===9 || hemd);
        const horn = fein && lage===8 && _lage.getX(i)<6;
        const bahn=150*lies(uv,0), lauf=150*lies(uv,1);
        const rissrand=lage===9?Math.min(Math.hypot((bahn-6083)/5,(lauf-1326)/4),
          Math.hypot((bahn-6108)/3.2,(lauf-1328)/2.4)):9;
        if(fein && rissrand<1) return false;
        const farbwert = _lage ? farbe(u, w, lage) : atlas(u, w);
        if (farbwert[3] < 102) return false;
        const hub=fein?lies(_profil,2)/100:1;
        const knie=lage===4&&fein?1-T.MathUtils.smoothstep(Math.abs(lies(_falte,1)-.75),.018,.077):0;
        const faser=fein&&!matt?Math.sqrt(lies(_profil,3)/100)*(1-knie/3):1;
        const stich=fein && lage===3 && Math.abs(bahn-751.2)<1.3 && lauf<15;
        const franse=fein && lage===3 && w>19.998 && w<20.122;
        let anteil=1, blank=0;
        if(franse) {
          const saum=(w-20)/.12;
          const kette=(x:number)=>{
            let wert=0;
            for(let j=-4;j<4;j++) for(let i=-4;i<4;i++)
              wert+=linear[Math.round(farbe(x+(i+.5)/384,.5+(j+.5)/384,3,true)[0])]/64;
            return wert;
          };
          const bueschel=T.MathUtils.smoothstep(kette(u+.028*saum),.554,.578);
          const ende=(4+8*bueschel*bueschel)/12;
          const weich=Math.max(.12,.5*pixel/12);
          anteil=(1-T.MathUtils.smoothstep(saum,ende-weich,ende+weich))*T.MathUtils.lerp(1,bueschel,T.MathUtils.smoothstep(saum,0,.38));
          if(anteil<=0) return false;
        }
        n.set(lies(normal, 0), lies(normal, 1), lies(normal, 2)).normalize();
        const grundY=n.z>0?-n.y:n.y;
        let direkt=0;
        if(neu && lage===4) for(const lampe of lampen) direkt+=Math.max(0,(n.z>0?-1:1)*n.dot(lampe));
        rgb.setRGB(lies(color, 0) * linear[Math.round(farbwert[0])], lies(color, 1) * linear[Math.round(farbwert[1])], lies(color, 2) * linear[Math.round(farbwert[2])]);
        if (!_lage && atlas === haar) rgb.copy(haarton);
        if (_lage) {
          const garn = faden(u, w, lage);
          if (_gewebe) {
            let kontrast=matt?(lage===0?1.16*.72*(bahn>700?1.27*.95:T.MathUtils.lerp(1.20,.99*.95,lies(_falte,2))):hemd?2.45*.71:.86*1.25*1.24):lage===4?.88+(fein?0:.46*T.MathUtils.smoothstep(lies(_falte,1),.64,.74)):
              lage===0?1.5:lage===3?.7:lage===10?.91:lage===5&&fein?1.32*1.33*1.32:1.32;
            if(fein && lage===9 && bahn<5100) kontrast*=.48;
            if(fein && lage===10) kontrast*=1.35;
            for(let c=0;c<3;c++) {
              const m=lage===5||lage<5||lage>=9?linear[200]:linear[Math.round(farbwert[c])];
              let zeichnung=kontrast*faser*(lage===0?faser:1)*(linear[Math.round(farbwert[c])]-m);
              if(matt) zeichnung/=Math.sqrt(1+4*zeichnung*zeichnung);
              if(fein && lage===4) zeichnung/=Math.sqrt(1+6*zeichnung*zeichnung);
              rgb[c===0?'r':c===1?'g':'b']=lies(color,c)*Math.max(.015,m+zeichnung);
            }
          }
          if(fein && (lage===1||lage===2)) {
            const nah=1-T.MathUtils.smoothstep(pixel*32/120,.24,.50);
            const perle=Math.cos(Math.PI*u*24)*(lage===1?Math.cos(Math.PI*w*32):1);
            for(const [c,kanal] of (['r','g','b'] as const).entries())
              rgb[kanal]=lies(color,c)*T.MathUtils.lerp(linear[200],linear[Math.round(farbwert[c])],nah)*(1+.22*perle*nah);
          }
          if(fein && lage===10) rgb.multiplyScalar(.79);
          if(fein && lage===9 && bahn<4900) rgb.multiplyScalar(1.17);
          if(stich && !neu) {
            const y=.2126*rgb.r+.7152*rgb.g+.0722*rgb.b;
            rgb.setRGB(.78*y,.73*y,.65*y);
          }
          if(fein && lage===8 && !horn) {
            const steg=T.MathUtils.clamp(u/.014,0,1);
            const rand=T.MathUtils.smoothstep(Math.abs(steg-.5),.04,.32)*T.MathUtils.smoothstep(w,0,.005);
            rgb.multiplyScalar(.81+1.5*rand);
          }
          const fadenlicht=T.MathUtils.smoothstep(linear[Math.round(farbwert[0])]-linear[200],-.05,.10);
          const griff=T.MathUtils.lerp(.5,fadenlicht,nah);
          const verschleiss=.10+.10*griff;
          if(fein && lage===0) {
            ton.copy(brustton).lerp(rueckenton,lies(_falte,2));
            rgb.multiply(bahn>700?aermelton:ton);
            if(bahn<=700) rgb.multiply(ton.copy(rechtsTon).lerp(linksTon,T.MathUtils.smoothstep(bahn,-35,35))
              .lerp(hintenTon,lies(_falte,2))).multiplyScalar(1/1.004);
          }
          if(fein && lage===9) rgb.multiply(lodenton).multiplyScalar(1+.17*(1-T.MathUtils.smoothstep(Math.hypot((bahn-4500)/74,(lauf-190)/53),0,1)));
          if(hemd) rgb.multiply(leinenton);
          if(horn) rgb.multiply(hornton).multiplyScalar(1-.56*T.MathUtils.smoothstep(Math.hypot(u,w),.016,.026));
          if(fein && lage===11) rgb.multiplyScalar(1-.55*T.MathUtils.smoothstep(Math.abs(u%2-.17),.12,.17));
          let x = (garn[0] / 127.5 - 1)*faser, y = (1 - garn[1] / 127.5)*faser;
          if(fein && (lage===1 || lage===2)) {
            const nah=1-T.MathUtils.smoothstep(pixel*32/120,.24,.50);
            x=nah*(.35*x+.12*Math.sin(Math.PI*u*24));
            y=nah*(.35*y+(lage===1?.12*Math.sin(Math.PI*w*32):0));
          }
          if(matt) {
            const tiefe=lage===0?.60:hemd?1.23:.68;
            x*=tiefe*nah; y*=tiefe*nah;
          }
          if (Math.round(_lage.getX(i)) === 0) {
            const texel=bahn< -1500?1.21:bahn< -1200?.99:bahn< -800?.74:
              bahn>5140&&bahn<5180?1.10:bahn>4100&&bahn<4900?.39:bahn>6700?.56:.72;
            const ab = naht(lies(uv1, 0), lies(uv1, 1),texel);
            const deck=(ab[0]/127.5)**2-1;
            if(matt){
              const rand=(1-ab[3]/255)*1.0625;
              const griff=T.MathUtils.lerp(.5,fadenlicht,1-T.MathUtils.smoothstep(pixel,1.2,4));
              if(lage===0) {
                const hub=(neu&&!schatten?1.25:1)*1.25*(.39+.65*griff)*rand*(1-Math.min(1,4*Math.max(0,ab[0]-128)/127));
                rgb.r*=1+hub; rgb.g*=1+.75*hub; rgb.b*=1+.43*hub;
              } else rgb.multiplyScalar(1+(.39+.65*griff)*rand*(bahn>5400?1+.75*(1-T.MathUtils.smoothstep(rand,.2,.6)):1));
              const zwirn=Math.max(0,(ab[0]-128)/127);
              const hell=.2126*rgb.r+.7152*rgb.g+.0722*rgb.b;
              if(bahn>5140 && bahn<5180) rgb.setRGB(1.11*hell,hell,.75*hell);
              const garnlicht=1.4*hell/(.2126*1.11+.7152+.0722*.82);
              rgb.r+=zwirn*(garnlicht*1.11-rgb.r);
              rgb.g+=zwirn*(garnlicht-rgb.g);
              rgb.b+=zwirn*(garnlicht*.82-rgb.b);
              blank=zwirn;
            } else if(!fein) rgb.multiplyScalar((deck+1)*ab[3]/255);
            x += (ab[1] - 128) / 255;
            y += (ab[2] - 128) / 255;
          }
          t.set(lies(tangent, 0), lies(tangent, 1), lies(tangent, 2)).normalize();
          b.crossVectors(n, t).multiplyScalar(lies(tangent, 3));
          n.multiplyScalar(garn[2] / 127.5 - 1).addScaledVector(t, x).addScaledVector(b, y).normalize();
          if (_falte && lies(_falte,3)>.5) {
            const x=lies(_falte,0), y=lies(_falte,1), r=lies(_falte,2);
            const a=fall?fall(x,y):faden(x,y,6), b=fall?fall(1-x,y):faden(1-x,y,6);
            const quer=((a[0]-128)*(1-r)-(b[0]-128)*r)/128;
            const hoch=((a[1]-128)*(1-r)+(b[1]-128)*r)/128;
            const grat=((a[2]-128)*(1-r)+(b[2]-128)*r)/128;
            if(_profil && fall) {
              // Dieselben Ableitungen wie in lagenstoff an den beiden
              // Kanten des bewegten Dreiecks statt an Bildschirmachsen.
              t.fromArray(form,3*i);
              e1.fromArray(form,3*j).sub(t);
              e2.fromArray(form,3*k).sub(t);
              t.crossVectors(e2,n);
              bogen.crossVectors(n,e1);
              const achse=(q:T.Vector3,at:typeof _profil,c:number,d:number)=>{
                const a=at.getComponent(i,c);
                return q.copy(t).multiplyScalar((at.getComponent(j,c)-a)*d)
                  .addScaledVector(bogen,(at.getComponent(k,c)-a)*d);
              };
              achse(querachse,_falte,0,1024/500);
              achse(senkrecht,_falte,1,1024/680);
              achse(seitenachse,_profil,0,1/(8*470));
              const s=lies(_profil,1)/127, u=lies(_profil,0)/8192, w=Math.abs(s);
              const seite=fall(s>=0?u:1-u,y);
              const mass=(q:T.Vector3)=>1/Math.max(1.e-10,q.length(),senkrecht.length());
              const m=(1-w)*mass(querachse)*hub, l=w*mass(seitenachse)*hub;
              n.addScaledVector(querachse,m*quer).addScaledVector(seitenachse,l*Math.sign(s)*(seite[0]-128)/128)
                .addScaledVector(senkrecht,m*hoch+l*(seite[1]-128)/128);
              const ton=T.MathUtils.clamp((1-w)*grat+w*(seite[2]-128)/128,-1,1);
              if(fein) {
                if(matt){
                  const bogen=lage===0&&bahn>700?1-T.MathUtils.smoothstep(Math.hypot(bahn%1000-99,lauf-385),20,59):0;
                  const abrieb=Math.max(bogen,T.MathUtils.smoothstep(ton*hub,.09,.64),1-T.MathUtils.smoothstep(rissrand,1,1.62));
                  if(lage===0) {
                    const brust=Math.hypot((Math.abs(bahn)-114)/41,(lauf-1330)/34);
                    const blatt=Math.hypot((Math.abs(bahn)-451)/48,(lauf-1301)/39);
                    const kontakt=Math.max(bogen,1-T.MathUtils.smoothstep(Math.min(brust,blatt+.55),.22,1));
                    rgb.multiplyScalar(1+kontakt*(.08+1.25*verschleiss)*T.MathUtils.smoothstep(ton*hub,-.4,.15));
                  }
                  blank=Math.max(blank,T.MathUtils.smoothstep(verschleiss*abrieb,.08,.18));
                  const rest=lage===0 && Math.abs(bahn)<600 ? 1-.45*lies(_falte,2) : 1;
                  rgb.multiplyScalar(1+rest*(verschleiss*abrieb+(lage===0?.19:.09)*Math.max(-1,Math.min(0,ton*hub))));
                } else {
                  const kamm=T.MathUtils.smoothstep(ton*hub,.40,.91)*(.25+.75*fadenlicht);
                  rgb.multiplyScalar((1+knie*kamm*.50)*(1+kamm*.12+.15*Math.max(-1,Math.min(0,ton*hub))));
                }
              } else rgb.multiplyScalar(1+ton*(ton>0?.12:.15));
            } else {
              n.x-=quer*Math.cos(winkel);
              n.z+=quer*Math.sin(winkel);
              n.y-=hoch;
              rgb.multiplyScalar(Math.max(.42,1+(lage===0||lage===9?1.45:1)*grat));
            }
            n.normalize();
          }
          if (_gewebe) {
            rgb.multiplyScalar(1 - (lage===0 && bahn>700 ? .048 : .32) * lies(_gewebe, 1) / 255);
            if ((lage === 4 || lage === 5) && lies(_gewebe, 3) > 0) {
              const x=lies(_gewebe,2)/512,y=lies(_gewebe,3)/512,r=lies(_falte,2);
              let lehm = .78*(rau(x,y,6)[0]*(1-r)+rau(1-x,y,6)[2]*r)/255;
              if(fein && lage===5) {
                const a=256*lies(_falte,0)-128,b=256*lies(_falte,1),z=1000*lies(_profil,0)/8192;
                const [u,v]=z< -86?[92+a,70-.94*(z+120)-.52*(b-60)]:z>68?[282+a,180-b]:[184+z,380-b];
                const karte=faden(u/384,v/384,6),leder=(karte[0]-128)/255, knick=(karte[1]-128)/255;
                const rand=1-T.MathUtils.smoothstep(Math.abs(b-37),1,7);
                const stoss=T.MathUtils.smoothstep(-z,85,145)*T.MathUtils.smoothstep(b,36,58);
                rgb.multiply(lederton).multiplyScalar(1+.8*Math.min(0,leder));
                const punkt=(x:number)=>T.MathUtils.clamp(x,3,185)*104/188;
                const schaft=T.MathUtils.smoothstep(Math.min(z+94,b-15,94-z,203-b),0,10)
                  *Math.max(T.MathUtils.smoothstep(Math.abs(a),12,37),T.MathUtils.smoothstep(z,8,40));
                const ritz=naht((916+punkt(z+94))/1024,(700+punkt(b-15))/1024,.553);
                const spur=(k:number)=>Math.max(0,(ritz[k]-128)/255)*schaft;
                const kratzer=Math.max(0,leder)*T.MathUtils.smoothstep(b,34,52)*(1-T.MathUtils.smoothstep(pixel,1.2,4))+1.48*spur(0);
                rgb.r+=.34*kratzer; rgb.g+=.195*kratzer; rgb.b+=.072*kratzer;
                rgb.multiplyScalar(1+stoss*(.13+.34*fadenlicht)+.64*schaft*(1-T.MathUtils.smoothstep(Math.abs(b-150),3,12)));
                lehm=Math.max(lehm,(.76*rand+.25*stoss+2.3*Math.max(0,-knick))*(.22+.78*fadenlicht)+spur(1)*(.75+1.15*fadenlicht));
                // Steigung der Kappen- und Fersenfalten in Kartenmillimetern.
                const probe=(x:number,y:number)=>faden((u+x)/384,(v+y)/384,6)[1];
                const falz=z< -86?1-T.MathUtils.smoothstep(Math.abs(v-63),8,18):
                  z>68?1-T.MathUtils.smoothstep(Math.abs(v-49),6,13):0;
                const quer=(probe(1,0)-probe(-1,0))*2.1*falz/255;
                const hoch=(probe(0,1)-probe(0,-1))*2.1*falz/255;
                const nut=(x:number,y:number)=>naht((916+punkt(z+94+x))/1024,(700+punkt(b-15+y))/1024,.553)[2];
                const schaftZ=schaft?(nut(1,0)-nut(-1,0))*2*schaft/255:0;
                const schaftY=schaft?(nut(0,1)-nut(0,-1))*2*schaft/255:0;
                const steg=new T.Vector3(z< -86||z>68?quer*Math.sign(lies(_falte,0)-.5):0,
                  (z< -86?-.52*hoch:-hoch)+schaftY,(z< -86?-.94*hoch:z>68?0:quer)+schaftZ).applyAxisAngle(Y,winkel);
                n.addScaledVector(steg,-.85).normalize();
              }
              rgb.lerp(fein && lage===5?ocker:schlamm,lehm);
            }
          }
        }
        if(neu && (franse || stich)) {
          n.set(lies(normal,0),lies(normal,1),lies(normal,2)).normalize();
          rgb.setRGB(lies(color,0),lies(color,1),lies(color,2)).multiplyScalar(linear[200]);
          if(franse) rgb.multiply(leinenton);
          else rgb.multiplyScalar(.79*1.18);
        }
        if(n.z>0) n.negate();
        let licht=.775*(1+n.y)+(franse&&!neu?.06*Math.PI:0);
        // Halbe direkte GGX-Reflexion wie in lagenstoff. Näherung
        // mit parallelen Sehstrahlen, keine Schattenkarte und kein AgX.
        const rauheit=horn?.46:fein&&lage===0?.90-.15*blank:matt?Math.max(.85,rau(u,w,lage)[1]/255):1;
        const a2=rauheit**4, nv=Math.max(0,-n.z);
        let spiegel=0;
        for(const strahl of lampen) {
          const wurf=Math.max(0,n.dot(strahl));
          licht+=wurf;
          if((matt||horn)&&wurf>0 && !(neu&&franse)){
            const kraft=strahl.length(),nl=wurf/kraft;
            const hz=1-strahl.z/kraft, hv=Math.sqrt(hz/2), nh=(nl+nv)/(2*hv);
            const d=a2/(Math.PI*(1+(a2-1)*nh*nh)**2);
            const g=.5/(nl*Math.sqrt(nv*nv*(1-a2)+a2)+nv*Math.sqrt(nl*nl*(1-a2)+a2));
            spiegel+=wurf*d*g*(.04+.96*(1-hv)**5)*(horn?.26:lage===0?.5*(.12+.38*blank):.5);
          }
        }

        const flor=matt?1+Math.min(.10,1.1*(1-T.MathUtils.smoothstep(rau(u,w,lage)[0]/255,.1,.9))*(1-nv)**3):1;
        for(const c of ['r','g','b'] as const) {
          const umfeld=.775*((1+grundY)+(1-grundY)*boden[c]);
          const diffus=Math.max(licht+.775*(1-n.y)*boden[c],neu && knie>0?.5*knie*lies(_falte,2)*(umfeld+direkt):0);
          rgb[c]=rgb[c]*flor*diffus/Math.PI+spiegel;
        }
        // Messprobe aus dem Verhältnis der Spielaufnahmen, kein Ersatz
        // für einen Schattenwurf. Vor und nach derselben RGB-Korrektur.
        if(schatten && _lage && lage!==8) {
          rgb.r*=.017/.077; rgb.g*=.017/.052; rgb.b*=.021/.039;
          if(schatten===2) {
            const y=.2126*rgb.r+.7152*rgb.g+.0722*rgb.b;
            rgb.multiply(himmel).multiplyScalar(y/Math.max(1e-8,.2126*rgb.r+.7152*rgb.g+.0722*rgb.b));
          }
        }
        rgb.convertLinearToSRGB();
        aus[ziel] = T.MathUtils.lerp(aus[ziel],Math.min(255,rgb.r*255),anteil);
        aus[ziel+1] = T.MathUtils.lerp(aus[ziel+1],Math.min(255,rgb.g*255),anteil);
        aus[ziel+2] = T.MathUtils.lerp(aus[ziel+2],Math.min(255,rgb.b*255),anteil);
        return true;
      };
      const teil = Uint8Array.from({ length:P.length / 3 }, (_,i) => {
        if (!_gewebe) return 255;
        const lage = _gewebe.getX(i);
        // Tuch und Kapuze teilen die Bildlage, haben aber andere Töne.
        return 1 + (lage === 9 && uv.getX(i)*.15 > 5.4 ? 13 : lage);
      });
      return { P, I, name: o.name, teil, muster };
    });
  }
  const brustton=new T.Color(1.13,1.17,1.19), aermelton=new T.Color(1.26*.81*1.18,1.36*.77*1.23,1.46*.74*1.28).multiplyScalar(1/1.01);
  const rechtsTon=new T.Color(1.12,1.11,1.14), linksTon=new T.Color(1,1.03,1.07), hintenTon=new T.Color(1.17,1.23,1.26);
  const rueckenton=new T.Color(1.38*.83,1.46*.79,1.63*.77);
  const lodenton=new T.Color(1.34*.78,1.34*.78,1.42*.73), leinenton=new T.Color(1.33*.72,1.46*.69*1.06,1.65*.69*.90);
  const hornton=new T.Color(.79,1.01,1.13), lederton=new T.Color(.61*1.17*.97,.66*1.21*.94,.72*1.26*.91), ocker=new T.Color(.32,.213,.129);
  const schlamm = fall ? new T.Color(.24,.179,.121) : new T.Color(.30,.19,.105), mm = s.mm;
  if(saumlicht && saumspalte) {
    // spiel22/detail, oben links und Mitte. Die Positionen stammen aus
    // kleiderlagen.test.ts nach den Stoffketten, in Metern ab Figurenort.
    // Für die beiden Nahaufnahmen im Stand genügt die Haut in Auf_Stand.
    const reihe:[string,number,number,number,number,number][]=[
      ['Hemdsaum · Stand',0,0,.09,.855,-.12],
      ['Flicken · Stand',0,180,.135,.97,.14],
      ['Achsel · Lauf 1,250 s',1250,204,-.145,1.255,.14],
      ['Kniekehle · Lauf 0,667 s',667,104,.088,.53,.17],
    ];
    const b=512,h=400, spalte:Buffer[]=[];
    for(const [,zeit,grad,x,y,z] of reihe) {
      if(zeit) {
        const ort=readFileSync(ordner+'/saum-'+(vorher?'alt':'neu')+'-'+zeit+'.bin');
        for(const [o,P] of grund) {
          if(o.name!=='Female_Ranger_Feet') grund.delete(o);
          else {
            if(ort.byteLength!==P.byteLength) throw Error('Laufprobe passt nicht zum Kleidernetz');
            P.set(new Float32Array(ort.buffer,ort.byteOffset,P.length));
          }
        }
        if(!grund.size) throw Error('Laufnetz fehlt');
      }
      const winkel=grad*Math.PI/180, blick=ansicht(winkel);
      const mitte=v(x,y,z);
      if(!zeit) mitte.sub(schulter);
      mitte.applyAxisAngle(Y,winkel);
      const rgb=Buffer.alloc(3*b*h,115);
      schatten=zeit?0:2;
      male(blick,{b,h,abstand:5,f:8000,quer:b/2+1600*mitte.x,hoehe:mitte.y},rgb,1600);
      spalte.push(await sharp(rgb,{raw:{width:b,height:h,channels:3}}).png().toBuffer());
    }
    if(!vorher) { saumspalte.push(...spalte); return; }
    let text='';
    const ziel:{input:Buffer;left:number;top:number}[]=[];
    for(const [j,i] of [2,0,1,3].entries()) {
      for(const [k,input] of [spalte[i],saumspalte[i]].entries()) {
        const top=j*(h+36), left=k*b;
        ziel.push({input,top:top+36,left});
        text+='<text x="'+(left+12)+'" y="'+(top+25)+'">'+reihe[i][0]+' · '+(k?'nachher':'vorher')+'</text>';
      }
    }
    const width=2*b,height=4*(h+36);
    ziel.push({input:Buffer.from('<svg width="'+width+'" height="'+height+'" font-size="21" font-family="Helvetica" fill="white">'+text+'</svg>'),left:0,top:0});
    await sharp({create:{width,height,channels:3,background:'#232323'}}).composite(ziel)
      .jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(ordner+'/stoff22.jpg');
    return;
  }
  const vorn = ansicht(0), seite = ansicht(Math.PI / 2), hinten = ansicht(Math.PI);
  if (deckung) {
    mkdirSync(ordner,{recursive:true});
    // heldbild.mjs: Blick auf 0,90 m, Abstand (0,0.1,±5), 1,95 m hoch.
    const d=Math.hypot(5,.1), k={b:voll?1280:634,h:bildhoehe,abstand:d,hoehe:0,quer:voll?640:317,f:bildhoehe*d/1.95};
    function kamera(P:Float32Array) {
      for(let i=0;i<P.length;i+=3) {
        const y=P[i+1]-.9,z=P[i+2];
        P[i+1]=(5*y+.1*z)/d;
        P[i+2]=(5*z-.1*y)/d;
      }
    }
    const bilder:Buffer[]=[];
    for(const [h,blick] of [vorn,hinten,seite,ansicht(-Math.PI/2)].entries()){
      const sicht=['stand','ruecken','seite','seiteb'][h];
      const versatz=schulter.clone().applyAxisAngle(Y,[0,Math.PI,Math.PI/2,-Math.PI/2][h]);
      for(const {P} of blick) {
        for(let j=0;j<P.length;j++) P[j]+=versatz.getComponent(j%3);
        kamera(P);
      }
      const rgb=Buffer.alloc(3*k.b*k.h,127);
      male(blick,k,rgb);
      const bild=await sharp(rgb,{raw:{width:k.b,height:k.h,channels:3}}).png().toBuffer();
      if(stofflicht) {
        bilder.push(readFileSync('.cache/schneiderei/fein/'+sicht+'-bezug.png'),bild);
        if(h===0) for(const stufe of [1,2]) {
          schatten=stufe;
          rgb.fill(127);
          male(blick,k,rgb);
          bilder.push(await sharp(rgb,{raw:{width:k.b,height:k.h,channels:3}}).png().toBuffer());
          schatten=0;
        }
        continue;
      }
      writeFileSync(ordner+'/'+(fall?(voll?'neu-':'stoff-'):'alt-')+sicht+'.png',bild);
      if(fall && !voll) bilder.push(readFileSync('.cache/schneiderei/fein/'+sicht+'-bezug.png'),
        readFileSync('.cache/bilder/D1845/licht17/mass-w-neu-'+sicht+'.png'),bild);
    }
    if(!stofflicht && (!fall || voll)) return;
    const ziel:{input:Buffer;left:number;top:number}[]=[];
    let text='';
    async function paar(name:string,h:number,left:number,top:number,width:number,height:number,x:number,y:number,b:number) {
      for(let i=0;i<3;i++) {
        const ort=await sharp(bilder[3*h+i]).resize(k.b,k.h,{fit:'fill'}).png().toBuffer();
        const skala=k.h/2200;
        const input=await sharp(ort).extract({left:Math.round(left*skala),top:Math.round(top*skala),
          width:Math.round(width*skala),height:Math.round(height*skala)}).resize(b).png().toBuffer();
        ziel.push({input,left:x+i*b,top:y+36});
        text+='<text x="'+(x+i*b+9)+'" y="'+(y+25)+'">'+name+[' · Übermalung',' · Spiel vorher',' · Rechner'][i]+'</text>';
      }
    }
    // 17-nah.jpg, dazu Tuch, Rücken und die Ganzfigur bei 1000 Pixeln.
    const reihe:[string,number,number,number][]=[['Brust',0,420,480],['Hemd',0,300,860],['Stiefel',0,260,1700],
      ['Kapuze',1,380,420],['Saum',1,614,859],['Ärmel',2,380,420],['Tuch',0,280,275],['Rücken',1,432,586]];
    if(stofflicht) {
      // Gleiche sechs Ausschnitte wie 20-nah. Bild 2 und 3 sind
      // die beiden Schattenproben der Frontansicht.
      for(const [i,[name,h,left,top]] of [...reihe.slice(0,6),['Schattenprobe',0,420,480] as const].entries()) {
        for(let j=0;j<2;j++) {
          const index=(i===6?2:h===0?0:2*h+2)+j;
          const input=await sharp(bilder[index]).extract({left,top,width:480,height:480}).png().toBuffer();
          const x=960*(i%2)+j*480,y=518*Math.floor(i/2);
          ziel.push({input,left:x,top:y+38});
          const legende=i===6?['vorher','nachher']:['Ziel','Rechenbild'];
          text+='<text x="'+(x+10)+'" y="'+(y+26)+'">'+name+' · '+legende[j]+'</text>';
        }
      }
      // @ts-expect-error Backwerkzeug ohne TS-Deklaration
      const {bruchprobe}=await import('../schneiderei/gaengerabrieb.mjs');
      const feld=json.bufferViews![json.images!.find(i=>i.name==='Abrieb Jacke')!.bufferView!];
      const start=feld.byteOffset??0;
      const werte:[string,number,number,number][]=await bruchprobe(resources[GLB_BUFFER].subarray(start,start+feld.byteLength));
      const zahl=(x:number)=>x.toFixed(2).replace('.',',');
      const zeilen=['Knitterbrüche bei 2 m · frontal, Mip 0, mittlere Faser',
        'Zuwachs der linearen Leuchtdichte gegenüber derselben Fläche ohne Brüche',
        'Feld  /  Texel je cm  /  Mittel  /  98. Perzentil',
        ...werte.map(([name,m,a,b])=>name+'   /   '+zahl(m)+'   /   '+zahl(a)+' %   /   '+zahl(b)+' %'),
        'Schatten links · Verhältnis aus spiel21, rechts · angeglichener Himmelston',
        'Rechenprobe ohne Browser, Tonwertkurve und Schlagschatten'];
      zeilen.forEach((s,j)=>{text+='<text x="1000" y="'+(1616+49*j)+'">'+s+'</text>';});
      ziel.push({input:Buffer.from('<svg width="1920" height="2072" font-size="21" font-family="Helvetica" fill="white">'+text+'</svg>'),left:0,top:0});
      await sharp({create:{width:1920,height:2072,channels:3,background:'#232323'}}).composite(ziel)
        .jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(ordner+'/stoff21.jpg');
      return;
    }
    for(const [i,[name,h,x,y]] of reihe.entries()) await paar(name,h,x,y,480,480,1500*(i%2),550*Math.floor(i/2),500);
    await paar('Stand',0,136,0,1011,2200,0,2200,500);
    await paar('Rücken',1,136,0,1011,2200,1500,2200,500);
    ziel.push({input:Buffer.from('<svg width="3000" height="3330"  font-size="21" font-family="Helvetica" fill="white">'+text+'</svg>'),left:0,top:0});
    await sharp({create:{width:3000,height:3330,channels:3,background:'#232323'}}).composite(ziel)
      .jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(ordner+'/r17.jpg');
    return;
  }
  const studie = 'docs/bilder/zielbild/g150-brachgaengerin-studie-01.png';
  type Ausschnitt = [titel: string, blick: Netz[], achse: number, x: number, y: number, b: number, h: number, nah?: [mm: number, spalte: number, zeile: number]];
  const masken: Maske[] = [];
  async function tafel(name: string, B: number, H: number, spalten: number, paare: Ausschnitt[]) {
    const ziel = ordner + '/' + name + '.jpg';
    if (existsSync(ziel)) throw Error('Tafel schon vorhanden. Mit --bild einen neuen Ordner wählen.');
    const breite = spalten * 2 * B, hoehe = Math.ceil(paare.length / spalten) * (H + 40);
    const teile: { input: Buffer; left: number; top: number }[] = [];
    let schrift = '';
    for (const [i, [titel, blick, achse, x, y, b, h, nah]] of paare.entries()) {
      const [schritt, mitte, zeile] = nah ?? [mm, x + b / 2, y + h / 2];
      const skala = Math.min(B / b, H / h), width = Math.round(b * skala), height = Math.round(h * skala);
      const links = (i % spalten) * 2 * B, oben = Math.floor(i / spalten) * (H + 40);
      const left = links + Math.floor((B - width) / 2), top = oben + 40 + Math.floor((H - height) / 2);
      schrift += '<text x="' + (links + 12) + '" y="' + (oben + 26) + '">' + titel + ' · G150</text>';
      schrift += '<text x="' + (links + B + 12) + '" y="' + (oben + 26) + '">Modell · Rechner' + (nah ? ' · Maßstab ca.' : '') + '</text>';
      teile.push({ left, top, input: await sharp(studie).extract({ left: x, top: y, width: b, height: h }).resize(width, height).png().toBuffer() });
      // Vier Unterproben pro Bildpunkt. Beide Tafelseiten im gleichen Maßstab.
      const k: Kamera = { b: 2 * width, h: 2 * height, f: 0, abstand: 0,
        hoehe: sohle + (s.sohle - zeile) * mm / 1000, quer: width + (achse - mitte) * mm / schritt * 2 * skala };
      const rgb = Buffer.alloc(3 * k.b * k.h);
      rgb.writeUIntBE(0x9e9389, 0, 3);
      rgb.fill(rgb.subarray(0, 3));
      const maske = male(blick, k, rgb, 2000 * skala / schritt);
      if (name==='ganz') masken.push(maske);
      const input = await sharp(rgb, { raw: { width: k.b, height: k.h, channels: 3 } }).resize(width, height).png().toBuffer();
      teile.push({ input, left: left + B, top });
    }
    teile.push({ input: Buffer.from(`<svg width="${breite}" height="${hoehe}" font-family="Helvetica" font-size="18" fill="#ffffff">${schrift}</svg>`), left: 0, top: 0 });
    mkdirSync(ordner, { recursive: true });
    await sharp({ create: { width: breite, height: hoehe, channels: 3, background: '#252729' } })
      .composite(teile).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toFile(ziel);
  }
  await tafel('ganz', 338, 780, 3, [
    ['Vorn', vorn, s.vorn, 110, 0, 260, 600], ['Seite', seite, s.seite, 442, 0, 260, 600],
    ['Hinten', hinten, s.hinten, 823, 0, 260, 600],
  ]);
  // D1845. Zurück über die Koordinaten der gefallenen Bahn,
  // damit auch der Versatz zwischen Studie und Standclip sichtbar ist.
  const kleid = [...grund.keys()].find(o=>o.geometry.attributes._falte);
  if (kleid) {
    const { _falte:f }=kleid.geometry.attributes;
    let pfad='';
    for (const [k,linien] of Object.values(s.falten).entries()) for(const [x,y,a,b,u,w] of linien) {
      const hinten=x>800, achse=hinten?953:240, links=hinten?1352:0;
      const p=grund.get(kleid)!;
      const farbe=['#feb748','#7acbff','#e1ef86','#f4a8f3'][k];
      const linie=(x:number,y:number)=>[1.3*(x-achse+130)+links,1.3*y+40];
      const [X,Y]=linie(x,y),[U,W]=linie(u,w),[A,B]=linie(a,b);
      pfad+='<path d="M'+X+' '+Y+' Q'+(2*A-(X+U)/2)+' '+(2*B-(Y+W)/2)+' '+U+' '+W+'" stroke="'+farbe+'"/>';
      let d='';
      for(let j=0;j<=8;j++){
        const t=j/8, q=4*t*(1-t);
        const px=x+(u-x)*t+q*(a-(u+x)/2), py=y+(w-y)*t+q*(b-(w+y)/2);
        // Abbildung zwischen den benachbarten Ecken interpolieren.
        // Die Linie endet, wo die Bahn keinen Messpunkt mehr trägt.
        let summe=0, versatzX=0, versatzY=0;
        for(let i=0;i<f.count;i++){
          if(!f.getW(i) || (f.getZ(i)>.5)!==hinten) continue;
          const dx=achse+(hinten?-1:1)*(448*f.getX(i)-112)-px;
          const dy=72+464*f.getY(i)-py;
          const e=dx*dx+dy*dy;
          if(e>=36) continue;
          const gewicht=(36-e)**2;
          versatzX+=gewicht*(achse+(hinten?1:-1)*p[3*i]*1000/mm-px-dx);
          versatzY+=gewicht*(s.sohle-(p[3*i+1]-sohle)*1000/mm-py-dy);
          summe+=gewicht;
        }
        if(summe) {
          const [sx,sy]=linie(px+versatzX/summe,py+versatzY/summe);
          d+=(d?' L':'M')+(338+sx)+' '+sy;
        }
      }
      if(d) pfad+='<path d="'+d+'" stroke="'+farbe+'"/>';
    }
    const input=Buffer.from(`<svg width="2028" height="820" fill="none" stroke-width="1.5">${pfad}</svg>`);
    await sharp(ordner+'/ganz.jpg').composite([{input}]).jpeg({quality:96}).toFile(ordner+'/falten.jpg');
  }
  // D1841 · Bildvergleich in sRGB. Die Streuung bezieht sich auf
  // die fünf lokalen Mittel je Stoff, nicht auf einzelne Garnpixel.
  const bildpaar = await sharp(ordner + '/ganz.jpg').raw().toBuffer();
  const lagen: Record<string,number> = {Jacke:0,Kapuze:9,Tuch:13,Strick:1,Rippe:2,Hemd:3,Hose:4,Stiefel:5,Gurt:11,Tasche:12,Wolle:10};
  // Der Schnitt verdeckt z. B. einen Teil der Tasche. Nur ganze
  // Probeflächen des jeweiligen Stoffs zulassen, ohne die Farbe als
  // Auswahlkriterium zu verwenden. Versatz im Prüfprotokoll ausgeben.
  function stoffpunkt(name: string, x: number, y: number): Paar {
    const feld = x < 400 ? 0 : x < 800 ? 1 : 2;
    const {teil,b,h} = masken[feld], links = [110,442,823][feld];
    const px = Math.round((x-links)*1.3), py = Math.round(y*1.3);
    const passt = (u:number,v:number) => {
      if (u<2 || v<2 || 2*u+5>=b || 2*v+5>=h) return false;
      for(let j=-4;j<6;j++) for(let i=-4;i<6;i++)
        if (teil[(2*v+j)*b+2*u+i]!==1+lagen[name]) return false;
      return true;
    };
    if (passt(px,py)) return [x,y];
    let d = Infinity, ort: Paar | undefined;
    for(let j=-60;j<=60;j++) for(let i=-60;i<=60;i++) {
      if (i*i+j*j>=d || !passt(px+i,py+j)) continue;
      d=i*i+j*j;
      ort=[links+(px+i)/1.3,(py+j)/1.3];
    }
    if (!ort) throw Error('Keine freie Stoffprobe bei '+name+' '+x+','+y);
    console.log(name,x,y,'→', ...ort.map(v=>v.toFixed(1)));
    return ort;
  }
  const probe = (x: number, y: number, neu: boolean, kanal: number) => {
    const feld = x < 400 ? 0 : x < 800 ? 1 : 2;
    const ax = Math.round((x - [110,442,823][feld]) * 1.3) + feld*676 + (neu ? 338 : 0);
    const ay = Math.round(40 + y*1.3);
    let summe = 0;
    for (let j=-2;j<=2;j++) for(let i=-2;i<=2;i++)
      summe += bildpaar[3*((ay+j)*2028+ax+i)+kanal];
    return summe/25;
  };
  const zeilen = ['Stoff;Studie RGB;Streuung;Rechner RGB;Streuung;Abweichung je Kanal in %'];
  for (const [name,orte] of Object.entries(s.stoff)) {
    if (orte.length!==5) throw Error('Fünf Stoffproben erforderlich für '+name);
    const modell = orte.map(([x,y,u=x,v=y])=>stoffpunkt(name,u,v));
    const verteilung = (neu: boolean) => {
      const mittel = [], sigma = [];
      for(let k=0;k<3;k++) {
        const werte = orte.map(([x,y],i)=>probe(neu?modell[i][0]:x,neu?modell[i][1]:y,neu,k));
        const m = werte.reduce((a,b)=>a+b)/werte.length;
        mittel.push(m);
        sigma.push(Math.sqrt(werte.reduce((a,b)=>a+(b-m)**2,0)/werte.length));
      }
      return [mittel,sigma];
    };
    const [ziel,streuung]=verteilung(false), [ist,streuungNeu]=verteilung(true);
    const ab = ist.map((v,k)=>100*(v/ziel[k]-1));
    zeilen.push([name,...[ziel,streuung,ist,streuungNeu,ab].map(a=>a.map(v=>v.toFixed(1)).join(' '))].join(';'));
  }
  writeFileSync(ordner+'/farben.csv',zeilen.join('\n')+'\n');
  // D1845. Erste zwei Spalten aus der Lichtprobe der Leitung.
  // Lage in G150 für die Rechnerprobe angenähert, 44 px je Seite.
  // Der Rechner verwendet sein eigenes Licht, kein Abnahmenachweis.
  if (kleid) {
    const tabelle=['Ort;G150 x y;Studie RGB σ;Licht D1841 RGB σ;Rechner D1845 RGB σ'];
    const felder: [string,number,number,string,string][]=[
      ['Brust',275,162,'66 51 42 7.2','62 42 31 3.2'],
      ['Ärmel',312,177,'77 60 48 9.2','82 62 49 5.4'],
      ['Tuch',188,122,'89 81 67 14.4','92 78 59 7.0'],
      ['Riemen',247,165,'80 59 50 11.8','93 63 50 7.6'],
      ['Hemd',212,292,'90 73 58 18.8','103 77 58 2.7'],
      ['Pullover',243,223,'61 53 49 10.4','59 49 44 5.9'],
      ['Hose unten',203,455,'33 28 24 6.2','56 44 37 4.1'],
      ['Stiefelschaft',211,541,'62 49 41 16.5','79 60 47 22.5']
    ];
    for (const [name,x,y,ziel,vorher] of felder) {
      const b=44, skala=3.6, rgb=Buffer.alloc(3*b*b);
      male(vorn,{b,h:b,f:0,abstand:0,hoehe:sohle+(s.sohle-y)*mm/1000,quer:b/2+(s.vorn-x)*skala},rgb,1000*skala/mm);
      const m=[0,0,0], hell=[];
      for(let j=0;j<rgb.length;j+=3) {
        for(let k=0;k<3;k++) m[k]+=rgb[j+k]/(b*b);
        hell.push(.2126*rgb[j]+.7152*rgb[j+1]+.0722*rgb[j+2]);
      }
      const mittel=hell.reduce((a,b)=>a+b)/hell.length;
      const sigma=Math.sqrt(hell.reduce((a,b)=>a+(b-mittel)**2,0)/hell.length);
      tabelle.push([name,x+' '+y,ziel,vorher,[...m,sigma].map(v=>v.toFixed(1)).join(' ')].join(';'));
    }
    writeFileSync(ordner+'/lichtvergleich.csv',tabelle.join('\n')+'\n');
  }
  // G150 unten ohne eigene Maßangaben. Schätzung über die Falzbreite
  // (9 mm / 21 px), den Ärmel (107 mm / 220 px) und den Absatz
  // (32 px der Ganzfigur auf 192 px des Details). Links im Modell.
  const arm = scene.getObjectByName('lowerarm_l')!.getWorldPosition(v()).sub(schulter);
  const fuss = scene.getObjectByName('foot_l')!.getWorldPosition(v()).sub(schulter);
  await tafel('nah', 450, 480, 2, [
    ['Brust', vorn, s.vorn, 156, 74, 168, 179],
    ['Kapuze', hinten, s.hinten, 641, 602, 318, 422, [9 / 21, s.hinten, 119]],
    ['Ellenbogen links', ansicht(-Math.PI / 2), s.seite, 963, 602, 300, 422,
      [107 / 220, s.seite + arm.z * 1000 / mm, s.sohle - (arm.y - sohle) * 1000 / mm]],
    ['Flicken am Saum', hinten, s.hinten, 909, 198, 129, 138],
    ['Hose und Stiefel', hinten, s.hinten, 1266, 602, 270, 422,
      [32 * mm / 192, s.hinten + fuss.x * 1000 / mm - 5, 546]],
    ['Tasche', hinten, s.hinten, 833, 203, 112, 120],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wert = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; }, ordner = wert('--bild');
  const namen = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !['--bild', '--modell', '--stellung'].includes(l[i - 1]!)), fern = process.argv.includes('--fern');
  if(process.argv.includes('--haeutung')) await stoffreihe(ordner??'.cache/bilder/D1845',wert('--modell')??'public/figuren/held/gangkleid/w-waldlaeufer-fein.glb');
  else if (process.argv.includes('--stoffgang')) await stoffreihe(ordner ?? '.cache/bilder/D1840');
  // gliedmass.ts nutzt selbst stoffrand. Erst nach der Modulinitialisierung laden.
  else if (process.argv.includes('--gangkleid')) void gangtafel(ordner ?? '.cache/bilder/D1845', wert('--modell'));
  else for (const n of namen.length ? namen : Object.keys(VORLAGEN)) {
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
