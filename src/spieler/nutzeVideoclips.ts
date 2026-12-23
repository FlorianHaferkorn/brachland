import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { AnimationClip } from 'three';
import { mitVideoclips, VIDEOCLIPS } from './videoclips.js';

/** D953: die Clips der Vorgabe, mit `?videoclips=1` die aus `datei` darüber. Ohne Schalter dieselbe Liste und kein Laden. */
export const nutzeVideoclips: (vorgabe: AnimationClip[], datei: string) => AnimationClip[] = !VIDEOCLIPS ? vorgabe => vorgabe
  : (vorgabe, datei) => { const neu = useGLTF(datei).animations; return useMemo(() => mitVideoclips(vorgabe, neu), [vorgabe, neu]); };
