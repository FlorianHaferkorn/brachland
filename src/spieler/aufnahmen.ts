import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationClip } from 'three';
import { leereHaende } from './leerehaende.js';

const adresse = (name: string): string | null => typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(name);

/** D1331: Bewegungen aus echten Aufnahmen (100STYLE), umgerechnet mit `tools/aufnahmeclips.mjs`. Vorgabe seit D1334, `?aufnahmen=0` zeigt den alten Stand. */
export const AUFNAHMEN = adresse('aufnahmen') !== '0';
/** D1335: Nachschwung von Waffen und Händen, Neigung nach Antritt und Bremsen, ungleiche Schritte. Vorgabe aus, `?lebendig=1` schaltet ein. */
export const LEBENDIG = AUFNAHMEN && adresse('lebendig') === '1';
/** D1333: Schritte im Kampf in Laufrichtung, Blick beim Ziel. Vorgabe aus, `?kampfschritte=1` schaltet sie ein. */
export const KAMPFSCHRITTE = AUFNAHMEN && adresse('kampfschritte') === '1';
export const AUFNAHMEN_HELD = '/figuren/held/held-clips-aufnahmen.glb';
/** Name des ruhigen Stands der Spielfigur. */
export const STANDCLIP = AUFNAHMEN ? 'Auf_Stand' : 'Idle';

/** D1335: In Stand und Gang ohne Waffe sind die Hände locker; der Sprint bekommt einen gespiegelten rechten Arm. */
const ohneWaffe = (clips: AnimationClip[]): AnimationClip[] => !LEBENDIG ? clips
  : clips.map(c => c.name === 'Koerper_Sprint' ? leereHaende(c, true, LEBENDIG) : /^Auf_(Stand|Gang|Lauf)/.test(c.name) ? leereHaende(c, false, LEBENDIG && c.name.startsWith('Auf_Lauf')) : c);

/** Hängt die Aufnahmen an die Clips an, ohne einen gleichnamigen zu ersetzen. Ohne Schalter dieselbe Liste und kein Laden. */
export const nutzeAufnahmen: (vorgabe: AnimationClip[]) => AnimationClip[] = !AUFNAHMEN ? vorgabe => vorgabe
  : vorgabe => { const neu = useGLTF(AUFNAHMEN_HELD).animations; return useMemo(() => ohneWaffe([...vorgabe, ...neu]), [vorgabe, neu]); };

/** Der erste Doppelschritt eines Gangclips, zum Vermessen. Bei einem einzigen Schritt der Clip selbst. */
export function ersterZyklus(clip: AnimationClip, zyklen: number): AnimationClip {
  return zyklen > 1 ? new AnimationClip(`${clip.name}#1`, clip.duration / zyklen, clip.tracks) : clip;
}

/** D1336: Knochen, die beim Stehenbleiben länger auspendeln als der übrige Körper. */
export const ARMKNOCHEN: ReadonlySet<string> = new Set(['clavicle', 'upperarm', 'lowerarm', 'hand'].flatMap(n => [`${n}_l`, `${n}_r`]));
