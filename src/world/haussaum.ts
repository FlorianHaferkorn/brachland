/** D1724 · Nur der vermessene Hof zwischen den beiden Häuserzeilen im Œntal.
 * Bildmarken übertragen die Deckung, sämtliche Abmessungen bleiben in Scanmetern. */
import dorf from '../../content/dorfheute.json';
import daten from '../../content/wildwuchs.json';
import type { Wildwuchsplan } from '../data/schema.js';
import type { Weltdaten } from './osm.js';

type Punkt = readonly [number,number];
type Plan = Wildwuchsplan['haussaum'];
type Form = keyof Plan['schnittM'];
export interface Saumpflanze {
  x:number; y:number; z:number; drehung:number; radius:number;
  form:Form | number; // Index der belegten Horstkachel oder Name im GLB
}
const formen:Form[]=['strauch1','strauch4','nessel','farn'];
export const SAUMWIND=.054; // wie Scanbestand, m bei vollem Windgewicht
const lerp=([x,z]:Punkt,[u,v]:Punkt,t:number):Punkt=>[x+t*(u-x),z+t*(v-z)];

export function hofkanten(welt:Weltdaten,meter:(p:Punkt)=>Punkt) {
  const {zufahrt,ecken}=daten.haussaum;
  const weg=welt.wege.find(w=>w.quelle?.osmId===zufahrt);
  if(!weg || weg.punkte.length!==2) return;
  const passt=(p:Punkt,i:number)=>p[0]===ecken[i][0] && p[1]===ecken[i][1];
  for(const i of [0,2]) if(!welt.gebaeude.some(g=>g.punkte.some((p,j)=>
    passt(p,i) && (g.punkte[j+1] && passt(g.punkte[j+1],i+1) || j && passt(g.punkte[j-1],i+1))))) return;
  const [a,b,c,d]=ecken.map(([x,z])=>meter([x,z]));
  const [ende,von]=weg.punkte.map(meter);
  const x=von[0]-ende[0],z=von[1]-ende[1];
  const lot=lerp(ende,von,((a[0]-ende[0])*x+(a[1]-ende[1])*z)/(x*x+z*z));
  return {a,b,c,d,ende,lot};
}

export function* haussaum(k:NonNullable<ReturnType<typeof hofkanten>>,plan:Plan,
  frei:(x:number,z:number,r:number,holz:boolean)=>boolean,boden:(x:number,z:number)=>number,
  licht:(x:number,z:number)=>number) {
  const {a,b,c,d,ende,lot}=k;
  const ziel:Saumpflanze[]=[];
  const {fensterBreiteM,tuerBreiteM}=dorf.wohnhaus;
  // Beide Fassaden haben drei Öffnungsachsen. Die mittlere Achse der
  // Südseite ist die Tür. Auch am Nachbarhaus bleibt die Mitte frei.
  const waende=([ [a,b,1], [c,d,-1] ] as const).map(([p,q,seite])=>{
    const l=Math.hypot(q[0]-p[0],q[1]-p[1]),dx=(q[0]-p[0])/l,dz=(q[1]-p[1])/l;
    return {p,q,l,dx,dz,seite};
  });
  const radius=(form:Saumpflanze['form'])=>{
    // Zweite Windkomponente bei abgeschalteter Physik, konservativ auch bei Windfeld.
    const wind=SAUMWIND*Math.hypot(1,.5);
    if(typeof form==='number') return plan.horste[form][1]*(.5+wind);
    return plan.schnittM[form]+wind*Math.min(1,daten.scan[form][0]);
  };
  function setze(form:Saumpflanze['form'],[x,z]:Punkt,drehung:number) {
    const r=radius(form),holz=form==='strauch1'||form==='strauch4';
    if(!frei(x,z,r,holz)) return;
    if(typeof form==='number' && licht(x,z)<daten.lichtgrenze) return;
    for(const {p,l,dx,dz,seite} of waende) {
      const lot=seite*((z-p[1])*dx-(x-p[0])*dz);
      if(lot<0 || lot>daten.ort4.wandM[1]+r) continue;
      const u=(x-p[0])*dx+(z-p[1])*dz;
      if(Math.abs(u-l/2)<=r+Math.max(tuerBreiteM,fensterBreiteM)/2 ||
        typeof form!=='number' && form!=='farn' &&
        Math.min(Math.abs(u-l/6),Math.abs(u-5*l/6))<=r+fensterBreiteM/2) return;
    }
    ziel.push({form,x,z,y:boden(x,z),drehung,radius:r});
  }
  const [links,rechts]=plan.wandPx;
  for(const {p,q,dx,dz,seite} of waende) {
    function wand(form:Saumpflanze['form'],spalte:number) {
      // Weiche Stauden am Sockel, Gehölze erst hinter dem freien Wandstreifen.
      const tiefe=seite*(form==='strauch1'||form==='strauch4'
        ?daten.ort4.wandM[0]:radius(form)+daten.ort4.sockelM[0]);
      const [x,z]=lerp(p,q,(spalte-links)/(rechts-links));
      setze(form,[x-dz*tiefe,z+dx*tiefe],Math.atan2(-dz,dx));
    }
    for(const form of formen) {
      yield;
      for(const spalte of plan.wand[form]) wand(form,spalte);
    }
    for(const [x,i] of plan.sockelPx) wand(i,x);
  }
  // Wiesenkeil zwischen dem Lot auf die Zufahrt, deren Ende und der Hausecke.
  const [breite,oben,unten]=plan.wiesePx;
  function wiese(form:Saumpflanze['form'],x:number,y:number) {
    const start=lerp(lot,ende,(y-oben)/(unten-oben));
    setze(form,lerp(start,c,x/breite),Math.atan2(start[1]-c[1],c[0]-start[0]));
  }
  for(const form of formen) for(const [x,y] of plan.wiese[form]) wiese(form,x,y);
  for(const [x,y,horst] of plan.gruppenPx) {
    yield;
    wiese(horst,x,y);
  }
  return ziel;
}
