/** D303: Körper im lokalen Fassadensystem, gesammelt im bestehenden Hausmesh. */
import type { Color } from 'three';

/** Auswahl und Eingangsadresse; undefined erhält die frühere Richtungsprobe, null setzt keine Tür. */
export interface HausReferenz {
  gebaeudeIndex?: number;
  mitte: readonly number[];
  vorne: readonly number[];
  eingang?: readonly number[] | null;
}

type Punkt = [number, number, number];
export type HausQuad = (a: Punkt, b: Punkt, c: Punkt, d: Punkt, farbe: Color, normal: readonly [number, number, number]) => void;

/** Die Wandscheibe ist im ganzen Rechteck ausgespart. Die abgesprengte Lippe
 * geht vorne in die Außenwand über, hinten in die nachweisbare Laibungstiefe. */
export function baueBetontor(quad: HausQuad, start: readonly number[], richtung: readonly number[],
  mitte: number, halb: number, fuss: number, sturz: number, rand: number, saat: number,
  haut: Color, bruch: Color, blech: Color) {
  const [tx,tz]=richtung, nx=tz, nz=-tx;
  const P=(u:number,y:number,d:number):Punkt=>[start[0]+tx*(mitte+u)+nx*d,y,start[1]+tz*(mitte+u)+nz*d];
  const aussen:Punkt=[nx,0,nz], hoehe=sturz-fuss;
  const keil=[.85,.64,.76,.32,.49,.21,.03,.17,.50,.40];
  for(const s of [-1,1]){
    const innenseite:Punkt=[-s*tx,0,-s*tz];
    const stark=(saat>.5)===(s>0);
    const profil=keil.map((wert,j)=>{
      const t=j/(keil.length-1), y=fuss+t*hoehe;
      const tiefe=rand*wert*(stark ? 1 : .24);
      return {y,lippe:P(s*(halb+tiefe),y,0),kern:P(s*(halb+.18*tiefe),y,-.095-.18*tiefe)};
    });
    for(let i=1;i<profil.length;i++){
      const a=profil[i-1], b=profil[i], ende=s*(halb+rand);
      quad(P(ende,a.y,0),P(ende,b.y,0),b.lippe,a.lippe,haut,aussen);
      quad(a.lippe,b.lippe,b.kern,a.kern,bruch,aussen);
      quad(a.kern,b.kern,P(s*halb,b.y,-.23),P(s*halb,a.y,-.23),bruch,innenseite);
    }
  }
  // Abgescherte Ecke des Sturzes und zurückliegende, geneigte Stahlsektionen.
  const teile=[-halb-rand,-halb,-.64*halb,-.46*halb,-.30*halb,.03*halb,.19*halb,.51*halb,halb,halb+rand];
  const verlust=[0,.03,.019,.09,.135,.06,.025,.052,.025,0];
  for(let i=1;i<teile.length;i++){
    const a=teile[i-1], b=teile[i], ya=sturz+verlust[i-1], yb=sturz+verlust[i];
    quad(P(a,sturz+.15,0),P(b,sturz+.15,0),P(b,yb,0),P(a,ya,0),haut,aussen);
    quad(P(a,ya,0),P(b,yb,0),P(b,sturz,-.23),P(a,sturz,-.23),bruch,[0,-1,0]);
  }
  for(let i=0;i<5;i++){
    const lo=fuss+hoehe*i/5, hi=fuss+hoehe*(i+1)/5;
    quad(P(-halb,lo,-.237),P(halb,lo,-.237),P(halb,hi-.032,-.258),P(-halb,hi-.032,-.258),blech,aussen);
    quad(P(-halb,hi-.032,-.258),P(halb,hi-.032,-.258),P(halb,hi,-.237),P(-halb,hi,-.237),blech,aussen);
  }
}

/** Behauene, liegende Blocklage. Fenster- und Türlaibungen behalten ihre freien Maße.
 * Das Profil läuft an beiden Wandenden aus. Dadurch bleiben auch schräge Hauskanten geschlossen. */
