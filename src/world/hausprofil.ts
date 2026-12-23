/** Sichtbare Zimmermannsdetails am vermessenen Giebel. Alle Teile gehen in das bestehende Hausmesh. */
import type { Color } from 'three';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import type { LoD2Koerper } from './osm.js';

type Punkt = [number, number, number];
type Umrechnung = (lat: number, lon: number) => [number, number];

export function baueProfilgiebel(k: LoD2Koerper, welt: Umrechnung, boden: number, vorne: readonly number[],
  quad: HausQuad, bretter: readonly Color[], balken: Color, eisen: Color): void {
  const ring = k.grundriss.slice(0, -1).map(([lat, lon]) => welt(lat, lon));
  const cx = ring.reduce((s,p) => s+p[0], 0)/ring.length, cz = ring.reduce((s,p) => s+p[1], 0)/ring.length;
  for (const wand of k.wandabschluesse) {
    // Der obere Polygonzug liefert auch den versetzten Verlauf unter den echten Sparren.
    const oben = wand.filter(p => p[2] > k.t + .10).map(([lat, lon, y]) => [...welt(lat, lon), y] as Punkt);
    if (oben.length < 2) continue;
    const p = oben[0], q = oben.reduce((a,b) => Math.hypot(b[0]-p[0], b[1]-p[1]) > Math.hypot(a[0]-p[0],a[1]-p[1]) ? b : a);
    const laenge = Math.hypot(q[0]-p[0], q[1]-p[1]);
    if (laenge < .5) continue;
    const tx = (q[0]-p[0])/laenge, tz = (q[1]-p[1])/laenge;
    const seite = ((p[0]-cx)*tz - (p[1]-cz)*tx) > 0 ? 1 : -1;
    const nx = seite*tz, nz = -seite*tx;
    if (nx*vorne[0]+nz*vorne[1] < .94) continue;
    const kanten = oben.map(v => ({ u:(v[0]-p[0])*tx+(v[1]-p[1])*tz, y:boden+v[2] })).sort((a,b) => a.u-b.u);
    const punkt = (u: number, y: number, v: number): Punkt => [p[0]+tx*u+nx*v, y, p[1]+tz*u+nz*v];
    const unten = boden+k.t+.012, norm: Punkt = [nx,0,nz];
    const K = fassadenKasten(quad, p, [tx,tz], [nx,nz]);
    for (let i=1; i<kanten.length; i++) {
      const a=kanten[i-1], b=kanten[i], l=b.u-a.u;
      if (l<.04) continue;
      const n=Math.ceil(l/.21);
      for (let j=0;j<n;j++) {
        const u=a.u+l*j/n+.003, v=a.u+l*(j+1)/n-.003;
        const y0=a.y+(b.y-a.y)*(u-a.u)/l-.045, y1=a.y+(b.y-a.y)*(v-a.u)/l-.045;
        const riesel=.034+.003*((j*3+i)%5);
        quad(punkt(u,unten,riesel),punkt(v,unten,riesel),punkt(v,y1,riesel),punkt(u,y0,riesel),bretter[(j*7+i)%bretter.length],norm);
        quad(punkt(u,unten,0),punkt(u,unten,riesel),punkt(u,y0,riesel),punkt(u,y0,0),balken,[-tx,0,-tz]);
      }
    }
    const von=kanten[0].u, bis=kanten[kanten.length-1].u;
    K(von,bis,unten-.11,unten+.025,-.01,.078,balken);
    const spitze=kanten.reduce((a,b) => a.y>b.y?a:b);
    if (spitze.y < boden+k.f-.06 || bis-von<2.6) continue;
    // Geschlossene zweiteilige Speicherluke. Die Lamellen stehen schräg nach unten.
    const mitte=Math.min(bis-1.0,Math.max(von+1.0,spitze.u)), sockel=unten+.24;
    const halb=.76, h=1.24;
    K(mitte-halb-.08,mitte+halb+.08,sockel-.08,sockel+h+.08,.045,.092,balken);
    for(let seite=0;seite<2;seite++) {
      const u=mitte-halb+seite*halb+.035, v=u+halb-.07;
      for(let j=0;j<8;j++) {
        const y=sockel+.035+j*(h-.07)/8;
        quad(punkt(u,y,.175),punkt(v,y,.175),punkt(v,y+.128,.105),punkt(u,y+.128,.105),bretter[(j+seite)%bretter.length],norm);
      }
      K(u-.032,u,sockel,sockel+h,.093,.18,balken);
      K(v,v+.032,sockel,sockel+h,.093,.18,balken);
      for (const y of [sockel+.20,sockel+h-.20]) {
        const anschlag=seite?v-.22:u;
        K(anschlag,anschlag+.22,y,y+.038,.174,.19,eisen);
      }
    }
  }
}

/** Nur waagerechte am höchsten gelegene Kanten aus der Dachhaut tragen Firstkappen. */
export function baueProfilfirst(k: LoD2Koerper, welt: Umrechnung, boden: number, quad: HausQuad, ton: Color): void {
  const fertig = new Set<string>();
  for (const ring of k.dachflaechen) for (let i=1; i<ring.length; i++) {
    const a=ring[i-1], b=ring[i];
    if (Math.min(a[2],b[2]) < k.f-.015) continue;
    const id=[a.join(','),b.join(',')].sort().join('|');
    if (fertig.has(id)) continue;
    fertig.add(id);
    const [x,z]=welt(a[0],a[1]), [x1,z1]=welt(b[0],b[1]);
    const l=Math.hypot(x1-x,z1-z);
    if (l<.20) continue;
    const tx=(x1-x)/l, tz=(z1-z)/l, n=Math.ceil(l/.38);
    const P=(u:number,v:number,h:number):Punkt=>[x+tx*u-tz*v,boden+a[2]+(b[2]-a[2])*u/l+h,z+tz*u+tx*v];
    const profil=[[-.144,-.047],[-.10,.04],[0,.086],[.10,.04],[.144,-.047]];
    for(let j=0;j<n;j++) {
      const u=l*j/n,v=l*(j+1)/n;
      for(let s=1;s<profil.length;s++) {
        const [q,h]=profil[s-1],[r,g]=profil[s];
        quad(P(u,q,h+.009),P(v,q,h),P(v,r,g),P(u,r,g+.009),ton,[0,1,0]);
      }
    }
  }
}
