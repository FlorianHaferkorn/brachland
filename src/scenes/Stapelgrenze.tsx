import { useEffect } from 'react';
import { addAfterEffect, addEffect, addTail, useStore } from '@react-three/fiber';
import { baueBildstapel } from '../world/bildstapel.js';

/** Lässt ganze Bilder samt Spielrechnung aus, solange die Grafikkarte noch `grenze` Bilder vor sich hat (D1062).
 * fiber überspringt eine Szene mit `internal.active === false`; der nächste Schritt bekommt die volle vergangene Zeit. */
export function Stapelgrenze({ grenze }: { grenze: number }): null {
  const store = useStore();
  useEffect(() => {
    const gl = store.getState().gl.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) return;
    const stapel = baueBildstapel(gl, grenze);
    let lebt = true, zeichnet = false;
    const laeuft = () => store.getState().frameloop === 'always';
    const ab = [
      addEffect(() => { const { internal } = store.getState(); zeichnet = laeuft() && internal.active && stapel.frei(); if (laeuft() && !zeichnet) internal.active = false; }),
      // Gleich wieder freigeben: Pause, Größenwechsel und `invalidate` prüfen dasselbe Feld.
      addAfterEffect(() => { if (zeichnet) stapel.merke(); if (lebt) store.getState().internal.active = true; }),
      // Ohne gezeichnete Szene hält fiber seine Schleife an. Danach neu anstoßen, sie läuft im nächsten Takt weiter.
      addTail(() => { queueMicrotask(() => { if (lebt && laeuft()) store.getState().invalidate(); }); }),
    ];
    return () => { lebt = false; ab.forEach(f => f()); stapel.leere(); };
  }, [store, grenze]);
  return null;
}
