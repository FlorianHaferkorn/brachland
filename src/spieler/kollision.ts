/**
 * BRACHLAND — Kollision mit Props
 *
 * Bewusst nur Stämme, Findlinge und Totholz — der Engine-Props und, seit G-136, der Blender-Szenen. Büsche und Grasbüschel bleiben
 * durchlässig: Durch Unterholz *geht* man, und alles blockieren zu lassen macht
 * einen Wald unbegehbar, statt ihn dicht wirken zu lassen.
 *
 * Kein Physiksystem, sondern Kreise in einem Raster. Bei ~150.000 Props wäre eine
 * lineare Prüfung je Bild nicht bezahlbar; über die Rasterzelle sind es eine
 * Handvoll Kandidaten.
 */
import type { Hauskoerper } from '../world/hauslage.js';
import dorf from '../../content/dorfheute.json';
import milbing from '../../content/milbinger-substanz.json';
import { DORFHEUTE_AN } from '../world/dorfheute.js';
import type { PropArt, PropInstanz } from '../world/props.js';
import { imPolygon, type Weltdaten } from '../world/osm.js';
import { schieberhausKoerper } from '../world/schieberhaus.js';
import { hochrunstSturz, hochrunstWandteile, istHochrunst } from '../world/hochrunst.js';
import { gesperrt, SZENEN_KOERPER, SZENEN_STAEMME } from '../world/bauwerke.js';

/** Stammradius je Art in Metern, wird mit der Instanzskalierung multipliziert. */
const RADIUS: Partial<Record<PropArt, number>> = {
  nadelbaum: 0.55,
  laubbaum: 0.65,
  findling: 0.90,
  totholz: 0.40,
};

/** Rasterweite. Muss größer sein als der größte Radius plus Spielerradius. */
const ZELLE = 8;

/** Halbe Schulterbreite der Figur. */
export const SPIELER_RADIUS = 0.35;

export function stammabstand(art:'laubbaum'|'nadelbaum',skalierung:number) {
  return SPIELER_RADIUS+RADIUS[art]!*skalierung;
}

/** D944: Säulen im 0,4-m-Raster (`tools/szenenkoerper.ts`), so breit, dass eine Mauer keine Zähne hat. */
const KOERPER_RADIUS = 0.25;
/** So viel höher als die Füsse ist noch eine Stufe, kein Hindernis (kniehoch, wie `GEH_VON` im Werkzeug, abzüglich Raster). */
const STUFE = 0.35;

interface Hindernis {
  x: number; z: number; r: number;
  /** Liegender Stamm: seine horizontale Längsachse und halbe Schaftlänge. */
  schaft?: { dx: number; dz: number; halb: number };
  /** D944: Oberkante (Weltmeter) von Mauer, Fels oder Stamm einer Zielbild-Szene; andere Hindernisse gelten in jeder Höhe. */
  oben?: number;
}

interface Grundriss {
  ring: [number, number][];
  x0: number; x1: number; z0: number; z1: number;
  umlauf: number;
  rolltor?: Grundriss;
  oben?: number;
}

export interface Kollisionsfeld {
  /**
   * Schiebt eine Position aus allen überlappenden Hindernissen heraus. Wer mit den Füssen (`fuss`, Weltmeter) auf
   * oder über einem Körper der Zielbild-Szenen ist, kommt darüber (D944): die Kante der Stützmauer hinunter, im Sprung über eine
   * niedrige Mauer. Die Kamera übergeht sie mit `Infinity`: In der Mulde stehen sie so eng, dass ihr Arm sonst springt.
   */
  schiebeRaus(x: number, z: number, fuss?: number, geduckt?: boolean): [number, number];
  /** D1506: Kugel gegen die festen Körper, r bis SPIELER_RADIUS. Bodenhöhe für den Türsturz. */
  trifftKugel(x: number, y: number, z: number, r: number, boden: number): boolean;
  anzahl: number;
  gebaeude: number;
  /** D789: Lichte Höhe, falls (x, z) unter einem Türsturz liegt — darüber steht Wand oder der Rolltorpanzer. */
  sturzHoehe?(x: number, z: number): number | null;
}

const schluessel = (ix: number, iz: number) => ix * 100003 + iz;

function wandgrenzen(ring: [number,number][]): Grundriss | undefined {
  let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity, flaeche=0;
  for (let i=0, j=ring.length-1;i<ring.length;j=i++) {
    const [x,z]=ring[i];
    x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z);
    flaeche+=ring[j][0]*z-x*ring[j][1];
  }
  if (!flaeche) return;
  return {ring, umlauf:Math.sign(flaeche),x0:x0-SPIELER_RADIUS,x1:x1+SPIELER_RADIUS,
    z0:z0-SPIELER_RADIUS,z1:z1+SPIELER_RADIUS};
}

