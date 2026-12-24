import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSpielbild } from './spielbild.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mitFreigabe } from '../world/bildspeicher.js';
import { TIERFEIN } from '../world/gelenktier.js';
import { FUCHSMASS, baueSpuerfuchsBewegung, type SpuerfuchsLauf } from '../world/spuerfuchs-bewegung.js';

let vorlage: Promise<GLTF> | undefined;
const DATEI = TIERFEIN ? '/creatures/spuerfuchs-marionette.glb' : '/creatures/spuerfuchs-endwirt.glb';
type Boden = (x: number, z: number) => number;

/** Nur der lokale Endwirt lädt das Skelett. Geometrie und Material gehören beiden Ansichten gemeinsam. */
export function useMarionette(aktiv: boolean, hoeheAn: Boden) {
  const boden = useRef(hoeheAn);
  boden.current = hoeheAn;
  type Pose = ReturnType<typeof baueSpuerfuchsBewegung>;
  const [pose, setPose] = useState<Pose | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let offen = true, rig: Pose | undefined;
    vorlage ??= mitFreigabe(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)).loadAsync(DATEI).catch(fehler => {
      vorlage = undefined;
      throw fehler;
    });
    void vorlage.then(modell => {
      if (!offen) return;
      rig = baueSpuerfuchsBewegung(modell, FUCHSMASS, (x, z) => boden.current(x, z));
      setPose(rig);
    }).catch(fehler => {
      if (offen) console.warn('Ersatzdarstellung für die Marionette', fehler);
    });
    return () => { offen = false; rig?.loese(); };
  }, [aktiv]);
  return aktiv ? pose : null;
}

export function Marionette({ lauf, hoeheAn, children }: {
  lauf: Readonly<SpuerfuchsLauf>; hoeheAn: Boden; children: ReactNode;
}) {
  const pose = useMarionette(true, hoeheAn);
  useSpielbild(({ camera }, dt) => {
    if (!pose) return;
    pose.setzeAbstand(camera.position.distanceTo(pose.objekt.position));
    pose.zeichne(lauf, Math.min(.1, dt));
  });
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}
