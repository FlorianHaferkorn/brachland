import { useLayoutEffect, useRef } from 'react';
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { VorschauWebp } from '../data/schema.js';
import { landschaftSteht } from '../scenes/ladezeit.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import { ausschnitt, neuesPlatzbild, neueSpielzeit, VORSCHAU } from '../spiel/platzvorschau.js';
import type { Spielstand } from '../spiel/spielstand.js';

const zeit = neueSpielzeit();
const platzbild = neuesPlatzbild(AKTIVE_REGION);

export function uebernimmSpielzeit(stand: Spielstand) {
  zeit.lade(stand.spielzeitMs);
  platzbild.lade(stand);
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
    };
  }, [gl]);
  // Nach dem Zeichnen, noch im selben Bild: Danach darf der Browser den Zeichenpuffer verwerfen.
  const gezeichnet = useRef(false);
  useLayoutEffect(() => addAfterEffect(() => {
    if (!gezeichnet.current) return;
    gezeichnet.current = false;
    const jetzt = performance.now();
    if (platzbild.faellig(jetzt) && !document.querySelector('[data-ladebild]') && !gl.getContext().isContextLost())
      void platzbild.nimm(jetzt, () => nebenher(gl.domElement));
  }), [gl]);
  useLayoutEffect(() => {
    if (pause) zeit.laeuft(false, performance.now());
  }, [pause]);
  useFrame(() => {
    if (pause || document.hidden || !landschaftSteht()) return;
    zeit.laeuft(true, performance.now());
    gezeichnet.current = true;
  });
  return null;
}

let arbeiter: Worker | null | undefined;
const ARBEITER_FRIST_MS = 10_000;
/** Kopiert das Spielbild und lässt es im Nebenprozess verkleinern und umwandeln. Ohne Nebenprozess geht es hier, mit kurzem Halt. */
async function nebenher(quelle: HTMLCanvasElement): Promise<string | undefined> {
  if (arbeiter === undefined) {
    arbeiter = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' ? null
      : new Worker(new URL('./vorschauarbeiter.ts', import.meta.url), { type: 'module' });
  }
  const a = arbeiter;
  if (!a) return aufnahme(quelle);
  const bild = await createImageBitmap(quelle);
  const text = await new Promise<string | null>(ok => {
    const aufgeben = (danach: null | undefined) => { clearTimeout(frist); a.terminate(); arbeiter = danach; ok(null); };
    const frist = setTimeout(() => aufgeben(undefined), ARBEITER_FRIST_MS);
    a.onmessage = (e: MessageEvent<string | null>) => { clearTimeout(frist); ok(e.data); };
    a.onerror = () => aufgeben(null);
    a.postMessage(bild, [bild]);
  });
  return VorschauWebp.safeParse(text).data;
}

/** Der Weg ohne Nebenprozess. */
export function aufnahme(bild: HTMLCanvasElement): string | undefined {
  if (!bild.width || !bild.height) return;
  const klein = bild.ownerDocument.createElement('canvas');
  klein.width = VORSCHAU.breite;
  klein.height = VORSCHAU.hoehe;
  const stift = klein.getContext('2d');
  if (!stift) return;
  stift.drawImage(bild, ...ausschnitt(bild.width, bild.height), 0, 0, klein.width, klein.height);
  for (const guete of VORSCHAU.gueten) {
    const daten = klein.toDataURL('image/webp', guete);
    if (VorschauWebp.safeParse(daten).success) return daten;
  }
}

/** Das letzte fertige Bild, ohne Warten. Auch bei einer reinen Positionssicherung und beim Schließen der Seite. */
export function mitPlatzvorschau(stand: Spielstand, rast = false): Spielstand {
  return { ...stand, spielzeitMs: zeit.lies(performance.now()), vorschau: platzbild.lies(stand.region, rast) };
}
