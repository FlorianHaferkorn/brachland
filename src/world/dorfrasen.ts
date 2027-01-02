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
    // Die Höhe der Mitte erst beim ersten Halm, leere Stücke brauchen sie nicht.
    let y=NaN;
    const form=muster[Math.floor(w()*muster.length)], spiegel=w()<.5?-1:1;
    const dreh=Math.floor(w()*4), c=[1,0,-1,0][dreh], s=[0,1,0,-1][dreh];
    let radius=0;
    const start=stuecke.length*zahl*8;
    for(let k=0;k<zahl;k++) {
      const p=form[k], n=start+8*k;
      daten[n+3]=0;
      const a=Math.fround(x+r*(c*spiegel*p.x-s*p.z)), b=Math.fround(z+r*(s*spiegel*p.x+c*p.z));
      const anteil=dorfwiesenAnteil(a,b), los=rand();
      // Das Billige zuerst (D1806). Saum und Dichte sind höchstens 1, die Auswahl bleibt dieselbe.
      if(los>=anteil) continue;
      const zug=rasenwuchs(a,b);
      if(los>=anteil*zug.dichte || ort.biom(a,b)!=='siedlung'
        || los>=anteil*zug.dichte*dorfsaum(ort.wandabstand(a,b),zug.hoehe) || ort.belegt(a,b)) continue;
      const h=kurzhalmM[0]+(kurzhalmM[1]-kurzhalmM[0])*Math.max(0,Math.min(1,zug.hoehe+p.wuchs));
      if(!radius) y=Math.fround(ort.hoehe(x,z));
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

/** Rasenstücke außerhalb des abgenommenen Hofs. Die Tore kommen bei der
 * normalen Kachelarbeit hinzu. Standorte werden nur in ihrem Umkreis gesperrt. */
type Tuer = import('./hausaufnahme.js').Oeffnung;
export const RASENRASTER = rasen.rasterM;
const r = RASENRASTER, halb = r/2, rand = Math.SQRT2*halb;
const schluessel = (i:number,j:number) => i*65536+j;

/** `sperre` liest dieselben Zellen für den Grasteppich mit (D1856). */
export function rasenzugaenge(sperre?:{ tuer(t:Tuer,belegt:(i:number,j:number)=>boolean):void }) {
  const sperren = new Set<number>();
  let stand = 0;
  const belegt = (i:number,j:number) => sperren.has(schluessel(i,j));
  return {
    get stand() { return stand; },
    eingang(t:Tuer) {
      // 1,65 m Antritt wie im Kontaktatlas. Der Puffer schließt auch die
      // äußersten Stöcke der beiden benachbarten Rasenstücke aus.
      const vor = 1.65 + rand, seite = t.breite/2 + .35 + rand;
      const a = Math.hypot(vor,seite);
      for(let i=Math.floor((t.x-a)/r);i<=(t.x+a)/r;i++)
        for(let j=Math.floor((t.z-a)/r);j<=(t.z+a)/r;j++) {
          const x=(i+.5)*r-t.x, z=(j+.5)*r-t.z;
          const v=x*t.nx+z*t.nz;
          if(v>=-rand && v<=vor && Math.abs(z*t.nx-x*t.nz)<=seite) sperren.add(schluessel(i,j));
        }
      stand=sperren.size;
      sperre?.tuer(t,belegt);
    },
    /** D1859: Zellen, deren Fläche der Spritzschutz längs durchläuft. */
    streifen(plan:import('./hausfuss.js').Hausfuss) {
      for(const {von,bis} of plan.felder) for(const t of [0,.25,.5,.75,1])
        sperren.add(schluessel(Math.floor((von[1][0]+(bis[1][0]-von[1][0])*t)/r),Math.floor((von[1][2]+(bis[1][2]-von[1][2])*t)/r)));
      stand=sperren.size;
    },
    belegt,
  };
}

export interface Rasenort extends Krautstandort {
  wegkante:(x:number,z:number)=>number;
  tritt?:(x:number,z:number)=>number;
  sonderhof:(x:number,z:number)=>boolean;
  zugaenge:ReturnType<typeof rasenzugaenge>;
}

/** 4 Grundrisse × 4 Drehungen × 2 Spiegelungen. Gleiche Blattreihenfolge
 * und gleiche mittlere Dichte wie im Hof, ohne eine Karte je Wiese. */
export function rasenvorlagen() {
  const w = mulberry(dorf.muster.saat+11);
  const daten = new Float32Array(32*zahl*8);
  for(let m=0;m<4;m++) {
    const form=grundriss(w);
    for(let d=0;d<8;d++) {
      const c=[1,0,-1,0][d%4], s=[0,1,0,-1][d%4], spiegel=d<4?1:-1;
      for(let k=0;k<zahl;k++) {
        const p=form[k], n=((8*m+d)*zahl+k)*8;
        daten[n]=r*(c*spiegel*p.x-s*p.z); daten[n+2]=r*(s*spiegel*p.x+c*p.z);
        daten[n+1]=w(); daten[n+3]=p.wuchs;
        daten[n+4]=c*spiegel*p.u-s*p.v; daten[n+5]=s*spiegel*p.u+c*p.v;
        daten[n+6]=p.biegung; daten[n+7]=p.stroh;
      }
    }
  }
  return daten;
}

export interface Dorfstueck extends Rasenstueck {
  i:number; j:number; form:number; zug:number; dichte:number;
}

/** Nur Siedlung und anschließende Wiesen. Der Hausplanum-Index reicht
 * durch die Höfe. Am Ortsrand schließt der 16-m-Saum an die Bergwiese an. */
export function rasenplatz(ort:Rasenort,i:number,j:number,luecke?:()=>void):Dorfstueck | undefined {
  const x=Math.fround((i+.5)*r), z=Math.fround((j+.5)*r);
  const biom=ort.biom(x,z);
  if(biom!=='siedlung' && biom!=='wiese') return;
  if(((x-mitte[0])/(radienM[0]+rand))**2 + ((z-mitte[1])/(radienM[1]+rand))**2<=1.001 ||
    ort.sonderhof(x,z) || ort.belegt(x,z)) return;
  const wand=ort.wandabstand(x,z);
  if(wand<.15+rand) return;
  if(biom==='wiese' && wand>16 && ort.biom(x-16,z)!=='siedlung' && ort.biom(x+16,z)!=='siedlung'
    && ort.biom(x,z-16)!=='siedlung' && ort.biom(x,z+16)!=='siedlung') return;
  const weg=ort.wegkante(x,z), tritt=ort.tritt?.(x,z) ?? 0;
  if(weg<=rand || tritt>.24) return;
  const {hoehe,dichte}=rasenwuchs(x,z);
  // Dieselbe Untergrenze am Wandfuß. An Weg und Trittfläche vereinzeln
  // sich erst die Horste, dann laufen die verbliebenen Halme aus.
  const frei=Math.min(1,(weg-rand)/dorf.muster.wiese.saumbreiteM,1-tritt/.24);
  const anteil=dichte*dorfsaum(wand,hoehe)*frei*frei*(3-2*frei);
  if(anteil<.001) {
    // Wo Tritt und Trockenheit eine echte Lücke lassen, darf kein
    // einzelner Kartenhorst der bisherigen Schicht zurückbleiben.
    luecke?.();
    return;
  }
  const h=ort.hoehe;
  // Tangentialebene aus dem gezeichneten Gelände. Auf Kuppen und an
  // Geländeknicken die gemeinsame Sohle bis an die tiefste Ecke setzen.
  const a=h(x-halb,z-halb),b=h(x+halb,z-halb),c=h(x-halb,z+halb),d=h(x+halb,z+halb);
  const dx=(b+d-a-c)/(2*r), dz=(c+d-a-b)/(2*r);
  const y=Math.min(h(x,z), (a+d)/2,(b+c)/2,
    h(x-halb,z)+halb*dx,h(x+halb,z)-halb*dx,h(x,z-halb)+halb*dz,h(x,z+halb)-halb*dz);
  // Keine Grasnarbe auf nackten Steilabfällen über 45 Grad.
  if(dx*dx+dz*dz>1) return;
  let hash=Math.imul(i,374761393)+Math.imul(j,668265263)+dorf.muster.saat;
  hash=Math.imul(hash^(hash>>>13),1274126177);
  // Hülle um die halbe Maximalhöhe. Seitliche Auslage einschließlich
  // Wind, Blattbreite und Spielraum für die zusätzliche Regenlast.
  const radius=Math.hypot(rand+.24,.13+rand*Math.hypot(dx,dz));
  return {x,y,z,dx,dz,i,j,radius,form:hash>>>27,zug:hoehe,dichte:anteil};
}
