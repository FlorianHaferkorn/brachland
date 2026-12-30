/** D1635. Der Rohbau liefert weiterhin das Aufmaß mit freien Öffnungen.
 * Nur geschlossene Wandfelder teilen, alle Dachflächen unverändert übernehmen. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import type { Blockhaut } from '../world/dorfteil.js';
import { LAGE, ausbruch, schutt, schuttUV, type Feld, type Ort, type Flaeche } from '../world/putzbruch.js';
import { mulberry } from '../world/wandschaden.js';

export function blockputz(haut:Blockhaut,hoehen?:Uint8Array) {
  const pos:number[]=[], uv:number[]=[], nass:number[]=[], putz:number[]=[];
  const felder=new Map(haut.felder?.map(f=>[f.start,f]));
  const zufall=mulberry(daten.muster.saat+daten.muster.block);
  let schaeden=0, mauern=0;
  for(let i=0;i<haut.nass.length;i+=6) {
    const feld=felder.get(i);
    const l=-haut.uv[2*i+2], r=-haut.uv[2*i], lo=haut.uv[2*i+1], hi=haut.uv[2*i+3];
    const b=r-l,h=hi-lo;
    // Je Kante ein feuchter Fuß, eine Haft- oder Eckstelle und ein
    // Leck. Ein langer Flügel darf den übrigen Bau nicht verdrängen.
    if(feld?.sockel && Math.abs(r)<1e-5) schaeden=0;
    // Das Aufmaß zählt im Uhrzeigersinn, im Schnitt zeigt u nach rechts.
    const x=haut.position[i*3], y=haut.position[i*3+1]-lo, z=haut.position[i*3+2];
    const nx=(haut.position[i*3+5]-z)/b, nz=(x-haut.position[i*3+3])/b;
    const welt=([u,v,d]:Ort):Ort=>[x+nz*(u-r)+nx*d,y+v,z-nx*(u-r)+nz*d];
    const kopiere=()=>{
      for(let j=i;j<i+6;j++) {
        const u=haut.uv[2*j],v=haut.uv[2*j+1];
        pos.push(...haut.position.slice(j*3,j*3+3));
        uv.push(feld?-u:u,v);
        nass.push(haut.nass[j]);
        const hoehe=feld?.sockel && haut.boden
          ? haut.position[j*3+1]-haut.boden(haut.position[j*3],haut.position[j*3+2]) : v;
        putz.push(-u,v,feld ? feld.sockel?LAGE.sockel:LAGE.kalk : -1,feld?.sockel ? hoehe : 1);
      }
    };
    if(!hoehen || !feld || feld.sockel || b<.68 || h<.43 || !haut.boden) {
      kopiere(); continue;
    }
    const traufe=hi>=feld.traufe-.01, fuss=lo<.55;
    const ursache=traufe?4:fuss?1:2;
    if(schaeden & ursache) { kopiere(); continue; }
    // Ehemalige Haftstellen durch lebende Nachbartriebe annähern.
    const efeu=haut.ranken.find(t=>{
      if(t.form!=='rohr') return false;
      const [a,v,c]=t.ort, u=r+nz*(a-x)-nx*(c-z);
      return u>l+.27 && u<r-.27 && v-y>lo && v-y<hi && Math.abs(nx*(a-x)+nz*(c-z))<.32;
    });
    if(!traufe && !fuss && !efeu && (b>3 || zufall()>.065)) { kopiere(); continue; }
    const w=Math.min(b*.42,.23+.34*zufall()), t=Math.min(h*.45,.18+.25*zufall());
    const mitte=efeu && !traufe ? r+nz*(efeu.ort[0]-x)-nx*(efeu.ort[2]-z)
      : traufe || fuss ? l+b*zufall() : r-w;
    const u=T.MathUtils.clamp(mitte,l+w+.01,r-w-.01);
    const v=fuss?lo+t+.009:hi-t-.009;
    const schaden:Feld=[u-w,u+w,v-t,v+t];
    const saat=daten.muster.saat+i;
    const mauer=mauern<1 && traufe && nz>0;
    const teil=ausbruch(schaden,saat,mauer,20,hoehen);
    schaeden|=ursache;
    if(mauer) mauern++;
    const ecke=(q:Ort,lage:number,licht:number,[u,v]=[q[0],q[1]])=>{
      const [s,t]=q, a=(r-s)/b, f=(t-lo)/h;
      const unten=T.MathUtils.lerp(haut.nass[i],haut.nass[i+2],a);
      const oben=T.MathUtils.lerp(haut.nass[i+4],haut.nass[i+1],a);
      pos.push(...welt(q));
      uv.push(u,v);
      nass.push(T.MathUtils.lerp(unten,oben,f));
      putz.push(u,v,lage,licht);
    };
    const zeichne=(f:Flaeche)=>{
      const karte=schuttUV(f);
      for(const q of [f.a,f.b,f.c]) ecke(q,f.lage,f.licht,karte?.(q));
    };
    const kontur:Ort[]=[[l,lo,0],[r,lo,0],[r,hi,0],[l,hi,0]];
    const xy=([u,v]:Ort)=>new T.Vector2(u,v);
    const alle=kontur.concat(teil.rand);
    for(const dreieck of T.ShapeUtils.triangulateShape(kontur.map(xy),[teil.rand.map(xy)]))
      for(const j of dreieck) ecke(alle[j],LAGE.kalk,1);
    teil.haut.forEach(zeichne);
    teil.fugen.forEach(zeichne);
    teil.ruecksprung.forEach(zeichne);
    for(const scholle of teil.schollen) scholle.forEach(zeichne);
    const boden=(s:number,d:number)=>{
      const [a,,c]=welt([s,0,d]);
      return haut.boden!(a,c)-y;
    };
    for(const stueck of schutt(schaden,teil.fehltM3,saat,boden)) stueck.forEach(zeichne);
  }
  const g=new T.BufferGeometry();
  const ebene=new Float32Array(pos.length+(haut.laibungen?.position.length??0));
  if(haut.laibungen) {
    const flanke=haut.laibungen;
    ebene.set(flanke.ebene,pos.length);
    for(let i=0;i<flanke.uv.length;i+=2) {
      const x=flanke.uv[i],y=flanke.uv[i+1];
      uv.push(x,y);
      putz.push(x,y,LAGE.kalk,1);
      nass.push(.16);
    }
    pos.push(...flanke.position);
  }
  g.setAttribute('laibung',new T.BufferAttribute(ebene,3));
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('nass',new T.Float32BufferAttribute(nass,1));
  g.setAttribute('putz',new T.Float32BufferAttribute(putz,4));
  g.computeVertexNormals();
  return g;
}
