// BRACHLAND G-150. Neues Grundnetz mit eigenem UV-Atlas, ohne den alten Kopf.
import {hautrelief} from './hautrelief.mjs';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,KHRMaterialsSpecular} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';
import {dirname,join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {CatmullRomCurve3,Vector3} from 'three';
import sharp from 'sharp';
import {zeichne,punkt,setze,verforme} from './kopfnetz.mjs';

const [stand,netz,blatt,ziel]=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const figur=await io.read(stand),root=figur.getRoot();
if(root.listAnimations().length)throw Error('Statische Garderobe vor dem Gesichtsrig verwenden');
const {xyz,n,uv,index,transfer}=JSON.parse(await readFile(netz));
const primitive=name=>root.listMeshes().flatMap(m=>m.listPrimitives()).find(p=>p.getMaterial()?.getName()===name);
const kopf=primitive('HeadMaterial'),at=(typ,werte)=>figur.createAccessor().setBuffer(root.listBuffers()[0])
  .setType(typ).setArray(typ==='SCALAR'?new Uint32Array(werte):new Float32Array(werte));
const s=x=>Math.max(0,Math.min(1,x)), w=t=>s(t)**2*(3-2*s(t)),g=t=>Math.exp(-t*t);
let seed=1117;
function zufall(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}

const spiegelung=figur.createExtension(KHRMaterialsSpecular);
const haut=figur.createMaterial('HeadMaterial').setMetallicFactor(0).setRoughnessFactor(1)
  .setExtras({hautstreuung:true,zielabgleich:true,grundkopf:'mpfb',relief:true});
kopf.setMaterial(haut);
for(const k of kopf.listSemantics())kopf.setAttribute(k,null);
kopf.setAttribute('POSITION',at('VEC3',xyz.flat().map(x=>x/1000))).setAttribute('NORMAL',at('VEC3',n.flat()))
  .setAttribute('TEXCOORD_0',at('VEC2',uv.flat())).setIndices(at('SCALAR',index));
for(const name of ['TeethMaterial','GumsMaterial']){
  const a=primitive(name).getAttribute('POSITION');
  for(let i=0;i<a.getCount();i++){
    const [x,y,z]=punkt(a,i);
    setze(a,i,[x,y,z+6.1]);
  }
}

// Zwei getrennte Iris-Inseln im Antipov-Atlas. Nur das braune Stroma
// warm abtönen. Radiale Fasern laufen zum dunklen Außenring aus.
const iris=primitive('EyeMaterial').getMaterial().getBaseColorTexture();
const irisDaten=await sharp(iris.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
if(irisDaten.info.width!==1024||irisDaten.info.height!==1024)throw Error('Augenatlas prüfen');
for(const [cx,cy] of [[271,270],[298,754]]){
  for(let dy=-47;dy<=47;dy++)for(let dx=-47;dx<=47;dx++){
    const r=Math.hypot(dx,dy),anteil=w((r-12)/7)*w((46-r)/4);
    const rand=.19*w((r-35)/7);
    const winkel=Math.atan2(dy,dx);
    const faser=.046*Math.sin(47*winkel+.12*r)+.033*Math.sin(73*winkel-.06*r);
    const bernstein=g((r-23)/9)*(.09+faser);
    for(let k=0;k<3;k++){
      const i=3*((cy+dy)*1024+cx+dx)+k;
      irisDaten.data[i]=Math.min(255,Math.round(irisDaten.data[i]*(1+anteil*(bernstein*[1,.81,.38][k]-[.115,.155,.184][k]-rand))));
    }
  }
}
// Feine Blutgefäße und wärmeres Bindegewebe zum Rand des Augapfels hin.
for(const [cx,cy] of [[271,270],[298,754]]){
  for(let dy=-100;dy<=100;dy++)for(let dx=-125;dx<=125;dx++){
    const r=Math.hypot(dx,dy),saum=w((r-46)/32)*(1-w((r-95)/30));
    const ader=g((dy-11*Math.sin(dx*.16)-9*Math.cos(dx*.06))/1.75);
    for(let k=0;k<3;k++){
      const i=3*((cy+dy)*1024+cx+dx)+k;
      irisDaten.data[i]=Math.min(255,Math.round(irisDaten.data[i]*(1+saum*([.11,-.09,-.09][k]+ader*[.02,-.05,-.05][k]))));
    }
  }
}
iris.setImage(await sharp(irisDaten.data,{raw:irisDaten.info}).png().toBuffer()).setMimeType('image/png');

// Den gefalteten Kragen und die darunterliegenden Säume zusammen öffnen.
for(const knoten of root.listNodes()){
  const name=knoten.getName();
  if(!/^(Kragen|BL_(Flickstiche|Halsbeleg|Jacke|Taschenklappe))$/.test(name))continue;
  for(const p of knoten.getMesh().listPrimitives())verforme(p,(x,y,z)=>{
    const vorne=w((10-z)/48)*w((y-1290)/130);
    const aussen=name==='Kragen';
    const falz=g(x/(aussen?54:63))*vorne;
    const kante=aussen?0:w((y-1420)/55)*w((-z+7)/25)*g(x/60);
    return [x+(aussen?4:24)*Math.tanh(x/17)*falz,
      y-(aussen?33:51)*falz+4*kante*w(Math.abs(x)/23),z-4*falz-15*kante];
  });
}
// Der seitliche Scheitel zieht die Wurzeln hoch, die Schläfen fallen
// links und rechts unterschiedlich weit ab. Maße im Raum des Kopfes.
const linie=x=>2.25*g((x+18)/6)-10*g((x-47)/12)-5.9*g((x+53)/10);
const bogen=x=>linie(x)+1705.5-.0062*x*x+.037*x+3.85*g((x+19)/8)-1.9*g((x-14)/9)+1.24*Math.sin(.27*x)+.91*Math.sin(.55*x);
// Der Blick der Ruhepose zielt auf einen Punkt auf Augenhöhe in 1.65 m.
// Iris und Hornhaut drehen starr um denselben Punkt wie die Blickanimation.
for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()){
  const name=p.getMaterial()?.getName();
  if(name==='EyeMaterial'){
    const m=p.getMaterial();
    // Der starke Glanz gehört zur Hornhaut. Die Iris darunter streut diffus.
    m.setBaseColorFactor([.428,.355,.307,1]).setRoughnessFactor(.62)
      .setExtension('KHR_materials_specular',spiegelung.createSpecular().setSpecularFactor(.12));
  }
  if(name==='DripMaterial'){
    verforme(p,(x,y,z)=>{
      const a=Math.abs(x),rand=g((y-1634)/10)*s((-z-32)/16);
      return [x+Math.sign(x)*1.25*g((a-46)/7)*rand,
        y+rand*(.73*g((a-34)/11)+1.46*g((a-43)/6)*g((y-1637)/4)+.32*g((a-43)/5)*g((y-1631)/4)-.24*g((a-20)/4)-.54*g((a-46)/4)-.62*g((a-32)/9)*g((y-1639)/4)),
        z+(3.54*g((a-48)/9)-.62*g((a-44)/5))*rand];
    });
  }
  if(name==='ScleraMaterial'){
    p.getMaterial().setRoughnessFactor(.38).setExtras({...p.getMaterial().getExtras(),lichtfenster:true,breit:true});
    const pos=p.getAttribute('POSITION');
    const spitze=Array.from({length:pos.getCount()},(_,i)=>punkt(pos,i)).reduce((a,b)=>a[2]<b[2]?a:b);
    const cx=Math.sign(spitze[0])*32.75,cz=-46,mitte=Math.sign(cx)*31.86;
    const winkel=Math.atan2(mitte,1650)-Math.atan2(cx-spitze[0],cz-spitze[2]);
    for(const auge of root.listMeshes().flatMap(m=>m.listPrimitives())){
      if(!['ScleraMaterial','EyeMaterial'].includes(auge.getMaterial()?.getName()))continue;
      if(punkt(auge.getAttribute('POSITION'),0)[0]*cx<0)continue;
      const c=Math.cos(winkel),s=Math.sin(winkel);
      // Sanfte Wölbung im vorderen Abschnitt beider Augenschichten.
      verforme(auge,(x,y,z)=>{
        const linse=.94*g((x-cx)/5.9)*g((y-1634)/5.9)*w((-z-58)/5);
        return [mitte+c*(x-cx)+s*(z-cz),y+1.12,cz-s*(x-cx)+c*(z-cz)-linse];
      });
    }
  }
  if(!['Haar_Long','Scheitel','Unterhaar','Lose Locken','Schlaefen'].includes(name))continue;
  p.getMaterial().setExtras({...p.getMaterial().getExtras(),haarlicht:true});
  verforme(p,(x,y,z)=>{
    const a=Math.abs(x),seite=Math.sign(x);
    const krone=g((y-1692)/40)*w((18-z)/48);
    const scheitel=g((x+12)/45)*w((y-1675)/47)*g((z+31)/100);
    const ohr=w((a-52)/24)*g((y-1615)/39)*g((z-22)/31);
    const knoten=w((z-95)/47)*w((1665-y)/52);
    const schlaefe=w((a-47)/25)*g((y-1617)/56)*g((z+10)/27);
    return [x-8.8*scheitel+seite*(5*krone*w(a/56)-12*ohr),
      y+linie(x-8.8*scheitel)*krone*w((1727-y)/31)+krone*(10.3+3.4*g((x+19)/13)-2.4*Math.sin(x*.13))+12*ohr+6*schlaefe+3*knoten,
      z+6*krone+10*schlaefe+10*ohr-14*knoten];
  });
  // Nur geschlossene Dreiecksringe aus den Locken und dem Scheitel.
  // Die Mittellinie bleibt erhalten, die Oberfläche wird feiner.
  if(['Scheitel','Lose Locken','Schlaefen'].includes(name)){
    const pos=p.getAttribute('POSITION');
    for(let i=0;i<pos.getCount();i+=3){
      const ring=[0,1,2].map(j=>punkt(pos,i+j));
      const mitte=ring[0].map((_,k)=>(ring[0][k]+ring[1][k]+ring[2][k])/3);
      if(ring.some(v=>Math.hypot(...v.map((q,k)=>q-mitte[k]))>.65))continue;
      ring.forEach((v,j)=>setze(pos,i+j,v.map((q,k)=>mitte[k]+.68*(q-mitte[k]))));
    }
  }
  const col=p.getAttribute('COLOR_0');
  if(col)for(let i=0;i<col.getCount();i++){
    const [x,y,z]=punkt(p.getAttribute('POSITION'),i);
    const strich=g((x+20+.082*(y-1700))/3.05)*w((y-1696)/12)*w((1755-y)/23)*w((-z+10)/42);
    const hell=1.32+.25*Math.sin(.124*y+.108*z+.068*x);
    col.setElement(i,col.getElement(i,[]).map((v,k)=>k===3?v:v*hell+[.22,.15,.105][k]*strich));
  }
}

// Lichtverlauf aus beiden Ansichten abziehen, Pigment im UV-Raum verbinden.
// Iris, Lidspalt, Haar und Hintergrund sind vom Farbübertrag ausgenommen.
const kopfbild=sharp(blatt).extract({left:0,top:600,width:640,height:424}).removeAlpha();
const [fein,mittel,grund]=await Promise.all([.32,1.36,10].map(r=>kopfbild.clone().blur(r).raw().toBuffer()));
function probe(bild,u,v,k){
  const x=Math.floor(u),y=Math.floor(v),t=u-x,f=v-y,i=(y*640+x)*3+k;
  return (bild[i]*(1-t)+bild[i+3]*t)*(1-f)+(bild[i+1920]*(1-t)+bild[i+1923]*t)*f;
}
const groesse=3072,anzahl=groesse**2,farbe=Buffer.alloc(anzahl*3),rau=Buffer.alloc(anzahl*4),normal=Buffer.alloc(anzahl*3);
const lage=uv.map(([x,y])=>[x*groesse,y*groesse]);
const gesetzt=new Uint8Array(anzahl),hoehe=new Float32Array(anzahl);
farbe.fill(Buffer.from([176,123,98]));rau.fill(Buffer.from([255,156,0,110]));normal.fill(Buffer.from([128,128,255]));
const byte=t=>Math.max(0,Math.min(255,Math.round(t)));
zeichne(index,xyz,lage,groesse,groesse,(i,x,y,z)=>{
  const a=Math.abs(x),vorn=w((31-z)/43),auge=g((a-32)/16)*g((y-1634)/9);
  const lippe=g(x/20)*g((y-1563)/7.6),nase=g(x/12)*g((y-1602)/23);
  const wange=g((a-41)/23)*g((y-1606)/21);
  const ohr=w((a-66)/8)*w((z-3)/12);
  const innen=w((z+78)/10)*w((1579-y)/5)*w((y-1548)/6)*w((25-a)/7);
  const lid=w((18-Math.abs(a-32))/5)*w((9-Math.abs(y-1634))/4);
  const braue=w((y-1640)/7)*w((1656-y)/8)*w((a-8)/9)*w((61-a)/10);
  const spalt=w((3-Math.abs(y-1563))/2)*w((23-a)/6);
  const loch=w((5-Math.abs(y-1590))/3)*w((7-Math.abs(a-10))/3);
  const vonVorn=w((66-a)/37)*w((-z+12)/45);
  const u=177.2-x*1.17*(1+.11*g((y-1563)/11)*g(a/31)),v=145.3+(1634-y)*1.17;
  const us=519.6-z*1.045-4*ohr,vs=212-(y-1557)*1.045;
  const fr=vonVorn*(1-w((y-1668)/16)*w((a-29)/13))*w((y-1519)/18)*w((1701-y)/19)*(1-lid)*(1-spalt)*(1-loch);
  const se=(1-vonVorn)*(1-w((y-1635)/20))*w((y-1527)/24)*w((1664-y)/20)*w((70-z)/27)*w((a-36)/22);
  // Die Öffnung folgt dem Flügel bis an die seitliche Unterkante.
  const nische=g((a-10.6)/4.8)*g((y-1593.6+.04*(z+94)**2)/1.96)*g((z+94)/7.4);
  const nasenrand=g((a-17.9+.08*(y-1594)**2)/1.7)*g((y-1594)/5.5)*w((-z-77)/8);
  const lidbogen=g((y-1639.8+.018*(a-32)**2)/1.65)*g((a-32)/17)*vorn;
  const bogenlinie=1648.4+1.9*g((a-36)/11)-2.5*g((a-14)/6)-.085*Math.max(0,a-42)**2;
  const haargrund=g((y-bogenlinie)/(2.65-.95*w((a-24)/22)))*w((a-10)/9)*w((53-a)/9)*vorn;
  const diffus=1-.18*haargrund-.47*lidbogen-.13*auge*vorn-.16*ohr-.67*innen-.26*spalt*vorn-.14*loch*vorn-.83*nische-.105*nasenrand-
    .178*w((1529+.41*(z+56)-y)/17)*w((35-z)/36);
  const rand=g((y-1629.1-.018*(a-32)**2)/1.28)*g((a-32)/15)*vorn;
  const mundwinkel=g((a-25)/11)*g((y-1569)/18);
  const weichzeichnung=.23*g((a-22)/7)*g((y-1607)/11)+.34*mundwinkel+.46*g((a-43)/6)*g((y-1593)/7)+.16*g((y-1668)/21)+.12*g((y-1621)/7)*g((a-32)/16);
  const hals=w((1533-y)/18)*w((y-1405)/32)*w((48-z)/56);
  const strang=g((a-26-.435*(y-1450))/7);
  // Unregelmäßige, zum Scheitel hin lichte Wurzeln statt einer dunklen Kante.
  const versatz=y-bogen(x),scheitellinie=x+19+.13*versatz;
  const seite=Math.tanh(scheitellinie*.29);
  const zug=x-.55*seite*versatz;
  const bueschel=.56*Math.sin(.63*zug+.33*Math.sin(x))+.4*Math.sin(2.51*zug);
  const wurzelbereich=w((a-54)/16)*w((y-1640+.48*z)/19)*w((y-1635)/20)*w((70-z)/22);
  const saum=w((versatz+10+1.1*bueschel)/22)*w((74-a)/10)*vorn*(1-.58*g(scheitellinie/3.5));
  const unterlid=g((y-1621-.014*(a-32)**2)/2.2)*g((a-32)/13)*vorn;
  const kehle=hals*w((62-a)/11);
  const falten=hals*(g((y-1494-.004*a*a-.4*Math.sin(.31*x))/1.2)+.7*g((y-1474-.006*a*a)/1.4));
  const furche=hautrelief(x,y,z);
  // Kinn und Kragen werfen selbst Schatten. Nur die feinen Hautfalten
  // bleiben neben der örtlichen Pigmentierung im Atlas erhalten.
  const halsmitte=g((y-1489)/18);
  const poren=fr*(1-.76*auge-.65*lippe)+.94*kehle+.65*se;
  const hautzone=wange+.6*nase+.25*g((y-1668)/13);
  const korn=(zufall()+zufall()-1)*11;
  // Gemeinsame Mikrotopografie in Farbe, Rauheit und Normalen.
  const relief=fr?probe(fein,u,v,1)-probe(mittel,u,v,1):0;
  const fleck=poren*(1+.46*hautzone)*Math.min(1,Math.max(-1,relief/16));
  for(let k=0;k<3;k++){
    let pigment=[152,109,88][k]+korn;
    if(fr){
      const wert=probe(fein,u,v,k),basis=probe(grund,u,v,k);
      pigment+=fr*((wert-basis)*(.87-.1*braue-.08*wange-weichzeichnung)+(basis-[155,111,91][k])*.24);
    }
    if(kehle){
      const nx=178-x*.91,ny=277+(1521-y)*.94;
      pigment+=kehle*((probe(fein,nx,ny,k)-probe(grund,nx,ny,k))*1.55+[18,15,10][k]-[10,10,9][k]*halsmitte+4*g((y-1449)/10));
    }
    if(se){
      const wert=probe(fein,us,vs,k),basis=probe(grund,us,vs,k);
      pigment+=se*(wert-basis)*(.91+.03*ohr);
    }
    pigment+=fleck*(1-weichzeichnung)*[3.8,4.4,4.1][k]+vorn*([6,0,1][k]*g((y-1670)/24)-[3,8,7][k]*wange);
    // Schmale warme Zone entlang der Lidkante, kein scharfer dunkler Strich.
    pigment+=vorn*([9,-2,-2][k]*rand+[9,-5,-4][k]*g((a-20)/4)*g((y-1633)/3.5));
    pigment+=vorn*(8*g((y-1590)/5)*g(a/15)-12*g((y-1591)/1.4)*g((a-9.5)/3.2)+7*mundwinkel+[-1,-10,-6][k]*lippe+[9,-5,-1][k]*nase+[7,1,1][k]*wange+[0,2,-1][k])-4*falten;
    farbe[3*i+k]=byte(pigment*diffus*(1-.068*furche-.41*saum-.38*wurzelbereich-.045*unterlid-.109*rand-.056*hals*strang));
  }
  rau[4*i+1]=byte(162+korn-13*fleck-23*nase-18*lippe-12*auge-13*wange+11*hals);
  rau[4*i+3]=byte(87+19*nase+12*lippe+16*wange);
  normal[3*i]=byte(128+(zufall()-.5)*24);
  normal[3*i+1]=byte(128+(zufall()-.5)*24);
  hoehe[i]=poren*korn*.58+fleck*5.2;
  gesetzt[i]=1;
},1400,150);
// Höhen in Millimetern aus der dichten Skulptur in den UV-Atlas backen.
// Das Animationsnetz übernimmt keine zusätzlichen Punkte.
if(transfer){
  const daten=await readFile(join(dirname(netz),transfer.datei));
  const start=transfer.punkte*12;
  if(daten.length!==start+index.length*16*4)throw Error('Relief und Netz passen nicht zusammen');
  const werte=new Float32Array(daten.buffer,daten.byteOffset,transfer.punkte*3);
  const dreiecke=new Uint32Array(daten.buffer,daten.byteOffset+start,index.length*16);
  const senkrecht=Array.from({length:transfer.punkte},(_,i)=>
    [werte[3*i]*groesse,werte[3*i+1]*groesse,werte[3*i+2]]);
  zeichne(dreiecke,senkrecht,senkrecht,groesse,groesse,(i,u,v,h)=>{
    hoehe[i]+=46*Math.max(-.55,Math.min(.55,h));
  },0,Infinity);
}
// Zentraldifferenzen im lokalen UV-System. An Nähten keine Werte
// von der leeren Atlasfläche heranziehen.
for(let i=groesse;i<anzahl-groesse;i++){
  if(!gesetzt[i]||!gesetzt[i-1]||!gesetzt[i+1]||!gesetzt[i-groesse]||!gesetzt[i+groesse])continue;
  normal[3*i]=byte(normal[3*i]+2.7*(hoehe[i-1]-hoehe[i+1]));
  normal[3*i+1]=byte(normal[3*i+1]+2.7*(hoehe[i+groesse]-hoehe[i-groesse]));
}
// Inselränder gegen helle Mip-Nähte polstern.
for(let r=1;r<=6;r++)for(let i=groesse;i<anzahl-groesse;i++){
  if(gesetzt[i])continue;
  for(const j of [i-1,i+1,i-groesse,i+groesse])if(gesetzt[j]===r){
    gesetzt[i]=r+1;
    for(let k=0;k<3;k++)farbe[3*i+k]=farbe[3*j+k];
    break;
  }
}
async function textur(name,bytes,channels){
  const bild=await sharp(bytes,{raw:{width:groesse,height:groesse,channels}}).png().toBuffer();
  return figur.createTexture(name).setImage(bild).setMimeType('image/png');
}
const karte=await textur('Glanz und Rauheit',rau,4);
haut.setBaseColorTexture(await textur('Pigment',farbe,3)).setMetallicRoughnessTexture(karte)
  .setNormalTexture(await textur('Hautrelief',normal,3))
  .setExtension('KHR_materials_specular',spiegelung.createSpecular().setSpecularTexture(karte));
// Ansätze auf der neuen Kopfoberfläche befestigen.
const tiefe=new Float32Array(1280*960);
zeichne(index,xyz,xyz.map(([x,y])=>[(80+x)*8,(y-1610)*8]),1280,960,(i,x,y,z)=>{tiefe[i]=Math.min(tiefe[i],z);});
const fasern=primitive('Ansatz und Brauen'),haare=fasern.getAttribute('POSITION');
// Haarbreiten unter einem Schattenpixel flimmern. Der dichte Brauenansatz
// und der obere Lidrand sind bereits als weiche Abschattung im Atlas enthalten.
fasern.getMaterial().setExtras({feinhaar:true});
const faserton=fasern.getAttribute('COLOR_0');
const oberflaeche=(x,y)=>tiefe[Math.floor((y-1610)*8)*1280+Math.floor((x+80)*8)];
// Am seitlichen Umriss wird eine Abtastung von vorn mehrdeutig.
// Die Wurzeln dort stetig über die Schläfe und um die Kopfseite führen.
// Beide Kanten eines Haarbands müssen derselben Fläche folgen.
function ansatztiefe(x,y){
  const a=Math.abs(x),h=y-1700;
  const uebergang=Math.max(w((a-34)/16),w((y-1706)/13));
  const seite=-66+.79*h+.009*h*h+.0077*a*a+.020*Math.max(0,a-34)**2+.006*a*h;
  if(uebergang===1)return seite;
  const z=oberflaeche(x,y);
  return z<0?z+(seite-z)*uebergang:seite;
}
// Haarbänder an ihrem eigenen Ansatz ausrichten. Eine Probe im offenen
// Auge würde erst die Hinterwand der Augenhöhle treffen.
const ende=new Set(fasern.getIndices().getArray().filter((_,i)=>i%6===0));
for(let start=0;start<haare.getCount();){
  let nach=start+2;
  while(ende.has(nach-2))nach+=2;
  const [x0,y0,z0]=punkt(haare,start);
  const wimper=nach-start===8&&y0<1642;
  const px0=Math.sign(x0)*Math.min(46,Math.max(20,Math.abs(x0)));
  let saum=1643;
  if(wimper)while(saum>1633&&oberflaeche(px0,saum-.125)<-50+3.54*g((Math.abs(px0)-48)/9))saum-=.125;
  for(let i=start;i<nach;i++){
    const [x,y,z]=punkt(haare,i);
    if(wimper){
      const f=Math.floor((i-start)/2)/3;
      setze(haare,i,[px0+x-x0,saum+.04+(y-y0)*.47,
        oberflaeche(px0,saum+.3)-.19+(z-z0)*.67-.24*Math.sin(f*Math.PI)]);
    }else if(y0<1660){
      const a=Math.abs(x);
      const [r,g,b]=faserton.getElement(i,[]);
      faserton.setElement(i,[r*1.32+.045,g*1.38+.039,b*1.39+.03]);
      const py=y+.52+3.68*w((a-29)/14);
      const tiefe=oberflaeche(x,py);
      const f=Math.floor((i-start)/2)/5;
      if(tiefe<0)setze(haare,i,[x,py,tiefe-.14-.21*Math.sin(f*Math.PI)-.09*f]);
    }else{
      const delta=y-(1695-.0052*x*x-.021*Math.max(0,Math.abs(x)-35)**2);
      const u=w((delta+4)/21),seite=Math.tanh((x+19)*.36);
      const streuung=Math.sin(start*1.717)*Math.cos(start*.813)+.51*Math.sin(start*.171);
      const uebergang=g(x/30);
      const px=x+seite*(2.6+10*u)*u+1.25*streuung*(1-u);
      const py=bogen(x)+delta*.8+1.9*streuung-3.1*uebergang;
      const wurzel=w((delta+4)/13);
      const t=ansatztiefe(px,py);
      const licht=.18*g((px+20)/3.3)+(.17+.072*streuung)*(1-wurzel);
      const [r,g0,b]=faserton.getElement(i,[]);
      faserton.setElement(i,[r+licht,g0+.63*licht,b+.4*licht]);
      const wurzelbogen=uebergang*w((delta+3)/8)*g((py-1704)/11);
      setze(haare,i,[px,py,t+.24-2.1*u-12*u*u-7.9*wurzelbogen]);
    }
  }
  // Quer zum Band messen, nicht entlang der teils langen Strähne.
  if(y0>=1660)for(let i=start;i<nach;i+=2){
    const [x,y,z]=punkt(haare,i),[u,v,t]=punkt(haare,i+1);
    const breite=Math.hypot(x-u,y-v,z-t);
    if(!Number.isFinite(breite)||breite>1)throw Error('Haaransatz über 1 mm breit an Punkt '+i);
  }
  start=nach;
}
// Seitlich gescheiteltes Deckhaar mit gemeinsamem Verlauf je Strähne.
// Die kurzen Locken vor dem Ohr bleiben in der Silhouette dreidimensional.
function deckhaar(){
  const punkte=[],normalen=[],ton=[],kanten=[],feinfasern=[];
  const pfade=[
    [[-17,1707,-57],[-7,1718,-59],[23,1716,-59],[47,1704,-58],[65,1686,-40],[81,1669,-11],[83,1660,24],[68,1642,60]],
    [[-22,1709,-57],[-32,1717,-59],[-52,1701,-57],[-64,1681,-47],[-78,1662,-19],[-79,1651,7],[-70,1646,35]],
    [[-17,1714,-48],[3,1727,-48],[27,1726,-49],[56,1711,-48],[79,1682,-28],[87,1663,5],[74,1657,52]],
    [[59,1693,-36],[73,1671,-42],[74,1658,-36],[81,1637,-21],[79,1618,-14],[85,1602,2],[77,1586,8],[66,1560,3]],
    [[-50,1684,-42],[-69,1675,-38],[-76,1650,-24],[-83,1631,-18],[-79,1610,-15],[-85,1592,0],[-78,1576,8]],
    [[52,1698,-34],[76,1685,-24],[89,1658,-11],[91,1632,4],[101,1612,17],[95,1584,22],[85,1564,17],[89,1539,9]],
    [[-50,1687,-29],[-83,1674,-22],[-92,1649,-17],[-89,1627,5],[-99,1602,22],[-90,1580,14],[-91,1556,16]]
  ];
  // Die an der Stirn aufliegenden Locken teilen sich am Scheitel.
  pfade.push(
    [[-17,1708,-57],[-8,1716,-65],[8,1715,-68],[23,1709,-67],[46,1704,-61],[54,1677,-57],[69,1660,-39],[73,1649,-25]],
    [[-23,1708,-57],[-34,1714,-64],[-48,1699,-60],[-59,1682,-56],[-68,1674,-48],[-72,1658,-35]],
    [[49,1699,-50],[64,1688,-53],[66,1668,-49],[77,1648,-32],[76,1620,-22],[87,1598,-14],[83,1578,-4],[90,1558,0]],
    [[-53,1684,-42],[-68,1668,-43],[-74,1645,-33],[-88,1621,-24],[-86,1602,-12],[-91,1584,-3],[-81,1559,-7]]);
  // Einzelne Strähnen folgen flachen Bögen über den Schläfen.
  pfade.push(
    [[-22,1712,-51],[-30,1710,-62],[-44,1698,-63],[-51,1682,-62],[-61,1672,-53],[-69,1667,-37]],
    [[-16,1712,-51],[-2,1715,-65],[16,1711,-66],[31,1702,-65],[46,1696,-64],[54,1676,-55],[57,1667,-51]],
    [[18,1711,-59],[31,1705,-62],[46,1697,-59],[50,1681,-61],[56,1664,-55],[65,1656,-39]],
    [[-42,1698,-53],[-56,1685,-56],[-59,1663,-52],[-68,1658,-44],[-76,1646,-32]]);
  // Vom Stirnansatz über die Schläfe bis hinter die Ohrmuschel.
  // Unten schmalere, auslaufende Locken. Beide Seiten teilen den Verlauf,
  // variieren aber in Wellenlänge und in der Höhe des Ansatzes.
  const schlaefen=[
    [3.8,[[4,1711,-55],[15,1717,-68],[30,1712,-70],[43,1704,-66],[49,1692,-65],[53,1681,-61],[61,1668,-53],[68,1662,-44]]],
    [2.9,[[8,1716,-48],[18,1718,-64],[35,1710,-67],[47,1698,-65],[51,1683,-64],[59,1669,-56],[68,1658,-44]]],
    [5.4,[[19,1712,-48],[33,1716,-61],[47,1706,-63],[56,1698,-55],[66,1693,-44],[70,1682,-30],[78,1672,-12],[80,1669,17],[72,1660,42]]],
    [5.1,[[32,1715,-43],[43,1710,-57],[54,1704,-58],[65,1695,-48],[71,1687,-37],[74,1675,-18],[82,1664,4],[77,1648,26]]],
    [5.4,[[10,1713,-52],[24,1718,-63],[47,1709,-63],[59,1693,-52],[71,1681,-33],[76,1674,-8],[82,1670,15],[84,1661,55],[72,1641,84]]],
    [6.8,[[37,1705,-40],[52,1704,-55],[62,1687,-50],[71,1671,-35],[75,1662,-13],[81,1663,9],[83,1665,35],[83,1657,56],[68,1630,90]]],
    [4.5,[[38,1702,-52],[54,1694,-58],[65,1677,-47],[72,1665,-28],[76,1652,-9],[83,1652,22],[85,1653,46],[70,1646,70]]],
    [6,[[29,1714,-51],[41,1708,-62],[53,1692,-55],[62,1679,-47],[70,1661,-31],[78,1656,-6],[82,1654,22],[82,1657,50],[78,1649,75],[56,1621,99]]],
    [6,[[41,1707,-45],[56,1694,-55],[66,1678,-42],[70,1654,-31],[76,1647,-11],[81,1644,8],[83,1649,28],[83,1653,52],[77,1642,78],[53,1611,105]]],
    [5,[[48,1691,-41],[63,1670,-43],[68,1648,-28],[75,1639,-12],[80,1637,1],[83,1641,15],[86,1648,30],[85,1650,56],[81,1635,74],[64,1616,89]]],
    [4,[[59,1677,-25],[72,1647,-15],[75,1633,-6],[81,1633,4],[84,1638,12],[88,1643,23],[88,1648,40],[84,1646,58],[71,1632,72]]],
    [3.4,[[63,1662,-26],[70,1641,-16],[71,1626,-8],[74,1618,0],[79,1614,7],[82,1625,10],[82,1634,16],[83,1640,34]]],
    [2.4,[[64,1663,-26],[70,1641,-24],[73,1629,-19],[74,1613,-12],[76,1603,4],[78,1585,11],[73,1576,8],[67,1562,4]]],
    [1.65,[[74,1651,-10],[82,1633,-10],[88,1617,0],[89,1603,4],[84,1587,12],[75,1572,5],[74,1558,1],[78,1545,8]]],
    [1.45,[[68,1670,-28],[81,1654,-27],[88,1633,-10],[97,1617,1],[99,1604,13],[94,1582,20],[88,1565,14],[89,1550,17]]]
  ];
  // Hinter dem Ohr schließen flache Bögen die Lücke bis zum Nacken.
  const nacken=[
    [6,[[75,1662,29],[85,1650,54],[81,1637,66],[76,1622,74],[68,1609,82],[64,1596,93],[50,1585,107],[28,1584,117]]],
    [5.5,[[74,1650,46],[81,1644,59],[78,1630,64],[74,1611,63],[67,1593,67],[60,1576,82],[52,1570,98],[38,1576,115]]],
    [5,[[71,1645,57],[77,1636,60],[76,1617,60],[68,1593,56],[62,1578,62],[54,1564,75],[41,1561,88],[30,1565,114]]],
    [4,[[71,1625,56],[70,1608,51],[65,1590,50],[60,1579,57],[55,1563,61],[46,1551,80],[32,1549,92],[16,1558,113]]],
    [3,[[58,1582,55],[51,1566,60],[49,1551,68],[39,1540,81],[29,1544,96],[19,1550,113]]],
    [1.35,[[55,1589,58],[53,1571,62],[50,1554,67],[45,1540,77],[47,1528,76],[40,1516,74],[42,1504,68]]],
    [1.1,[[65,1599,61],[68,1580,67],[60,1567,72],[60,1556,82],[51,1531,91],[39,1527,102],[30,1517,96]]],
    [1.3,[[64,1605,71],[54,1580,76],[44,1557,91],[35,1548,107],[32,1531,107],[22,1522,99],[22,1514,106]]],
    [1.4,[[72,1631,-4],[78,1611,5],[81,1592,17],[72,1575,9],[68,1553,2],[60,1533,7],[59,1520,1],[57,1502,-1]]],
    [1.2,[[70,1661,-23],[81,1647,-26],[93,1629,-19],[91,1612,-10],[101,1594,1],[96,1577,9],[94,1569,8]]],
    [2.4,[[69,1660,-22],[77,1642,-18],[82,1625,-8],[82,1610,1],[78,1592,9],[73,1576,19],[70,1566,13]]]
  ];
  schlaefen.push(...nacken,
    [3.2,[[15,1705,-42],[19,1708,-62],[24,1711,-69],[32,1718,-62],[40,1720,-49],[58,1711,-29],[71,1696,-8]]],
    [3.8,[[15,1709,-42],[24,1714,-66],[31,1722,-59],[44,1725,-43],[59,1712,-26],[71,1695,0],[71,1672,27]]],
    [6.8,[[42,1616,103],[57,1617,116],[63,1604,124],[61,1592,132],[55,1585,143],[39,1572,163],[24,1551,146]]],
    [5.4,[[39,1566,107],[55,1578,113],[62,1591,120],[58,1605,130],[41,1614,139],[22,1610,142]]],
    [2.4,[[42,1574,68],[48,1553,76],[40,1540,91],[24,1539,106],[21,1547,115],[31,1567,114]]],
    [1.35,[[70,1609,7],[78,1591,18],[79,1581,18],[68,1566,9],[64,1544,10],[59,1526,3],[53,1510,7]]],
    [6,[[48,1609,104],[50,1618,123],[57,1604,137],[57,1586,131],[54,1576,117],[46,1564,119],[28,1555,138],[9,1551,148]]],
    [6,[[43,1567,103],[52,1572,125],[54,1584,139],[56,1596,151],[41,1604,159],[19,1607,150],[5,1617,116]]],
    [5.1,[[21,1610,108],[47,1599,109],[59,1589,116],[63,1580,125],[58,1565,135],[34,1562,146],[11,1570,149]]],
    [4.6,[[53,1627,72],[60,1604,76],[58,1587,88],[54,1572,89],[48,1558,94],[37,1550,100],[15,1562,104]]],
    [3.8,[[67,1608,70],[63,1593,74],[59,1573,77],[47,1555,85],[34,1546,86],[23,1549,103]]],
    [2.4,[[61,1617,70],[59,1592,69],[55,1575,73],[52,1557,77],[42,1544,79],[32,1543,92]]],
    [4.5,[[12,1714,-51],[20,1721,-65],[32,1716,-69],[40,1707,-67],[49,1699,-63],[56,1685,-56],[65,1676,-45]]]);
  // Die unteren Strähnen greifen unter den Knoten, die oberen drehen
  // sich versetzt um sein Zentrum. Kleine lose Enden brechen die Kontur.
  for(let i=0;i<8;i++){
    const pfad=[];
    for(let j=0;j<=12;j++){
      const t=j/12, winkel=2.7+.78*i+4.6*t;
      const r=(.55+.45*Math.sin(Math.PI*t))*(1+.16*Math.sin(winkel*3+.78*i));
      pfad.push([19+(34-2.1*i)*Math.sin(Math.PI*t)+4*Math.cos(2*winkel),
        1587+34*r*Math.sin(winkel)+4.8*Math.sin(i),
        133+36*r*Math.cos(winkel)+.72*i]);
    }
    schlaefen.push([i<5?5.8:3.3,pfad]);
  }
  schlaefen.push(
    [4.1,[[43,1624,104],[57,1604,110],[62,1580,114],[49,1558,122],[27,1545,136],[5,1547,142]]],
    [1.2,[[41,1611,117],[46,1621,151],[34,1609,170],[21,1588,177],[17,1565,172],[11,1553,159]]],
    [1.1,[[42,1603,105],[45,1574,112],[41,1556,120],[27,1544,142],[9,1547,164],[9,1560,169]]]);
  // Die vordere Locke biegt sich weich von der Stirn zur Schläfe.
  schlaefen.push(
    [2.4,[[12,1710,-55],[21,1715,-68],[32,1709,-73],[39,1701,-73],[41,1691,-70],[43,1680,-66],[51,1670,-56],[63,1665,-41]]],
    [1.5,[[18,1711,-55],[29,1713,-68],[36,1706,-72],[39,1697,-72],[38,1687,-70],[45,1677,-67],[56,1669,-52]]],
    [1.8,[[32,1707,-51],[42,1705,-68],[45,1695,-69],[47,1681,-65],[55,1672,-52],[65,1666,-46],[69,1650,-38]]],
    [1.3,[[71,1654,-31],[78,1630,-26],[75,1612,-19],[78,1601,0],[84,1590,10],[82,1574,7],[79,1558,0],[81,1544,3]]]);
  // Überschlag von der Ohrmuschel über die Wange und lose Schlaufen am Dutt.
  schlaefen.push(
    [2.7,[[50,1693,-52],[59,1681,-54],[65,1666,-46],[68,1658,-32],[70,1645,-28],[71,1632,-29],[73,1620,-18],[75,1612,3],[82,1600,12],[82,1586,8]]],
    [1.05,[[61,1672,-43],[68,1653,-26],[73,1636,-28],[71,1619,-21],[79,1608,1],[84,1597,11],[83,1582,11],[75,1562,1],[74,1543,1],[75,1531,7]]],
    [4.1,[[35,1610,108],[47,1620,132],[44,1617,158],[43,1599,167],[44,1578,161],[46,1565,147],[47,1563,125],[39,1573,110]]],
    [4.7,[[35,1608,112],[55,1612,133],[53,1602,154],[57,1584,154],[48,1566,133],[43,1560,120],[33,1566,112]]],
    [2.3,[[21,1613,124],[33,1620,150],[28,1615,165],[24,1598,175],[29,1574,170],[21,1561,156],[16,1557,144]]]);
  // Längere, zusammenhängende Leitsträhnen über den feinen Fasern.
  const leitbeginn=schlaefen.length;
  schlaefen.push(
    [3.1,[[8,1716,-48],[20,1718,-64],[33,1711,-72],[40,1699,-71],[39,1686,-71],[45,1677,-67],[59,1668,-49],[67,1656,-39]]],
    [3.5,[[24,1714,-51],[37,1717,-63],[43,1708,-69],[46,1690,-67],[52,1676,-59],[66,1663,-40],[72,1647,-30],[69,1627,-28],[71,1619,-21]]],
    [3.6,[[56,1685,-41],[65,1662,-44],[70,1646,-32],[70,1632,-33],[73,1620,-22],[77,1611,-5],[83,1602,9],[84,1590,12],[80,1577,7],[78,1565,2],[77,1556,2]]],
    [2.4,[[71,1641,-18],[75,1620,-13],[76,1606,5],[79,1596,11],[76,1581,10],[74,1561,0],[73,1546,1],[70,1532,7],[67,1524,5]]],
    [4.6,[[12,1714,-41],[40,1720,-51],[67,1706,-34],[86,1690,-8],[90,1678,14],[88,1675,37],[79,1660,75],[66,1636,97],[46,1611,105]]],
    [4.5,[[35,1606,116],[57,1608,140],[51,1592,162],[44,1576,164],[45,1561,142],[38,1558,117],[27,1568,108]]]);
  const seitenbeginn=pfade.length;
  for(const seite of [1,-1])for(const [nr,[,punkte]] of schlaefen.entries()){
    pfade.push(punkte.map(([x,y,z],i)=>[
      seite*(x+1.6*Math.sin(i+nr+seite)),y+seite*1.6*Math.cos(.8*i+nr),z+2*seite*Math.sin(.82*i+nr)
    ]));
  }
  for(const [nr,pfad] of pfade.entries()){
    const kurve=new CatmullRomCurve3(pfad.map(p=>new Vector3(...p)));
    const breite=nr>=seitenbeginn?schlaefen[(nr-seitenbeginn)%schlaefen.length][0]:0;
    const leitstrang=nr>=seitenbeginn&&(nr-seitenbeginn)%schlaefen.length>=leitbeginn;
    const anzahl=leitstrang?32:breite?Math.round(9+3.4*breite):nr<3?65:nr<5?16:nr<7?12:nr<9?40:nr<11?18:11;
    for(let i=0;i<anzahl;i++){
      const start=punkte.length/3,phase=zufall()*Math.PI*2;
      const hell=(.022+.086*zufall()**2)*(nr<3?1:.75);
      const kraft=.032+.048*zufall(), versatz=new Vector3(zufall()-.5,zufall()-.5,zufall()-.5);
      const laenge=nr<3?1:leitstrang ? .89+.11*zufall():.73+.27*zufall();
      const kern=breite&&i<anzahl*(leitstrang ? .72 : .46);
      const dreiecke=breite&&!kern?feinfasern:kanten;
      const staerke=breite?(kern ? .055*breite+.03 : .021+kraft):kraft;
      for(let j=0;j<=32;j++){
        const f=j/32,t=f*laenge, p=kurve.getPoint(t),r=staerke*(1-.95*f**3)*(1+(kern ? .26 : 0)*w((p.z-85)/38));
        if(breite){
          const welle=Math.sin(Math.PI*f)*(leitstrang ? .24 : .94);
          const geflochten=w((p.z-92)/30);
          p.addScaledVector(versatz,breite*(leitstrang?1.13:kern?1.28:2.26)*(.6+.65*welle)*(1-.29*geflochten));
          p.x+=welle*(kern ? .65 : 1.75)*Math.sin(t*16+phase);
          p.y+=welle*Math.sin(t*18+phase);
          // Feine Außenfasern lösen sich aus der Wicklung, beide Enden bleiben im Haar.
          if(!kern){
            const frei=welle*(.52+1.05*geflochten);
            p.z+=frei*(1.9*Math.sin(9*t+phase)+2.2*versatz.z);
            p.y+=frei*1.6*Math.cos(8*t+phase);
          }
        }else{
          p.addScaledVector(versatz,3+Math.sin(Math.PI*f)*(nr<3?9:5));
          p.y+=1.4*Math.sin(t*13+phase);
          if(nr<3)p.z+=6*w((p.y-1708)/13)*w((-p.z-37)/15);
          p.x+=2.5*Math.sin(t*18+phase);
        }
        // Am Scheitel müssen die Faserenden in die Kopfhaut eintauchen.
        // Der helle Wurzelbereich läuft mit der gebogenen Strähne aus.
        const ansatz=(nr<3||nr===7||nr===8)?1-w(t/.19):0;
        if(ansatz){
          p.z+=ansatz*(8+3*versatz.z);
          p.y+=ansatz*(3+versatz.y);
        }
        const richtung=kurve.getTangent(t);
        const querrichtung=richtung.clone().cross(new Vector3(0,0,1)).normalize();
        const tiefe=querrichtung.clone().cross(richtung);
        for(let l=0;l<3;l++){
          const b=2*l*Math.PI/3+phase;
          const norm=querrichtung.clone().multiplyScalar(Math.cos(b)).addScaledVector(tiefe,Math.sin(b));
          punkte.push(...p.clone().addScaledVector(norm,r).multiplyScalar(.001).toArray());
          normalen.push(...norm.toArray());
          const hinterkopf=w((p.z-52)/43);
          const farbwert=hell*(leitstrang ? .85+.32*Math.sin(6*t) : 1)*(breite ? (kern?2.25:2.96) : 1)*(1+.21*hinterkopf)+ansatz*.115;
          ton.push(farbwert,farbwert*.62,farbwert*.405);
          const k=start+j*3+l,h=start+j*3+(l+1)%3;
          if(j)dreiecke.push(k-3,h-3,k,k,h-3,h);
        }
      }
    }
  }
  // Zu feine Einzelfasern würden beim Schattenwurf die gesamte
  // Schläfe abdunkeln. Nur die dichten Bündel werfen eigene Schatten.
  const material=primitive('Lose Locken').getMaterial();
  const lose=material.clone().setExtras({feinhaar:true,haarlicht:true});
  const position=at('VEC3',punkte),richtung=at('VEC3',normalen),farben=at('VEC3',ton);
  for(const [name,mat,indices] of [['Deckhaar',material,kanten],['Seitenhaare',lose,feinfasern]]){
    const p=figur.createPrimitive().setMaterial(mat).setAttribute('POSITION',position)
      .setAttribute('NORMAL',richtung).setAttribute('COLOR_0',farben).setIndices(at('SCALAR',indices));
    root.listScenes()[0].addChild(figur.createNode(name).setMesh(figur.createMesh().addPrimitive(p)));
  }
}
deckhaar();

// Das Volumen über dem Scheitel abflachen und den vorderen Bogen
// zum Haaransatz führen. Auch die neuen Fasern folgen derselben Hülle.
const verarbeitet=new Set();
for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()){
  if(!['Haar_Long','Scheitel','Unterhaar','Lose Locken','Schlaefen'].includes(p.getMaterial()?.getName()))continue;
  const position=p.getAttribute('POSITION');
  if(verarbeitet.has(position))continue;
  verarbeitet.add(position);
  verforme(p,(x,y,z)=>{
    const oben=w((y-1690)/55),stirn=w((y-1680)/24)*w((-z-30)/30);
    const rueckseite=w((z-92)/30)*w((1652-y)/47);
    const knoten=rueckseite*(p.getMaterial().getName()==='Haar_Long'?1:0);
    // Das Stirnhaar steht an der Wurzel vor und legt sich über die Schläfe.
    const ansatz=(21*g((y-1731)/20)+8.3*g((y-1707)/12))*g(x/54)*w((-z-15)/29);
    const wicklung=w((z-90)/35)*w((1654-y)/42);
    const nacken=w((z-56)/30)*w((1548-y)/30);
    const ueberhang=g((y-1712)/9)*w((-z-36)/27);
    const rahmen=g((y-1700)/7)*w((-z-45)/17)*g((Math.abs(x)-38)/18);
    const stirnbogen=g((y-1715)/11)*w((-z-41)/19)*g(x/54);
    const wurzel=g((y-1703)/9)*w((-z-46)/20)*g(x/48);
    const wirbel=wicklung*(1.9*Math.sin(.124*y+.05*z)+1.3*Math.sin(.15*x+.12*z));
    return [x*(1-.045*oben-.19*knoten),y-7.5*oben-2.2*stirn+(1583-y)*.16*knoten+1.25*stirnbogen+4.1*wicklung+wirbel,
      z-7*nacken+6.6*stirn-ansatz+2.6*ueberhang-3.7*rahmen-4.9*wurzel+(128-z)*.25*knoten-wicklung*(2+.19*(z-121))];
  });
}

await figur.transform(prune());
await writeFile(ziel,await io.writeBinary(figur),{flag:'wx'});
