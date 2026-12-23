import { Color } from 'three';
import standort from '../../content/schieberhaus.json';
import dachmodelle from '../../public/world/oental-lod2.json';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import { baueLoD2Dach } from './lod2dach.js';
import { baueTraufspur, type Traufmaske } from './traufspur.js';
import type { LoD2Koerper } from './osm.js';

type Lage = [number,number];
type Punkt = [number,number,number];
const daten = dachmodelle[standort.gebaeudeIndex]?.koerper?.[0] as LoD2Koerper | undefined;

/** Dieselbe vermessene Hülle für Darstellung und Spieler, auch beim Laden einzelner Hauskacheln. */
export function schieberhausKoerper(punkte: readonly Lage[]) {
  return punkte[0]?.[0] === standort.osmEcke[0] && punkte[0][1] === standort.osmEcke[1] ? daten : undefined;
}

const BETON = new Color('#88877a'), STAHL = new Color('#514a41'), GLAS = new Color('#56645d');
const INNEN = new Color('#363a32'), ANSTRICH = new Color('#596358'), ROST = new Color('#795e47');
const SOCKEL = new Color('#645f51'), NASS = new Color('#616252'), KITT = new Color('#9a9684');

export const BRUCHBETON = new Color('#a09482');
export const SCHIEBERHAUS_BETON = [BETON, SOCKEL, NASS] as const;

