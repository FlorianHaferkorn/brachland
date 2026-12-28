/** D1635. Geschlossene Felder in Wandmetern, u entlang der Grundrisskante.
 * An der Bruchlinie teilen sich Fernzeichnung und Schnitt dieselben Radien. */
import dorf from '../../content/dorfheute.json';
import wild from '../../content/wildwuchs.json';
import { mulberry } from './wandschaden.js';
import type { Oeffnung } from './efeuwuchs.js';

export const sektoren=32, formen=8;
export function bruchkarte() {
  const w=mulberry(dorf.muster.saat+1635);
  // Risse folgen Abschnitten schwacher Haftung. Eine lange Welle je
  // Flanke, darüber kurze Absätze. Alle Radien bleiben im Einheitsfeld.
  return Float32Array.from({length:formen*sektoren},(_,i)=>{
    const a=2*Math.PI*i/sektoren, k=Math.floor(i/sektoren);
    return .70+.092*Math.cos(3*a+5*k)+.081*Math.sin(5*a+3*k)+.20*(w()-.5);
  });
}
export interface Putzstelle {
  x:number; y:number; z:number; nx:number; nz:number;
  halb:number; hoch:number; form:number; stufe:number; grund:number;
}
export interface Kalkwand {
  x:number; z:number; nx:number; nz:number; boden:number; oben:number;
  laenge:number; stufe:number; stark:boolean; traufe:boolean;
  loecher:readonly Oeffnung[]; saat:number;
}

/** D1724. Freie Koordinaten eines intakten Putzfelds in m ab der
 * Wasserquelle. Pro Feld eine undichte Bank, bei mehreren die mit
 * der größten Überdeckung im Feld. Der Ablauf bleibt am Sockel im Lot.
 * Nur der erste Teil der Öffnungsliste enthält Fenster, danach Tore,
 * Türen und Mauerschäden. 11 und 12 sind freie Kennungen im raumUv. */
export function ablaufquelle(wand:Kalkwand,fenster:number,l:number,r:number,hi:number,traufe:number) {
  if(!wand.stufe) return;
  let bank:Oeffnung|undefined, deckung=0;
  for(let j=0;j<fenster;j++) {
    const o=wand.loecher[(j+wand.saat)%fenster];
    if(o.y0<hi || o.y0-hi>=wild.wand.bankM) continue;
    const breite=Math.min(r,o.u1)-Math.max(l,o.u0);
    if(breite>deckung+1e-6) { bank=o; deckung=breite; }
  }
  if(bank) return {u:(bank.u0+bank.u1)/2,y:bank.y0,art:11};
  if(wand.traufe && traufe-hi<wild.wand.traufM && hi<=traufe)
    return {u:0,y:traufe,art:12};
}

export function kalkfelder(wand:Kalkwand) {
  const {x,z,nx,nz,boden,oben,laenge,stufe,stark,loecher}=wand;
  const w=mulberry(wand.saat);
  let rest=dorf.kalk.stellen[stark?2:stufe===2?1:0];
  const gross=stark?1.32:stufe===2?1:.73;
  let fuss=false, leck=false;
  // Ein Feld ist bereits am Fenster, Tor oder Sockel zugeschnitten.
  // Nur dort, wo der ganze Rand hineinpasst, kann sich eine Scholle lösen.
  return (l:number,r:number,lo:number,hi:number):Putzstelle|undefined=>{
    if(rest<=0 || r-l<.32 || hi-lo<.21) return;
    const obenNass=wand.traufe && !leck && hi>=oben-.01;
    const unten=!fuss && lo<=boden+.56 && hi>=boden+.36;
    const bank=loecher.find(o=>Math.abs(o.y0-hi)<.01 && o.u0>l+.07 && o.u0<r-.07);
    const ecke=loecher.find(o=>Math.abs(o.y1-lo)<.01 && o.u1>l+.07 && o.u1<r-.07);
    if(!obenNass && !unten && !bank && !ecke) return;
    // Bei gepflegten Häusern bleiben viele Wandseiten unbeschädigt.
    if(!stark && w()<(stufe===0?.73:stufe===1?.46:.23)) return;
    const halb=Math.min((r-l)*.46,gross*(.18+.45*w()));
    const hoch=Math.min((hi-lo)*.46,gross*(.14+.26*w()));
    const ziel=obenNass ? (w()<.5?.46:laenge-.46)
      : bank?.u0 ?? ecke?.u1 ?? l+(r-l)*w();
    const u=Math.max(l+halb,Math.min(r-halb,ziel));
    const y=obenNass || bank ? hi-hoch : Math.min(hi-hoch,Math.max(lo,boden+.24)+hoch);
    if(unten) fuss=true;
    if(obenNass) leck=true;
    rest--;
    return {x:x-nz*u,y,z:z+nx*u,nx,nz,halb,hoch,form:Math.floor(w()*formen),stufe,grund:boden};
  };
}

/** Ein Setzriss beginnt an der Kerbe über einem Sturz. Maximal ein Riss
 * pro Wand, im geschlossenen Band bis zur nächsten Öffnung bzw. Traufe. */
export function eckriss(wand:Kalkwand) {
  const {loecher,stufe,stark,oben,laenge}=wand;
  const w=mulberry(wand.saat+19);
  if(!loecher.length || w()>(stark?.93:.22+.18*stufe)) return;
  const o=loecher[Math.floor(w()*loecher.length)], s=w()<.5?-1:1;
  const start=s<0?o.u0:o.u1;
  const ende=loecher.reduce((y,l)=>l.y0>=o.y1 && l.u1>start-.4 && l.u0<start+.4?Math.min(l.y0,y):y,oben);
  const h=Math.min(.29+w()*.61,ende-o.y1-.04,(s<0?start:laenge-start)*1.5);
  if(h<.13) return;
  const punkte=[[start,o.y1]];
  for(let i=1;i<=7;i++) {
    const u=start+s*h*(i*.052+.09*(w()-.5));
    const y=o.y1+h*i/7;
    if(loecher.some(l=>l!==o && y>l.y0 && l.y1>punkte[i-1][1] && u>l.u0-.08 && u<l.u1+.08)) break;
    punkte.push([u,y]);
  }
  return punkte;
}
