import type { Kaempfer, Linie } from '../kampf/echtzeit.js';

/** D953: `?videoclips=1` spielt die Bewegungen, die an echten Aufnahmen gemessen sind (Hiebe, Paraden, langer Stoss, Wolf). Vorgabe bleibt alt bis zu Flos Abnahme. */
export const VIDEOCLIPS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('videoclips') === '1';

/** Nur die geänderten Clips (`tools/clipauszug.mjs`), sie ersetzen die gleichnamigen der Vorgabe. */
export const VIDEO_HELD = '/figuren/held/held-clips-video.glb', VIDEO_WOLF = '/creatures/k7-wolf-video.glb';
/** Clips der Vorgabe, gleichnamige durch `neu` ersetzt, die übrigen neuen angehängt. */
export const mitVideoclips = <T extends { name: string }>(vorgabe: readonly T[], neu: readonly T[]): T[] =>
  [...vorgabe.filter(c => !neu.some(n => n.name === c.name)), ...neu];

export type Deckungsart = 'hoch' | 'tief' | 'rechts';
/** Clip je Deckungsart der Klinge; die Dateien ohne Video-Clips kennen nur `Klinge_Block`. */
export const DECKUNGSCLIP: Readonly<Record<Deckungsart, string>> = { hoch: 'Klinge_Block', tief: 'Klinge_Parade_Tief', rechts: 'Klinge_Parade_Rechts' };

type Angreifer = Pick<Kaempfer, 'phase' | 'x' | 'z' | 'schlagLinie'> & { werte: Pick<Kaempfer['werte'], 'mensch'> };
/**
 * `rechts` ist rechts im Bild (Linienraute), der Schlag trifft die rechte Seite der Spielfigur. Gemessen an den Clips: Bei `Klinge_Parade_Rechts`
 * steht die Klinge 23 cm rechts der Mitte, bei `Klinge_Block` hoch und 14 cm links (D1242; bis dahin war die Seite vertauscht).
 * Ein Tier beisst und stösst unter der Brust; für seine beiden Seiten gibt es nur die eine tiefe Parade.
 */
const gegen = (tier: boolean, l: Linie | undefined): Deckungsart => l === 'unten' || (tier && l !== 'oben') ? 'tief' : l === 'rechts' ? 'rechts' : 'hoch';

/**
 * Welche Parade die Figur zeigt: gegen den nächsten Gegner, der gerade ausholt oder zuschlägt. Holt keiner aus, bleibt die
 * `bisher` gezeigte; ohne eine solche entscheidet der nächste Gegner. Hat die Spielerin eine Linie gewählt (D832), zeigt sie
 * diese, auch wenn es die falsche ist: So sieht man am Körper, wo man deckt. Nur das Bild, die Regel der Deckung bleibt unberührt.
 */
export function deckungsart(s: { x: number; z: number; linie?: Linie }, gegner: readonly Angreifer[], bisher?: Deckungsart): Deckungsart {
  let nah: Angreifer | undefined, naechste = Infinity;
  for (const g of gegner) {
    if (g.phase === 'gefallen') continue;
    const droht = g.phase === 'vorlauf' || g.phase === 'aktiv';
    if (bisher && !droht && !s.linie) continue;
    const d = Math.hypot(g.x - s.x, g.z - s.z) + (droht ? 0 : 1000);
    if (d < naechste) { nah = g; naechste = d; }
  }
  return nah ? gegen(!nah.werte.mensch, s.linie ?? nah.schlagLinie) : s.linie ? gegen(false, s.linie) : bisher ?? 'hoch';
}
