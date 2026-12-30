/** D1724. Freier Querschnitt in Weltmetern. Für Altbestand, Aussaat und Gras
 * gilt dasselbe Netz. Weder Kameraposition noch Reihenfolge der Bäume wirken mit. */
import dorf from '../../content/dorfheute.json';
import wild from '../../content/wildwuchs.json';
import type { Ort, Revier } from '../data/schema.js';
import { fahrbahnbreite, imPolygon, type Weltdaten } from './osm.js';

type Punkt = readonly [number, number];
export interface Wildziele {
  orte: readonly Ort[];
  funde: readonly Punkt[];
  vorkommen: readonly Punkt[];
  reviere: readonly Revier[];
  kampf: readonly Punkt[];
  gaenge?: readonly (readonly Punkt[])[];
}

const frei = wild.freiraum;
const ZELLE = 16; // m, nur Suchindex. Jeder Abschnitt kommt in alle berührten Zellen.
const fach = (i: number, j: number) => i * 65536 + j;
const raster = (x: number) => Math.floor(x / ZELLE);

interface Abschnitt {
  x: number; z: number; dx: number; dz: number; quadrat: number; halb: number;
}
function lot(a: Abschnitt, x: number, z: number) {
  return a.quadrat ? Math.max(0, Math.min(1, ((x-a.x)*a.dx + (z-a.z)*a.dz) / a.quadrat)) : 0;
}

/** Kapseln um Stücke der Wegachse. Ein Zielkreis ist ein Abschnitt der Länge 0. */
function schneisen() {
  const netz = new Map<number, Abschnitt[]>();
  function trageEin([x,z]: Punkt, [u,v]: Punkt, halb: number) {
    const dx = u-x, dz = v-z;
    const a = { x, z, dx, dz, quadrat: dx*dx + dz*dz, halb };
    for (let i=raster(Math.min(x,u)-halb); i<=raster(Math.max(x,u)+halb); i++)
      for (let j=raster(Math.min(z,v)-halb); j<=raster(Math.max(z,v)+halb); j++) {
        const k = fach(i,j), liste = netz.get(k);
        if (liste) liste.push(a); else netz.set(k,[a]);
      }
  }
  function trifft(x: number, z: number, radius = 0) {
    for (let i=raster(x-radius); i<=raster(x+radius); i++)
      for (let j=raster(z-radius); j<=raster(z+radius); j++) {
        const liste = netz.get(fach(i,j));
        if (!liste) continue;
        for (const a of liste) {
          const t = lot(a,x,z);
          if ((x-a.x-t*a.dx)**2 + (z-a.z-t*a.dz)**2 <= (a.halb+radius)**2) return true;
        }
      }
    return false;
  }
  function lotpunkt([x,z]: Punkt): Punkt {
    if (!netz.size) return [x,z];
    // Den Suchkasten erst verlassen, wenn das beste Lot kürzer als
    // der Weg zum Rand ist. Auch abseits des Dorfs keine feste Suchweite.
    let kurz = Infinity, px = x, pz = z;
    for (let r=ZELLE; ; r*=2) {
      for (let i=raster(x-r); i<=raster(x+r); i++)
        for (let j=raster(z-r); j<=raster(z+r); j++) {
          const liste = netz.get(fach(i,j));
          if (!liste) continue;
          for (const a of liste) {
            const t = lot(a,x,z), u = a.x+t*a.dx, v = a.z+t*a.dz;
            const d = (u-x)**2 + (v-z)**2;
            if (d < kurz) { kurz = d; px = u; pz = v; }
          }
        }
      if (kurz <= r*r) return [px,pz];
    }
  }
  return { trageEin, trifft, lotpunkt };
}

