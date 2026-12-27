/**
 * BRACHLAND — Spielzeit und Aufbau getrennt (D1096)
 *
 * Figurwahl, Menü und Ortsfenster halten die Spielwelt an. Früher stand damit der ganze Bildablauf, auch der Bau von Gelände,
 * Häusern und Shadern: Bei einem neuen Spiel begann er erst nach „Aufbrechen". Solange die Welt noch baut, laufen die Bilder
 * jetzt hinter dem Fenster weiter. Alles, was Spielzeit braucht, hängt an `useSpielbild` und steht; die Bilduhr steht mit.
 * Ist die Welt fertig, hält wie bisher der ganze Bildablauf an.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame, type RenderCallback } from '@react-three/fiber';
import { PAUSENBILD } from '../spieler/pausenuhr.js';
import { ANKUNFTSBLENDE } from './ankunftsblende.js';
import { programmwache } from '../world/programmwache.js';
import { aufbauLaeuft } from './ladezeit.js';

/** So oft läuft ein Spielhaken trotz Pause, mit 1 ms: Figur, Kamera und Tiere müssen erst auf ihrem Platz stehen. */
export const STELLBILDER = 3;
/** Nach dem Aufbau zieht das Gras noch nach, erst dann steht der Bildablauf. */
export const AUFBAU_RUHE_MS = 1500;

/** `bild` zählt jedes Bild, auch wenn die Bilduhr steht. `gl.info.render.frame` zählt dagegen jeden Zeichendurchgang. */
export const SPIELPAUSE = { an: false, bild: 0 };

/** Zeitschritt eines Spielhakens in diesem Bild; `null` heißt: nicht aufrufen. */
export function spielschritt(pause: boolean, gelaufen: number, dt: number): number | null {
  if (!pause) return dt;
  return gelaufen < STELLBILDER ? PAUSENBILD : null;
}

/** Wie `useFrame`, für alles, was sich im Spiel bewegt oder etwas auslöst. Bau, Vorlauf und Zeichnen bleiben bei `useFrame`. */
export function useSpielbild(fn: RenderCallback, rang = 0): void {
  const gelaufen = useRef(0);
  useFrame((stand, dt, bild) => {
    const schritt = spielschritt(SPIELPAUSE.an, gelaufen.current, dt);
    if (schritt === null) return;
    gelaufen.current++;
    fn(stand, schritt, bild);
  }, rang);
}

/** D1655. Ein eigener Raum ersetzt das gesamte Bild. Die anderen Menüs lassen den Aufbau laufen. */
export function weltablauf(angehalten: boolean, baut: boolean, stubenbild: boolean) {
  return stubenbild || (angehalten && !baut) ? 'never' : 'always';
}
export function useBildablauf(angehalten: boolean, stubenbild = false): { ablauf: 'always' | 'never'; fertig: () => void } {
  const [ruht, setRuht] = useState(false);
  // Beim Öffnen festgehalten: Steht die Welt schon, hält das Bild wie bisher sofort an.
  const baut = useRef<boolean | null>(null);
  if (!angehalten) baut.current = null; else baut.current ??= aufbauLaeuft();
  useLayoutEffect(() => {
    SPIELPAUSE.an = angehalten;
    programmwache.bedienbar = angehalten;   // D1067: hinter einem Fenster in kleinen Schritten
    if (!angehalten) setRuht(false);
  }, [angehalten]);
  useEffect(() => () => { SPIELPAUSE.an = false; }, []);
  return { ablauf: weltablauf(angehalten, !ruht && !!baut.current, stubenbild), fertig: () => setRuht(true) };
}

/**
 * Stand der Bilduhr in diesem Bild. R3F setzt sie bei jedem Anhalten auf null und zählt im übrigen Bild danach Millisekunden.
 * Fristen von Tieren (`Lauf.bis`) lagen nach einem Menü deshalb um die ganze bisherige Spielzeit in der Zukunft: Wer ging, ging
 * minutenlang weiter. Die Spieluhr läuft nur mit dem Spiel.
 */
export function spieluhr(stand: number, pause: boolean, dt: number): number { return pause ? stand : stand + dt; }

/** Im Canvas: Schritt der Ankunftsblende, Bilduhr in der Pause festhalten, melden, wenn der Aufbau dahinter fertig ist. */
export function Aufbauablauf({ fertig }: { fertig: () => void }) {
  const uhr = useRef(0), ruhe = useRef<number | null>(null);
  useFrame(({ clock }, dt) => {
    SPIELPAUSE.bild++;
    const jetzt = performance.now();
    ANKUNFTSBLENDE.schritt(jetzt);
    clock.elapsedTime = uhr.current = spieluhr(uhr.current, SPIELPAUSE.an, dt);
    if (!SPIELPAUSE.an) { ruhe.current = null; return; }
    if (aufbauLaeuft()) { ruhe.current = null; return; }
    ruhe.current ??= jetzt;
    if (jetzt - ruhe.current >= AUFBAU_RUHE_MS) fertig();
  }, -1000);
  return null;
}