/** Nur Hülle und Dachhaut sind amtlich. Wartungstor, Drahtglas und Werkstoffe sind Spielgestaltung. */
export function baueSchieberhaus(koerper: LoD2Koerper, nachWelt:(lat:number,lon:number)=>Lage, sockel:number,
  hoeheAn:(x:number,z:number)=>number, quad:HausQuad, tri:(a:Punkt,b:Punkt,c:Punkt,farbe:Color)=>void,
  putz:Color, deckung:Color, markierePutz?: Traufmaske, unterkante = sockel): void {
  const ring = koerper.grundriss.map(([lat,lon])=>nachWelt(lat,lon));
  const sign = Math.sign(ring.slice(1).reduce((sum,b,i)=>sum+ring[i][0]*b[1]-b[0]*ring[i][1],0));
  const traufe = sockel+koerper.t;
  const {fensterbreite,fensterhoehe,torbreite,torhoehe} = standort.fassade;
  for(let i=0;i<ring.length-1;i++){
    const [a,b] = [ring[i],ring[i+1]], l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(l<.01) continue;
    const t:Lage=[(b[0]-a[0])/l,(b[1]-a[1])/l], n:Lage=[sign*t[1],-sign*t[0]];
    const normal:Punkt=[n[0],0,n[1]];
    const welt=(u:number,y:number,v:number):Punkt=>[a[0]+t[0]*u+n[0]*v,y,a[1]+t[1]*u+n[1]*v];
    const flaeche=(u0:number,u1:number,y0:number,y1:number,v:number,f:Color) =>
      quad(welt(u0,y0,v),welt(u1,y0,v),welt(u1,y1,v),welt(u0,y1,v),f,normal);
    const kasten=fassadenKasten(quad,a,t,n);
    const vorne=n[1]>.6 && l>12;
    const achsen=vorne ? [l*.17,l*.47,l*.76] : l>14 ? [l*.19,l*.43,l*.67,l*.86] : l>5 ? [l*.52] : [];
    let anfang=0;
    const fuss=Math.min(sockel, unterkante);
    for(const [j,u] of achsen.entries()){
      const tor=vorne && j===1;
      const p=welt(u,0,0), tritt=hoeheAn(p[0],p[2]);
      const unten=tor ? tritt+.16 : Math.max(sockel+1.65,tritt+1.30);
      const oben=Math.min(traufe-.23,unten+(tor?torhoehe:fensterhoehe));
      const halb=(tor?torbreite:fensterbreite)/2, links=u-halb, rechts=u+halb;
      flaeche(anfang,links,fuss,traufe,0,putz);
      flaeche(links,rechts,fuss,unten,0,putz);
      flaeche(links,rechts,oben,traufe,0,putz);
      kasten(links-.095,links,unten-.05,oben+.10,-.25,.034,BETON);
      kasten(rechts,rechts+.095,unten-.05,oben+.10,-.25,.034,BETON);
      kasten(links,rechts,oben,oben+.11,-.25,.055,BETON);
      kasten(links-.08,rechts+.08,unten-.085,unten,-.25,tor?.26:.13,BETON);
      flaeche(links,rechts,unten,oben,-.23,tor?ANSTRICH:GLAS);
      if(tor){
        // Wartungsschwelle und flach im Kies liegende alte Vorplatzplatten.
        const ende = 4.3, vorzugsbreite = halb + .52;
        const bahn=(seite:number,st:number):Punkt=>{
          const p=welt(u+seite*vorzugsbreite,0,st);
          const gewicht=Math.max(0,1-st/1.1);
          p[1]=hoeheAn(p[0],p[2])+.046+.12*gewicht;
          return p;
        };
        for(let j=0;j<4;j++){
          const v=.16+j*ende/4, bis=v+ende/4-.025;
          // Abgescherte Ecke: zurückliegende, nach außen abfallende Bruchfläche
          // an zwei Platten. Die verbleibende Fläche folgt weiter der Geländeauflage.
          if (j === 1 || j === 3) {
            const seite = j === 1 ? 1 : -1;
            const a = bahn(-seite,v), b = bahn(seite,v);
            const c = bahn(seite,bis-(j === 1 ? .26 : .16)), d = bahn(seite*(j === 1 ? .71 : .84),bis);
            const e = bahn(-seite,bis), bruch = bahn(seite,bis);
            bruch[1] -= .046;
            quad(a,b,c,d,BETON,[0,1,0]);
            quad(a,d,e,e,BETON,[0,1,0]);
            quad(c,bruch,d,d,BRUCHBETON,[0,1,0]);
          } else quad(bahn(-1,v),bahn(1,v),bahn(1,bis),bahn(-1,bis),BETON,[0,1,0]);
        }
        kasten(u-.022,u+.022,unten,oben,-.23,-.20,STAHL);
        for(const e of [-1,1]) {
          for(let k=0;k<3;k++){
            const y=unten+.24+k*.92;
            kasten(u+e*.82-.36,u+e*.82+.36,y,y+.075,-.215,-.145,ROST);
            kasten(u+e*(halb-.075)-.042,u+e*(halb-.075)+.042,y-.048,y+.14,-.185,-.10,STAHL);
          }
          kasten(u+e*.16-.036,u+e*.16+.036,unten+.94,unten+1.22,-.22,-.08,STAHL);
          kasten(u+e*halb*.5-halb*.45,u+e*halb*.5+halb*.45,unten+.05,unten+.32,-.226,-.188,STAHL);
        }
      } else {
        for(const q of [.25,.50,.75]) {
          const m=links+q*2*halb;
          kasten(m-.022,m+.022,unten,oben,-.24,-.15,STAHL);
        }
        kasten(links,rechts,unten+.58,unten+.63,-.235,-.145,STAHL);
        if(j%2===0){
          const ecke=welt(links+.03,oben-.04,-.218);
          quad(ecke,welt(links+.43,oben-.04,-.218),welt(links+.20,oben-.38,-.218),ecke,INNEN,normal);
        }
        kasten(links,rechts,unten+.023,unten+.053,-.20,-.14,KITT);
      }
      anfang=rechts;
    }
    flaeche(anfang,l,fuss,traufe,0,putz);
    // Der mineralisch abgedunkelte Sockel folgt dem lokalen Geländeschnitt und spart das Tor aus.
    const anzahl=Math.ceil(l/1.05);
    for(let j=0;j<anzahl;j++){
      let u=j*l/anzahl, v=(j+1)*l/anzahl;
      const tor=vorne?achsen[1]:undefined;
      if(tor!==undefined && u<tor+torbreite/2 && v>tor-torbreite/2){
        if(u<tor-torbreite/2) v=tor-torbreite/2; else u=Math.max(u,tor+torbreite/2);
      }
      if(v-u<.015) continue;
      const rand=(u:number,delta:number) => {
        const p=welt(u,0,.018);p[1]=hoeheAn(p[0],p[2])+delta+Math.sin(u*.86+i)*.055;return p;
      };
      quad(rand(u,-.10),rand(v,-.10),rand(v,.36),rand(u,.36),SOCKEL,normal);
      quad(rand(u,.36),rand(v,.36),rand(v,.49),rand(u,.49),NASS,normal);
    }
  }
  baueLoD2Dach(koerper,nachWelt,sockel,traufe,(a,b,c,rolle,farbe)=>
    tri(a,b,c,farbe??(rolle==='deckung'?deckung:rolle==='wand'?putz:rolle==='rinne'?STAHL:BETON)),[],undefined,
    (a,b,n,tiefe,absenkung)=>{
      if(n[1]<.6 || Math.hypot(b[0]-a[0],b[2]-a[2])<12) return false;
      // Die Dachhaut kann ihre Kante entgegengesetzt zum Wandring liefern.
      const anfang=ring[2], ende=ring[3], anteil=standort.fassade.ablaufanteil;
      const x=anfang[0]+(ende[0]-anfang[0])*anteil, z=anfang[1]+(ende[1]-anfang[1])*anteil;
      const dx=b[0]-a[0],dz=b[2]-a[2];
      const station=((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz);
      return baueTraufspur(quad,a,b,n,standort.saat,hoeheAn,tiefe,absenkung,markierePutz,station);
    });
}
