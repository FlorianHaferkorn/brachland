// G-150. Vom statischen Blick zum Zielkopf, vor der Mimik.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

import { punkt, verforme, zeichne } from './kopfnetz.mjs';
const [datei,vorlage,ziel] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const figur = await io.read(datei), wurzel = figur.getRoot();
const teile = wurzel.listMeshes().flatMap(m => m.listPrimitives());
const finde = name => teile.filter(p => p.getMaterial()?.getName()===name);
const [kopf] = finde('HeadMaterial');
if (wurzel.listAnimations().length || !kopf?.getMaterial().getExtras().hautstreuung || kopf.getAttribute('POSITION').getCount()!==10759 ||
    finde('EyeMaterial').length!==2) throw Error('Die statische Hautstudie wird benötigt.');
const begrenze = t => Math.max(0,Math.min(1,t));
function weich(t) { t=begrenze(t); return t*t*(3-2*t); }
const glocke = (x,y) => Math.exp(-x*x-y*y);
let zustand = 7241;
function zufall() {
  zustand=(Math.imul(zustand,1664525)+1013904223)>>>0;
  return zustand/4294967296;
}
const g=t=>Math.exp(-t*t);
const material=kopf.getMaterial();
if(material.getExtras().zielabgleich)throw Error('Zielkopf bereits geformt');
material.setExtras({...material.getExtras(),zielabgleich:true});

// Nur lokale Pigmentkontraste aus der eigenen Studie. Weder Lichtverlauf
// noch Augen, Nasenlöcher, Mundspalt oder Haargrenzen in die Haut einbacken.
const quelle=sharp(vorlage).extract({left:0,top:600,width:335,height:424}).removeAlpha();
const [detail,umfeld]=await Promise.all([.55,5].map(s=>quelle.clone().blur(s).raw().toBuffer()));
function pigment(u,v){
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j;
  const delta=(x,y)=>{
    const k=3*(335*y+x);
    return .35*(detail[k]-umfeld[k])+.65*(detail[k+1]-umfeld[k+1]);
  };
  return Math.max(-28,Math.min(11,(1-fy)*((1-fx)*delta(i,j)+fx*delta(i+1,j))+
    fy*((1-fx)*delta(i,j+1)+fx*delta(i+1,j+1))));
}
const pos=kopf.getAttribute('POSITION'), uv=kopf.getAttribute('TEXCOORD_0');
const punkte=Array.from({length:pos.getCount()},(_,i)=>punkt(pos,i));
const index=kopf.getIndices().getArray();
for(const [textur,farbe] of [[material.getBaseColorTexture(),true],[material.getMetallicRoughnessTexture(),false]]){
  const {data,info}=await sharp(textur.getImage()).raw().toBuffer({resolveWithObject:true});
  const karte=punkte.map((_,i)=>uv.getElement(i,[]).map((t,k)=>t*(k?info.height:info.width)));
  zeichne(index,punkte,karte,info.width,info.height,(i,x,y,z)=>{
    const a=Math.abs(x), b=i*info.channels;
    const haut=weich((y-1520)/23)*weich((1701-y)/24)*weich((-z-4)/28)*weich((69-a)/14);
    // Kleine Tonunterschiede im Hals folgen dem UV-Netz wie die Wangen.
    if(farbe&&y<1542&&y>1466&&a<56&&z<28){
      const gewicht=weich((1542-y)/20)*weich((y-1466)/20)*weich((56-a)/9)*weich((28-z)/25);
      const struktur=pigment(177.5-1.11*x,282+(1521-y)*1.12);
      for(let j=0;j<3;j++)data[b+j]=Math.round(255*begrenze((data[b+j]+gewicht*(.75*struktur+[2,-3,-5][j]))/255));
    }
    if(!haut)return;
    const lippe=weich((28-a)/9)*g((y-1562)/11);
    const mund=weich((33-a)/10)*weich((19-Math.abs(y-1563))/8);
    const auge=weich((27-Math.abs(a-32))/9)*weich((21-Math.abs(y-1640))/9);
    const nase=weich((26-a)/10)*weich((17-Math.abs(y-1595))/8);
    const maske=haut*(1-mund)*(1-auge)*(1-nase);
    const fleck=pigment(177.5-1.17*x,145+(1634-y)*1.16)*maske;
    const falte=glocke((a-5-.1*(y-1654))/1.3,(y-1656)/10);
    const bogen=glocke((a-32)/16,(y-1620-.016*(a-32)**2)/2.2);
    const wange=glocke((a-39)/17,(y-1582)/17);
    if(farbe){
      const mal=glocke((x-47)/1.35,(y-1596)/2.1);
      const stirn=g((y-1668-.0015*x*x)/1.1)+g((y-1679+.001*x*x)/1.35);
      const wert=fleck*.69-haut*(14*falte+10*bogen+8*wange+3+52*mal+stirn*6*g(a/25));
      for(let k=0;k<3;k++){
        const alt=data[b+k], matt=[-16,9,3][k]*lippe*haut*weich((13-Math.abs(y-1563))/6);
        data[b+k]=Math.round(255*begrenze((alt+wert+matt+[3,1,-1][k]*haut)/255));
      }
    }else{
      data[b+1]=Math.min(255,data[b+1]+haut*(47*lippe+32*auge+10)-fleck*.32);
      if(info.channels===4)data[b+3]*=1-(.48*lippe+.48*auge)*haut;
    }
  },1520);
  textur.setImage(await sharp(data,{raw:info}).png().toBuffer());
}

