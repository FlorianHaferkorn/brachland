/** D1702. Lineare Wandfarbe vor der Beleuchtung, unbeschädigte Fläche
 * ab Oberkante Sockel. Maße, Ausrichtung und Farbwert aus dem Generator
 * von 1871. Für 12 × 6 m die Ebene an beiden Seiten fortsetzen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import dorf from '../content/dorfheute.json';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { kalkfilter } from '../src/world/kalkfilter.js';
import { KALK_HUB, KANTE, kalkUV, ALT_M, FUGE_ALT } from '../src/world/putzbruch.js';
import { putzfotos, putzDatei, kalkWert } from '../src/scenes/Putzrelief.js';

const spiel=await ladeSpielwelt('oental','dorfputz=1');
const {position,normal,rolle,raumUv,zustand,color}=spiel.baueHauskachel([1871],undefined,{gruppen:[]})!.attributes;
let ecke=-1;
for(let i=0;i<position.count;i++) {
  if(rolle.getX(i)!==0 || normal.getX(i)>-.9 || raumUv.getZ(i)!==8) continue;
  if(ecke<0 || position.getY(i)<position.getY(ecke)) ecke=i;
}
assert.ok(ecke>=0);
const nx=normal.getX(ecke),nz=normal.getZ(ecke);
const z0=position.getZ(ecke),x0=position.getX(ecke)*nz-z0*nx,y0=position.getY(ecke);
const hoehe=zustand.getY(ecke),stufe=Math.floor(zustand.getX(ecke));
const farbe=[color.getX(ecke),color.getY(ecke),color.getZ(ecke)];
const {sin,cos,floor,fround:f}=Math;
const hell=(a:number[])=>a[0]*.2126+a[1]*.7152+a[2]*.0722;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const fract=(a:number)=>a-floor(a);
function glatt(a:number,b:number,v:number) {
  const x=Math.min(1,Math.max(0,(v-a)/(b-a)));
  return x*x*(3-2*x);
}
// GLSL verfallHash. Auf der GPU kann die Sinus-Rundung abweichen.
function zufall(x:number,y:number) {
  return fract(f(f(sin(f(f(x*f(127.1))+f(y*f(311.7)))))*f(43758.5453)));
}
function rauschen(x:number,y:number) {
  const i=floor(x),j=floor(y),t=glatt(0,1,fract(x));
  const zeile=(k:number)=>mix(zufall(i,k),zufall(i+1,k),t);
  return mix(zeile(j),zeile(j+1),glatt(0,1,fract(y)));
}

function karte(daten:Float32Array|Uint8Array,n:number,anzahl:number) {
  return (u:number,v:number,c:number)=>{
    const x=fract(u)*n-.5,y=fract(1-v)*n-.5,i=floor(x),j=floor(y);
    const wert=(a:number,b:number)=>daten[((a&(n-1))+(b&(n-1))*n)*anzahl+c];
    const zeile=(b:number)=>mix(wert(i,b),wert(i+1,b),x-i);
    return mix(zeile(j),zeile(j+1),y-j);
  };
}
const hub=karte(readFileSync('public'+putzDatei),KANTE,2);
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
async function foto(alt:boolean) {
  const rgba=await sharp('public'+putzfotos[alt?3:0]).ensureAlpha().raw().toBuffer();
  const bild=new Uint8ClampedArray(rgba);
  // Definierte quadratische Filterfläche für textureGrad. 4 × 4 Texel
  // entsprechen 9 bzw. 11 mm, 8 × 8 der doppelten Breite.
  function mip(s:number) {
    const n=1024/s,daten=new Float32Array(n*n*3);
    for(let i=0;i<1024*1024;i++) {
      const j=3*(floor((i%1024)/s)+n*floor(i/(1024*s)));
      for(let c=0;c<3;c++) daten[j+c]+=linear[bild[i*4+c]]/(s*s);
    }
    return karte(daten,n,3);
  }
  assert.equal(dorf.kalk.hochpassM,.25);
  const vorher=[mip(4),mip(8)];
  kalkfilter(bild,1024,alt);
  return [vorher,[mip(4),mip(8)]];
}
const grund=await foto(false),alt=await foto(true);
const haus=farbe.map((v,i)=>mix(hell(farbe),v,.5)*[1.29,1.25,1.07][i]);
const {flickenM,regenM,spritzM}=dorf.kalk;
const {innen,aussen,mitte}=FUGE_ALT;

function probe(neu:boolean,fern:boolean) {
  const kalk=grund[+neu][+fern],altkalk=alt[+neu][+fern];
  const abstand=fern?15:5;
  return (s:number,h:number)=>{
    const x=x0+s,y=y0+h,z=z0-s*nx;
    const gx=x+.19*sin(.73*y+.23*x),gy=y+.19*sin(.94*x-.31*y);
    const [u,v]=kalkUV(gx,gy);
    const i=floor(gx/ALT_M),j=floor(gy/ALT_M);
    const winkel=6.2831853*zufall(i,j),dx=x/ALT_M-i,dy=y/ALT_M-j;
    const a=cos(winkel)*dx-sin(winkel)*dy+fract(i*.37);
    const b=sin(winkel)*dx+cos(winkel)*dy+fract(j*.61);
    const rand=(q:number)=>.5-Math.abs(fract(q/ALT_M)-.5);
    const flicken=rauschen(x/flickenM[0],y/flickenM[1]);
    const maske=neu?1.42*flicken-.21:.5+.48*sin(1.13*x+.56*y)+.37*cos(.82*x-1.42*y);
    const w0=(.05+.75*glatt(.6,1.15,maske))*glatt(innen,aussen,Math.abs(fract(a)-mitte))
      *glatt(0,.13,Math.min(rand(gx),rand(gy)));
    const unten=Math.max(0,Math.min(1,.5+(hub(u,v,0)/255-KALK_HUB.mitte)*KALK_HUB.faktor));
    const verschiebung=w0*(1-w0)*(1-glatt(5,12,abstand))*(hub(a,b,1)/255-unten);
    const w=w0+verschiebung;
    const scan=[0,1,2].map(c=>kalk(u,v,c)*kalkWert);
    const altbild=[0,1,2].map(c=>altkalk(a,b,c));
    const anstrich=scan.map((t,c)=>mix(t,altbild[c],w));
    const wolke=neu?1.9*(flicken-.5):sin(.71*x+1.3*sin(.43*y+z*.11))*sin(.59*y-.37*x+1.7);
    const nass=.78-.22*nz;
    const fleck=neu?rauschen(1.7*x,2.1*y):rauschen(.39*x,.27*y);
    const lauf=neu?rauschen(x/regenM[0],y/regenM[1]):rauschen(2.6*x,.24*y)*fleck;
    const fuss=1-glatt(.04,mix(spritzM[0],spritzM[1],fleck),hoehe+h);
    const feuchte=(1-glatt(.06,.68+.23*w,hoehe+h))*(.21+.08*stufe)
      +nass*((neu?.065:.13)*lauf+.087*fuss*fleck)-(neu?.016:.032*fleck);
    const grau=hell(anstrich);
    const ton=anstrich.map((t,c)=>haus[c]*mix(mix(grau,t,.1),.55,.72*glatt(5,22,abstand))
      *((neu?dorf.kalk.kalkgrund:1)+.07*wolke)*(1-feuchte-.055*stufe));
    // Beiträge zum linearen Anstrich vor der Multiplikation mit der Hausfarbe.
    const delta=hell(altbild)-hell(scan);
    return {ton,werte:[hell(ton),hell(scan),w0*delta,verschiebung*delta,.07*wolke,feuchte]};
  };
}

// Aperiodische zweidimensionale Autokorrelation per FFT. Nullrand in
// beiden Achsen verhindert künstliche Nachbarschaft der Wandenden.
const b=512,h=256,schritt=12/b;
function spitze(werte:Float64Array) {
  const mittel=werte.reduce((a,b)=>a+b)/werte.length;
  const re=new Float64Array(4*b*h),im=new Float64Array(re.length);
  for(let i=0;i<werte.length;i++) re[i+floor(i/b)*b]=werte[i]-mittel;
  function fft(start:number,n:number,s:number) {
    for(let i=1,j=0;i<n;i++) {
      let bit=n>>1;
      while(j&bit) { j^=bit; bit>>=1; }
      j^=bit;
      if(j<=i) continue;
      const a=start+i*s,k=start+j*s;
      [re[a],re[k]]=[re[k],re[a]];
      [im[a],im[k]]=[im[k],im[a]];
    }
    for(let m=1;m<n;m*=2) for(let j=0;j<m;j++) {
      const c=cos(Math.PI*j/m),d=sin(Math.PI*j/m);
      for(let i=j;i<n;i+=2*m) {
        const a=start+i*s,k=a+m*s;
        const x=re[k]*c-im[k]*d,y=re[k]*d+im[k]*c;
        re[k]=re[a]-x; im[k]=im[a]-y;
        re[a]+=x; im[a]+=y;
      }
    }
  }
  function ebene() {
    for(let y=0;y<2*h;y++) fft(y*2*b,2*b,1);
    for(let x=0;x<2*b;x++) fft(x,2*h,2*b);
  }
  ebene();
  for(let i=0;i<re.length;i++) re[i]=re[i]**2+im[i]**2;
  im.fill(0);
  ebene(); // Leistungsspektrum ist reell und gerade. Normierung mit R(0).
  let r=0,dx=0,dy=0;
  for(let y=0;y<h;y++) for(let x=1-b;x<b;x++) {
    if((x*x+y*y)*schritt**2<.25) continue;
    const wert=re[(x+2*b)%(2*b)+y*2*b]/re[0];
    if(Math.abs(wert)>Math.abs(r)) { r=wert; dx=x*schritt; dy=y*schritt; }
  }
  // Kontrollsumme direkt im Ortsraum für den gefundenen Versatz.
  let produkt=0,energie=0;
  const u=dx/schritt,v=dy/schritt;
  for(let y=0;y<h;y++) for(let x=0;x<b;x++) {
    const t=werte[y*b+x]-mittel;
    energie+=t*t;
    if(x+u>=0 && x+u<b && y+v<h) produkt+=t*(werte[(y+v)*b+x+u]-mittel);
  }
  assert.ok(Math.abs(produkt/energie-r)<1e-8);
  return {r,dx,dy};
}
function wand(neu:boolean,fern:boolean) {
  const f=probe(neu,fern),rgb=[0,0,0];
  const namen=['Wand','Kalkscan','Altputzbeitrag','Höhenbeitrag','Wolke','Feuchte'];
  const daten=namen.map(()=>new Float64Array(b*h));
  for(let j=0;j<h;j++) for(let i=0;i<b;i++) {
    const {ton,werte}=f((i+.5)*schritt-6,(j+.5)*schritt);
    for(let c=0;c<3;c++) rgb[c]+=ton[c]/(b*h);
    for(let c=0;c<werte.length;c++) daten[c][j*b+i]=werte[c];
  }
  console.log(neu?'Neu':'Runde 1',fern?'15 m':'5 m',rgb);
  const a=spitze(daten[0]);
  assert.ok(daten[0].every(Number.isFinite));
  console.log(namen[0],a);
  if(!fern && !neu) for(let i=1;i<daten.length;i++) {
    const m=daten[i].reduce((x,y)=>x+y)/daten[i].length;
    const sigma=Math.sqrt(daten[i].reduce((x,y)=>x+(y-m)**2,0)/daten[i].length);
    const beitrag=spitze(daten[i]);
    console.log(namen[i],{mittel:m,streuung:sigma,...beitrag});
    if(i===1) assert.ok(Math.hypot(a.dx-beitrag.dx,a.dy-beitrag.dy)<.05,'Spitze des Grundscans');
  }
  return {rgb,r:a.r};
}
const proben=[false,true].map(fern=>[wand(false,fern),wand(true,fern)]);
for(const [vor,nach] of proben) {
  assert.ok(Math.abs(vor.r)>.15 && Math.abs(nach.r)<.15);
  assert.ok(nach.rgb.every(c=>c>0));
  for(let c=0;c<3;c++) assert.ok(Math.abs(nach.rgb[c]/vor.rgb[c]-1)<.01);
}
