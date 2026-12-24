/** D1067: hängt die Programmwache in den Bildablauf. Nach den Sichtbarkeitsregeln und vor dem Spiegelbild (0,5), nach dem Hauptbild (1) zurück. */
import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { ladezeit, meldeAufbau } from './ladezeit.js';
import { ANKUNFTSBLENDE } from './ankunftsblende.js';
import { PROGRAMMWACHE_AN, WACHPROTOKOLL_AN, programmwache } from '../world/programmwache.js';

function Wache() {
  useFrame(({ gl, scene, camera }) => {
    const jetzt = performance.now(), dunkel = ANKUNFTSBLENDE.zu;
    programmwache.schritt(gl, jetzt, dunkel || ladezeit() === null);
    programmwache.blendeAus(gl, scene, camera, jetzt, !PROGRAMMWACHE_AN);
    meldeAufbau('programme', programmwache.offen > 0);
    // Nach einem Ortswechsel bleibt es dunkel, bis auch die Programme des neuen Gebiets stehen.
    if (dunkel) ANKUNFTSBLENDE.meldeTeil('programme', programmwache.offen === 0);
  }, .45);
  useFrame(() => programmwache.blendeEin(), 1.05);
  useEffect(() => () => { programmwache.blendeEin(); meldeAufbau('programme', false); }, []);
  return null;
}

export const ProgrammwacheAmBild = () => PROGRAMMWACHE_AN || WACHPROTOKOLL_AN ? <Wache /> : null;