export function baueWildwechsel(welt: Pick<Weltdaten, 'bbox' | 'wege' | 'gebaeude'>, ziele: Wildziele) {
  const wege = schneisen(), pfade = schneisen(), plaetze = schneisen(), waende = schneisen();
  const licht = schneisen(), mauer = schneisen();
  const lager = schneisen(), tiere = schneisen(), weit = schneisen(), hausspur = schneisen();
  const zufahrten:{x:number;z:number;dx:number;dz:number;laenge:number;halb:number}[]=[];
  const wandseiten: {x:number; z:number; dx:number; dz:number; laenge:number; umlauf:number}[] = [];
  const haeuser = new Map<number, [number, number][][]>();
  const [s,w,n,o] = welt.bbox;
  // Wie nachMetern in data/inhalte, ohne Vite-Globs im Regelmodul.
  const grad = 111320, breite = (o-w)*grad*Math.cos((n+s)*Math.PI/360), tiefe = (n-s)*grad;
  const meter = ([lat,lon]: Punkt): [number,number] => [((lon-w)/(o-w)-.5)*breite, ((n-lat)/(n-s)-.5)*tiefe];
  for (const weg of welt.wege) {
    const p = weg.punkte.map(meter);
    for (let i=1; i<p.length; i++) {
      wege.trageEin(p[i-1],p[i],frei.hauptwegM/2);
      if(weg.art!=='service') continue;
      const [x,z]=p[i-1],dx=p[i][0]-x,dz=p[i][1]-z,laenge=Math.hypot(dx,dz);
      if(laenge) zufahrten.push({x,z,dx:dx/laenge,dz:dz/laenge,laenge,halb:fahrbahnbreite(weg)/2});
    }
  }

  const [spurLat,spurLon] = wild.hausspur.punkt, spurhaus = meter([spurLat,spurLon]);
  const anschluss = (p: Punkt) => pfade.trageEin(p, wege.lotpunkt(p), frei.wechselM/2);
  for (const g of welt.gebaeude) {
    const teile = g.lod2?.koerper;
    for (const grund of teile?.length ? teile.map(k => k.grundriss) : [g.punkte]) {
      const ring = grund.map(meter);
      if (ring.length < 3) continue;
      if (imPolygon(spurhaus,ring)) for (let i=0; i<ring.length; i++)
        hausspur.trageEin(ring[i],ring[(i+1)%ring.length],wild.hausspur.umkreisM);
      const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
      for (let i=raster(Math.min(...xs)); i<=raster(Math.max(...xs)); i++)
        for (let j=raster(Math.min(...zs)); j<=raster(Math.max(...zs)); j++) {
          const k = fach(i,j), liste = haeuser.get(k);
          if (liste) liste.push(ring); else haeuser.set(k,[ring]);
        }
      // Die durchgehende Freihaltung an jeder Wand führt um querstehende
      // Häuser herum. Die tatsächliche Türwand wählt erst der Hausbau.
      // Daher die möglichen Antritte wie in haustuerstandort berücksichtigen.
      const umlauf = Math.sign(ring.reduce((sum,[x,z],i) => {
        const [u,v] = ring[(i+1)%ring.length];
        return sum + x*v - z*u;
      },0));
      let zugang: [Punkt,Punkt] | undefined, kurz = Infinity;
      for (let i=0; i<ring.length; i++) {
        const a = ring[i], b = ring[(i+1)%ring.length];
        const dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx,dz);
        if (!l) continue;
        waende.trageEin(a,b,frei.wandM);
        mauer.trageEin(a,b,0);
        if (umlauf) wandseiten.push({x:a[0],z:a[1],dx:dx/l,dz:dz/l,laenge:l,umlauf});
        if (l < dorf.wohnhaus.tuerBreiteM + .6) continue;
        // Mittlere Fassadenhälfte als Durchblick. Nur die hohe Pflanzenschicht
        // wird ausgespart. Aus einer schrägen Kamera ist der Anteil ein anderer.
        const {anteil,tiefeM}=wild.lichtfenster;
        const mitteX=(a[0]+b[0])/2, mitteZ=(a[1]+b[1])/2;
        const sx=umlauf*dz/l*tiefeM/2, sz=-umlauf*dx/l*tiefeM/2;
        const d=Math.max(0,anteil/2-tiefeM/(2*l));
        licht.trageEin([mitteX+sx-d*dx,mitteZ+sz-d*dz],[mitteX+sx+d*dx,mitteZ+sz+d*dz],Math.min(l*anteil,tiefeM)/2);
        const v = umlauf*frei.wechselM/(2*l);
        const p: Punkt = [(a[0]+b[0])/2 + dz*v, (a[1]+b[1])/2 - dx*v];
        const q = wege.lotpunkt(p), u = q[0]-p[0], w = q[1]-p[1];
        // Der gemeinsame Anschluss aller Türen verlässt das Haus auf
        // der Straßenseite. Die übrigen Antritte teilen den Wandsaum.
        if ((u*dz-w*dx)*umlauf >= 0 && u*u+w*w < kurz) {
          kurz = u*u+w*w;
          zugang = [p,q];
        }
      }
      if (zugang) pfade.trageEin(...zugang,frei.wechselM/2);
    }
  }
  for (const ort of ziele.orte) {
    const p = meter(ort.ort);
    const [dx,dz] = ort.aufwachen ?? [0,0];
    const stand: Punkt = [p[0]+dx, p[1]+dz];
    plaetze.trageEin(p,stand,frei.ortM);
    anschluss(stand);
  }
  for (const gang of ziele.gaenge ?? []) {
    for (let i=1; i<gang.length; i++) pfade.trageEin(gang[i-1],gang[i],frei.wechselM/2);
  }
  function platz(p: Punkt, r: number) {
    plaetze.trageEin(p,p,r);
    anschluss(p);
  }
  for (const p of ziele.funde) platz(p,frei.fundM);
  // D1727. Die Begegnung mit einem streunenden Tier beginnt bei 4,5 m
  // (BEGEGNUNG_AB). Der Kreis der Regenten gehört hier nicht hin. Holz hält
  // begegnungM Abstand, Kraut beginnt am zertretenen Lager.
  for (const p of ziele.vorkommen) {
    lager.trageEin(p,p,frei.lagerM);
    tiere.trageEin(p,p,frei.begegnungM);
    weit.trageEin(p,p,frei.kampfM);
    anschluss(p);
  }
  for (const p of ziele.kampf) platz(p,frei.kampfM);
  for (const r of ziele.reviere) platz(r.kern,frei.kampfM);

  // Weiche Pflanzen dürfen bis zum Sockel, mit dem ganzen Horst außerhalb
  // von Grundrissen, Wildwechseln, Straßenachsen und Spielzielen.
  function gesperrt(x: number, z: number, radius = 0, innenErlaubt = false, sockel = false) {
    if (wege.trifft(x,z,radius) || pfade.trifft(x,z,radius) ||
        plaetze.trifft(x,z,radius) || (sockel ? lager : tiere).trifft(x,z,radius) ||
        (hausspur.trifft(x,z,radius) && weit.trifft(x,z,radius)) ||
        (sockel ? mauer : waende).trifft(x,z,radius)) return true;
    const liste = haeuser.get(fach(raster(x),raster(z)));
    if (!innenErlaubt && liste) for (const ring of liste) if (imPolygon([x,z],ring)) return true;
    return false;
  }
  const amSockelGesperrt = (x:number,z:number,r:number)=>gesperrt(x,z,r,false,true);
  return { gesperrt, amSockelGesperrt, zufahrten, wandseiten, durchblick: licht.trifft, wechsel: pfade.trifft, hauptweg: wege.trifft };
}
