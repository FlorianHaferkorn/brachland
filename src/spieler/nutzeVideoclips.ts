import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { AnimationClip } from 'three';
import { ERGEBEN, KAMPFBILD } from '../kampf/kampfbild.js';
import { mitVideoclips, VIDEOCLIPS } from './videoclips.js';

/** D953: die alten Clips, darüber die aus `datei`. Mit `?videoclips=0&kampfbild=0` dieselbe Liste und kein Laden. D957: das Kampfbild allein nimmt daraus nur die erhobenen Hände. */
export const nutzeVideoclips: (vorgabe: AnimationClip[], datei: string) => AnimationClip[] = !VIDEOCLIPS && !KAMPFBILD ? vorgabe => vorgabe
  : (vorgabe, datei) => { const neu = useGLTF(datei).animations; return useMemo(() => mitVideoclips(vorgabe, VIDEOCLIPS ? neu : neu.filter(c => c.name === ERGEBEN || c.name.startsWith('Gegner_'))), [vorgabe, neu]); };
