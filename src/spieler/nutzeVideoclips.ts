import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { AnimationClip } from 'three';
import { ERGEBEN, KAMPFBILD } from '../kampf/kampfbild.js';
import { mitVideoclips, VIDEOCLIPS } from './videoclips.js';

/** D953: die Clips der Vorgabe, mit `?videoclips=1` die aus `datei` darüber. Ohne Schalter dieselbe Liste und kein Laden. D957: `?kampfbild=1` allein nimmt daraus nur die erhobenen Hände. */
export const nutzeVideoclips: (vorgabe: AnimationClip[], datei: string) => AnimationClip[] = !VIDEOCLIPS && !KAMPFBILD ? vorgabe => vorgabe
  : (vorgabe, datei) => { const neu = useGLTF(datei).animations; return useMemo(() => mitVideoclips(vorgabe, VIDEOCLIPS ? neu : neu.filter(c => c.name === ERGEBEN || c.name.startsWith('Gegner_'))), [vorgabe, neu]); };
