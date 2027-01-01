import { useMemo } from 'react';
import { MeshoptDecoder } from 'meshoptimizer';
import { useGLTF } from '@react-three/drei';
import { AnimationClip, MathUtils, Quaternion, Vector3 } from 'three';
import { gelenkclip } from './kimodogelenke.js';
import { stuetzbahnen } from './kimodostuetze.js';
import { kimodosprint } from './kimodosprint.js';
import { kimodolauf, laufarme, ruhemarken } from './kimodolauf.js';
import { kimodoHaende, leereHaende } from './leerehaende.js';

/** Nur die ausdrücklich gewählte Probe lädt die zusätzliche Bank. Die
 * Lasten und Hände nutzen die Federn aus D1335 auch bei Kimodo. */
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

type Clipdatei = { scene: import('three').Object3D; animations: AnimationClip[]; parser: { json: { animations?: { extras?: Record<string, unknown> }[] } } };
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
export function kimodoBank(bestand: AnimationClip[], datei: Clipdatei, start: Clipdatei, spruenge: AnimationClip[]) {
  const kim = mitWegtabelle(datei);
  for (const c of kim) c.userData.ruhe = ruhemarken(c,datei.scene);
  const trab = kim.find(c => c.name === 'Kim_Lauf')!;
  const lauf = kimodolauf(bestand.find(c => c.name === 'Auf_Lauf')!, trab, datei.scene);
  lauf.userData.ruhe = ruhemarken(lauf,datei.scene);
  const rechts = mitWegtabelle(start)[0].clone();
  rechts.name='Kim_AntrittR';
  rechts.userData=start.animations[0].userData;
  // Spiegelung an der Sagittalebene des Rigs. Links und rechts
  // tauschen, auch die Beckendrehung und die Wirbel mitnehmen.
  const antritt = new AnimationClip('Kim_Antritt',rechts.duration,rechts.tracks.map(t=>{
    const spur=t.clone();
    spur.name=t.name.replace(/_([lr])\./,(_,s)=>s==='l'?'_r.':'_l.');
    const n=spur.getValueSize();
    for(let i=0;i<spur.values.length;i+=n) {
      if(n===3) spur.values[i]*=-1;
      else { spur.values[i+1]*=-1; spur.values[i+2]*=-1; }
    }
    return spur;
  }));
  antritt.userData=rechts.userData;
  // Alle Spuren gemeinsam ab dem dritten Aufsatz an Auf_Lauf
  // anschließen. Dieselbe Phasenachse wie in Kimodoschritt.
  const spuren = new Map(lauf.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
  for (const [j,clip] of [antritt,rechts].entries()) {
    const m=clip.userData.schwung as {auf:number}[], ab=m[2].auf, bis=m[3].auf;
    const bahn=lauf.userData.bahn as number[][];
    for (const t of clip.tracks) {
      const kanal=spuren.get(t.name);
      if (!kanal) continue;
      for(let i=ab;i<t.times.length;i++){
        const phase=2-j/2+(i-ab)/((bis-ab)*2);
        const zeit=(phase-bahn[0][1])*lauf.duration/2%lauf.duration;
        const ziel=kanal.evaluate(zeit), u=MathUtils.smoothstep(i,ab,bis);
        if(t.getValueSize()===3) new Vector3().fromArray(t.values,i*3).lerp(new Vector3().fromArray(ziel),u).toArray(t.values,i*3);
        else new Quaternion().fromArray(t.values,i*4).slerp(new Quaternion().fromArray(ziel),u).toArray(t.values,i*4);
      }
    }
  }
  const hang = new AnimationClip('Kim_Trab',trab.duration,trab.tracks);
  hang.userData = trab.userData;
  const stand = bestand.find(c=>c.name===STANDCLIP)!;
  const wechsel = [...kim.filter(c=>c!==trab),hang].map(c=>laufarme(c,lauf,stand));
  // Die Axtspuren liegen in 16 Bit, ihre Drehungen sind dadurch bis
  // 1e-5 zu lang oder zu kurz. Der Mixer mischt so weiter und das
  // Becken verzerrt Kopf und Hand. Einmal beim Laden normieren.
  const dreh=new Quaternion();
  for(const c of spruenge) if(c.name.startsWith('Auf_Axt_')) for(const s of c.tracks)
    if(s.getValueSize()===4) for(let i=0;i<s.values.length;i+=4) dreh.fromArray(s.values,i).normalize().toArray(s.values,i);
  const quelle=spruenge.find(c=>c.name==='Auf_Sprint')!;
  const sprint=kimodosprint(lauf,quelle,datei.scene);
  lauf.userData.sprintdauer=quelle.duration;
  const knie=['l','r'].map(s=>quelle.tracks.find(t=>t.name==='calf_'+s+'.quaternion')!
    .InterpolantFactoryMethodLinear(new Float32Array(4)));
  lauf.userData.sprintknie=(seite:number,t:number)=>{
    const q=knie[seite].evaluate((t+quelle.duration)%quelle.duration);
    return 1-2*(q[0]**2+q[2]**2);
  };
  lauf.userData.stuetzbahnen=stuetzbahnen(lauf,sprint,datei.scene);
  const neu=[...wechsel,antritt,rechts,lauf,sprint].map(c=>gelenkclip(c,datei.scene));
  // Diese Spuren liegen während der Ein- und Ausblendung unter dem CMU-Sprung.
  const grund=bestand.filter(c=>c.name!=='Axt_Hieb' && c.name!=='Axt_Schwer').map(c=>/^Koerper_(Sprung|Landung)_/.test(c.name) ? gelenkclip(c,datei.scene) : c);
  return kimodoHaende([...grund, ...neu, ...spruenge], STANDCLIP);
}

/** Hängt die Aufnahmen an die Clips an, ohne einen gleichnamigen zu ersetzen. Ohne Schalter dieselbe Liste und kein Laden. */
export const nutzeAufnahmen: (vorgabe: AnimationClip[]) => AnimationClip[] = !AUFNAHMEN ? vorgabe => vorgabe
  : KIMODO ? vorgabe => {
    const aufnahmen = useGLTF(AUFNAHMEN_HELD).animations, kimodo = useGLTF(KIMODO_HELD) as unknown as Clipdatei;
    const start = useGLTF('/figuren/held/held-clips-antritt.glb',false,false,lader=>lader.setMeshoptDecoder(MeshoptDecoder)) as unknown as Clipdatei;
    const spruenge = useGLTF('/figuren/held/held-clips-sprung.glb',false,false,lader=>lader.setMeshoptDecoder(MeshoptDecoder)).animations;
    const schritte = useGLTF('/figuren/held/held-clips-schritt.glb',false,false,lader=>lader.setMeshoptDecoder(MeshoptDecoder)).animations;
    return useMemo(() => [...kimodoBank([...vorgabe, ...aufnahmen], kimodo, start, spruenge), ...schritte], [vorgabe, aufnahmen, kimodo, start, spruenge, schritte]);
  }
  : vorgabe => { const neu = useGLTF(AUFNAHMEN_HELD).animations; return useMemo(() => ohneWaffe([...vorgabe, ...neu]), [vorgabe, neu]); };

/** Der erste Doppelschritt eines Gangclips, zum Vermessen. Bei einem einzigen Schritt der Clip selbst. */
export function ersterZyklus(clip: AnimationClip, zyklen: number): AnimationClip {
  return zyklen > 1 ? new AnimationClip(`${clip.name}#1`, clip.duration / zyklen, clip.tracks) : clip;
}

/** D1336: Knochen, die beim Stehenbleiben länger auspendeln als der übrige Körper. */
export const ARMKNOCHEN: ReadonlySet<string> = new Set(['clavicle', 'upperarm', 'lowerarm', 'hand'].flatMap(n => [`${n}_l`, `${n}_r`]));
