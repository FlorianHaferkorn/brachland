import type { Strassenkulisse, WohnwegQuerschnitt } from '../data/schema.js';
import { wegoberflaeche } from './baender.js';
import { STRASSENPROFIL_AN, WEGSAUM_AN, WOHNWEGQUERSCHNITT_AN } from './echt.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { istLoserFeldweg } from './feldwegrelief.js';
import { feldwegNarbe, fugengras, RISSE_AN, rissgras, strassenaufbruch, strassenpflege } from './strassenbrache.js';
import { DORFHEUTE_AN, DORFSTRASSE } from './dorfheute.js';
import { querschnittGrenzen, querschnittKanten, querschnittRandbreite } from './strassenquerschnitt.js';
import { MASSSTAB } from './terrain.js';

export interface Strassenprobe { osmWeg: number; zustand: 'genutzt' | 'aufgegeben' }

export function liesStrassenprobe(suche: URLSearchParams): Strassenprobe | undefined {
  const zustand = suche.get('strassenprobe'), id = suche.get('probenweg');
  if (zustand !== 'genutzt' && zustand !== 'aufgegeben' || !id || !/^[1-9]\d*$/.test(id)) return;
  const osmWeg = Number(id);
  if (Number.isSafeInteger(osmWeg)) return { osmWeg, zustand };
}

export interface Strassenwuchsort {
  /** Identität innerhalb der Regionsdatei, auch wenn dort OSM-IDs fehlen. */
  wegIndex: number;
  /** Ältere Geometrie ohne OSM-ID trägt 0 und reagiert auf keine Diagnose-ID. */
  osmWeg: number;
  /** Meter zur Außenkante der Fahrbahn, negativ auf der Fahrbahn. */
  rand: number;
  station: number; halbbreite: number; nx: number; nz: number;
  feldrain?: boolean;
  /** Seite der Straßenmitte, -1 links und 1 rechts der Laufrichtung; nur mit der Risskarte. */
  seite?: number;
  aufgabe: number; gras: number; strauch: number; jungbaum: number;
}

export interface Strassenwuchsfeld {
  probe: (x: number, z: number, mitFeldrain?: boolean) => Strassenwuchsort | undefined;
  aufgabeFuer: (osmWeg: number | undefined, x: number, z: number, asphaltfarbe?: boolean) => number;
}

const SAUM = 5, ZELLE = 32;
const weich = (von: number, bis: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - von) / (bis - von)));
  return t * t * (3 - 2 * t);
};
type Messprofil = {
  bau: WohnwegQuerschnitt; grenzen: readonly [number, number]; kanten: ReturnType<typeof querschnittKanten>;
};
interface Abschnitt {
  wegIndex: number; osmWeg: number; ax: number; az: number; tx: number; tz: number; laenge: number;
  station: number; halb: number; versatz: number; belag: number; feldweg: boolean; messung?: Messprofil;
}

