// G-150. Ruhende Kopfstudie der Brachgängerin. Lokale Maße in mm, Blick nach -Z.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

import { punkt, setze, verforme, zeichne } from './kopfnetz.mjs';
const [datei,ziel] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const figur = await io.read(datei), wurzel = figur.getRoot();
const teile = wurzel.listMeshes().flatMap(m => m.listPrimitives());
const finde = name => teile.filter(p => p.getMaterial()?.getName()===name);
const [kopf] = finde('HeadMaterial');
if (!kopf?.getMaterial().getExtras().hautstreuung || kopf.getAttribute('POSITION').getCount()!==10759 ||
    finde('EyeMaterial').length!==2) throw Error('Die statische Hautstudie wird benötigt.');
const begrenze = t => Math.max(0,Math.min(1,t));
function weich(t) { t=begrenze(t); return t*t*(3-2*t); }
const glocke = (x,y) => Math.exp(-x*x-y*y);
let zustand = 7241;
function zufall() {
  zustand=(Math.imul(zustand,1664525)+1013904223)>>>0;
  return zustand/4294967296;
}

function ausdruck(x,y,z) {
  const a=Math.abs(x), s=Math.sign(x), vorne=weich((-z-25)/27);
  const feld=(u,v,r,h)=>glocke((a-u)/r,(y-v)/h)*vorne;
  const oben=feld(32,1639,12.5,4.8), unten=feld(32,1629,12.5,4.9);
  const innen=feld(16,1648,14,9), bogen=feld(39,1650,13,9);
  const wange=feld(42,1614,25,14), winkel=feld(21,1575,10,9);
  const lippe=feld(0,1575,18,6), kinn=feld(3,1558,20,11);
  return [
    x+s*(-1.05*innen+.48*winkel-.48*wange),
    y-(.8-.08*s)*oben+.55*unten-1.82*innen+(.25+1.65*s)*bogen+
      .92*wange+(.16+2.06*s)*winkel-.83*lippe*Math.tanh((y-1573)/2.5)+.88*kinn,
    z-.53*oben-.45*unten-.8*innen-.62*wange+.69*winkel-.31*kinn
  ];
}
// Verschiebungsfeld mit invers transponierter Ableitung auf importierte Normalen übertragen.
verforme(kopf,ausdruck);
// Fixation auf denselben Punkt knapp neben der Kamera. Lidrand bleibt am Kopf.
for(const p of [...finde('EyeMaterial'),...finde('ScleraMaterial')]){
  const pos=p.getAttribute('POSITION'), seite=Math.sign(punkt(pos,0)[0]);
  const cx=32.75*seite, cy=1634, cz=-46;
  const winkel=Math.atan2(91+cx,1216), c=Math.cos(winkel), s=Math.sin(winkel);
  verforme(p,(x,y,z)=>[cx+c*(x-cx)+s*(z-cz),y-.12,cz+c*(z-cz)-s*(x-cx)]);
  if(p.getMaterial().getName()==='ScleraMaterial'){
    p.getMaterial().setRoughnessFactor(.205).setExtras({feuchtfilm:true,hornhaut:true});
  }
  const farben=p.getAttribute('COLOR_0');
  if(farben)for(let i=0;i<pos.getCount();i++){
    const [x,y]=punkt(pos,i), a=Math.abs(x);
    const rand=1638.35-4.1*((a-31.7)/13)**2;
    const licht=(.32+.68*weich((rand-y)/5.8))*(1-.45*weich((Math.abs(a-32)-5)/6));
    farben.setElement(i,[licht,licht,licht]);
  }
}
for(const p of finde('DripMaterial')) verforme(p,ausdruck);

// Auf das neue Gesicht projizieren. Tiefenfeld für die Ansatzpunkte der einzelnen Haare.
const pos=kopf.getAttribute('POSITION'), uv=kopf.getAttribute('TEXCOORD_0');
const punkte=Array.from({length:pos.getCount()},(_,i)=>punkt(pos,i));
const index=kopf.getIndices().getArray();
const raster=8, breite=160*raster, hoehe=120*raster;
const tiefen=new Float32Array(breite*hoehe);
const projektion=punkte.map(([x,y])=>[(80+x)*raster,(y-1610)*raster]);
zeichne(index,punkte,projektion,breite,hoehe,(i,x,y,z)=>{tiefen[i]=Math.min(tiefen[i],z);});
const haut=(x,y)=>tiefen[Math.floor((y-1610)*raster)*breite+Math.floor((x+80)*raster)]||0;
const braue=(t,s)=>1644.2+5.9*Math.sin(2.74*t)-3.4*t*t-1.44*(1-t)**3+s*(1.48*t+.34);
const saum=(a,s)=>1695+3.0*Math.sin(a*.138+.36*s)-.0052*a*a-.021*Math.max(0,a-35)**2+
  1.15*Math.sin(.31*a+.8*s)+.85*Math.sin(.67*a);
