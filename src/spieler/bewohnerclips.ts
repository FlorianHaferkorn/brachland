/**
 * BRACHLAND — Bewegungen der Bewohner mit eigenem Modell (D921)
 *
 * Die gemeinsame Clipbank schliesst rechts immer die Hand, dort liegt sonst die Waffe. Wer nichts trägt, stünde mit
 * geballter Faust da. Hier bekommt jeder Clip lockere Hände, und aus Gang und Stand wird je eine Fassung mit zwei Eimern
 * (Arme aus `Haltung_Eimer` der Clipbank, D924). Eigene Clips (Schöpfen, Waschen, Trinken) bringt das Modell mit, sie bleiben, wie sie sind.
 */
import * as THREE from 'three';
import { HALTUNG_EIMER } from './tragehaltung.js';

const FINGER = /^(?:thumb|index|middle|ring|pinky)_0\d_([lr])\.quaternion$/;
export const TRAGEND = '_Eimer';

const tausche = (clip: THREE.AnimationClip, name: string, spur: (t: THREE.KeyframeTrack) => THREE.KeyframeTrack) =>
  new THREE.AnimationClip(name, clip.duration, clip.tracks.map(spur));

/** Clipbank für ein Modell mit eigenen Clips. Ohne eigene Clips bleibt die Bank dieselbe. */
export function bewohnerClips(bank: THREE.AnimationClip[], eigene: THREE.AnimationClip[]): THREE.AnimationClip[] {
  if (!eigene.length) return bank;
  // Die linke Hand im Stand ist locker. Die Fingerachsen beider Seiten sind gespiegelt: (x, −y, −z, w).
  const locker = new Map<string, number[]>();
  for (const t of bank.find(c => c.name === 'Idle')?.tracks ?? []) if (FINGER.exec(t.name)?.[1] === 'l') locker.set(t.name, [...t.values.slice(0, 4)]);
  const lose = bank.map(c => tausche(c, c.name, t => {
    const seite = FINGER.exec(t.name)?.[1], q = seite && locker.get(t.name.replace(/_[lr]\./, '_l.'));
    return q ? new THREE.QuaternionKeyframeTrack(t.name, [0], seite === 'r' ? [q[0], -q[1], -q[2], q[3]] : q) : t;
  }));
  // Beine und Rumpf aus Gang oder Stand, Arme mit den Eimern: Ein voller Eimer schwingt kaum mit dem Schritt.
  const eimer = new Map(bank.find(c => c.name === HALTUNG_EIMER)?.tracks.map(t => [t.name, t] as const));
  const tragend = !eimer.size ? [] : ['Walk', 'Idle'].flatMap(n => {
    const c = lose.find(x => x.name === n);
    return c ? [tausche(c, n + TRAGEND, t => { const e = eimer.get(t.name); return e ? new THREE.QuaternionKeyframeTrack(t.name, [0], [...e.values.slice(0, 4)]) : t; })] : [];
  });
  return [...lose, ...eigene, ...tragend];
}

/** Tempo des Clips `Walk` in m/s, gemessen am Aufstandspunkt (`tests/gangclips.test.ts`). Bis D1202 rechnete der Tageslauf mit 1,43, und die Füße rutschten. */
export const WALK_MS = 1;

/** Seitlicher Abstand des linken abgestellten Eimers in Metern, wenn jemand mit eigenen Bewegungen daneben hockt: Bei 34 cm steckte die Schürze der Magd 6 cm tief darin (D928). */
export const EIMER_LINKS = .42;
/** Wie weit der rechte Eimer beim Schöpfen an der Hand hängt (0 = steht am Boden, 1 = in der Hand), nach der Clipzeit in Sekunden. */
export const eimerInHand = (t: number): number => { const s = (a: number, b: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); }; return s(.85, 1.15) * (1 - s(3.95, 4.3)); };

/** Welche Tätigkeit im Tagesablauf welchen Clip spielt, wie oft und wie schnell. Danach steht die Figur ruhig. */
export const TATCLIPS: Readonly<Record<string, { clip: string; mal: number; tempo: number }>> = {
  schoepfen: { clip: 'Koerper_Schoepfen', mal: 1, tempo: .75 },
  waschen: { clip: 'Koerper_Haendewaschen', mal: Infinity, tempo: .9 },
  schmecken: { clip: 'Koerper_Kosten', mal: 1, tempo: 1 },
};