export function baueBlockwand(quad: HausQuad, start: readonly number[], richtung: readonly number[],
  laenge: number, unten: number, oben: number, loecher: readonly { u0: number; u1: number; y0: number; y1: number }[],
  holz: Color, saat: number): void {
  const [tx,tz]=richtung, nx=tz, nz=-tx;
  const normal:Punkt=[nx,0,nz];
  for (let j=Math.floor(unten/.22);j<Math.ceil(oben/.22);j++) {
    const fuss=j*.22, y0=Math.max(unten,fuss), y1=Math.min(oben,fuss+.22);
    if (y1-y0<.0005) continue;
    const wurf=.5+.5*Math.sin(j*24.321+saat);
    const rinde=.019+.024*wurf, bruch=.13+.12*wurf;
    const schnitte=loecher.filter(o=>o.y1>y0 && o.y0<y1);
    const schulter=fuss+.22*(j%3===0 ? 1-bruch : bruch);
    const ys=[y0,y1,...[schulter,...schnitte.flatMap(o=>[o.y0,o.y1])]
      .filter(y=>y>y0+.0001 && y<y1-.0001)];
    ys.sort((a,b)=>a-b);
    const punkt=(u:number,y:number):Punkt=>{
      const h=(y-fuss)/.22;
      const grat=(schulter-fuss)/.22;
      const flanke=Math.min(h/grat,(1-h)/(1-grat));
      const anschluss=Math.min(1,Math.max(0,u),Math.max(0,laenge-u));
      const tiefe=anschluss*rinde*flanke*(.73+.27*Math.sin(saat+j+u*.44));
      return [start[0]+u*tx+nx*tiefe,y,start[1]+u*tz+nz*tiefe];
    };
    for(let i=0;i<ys.length-1;i++){
      const lo=ys[i], hi=ys[i+1];
      if(hi-lo<.0001)continue;
      const hoehe=(lo+hi)*.5;
      const frei=(a:number,b:number)=>{
        if(b-a<.0001)return;
        // Im Blick sind die Durchbiegung und die seitlichen Fasen selbst dann
        // räumlich sichtbar, wenn in diesem Streifen kein Fenster liegt.
        const grenzen=a<.60 && b>laenge-.60 && b-a>1.4 ? [a,a+(b-a)*(.35+.30*wurf),b] : [a,b];
        for(let k=0;k<grenzen.length-1;k++){
          const u=grenzen[k],v=grenzen[k+1];
          quad(punkt(u,lo),punkt(v,lo),punkt(v,hi),punkt(u,hi),holz,normal);
        }
      };
      let rand=0;
      for (const o of schnitte.filter(o=>o.y0<hoehe&&o.y1>hoehe).sort((a,b)=>a.u0-b.u0)) {
        frei(rand,Math.max(0,Math.min(laenge,o.u0)));
        rand=Math.max(rand,o.u1);
      }
      frei(rand,laenge);
    }
  }
}

/** Keine Einzelmeshes: sechs Flächen je Bauteil mit korrekten Aussennormalen. `nurSchau` baut nur Vorder- und Rückseite, für dünne Bretter. */
export function fassadenKasten(quad: HausQuad, ursprung: readonly number[], richtung: readonly number[], normal: readonly number[]) {
  return (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, farbe: Color, nurSchau = false) => {
    const P = (u: number, y: number, v: number): Punkt => [ursprung[0] + richtung[0] * u + normal[0] * v, y,
      ursprung[1] + richtung[1] * u + normal[1] * v];
    quad(P(u0,y0,v1),P(u1,y0,v1),P(u1,y1,v1),P(u0,y1,v1),farbe,[normal[0],0,normal[1]]);
    quad(P(u1,y0,v0),P(u0,y0,v0),P(u0,y1,v0),P(u1,y1,v0),farbe,[-normal[0],0,-normal[1]]);
    if (nurSchau) return;
    quad(P(u0,y0,v0),P(u0,y0,v1),P(u0,y1,v1),P(u0,y1,v0),farbe,[-richtung[0],0,-richtung[1]]);
    quad(P(u1,y0,v1),P(u1,y0,v0),P(u1,y1,v0),P(u1,y1,v1),farbe,[richtung[0],0,richtung[1]]);
    quad(P(u0,y1,v0),P(u0,y1,v1),P(u1,y1,v1),P(u1,y1,v0),farbe,[0,1,0]);
    quad(P(u0,y0,v1),P(u0,y0,v0),P(u1,y0,v0),P(u1,y0,v1),farbe,[0,-1,0]);
  };
}

