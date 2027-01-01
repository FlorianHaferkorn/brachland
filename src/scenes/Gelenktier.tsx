/** D763/D764: Myzelmolch und K7 mit Gelenken in Welt und Kampf. Bis die Datei geladen ist, bleibt die bisherige Darstellung stehen. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAuftritt } from './Fussspuren.js';
import { useSpielbild } from './spielbild.js';
import { GANGPROBE } from '../world/gangprobe.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mitFreigabe } from '../world/bildspeicher.js';
import { baueGelenktier, TIERFEIN, TIERGANG_AN, type Gelenkart, type Tierlage } from '../world/gelenktier.js';
import { ziehHaareSanft } from '../world/haarzug.js';
import { baueZurueckweichen, WOLF_WEICHT } from '../world/zurueckweichen.js';
import { KEILER_FEIN } from '../world/keiler-bewegung.js';
import { MOLCH } from '../world/molch-bewegung.js';
import { WOLF_IM_SPIEL } from '../world/wolf-bewegung.js';
import type { Spiegel } from '../world/tierwasser.js';
import { mitVideoclips } from '../spieler/videoclips.js';

/** Arten, die in der Welt mit Gelenken laufen. */
export const GELENKARTEN: Readonly<Record<string, Gelenkart>> = { myzelmolch: MOLCH, 'k7-wolf': WOLF_IM_SPIEL, ...(TIERFEIN && TIERGANG_AN ? { wurzelkeiler: KEILER_FEIN } : {}) };
const vorlagen = new Map<string, Promise<GLTF>>();
function ladeVorlage({ datei, clips }: Gelenkart) {
  let v = vorlagen.get(datei);
  if (!v) {
    const lader = mitFreigabe(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
    v = Promise.all([lader.loadAsync(datei), clips ? lader.loadAsync(clips) : null]).then(async ([modell, neu]) => {
      await ziehHaareSanft(modell.scene); if (neu) modell.animations = mitVideoclips(modell.animations, neu.animations); return modell;
    }).catch(fehler => { vorlagen.delete(datei); throw fehler; });
    vorlagen.set(datei, v);
  }
  return v;
}
type Boden = (x: number, z: number) => number;

export function useGelenktier(art: Gelenkart, aktiv: boolean, hoeheAn: Boden, befallen = true) {
  const boden = useRef(hoeheAn), krank = useRef(befallen);
  boden.current = hoeheAn; krank.current = befallen;
  const [pose, setPose] = useState<ReturnType<typeof baueGelenktier> | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let offen = true, eigene: ReturnType<typeof baueGelenktier> | undefined;
    void ladeVorlage(art).then(modell => {
      if (!offen) return;
      // Gleich im richtigen Zustand: Krank gebaut und danach geheilt, schüttelte ein längst gereinigtes Tier den Befall noch einmal ab.
      eigene = baueGelenktier(art, modell, (x, z) => boden.current(x, z), krank.current);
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
export function Gelenktier({ kreatur, art, lauf, hoeheAn, befallen, skalierung, weichtVor, weichtUnter, frei, blick, steht, wasser, children }: {
  kreatur: string; art: Gelenkart; lauf: Readonly<Tierlage>; hoeheAn: Boden; befallen: boolean; skalierung: number; children: ReactNode;
  /** Meter, ab denen es weicht; ohne Angabe gilt die Art (D868). */
  weichtUnter?: number;
  weichtVor?: () => { x: number; z: number } | null; frei?: (x: number, z: number) => boolean;
  blick?: () => { x: number; y?: number; z: number } | null; steht?: () => string | null;
  /** D1310: Höhe des Wassers, an Land `undefined`; darin schwimmt, wer es kann. */
  wasser?: Spiegel;
}) {
  const pose = useGelenktier(art, true, hoeheAn, befallen);
  useEffect(() => { if (GANGPROBE) pose?.pruefeGang(GANGPROBE); }, [pose]);
  const auftritt = useAuftritt(kreatur);
  const spur = useMemo(() => auftritt && pose?.spur(auftritt), [pose, auftritt]);
  const scheu = useRef<{ von: Readonly<Tierlage>; lage: Tierlage; x: number; z: number; rueck: ReturnType<typeof baueZurueckweichen>['rueck'] } | null>(null);
  useSpielbild(({ camera }, dt) => {
    if (!pose) return;
    pose.setzeAbstand(camera.position.distanceTo(pose.objekt.position));
    const takt = Math.min(.1, dt);
    pose.setzeWasser(wasser ?? null);
    if (blick) pose.setzeBlick(blick()); if (steht) pose.setzeStand(steht());
    if (!weichtVor) { scheu.current = null; pose.zeichne(lauf, takt, undefined, 0, skalierung, spur); return; }
    // Eigene Lage neben dem Lauf: Was das Tier gewichen ist, bleibt; geht es selbst weiter, geht der Versatz mit.
    // Ein neuer Lauf heisst: anderer Platz. Dann beginnt es dort ohne Versatz.
    if (scheu.current?.von !== lauf) scheu.current = null;
    const s = scheu.current ??= { von: lauf, lage: { ...lauf }, x: lauf.x, z: lauf.z, rueck: baueZurueckweichen({ ...WOLF_WEICHT, nah: weichtUnter ?? WOLF_WEICHT.nah }, frei).rueck };
    if (lauf.x !== s.x || lauf.z !== s.z) { s.lage.x += lauf.x - s.x; s.lage.z += lauf.z - s.z; s.lage.kurs = lauf.kurs; s.x = lauf.x; s.z = lauf.z; }
    const person = weichtVor(), weicht = s.rueck(s.lage, person, takt);
    pose.setzeScheu(weicht); if (weicht && person) pose.setzeBlick(person); else if (!blick) pose.setzeBlick(null);
    pose.zeichne(s.lage, takt, undefined, 0, skalierung, spur);
  });
  return pose ? <primitive object={pose.objekt} dispose={null} /> : children;
}

/** D734: Arten, deren Netze der Programmvorlauf beim Laden noch zeichnen muss. */
export const tiervorlauf = { offen: 0 };
/**
 * Zeichnet jede Gelenktierart beim Laden einmal winzig vor der Kamera, mit allen Stufen, Befall und Glanz. Sonst stand das Bild beim ersten
 * Auftauchen des Wolfs 0,24 bis 0,5 s. Die Stoffe gehören der Vorlage und gelten für jedes spätere Tier derselben Art.
 */
export function Tiervorlauf({ arten }: { arten: readonly Gelenkart[] }) {
  const [fertig, setFertig] = useState(0);
  useEffect(() => { tiervorlauf.offen = arten.length - fertig; return () => { tiervorlauf.offen = 0; }; }, [arten, fertig]);
  return <>{fertig < arten.length && <EinTiervorlauf key={arten[fertig].datei} art={arten[fertig]} weiter={() => setFertig(n => n + 1)} />}</>;
}
function EinTiervorlauf({ art, weiter }: { art: Gelenkart; weiter: () => void }) {
  const pose = useGelenktier(art, true, eben), bilder = useRef(0);
  useFrame(({ camera }) => {
    if (!pose) return;
    const o = pose.objekt;
    camera.getWorldDirection(o.position).multiplyScalar(12).add(camera.position); o.scale.setScalar(.001);
    o.traverse(n => { n.visible = true; });
    if (++bilder.current === 4) weiter();
  }, .9);
  return pose ? <primitive object={pose.objekt} dispose={null} /> : null;
}
const eben: Boden = () => 0;
