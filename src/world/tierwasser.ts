/**
 * D1310: Höhe des gezeichneten Wassers unter einem Tier, an Land `undefined`. Bäche liegen als Band `BAND` über dem gerechneten Spiegel
 * (`WASSER_UEBER_GRUND` in `baender.ts`), Teiche auf ihrem eigenen. Ohne three.js.
 */
import { spiegelAufFlaeche, type HoehenFeld } from './lod.js';
import { imPolygon } from './osm.js';

const BAND = .06, NASS = .05;
export type Spiegel = (x: number, z: number) => number | undefined;

export const tierwasser = (feld: HoehenFeld): Spiegel => (x, z) =>
  feld.wasserTiefe(x, z) < NASS ? undefined : feld.teiche.find(t => imPolygon([x, z], t.punkte))?.spiegel ?? spiegelAufFlaeche(feld, x, z) + BAND;
