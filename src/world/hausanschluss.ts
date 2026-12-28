/** D1721. Der Bestand aus D740 schützt die Wege im Planum. Beim Anschließen
 * der einzelnen Auflager darf der zusätzliche Auftrag diesen Schutz nicht aufheben. */
import type { Hauslage } from './hauslage.js';
import { baueWegabstand } from './hausplanum.js';
import { LOD_STUFEN, type HoehenFeld } from './lod.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';

export function hausanschluss(welt: Weltdaten, feld: HoehenFeld, lagen: readonly Hauslage[]): HoehenFeld {
  const neu = lagen.filter(l => l.b.spiel.runde === 2);
  const schritt = LOD_STUFEN[0].schritt;
  const [sued,west,nord,ost] = welt.bbox;
  const meter = ([lat,lon]: readonly number[]): [number,number] => [
    ((lon-west)/(ost-west)-.5)*feld.breiteMeter, ((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter,
  ];
  const weg = neu.length && (feld.hausplanum?.wegabstand ?? baueWegabstand(welt.wege.map(w => ({
    punkte:w.punkte.map(meter), halb:fahrbahnbreite(w)/2,
  }))));
  const anpassen = (grund: HoehenFeld['hoehe']) => (x:number,z:number) => {
    let y = grund(x,z);
    for (const l of lagen) {
      const anteil = l.anschluss(x,z,schritt);
      if (!anteil) continue;
      const hang = l.b.spiel.hang;
      if (l.b.spiel.runde !== 2 || !weg || !hang) {
        y += (l.y-y)*anteil;
        continue;
      }
      // Eine halbe Zellendiagonale vor dem letzten Auflager beginnt der
      // geneigte Vorplatz. Der Auftrag fällt am Fahrbahnrand auf null.
      // Setzungen aus dem Hausblatt in m Höhendifferenz je m Grundriss.
      const vor = Math.max(0,l.lokal(x,z)[1]-l.vorn-schritt/Math.SQRT2);
      const ziel = l.y - vor*hang.gefaelle;
      const grenze = weg(x,z)*hang.wegGrenze;
      y += anteil*Math.max(-grenze, Math.min(grenze,ziel-y));
    }
    return y;
  };
  const boden = { ...feld, hoehe: anpassen(feld.hoehe), bestandshoehe: feld.bestandshoehe && anpassen(feld.bestandshoehe) };
  // Für den angrenzenden Streifen noch einen Querschnitt zum Anschluss an
  // die unveränderte Straße mitnehmen. Nur beim Zerlegen der Wege gefragt.
  if (neu.length) boden.hausweg = (x,z) => neu.some(l=>l.anschluss(x,z,2*schritt)>0);
  return boden;
}
