/** D1724 · Wilde Hausgärten. Alle Längen in m, Winkel intern im Bogenmaß. */
import daten from '../../content/wildwuchs.json';
import type { Wildwuchsplan } from '../data/schema.js';
import { mulberry, wertrauschen } from './wandschaden.js';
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

/** Schirm und Hecke. Alle Wurzeln stehen auf dem örtlichen Gelände.
 * Die niedrigen Stöcke greifen entlang der Achse ineinander. */
export function* ortshorst(x:number,z:number,saat:number, plan:Wildwuchsplan['ort4'],
  frei:(x:number,z:number,radius:number,hoehe:number)=>boolean,
  boden:(x:number,z:number)=>number, ziel:Wildpflanze[], richtung?:number) {
  const r=mulberry(saat), achse=richtung??r()*umlauf;
  const anfang=ziel.length;
  const setze=(art:'hasel'|'holunder'|'brombeere',u:number,v:number)=>{
    const hoehe=spanne(plan[`${art}M`],r()), radius=hoehe*plan[`${art}Radius`];
    const drehung=r()*umlauf;
    if(frei(u,v,radius,hoehe)) ziel.push({art,form:art,x:u,y:boden(u,v),z:v,
      hoehe,radius,drehung,neigung:0,faktor:hoehe/plan[`${art}VorlageM`]});
  };
  setze(r()<.5?'hasel':'holunder',x,z);
  const anzahl=plan.triebe-(r()<.5?1:0);
  for(let i=0;i<anzahl;i++) {
    if(i%2===0) yield;
    const a=achse+(i%2)*Math.PI+(r()-.5)*.8;
    const ab=spanne(plan.horstM,r())+Math.floor(i/2)*plan.heckenschrittM;
    setze('brombeere',x+ab*Math.cos(a),z-ab*Math.sin(a));
  }
  if(ziel.length-anfang<2) { ziel.length=anfang; return; }
  // Im Schatten wählt wildstand nach Eintrag aller Kronen Farn.
  const a=achse+Math.PI/2, u=x+Math.cos(a), v=z-Math.sin(a);
  for(let j=0;j<plan.stauden;j++) {
    const px=u+(r()-.5)*.7,pz=v+(r()-.5)*.7;
    const p=scanvorlage('nessel',spanne(daten.dickicht.nesselM,r()));
    if(frei(px,pz,p.radius,p.hoehe))
      ziel.push({art:'nessel',x:px,y:boden(px,pz),z:pz,...p,drehung:r()*umlauf,neigung:0});
  }
}

/** Bestandshöhe vor Windbiegung. Lichtmangel und Tritt begrenzen den
 * Altgrasanteil, die Deckung steuert der vorhandene Grasteppich. */
export function altgras(x:number,z:number,licht:number) {
  const {inselM,wieseM}=daten.ort4;
  const insel=wertrauschen(x/inselM,z/inselM,daten.saat);
  return spanne(wieseM,insel)*Math.sqrt(licht);
}
