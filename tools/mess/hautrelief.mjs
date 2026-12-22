// Vertiefungen in mm. Positive Werte gehen +Z in die Haut hinein.
// Derselbe Verlauf steuert die feine Verschattung im UV-Atlas und die
// Form des verfeinerten Netzes, bevor die Mimik daraus abgeleitet wird.
const g=t=>Math.exp(-t*t);
export function hautrelief(x,y,z){
  if(y<1525&&y>1425&&z<15){
    const a=Math.abs(x);
    const rand=Math.min(1,(15-z)/24,(1525-y)/21,(y-1425)/25);
    const band=a-15-.435*(y-1450);
    const zug=1.65*g((band-8)/4.3)-2.15*g(band/5.6);
    const falte=.36*g((y-1494-.004*a*a-.4*Math.sin(.31*x))/1.32)+.33*g((y-1474-.006*a*a)/1.58);
    return .39*rand*rand*(3-2*rand)*(zug+falte+2.25*g(x/10)*g((y-1454)/10)-2.7*g((y-1446-.26*a)/5)*g((a-29)/21));
  }
  if(y<1542||y>1696||z>-36)return 0;
  const a=Math.abs(x),seite=Math.sign(x);
  const verlauf=(abstand,breite)=>g(abstand/breite)-.26*g((abstand+1.4*breite)/(1.3*breite));
  let tiefe=0;
  if(y>1641){
    const bogen=y+.0029*x*x+.48*Math.sin(x*.19)+.42*seite;
    tiefe+=.47*g((x+1)/33)*verlauf(bogen-1669,1.14);
    tiefe+=.37*g((x-5)/29)*verlauf(bogen-1680,1.05);
    tiefe+=.25*g((x+8)/23)*verlauf(bogen-1662,.94);
    tiefe+=.53*g((y-1656+seite)/8.3)*verlauf(a-4.1-.2*(y-1652)-.5*seite-.38*Math.sin(.43*y),1.37);
  }
  if(y>1596&&y<1657){
    const b=a-32;
    tiefe+=.78*g(b/13.6)*verlauf(y-1643.3+.026*b*b+.045*b,1.22);
    tiefe+=.64*g(b/13)*verlauf(y-1623.5-.023*b*b+.039*b,1.14);
    tiefe+=.37*g((b-2)/11)*verlauf(y-1620.7-.014*b*b+.071*b,1.07);
    for(const [h,m] of [[1634,.32],[1632,-.08],[1630,-.52]]){
      tiefe+=.36*g((a-51)/6)*verlauf(y-h-m*(a-46),.93);
    }
  }
  tiefe*=.52;
  const fluegel=16.5-.032*(y-1594)**2;
  tiefe+=.77*g((y-1594)/6.7)*verlauf(a-fluegel,1.68);
  // Vom Nasenflügel in einem flachen Bogen außen am Mundwinkel vorbei.
  const b=1590-y,linie=17.2+.92*b-.014*b*b+.45*seite;
  tiefe+=.39*g((b-15)/15)*verlauf(a-linie,2.38);
  const rand=Math.min(1,Math.max(0,(-z-36)/22),Math.max(0,(y-1542)/9),Math.max(0,(1696-y)/8));
  return tiefe*rand*rand*(3-2*rand);
}
