/** D1722–D1724. Der Saatplan bezeichnet Pflanzengesellschaften. Die Gestalt
 * stammt ausschließlich aus dem Baumregister oder den umgerechneten Scans. */
import daten from '../../content/wildwuchs.json';
import { baumgruppen, blenderBaum, type Baumform } from './baumregister.js';

export type Scan = keyof typeof daten.scan;
export type Gebuesch = 'hasel' | 'holunder' | 'brombeere' | 'faulbaum';
export type Modell = Baumform | Scan | Gebuesch | 'duerr' | 'altgras';
export const istGebuesch = (form:Modell):form is Gebuesch => form==='hasel'||form==='holunder'||form==='brombeere'||form==='faulbaum';
export const istBaum = (form:Modell):form is Baumform|'duerr' => form==='duerr' || Object.hasOwn(baumgruppen,form);
type Baum = keyof typeof daten.kronenbreite;
export const istScan = (form:Modell):form is Scan => Object.hasOwn(daten.scan,form);
export const massstab = (wunsch:number, vorlage:number) => Math.min(1.25,Math.max(.8,wunsch/vorlage));

export function baumdatei(form:Baumform|'duerr',stufe:'nah'|'mittel'|'fern') {
  // Für den Dürrständer nur Holz aus einer Netzstufe, kein belaubter Fernatlas.
  if(form==='duerr') return blenderBaum('buche',baumgruppen.jungbuche[1],'mittel')!;
  const [art,nr]=baumgruppen[form];
  // Die kleinste ausgewachsene Buche schließt an die Jungbuche an.
  return blenderBaum(art,form==='buche'?3:nr,stufe)!;
}

export function baumvorlage(art:Baum, ziel:number, anteil:number) {
  const birke=art==='birke'||art==='weide'||art==='erle';
  const jung=ziel<daten.hochM[0];
  const tanne=anteil<daten.dickicht.tannenAnteil;
  const form:Baumform=art==='fichte'
    ? jung ? tanne?'jungweisstanne':'jungfichte' : tanne && ziel>=daten.rieseM[0]?'weisstanne':'fichte'
    : jung ? birke || ziel<baumdatei('jungbuche','nah').hoehe*.8?'jungmoorbirke':'jungbuche'
    : birke && ziel<=daten.hochM[1]?'moorbirke':'buche';
  const b=baumdatei(form,'nah'), faktor=massstab(ziel,b.hoehe);
  return {form,faktor,hoehe:b.hoehe*faktor,radius:b.bhd!*faktor/2};
}

export function scanvorlage(form:Scan,ziel:number) {
  const [mass,halb]=daten.scan[form], faktor=massstab(ziel,mass);
  return {form,faktor,hoehe:mass*faktor,radius:halb*faktor};
}

/** Quergefälle um die bereits geneigte Längsachse. Der niedrigste der drei
 * Auflagepunkte darf bis in die Streu einsinken. Bei größerem Versatz entfällt das Holz. */
export function holzauflage(form:'stamm'|'aeste', boden:(x:number,z:number)=>number,
  x:number,z:number,winkel:number,neigung:number,faktor:number) {
  const y=boden(x,z), c=Math.cos(winkel), s=Math.sin(winkel);
  const a=Math.sin(neigung), b=Math.cos(neigung);
  const mitte=daten.scan[form][0]*faktor*b/2, halb=daten.scan[form][1]*faktor;
  const quer=(v:number)=>boden(x+c*mitte+s*v,z-s*mitte+c*v);
  const rolle=Math.atan((quer(-halb)-quer(halb))*b/(2*halb));
  let tief=Infinity, hoch=-Infinity;
  for(const [u,v] of daten.auflage[form]) {
    const laengs=faktor*(b*u+a*Math.sin(rolle)*v), q=faktor*Math.cos(rolle)*v;
    const dy=boden(x+c*laengs+s*q,z-s*laengs+c*q)-y-faktor*(a*u-b*Math.sin(rolle)*v);
    tief=Math.min(tief,dy); hoch=Math.max(hoch,dy);
  }
  if(hoch-tief>daten.ereignisse.auflageM) return;
  return {rolle,versatz:tief};
}
