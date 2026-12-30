/** D1621. Aufmaß in m auf der Oberseite der Schalung. Nur ebene, zusammenhängende Felder. */
import daten from '../../content/dorfheute.json';
import type { Achse, Dorfteil } from './dorfteil.js';
import { mulberry } from './wandschaden.js';
import type { HausQuad } from './hausbauteil.js';
import type { Color } from 'three';

export interface Deckfeld {
  first: Achse;
  laenge: number;
  lauf: number;
  fall: number;
  ux: number;
  uz: number;
  seite: number;
  saat: number;
  ton: string;
  luecke?: { von:number; bis:number; nah:number; fern:number };
}

export type Pfanne = Omit<Dorfteil,'form'|'farbe'> & { folge:number };
/** Eine Reihe greift mit der unteren Nase über den flachen Kopf der nächsten.
 * x quer, y Dachnormale, z abwärts. Die Unterseite liegt am Kopf auf der Schalung. */
export function deckeFeld(f:Deckfeld): Pfanne[] {
  const {ux,uz,seite:s,first,fall,lauf,laenge} = f;
  const {breiteM,schrittM,uebergriffM} = daten.pfanne;
  const l = Math.hypot(lauf,fall), c = lauf/l, h = fall/l;
  const n = Math.max(1,Math.round(laenge/breiteM)), m = Math.max(1,Math.round(l/schrittM));
  const b = laenge/n, t = l/m;
  const zufall = mulberry(f.saat), teile:Pfanne[] = [];
  for (let i=0;i<n;i++) {
    const u = (i+.5)*b;
    for (let j=0;j<m;j++) {
      const anfang = Math.max(.045,j*t-.015), ende = (j+1)*t+uebergriffM-.015+zufall()*.009;
      const v = (anfang+ende)/2, d = ende-anfang;
      const luecke=f.luecke;
      if (luecke && u+b/2>luecke.von && u-b/2<luecke.bis && anfang*c<luecke.fern && ende*c>luecke.nah) continue;
      teile.push({ ort:[first[0]+u*ux-s*uz*v*c,first[1]-v*h,first[2]+u*uz+s*ux*v*c],
        x:[s*ux*(b-.002),0,s*uz*(b-.002)], y:[-s*uz*h,c,s*ux*h],
        z:[-s*uz*c*d,-h*d,s*ux*c*d], folge:zufall() });
    }
  }
  return teile;
}

/** Halbrundes Profil mit Endkappen und gekrümmten Bandeisen am Stirnbrett.
 * Die Leitungsachse liegt 75 mm vor der Kante. */
export function halbrinne(quad:HausQuad, punkt:(u:number,y:number,v:number)=>Achse,
  von:number,bis:number,v:number,oben:number,s:number,blech:Color,halter:Color) {
  const mitte = v+s*.075;
  const profil = (a:number,b:number,r:number,ton:Color) => {
    const P = (u:number,w:number) => punkt(u,oben-r*Math.sin(w),mitte+s*r*Math.cos(w));
    for (let i=0;i<6;i++) {
      const w=i*Math.PI/6, e=(i+1)*Math.PI/6;
      const p=P(a,w), q=P(b,w), t=P(b,e), l=P(a,e);
      const m=punkt(a,oben,mitte);
      const n:Achse=[p[0]+l[0]-2*m[0],p[1]+l[1]-2*oben,p[2]+l[2]-2*m[2]];
      quad(p,q,t,l,ton,n);
      if (ton===blech) quad(p,q,t,l,ton,[-n[0],-n[1],-n[2]]);
    }
  };
  profil(von,bis,.075,blech);
  const anzahl=Math.ceil((bis-von)/.84);
  for(let i=0;i<anzahl;i++) {
    const u=von+(i+.5)*(bis-von)/anzahl;
    profil(u-.018,u+.018,.081,halter);
  }
  for(const u of [von,bis]) {
    const m=punkt(u,oben,mitte), n=punkt(u===von?-1:1,0,0);
    for(let i=0;i<6;i++) {
      const p=(j:number)=>punkt(u,oben-.075*Math.sin(j*Math.PI/6),mitte+s*.075*Math.cos(j*Math.PI/6));
      quad(m,p(i),p(i+1),m,blech,n);
    }
  }
}

/** In der Dachfläche eines freien Flügels. a am First entlang, q quer dazu. */
export interface Dachloch { a:number; b:number; von:number; bis:number; rand:number }
export function offeneDeckung(loch:Dachloch, links:number, rechts:number, mitte:number,
  P:(a:number,q:number)=>Achse, quad:HausQuad, ton:Color, richtung:number) {
  const feld=(a:number,b:number,q:number,r:number)=>
    quad(P(a,q),P(b,q),P(b,r),P(a,r),ton,[0,richtung,0]);
  feld(links,loch.a,loch.rand,mitte);
  feld(loch.b,rechts,loch.rand,mitte);
  feld(loch.a,loch.b,loch.rand,loch.von);
  feld(loch.a,loch.b,loch.bis,mitte);
}
