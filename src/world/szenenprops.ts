/**
 * BRACHLAND — Die Props, wie die Szene sie stellt (D232)
 *
 * Eine Stelle für Szene **und** Werkzeuge. Bis D231 rief jedes Werkzeug `verteileProps` selbst auf,
 * meist mit `terrain.hoeheAn` statt des Höhenfelds mit Mikrorelief (`feld.hoehe`) und ohne die
 * Freihaltung der Bauwerke. Der Hangfilter entschied dann an anderen Stellen, die Zufallsfolge lief
 * auseinander — `dichtecheck`, `propcheck` und Messkameras rechneten mit einer anderen Welt als der,
 * die man spielt (gefunden an der Findling-Kamera, D231).
 */
import dorf from '../../content/dorfheute.json';
import { DORFHEUTE_AN } from './dorfheute.js';
import { stammabstand } from '../spieler/kollision.js';
import { antrittsprobe } from './haustuerstandort.js';
import { hofwuchs } from './wirtshof.js';
import { einfahrtwuchs, aufDecke } from './hofzufahrt.js';
import { LICHTUNG_AN, lichtungsholz } from './lichtung.js';
import { MULDENHANG_AN, muldenhang } from './muldenhang.js';
import type { HofbauLage } from './hofbau.js';
import type { Weltdaten } from './osm.js';
import type { TerrainErgebnis } from './terrain.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { gesperrt } from './bauwerke.js';
import { blenderBaum, VARIANTEN, verteileProps, wegTest, type PropInstanz } from './props.js';
import { FLUT_AN, HOF_SILHOUETTE_AN, MILBINGERSUBSTANZ_AN, WEHRWALD_AN, WEHRUFER_AN, WELTVERFALL_AN } from './echt.js';
import { passeWaldholzAn } from './waldholz.js';
import { strassenGehoelzorte } from './strassengehoelz.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';
import { standortStrauch } from './straucharten.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import wehrwald from '../../content/stauwehr-wald.json';
import wehrbaeume from '../../content/stauwehr-baeume.json';
import { bestimmeHof } from './hofplatz.js';
import { staffeleHofBaeume } from './hofgruenwahl.js';
import { milbingerGartenprops } from './milbingersubstanz.js';

/**
 * D745: Der Auwald am Stauwehr als Weltbäume an den Füßen des alten Blender-Walds. Die Variante folgt der Höhe
 * des alten Holzes, damit Kronendach und Lichtungen bleiben; Drehung aus dem Ort statt aus dem Zufallsstrom.
 */
export function wehrBaeume(feld: Pick<HoehenFeld, 'hoehe'>): PropInstanz[] {
  const liste: PropInstanz[] = [];
  for (const art of ['nadelbaum', 'laubbaum'] as const) for (const [x, z, holz] of wehrbaeume[art]) {
    const saat = (Math.imul(Math.round(x * 100), 0x9e3779b1) ^ Math.imul(Math.round(z * 100), 0x85ebca77)) >>> 0;
    const passt = [0, 1, 2, 3].map(variante => ({ variante, skalierung: holz / (blenderBaum(art === 'nadelbaum' ? 'fichte' : 'buche', variante, 'nah')?.hoehe ?? holz) }))
      .filter(k => k.skalierung > .72 && k.skalierung < 1.32);
    const wahl = passt.length ? passt[saat % passt.length] : { variante: 3, skalierung: 1 };
    liste.push({ art, ...wahl, drehung: (saat >>> 8) / 0x1000000 * 2 * Math.PI, position: [x, feld.hoehe(x, z), z] });
  }
  return liste;
}

/** D745: Drei gescannte Farne je Horst statt der grob facettierten Blender-Farne; Wurmfarn wird 0,6 bis 1,0 m hoch. */
function wehrFarne(feld: HoehenFeld, freihalten?: (x: number, z: number) => boolean): PropInstanz[] {
  const liste: PropInstanz[] = [];
  for (const [i, [x0, z0]] of wehrbaeume.farnhorst.entries()) for (let k = 0; k < 3; k++) {
    const winkel = i * 1.7 + k * 2.1, x = x0 + Math.cos(winkel) * .52, z = z0 + Math.sin(winkel) * .52;
    if (feld.wasserTiefe(x, z) > .02 || feld.nass(x, z) > 0 || freihalten?.(x, z) || (feld.trittweg?.deckung(x, z) ?? 0) > .25) continue;
    liste.push({ art: 'farn', variante: 1 + (i + k) % 3, drehung: winkel * 2.3, skalierung: 1.15 + ((i * 5 + k * 3) % 7) * .06,
      position: [x, hoeheAufFlaeche(feld, x, z), z] });
  }
  return liste;
}

