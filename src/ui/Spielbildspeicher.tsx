import { useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { VorschauWebp } from '../data/schema.js';
import { landschaftSteht } from '../scenes/ladezeit.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import { neueSpielzeit } from '../spiel/platzvorschau.js';
import type { Spielstand } from '../spiel/spielstand.js';

const zeit = neueSpielzeit();
let quelle: HTMLCanvasElement | undefined;
let letztesBild: string | undefined, region: string;

export function uebernimmSpielzeit(stand: Spielstand) {
  zeit.lade(stand.spielzeitMs);
  letztesBild = stand.vorschau;
  region = stand.region;
}

/** Nur an der Regionsszene. Kein anderer Canvas (Editor, Karte, Ortsfenster) wird ausgelesen. */
export function Spielbildspeicher({ pause }: { pause: boolean }) {
  const gl = useThree(s => s.gl);
  useLayoutEffect(() => {
    const anhalten = () => zeit.laeuft(false, performance.now());
    document.addEventListener('visibilitychange', anhalten);
    return () => {
      anhalten();
      document.removeEventListener('visibilitychange', anhalten);
      quelle = undefined;
    };
  }, [gl]);
  useLayoutEffect(() => {
    if (pause) zeit.laeuft(false, performance.now());
  }, [pause]);
  useFrame(() => {
    if (!quelle && !landschaftSteht()) return;
    quelle = gl.domElement;
    if (!pause && !document.hidden) zeit.laeuft(true, performance.now());
  });
  return null;
}

/** Setzung für die drei Spalten im Menü. Mittiger Ausschnitt, ohne das Bild zu stauchen. */
export function aufnahme(bild: HTMLCanvasElement): string | undefined {
  if (!bild.width || !bild.height) return;
  const klein = bild.ownerDocument.createElement('canvas');
  klein.width = 384;
  klein.height = 216;
  const stift = klein.getContext('2d');
  if (!stift) return;
  const faktor = Math.min(bild.width / klein.width, bild.height / klein.height);
  const w = klein.width * faktor, h = klein.height * faktor;
  stift.drawImage(bild, (bild.width - w) / 2, (bild.height - h) / 2, w, h, 0, 0, klein.width, klein.height);
  for (const guete of [.78, .5, .3]) {
    const daten = klein.toDataURL('image/webp', guete);
    if (VorschauWebp.safeParse(daten).success) return daten;
  }
}

/** Erst unmittelbar vor dem Schreiben auslesen, auch bei einer reinen Positionssicherung. */
export function mitPlatzvorschau(stand: Spielstand): Spielstand {
  if (stand.region !== region) { region = stand.region; letztesBild = undefined; }
  // Beim Kartenwechsel kann noch die Leinwand der Abreise gemeldet sein.
  if (quelle && stand.region === AKTIVE_REGION) {
    try { letztesBild = aufnahme(quelle) ?? letztesBild; }
    catch { /* Ein nicht lesbarer Canvas darf den Spielstand nicht kosten. */ }
  }
  return { ...stand, spielzeitMs: zeit.lies(performance.now()), vorschau: letztesBild };
}