/** Nahezu kollineare Ecken entfernen; höchstens 1,5 cm Abweichung am Grundriss. */
export function vereinfacheHauswand(p: readonly PunktXZ[]): PunktXZ[] {
  const ring = p.slice(0, -1).filter((b, i, alle) => {
    const a=alle[(i+alle.length-1)%alle.length], c=alle[(i+1)%alle.length];
    const la=Math.hypot(b[0]-a[0],b[1]-a[1]), lb=Math.hypot(c[0]-b[0],c[1]-b[1]);
    const kreuz=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    const vor=(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]);
    return la<1e-6 || lb<1e-6 || vor<=0 || Math.abs(kreuz)/(la+lb)>0.015;
  });
  return ring.length >= 3 ? [...ring,ring[0]] : [...p];
}
type PunktXZ = [number, number];

/** Geneigte Bank mit vorspringender Tropfkante und Anschluss an die Laibung. */
export function baueFassadenbank(
  quad: HausQuad, punkt: (u: number, y: number, v: number) => Punkt, halb: number, y: number,
  laibung: number, vor: number, tangente: PunktXZ, normal: PunktXZ, farbe: Color,
) {
  const a = punkt(-halb, y, laibung), b = punkt(halb, y, laibung);
  const c = punkt(halb, y - .035, vor), d = punkt(-halb, y - .035, vor);
  const tiefer = ([x, y, z]: Punkt): Punkt => [x, y - .055, z];
  const unten = [a, b, c, d].map(tiefer);
  quad(a, b, c, d, farbe, [0, 1, 0]);
  quad(d, c, unten[2], unten[3], farbe, [normal[0], 0, normal[1]]);
  quad(a, d, unten[3], unten[0], farbe, [-tangente[0], 0, -tangente[1]]);
  quad(c, b, unten[1], unten[2], farbe, [tangente[0], 0, tangente[1]]);
  quad(unten[0], unten[1], unten[2], unten[3], farbe, [0, -1, 0]);
}

/** Durchgehender sechsseitiger Rohrquerschnitt auch über den Knien. */
export function baueFassadenFallrohr(
  quad: HausQuad, welt: (u: number, y: number, v: number) => Punkt, u: number,
  verlauf: readonly (readonly [y: number, v: number])[], farbe: Color, radius = .053,
) {
  const mittelpunkte = verlauf.map(([y, v]) => welt(u, y, v));
  const ringe = verlauf.map(([y, v], i) => {
    const [y0, v0] = verlauf[Math.max(0, i - 1)], [y1, v1] = verlauf[Math.min(verlauf.length - 1, i + 1)];
    const laenge = Math.hypot(y1 - y0, v1 - v0);
    return Array.from({ length: 6 }, (_, ecke) => {
      const winkel = ecke * Math.PI / 3, quer = Math.sin(winkel) * radius;
      return welt(u + Math.cos(winkel) * radius, y - quer * (v1 - v0) / laenge, v + quer * (y1 - y0) / laenge);
    });
  });
  for (let i = 1; i < ringe.length; i++) for (let k = 0; k < 6; k++) {
    const ende = (k + 1) % 6;
    const a = ringe[i - 1][k], b = ringe[i - 1][ende], c = ringe[i][ende], d = ringe[i][k];
    const m = mittelpunkte[i - 1], n = mittelpunkte[i];
    quad(a, b, c, d, farbe, [
      (a[0] + b[0] - 2*m[0]) + (c[0] + d[0] - 2*n[0]),
      (a[1] + b[1] - 2*m[1]) + (c[1] + d[1] - 2*n[1]),
      (a[2] + b[2] - 2*m[2]) + (c[2] + d[2] - 2*n[2]),
    ]);
  }
}
