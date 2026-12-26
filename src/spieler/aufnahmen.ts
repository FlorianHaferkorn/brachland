import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationClip } from 'three';

/** D1331: Bewegungen aus echten Aufnahmen (100STYLE), umgerechnet mit `tools/aufnahmeclips.mjs`. Vorgabe aus, `?aufnahmen=1` schaltet sie ein. */
export const AUFNAHMEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('aufnahmen') === '1';
export const AUFNAHMEN_HELD = '/figuren/held/held-clips-aufnahmen.glb';
/** Name des ruhigen Stands der Spielfigur. */
export const STANDCLIP = AUFNAHMEN ? 'Auf_Stand' : 'Idle';

/** Hängt die Aufnahmen an die Clips an, ohne einen gleichnamigen zu ersetzen. Ohne Schalter dieselbe Liste und kein Laden. */
export const nutzeAufnahmen: (vorgabe: AnimationClip[]) => AnimationClip[] = !AUFNAHMEN ? vorgabe => vorgabe
  : vorgabe => { const neu = useGLTF(AUFNAHMEN_HELD).animations; return useMemo(() => [...vorgabe, ...neu], [vorgabe, neu]); };

/** Der erste Doppelschritt eines Gangclips, zum Vermessen. Bei einem einzigen Schritt der Clip selbst. */
export function ersterZyklus(clip: AnimationClip, zyklen: number): AnimationClip {
  return zyklen > 1 ? new AnimationClip(`${clip.name}#1`, clip.duration / zyklen, clip.tracks) : clip;
}
