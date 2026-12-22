/** D763/D764: Myzelmolch und K7 mit Gelenken in Welt und Kampf. Bis die Datei geladen ist, bleibt die bisherige Darstellung stehen. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { baueGelenktier, type Gelenkart, type Tierlage } from '../world/gelenktier.js';
import { baueZurueckweichen, WOLF_WEICHT } from '../world/zurueckweichen.js';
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

/**
 * `weichtVor` (D844) liefert je Bild die Person, vor der das Tier zurückweicht, oder `null`. `blick` (D845) liefert, wohin es schaut,
 * auch im Gehen, `steht` den Clip, in dem ein gesundes Tier steht (`AmWasser`). Ohne Angabe bleibt alles wie bisher.
 */
export function Gelenktier({ art, lauf, hoeheAn, befallen, skalierung, weichtVor, weichtUnter, frei, blick, steht, children }: {
  art: Gelenkart; lauf: Readonly<Tierlage>; hoeheAn: Boden; befallen: boolean; skalierung: number; children: ReactNode;
  /** Meter, ab denen es weicht; ohne Angabe gilt die Art (D868). */
  weichtUnter?: number;
  weichtVor?: () => { x: number; z: number } | null; frei?: (x: number, z: number) => boolean;
  blick?: () => { x: number; y?: number; z: number } | null; steht?: () => string | null;
}) {
  const pose = useGelenktier(art, true, hoeheAn, befallen);
  const scheu = useRef<{ lage: Tierlage; x: number; z: number; rueck: ReturnType<typeof baueZurueckweichen>['rueck'] } | null>(null);
  useFrame(({ camera }, dt) => {
    if (!pose) return;
    pose.setzeAbstand(camera.position.distanceTo(pose.objekt.position));
    const takt = Math.min(.1, dt);
    if (blick) pose.setzeBlick(blick()); if (steht) pose.setzeStand(steht());
    if (!weichtVor) { pose.zeichne(lauf, takt, undefined, 0, skalierung); return; }
    // Eigene Lage neben dem Lauf: Was das Tier gewichen ist, bleibt; geht es selbst weiter, geht der Versatz mit.
    const s = scheu.current ??= { lage: { ...lauf }, x: lauf.x, z: lauf.z, rueck: baueZurueckweichen({ ...WOLF_WEICHT, nah: weichtUnter ?? WOLF_WEICHT.nah }, frei).rueck };
    if (lauf.x !== s.x || lauf.z !== s.z) { s.lage.x += lauf.x - s.x; s.lage.z += lauf.z - s.z; s.lage.kurs = lauf.kurs; s.x = lauf.x; s.z = lauf.z; }
    const person = weichtVor(), weicht = s.rueck(s.lage, person, takt);
    pose.setzeScheu(weicht); if (weicht && person) pose.setzeBlick(person); else if (!blick) pose.setzeBlick(null);
    pose.zeichne(s.lage, takt, undefined, 0, skalierung);
  });
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}
