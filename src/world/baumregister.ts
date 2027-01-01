import BAEUME_REGISTER from '../../public/props/baeume.json';

/**
 * Blender-Baeume (ADR-0006, D155): `tools/baumbau.py` schreibt je Art, Variante und Stufe eine
 * Datei und das Register `public/props/baeume.json`. Steht ein Eintrag da, nimmt die Szene die
 * Datei statt `baueBaum`; fehlt er, bleibt der prozedurale Baum (D40). Die Liste kommt aus dem
 * Werkzeug, nicht von Hand (G-129).
 */
export interface BlenderBaum {
  art: 'buche' | 'fichte'; variante: number; stufe: 'nah' | 'mittel' | 'fern'; datei: string; hoehe: number; dreiecke: number;
  /** D364: Brusthöhendurchmesser (1,3 m) am gebauten Netz, Meter — gemessen vom Maßstab-Tor. */
  bhd?: number;
  /** D367: Fernstufe als Impostor (Atlas `public/material/<datei>-farbe/-normal.webp`). */
  impostor?: { breite: number; hoehe: number; unten: number; ansichten: number; zelle: [number, number] };
}
export type Baumform = 'buche' | 'fichte' | 'jungbuche' | 'jungfichte' | 'moorbirke' | 'jungmoorbirke' | 'weisstanne' | 'jungweisstanne';
export const baumgruppen: Record<Baumform, ['fichte' | 'buche', number]> = {
  buche: ['buche', 0], fichte: ['fichte', 0], jungbuche: ['buche', 4], jungfichte: ['fichte', 4], moorbirke: ['buche', 5],
  jungmoorbirke: ['buche', 6], weisstanne: ['fichte', 5], jungweisstanne: ['fichte', 6],
};
export const BLENDER_BAEUME: BlenderBaum[] = (BAEUME_REGISTER.baeume as (Omit<BlenderBaum, 'art'> & { art: Baumform })[])
  .map(b => ({ ...b, art: baumgruppen[b.art][0], variante: baumgruppen[b.art][1] + b.variante }));
const baumdateien = new Map(BLENDER_BAEUME.map(b => [`${b.art}:${b.variante}:${b.stufe}`, b]));
export function blenderBaum(art: 'buche' | 'fichte', variante: number, stufe: 'nah' | 'mittel' | 'fern'): BlenderBaum | null {
  return baumdateien.get(`${art}:${variante}:${stufe}`) ?? baumdateien.get(`${art}:${variante % 4}:${stufe}`) ?? null;
}