/** Seed 1 wie die Szene; Höhe aus dem Feld, Bauwerke freigehalten, Fuss auf dem Feld. */
export function propsWieSzene(
  welt: Weltdaten, terrain: TerrainErgebnis, feld: HoehenFeld, freihalten?: (x: number, z: number) => boolean,
  lod2?: readonly (Weltdaten['gebaeude'][number]['lod2'] | null)[],
  hoefe?: readonly HofbauLage[], strassenfeld?: Strassenwuchsfeld,
): PropInstanz[] {
  let randorte: ReturnType<typeof strassenGehoelzorte> | undefined;
  const saumboden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  // Der Strom zählt standortabhängig Würfe. Eine neue Bodensenke in einer
  // Talwiese darf deshalb die spätere Baumliste und Streudecke am Hof nicht umwürfeln.
  // Aufgestellt werden die gewählten Pflanzen unten auf der aktuellen Geländeform.
  // Einzeln statt `{...terrain}`: Das Aufzählen baute das ungenutzte Netz (D1109).
  const { breiteMeter, tiefeMeter, biomAn, weltZuRaster, rasterZuWelt } = terrain;
  const props = verteileProps(welt, { breiteMeter, tiefeMeter, biomAn, weltZuRaster, rasterZuWelt, hoeheAn: feld.bestandshoehe ?? feld.hoehe }, 1, hoefe, strassenfeld ? (wild, frei) => {
    randorte = strassenGehoelzorte(wild, strassenfeld, (x, z) => Math.abs(x) < terrain.breiteMeter / 2
      && Math.abs(z) < terrain.tiefeMeter / 2 && frei(x, z) && !freihalten?.(x, z)
      && !gesperrt(x, z, 'props') && (feld.trittweg?.deckung(x, z) ?? 0) <= .25
      && feld.wasserTiefe(x, z) <= .02, saumboden, feld.biom, !!feld.feldwegrelief);
  } : undefined)
    // Freihaltung der Bauwerke (ADR-0006): Die Blender-Szene bringt ihren eigenen Wald mit.
    .filter(p => {
      const [x, , z] = p.position;
      if (WELTVERFALL_AN && (p.art === 'laubbaum' || p.art === 'nadelbaum') && feld.wasserTiefe(x, z) > .10) return false;
      return !freihalten?.(x, z) && !(feld.trittweg && feld.trittweg.deckung(x, z) > .25)
        && !gesperrt(x, z, 'props') && !((WELTVERFALL_AN || WEHRUFER_AN) && p.art === 'busch' && feld.wasserTiefe(x, z) > .02);
    })
    .map(p => {
      p.position[1] = feld.hoehe(p.position[0], p.position[2]);
      return p;
    });
  const waehleStrauch = (p: PropInstanz) => {
    const [x, , z] = p.position;
    const umdrehungen = p.drehung / (2 * Math.PI);
    p.variante = standortStrauch(feld, x, z, p.skalierung, umdrehungen - Math.floor(umdrehungen));
    // Alter steckt in der Holzform. Innerhalb der Altersklasse bleibt die Höhe ortsfest verschieden.
    p.skalierung = Math.max(.60, Math.min(1.20, .48 + p.skalierung * .57));
  };
  if (WELTVERFALL_AN || WEHRUFER_AN) {
    for (const p of props) if (p.art === 'busch') waehleStrauch(p);
  }
  if (HOF_SILHOUETTE_AN) {
    const hof = bestimmeHof(welt, terrain);
    if (hof) staffeleHofBaeume(props, hof.mitte);
  }
  // Art, Alter und Hofstaffelung stammen vom ursprünglichen Bestand. Auch die Kollision liest den neuen Fußpunkt.
  if (randorte) for (const [p, ort] of randorte) p.position = ort;
  if (DORFHEUTE_AN && AKTIVE_REGION==='oental') {
    // Nach der Standortwahl, damit die Zufallsfolge und alle übrigen
    // Baumfüße erhalten bleiben. Der abgenommene Hof liegt außerhalb.
    const antritt=antrittsprobe(welt,breiteMeter,tiefeMeter,dorf.wohnhaus.tuerBreiteM);
    const [a,b]=dorf.muster.wiese.mitte;
    let ziel=0;
    for(const p of props) {
      const [x,,z]=p.position;
      if((p.art==='nadelbaum' || p.art==='laubbaum') && antritt(x,z,stammabstand(p.art,p.skalierung))
        && Math.hypot(x-a,z-b)>dorf.muster.strassenRadiusM && !hofwuchs(x,z) && !einfahrtwuchs(x,z) && !aufDecke(x,z)) continue;
      props[ziel++]=p;
    }
    props.length=ziel;
  }
  if (MILBINGERSUBSTANZ_AN && freihalten) {
    props.push(...milbingerGartenprops(welt, (x, z) => hoeheAufFlaeche(feld, x, z), freihalten, lod2));
  }
  if ((WEHRUFER_AN || WELTVERFALL_AN) && AKTIVE_REGION === 'oental') {
    // Die Freihaltung des Blender-Ausschnitts enthält den ganzen Uferhang.
    // Verholzte Säume wachsen bei den bereits vermessenen Farnstandorten.
    const belag = wegTest(welt, terrain, true);
    for (const [i, [x, z, variante, winkel]] of wehrwald.farn.entries()) {
      if (i % 3 === 1) continue;
      // Am schmalen Ufer liegen die ersten Triebe oft noch im Bachbett.
      // Höchstens einen trockenen, trittfesten Platz je Farnhorst verwenden.
      for (let trieb = 0; trieb < 5; trieb++) {
        const a = winkel + trieb * 2.4, r = .63 + trieb * 1.12;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (belag(px, pz) || freihalten?.(px, pz) || feld.wasserTiefe(px, pz) > .02
          || (feld.trittweg?.deckung(px, pz) ?? 0) > .25) continue;
        const y = hoeheAufFlaeche(feld, px, pz);
        if (Math.abs(y - hoeheAufFlaeche(feld, x, z)) > r * .86) continue;
        const strauch: PropInstanz = { art: 'busch', variante: variante % VARIANTEN.busch.length,
          drehung: winkel, skalierung: .48 + (i % 4) * .16, position: [px, y, pz] };
        waehleStrauch(strauch);
        props.push(strauch);
        break;
      }
    }
  }
  if (WEHRWALD_AN) {
    for (const art of ['findling', 'totholz', 'farn'] as const) {
      for (const [x, z, variante, drehung, skalierung] of wehrwald[art]) {
        if (feld.wasserTiefe(x, z) > .02 || freihalten?.(x, z)) continue;
        let y = hoeheAufFlaeche(feld, x, z);
        if (art === 'findling') {
          // Am Hang die talseitige Luft unter dem Scan durch Einbetten schließen.
          const hoehe = VARIANTEN.findling[variante].hoehe * skalierung;
          const r = hoehe * .55;
          const tief = Math.min(hoeheAufFlaeche(feld, x - r, z), hoeheAufFlaeche(feld, x + r, z),
            hoeheAufFlaeche(feld, x, z - r), hoeheAufFlaeche(feld, x, z + r));
          y -= Math.min(hoehe * .27, .025 + (y - Math.min(y, tief)) * .85);
        }
        props.push({ art, variante, drehung, skalierung, position: [x, y, z] });
      }
    }
  }
  // Diese Füße hat `tools/wehrwald.ts` (D568) einzeln trocken geprüft; das breitere Uferband unten gilt der Aussaat.
  const geprueft = new Set(AKTIVE_REGION === 'oental' ? wehrBaeume(feld) : []);
  props.push(...geprueft);
  if (geprueft.size) props.push(...wehrFarne(feld, freihalten));
  if (LICHTUNG_AN && AKTIVE_REGION === 'oental') props.push(...lichtungsholz((x, z) => hoeheAufFlaeche(feld, x, z)));
  if (MULDENHANG_AN && AKTIVE_REGION === 'oental') {
    const belag = wegTest(welt, terrain, true);
    const hang = muldenhang((x, z) => hoeheAufFlaeche(feld, x, z), (x, z) => !belag(x, z)
      && feld.wasserTiefe(x, z) <= .02 && (feld.trittweg?.deckung(x, z) ?? 0) <= .25);
    for (const p of hang) if (p.art === 'busch') waehleStrauch(p);
    props.push(...hang);
  }
  if (WELTVERFALL_AN) {
    // Die Auflage längerer Stämme tastet die tatsächlich gezeichneten Dreiecke ab.
    const boden = { ...feld, hoehe: (x: number, z: number) => hoeheAufFlaeche(feld, x, z) };
    passeWaldholzAn(props, boden, wegTest(welt, terrain, true), freihalten);
  }
  // D568. Erst nach allen Standortverschiebungen prüfen, damit auch die
  // Straßenbäume trocken stehen. Die Nässe umfasst an Bächen und Weihern
  // das Uferband (im Querbett 1,2 m). Aussaat und Varianten bleiben gleich.
  if (WELTVERFALL_AN || WEHRUFER_AN) {
    return props.filter(p => (p.art !== 'laubbaum' && p.art !== 'nadelbaum')
      // D1028: Im gestauten Becken und auf dem Riegel stehen auch die geprüften Füsse nicht mehr trocken.
      // D1366: Die Flut steht erst seit dem Frühjahr, die Bäume stehen noch, bis zu den Kronen der jungen im Wasser.
      || FLUT_AN && !!feld.staubecken && (feld.staubecken.tiefe(p.position[0], p.position[2]) ?? 0) > 0 && feld.staubecken.tiefe(p.position[0], p.position[2])! < 2.4 && !feld.staubecken.unterRiegel(p.position[0], p.position[2])
      || geprueft.has(p) && !feld.staubecken?.nimmt(p.position[0], p.position[2]) || feld.nass(p.position[0], p.position[2]) === 0);
  }
  return props;
}