// Verschiebungen in mm. Lider, Wimpern und Brauen bleiben auf derselben Fläche.
function profil(x,y,z){
  const a=Math.abs(x), s=Math.sign(x), vorne=weich((-z-6)/28);
  const h=(u,v,r,t)=>glocke((a-u)/r,(y-v)/t);
  const lid=h(32,1634,13,8)*(2.48*weich((y-1632)/3.2)-.7);
  const braue=h(17,1647,16,6.7), wange=h(49,1580,26,21);
  const lippe=weich((32-a)/12)*g((y-1563)/13);
  const nase=h(0,1598,12,16), kinn=h(0,1536,22,12);
  const falte=h(19+.53*(1590-y),1581,2.7,14);
  const dx=-3.95*wange-2.8*h(61,1564,27,42)+1.6*h(42,1552,25,15)+1.2*h(16,1537,13,9)-3.15*braue*weich(a/11);
  const dy=lid-.65*nase-.24*(y-1563)*lippe+.25*braue-1.95*h(32,1649,11,5)+.52*h(45,1646,8,7);
  const dz=-1.85*nase-2.6*h(0,1618,9,15)+1.6*lippe-1.6*kinn+1.28*wange+1.35*falte+
    .74*h(32,1620+.015*(a-32)**2,15,2.8)+.82*h(5,1655,2.4,11)-.95*h(30,1649,24,7);
  return [x+s*dx*vorne,y+dy*vorne,z+dz*vorne];
}
for(const name of ['HeadMaterial','DripMaterial','Ansatz und Brauen'])
  for(const p of finde(name))verforme(p,profil);
for(const p of [...finde('EyeMaterial'),...finde('ScleraMaterial')]){
  const cx=Math.sign(punkt(p.getAttribute('POSITION'),0)[0])*32.75;
  const theta=-.073, c=Math.cos(theta), s=Math.sin(theta);
  verforme(p,(x,y,z)=>[cx+c*(x-cx)+s*(z+46),y+.24,-46+c*(z+46)-s*(x-cx)]);
}

