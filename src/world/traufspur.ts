import { Color } from 'three';
import { baueFassadenFallrohr, fassadenKasten, type HausQuad } from './hausbauteil.js';

type Punkt = [number, number, number];
type Weltpunkt = readonly [number, number, number];
const ZINK = new Color('#665b50'), ROST = new Color('#725039');
export type Traufmaske = (ursprung: Weltpunkt, richtung: readonly [number,number], aussen: readonly [number,number]) => void;
const KIES = ['#716956', '#857e6e', '#646554'].map(hex => new Color(hex));
const HALM = new Color('#626437');

/** Dachkante in Weltmetern. Ein Einlauf speist Fallrohr, Putzläufer und Ausspülung im Gelände. */
export function baueTraufspur(quad: HausQuad, a: Weltpunkt, b: Weltpunkt, aussen: readonly [number, number],
  saat: number, hoeheAn: (x: number, z: number) => number, ausladung = .32, absenkung = .12, markierePutz?: Traufmaske, stationAnteil?: number): boolean {
  const laenge = Math.hypot(b[0]-a[0], b[2]-a[2]);
  if (laenge < 2) return false;
  const richtung = [(b[0]-a[0])/laenge, (b[2]-a[2])/laenge] as const;
  const punkt = (u: number, y: number, v: number): Punkt => [
    a[0] + u*richtung[0] + v*aussen[0], y, a[2] + u*richtung[1] + v*aussen[1]];
  const grund = (u: number, v: number, versatz = 0): Punkt => {
    const p = punkt(u, 0, v);
    p[1] = hoeheAn(p[0],p[2]) + versatz;
    return p;
  };
  let zustand = saat >>> 0;
  const zufall = () => ((zustand = (Math.imul(zustand, 1664525)+1013904223) >>> 0) / 4294967296);
  const station = laenge*(stationAnteil ?? (.13+zufall()*.16));
  const lippe = (u: number) => a[1]+(b[1]-a[1])*u/laenge-absenkung;
  const ebene = grund(station, .23)[1], oben = lippe(station);
  if (oben-ebene < 1.45) return false;
  const kasten = fassadenKasten(quad,[a[0],a[2]],richtung,aussen);
  const normal: Punkt = [aussen[0],0,aussen[1]];
  function rinne(von: number, bis: number, fall: number) {
    const r = .085;
    for (let i = 0; i < 5; i++) {
      const seite = (u: number, winkel: number, delta: number) =>
        punkt(u,lippe(u)-r*Math.sin(winkel)-delta,ausladung+r*Math.cos(winkel));
      const w0 = Math.PI*i/5, w1 = Math.PI*(i+1)/5, w = (w0+w1)/2;
      quad(seite(von,w0,0),seite(bis,w0,fall),seite(bis,w1,fall),seite(von,w1,0), ZINK,
        [aussen[0]*Math.cos(w),-Math.sin(w),aussen[1]*Math.cos(w)]);
    }
  }
  rinne(0,station+.10,.025);
  rinne(station+.32,laenge,.01);
  const auslass = ebene+.58+zufall()*.38;
  baueFassadenFallrohr(quad,punkt,station,[[oben-.06,ausladung],[oben-.24,ausladung],[oben-.42,.115],
    [auslass+.24,.115],[auslass,.24]],ZINK,.067);
  for (let y=auslass+.48; y<oben-.45; y+=1.8)
    kasten(station-.085,station+.085,y-.025,y+.025,.035,.19,ROST);

  // Die Leckstelle färbt die vorhandene Wand; aufgesetzte Flächen würden Eigen- und Kontaktschatten werfen.
  markierePutz?.(punkt(station+.19, oben, 0), richtung, aussen);
  // Spritzkies und Gras folgen der tatsächlichen Oberfläche. Im Gefälle verzieht sich der Fächer.
  const hang = Math.max(-.8,Math.min(.8,grund(station-.7,.5)[1]-grund(station+.7,.5)[1]));
  for(let i=0;i<52;i++){
    const t=zufall(), v=.20+1.62*t, u=station+hang*t+(zufall()-.5)*(.32+1.46*t);
    const r=.029+zufall()*.071, spitze=grund(u,v,r*.74), f=KIES[i%3];
    const ecken=[grund(u-r,v-.035),grund(u+.07*r,v-r),grund(u+r,v+.04),grund(u-.35*r,v+r)];
    for(let j=0;j<4;j++)
      quad(ecken[j],ecken[(j+1)%4],spitze,spitze,f,[0,1,0]);
    if(i%3===0) {
      const fuss=grund(u,v), oben=grund(u+.035+zufall()*.065,v+.025,.11+zufall()*.2);
      quad(grund(u-.024,v),grund(u+.024,v),oben,oben,HALM,normal);
      quad(fuss,grund(u,v+.038),oben,oben,HALM,[richtung[0],0,richtung[1]]);
    }
  }
  return true;
}
