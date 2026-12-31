/**
 * D824 — Was am „Stück“ (Dorf, Weg, Felsmulde, Wolf, Reinigen) zu hören ist. Rein, ohne WebAudio:
 * aus Ort und Kampfzustand folgen Pegel und Ereignisse, `stueckton.ts` erzeugt die Klänge.
 */

/** Mitte der Felsmulde in Weltmetern (`tools/ort/felsmulde.json` `ursprung`). */
export const MULDE = { region: 'oental', x: -800, z: 600, innen: 25, aussen: 70 };

/** 0…1: wie tief die Figur in der Mulde steht. */
export function muldenNaehe(region: string | undefined, x: number, z: number): number {
  if (region !== MULDE.region) return 0;
  const d = Math.hypot(x - MULDE.x, z - MULDE.z);
  return Math.max(0, Math.min(1, (MULDE.aussen - d) / (MULDE.aussen - MULDE.innen)));
}

/** Das Wenige, das der Ton von einem Tier im Kampf wissen muss. */
export interface WolfBild {
  phase: string;
  leben: number;
  lebenMax: number;
  reinigung: number;
  ausgang?: 'gereinigt' | 'erloest' | 'verschont';
  /** Meter bis zur Spielerin. */
  abstand: number;
  /** `true`, während die Spielerin den Griff hält. */
  griff: boolean;
}

export type WolfKlang = 'heulen' | 'knurren' | 'hecheln' | 'befreit' | 'verstummt';

/** Unter diesem Anteil Leben hechelt er. */
export const HECHELN_AB = 0.4;
/** Pause zwischen zweimal Hecheln (s). */
export const HECHEL_PAUSE = 2.4;

export interface WolfMerker { phase: string; hechelt: number }

/**
 * Ereignisse aus dem Wechsel von einem Bild zum nächsten. `alt === undefined`: Er ist neu da.
 * `gefallen` heisst „aus dem Kampf“ (D376): gereinigt ohne Griff zu Ende, sonst getötet.
 */
export function wolfEreignisse(alt: WolfMerker | undefined, w: WolfBild, jetztS: number): { merker: WolfMerker; klaenge: WolfKlang[] } {
  const klaenge: WolfKlang[] = [];
  let hechelt = alt?.hechelt ?? -Infinity;
  if (w.phase === 'gefallen') {
    if (alt && alt.phase !== 'gefallen') klaenge.push(w.ausgang === 'gereinigt' ? 'befreit' : 'verstummt');
  } else {
    if (!alt) klaenge.push('heulen');
    // Die Ansage: Der Knurrlaut beginnt mit dem Ausholen, nicht erst mit dem Treffer.
    else if (w.phase === 'vorlauf' && alt.phase !== 'vorlauf') klaenge.push('knurren');
    if (w.leben < w.lebenMax * HECHELN_AB && w.phase !== 'vorlauf' && jetztS - hechelt >= HECHEL_PAUSE) {
      klaenge.push('hecheln');
      hechelt = jetztS;
    }
  }
  return { merker: { phase: w.phase, hechelt }, klaenge };
}

/** Lautstärke nach Abstand: voll bis 4 m, ab 30 m nur noch ein Viertel. */
export const wolfPegel = (abstand: number) => Math.max(0.25, Math.min(1, 1 - (abstand - 4) / 35));

/** Wie lange die Tiere nach seinem Tod schweigen (s). Nach dem Reinigen kommen sie gleich wieder. */
export const STILLE_NACH_TOD = 25;