/** Grundrisse in Weltmetern. Die Rastergrenzen schließen die Schulterbreite ein. */
type Hausersatz = ReadonlyMap<number, readonly Hauskoerper[]>;
function baueGrundrisse(welt: Weltdaten, breiteMeter: number, tiefeMeter: number, hochrunstOffen: boolean, ersatz?: Hausersatz) {
  const [sued, west, nord, ost] = welt.bbox;
  const aus: Grundriss[] = [];
  const stuerze: { g: Grundriss; hoehe: number }[] = [];
  const halle = DORFHEUTE_AN && welt.bbox.every((v,i)=>v===milbing.bbox[i]) ? welt.gebaeude?.[dorf.muster.haus] : undefined;
  let anzahl=0;
  let nummer = -1;
  for (const g of welt.gebaeude ?? []) {
    nummer++;
    const modell = ersatz?.get(nummer);
    if (modell) {
      for (const { ring, oben } of modell) {
        const teil = wandgrenzen(ring);
        if (teil) aus.push({ ...teil, oben });
      }
      anzahl++;
      continue;
    }
    if (g.punkte.length < 3) continue;
    const schieberhaus = schieberhausKoerper(g.punkte);
    const ring: [number, number][] = (schieberhaus?.grundriss ?? g.punkte).map(([lat, lon]) => [
      ((lon - west) / (ost - west) - .5) * breiteMeter,
      ((nord - lat) / (nord - sued) - .5) * tiefeMeter,
    ]);
    const ganz = wandgrenzen(ring);
    if (!ganz || !schieberhaus && gesperrt((ganz.x0+ganz.x1)/2,(ganz.z0+ganz.z1)/2,'haeuser')) continue;
    if (DORFHEUTE_AN && !schieberhaus && g.lod2?.koerper?.length) {
      // Bei den amtlichen Mehrteilern liegt die Eingangswand mitunter
      // über einen Meter hinter dem vereinfachten OSM-Umriss.
      for (const k of g.lod2.koerper) {
        const teil=wandgrenzen(k.grundriss.map(([lat,lon])=>[
          ((lon-west)/(ost-west)-.5)*breiteMeter, ((nord-lat)/(nord-sued)-.5)*tiefeMeter,
        ]));
        if(teil) aus.push(teil);
      }
    } else if (g===halle && g.art==='garage') {
      // Die OSM-Kante läuft von rechts nach links. Die Wand bleibt bis
      // auf die Bucht zwischen den Schienen und vor der Werkbank massiv.
      const m=dorf.muster.torwand, [ax,az]=ring[m.kante], [bx,bz]=ring[m.kante+1];
      const l=Math.hypot(ax-bx,az-bz), ux=(ax-bx)/l, uz=(az-bz)/l;
      const ort=(u:number,t:number):[number,number]=>[(ax+bx)/2+ux*u+uz*t,(az+bz)/2+uz*u-ux*t];
      const a=m.torBreiteM/2-.054;
      const unten=wandgrenzen([...ring.slice(0,m.kante+1),ort(a,0),ort(a,.99),
        ort(-a,.99),ort(-a,0),...ring.slice(m.kante+1)])!;
      const panzer=wandgrenzen([ort(a,.05),ort(a,.14),ort(-a,.14),ort(-a,.05)])!;
      unten.rolltor=panzer;
      aus.push(unten);
      stuerze.push({g:panzer,hoehe:m.durchlassM+.01});
    } else if (hochrunstOffen && istHochrunst(g.art,g.punkte)) {
      for (const wand of hochrunstWandteile(ring)) {
        const teil = wandgrenzen(wand);
        if (teil) aus.push(teil);
      }
      const sturz = hochrunstSturz(ring), oben = wandgrenzen(sturz.ring);
      if (oben) stuerze.push({ g: oben, hoehe: sturz.hoehe });
    } else aus.push(ganz);
    anzahl++;
  }
  return {ringe:aus,anzahl,stuerze};
}

/** Kürzester Weg zur Fassade, einschließlich konkaver Grundrisse und gedrehter Giebel. */
function vonWandAbruecken(x: number, z: number, g: Grundriss): [number, number] | null {
  if (x <= g.x0 || x >= g.x1 || z <= g.z0 || z >= g.z1) return null;
  let d2 = Infinity, randX = x, randZ = z, nx = 0, nz = 0;
  for (let i = 0, j = g.ring.length - 1; i < g.ring.length; j = i++) {
    const [ax, az] = g.ring[j], [bx, bz] = g.ring[i];
    const dx = bx - ax, dz = bz - az, laenge2 = dx * dx + dz * dz;
    if (laenge2 === 0) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / laenge2));
    const rx = ax + t * dx, rz = az + t * dz, abstand2 = (x - rx) ** 2 + (z - rz) ** 2;
    if (abstand2 >= d2) continue;
    d2 = abstand2; randX = rx; randZ = rz;
    nx = dz * g.umlauf; nz = -dx * g.umlauf;
  }
  const innen = imPolygon([x, z], g.ring);
  if (!innen && d2 >= SPIELER_RADIUS ** 2 - 1e-10) return null;
  if (d2 > 1e-12) {
    const seite = innen ? -1 : 1;
    nx = (x - randX) * seite; nz = (z - randZ) * seite;
  }
  const schub = SPIELER_RADIUS / Math.hypot(nx, nz);
  return [randX + nx * schub, randZ + nz * schub];
}

