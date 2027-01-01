/**
 * Leben im Gesicht der Brachgängerin (D760, D773): Lidschlag, kleine Blicksprünge, Ausdrücke. Das Kopfnetz trägt dafür die
 * Formen `Lidschluss`, `BlickSeite`, `BlickHoch` (1 = 12 Grad) und `Laecheln`, `Ernst`, `Sorge`, bei der Magd auch `Lippen` (zusammengepresst, D920); Modelle ohne Lidschluss liefern `null`,
 * fehlende andere Formen bleiben still. Zu geht das Lid in rund 0,09 s, auf in 0,16 s, Pausen 2,4–6 s (Mensch: 10–20 Schläge je Minute).
 * D934: `Offen` und `Rund` bewegen den Mund zum gezeigten Satz, siehe `sprechen.ts`.
 */
import * as THREE from 'three';
import BLICK from '../../content/blick.json';
import { baueBlickregel, type Blickart, type Winkel } from './blickregel.js';
import { baueSprechen } from './sprechen.js';

const ZU = .09, HALT = .03, AUF = .16;
/** Blicksprung (Sakkade): 40 ms, danach ruht der Blick 0,7–3,2 s. Meist unter 4 Grad, selten bis 9 (Anteile von 12 Grad). */
const SPRUNG = .04, RUHE = [.7, 2.5] as const, KLEIN = .3, WEIT = .75, SELTEN = .16;
export type Ausdruck = 'Laecheln' | 'Ernst' | 'Sorge' | 'Lippen';
const AUSDRUECKE: readonly Ausdruck[] = ['Laecheln', 'Ernst', 'Sorge', 'Lippen'];
/** D1809: Blick und Lidschlag nach gemessenen Zeiten, bis zur Abnahme durch Flo aus. */
export const blickGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('blick') === '1';
export const BLICK_AN = typeof location !== 'undefined' && blickGewaehlt(location.search);
/** Eigenart einer Figur, `null` lässt die bisherige Regel laufen. */
export const blickart = (id: string | undefined, an = BLICK_AN): Blickart | null => an ? (BLICK.figuren as Record<string, Blickart>)[id ?? ''] ?? BLICK.sonst : null;
/** Die Formen `BlickSeite` und `BlickHoch` stehen bei 1 auf 12 Grad, `BlickSeite` nach −x. */
const FORMGRAD = 12;

/** Richtung vom Auge zu einem Punkt der Welt, im Kopf der Figur (Grad, nach +x und oben). */
export function baueZielwinkel(figur: THREE.Object3D): ((punkt: THREE.Vector3) => Winkel) | null {
  let kopf: THREE.Object3D | undefined; const ruhe = new THREE.Quaternion(), q = new THREE.Quaternion(), p = new THREE.Vector3(), auge = new THREE.Vector3();
  figur.traverse(o => { const m = o as THREE.SkinnedMesh; if (kopf || !m.isSkinnedMesh) return; const i = m.skeleton.bones.findIndex(b => b.name === 'Head'); if (i < 0) return; kopf = m.skeleton.bones[i]; m.skeleton.boneInverses[i]!.decompose(p, ruhe, auge); });
  if (!kopf) return null; const k = kopf;
  return punkt => {
    k.getWorldQuaternion(q).multiply(ruhe); auge.set(0, .07, -.07).applyQuaternion(q).add(k.getWorldPosition(p));
    p.copy(punkt).sub(auge).applyQuaternion(q.invert());
    return [Math.atan2(p.x, -p.z) * 180 / Math.PI, Math.atan2(p.y, Math.hypot(p.x, p.z)) * 180 / Math.PI];
  };
}

const weich = (t: number) => t * t * (3 - 2 * t);

/** Lidschluss (0 offen … 1 zu) zu einer Zeit nach Beginn des Schlags. */
export function lidform(t: number): number {
  if (t <= 0 || t >= ZU + HALT + AUF) return 0;
  if (t < ZU) return weich(t / ZU);
  return t < ZU + HALT ? 1 : 1 - weich((t - ZU - HALT) / AUF);
}