// Farbe der dichten Haarwurzeln im Atlas hält die Brauen auch unterhalb der Pixelgröße zusammen.
const atlas=kopf.getMaterial().getBaseColorTexture();
const {data,info}=await sharp(atlas.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
const karte=punkte.map((_,i)=>uv.getElement(i,[]).map((t,k)=>t*(k?info.height:info.width)));
zeichne(index,punkte,karte,info.width,info.height,(i,x,y,z)=>{
  if(z>0||y<1610)return;
  const a=Math.abs(x),s=Math.sign(x),t=(a-11)/40;
  const streifen=weich(t*7)*weich((1-t)*5);
  const b=streifen*glocke(0,(y-braue(t,s))/(3.37-1.85*begrenze(t)));
  const haar=weich((y-saum(a,s)+3.4)/11)*weich((74-a)/10)*weich(-z/16);
  const lid=.23*glocke((a-32)/13,(y-1638+3*((a-32)/12)**2)/1.9);
  const deckung=Math.max(.48*b,.94*haar,lid);
  for(let k=0;k<3;k++)data[i*3+k]=data[i*3+k]*(1-deckung)+[35,23,17][k]*deckung;
});
atlas.setImage(await sharp(data,{raw:info}).png().toBuffer());

// Konisch auslaufende Härchen auf der Haut. Keine zusätzliche transparente Ebene.
for(const n of wurzel.listNodes())if(n.getName()==='Brauen und Lidrand')n.dispose();
const xyz=[],normalen=[],farben=[],dreiecke=[];
function haar(pfad,dicke,ton){
  if(pfad.some(v=>!v[2]||v[2]>-7))return;
  const start=xyz.length/3, farbe=ton*(.68+zufall()*.76);
  for(let i=0;i<pfad.length;i++){
    const [x,y,z]=pfad[i], p=pfad[Math.max(0,i-1)], q=pfad[Math.min(pfad.length-1,i+1)];
    const dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy)||1;
    const r=dicke*(1-.94*(i/(pfad.length-1))**1.65);
    for(const seite of [1,-1]){
      xyz.push((x-seite*r*dy/l)/1000,(y+seite*r*dx/l)/1000,z/1000);
      normalen.push(-.28*seite*dy/l,.28*seite*dx/l,-.96);
      farben.push(farbe,farbe*.555,farbe*.34);
    }
    const a=start+2*i;
    if(i)dreiecke.push(a-2,a-1,a,a,a-1,a+1);
  }
}
for(const s of [-1,1]){
  for(let i=0;i<288;i++){
    const t=zufall(), x=11+t*37, y=braue(t,s)+(zufall()+zufall()-1)*(4.7-2.85*t);
    const laenge=2.6+3.1*zufall(), steigung=3.15-5.7*t+zufall()-.65;
    const pfad=[];
    for(let k=0;k<=5;k++){
      const u=k/5, px=s*(x+laenge*(.39+.65*weich(t*4))*u), py=y+steigung*u+2.7*u*(1-u);
      pfad.push([px,py,haut(px,py)-.12-.33*Math.sin(u*2.7)]);
    }
    haar(pfad,.04+.037*zufall(),.074);
  }
  for(let i=0;i<118;i++){
    const t=zufall(),x=s*(19+26*t),y=1634.2+4.35*Math.sin(t*3.06)+.4*t;
    const z=haut(x,y+.24), l=2+2.2*zufall()+1.3*t;
    if(z>-46)continue;
    haar([[x,y+.24,z],[x+.56*s*t,y-.35,z-.32*l],[x+1.4*s*t,y,z-.69*l],
      [x+2.8*s*t,y+.35+zufall()*1.25,z-l]],.064+.036*zufall(),.017);
  }
  for(let i=0;i<560;i++){
    const x=zufall()*64, y=saum(x,s)+(zufall()+zufall()-1)*6.5+(i<510?3.65:.52);
    const dx=(7+9*zufall())*weich(x/8)+2.7*zufall(), dy=7+9*zufall();
    const zufallPfad=zufall(),bogen=.35+zufall()*2.2, pfad=[];
    for(let j=0;j<=7;j++){
      const t=j/7, px=s*(x+dx*t**1.05+(.3+1.6*zufallPfad)*Math.sin(t*3.1)),py=y+dy*t;
      const z=haut(px,py);
      if(z>-7)break;
      pfad.push([px,py,z+.1-bogen*Math.sin(t*2.15)-5*t*t]);
    }
    if(pfad.length>3)haar(pfad,.029+zufall()*.037,.105);
  }
}
const attribut=(liste,typ='VEC3')=>figur.createAccessor().setBuffer(wurzel.listBuffers()[0])
  .setType(typ).setArray(typ==='SCALAR'?new Uint32Array(liste):new Float32Array(liste));
const fasern=figur.createPrimitive().setAttribute('POSITION',attribut(xyz)).setAttribute('NORMAL',attribut(normalen))
  .setAttribute('COLOR_0',attribut(farben)).setIndices(attribut(dreiecke,'SCALAR'))
  .setMaterial(figur.createMaterial('Ansatz und Brauen').setMetallicFactor(0).setRoughnessFactor(.68).setDoubleSided(true));
wurzel.listScenes()[0].addChild(figur.createNode('Brauen, Wimpern und Ansatz').setMesh(figur.createMesh().addPrimitive(fasern)));
await figur.transform(prune());
await writeFile(ziel,await io.writeBinary(figur),{flag:'wx'});