/** Kreis gegen Polygon, Randabstand und Innenlage im selben Umlauf, ohne Ergebnistupel. */
function trifftWand(x: number, z: number, r2: number, g: Grundriss): boolean {
  if (x < g.x0 || x > g.x1 || z < g.z0 || z > g.z1) return false;
  let innen = false;
  for (let i = 0, j = g.ring.length - 1; i < g.ring.length; j = i++) {
    const a = g.ring[j], b = g.ring[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const px = x - a[0], pz = z - a[1], l2 = dx * dx + dz * dz;
    if (!l2) continue;
    if ((a[1] > z) !== (b[1] > z) && px < pz * dx / dz) innen = !innen;
    const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2));
    if ((px - t * dx) ** 2 + (pz - t * dz) ** 2 <= r2) return true;
  }
  return innen;
}

export function baueKollision(
  props: readonly PropInstanz[],
  welt?: Weltdaten, breiteMeter = 0, tiefeMeter = 0,
  /**
   * Stämme der Blender-Szenen (G-136), `[x, z, r]`. Vorgabe: alle aus `public/bauten/staemme.json` —
   * im Freihalte-Radius einer Szene stehen keine Engine-Bäume, sondern ihre.
   */
  szenenStaemme: readonly (readonly [number, number, number])[] = SZENEN_STAEMME,
  hochrunstOffen = false,
  koerper: readonly (readonly [number, number, number])[] = szenenStaemme === SZENEN_STAEMME ? SZENEN_KOERPER : [],
  ersatz?: Hausersatz,
): Kollisionsfeld & { ergaenze(koerper: readonly (readonly [number, number, number])[]): Hindernis[] } {
  const raster = new Map<number, Hindernis[]>();
  const bauten = new Map<number, Grundriss[]>();
  let anzahl = 0;

  const grundrisse = welt ? baueGrundrisse(welt, breiteMeter, tiefeMeter, hochrunstOffen, ersatz) : {ringe:[],anzahl:0,stuerze:[]};
  for (const r of grundrisse.ringe) {
    // In jede berührte Zelle eintragen — Gebäude sind größer als eine Zelle.
    for (let iz = Math.floor(r.z0 / ZELLE); iz <= Math.floor(r.z1 / ZELLE); iz++)
      for (let ix = Math.floor(r.x0 / ZELLE); ix <= Math.floor(r.x1 / ZELLE); ix++) {
        const k = schluessel(ix, iz);
        const l = bauten.get(k);
        if (l) l.push(r); else bauten.set(k, [r]);
      }
  }

  for (const p of props) {
    const basis = RADIUS[p.art];
    if (basis === undefined) continue;
    const h: Hindernis = { x: p.position[0], z: p.position[2], r: basis * p.skalierung };
    if (p.art === 'totholz' && p.bodenwinkel) {
      // Flach anliegende Wurzeln bleiben passierbar. Der lebende Stamm hat
      // seinen eigenen Körper. Beim liegenden Starkholz umfasst eine Kapsel
      // den ganzen Schaft mit einem einzigen Eintrag im vorhandenen Raster.
      if (p.variante < 9) continue;
      const bruch = p.variante === 9;
      h.r = (bruch ? .24 : .13) * p.skalierung;
      h.schaft = { dx: Math.cos(p.drehung), dz: -Math.sin(p.drehung),
        halb: (bruch ? 1.84 : 1.46) * p.skalierung * Math.cos(p.bodenwinkel[0]) };
    }
    const k = schluessel(Math.floor(h.x / ZELLE), Math.floor(h.z / ZELLE));
    const liste = raster.get(k);
    if (liste) liste.push(h); else raster.set(k, [h]);
    anzahl++;
  }

  /** Gibt die neuen Kreise zurück: Wer einen davon später öffnen will, rückt ihn aus der Welt (D1789). */
  function ergaenze(koerper: readonly (readonly [number, number, number])[]) {
    const neu: Hindernis[] = [];
    for (const [x, z, r] of koerper) {
      const k = schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE));
      const liste = raster.get(k);
      const h: Hindernis = { x, z, r }; neu.push(h);
      if (liste) liste.push(h); else raster.set(k, [h]);
      anzahl++;
    }
    return neu;
  }
  ergaenze(szenenStaemme);
  for (const [x, z, oben] of koerper) {
    const k = schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE)), h: Hindernis = { x, z, r: KOERPER_RADIUS, oben };
    const liste = raster.get(k);
    if (liste) liste.push(h); else raster.set(k, [h]);
    anzahl++;
  }

  return {
    ergaenze,
    get anzahl() { return anzahl; },
    gebaeude: grundrisse.anzahl,
    trifftKugel(x, y, z, r, boden) {
      const ix = Math.floor(x / ZELLE), iz = Math.floor(z / ZELLE);
      const waende = bauten.get(schluessel(ix, iz));
      if (waende) for (let i = 0; i < waende.length; i++) {
        const g = waende[i], dy = g.oben === undefined ? 0 : Math.max(0, y - g.oben);
        if (dy <= r && trifftWand(x, z, r * r - dy * dy, g)) return true;
      }
      for (let i = 0; i < grundrisse.stuerze.length; i++) {
        const s = grundrisse.stuerze[i], dy = Math.max(0, boden + s.hoehe - y);
        if (dy <= r && trifftWand(x, z, r * r - dy * dy, s.g)) return true;
      }
      for (let j = iz - 1; j <= iz + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
        const liste = raster.get(schluessel(i, j));
        if (!liste) continue;
        for (let n = 0; n < liste.length; n++) {
          const h = liste[n];
          let dx = x - h.x, dz = z - h.z;
          if (h.schaft) {
            const s = h.schaft, t = Math.max(-s.halb, Math.min(s.halb, dx * s.dx + dz * s.dz));
            dx -= t * s.dx; dz -= t * s.dz;
          }
          // Zylinder mit ebener Deckfläche. Über der Kante zählt der räumliche Abstand.
          const dy = h.oben === undefined ? 0 : Math.max(0, y - h.oben);
          if (dy > r || Math.abs(dx) > r + h.r || Math.abs(dz) > r + h.r) continue;
          const reichweite = h.r + (dy === 0 ? r : Math.sqrt(r * r - dy * dy));
          if (dx * dx + dz * dz <= reichweite * reichweite) return true;
        }
      }
      return false;
    },
    sturzHoehe(x, z) {
      return grundrisse.stuerze.find(s => vonWandAbruecken(x, z, s.g))?.hoehe ?? null;
    },
    schiebeRaus(x, z, fuss = -Infinity, geduckt = false) {
      const ix = Math.floor(x / ZELLE), iz = Math.floor(z / ZELLE);
      // Zwei Durchgänge: Wer zwischen zwei Stämmen steckt, wird sonst in den
      // zweiten hineingeschoben, während er aus dem ersten herauskommt.
      for (let runde = 0; runde < 2; runde++) {
        let bewegt = false;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const liste = raster.get(schluessel(ix + dx, iz + dz));
            if (!liste) continue;
            for (const h of liste) {
              if (h.oben !== undefined && fuss > h.oben - STUFE) continue;
              let hx = h.x, hz = h.z;
              if (h.schaft) {
                const { dx: sx, dz: sz, halb } = h.schaft;
                const t = Math.max(-halb, Math.min(halb, (x-hx)*sx + (z-hz)*sz));
                hx += sx*t;
                hz += sz*t;
              }
              const ex = x - hx, ez = z - hz;
              const mindest = h.r + SPIELER_RADIUS;
              const d2 = ex * ex + ez * ez;
              if (d2 >= mindest * mindest) continue;
              if (d2 < 1e-14) {
                if (!h.schaft) continue;
                x = hx - h.schaft.dz*mindest;
                z = hz + h.schaft.dx*mindest;
                bewegt = true;
                continue;
              }
              const d = Math.sqrt(d2);
              x = hx + (ex / d) * mindest;
              z = hz + (ez / d) * mindest;
              bewegt = true;
            }
          }
        }
        // Häuser liegen in jeder von ihnen berührten Rasterzelle, auch in Zellen ohne Stamm.
        const haeuser = bauten.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE)));
        if (haeuser) for (const haus of haeuser) {
          if (haus.oben !== undefined && fuss > haus.oben) continue;
          // Die Kamerahöhe und Kugeln prüfen den Panzer separat.
          const korrigiert = vonWandAbruecken(x, z, haus) ??
            (haus.rolltor && !geduckt && fuss!==Infinity ? vonWandAbruecken(x,z,haus.rolltor) : null);
          if (korrigiert) { [x, z] = korrigiert; bewegt = true; }
        }
        if (!bewegt) break;
      }
      return [x, z];
    },
  };
}