export function baueLidschlag(figur: THREE.Object3D, zufall: () => number = Math.random, art: Blickart | null = null) {
  const formen = new Map<string, { werte: number[]; i: number }[]>();
  figur.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.morphTargetInfluences) return;
    for (const [name, i] of Object.entries(m.morphTargetDictionary ?? {})) {
      const l = formen.get(name) ?? []; l.push({ werte: m.morphTargetInfluences, i }); formen.set(name, l);
    }
  });
  if (!formen.has('Lidschluss')) return null;
  const setze = (name: string, w: number) => { for (const l of formen.get(name) ?? []) l.werte[l.i] = w; };
  let zeit = -2.4, bisSprung = 1.2, seitSprung = 1, zoegernd = 0, bisRegung = -1;
  const von = [0, 0], nach = [0, 0], jetzt = [0, 0], ist = new Map<Ausdruck, number>(), soll = new Map<Ausdruck, number>(), mund = baueSprechen();
  const regel = art && baueBlickregel(art, zufall), zielwinkel = regel && baueZielwinkel(figur);
  return {
    /** Wählt einen Ausdruck für ein Gespräch, `null` entspannt das Gesicht. Der Wechsel dauert rund eine halbe Sekunde. */
    zeige(ausdruck: Ausdruck | null, staerke = 1) {
      for (const a of AUSDRUECKE) soll.set(a, a === ausdruck ? staerke : 0);
    },
    /** Wegsehen: Der Blick geht für `dauer` Sekunden zur Seite (−1 … 1) und in die Höhe, danach kehrt er zur Mitte zurück. */
    sieh(seite: number, hoch = 0, dauer = 1.6) {
      if (regel) { regel.sieh(-seite * FORMGRAD, hoch * FORMGRAD, dauer); return; }
      von[0] = jetzt[0]; von[1] = jetzt[1]; nach[0] = seite; nach[1] = hoch; seitSprung = 0; bisSprung = dauer;
      if (Math.hypot(nach[0] - von[0], nach[1] - von[1]) > .45 && zeit < -.3) zeit = 0;
    },
    /** Kurzes Zögern vor einer Antwort: Blick senken, Lidschlag, Lippen zusammenpressen, dann löst sich beides. */
    zoegere(dauer = 1.1) { this.sieh(.12, -.6, dauer); soll.set('Lippen', .8); zoegernd = dauer; },
    /** Spricht einen Satz, nach dem Zögern. `null` schliesst den Mund. */
    sprich(satz: string | null) { mund.beginne(satz, Math.max(.15, zoegernd)); },
    /** `gespraech`: Die Figur spricht gerade mit der Spielfigur. Sie zögert kurz vor dem ersten Satz, danach geht alle 5 bis 10 s der Blick weg oder sie zögert noch einmal (D920). */
    schritt(dt: number, gespraech = false, gegenueber?: THREE.Vector3) {
      if (!gespraech) bisRegung = -1;
      else if (bisRegung < 0) { bisRegung = 5 + 5 * zufall(); this.zoegere(); }
      else if ((bisRegung -= dt) <= 0) { bisRegung = 5 + 5 * zufall(); if (regel) { if (zufall() < .5) this.zoegere(.9); } else if (mund.spricht || zufall() < .6) this.sieh(zufall() < .5 ? -.7 : .7, -.25, 1 + .8 * zufall()); else this.zoegere(.9); }
      if (zoegernd > 0 && (zoegernd -= dt) <= 0) soll.set('Lippen', 0);
      if (regel) {
        const b = regel.schritt(dt, gegenueber && zielwinkel ? zielwinkel(gegenueber) : null);
        setze('Lidschluss', b.lid); setze('BlickSeite', -b.seite / FORMGRAD); setze('BlickHoch', b.hoch / FORMGRAD);
      } else {
      zeit += dt; bisSprung -= dt; seitSprung += dt;
      if (zeit >= ZU + HALT + AUF) zeit = -(2.4 + 3.6 * zufall());
      if (bisSprung <= 0) {
        // Nach einem Ausflug kehrt der Blick zur Mitte zurück, sonst starrte die Figur an der Kamera vorbei.
        const fern = Math.hypot(nach[0], nach[1]) > KLEIN, weite = fern ? 0 : zufall() > 1 - SELTEN ? WEIT : KLEIN, winkel = 2 * Math.PI * zufall();
        von[0] = jetzt[0]; von[1] = jetzt[1]; nach[0] = weite * Math.cos(winkel) * zufall(); nach[1] = .5 * weite * Math.sin(winkel) * zufall();
        seitSprung = 0; bisSprung = RUHE[0] + RUHE[1] * zufall();
        // Weite Sprünge begleitet beim Menschen meist ein Lidschlag.
        if (Math.hypot(nach[0] - von[0], nach[1] - von[1]) > .45 && zeit < -.3) zeit = 0;
      }
      const t = weich(Math.min(1, seitSprung / SPRUNG));
      for (const k of [0, 1]) jetzt[k] = von[k] + (nach[k] - von[k]) * t;
      setze('Lidschluss', lidform(zeit)); setze('BlickSeite', jetzt[0]); setze('BlickHoch', jetzt[1]);
      }
      const m = mund.schritt(dt); setze('Offen', m.offen); setze('Rund', m.rund);
      for (const a of AUSDRUECKE) {
        const w = ist.get(a) ?? 0, z = soll.get(a) ?? 0;
        if (w === z) continue;
        const n = Math.abs(z - w) < .002 ? z : w + (z - w) * (1 - Math.exp(-dt / .16));
        ist.set(a, n); setze(a, n);
      }
    },
  };
}
