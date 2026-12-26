import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationClip } from 'three';
import { kimodoHaende, leereHaende } from './leerehaende.js';

/** Nur die ausdrücklich gewählte Probe lädt die zusätzliche Bank. Die
 * Aufnahmen für Stand und Sprint bleiben dabei an, D1335–1337 bleiben aus. */
export function aufnahmewahl(suche: string) {
  const adresse = new URLSearchParams(suche);
  const kimodo = adresse.get('kimodo') === '1', aufnahmen = kimodo || adresse.get('aufnahmen') !== '0';
  return {
    KIMODO: kimodo, AUFNAHMEN: aufnahmen,
    LEBENDIG: aufnahmen && !kimodo && adresse.get('lebendig') === '1',
    KAMPFSCHRITTE: aufnahmen && adresse.get('kampfschritte') === '1',
  };
}

export const { KIMODO, AUFNAHMEN, LEBENDIG, KAMPFSCHRITTE } = aufnahmewahl(typeof location === 'undefined' ? '' : location.search);
export const KIMODO_HELD = '/figuren/held/held-clips-kimodo.glb';
export const AUFNAHMEN_HELD = '/figuren/held/held-clips-aufnahmen.glb';
/** Name des ruhigen Stands der Spielfigur. */
export const STANDCLIP = AUFNAHMEN ? 'Auf_Stand' : 'Idle';

/** D1335: In Stand und Gang ohne Waffe sind die Hände locker; der Sprint bekommt einen gespiegelten rechten Arm. */
const ohneWaffe = (clips: AnimationClip[]): AnimationClip[] => !LEBENDIG ? clips
  : clips.map(c => c.name === 'Koerper_Sprint' ? leereHaende(c, true, LEBENDIG) : /^Auf_(Stand|Gang|Lauf)/.test(c.name) ? leereHaende(c, false, LEBENDIG && c.name.startsWith('Auf_Lauf')) : c);

type Clipdatei = { animations: AnimationClip[]; parser: { json: { animations?: { extras?: Record<string, unknown> }[] } } };
/** D1338: Der Lader des Spiels (three-stdlib in drei) lässt die `extras` der Clips fallen; Weg und Fußphase kommen darum aus dem JSON der Datei. */
export function mitWegtabelle({ animations, parser }: Clipdatei): AnimationClip[] {
  animations.forEach((clip, i) => {
    Object.assign(clip.userData, parser.json.animations?.[i]?.extras);
    // Ein Schlüssel je Wegmarke (tools/kimodoclips.mjs).
    clip.userData.beinspuren = new Map(clip.tracks.filter(t => /^(pelvis|thigh_|calf_)/.test(t.name)).map(t => [t.name,t.values]));
  });
  return animations;
}

/** Gemeinsamer Ladeweg für den Spiel- und Skelettlauf. */
export function kimodoBank(bestand: AnimationClip[], datei: Clipdatei) {
  return kimodoHaende([...bestand, ...mitWegtabelle(datei)], STANDCLIP);
}

/** Hängt die Aufnahmen an die Clips an, ohne einen gleichnamigen zu ersetzen. Ohne Schalter dieselbe Liste und kein Laden. */
export const nutzeAufnahmen: (vorgabe: AnimationClip[]) => AnimationClip[] = !AUFNAHMEN ? vorgabe => vorgabe
  : KIMODO ? vorgabe => {
    const aufnahmen = useGLTF(AUFNAHMEN_HELD).animations, kimodo = useGLTF(KIMODO_HELD) as unknown as Clipdatei;
    return useMemo(() => kimodoBank([...vorgabe, ...aufnahmen], kimodo), [vorgabe, aufnahmen, kimodo]);
  }
  : vorgabe => { const neu = useGLTF(AUFNAHMEN_HELD).animations; return useMemo(() => ohneWaffe([...vorgabe, ...neu]), [vorgabe, neu]); };

/** Der erste Doppelschritt eines Gangclips, zum Vermessen. Bei einem einzigen Schritt der Clip selbst. */
export function ersterZyklus(clip: AnimationClip, zyklen: number): AnimationClip {
  return zyklen > 1 ? new AnimationClip(`${clip.name}#1`, clip.duration / zyklen, clip.tracks) : clip;
}

/** D1336: Knochen, die beim Stehenbleiben länger auspendeln als der übrige Körper. */
export const ARMKNOCHEN: ReadonlySet<string> = new Set(['clavicle', 'upperarm', 'lowerarm', 'hand'].flatMap(n => [`${n}_l`, `${n}_r`]));
