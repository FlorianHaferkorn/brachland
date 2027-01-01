/**
 * BRACHLAND — Erlöste, die noch etwas tragen (D1802, D1803; Regeln in `spiel/liegende.ts`)
 *
 * Gezeichnet wird das Tier mit derselben Puppe und demselben letzten Bild wie im Kampf, damit beim Kampfende nichts springt.
 * Arten ohne Kampfgestalt (Kleintiere) liegen als Weltmodell auf der Seite. Ist alles genommen, bleibt es, bis niemand hinsieht.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { HoehenFeld } from '../world/lod.js';
import { LIEGEGRAS } from '../world/grasfluss.js';
import type { Liegender } from '../spiel/liegende.js';
import { useGelenktier } from '../scenes/Gelenktier.js';
import { useSpielbild } from '../scenes/spielbild.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { MOLCH, molchTat } from '../world/molch-bewegung.js';
import type { Kaempfer } from './echtzeit.js';
import { baueLiegenden, kampfartVon, kampfdatei } from './Kampfplatz.js';

/** Erst hinter der Kamera oder weit weg verschwindet ein leeres Tier (m). */
const FORT = { hinten: 25, weit: 150 };
const richtung = new THREE.Vector3(), weg = new THREE.Vector3();

const mitAlten = (liste: readonly Liegender[], alt: readonly Liegender[]) => [...liste, ...alt.filter(a => !liste.some(l => l.id === a.id))];

export function Liegende({ liste, feld }: { liste: readonly Liegender[]; feld: HoehenFeld }) {
  useLayoutEffect(() => () => LIEGEGRAS.leere(), []);
  const [da, setDa] = useState(liste);
  useEffect(() => setDa(alt => mitAlten(liste, alt)), [liste]);
  useSpielbild(({ camera }) => {
    if (da.length === liste.length) return;
    camera.getWorldDirection(richtung);
    const bleibt = da.filter(l => {
      if (liste.some(x => x.id === l.id)) return true;
      weg.set(l.x, camera.position.y, l.z).sub(camera.position);
      return weg.length() < FORT.hinten || (weg.length() < FORT.weit && weg.dot(richtung) > 0);
    });
    if (bleibt.length < da.length) setDa(bleibt);
  });
  // Neue zeichnet schon dieses Bild, sonst fehlte der Körper beim Kampfende einen Augenblick lang.
  return <>{mitAlten(liste, da).map(l => <Suspense key={l.id} fallback={null}><Koerper tier={l} feld={feld} /></Suspense>)}</>;
}

function Koerper({ tier, feld }: { tier: Liegender; feld: HoehenFeld }) {
  const art = kampfartVon(tier.kreatur), datei = art && kampfdatei(art);
  return datei ? <Gestalt tier={tier} feld={feld} datei={datei} /> : <Figur tier={tier} feld={feld} rig={null} />;
}

function Gestalt({ datei, ...p }: { tier: Liegender; feld: HoehenFeld; datei: string }) {
  const { scene, animations } = useGLTF(datei);
  const rig = useMemo(() => ({ scene, clips: animations }), [scene, animations]);
  return <Figur {...p} rig={rig} />;
}

function Figur({ tier, feld, rig }: { tier: Liegender; feld: HoehenFeld; rig: { scene: THREE.Object3D; clips: THREE.AnimationClip[] } | null }) {
  const { scene } = useGLTF(`/creatures/${tier.kreatur}.glb`);
  const { id, kreatur, x, z, blick } = tier;
  const koerper = useMemo(() => baueLiegenden({ id, kreatur, x, z, blick }, scene, rig, feld), [id, kreatur, x, z, blick, scene, rig, feld]);
  // Auch das geleerte Tier belastet den Boden bis zu seinem letzten Bild.
  useLayoutEffect(() => {
    if (!koerper?.mulde) return;
    const { id, stelle } = koerper.mulde;
    LIEGEGRAS.belege(id, stelle);
    return () => LIEGEGRAS.gibFrei(id, stelle);
  }, [koerper]);
  useEffect(() => () => koerper?.loese(), [koerper]);
  useSpielbild(({ camera }) => koerper?.abstand(camera.position));
  return koerper && (kreatur === 'myzelmolch' ? <Molch tier={koerper.kaempfer} feld={feld} ersatz={koerper.gruppe} />
    : <primitive object={koerper.gruppe} dispose={null} />);
}

/** Der Molch hat im Kampf sein eigenes Gelenktier (D763). */
function Molch({ tier, feld, ersatz }: { tier: Kaempfer; feld: HoehenFeld; ersatz: THREE.Object3D }) {
  const boden = trittflaeche(feld).hoehe, molch = useGelenktier(MOLCH, true, boden, false);
  useEffect(() => {
    if (!molch) return;
    const lage = { x: tier.x, y: trittflaeche(feld).hoehe(tier.x, tier.z), z: tier.z, kurs: tier.blick }, [tat, zeit] = molchTat(tier, 'Right');
    for (let i = 0; i < 20; i++) molch.zeichne(lage, 0.1, tat, zeit);
  }, [molch, tier, feld]);
  return <primitive object={molch?.objekt ?? ersatz} dispose={null} />;
}
