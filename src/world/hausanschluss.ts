/** D1721. Der Bestand aus D740 schützt die Wege im Planum. Beim Anschließen
 * der einzelnen Auflager darf der zusätzliche Auftrag diesen Schutz nicht aufheben. */
import type { Hauslage } from './hauslage.js';
import { baueWegabstand } from './hausplanum.js';
import { FELDWEG_TEILE, hoeheAufFlaeche, LOD_STUFEN, type HoehenFeld } from './lod.js';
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
  if (weg && feld.feldwegrelief) {
    for (const l of neu) boden.feldwegrelief = rundeBoeschung(boden,l,weg);
  }
  return boden;
}

/** Die groben Dreiecke erzeugen am schrägen Weg alle zwei Meter einen
 * Knick. Einmalig im vorhandenen 50-cm-Raster abrunden. Der Filter mittelt
 * symmetrisch über 2 m, lässt eine Ebene also unverändert. */
function rundeBoeschung(feld: HoehenFeld, l: Hauslage, weg: HoehenFeld['hoehe']) {
  const alt = feld.feldwegrelief!, schritt = LOD_STUFEN[0].schritt, fein = schritt/FELDWEG_TEILE;
  const mitte = l.welt(l.b.laenge/2,l.vorn+l.b.spiel.auslaufM/2);
  const radius = l.b.laenge/2+l.b.spiel.auslaufM;
  const x0 = Math.floor((mitte[0]-radius+feld.breiteMeter/2)/fein)*fein-feld.breiteMeter/2;
  const z0 = Math.floor((mitte[1]-radius+feld.tiefeMeter/2)/fein)*fein-feld.tiefeMeter/2;
  const n = Math.ceil(2*radius/fein)+2;
  const hub = new Float32Array(n*n), hoehen = new Float64Array(n*n).fill(NaN);
  const hoehe = (i:number,j:number) => {
    const k = i+n*j;
    if (Number.isNaN(hoehen[k])) hoehen[k] = hoeheAufFlaeche(feld,x0+i*fein,z0+j*fein);
    return hoehen[k];
  };
  const weich = (d:number) => {
    const t = Math.max(0,Math.min(1,d/schritt));
    return t*t*(3-2*t);
  };
  // Binomialfilter. Unter den Auflagern bleiben auch die drei Eckpunkte
  // jedes berührten Feindreiecks fest.
  const kern = [1,4,6,4,1];
  const {saum,auslaufM,hang} = l.b.spiel;
  const vorne = l.b.breite/2 + saum.breiteM + saum.abstandM;
  let links=n, rechts=0, oben=n, unten=0;
  for (let j=2;j<n-2;j++) for (let i=2;i<n-2;i++) {
    const x=x0+i*fein, z=z0+j*fein, d=weg(x,z);
    if (d<=0 || d>=auslaufM) continue;
    const [u,v] = l.lokal(x,z);
    const abstand = Math.hypot(Math.max(-u,0,u-l.b.laenge),Math.max(0,v-vorne));
    if (l.teile.some(t=>Math.hypot(Math.max(t.x0-u,0,u-t.x1),Math.max(t.z0-v,0,v-t.z1))<fein*Math.SQRT2)) continue;
    const anteil = weich((abstand-fein)*FELDWEG_TEILE)*weich(auslaufM-d)
      *weich(radius-Math.hypot(x-mitte[0],z-mitte[1]))*l.anschluss(x,z,schritt);
    if (!anteil) continue;
    let summe = 0;
    for (let a=0;a<5;a++) for (let b=0;b<5;b++)
      summe += kern[a]*kern[b]*hoehe(i+a-2,j+b-2);
    const grenze = d*hang!.wegGrenze;
    hub[i+j*n] = anteil*Math.max(-grenze,Math.min(grenze,summe/256-hoehe(i,j)));
    links=Math.min(links,i); rechts=Math.max(rechts,i);
    oben=Math.min(oben,j); unten=Math.max(unten,j);
  }
  return {
    umfasst: (x:number,z:number,r:number) => (x+r>=x0+links*fein && x-r<=x0+rechts*fein
      && z+r>=z0+oben*fein && z-r<=z0+unten*fein) || alt.umfasst(x,z,r),
    versatz: (x:number,z:number) => {
      const i=Math.round((x-x0)/fein), j=Math.round((z-z0)/fein);
      return alt.versatz(x,z)+(i>=links && i<=rechts && j>=oben && j<=unten ? hub[i+j*n] : 0);
    },
  };
}
