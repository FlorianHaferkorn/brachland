import { ShapeUtils, Vector2 } from 'three';
import { mulberry } from './props.js';
import { teileAmBodenraster } from './strassenquerschnitt.js';
import { KACHEL, hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Bandstueck } from './baender.js';

// Welt-X, Welt-Z, Höhe, Querkoordinate, Station. Auch eingefügte Ecken
// behalten die Projektion des Materials auf das ursprüngliche Deckdreieck.
type Ecke = [number, number, number, number, number];
const mische = (a: Ecke, b: Ecke, t: number): Ecke => [
  a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t,
  a[3] + (b[3]-a[3])*t, a[4] + (b[4]-a[4])*t,
];

/** Schneidet eine Fehlstelle in eines der zwei bereits geschriebenen Dreiecke.
 * Außenkanten und ursprüngliche Diagonale bleiben durchgehende Meshkanten. */
export function schneideAsphaltbruch(st: Bandstueck, feld: HoehenFeld, schritt: number,
  position: number[], uv: number[], aufgabe: (id: number | undefined, x: number, z: number) => number,
  bruchpegel?: number[]) {
  const meter = st.v2 - st.v1;
  if (meter < 1.65 || Math.hypot(st.nx, st.nz) < 1.1) return;
  const saat = Math.imul(Math.round(st.ax * 10), 73856093) ^ Math.imul(Math.round(st.az * 10), 19349663);
  const zufall = mulberry(saat);
  if (zufall() > .33 || aufgabe(st.osmWeg, (st.ax + st.bx)/2, (st.az + st.bz)/2) < .96) return;
  const start = position.length - 18, startUv = uv.length - 12;
  const ecken: Ecke[] = Array.from({length: 6}, (_, i) => [
    position[start + i*3], position[start + i*3 + 2], position[start + i*3 + 1],
    uv[startUv + i*2], uv[startUv + i*2 + 1],
  ]);
  const seite = zufall() < .5 ? 0 : 3;
  const aussen = ecken.slice(seite, seite + 3);
  const mitte = mische(mische(aussen[0], aussen[1], .33 + .33*zufall()), aussen[2], .27 + .15*zufall());
  // Die Begrenzung auf die tatsächlich freie Schicht vermeidet Durchscheinen
  // von Terrainkuppen auch zwischen den Ecken. Feinreliefgebiete aussparen.
  if (feld.feinrelief?.umfasst(mitte[0], mitte[1], meter + Math.hypot(st.nx,st.nz)*2)) return;
  let tiefe = .043 + .034*zufall();
  const raster = { ursprung: [-feld.breiteMeter/2, -feld.tiefeMeter/2] as [number,number], schritt };
  teileAmBodenraster(aussen, raster, teile => {
    for (const [x, z, y] of teile)
      tiefe = Math.min(tiefe, y - hoeheAufFlaeche(feld,x,z,schritt) - .012);
  });
  if (tiefe < .032) return;

  const lippe: Ecke[] = [], fuss: Ecke[] = [], grundrand: Ecke[] = [], steilheit: number[] = [];
  const breite = .34 + .33*zufall(), keilrichtung = zufall() > .5 ? 1 : -1;
  const randseite = zufall() > .5 ? 1 : -1, halbbreite = Math.hypot(st.nx, st.nz);
  for (let k = 0; k < 3; k++) {
    // Der lange Arm folgt dem Radlauf. Seitlich versetzte, ungleich lange
    // Bruchstücke lassen die Form an einem Ende in eine schmale Zunge laufen.
    for (const t of [0, .13 + .07*zufall(), .29 + .09*zufall(), .52 + .08*zufall(), .76 + .08*zufall()]) {
      const rand = mische(aussen[k], aussen[(k+1)%3], t);
      const entlang = (rand[4] - mitte[4])*keilrichtung;
      const quer = (rand[3] - mitte[3])*halbbreite*randseite - .20*entlang;
      const laenge = breite * (entlang > 0 ? 2.45 : .96);
      const anteil = Math.min(.86, (.70 + .43*zufall())/Math.hypot(quer/breite, entlang/laenge));
      const oben = mische(mitte, rand, anteil);
      // An der Querflanke steht die Decke stellenweise scharf. Im langen
      // Auslauf füllt zermahlener Belag fast die ganze Flankenhöhe wieder auf.
      const steil = Math.max(0, Math.min(1, .32 + (.89*quer - .56*entlang)/Math.hypot(quer,entlang)));
      const unten = mische(oben, mitte, .05 + .13*zufall() + .10*(1-steil));
      const innen = mische(unten, mitte, .13 + .11*zufall() + .26*(1-steil));
      unten[2] -= tiefe*(.05 + .79*steil);
      innen[2] -= tiefe*(.78 + .13*zufall());
      lippe.push(oben);
      fuss.push(unten);
      grundrand.push(innen);
      steilheit.push(steil);
    }
  }
  // Das Wegstück gehört der Kachel seiner Mitte. Wo der eigentliche
  // Ausbruch ins Terrain einer Nachbarkachel ragen würde, deren Höhe bei
  // gemischten LODs unbekannt ist, bleibt die bestehende Fahrbahn geschlossen.
  const kachelX = (x: number) => Math.floor((x + feld.breiteMeter/2)/KACHEL);
  const kachelZ = (z: number) => Math.floor((z + feld.tiefeMeter/2)/KACHEL);
  const ix = kachelX((st.ax + st.bx)/2), iz = kachelZ((st.az + st.bz)/2);
  if (lippe.some(([x,z]) => kachelX(x) !== ix || kachelZ(z) !== iz)) return;
  const flach = (e: Ecke) => new Vector2(e[0], e[1]);
  const decke = [...aussen, ...lippe];
  const dreiecke = ShapeUtils.triangulateShape(aussen.map(flach), [lippe.map(flach)]);
  if (dreiecke.length !== decke.length) return;
  position.length = start;
  uv.length = startUv;
  const schichten: number[] = [];
  const schreibe = (a: Ecke, b: Ecke, c: Ecke, schicht: number) => {
    for (const [x,z,y,u,v] of [a,b,c]) {
      position.push(x,y,z);
      uv.push(u,v);
      schichten.push(schicht);
    }
  };
  const neben = seite ? 0 : 3;
  schreibe(ecken[neben],ecken[neben+1],ecken[neben+2],0);
  // Earcut liefert positive XY-Flächen. In der XZ-Ebene liegt oben bei -XZ.
  for (const [a,b,c] of dreiecke) schreibe(decke[a],decke[c],decke[b],0);
  const grund: Ecke = [...mitte];
  grund[2] -= tiefe;
  const innenAb = position.length;
  for (let k = 0; k < lippe.length; k++) {
    const j = (k+1)%lippe.length;
    const steil = .5*(steilheit[k]+steilheit[j]);
    // Am Übergang sinkt ein Rest der ursprünglichen Deckscholle mit ab.
    const stirn = steil > .52 ? 1 : steil > .26 ? 0 : 2;
    schreibe(lippe[k],lippe[j],fuss[j],stirn);
    schreibe(lippe[k],fuss[j],fuss[k],stirn);
    schreibe(fuss[k],fuss[j],grundrand[j],2);
    schreibe(fuss[k],grundrand[j],grundrand[k],2);
    schreibe(grundrand[k],grundrand[j],grund,2);
  }
  if (bruchpegel) {
    // Auch flache Restschollen (Schicht 0) gehören zur Mulde. Der tiefste
    // Punkt kann auf einer geneigten Straße seitlich der Mitte liegen.
    const ueberlauf = Math.min(...lippe.map(e => e[2]));
    let sohle = ueberlauf;
    for (let i=innenAb+1; i<position.length; i+=3) sohle = Math.min(sohle,position[i]);
    // Millimeter, Kapazität + 1 zur Unterscheidung vom ungeschnittenen
    // Band (0). Auch Höhen oberhalb des Überlaufs linear interpolieren.
    const kennung = 1 + Math.round(1000*(ueberlauf-sohle));
    for (let i=innenAb; i<position.length; i+=3) {
      bruchpegel[i/3*2] = kennung;
      bruchpegel[i/3*2+1] = Math.round(1000*(position[i+1]-sohle));
    }
  }
  return schichten;
}