// Den Scheitel versetzen, die Schläfen hinter das Ohr führen.
for(const p of teile){
  const name=p.getMaterial()?.getName();
  if(!/^(Haar_Long|Unterhaar|Lose Locken|Scheitel|Schlaefen)$/.test(name))continue;
  verforme(p,(x,y,z)=>{
    const a=Math.abs(x),seite=Math.sign(x),welle=Math.sin(y*.074+z*.088+seite);
    const ohr=glocke((y-1607)/39,(z-25)/38)*weich((a-43)/22);
    const volumen=weich((a-38)/38)*weich((y-1612)/48);
    const scheitel=weich((y-1680)/43)*g(x/54)*g((z+35)/100);
    return [x-13*scheitel+seite*(volumen*(5+3*welle)-16*ohr),
      y+volumen*(2.5*welle+2)+14*ohr,z+16*ohr-volumen*welle*2+14*weich((1644-y)/67)*weich((-z+7)/26)*weich((a-48)/20)];
  });
  const farben=p.getAttribute('COLOR_0');
  if(farben)for(let i=0;i<farben.getCount();i++){
    const [x,y,z]=punkt(p.getAttribute('POSITION'),i);
    const band=1.1+.2*Math.sin(.18*x+.21*y+.14*z);
    farben.setElement(i,farben.getElement(i,[]).map((v,k)=>k===3?v:v*band*[1.65,2.00,2.35][k]));
  }
}

// Locker auslaufende Strähnen mit gemeinsamem Schwung und einzelnen
// abweichenden Fasern. Dreieckiger Querschnitt bleibt auch im Profil sichtbar.
const xyz=[],normalen=[],farben=[],dreiecke=[];
for(const s of [-1,1])for(let gruppe=0;gruppe<9;gruppe++){
  const breite=5+zufall()*10, phase=zufall()*6, wind=zufall()*4+5;
  const laenge=93+zufall()*84,ansatz=-16+zufall()*48;
  for(let f=0;f<8;f++){
    const versatz=zufall()*3-1.5, versatzZ=zufall()*7-3.5, start=xyz.length/3;
    const staerke=.073+zufall()*.139, hell=.022+zufall()**2*.082;
    const p=phase+versatz*.13, lang=laenge+zufall()*16-8;
    for(let i=0;i<=36;i++){
      const t=i/36, y=1698-t*lang,r=staerke*(1-.94*t**2);
      const x=s*(54+(25+breite)*weich(t*3.1)+versatz+wind*Math.sin(p+t*14)+
        2.8*Math.sin(p+t*26)-8*t);
      const z=ansatz+versatzZ+wind*Math.cos(p+t*16)+22*t;
      for(let j=0;j<3;j++){
        const a=2*Math.PI*j/3+p, u=Math.cos(a), v=Math.sin(a);
        xyz.push((x+u*r)/1000,y/1000,(z+v*r)/1000);
        normalen.push(u,0,v);
        farben.push(hell,hell*.605,hell*.39);
        const k=start+i*3+j,l=start+i*3+(j+1)%3;
        if(i)dreiecke.push(k-3,l-3,k,k,l-3,l);
      }
    }
  }
}
const attribut=(liste,typ='VEC3')=>figur.createAccessor().setBuffer(wurzel.listBuffers()[0])
  .setType(typ).setArray(typ==='SCALAR'?new Uint32Array(liste):new Float32Array(liste));
const fasern=figur.createPrimitive().setAttribute('POSITION',attribut(xyz)).setAttribute('NORMAL',attribut(normalen))
  .setAttribute('COLOR_0',attribut(farben)).setIndices(attribut(dreiecke,'SCALAR'))
  .setMaterial(finde('Lose Locken')[0].getMaterial());
