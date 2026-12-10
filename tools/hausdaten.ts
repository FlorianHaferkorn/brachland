/** Kurze Quellenakte je Kartenbau: keine Ableitung von Tür-/Fensterpositionen aus LoD2. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { imPolygon, type Weltdaten } from '../src/world/osm.js';

type Gebaeude = Weltdaten['gebaeude'][number];
export function hausdaten(region: string, indizes: string[]) {
  if (!/^[a-z0-9-]+$/.test(region) || !indizes.length) throw Error('Region und mindestens einen Gebäudeindex angeben.');
  const pfad = 'public/world/' + region;
  const haeuser: Gebaeude[] = JSON.parse(readFileSync(pfad + '.json', 'utf8')).welt.gebaeude;
  const lod2: (Gebaeude['lod2'] | null)[] = existsSync(pfad + '-lod2.json')
    ? JSON.parse(readFileSync(pfad + '-lod2.json', 'utf8')) : [];
  const fassaden = readdirSync('content/fassaden').filter(n => n.endsWith('.json')).map(n => {
    const datei = 'content/fassaden/' + n;
    const daten = JSON.parse(readFileSync(datei, 'utf8'));
    return { datei, region: daten.region as string, ort: daten.ort as [number, number] };
  });
  return indizes.map(index => {
    if (!/^\d+$/.test(index) || !haeuser[+index]) throw Error('Unbekannter Gebäudeindex: ' + index);
    const haus = haeuser[+index], daten = lod2[+index];
    const dach = (teil: NonNullable<Gebaeude['lod2']>) => ({
      traufeM: teil.t, firstM: teil.f, dachtyp: teil.d, richtungGrad: teil.w,
    });
    return { region, index: +index, grundriss: pfad + '.json', geschosseImSpiel: haus.ebenen,
      dachquelle: daten ? pfad + '-lod2.json' : null,
      baukoerper: daten?.koerper?.length ? daten.koerper.map(dach) : daten ? [dach(daten)] : [],
      fassadenakte: fassaden.find(f => f.region === region && imPolygon(f.ort, haus.punkte))?.datei ?? null };
  });
}

/** Hausumriss-Mitten nahe der Achse eines einzelnen OSM-Wegs, keine Adresszuordnung. */
export function strassenprobe(region: string, wegId: string, radius: string, anzahl: string) {
  if (!/^[a-z0-9-]+$/.test(region) || !/^\d+$/.test(wegId) || !(+radius > 0 && Number.isFinite(+radius))
      || !Number.isSafeInteger(+anzahl) || +anzahl < 1) throw Error('Region, OSM-Weg, Radius in Metern und Hausanzahl angeben.');
  const welt: Weltdaten = JSON.parse(readFileSync('public/world/' + region + '.json', 'utf8')).welt;
  const segmente = welt.wege.filter(w => w.quelle?.osmId === +wegId);
  if (!segmente.length) throw Error('OSM-Weg in dieser Region unbekannt: ' + wegId);
  const [sued, west, nord] = welt.bbox;
  const meterJeLaengengrad = 111320 * Math.cos((sued+nord)*Math.PI/360);
  const meter = ([lat,lon]: number[]) => [(lon-west)*meterJeLaengengrad,(lat-sued)*111320];
  const kanten = segmente.flatMap(w => {
    const punkte = w.punkte.map(meter);
    return punkte.slice(1).map(([x,z],i) => {
      const [ax,az] = punkte[i], dx = x-ax, dz = z-az;
      return { ax, az, dx, dz, quadrat: dx*dx + dz*dz };
    });
  });
  const funde = welt.gebaeude.flatMap((g,index) => {
    if (!g.punkte.length) return [];
    const xs = g.punkte.map(p => p[1]), ys = g.punkte.map(p => p[0]);
    const [x,z] = meter([(Math.min(...ys)+Math.max(...ys))/2, (Math.min(...xs)+Math.max(...xs))/2]);
    let abstand = Infinity;
    for (const {ax,az,dx,dz,quadrat} of kanten) {
      const t = quadrat ? Math.min(1,Math.max(0,((x-ax)*dx + (z-az)*dz)/quadrat)) : 0;
      abstand = Math.min(abstand, Math.hypot(x-ax-t*dx,z-az-t*dz));
    }
    return abstand <= +radius ? [{ index, art: g.art, abstand }] : [];
  }).sort((a,b) => a.abstand-b.abstand || a.index-b.index);
  const auswahl = funde.slice(0,+anzahl);
  const akten = auswahl.length ? hausdaten(region, auswahl.map(h => String(h.index))) : [];
  return { region, osmWeg: +wegId, name: segmente[0].quelle?.name ?? null, radiusM: +radius, kandidaten: funde.length,
    haeuser: akten.map((h,i) => ({ index: h.index, art: auswahl[i].art, abstandZurAchseM: +auswahl[i].abstand.toFixed(1),
      geschosseImSpiel: h.geschosseImSpiel, baukoerper: h.baukoerper, fassadenakte: h.fassadenakte })) };
}
