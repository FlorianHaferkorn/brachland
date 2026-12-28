/** D1724 · Stöcke auf 1 m Höhe normiert. Setzungen zur Silhouette nach
 * Zielbild. Die Hasel- und Hartriegelblätter aus D543 vertreten hier
 * die Teilblättchen von Brombeere und Holunder. */
import * as THREE from 'three';
import { mulberry } from '../world/wandschaden.js';

type Form='brombeere'|'holunder';
const netze=new Map<string,THREE.BufferGeometry>();

export function heckenform(form:Form, fern=false) {
  const id=fern ? form+'-fern' : form;
  const bekannt=netze.get(id);
  if(bekannt) return bekannt;
  const niedrig=form==='brombeere', r=mulberry(niedrig?1723:1724);
  const position:number[]=[], normalen:number[]=[], farben:number[]=[], uv:number[]=[];
  const blatt:number[]=[], wind:number[]=[], index:number[]=[];
  const radial=(a:number)=>new THREE.Vector3(Math.cos(a),0,Math.sin(a));
  const holz=new THREE.Color(niedrig?'#673c30':'#695746'), laub=new THREE.Color();
  function punkt(p:THREE.Vector3,n:THREE.Vector3,ton:THREE.Color,gruen:number,u=0,v=0) {
    position.push(...p.toArray()); normalen.push(...n.toArray()); farben.push(...ton.toArray());
    uv.push(u,v); blatt.push(gruen);
    // Am Ansatz folgen Karte und Rute derselben Bewegung im Wind.
    wind.push(p.y**1.5*(.24+.26*gruen*(v*4%1)));
  }
  const zahl=niedrig?4:6, zweige=niedrig?10:16;
  for(let i=0;i<zahl;i++) {
    // Die äußeren Brombeerruten sinken nach dem Scheitel wieder ab,
    // innen steht der diesjährige Austrieb aufrecht.
    const a=2*Math.PI*(i+.33*r())/zahl;
    const h=i===0?.87:.5+.26*r(), auslage=i===0?.13:(niedrig?.52:.29)*(.71+.36*r());
    const bogen=[0,.36,.71,1].map(t=>{
      const p=radial(a+.37*Math.sin(Math.PI*t)).multiplyScalar(auslage*t*t);
      p.y=h*(niedrig && i>0?Math.sin(2.42*t):t);
      return p;
    });
    const erster=blatt.length;
    for(let j=0;j<4;j++) {
      const achse=bogen[Math.min(3,j+1)].clone().sub(bogen[Math.max(0,j-1)]).normalize();
      const quer=radial(a+Math.PI/2).cross(achse).normalize();
      for(let k=0;k<3;k++) {
        const n=quer.clone().applyAxisAngle(achse,k*2*Math.PI/3);
        const p=bogen[j].clone().addScaledVector(n,(niedrig?.006:.009)*(1-.26*j));
        if(!j) p.y=0;
        punkt(p,n,holz,0);
        // Jenseits von 24 m genügt eine doppelseitige Flanke der dünnen
        // Rute. Alle Bögen, Blattlagen, Windgewichte und UV bleiben gleich.
        if(!j || (fern && k>0)) continue;
        const ab=erster+(j-1)*3, l=ab+k, m=ab+(k+1)%3;
        index.push(l,m,l+3,m,m+3,l+3);
      }
    }
    for(let j=0;j<zweige;j++) {
      // Die Wurzel jeder Karte sitzt auf der gebauten Sehne. Staffelung
      // bis zum Endknospenpaar, auch der Scheitel trägt zwei Blattlagen.
      const t=.52+2.48*j/(zweige-1), abschnitt=Math.min(2,Math.floor(t));
      const fuss=bogen[abschnitt].clone().lerp(bogen[abschnitt+1],t-abschnitt);
      const az=a+j*2.39996+.48*r(), steigung=.16+.72*r();
      const achse=radial(az).setY(steigung).normalize();
      const breite=radial(az+Math.PI/2).applyAxisAngle(achse,(r()-.5)*1.6);
      const n=breite.clone().cross(achse);
      const laenge=(niedrig?.43:.275)*(.81+.33*r());
      const spalte=niedrig?Math.floor(2*r()):2+Math.floor(2*r());
      const ton=(.62+.42*fuss.y)*(.89+.22*r()), ab=blatt.length;
      for(const ende of [0,1]) for(const seite of [-1,1]) {
        const p=fuss.clone().addScaledVector(achse,(ende-.02)*laenge)
          .addScaledVector(breite,seite*.5*laenge);
        p.y=Math.max(.012,p.y);
        punkt(p,n,laub.setRGB(ton,ton*(niedrig?.90:.98),ton*.86),1,
          (spalte+.5+.497*seite)/4,((niedrig?3:2)+.003+.994*ende)/4);
      }
      index.push(ab,ab+1,ab+3,ab,ab+3,ab+2);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,werte,n] of [['position',position,3],['normal',normalen,3],['color',farben,3],
    ['uv',uv,2],['blatt',blatt,1],['aWind',wind,1],['aKamerazweig',blatt,1]] as const)
    g.setAttribute(name,new THREE.Float32BufferAttribute(werte,n));
  g.setIndex(index);
  g.computeBoundingBox();
  const mass=1/g.boundingBox!.max.y;
  g.scale(mass,mass,mass);
  netze.set(id,g);
  return g;
}
