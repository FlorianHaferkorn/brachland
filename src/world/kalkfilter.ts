/** D1702. Farbhochpass vor der Kachelung. Der Mittelwert einer Schicht
 * bleibt im linearen Licht erhalten. Auf dem Kalk nur das intakte Fenster
 * spiegeln, sonst bluten Ziegel und Fehlstellen in den Putz. */
import dorf from '../../content/dorfheute.json';
import { KALK_FELD as k, KALK_M, ALT_M } from './putzbruch.js';

export function kalkfilter(rgba:Uint8ClampedArray, seite:number, alt:boolean) {
  if(seite!==1024 || rgba.length!==4*seite*seite) throw Error('Unbekanntes Kalkformat');
  const links=alt?0:k.u*seite, oben=alt?0:(1-k.v-k.hoehe)*seite;
  const b=alt?seite:k.breite*seite, h=alt?seite:k.hoehe*seite;
  const radius=Math.round((dorf.kalk.hochpassM*seite/(alt?ALT_M:KALK_M)-1)/2);
  const breite=2*radius+1;
  function rand(i:number,n:number) {
    if(alt) return (i+n)%n;
    const j=((i%(2*n))+2*n)%(2*n);
    return j<n?j:2*n-1-j;
  }
  // Zwei gleitende Fenster. Nach dem ersten Durchgang sind die Spalten
  // unabhängig. Der zweite zieht die Umgebung von jedem Ausgangswert ab.
  const zeilen=new Float32Array(b*h);
  const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
  const srgb=Uint8ClampedArray.from({length:65536},(_,i)=>{
    const l=i/65535;
    return 255*(l<=.0031308?12.92*l:1.055*l**(1/2.4)-.055);
  });
  for(let c=0;c<3;c++) {
    let mittel=0;
    for(let y=0;y<h;y++) {
      const anfang=4*((oben+y)*seite+links)+c;
      const wert=(x:number)=>linear[rgba[anfang+4*rand(x,b)]];
      let summe=0;
      for(let x=-radius;x<=radius;x++) summe+=wert(x);
      for(let x=0;x<b;x++) {
        mittel+=linear[rgba[anfang+4*x]];
        zeilen[y*b+x]=summe/breite;
        summe+=wert(x+radius+1)-wert(x-radius);
      }
    }
    mittel/=b*h;
    for(let x=0;x<b;x++) {
      const wert=(y:number)=>zeilen[rand(y,h)*b+x];
      let summe=0;
      for(let y=-radius;y<=radius;y++) summe+=wert(y);
      for(let y=0;y<h;y++) {
        const i=4*((oben+y)*seite+links+x)+c;
        const l=mittel+linear[rgba[i]]-summe/breite;
        rgba[i]=srgb[Math.round(Math.max(0,Math.min(1,l))*65535)];
        summe+=wert(y+radius+1)-wert(y-radius);
      }
    }
  }
  // Auch die Mip-Stufen dürfen nur intakten Kalk mitteln.
  if(!alt) {
    const pixel=new Uint32Array(rgba.buffer,rgba.byteOffset,seite*seite);
    for(let y=0;y<seite;y++) for(let x=0;x<seite;x++)
      pixel[y*seite+x]=pixel[(oben+rand(y-oben,h))*seite+links+rand(x-links,b)];
  }
}
