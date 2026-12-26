import { readFileSync } from 'node:fs';

/** Dieselbe deterministische Grundverteilung, aus der die sichtbaren Tiere entstehen. */
export async function ladeWehrvorkommen(daten: typeof import('../../src/data/inhalte.js')) {
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld, hoeheAufFlaeche } = await import('../../src/world/lod.js');
  const { verteileKreaturen } = await import('../../src/world/vorkommen.js');
  const { berichtigeHeimatplaetze } = await import('../../src/world/heimatplatz.js');
  const { regionaleVorkommen } = await import('../../src/world/vorkommen-id.js');
  const region = daten.REGIONEN.get('oental');
  if (!region) throw Error('Œntal fehlt');
  const weltdatei = new URL('../../public/world/oental.json', import.meta.url);
  const welt = entpackeWelt(JSON.parse(readFileSync(weltdatei, 'utf8')).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const linien = daten.STREUNENDE.filter(k => region.kreaturen.includes(k.id));
  const raster = welt.aufloesung - 1;
  return regionaleVorkommen(berichtigeHeimatplaetze(verteileKreaturen(welt, linien,
    (i, j) => [(j / raster - .5) * feld.breiteMeter, (i / raster - .5) * feld.tiefeMeter],
    (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter), welt, feld), region.id);
}
