/** D1635. Ortsfeste Wurzeln im Werkstatthof. Alle drei Stufen benutzen
 * dieselben ersten Halme. Jede Gruppe beginnt mit einem anderen Stock. */
import dorf from '../../content/dorfheute.json';
import type { Krautstandort } from './hofkraut.js';
import { mulberry } from './wandschaden.js';
import { dorfsaum, dorfwiesenAnteil, lagergras, rasenwuchs } from './dorfwiese.js';

const { mitte, radienM, kurzhalmM, rasen, blattbreiteM } = dorf.muster.wiese;
const [zahl] = rasen.halme;
export const EINSTAND = .003;
export interface Rasenstueck {
  x:number; y:number; z:number; dx:number; dz:number; radius:number;
}

/** Vier Grundrisse mit je 15 kleinen Horsten. Vier Vierteldrehungen und
 * Spiegelung erhalten die quadratische Grundfläche. Die ersten vier
 * Horste liegen in verschiedenen Vierteln, damit die Fernstufe streut. */
function grundriss(w:()=>number) {
  const stock = Array.from({length:15},(_,i)=>{
    const x = i<4 ? ((i&1)-.5)*.49+(w()-.5)*.28 : (w()-.5)*.86;
    const z = i<4 ? ((i>>1)-.5)*.49+(w()-.5)*.28 : (w()-.5)*.86;
    return {x,z,richtung:w()*2*Math.PI};
  });
  return Array.from({length:zahl},(_,i)=>{
    const p = stock[i%stock.length], a = p.richtung+2.4*Math.floor(i/stock.length)+w()-.5;
    return {x:p.x+(w()-.5)*.14,z:p.z+(w()-.5)*.14,u:Math.cos(a),v:Math.sin(a),
      biegung:.23+.49*w(),wuchs:(w()-.5)*.28,stroh:w()*.3};
  });
}

/** Zwei Vierergruppen pro Blatt. Lokaler Fuß in m und Höhe, dann
 * Biegerichtung, Ausladung in m und Strohanteil. Höhe null sperrt
 * genau diese Wurzel, etwa am Torweg. Nur einmal beim Aufbau beproben. */
export function rasenfeld(ort:Krautstandort) {
  const w = mulberry(dorf.muster.saat+11);
  const rand = mulberry(dorf.muster.saat+24);
  const muster = Array.from({length:4},()=>grundriss(w));
  const r = rasen.rasterM, nx = Math.ceil(radienM[0]/r), nz = Math.ceil(radienM[1]/r);
  const stuecke:Rasenstueck[] = [];
  const daten = new Float32Array(4*nx*nz*zahl*8);
  for(let i=-nx;i<nx;i++) for(let j=-nz;j<nz;j++) {
    const x=Math.fround(mitte[0]+(i+.5)*r), z=Math.fround(mitte[1]+(j+.5)*r);
    const y=Math.fround(ort.hoehe(x,z));
    const form=muster[Math.floor(w()*muster.length)], spiegel=w()<.5?-1:1;
    const dreh=Math.floor(w()*4), c=[1,0,-1,0][dreh], s=[0,1,0,-1][dreh];
    let radius=0;
    const start=stuecke.length*zahl*8;
    for(let k=0;k<zahl;k++) {
      const p=form[k], n=start+8*k;
      daten[n+3]=0;
      const a=Math.fround(x+r*(c*spiegel*p.x-s*p.z)), b=Math.fround(z+r*(s*spiegel*p.x+c*p.z));
      const anteil=dorfwiesenAnteil(a,b), los=rand();
      if(los>=anteil || ort.biom(a,b)!=='siedlung' || ort.belegt(a,b)) continue;
      const zug=rasenwuchs(a,b);
      if(los>=anteil*zug.dichte*dorfsaum(ort.wandabstand(a,b),zug.hoehe)) continue;
      const h=kurzhalmM[0]+(kurzhalmM[1]-kurzhalmM[0])*Math.max(0,Math.min(1,zug.hoehe+p.wuchs));
      const grund=ort.hoehe(a,b)-y-EINSTAND;
      daten[n]=a-x; daten[n+1]=grund; daten[n+2]=b-z; daten[n+3]=h+EINSTAND;
      daten[n+4]=c*spiegel*p.u-s*p.v; daten[n+5]=s*spiegel*p.u+c*p.v;
      daten[n+6]=h*p.biegung; daten[n+7]=p.stroh+.42*lagergras(a,b,1);
      // Hülle von der Stückmitte bis zur Spitze, mit maximaler Windlast und Blattbreite.
      radius=Math.max(radius,Math.hypot(a-x,grund,b-z)+Math.hypot(h+EINSTAND,h*p.biegung+.352*h*h)+.025);
    }
    if(!radius) continue;
    const dx=(ort.hoehe(x+r/2,z)-ort.hoehe(x-r/2,z))/r;
    const dz=(ort.hoehe(x,z+r/2)-ort.hoehe(x,z-r/2))/r;
    stuecke.push({x,y,z,dx,dz,radius});
  }
  return {stuecke,daten:daten.slice(0,stuecke.length*zahl*8)};
}

/** Halmquerschnitte vom Fuß zur Spitze. X ist die halbe Blattbreite in m,
 * Y die relative Höhe, Z der quadratische Biegeanteil unter Eigenlast. */
export function halmstreifen(stufe:number) {
  const breite=blattbreiteM*rasen.breite[stufe]/2;
  const profil=stufe===0 ? [[0,.78],[.37,1],[.72,.72]] : stufe===1 ? [[0,.86],[.54,1]] : [[0,1]];
  const punkte:number[][]=[];
  for(const [h,b] of profil) for(const seite of [-1,1]) punkte.push([seite*b*breite,h,h*h]);
  punkte.push([0,1,1]);
  return punkte;
}
