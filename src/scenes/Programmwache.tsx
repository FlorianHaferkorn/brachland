/** D1067: hängt die Programmwache in den Bildablauf. Nach den Sichtbarkeitsregeln und vor dem Spiegelbild (0,5), nach dem Hauptbild (1) zurück. */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ladezeit, meldeAufbau } from './ladezeit.js';
import { ANKUNFTSBLENDE } from './ankunftsblende.js';
import { PROGRAMMWACHE_AN, WACHPROTOKOLL_AN, programmwache } from '../world/programmwache.js';

function Wache() {
  const vorher = useRef<boolean | null>(null);
  useFrame(({ gl, scene, camera }) => {
    const jetzt = performance.now(), dunkel = ANKUNFTSBLENDE.zu;
    programmwache.schritt(gl, jetzt, dunkel || ladezeit() === null);
    // D1096: Hinter einem offenen Fenster wacht sie immer, sonst stünde die Figurwahl beim Übersetzen bis zu 5 s.
    const wacht = PROGRAMMWACHE_AN || programmwache.bedienbar;
    if (wacht && vorher.current === false) programmwache.uebernimm(scene, camera);
    vorher.current = wacht;
    if (wacht || WACHPROTOKOLL_AN) programmwache.blendeAus(gl, scene, camera, jetzt, !wacht);
    meldeAufbau('programme', programmwache.wartend > 0);
    // Nach einem Ortswechsel bleibt es dunkel, bis auch die Programme des neuen Gebiets stehen.
    if (dunkel) ANKUNFTSBLENDE.meldeTeil('programme', programmwache.wartend === 0);
  }, .45);
  useFrame(() => programmwache.blendeEin(), 1.05);
  useEffect(() => () => { programmwache.blendeEin(); meldeAufbau('programme', false); }, []);
  return null;
}

export const ProgrammwacheAmBild = () => <Wache />;
