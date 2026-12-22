import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Mesh, MeshStandardMaterial } from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { FUCHSMASS, baueSpuerfuchsBewegung, type SpuerfuchsLauf } from '../world/spuerfuchs-bewegung.js';

let vorlage: Promise<GLTF> | undefined;
type Boden = (x: number, z: number) => number;

/** Nur der lokale Endwirt lädt das Skelett. Grundmodell und Texturen gehören beiden Ansichten gemeinsam. */
export function useMarionette(aktiv: boolean, hoeheAn: Boden) {
  const boden = useRef(hoeheAn);
  boden.current = hoeheAn;
  type Pose = ReturnType<typeof baueSpuerfuchsBewegung>;
  const [pose, setPose] = useState<Pose | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let offen = true, rig: Pose | undefined;
    vorlage ??= new GLTFLoader().loadAsync('/creatures/spuerfuchs-endwirt.glb').then(modell => {
      // Der glTF-Export verliert den Braunton des Blender-Knotens an den trockenen Hauträndern.
      modell.scene.traverse(objekt => {
        if (objekt instanceof Mesh && objekt.material instanceof MeshStandardMaterial
          && objekt.material.name === 'Abgestorbene trockene Hautflecken') {
          objekt.material.color.setRGB(.29, .18, .12);
        }
      });
      return modell;
    }).catch(fehler => {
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
  useFrame((_, dt) => pose?.zeichne(lauf, Math.min(.1, dt)));
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}
