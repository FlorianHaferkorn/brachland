/**
 * D1280: Heimatplätze der wilden Tiere. Die Verteilung (`vorkommen.ts`) kennt nur Geländeart und Höhenband. Sie setzte Tiere in
 * Häuser (der Keiler bei 988/−1517 stand fest), Landtiere ins Wasser und Tiere auf Hänge, die man nicht begehen kann. Solche
 * Plätze rücken auf die nächste freie Stelle. Kennung, Stufe, Blick und alle übrigen Plätze bleiben, der Zufallsstrom auch.
 * Grathorn und Gams stünden in Wirklichkeit auch steiler; hier gilt die Gehgrenze der Spielfigur, sonst erreicht man sie nicht.
 * Rechnet ohne three.js.
 */
import { baueKollision } from '../spieler/kollision.js';
import { GEHEN_MAX_GRAD } from '../spieler/klettern.js';
import { szenenKoerper } from './bauwerke.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Weltdaten } from './osm.js';
import { TIERGANG } from './tierkurs.js';
import type { Vorkommen } from './vorkommen.js';

export type Platzfehler = 'haus' | 'wasser' | 'hang';

/** Freiraum um einen neuen Platz, damit das Tier auch losgehen kann (m). */
const FREIRAUM = 1.5;
/** So weit wird höchstens gesucht (m). */
const SUCHE = 80;

export function baueHeimatpruefung(welt: Weltdaten, feld: HoehenFeld) {
  const bauten = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, [], false, szenenKoerper(feld.hoehe));
  const h = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const imBau = (x: number, z: number) => {
    const [a, b] = bauten.schiebeRaus(x, z);
    return Math.hypot(a - x, b - z) > .01;
  };
  return (kreatur: string, x: number, z: number): Platzfehler | null => {
    if (imBau(x, z)) return 'haus';
    if (!TIERGANG.imWasser.includes(kreatur) && feld.wasserTiefe(x, z) > TIERGANG.bogen.wasserM) return 'wasser';
    const grad = Math.atan(Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2) * 180 / Math.PI;
    return grad > GEHEN_MAX_GRAD ? 'hang' : null;
  };
}

export function berichtigeHeimatplaetze(vorkommen: Vorkommen[], welt: Weltdaten, feld: HoehenFeld): Vorkommen[] {
  const pruefe = baueHeimatpruefung(welt, feld);
  const frei = (k: string, x: number, z: number) => !pruefe(k, x, z)
    && [0, 1, 2, 3, 4, 5, 6, 7].every(i => pruefe(k, x + Math.cos(i * Math.PI / 4) * FREIRAUM, z + Math.sin(i * Math.PI / 4) * FREIRAUM) !== 'haus');
  return vorkommen.map(v => {
    const [x0, , z0] = v.position;
    if (!pruefe(v.kreatur, x0, z0)) return v;
    for (let r = 1; r <= SUCHE; r++) for (let i = 0; i < 24; i++) {
      const x = x0 + Math.cos(i * Math.PI / 12) * r, z = z0 + Math.sin(i * Math.PI / 12) * r;
      if (Math.abs(x) > feld.breiteMeter / 2 - 5 || Math.abs(z) > feld.tiefeMeter / 2 - 5 || !frei(v.kreatur, x, z)) continue;
      return { ...v, position: [x, hoeheAufFlaeche(feld, x, z), z] as [number, number, number] };
    }
    return v;
  });
}