wurzel.listScenes()[0].addChild(figur.createNode('Schläfenlocken').setMesh(figur.createMesh().addPrimitive(fasern)));
// Der Hals dreht mit dem Kopf, der schwere Kragen ruht auf den Schultern.
verforme(kopf,(x,y,z)=>{
  const strang=glocke((Math.abs(x)-28-(y-1500)*.35)/6,(y-1502)/42);
  return [x*(1+.045*g((y-1513)/28)),y,z-2.4*strang*weich((31-z)/40)];
});
// Der Unterkieferrand läuft vom Winkel unter dem Ohr schräg nach vorn.
// Maße in mm. Die Verschiebung klingt zum Hals und zur Mundhöhle hin aus.
function unterkiefer(x,y,z){
  const a=Math.abs(x),s=Math.sign(x), h=(u,v,r,t)=>glocke((a-u)/r,(y-v)/t);
  const winkel=weich((a-21)/23)*weich((33-z)/31);
  const kinn=weich((-z-43)/30);
  const kante=1530+.41*(z+40);
  const seite=weich((a-11)/20)*weich((25-z)/29);
  const dx=winkel*(3.39*g((y-1548)/14)-2.1*g((y-1582)/17))+
    seite*(4.45*g((y-1533)/10)+3.95*g((y-1528)/6.7))+
    1.4*h(22,1536,12,12)*kinn;
  const dy=-3*winkel*weich((z+65)/49)*g((y-kante-4)/13)
    +kinn*(3.45*h(0,1599,12,10)+.9*h(0,1565,26,10)-.37*h(0,1524,28,8));
  const dz=-kinn*(3.1*h(0,1532,29,11)+1.85*h(0,1549,18,6)+2*h(0,1563,24,9)+1.9*h(0,1600,12,12))
    -4.8*weich((8-z)/23)*h(0,1510,32,19);
  return [x+s*dx-.85*seite*g((y-1551)/24)-1.12*seite*g((y-1527)/6),y+dy,z+dz];
}
verforme(kopf,unterkiefer);

// Weiches Umgebungslicht wird unter der Kinnkante und hinter dem
// aufsteigenden Kieferast vom eigenen Kopf abgeschirmt.
const okklusion=kopf.getAttribute('COLOR_0');
for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=punkt(pos,i), a=Math.abs(x);
  const rand=1527+.39*Math.max(0,z+58)+.0023*Math.max(0,z+58)**2;
  const grund=weich((rand+10-y)/22)*weich((29-z)/42)*weich((y-1460)/40);
  const hals=weich((1540-y)/22)*weich((y-1470)/38)*weich((44-z)/57);
  const schatten=.31*grund+.085*hals+.06*g((y-rand)/6)*weich((27-z)/30);
  const kinnrand=.17*weich((1543-y)/21)*weich((-z-32)/28);
  const sehne=.14*g((a-30-.31*(y-1498))/5)*hals;
  okklusion.setElement(i,okklusion.getElement(i,[]).map((w,j)=>j===3?w:w*(1-kinnrand-schatten*[.9,1,1.08][j]+sehne)));
}

const hautfarbe=kopf.getAttribute('COLOR_0');
if(hautfarbe)for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=punkt(pos,i),t=weich((1540-y)/44);
  const tiefe=g((Math.abs(x)-33-(y-1500)*.35)/5)*weich((33-z)/34);
  hautfarbe.setElement(i,hautfarbe.getElement(i,[]).map((v,k)=>k===3?v:v*(1-t*(.19+tiefe*.21))));
}
for(const p of finde('Kragen · gewalktes Leinen')){
  verforme(p,(x,y,z)=>{
    const oben=weich((y-1380)/110), falz=Math.sin(.068*x+.052*z+.035*y);
    const seite=weich((Math.abs(x)-42)/53);
    return [x+oben*(5*falz+7),y+oben*(12*seite-27*weich((100-z)/115)*weich((y-1418)/92)*weich((z+105)/84)+4*falz+2*Math.sin(.08*z-.035*x)),
      z+oben*(3.7*falz+1.6*Math.cos(y*.17+.05*x))];
  });
  const farbe=p.getAttribute('COLOR_0');
  for(let i=0;i<farbe.getCount();i++){
    const [x,y,z]=punkt(p.getAttribute('POSITION'),i);
    const f=.95+.15*Math.sin(.19*x+.12*y-.16*z)+.27*(zufall()-.5);
    farbe.setElement(i,farbe.getElement(i,[]).map((v,k)=>k===3?v:begrenze(v*f*[1.15,1.04,1.1][k])));
  }
}
await figur.transform(prune());
await writeFile(ziel,await io.writeBinary(figur),{flag:'wx'});
