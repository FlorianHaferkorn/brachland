/** D1701 · Materialvergleich bei abgeschatteter Sonne. Lineares RGB vor Belichtung.
 * Gleicher Ort und Blick für beide Proben, keine Aussage über Bildschirmwerte. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color, MathUtils, Vector3 } from 'three';
import sharp from 'sharp';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';
import dorf from '../content/dorfheute.json';
import register from '../public/ortlicht/register.json';

const m=dorf.wuchs.giebelefeu;
const spiel=await ladeSpielwelt('oental','zeit=.4&wetter=0&dorfefeu=1');
const {tageslicht}=await import('../src/world/tageslicht.js');
const {mitTallicht}=await import('../src/world/milbingerlicht.js');
const {mitMittagshimmel}=await import('../src/world/mittagshimmel.js');
const {dekodiereOrtlicht}=await import('../src/world/regionslicht.js');
const {lerp,smoothstep}=MathUtils;
const hell=(c:number[])=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const s=mitMittagshimmel(mitTallicht(tageslicht(.4,0,(a,b,f)=>
  '#'+new Color(a).lerp(new Color(b),f).getHexString())),.4);
const himmel=new Color(s.umgebung).toArray(), erde=new Color(s.hemiBoden!).toArray();
const lage=register.felder.find(o=>o.id==='milbinger')!;
const feld=dekodiereOrtlicht(new Uint8Array(readFileSync('public/ortlicht/'+lage.id+'.bin')).buffer);
const start=feld.start.clone().add(new Vector3(lage.x,lage.y,lage.z));
const sonne=new Vector3(...s.sonnenstand).normalize();
assert.ok(sonne.dot(feld.sonne)<=.85,'Kein gerichteter Reflex im Ortsfeld');

// regionslicht.ts · Trilinear um die Probenmitten. Nur im vollen Feld.
function ortslicht(ort:Vector3,n:Vector3) {
  const p=ort.clone().sub(start).divideScalar(feld.schritt).addScaledVector(n,.74);
  const {x,y}=feld.masse;
  assert.ok([...p,...feld.masse.clone().sub(p)].every(v=>v>=3));
  p.subScalar(.5);
  const i=p.clone().floor(), f=p.sub(i), d=feld.himmel.image.data!;
  const licht=[0,0,0];
  for(let a=0;a<2;a++) for(let b=0;b<2;b++) for(let c=0;c<2;c++) {
    const k=4*(i.x+a+x*(i.y+b+y*(i.z+c)));
    const w=(a?f.x:1-f.x)*(b?f.y:1-f.y)*(c?f.z:1-f.z)/255;
    for(let j=0;j<3;j++) licht[j]+=w*(d[k+3]+.5*d[k+j]);
  }
  return licht;
}

// hausmaterial.ts · Schalung oberhalb des Sockels. Rauschen und Scan im
// Mittel (.5), ebene Brettmitte ohne Fuge. Eck-AO steckt bereits in color.
function schalung(c:number[],stufe:number,nz:number) {
  const nass=.5*(.22+.49*Number(stufe>=2))*.69*(.79-.19*nz);
  const alt=c.map((v,j)=>lerp(v,hell(c)*[1.02,.98,.92][j],.38+.2*stufe)*(.86-.04*stufe)
    *lerp(1,[.57,.61,.49][j],nass));
  const silber=.10+.45*Math.sqrt(hell(alt));
  return alt.map((v,j)=>lerp(v,silber*[.96,.90,.79][j],Math.min(.8,.20+.28*stufe+.19*nz)*(.22+.54*.5)));
}

const gruppen:Dorfgruppe[]=[];
const geo=spiel.baueHauskachel([m.haus],undefined,{gruppen})!;
const waende=gruppen[0].efeu!.waende;
assert.equal(waende.length,2);
const {position,normal,color,rolle,raumUv,zustand}=geo.attributes;
const holz=[0,0,0], feldmittel=[0,0,0];
let flaeche=0;
for(let i=0;i<position.count;i+=3) {
  const n=new Vector3().fromBufferAttribute(normal,i);
  if(rolle.getX(i)!==1 || raumUv.getZ(i)!==6 || Math.abs(n.y)>.01) continue;
  const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,i+j));
  const ort=a.clone().add(b).add(c).divideScalar(3);
  if(!waende.some(({start:[x,z],normal:[nx,nz],laenge})=>{
    const u=(ort.z-z)*nx-(ort.x-x)*nz;
    return u>0 && u<laenge && n.x*nx+n.z*nz>.999 && Math.abs((ort.x-x)*nx+(ort.z-z)*nz)<.001;
  })) continue;
  assert.ok(sonne.dot(n)<0,'Holz auf der Schattenseite');
  const gewicht=b.sub(a).cross(c.sub(a)).length()/2;
  const punkt=ortslicht(ort,n), ton=[0,0,0];
  for(let j=i;j<i+3;j++) {
    ton[0]+=color.getX(j)/3; ton[1]+=color.getY(j)/3; ton[2]+=color.getZ(j)/3;
  }
  const brett=schalung(ton,Math.floor(zustand.getX(i)),n.z);
  for(let j=0;j<3;j++) {
    holz[j]+=gewicht*brett[j];
    feldmittel[j]+=gewicht*punkt[j];
  }
  flaeche+=gewicht;
}
geo.dispose();
assert.ok(flaeche>0);
const dorflicht=[.132,.118,.10]; // DORFLICHT, ab 68 cm
// Lambert mit 4 % Reflexionsanteil als Näherung für die dielektrische Schicht.
// 30 % Durchlass bei den Karten: .7*(.5+.5*ny)+.3*(.5-.5*ny).
function diffus(j:number,ny:number) {
  return .96*lerp(erde[j],himmel[j],.5+.2*ny)*s.umgebungStaerke/Math.PI*feldmittel[j]/flaeche;
}
const himmelsglanz=(j:number,spiegel:number)=>.04*himmel[j]*s.umgebungStaerke/Math.PI*spiegel;
const wand=hell(holz.map((v,j)=>v/flaeche*(diffus(j,0)+dorflicht[j])));

// Gleichverteilte Stichprobe über alle vier Atlasfelder, ohne Mip-Auswahl.
// Frontalblick, ungedrehter Atlas. Alpha der Normalen ist der Wandabstand.
const {data,info}=await sharp('public/material/efeu-karten-farbe.webp').raw().toBuffer({resolveWithObject:true});
const normen=await sharp('public/material/efeu-karten-normal.webp').raw().toBuffer();
assert.equal(info.channels,4);
assert.equal(normen.length,data.length);
const linear=Array.from({length:256},(_,i)=>new Color(i/255,0,0).convertSRGBToLinear().r);
const alt=[0,0,0], neu=[0,0,0], glanz=[0,0,0];
let anzahl=0;
for(let y=4;y<info.height;y+=8) for(let x=4;x<info.width;x+=8) {
  const i=4*(x+y*info.width);
  if(data[i+3]<128) continue;
  const n=new Vector3().fromArray(normen,i).multiplyScalar(2/255).subScalar(1).normalize();
  const spiegel=smoothstep(2*n.y*n.z,.70,1);
  const tiefe=normen[i+3]/255;
  for(let j=0;j<3;j++) {
    const c=linear[data[i+j]], licht=diffus(j,n.y);
    alt[j]+=c*lerp(.42,1,tiefe)*licht;
    neu[j]+=c*m.blattton[j]*lerp(m.tief,1,tiefe)*(licht+dorflicht[j]);
    glanz[j]+=himmelsglanz(j,spiegel);
  }
  anzahl++;
}
const blatt=hell(neu)/anzahl, reflex=hell(glanz)/anzahl, anteil=(blatt+reflex)/wand;
// Auswahl im lichten Teil der Triebe zusätzlich mit den echten Ausschnitten
// und Drehungen prüfen. Gleichmäßiges 2-cm-Raster je Karte, ohne Tiefentest.
let jung=0, proben=0;
for(const k of gruppen[0].efeu!.karten) {
  if(!k.lichtung) continue;
  const c=Math.cos(k.winkel), s=Math.sin(k.winkel);
  for(let x=.01;x<k.breite;x+=.02) for(let y=.01;y<k.hoehe;y+=.02) {
    const u=x-k.breite/2+k.versatz[0], v=y-k.hoehe/2+k.versatz[1];
    const radius=Math.hypot(u,v)/k.kante;
    if(radius>=.5) continue;
    const a=Math.floor((k.kachel%2+.5+(c*u-s*v)/k.kante)*info.width/2);
    const b=Math.floor((Math.floor(k.kachel/2)+.5-(s*u+c*v)/k.kante)*info.height/2);
    const i=4*(a+b*info.width), tiefe=normen[i+3]/255;
    if(data[i+3]*(1-smoothstep(radius,.42,.50))<127.5) continue;
    if(linear[data[i+1]]+.010*(tiefe-.25)<k.lichtung+.012*Math.abs(u*k.quer[0]+v*k.quer[1])) continue;
    const n=new Vector3().fromArray(normen,i).multiplyScalar(2/255).subScalar(1).normalize();
    const ny=c*n.y-s*n.x, spiegel=smoothstep(2*ny*n.z,.70,1);
    jung+=hell(m.blattton.map((ton,j)=>linear[data[i+j]]*ton*lerp(m.tief,1,tiefe)
      *(diffus(j,ny)+dorflicht[j])+himmelsglanz(j,spiegel)));
    proben++;
  }
}
const zungen=jung/proben/wand;
// Vordergrund separat als ebene Spreiten mit Instanzfarbe und -neigung.
// Näherung ohne Wölbung, Eckfarben und gegenseitige Überdeckung.
let vorn=0, gewicht=0;
const [nx,nz]=waende[0].normal;
for(const t of gruppen[0].efeu!.nah) {
  const n=new Vector3(...t.z).normalize(), frontal=n.x*nx+n.z*nz;
  const w=Math.hypot(...t.x)*Math.hypot(...t.y)*frontal;
  const spiegel=smoothstep(2*n.y*frontal,.70,1);
  vorn+=w*hell(new Color(t.farbe).toArray().map((c,j)=>
    c*(diffus(j,n.y)+dorflicht[j])+himmelsglanz(j,spiegel)));
  gewicht+=w;
}
const vordergrund=vorn/gewicht/wand;
console.log('506 · Schattenprobe Y',{wand,blatt,reflex,runde2:hell(alt)/anzahl/wand,runde3:anteil,zungen,vordergrund});
assert.ok(neu[1]>neu[0] && neu[1]>neu[2] && reflex>0);
for(const faktor of [anteil,zungen,vordergrund]) assert.ok(faktor>=.8 && faktor<=1.3,'Efeu im Schatten relativ zum Holz');