/** Einmal je Region. Der Ortsindex enthält auch kreuzende Fußwege und Zufahrten. */
export function baueStrassenwuchsfeld(
  welt: Weltdaten, strassen: readonly Strassenkulisse[] = [], bewohnt: readonly (readonly [number, number])[] = [],
  auswahl?: Strassenprobe,
): Strassenwuchsfeld {
  const pflege = strassenpflege(bewohnt);
  const angaben = new Map(strassen.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
  const bisher = (id: number | undefined, x: number, z: number) => {
    if (auswahl && id === auswahl.osmWeg) return auswahl.zustand === 'aufgegeben' ? 1 : 0;
    return (1 - pflege(x, z)) * (id ? angaben.get(id)?.verfall ?? 1 : 1);
  };
  // Gehölze bestimmen Kollision und Sicht. Für sie, Gärten und Feldwege
  // bleibt die alte Freihaltung bestehen. Nur Gras und Asphalt ändern sich.
  const asphalt = DORFHEUTE_AN ? new Set<number>() : undefined;
  const kehren = DORFHEUTE_AN && strassenpflege(bewohnt, DORFSTRASSE.radiusM);
  const aufgabeFuer = kehren ? (id: number | undefined, x: number, z: number, asphaltfarbe = false) =>
    asphaltfarbe && (!auswahl || id !== auswahl.osmWeg) ? 1 - kehren(x,z) : bisher(id,x,z)
    : bisher;
  const raster = new Map<string, Abschnitt[]>();
  const [sued, west, nord, ost] = welt.bbox;
  const mitteLat = (nord + sued) * .5, mitteLon = (ost + west) * .5;
  const gradZ = 111320 / MASSSTAB.stauchung, gradX = gradZ * Math.cos(mitteLat * Math.PI / 180);
  for (const [wegIndex, weg] of welt.wege.entries()) {
    const osmWeg = weg.quelle?.osmId ?? 0, daten = angaben.get(osmWeg);
    const profil = STRASSENPROFIL_AN ? daten?.profil : undefined;
    const halb = (profil?.breite ?? fahrbahnbreite(weg)) / (2 * MASSSTAB.stauchung), versatz = profil?.versatz ?? 0;
    const bau = WOHNWEGQUERSCHNITT_AN ? daten?.querschnitt : undefined;
    const messung = bau && { bau, grenzen: querschnittGrenzen(bau), kanten: querschnittKanten(bau, fahrbahnbreite(weg)) };
    const reichweite = SAUM + Math.max(halb + Math.abs(versatz), ...(bau?.stationen.flatMap(s => [Math.abs(s[1]), Math.abs(s[2])]) ?? []));
    // Wie vBelag.y im Fahrbahnshader: loser Grund trägt keine aufgebrochene Asphaltdecke.
    const oberflaeche = wegoberflaeche(weg, daten);
    const belag = 1 - weich(.49, .85, oberflaeche.franse);
    if (asphalt && (oberflaeche.asphalt || oberflaeche.alteZufahrt)
      && !['footway','path','pedestrian','cycleway'].includes(weg.art)) asphalt.add(wegIndex);
    const feldweg = !daten && istLoserFeldweg(weg);
    let station = 0;
    for (let i = 1; i < weg.punkte.length; i++) {
      const [lat, lon] = weg.punkte[i-1], [latEnde, lonEnde] = weg.punkte[i];
      const ax = (lon - mitteLon) * gradX, az = (mitteLat - lat) * gradZ;
      const dx = (lonEnde - lon) * gradX, dz = (lat - latEnde) * gradZ;
      const laenge = Math.hypot(dx, dz);
      if (!laenge) continue;
      const abschnitt = { wegIndex, osmWeg, ax, az, tx: dx / laenge, tz: dz / laenge, laenge, station, halb, versatz, belag, feldweg, messung };
      station += laenge;
      const minX = Math.floor((Math.min(ax, ax + dx) - reichweite) / ZELLE);
      const maxX = Math.floor((Math.max(ax, ax + dx) + reichweite) / ZELLE);
      const minZ = Math.floor((Math.min(az, az + dz) - reichweite) / ZELLE);
      const maxZ = Math.floor((Math.max(az, az + dz) + reichweite) / ZELLE);
      for (let iz = minZ; iz <= maxZ; iz++) {
        for (let ix = minX; ix <= maxX; ix++) {
          const schluessel = ix + ':' + iz;
          const liste = raster.get(schluessel);
          if (liste) liste.push(abschnitt);
          else raster.set(schluessel, [abschnitt]);
        }
      }
    }
  }
  // Im Grasraster teilen Dutzende aufeinanderfolgende Texel dieselbe 32-m-Zelle.
  let rasterX = NaN, rasterZ = NaN, segmente: Abschnitt[] | undefined;
  function liesOrt(x: number, z: number, mitFeldrain: boolean) {
    const ix = Math.floor(x / ZELLE), iz = Math.floor(z / ZELLE);
    if (rasterX !== ix || rasterZ !== iz) {
      rasterX = ix;
      rasterZ = iz;
      segmente = raster.get(ix + ':' + iz);
    }
    if (!segmente) return;
    let ort: Strassenwuchsort | undefined, randMin = Infinity, sperre = false, kreuzung = false;
    for (const s of segmente) {
      const dx = x - s.ax, dz = z - s.az, meter = dx*s.tx + dz*s.tz;
      // Rechteckabschluss wie beim Wegband; ein längs fortgesetzter Saum gehörte zum nächsten Weg.
      if (meter < 0 || meter > s.laenge) continue;
      const station = s.station + meter;
      const quer = -dx*s.tz + dz*s.tx;
      const messung = s.messung && station >= s.messung.grenzen[0] && station <= s.messung.grenzen[1] ? s.messung : undefined;
      let halb = s.halb, mitte = s.versatz;
      if (messung) {
        const [links, rechts] = messung.kanten(station);
        halb = (rechts - links) * .5; mitte = (rechts + links) * .5;
      }
      const achsabstand = Math.abs(quer - mitte), rand = achsabstand - halb;
      if (rand > SAUM) continue;
      const seite = quer < mitte ? -1 : 1;
      const schutz = messung ? querschnittRandbreite(station, seite, messung.bau) : 0;
      const anteil = achsabstand / halb;
      if (asphalt && rand < .60 && (!asphalt.has(s.wegIndex) || schutz > 0
        || anteil <= DORFSTRASSE.fahrspurAnteil && aufgabeFuer(s.osmWeg,x,z,true) === 0)) kreuzung = true;
      // Selbst wenn eine größere Nachbarstraße näher kommt, bleiben deren Querungen frei.
      if (anteil <= .46 || (schutz > 0 && rand <= schutz + .20) || (s.belag === 0 && rand < .60)) sperre = true;
      if (mitFeldrain && s.feldweg) {
        if (rand < randMin) {
          const aufgabe = bisher(s.osmWeg, x, z);
          const narbe = feldwegNarbe(x, z);
          const strauch = weich(.45, .90, aufgabe) * narbe;
          ort = { wegIndex: s.wegIndex, osmWeg: s.osmWeg, rand, station, halbbreite: halb,
            nx: -s.tz * seite, nz: s.tx * seite, aufgabe, gras: 0, feldrain: true,
            strauch, jungbaum: strauch * weich(.55, 1, narbe) };
          randMin = rand;
        }
        continue;
      }
      if (!s.belag) continue;
      const aufgabe = bisher(s.osmWeg, x, z);
      const decke = messung ? Number(!!messung.bau.verwitterung) : s.belag;
      const aufbruch = strassenaufbruch(x, z, Math.min(1, anteil)) * aufgabe * decke;
      if ((rand < 0 && aufbruch <= .47) || (rand <= (WEGSAUM_AN ? -.18 : .60) && aufgabe === 0)) sperre = true;
      if (rand >= randMin) continue;
      const saum = strassenaufbruch(x * .33 + 19, z * .33 - 37, .82);
      const offen = weich(.47, .83, aufbruch);
      // D1086: Seit niemand mehr mäht, hält nur Tritt und Splitt den Rand kurz; Trittgras schließt nach einem Schritt auf.
      const gepflegt = WEGSAUM_AN ? weich(-.24, .70, rand) * (.62 + .36 * saum) : weich(.60, 2.4, rand) * (.18 + .37 * saum);
      const draussen = aufgabe * (.45 + .55 * saum);
      const gras = rand < (WEGSAUM_AN ? -.18 : 0) ? offen : Math.max(gepflegt, offen + (draussen - offen) * weich(0, .8, rand));
      const strauch = aufgabe * weich(-.32, .85, rand) * (.18 + .82 * saum)
        * (rand < 0 ? offen : 1);
      const jungbaum = strauch * weich(.40, 1.65, rand) * weich(.18, .77, saum);
      ort = { wegIndex: s.wegIndex, osmWeg: s.osmWeg, rand, station, halbbreite: halb, nx: -s.tz * seite, nz: s.tx * seite, aufgabe, gras, strauch, jungbaum, ...(RISSE_AN && { seite }) };
      randMin = rand;
    }
    if (ort && sperre) { ort.gras = 0; ort.strauch = 0; ort.jungbaum = 0; }
    if (ort && asphalt?.has(ort.wegIndex) && ort.rand < 1.8) {
      // Die Narbe überbrückt auch den alten, bei Pflege 60 cm breiten kahlen Streifen.
      // Am Gehweg und über kreuzenden Zufahrten bleibt die Freihaltung gültig.
      if (kreuzung) ort.gras = 0;
      else if (ort.rand <= 0) {
        const anteil = 1 + ort.rand/ort.halbbreite, aufgabe = aufgabeFuer(ort.osmWeg,x,z,true);
        // `nx, nz` zeigt zur nahen Kante: gegen die Laufrichtung gelesen ist das die linke oder rechte Seite.
        ort.gras = RISSE_AN ? rissgras(x, z, ort.station, anteil * (ort.seite ?? 1), ort.halbbreite, aufgabe) : fugengras(x,z, anteil, aufgabe);
      } else if (!sperre || ort.rand < .60) {
        const saum = strassenaufbruch(x * .33 + 19, z * .33 - 37, .82);
        ort.gras = Math.max(ort.gras, (.62 + .37 * saum) * (1 - weich(.75, 1.8, ort.rand)));
      }
    }
    return ort;
  }
  // Wegfreihaltung und Grashöhe fragen ortsgleich ab, oft direkt hintereinander.
  let letztesX = NaN, letztesZ = NaN, letzterFeldrain = false, ergebnis: Strassenwuchsort | undefined;
  return { aufgabeFuer, probe(x, z, mitFeldrain = false) {
    if (x !== letztesX || z !== letztesZ || mitFeldrain !== letzterFeldrain) {
      ergebnis = liesOrt(x, z, mitFeldrain);
      letzterFeldrain = mitFeldrain;
      letztesX = x;
      letztesZ = z;
    }
    return ergebnis;
  } };
}
