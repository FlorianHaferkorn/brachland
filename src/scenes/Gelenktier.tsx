/** D763/D764: Myzelmolch und K7 mit Gelenken in Welt und Kampf. Bis die Datei geladen ist, bleibt die bisherige Darstellung stehen. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { baueGelenktier, type Gelenkart, type Tierlage } from '../world/gelenktier.js';
import { MOLCH } from '../world/molch-bewegung.js';
import { WOLF_IM_SPIEL } from '../world/wolf-bewegung.js';

/** Arten, die in der Welt mit Gelenken laufen. */
export const GELENKARTEN: Readonly<Record<string, Gelenkart>> = { myzelmolch: MOLCH, 'k7-wolf': WOLF_IM_SPIEL };
const vorlagen = new Map<string, Promise<GLTF>>();
function ladeVorlage(datei: string) {
  let v = vorlagen.get(datei);
  if (!v) {
    v = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(datei).catch(fehler => { vorlagen.delete(datei); throw fehler; });
    vorlagen.set(datei, v);
  }
  return v;
}
type Boden = (x: number, z: number) => number;

export function useGelenktier(art: Gelenkart, aktiv: boolean, hoeheAn: Boden, befallen = true) {
  const boden = useRef(hoeheAn);
  boden.current = hoeheAn;
  const [pose, setPose] = useState<ReturnType<typeof baueGelenktier> | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let offen = true, eigene: ReturnType<typeof baueGelenktier> | undefined;
    void ladeVorlage(art.datei).then(modell => {
      if (!offen) return;
      eigene = baueGelenktier(art, modell, (x, z) => boden.current(x, z));
      setPose(eigene);
    }).catch(fehler => { if (offen) console.warn('Ersatzdarstellung: ' + art.name, fehler); });
    return () => { offen = false; eigene?.loese(); setPose(null); };
  }, [aktiv, art]);
  useEffect(() => { pose?.setzeBefall(befallen); }, [pose, befallen]);
  return pose;
}

export function Gelenktier({ art, lauf, hoeheAn, befallen, skalierung, children }: {
  art: Gelenkart; lauf: Readonly<Tierlage>; hoeheAn: Boden; befallen: boolean; skalierung: number; children: ReactNode;
}) {
  const pose = useGelenktier(art, true, hoeheAn, befallen);
  useFrame(({ camera }, dt) => {
    if (!pose) return;
    pose.setzeAbstand(camera.position.distanceTo(pose.objekt.position));
    pose.zeichne(lauf, Math.min(.1, dt), undefined, 0, skalierung);
  });
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}
