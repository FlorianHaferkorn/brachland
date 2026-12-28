/** D1724 · Brache in Weltmetern. Dieselben Risslinien wie im Wegmaterial.
 * Die Saat hängt nur an der Meterzelle, die zulässige Position am fertigen Querschnitt. */
import wild from '../../content/wildwuchs.json';
import { DORFSTRASSE } from './dorfheute.js';
import { fugenabstand } from './strassenbrache.js';
import { WILDWUCHS4_AN } from './wildwuchs.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';
import type { HoehenFeld } from './lod.js';
import type { baueWildwechsel } from './wildwechsel.js';
import { mulberry, wertrauschen } from './wandschaden.js';

type Punkt = readonly [number,number];
type Probe = (x:number,z:number) => boolean;
const b = wild.brachensaum;
const hof = wild.saum3;
type Grund = Pick<HoehenFeld,'wasserTiefe'|'trittweg'> & { hausplanum?: {wandabstand:(x:number,z:number)=>number} };
type Freiheit = Pick<ReturnType<typeof baueWildwechsel>,'wechsel'|'hauptweg'|'gesperrt'>;
type Strasse = (x:number,z:number)=>Pick<NonNullable<ReturnType<Strassenwuchsfeld['probe']>>, 'rand'|'halbbreite'|'gras'>|undefined;

export function baueBrachensaum(bewohnt: readonly Punkt[], frei: Freiheit, feld: Grund,
  hoehe:(x:number,z:number)=>number, strassen?: {probe:Strasse}) {
  function standort(x:number,z:number,weg:ReturnType<Strasse>,dickicht?:Probe,zwischenraum=false) {
    const wand = feld.hausplanum?.wandabstand(x,z) ?? Infinity;
    if (wand <= 0) return;
    const rand = weg?.rand ?? Infinity;
    if (rand > b.randM && wand > b.wandM &&
        !(zwischenraum && (wand <= hof.hofM || rand <= hof.wegrandM)) && !dickicht?.(x,z)) return;
    if (bewohnt.some(([u,v])=>(x-u)**2+(z-v)**2 < wild.pflegeM**2)
      || feld.wasserTiefe(x,z)>wild.wasserM || (feld.trittweg?.deckung(x,z)??0)>.25
      || ((!WILDWUCHS4_AN || rand > 0) && frei.hauptweg(x,z)) || frei.wechsel(x,z)) return;
    if (weg && rand <= 0) {
      // Bei Querungen und gepflegten Fahrspuren setzt der Wegbau selbst gras=0.
      if (weg.gras<=0) return;
      if (WILDWUCHS4_AN) {
        // Nur flache Streu und Grashorste im 2,5-m-Korridor. Mit der
        // halben Diagonale der größten Kreuzkarte bleibt der Tritt frei.
        const achse=weg.halbbreite+rand;
        if (achse <= wild.freiraum.wechselM/2 + hof.halmM*1.08/Math.SQRT2
          || fugenabstand(x,z)>DORFSTRASSE.fugenbreiteM/2) return;
        return {keim:false,fuge:true,gras:true};
      }
      if (1+rand/weg.halbbreite <= DORFSTRASSE.fahrspurAnteil) return;
      if (fugenabstand(x,z) > DORFSTRASSE.fugenbreiteM/2) return;
    }
    const keim = wand > wild.freiraum.wandM && !frei.gesperrt(x,z,.5);
    return {keim,fuge:rand<=0,gras:keim || (rand<=0 && !frei.gesperrt(x,z,hof.halmM))};
  }
  const platz=(x:number,z:number,dickicht?:Probe)=>standort(x,z,strassen?.probe(x,z),dickicht);
  function fugenhorst(x:number,z:number,r:()=>number) {
    // Ein Horst hält Altlaub fest. Die feuchte Fuge bleibt darunter grün.
    return {x,z,laub:r()<b.laub,moos:true,keimling:true,gras:true,brombeere:false,
      winkel:2*Math.PI*r(),mass:.82+.26*r()};
  }
  type Horst=ReturnType<typeof fugenhorst>;
  function zelle(ix:number,iz:number,dickicht?:Probe): (Horst & {weiter?:Horst})|undefined {
    const r=mulberry(Math.imul(ix,73856093)^Math.imul(iz,19349663)^wild.saat);
    let x=ix+r(), z=iz+r();
    const weg=strassen?.probe(x,z);
    let ort=standort(x,z,weg,dickicht,true);
    // Bei 8 cm Fugenbreite trifft ein einziger Wurf je m² selten die Risse.
    // Nur über der Fahrbahn nachsuchen, jede Wurzel erneut gegen alle Sperren prüfen.
    if (WILDWUCHS4_AN && weg && weg.rand<=0) {
      // Dieselben sieben Versuche wie zuvor. Wo die Platte mehrere Risse
      // hat, kann ein zweiter Horst außerhalb des ersten wurzeln.
      let erster=ort ? fugenhorst(x,z,r) : undefined;
      for (let i=1;i<hof.fugenproben;i++) {
        x=ix+r(); z=iz+r();
        if (erster && (x-erster.x)**2+(z-erster.z)**2 < (2*hof.halmM)**2) continue;
        if (fugenabstand(x,z)>DORFSTRASSE.fugenbreiteM/2 || !platz(x,z,dickicht)?.fuge) continue;
        if (erster) return {...erster,weiter:fugenhorst(x,z,r)};
        erster=fugenhorst(x,z,r);
      }
      return erster;
    }
    if (!ort && weg && weg.rand<=0) {
      for (let i=1;i<hof.fugenproben;i++) {
        x=ix+r(); z=iz+r();
        if(fugenabstand(x,z)>DORFSTRASSE.fugenbreiteM/2) continue;
        ort=standort(x,z,strassen?.probe(x,z),dickicht,true);
        if(ort) break;
      }
    }
    if (!ort) return;
    // Halbschatten unter Sträuchern und das feuchte Fugenbett fangen Falllaub auf.
    const laub = r()<b.laub, moos = r()<b.moos, keimling = ort.gras && (ort.fuge || r()<hof.unterwuchs);
    const gras = ort.fuge && (!ort.keim || r()>=b.keimling);
    if (!laub && !moos && !keimling) return;
    const brombeere=keimling && !ort.fuge && wertrauschen(x/hof.brombeereM,z/hof.brombeereM,wild.saat)>.5;
    return {x,z,laub,moos,keimling,gras,brombeere,winkel:2*Math.PI*r(),mass:.82+.26*r()};
  }
  return {hoehe,platz,zelle};
}

export type Brachensaum = ReturnType<typeof baueBrachensaum>;
export type Saumzelle = ReturnType<Brachensaum['zelle']>;
/** Ein Pass je Bodenkarte, zwei je Efeukarte. Nur die Keimlinge sind Kreuzkarten. */
export const SAUM_MAX = {laub:1600, moos:1200, keimling:600, efeu:2000} as const;
