/**
 * Lidschlag der Brachgängerin (D760). Kopfnetz und Wimpern tragen eine Form `Lidschluss`; Modelle ohne sie
 * liefern `null`. Zu geht das Lid in rund 0,09 s, auf in 0,16 s, Pausen 2,4–6 s (Mensch: 10–20 Schläge je Minute).
 */
import type * as THREE from 'three';

const ZU = .09, HALT = .03, AUF = .16;
const weich = (t: number) => t * t * (3 - 2 * t);

/** Lidschluss (0 offen … 1 zu) zu einer Zeit nach Beginn des Schlags. */
export function lidform(t: number): number {
  if (t <= 0 || t >= ZU + HALT + AUF) return 0;
  if (t < ZU) return weich(t / ZU);
  return t < ZU + HALT ? 1 : 1 - weich((t - ZU - HALT) / AUF);
}

export function baueLidschlag(figur: THREE.Object3D, zufall: () => number = Math.random) {
  const lider: { werte: number[]; i: number }[] = [];
  figur.traverse(o => {
    const m = o as THREE.Mesh, i = m.morphTargetDictionary?.Lidschluss;
    if (i !== undefined && m.morphTargetInfluences) lider.push({ werte: m.morphTargetInfluences, i });
  });
  if (!lider.length) return null;
  let zeit = -2.4;
  return {
    schritt(dt: number) {
      zeit += dt;
      if (zeit >= ZU + HALT + AUF) zeit = -(2.4 + 3.6 * zufall());
      const w = lidform(zeit);
      for (const l of lider) l.werte[l.i] = w;
    },
  };
}
