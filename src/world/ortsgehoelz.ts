/** D1724 · Wilde Hausgärten. Alle Längen in m, Winkel intern im Bogenmaß. */
import daten from '../../content/wildwuchs.json';
import type { Wildwuchsplan } from '../data/schema.js';
import { mulberry } from './wandschaden.js';
import { baumvorlage, scanvorlage } from './wildmodell.js';
import type { Wildpflanze } from './wildwuchs.js';

type Baum=keyof typeof daten.kronenbreite;
const spanne=([a,b]:readonly number[],t:number)=>a+(b-a)*t;
const umlauf=2*Math.PI;

/** Eigener Zufallsstrom pro Standort, unabhängig von der Zellenreihenfolge.
 * Eine grobe Altersklasse behält mehrere Kohorten. Die Schwankung der
 * Wuchshöhe erfolgt vor der Begrenzung auf das registrierte Vorlagenmaß. */
export function ortsbaum(plan:Wildwuchsplan['ort4'],saat:number,h:number) {
  const r=mulberry(saat), duerr=r()<plan.duerr;
  const art:Baum=duerr?'ahorn':plan.arten[Math.floor(r()*plan.arten.length)];
  const jung=duerr || h<daten.hochM[0] || r()<plan.jung;
  const hoehe=duerr?spanne(plan.duerrM,r()):spanne(jung?daten.jungM:daten.hochM,r());
  const vorlage=baumvorlage(art,hoehe,r());
  const drehung=r()*umlauf;
  const neigung=(2*r()-1)*plan.lichtGrad*Math.PI/180;
  // Die 2-D-Kollision umfasst die geneigte Achse bis Kopfhöhe. Der Fuß
  // bleibt am Saatpunkt. Der Schatten des Kronenraums folgt der Achse.
  const radius=vorlage.radius/Math.cos(neigung)+plan.kopfM*Math.abs(Math.tan(neigung));
  return {art,...vorlage,form:duerr?'duerr' as const:vorlage.form,drehung,neigung,radius};
}

/** Die mehrstämmige Hasel D543 trägt den oberen Schirm. Die einzelnen
 * Ruten der beiden Strauchscans und der Nessel bilden versetzte Säume.
 * Jeder Trieb hat einen eigenen Wurzelpunkt, auch auf geneigtem Grund. */
export function* ortshorst(x:number,z:number,saat:number, plan:Wildwuchsplan['ort4'],
  frei:(x:number,z:number,radius:number,hoehe:number)=>boolean,
  boden:(x:number,z:number)=>number, ziel:Wildpflanze[]) {
  const r=mulberry(saat), achse=r()*umlauf;
  const h=spanne(plan.haselM,r()), radius=h*plan.haselRadius;
  const anfang=ziel.length;
  if(frei(x,z,radius,h)) ziel.push({art:'hasel',form:'hasel',x,y:boden(x,z),z,
    hoehe:h,radius,drehung:achse,neigung:0,faktor:h/plan.haselVorlageM});
  for(let i=0;i<plan.triebe;i++) {
    if(i%3===0) yield;
    // Paarige Nesseln am äußeren Rand, Holz im Kern. Goldener Winkel
    // zur Verteilung der Startplätze, Richtung der Einzeltriebe unabhängig.
    const art=i<2?'holunder':i<5?'brombeere':'nessel';
    const a=achse+Math.PI*(3-Math.sqrt(5))*Math.min(i,5);
    const ab=spanne(plan.horstM,(Math.min(i,5)+r())/6);
    const u=x+ab*Math.cos(a), v=z-ab*Math.sin(a);
    const hoehe=art==='nessel'?spanne([1,daten.dickicht.nesselM[1]],r()):spanne(daten.unterwuchsM[art],r());
    const p=scanvorlage(art==='holunder'?'strauch1':art==='brombeere'?'strauch4':'nessel',hoehe);
    const drehung=r()*umlauf;
    if(frei(u,v,p.radius,p.hoehe))
      ziel.push({art,x:u,y:boden(u,v),z:v,...p,drehung,neigung:0});
  }
  // An einer engen Durchfahrt keinen vereinzelten Reststock aussäen.
  if(ziel.length-anfang<3) ziel.length=anfang;
}
