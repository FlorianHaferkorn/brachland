import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSpielbild } from './spielbild.js';
import { GANGPROBE } from '../world/gangprobe.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mitFreigabe } from '../world/bildspeicher.js';
import { TIERFEIN, teileSkelett } from '../world/gelenktier.js';
import { ziehHaare } from '../world/haarzug.js';
import { FUCHSMASS, baueSpuerfuchsBewegung, type SpuerfuchsLauf } from '../world/spuerfuchs-bewegung.js';

let vorlage: Promise<GLTF> | undefined;
const DATEI = TIERFEIN ? '/creatures/spuerfuchs-marionette.glb' : '/creatures/spuerfuchs-endwirt.glb';
type Boden = (x: number, z: number) => number;

/**
 * Der Fuchs mit seinem Gang. D995: Alle Netze teilen ein Skelett wie beim Wolf (D858). Sonst laden die Haarkarten, die keinen Schatten werfen,
 * ihre Knochentextur mitten im Hauptbild hoch, und die Grafikkarte muss das Bild dafür unterbrechen. Am Bild ändert das nichts.
 */
export function baueFuchs(vorlage: Parameters<typeof baueSpuerfuchsBewegung>[0], hoeheAn: Boden) {
  ziehHaare(vorlage.scene);
  const pose = baueSpuerfuchsBewegung(vorlage, FUCHSMASS, hoeheAn);
  teileSkelett(pose.objekt);
  // Haar zuerst (D972): `ziehHaare` setzt die Reihenfolge nur bei gepackten Karten, die des Fuchses stehen fertig in der Datei. Ein Gewinn ist hier nicht belegt.
  pose.objekt.traverse(o => { if (o.name === 'Haare') o.renderOrder = -1; });
  return pose;
}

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
      rig = baueFuchs(modell, (x, z) => boden.current(x, z));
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
  useEffect(() => { if (GANGPROBE) pose?.pruefeGang(GANGPROBE); }, [pose]);
  useSpielbild(({ camera }, dt) => {
    if (!pose) return;
    pose.setzeAbstand(camera.position.distanceTo(pose.objekt.position));
    pose.zeichne(lauf, Math.min(.1, dt));
  });
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}
