// G-150. Eigenständiges Gesichtsrig der Brachgängerin auf Basis der Blickstudie.
// Maße in Millimetern. Jede Kurve steuert eine Bewegung, die Posen sind Mischungen.
import { hautrelief } from './hautrelief.mjs';
import { verforme } from './kopfnetz.mjs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Euler, Quaternion, SphereGeometry } from 'three';
import { writeFile } from 'node:fs/promises';

const [quelle,ziel] = process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const figur=await io.read(quelle), wurzel=figur.getRoot(), szene=wurzel.listScenes()[0];
const attr=(typ,werte)=>figur.createAccessor().setBuffer(wurzel.listBuffers()[0])
  .setType(typ).setArray(werte instanceof Uint32Array?werte:new Float32Array(werte));
const s=t=>Math.max(0,Math.min(1,t));
const weich=t=>s(t)**2*(3-2*s(t));
const g=t=>Math.exp(-t*t);
const mm=(a,i)=>a.getElement(i,[]).map(k=>k*1000);
const knoten=wurzel.listNodes().find(n=>n.getName()==='HeadMesh_HeadMaterial_0');
const basis=knoten?.getMesh().listPrimitives()[0];
const mpfb=basis?.getMaterial().getExtras().grundkopf==='mpfb';
// MPFB mit kurzem Hals oder mit erweitertem Ausschnitt bis zum Brustbein.
const neuerBlick=wurzel.listMaterials().some(m=>m.getExtras().breit);
const netze=mpfb?[18422,18936]:[10759];
if(!netze.includes(basis?.getAttribute('POSITION').getCount()) ||
   !wurzel.listNodes().some(n=>n.getName()==='Brauen, Wimpern und Ansatz') || wurzel.listAnimations().length)
  throw Error('Eingang muss die unbewegte Blickstudie sein.');

const zielkopf=!!knoten.getMesh().listPrimitives()[0].getMaterial().getExtras().zielabgleich;

// Ein zusammenhängender Zahn bleibt starr. Auch an den überlappenden Lippen
// entscheidet die Netzverbindung, welche Punkte zum Unterkiefer gehören.
function gruppen(p,punkte,wahl,regel) {
  const idx=p.getIndices().getArray(), nachbarn=punkte.map(()=>[]), rest=new Set();
  punkte.forEach((v,i)=>{if(wahl(...v))rest.add(i);});
  for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
    const a=idx[i+k], b=idx[i+(k+1)%3];nachbarn[a].push(b);nachbarn[b].push(a);
  }
  const aus=[];
  while(rest.size){
    const teil=[rest.values().next().value];rest.delete(teil[0]);
    for(const i of teil)for(const j of nachbarn[i])if(rest.delete(j))teil.push(j);
    const y=teil.reduce((sum,i)=>sum+punkte[i][1],0)/teil.length;
    for(const i of teil)aus[i]=regel(y);
  }
  return aus;
}

// Lokale Netzverfeinerung für Stirn- und Nasenfalten. Geteilte Kanten
// bekommen denselben Mittelpunkt auch an der Grenze des Bereichs.
function faltennetz(p){
  const daten=Object.fromEntries(p.listSemantics().map(k=>{
    const a=p.getAttribute(k);return [k,Array.from({length:a.getCount()},(_,i)=>a.getElement(i,[]))];
  }));
  let ids=Array.from(p.getIndices().getArray());
  for(let r=0;r<3;r++){
    const kanten=new Map(), neu=[];
    function mitte(a,b){
      const x=daten.POSITION[a], y=daten.POSITION[b];
      const hals=r===0&&mpfb&&x[1]+y[1]>2.84&&x[1]+y[1]<3.06&&x[2]+y[2]<.04&&Math.abs(x[0]+y[0])<.135;
      if(!hals&&(x[2]+y[2]>-.106||x[1]+y[1]<3.183||x[1]+y[1]>3.409||Math.abs(x[0]+y[0])>.116))return -1;
      if(Math.hypot(...x.map((v,k)=>v-y[k]))<.00225)return -1;
      const key=Math.min(a,b)*1000000+Math.max(a,b);
      if(!kanten.has(key)){
        kanten.set(key,daten.POSITION.length);
        for(const [name,liste] of Object.entries(daten)){
          let v=liste[a].map((q,k)=>(q+liste[b][k])*.5);
          if(name==='NORMAL')v=v.map(w=>w/Math.hypot(...v));
          liste.push(v);
        }
      }
      return kanten.get(key);
    }
    for(let i=0;i<ids.length;i+=3){
      const e=ids.slice(i,i+3),m=e.map((a,j)=>mitte(a,e[(j+1)%3]));
      const n=m.filter(x=>x>=0).length;
      if(!n){neu.push(...e);continue;}
      if(n===3){neu.push(e[0],m[0],m[2],m[0],e[1],m[1],m[2],m[1],e[2],...m);continue;}
      while(m[0]<0||(n===2&&m[1]<0)){e.push(e.shift());m.push(m.shift());}
      const [a,b,c]=e,[u,v]=m;
      if(n===1)neu.push(a,u,c,u,b,c);else neu.push(a,u,c,u,b,v,u,v,c);
    }
    ids=neu;
  }
  for(const [k,liste] of Object.entries(daten))p.getAttribute(k).setArray(new Float32Array(liste.flat()));
  p.getIndices().setArray(new Uint32Array(ids));
}
faltennetz(basis);
if(basis.getMaterial().getExtras().relief){
  verforme(basis,(x,y,z)=>[x,y,z+hautrelief(x,y,z)]);
}

const zunge=new SphereGeometry(1,28,18);
const zpos=zunge.getAttribute('position'), zn=zunge.getAttribute('normal');
for(let i=0;i<zpos.count;i++){
  const x=zpos.getX(i), y=zpos.getY(i), z=zpos.getZ(i);
  zpos.setXYZ(i,.017*x*(1+.14*z),1.557+.005*y-.0007*g(x/.2),-.048+.024*z);
  const a=[x/17,y/5,z/24];zn.setXYZ(i,...a.map(k=>k/Math.hypot(...a)));
}
const zteil=figur.createPrimitive().setAttribute('POSITION',attr('VEC3',zpos.array))
  .setAttribute('NORMAL',attr('VEC3',zn.array)).setIndices(attr('SCALAR',new Uint32Array(zunge.index.array)))
  .setMaterial(figur.createMaterial('Zunge').setBaseColorFactor([.19,.043,.039,1]).setMetallicFactor(0).setRoughnessFactor(.47));
szene.addChild(figur.createNode('Zunge').setMesh(figur.createMesh('Zunge').addPrimitive(zteil)));
const drehpunkt=figur.createNode('Kopfbewegung').setTranslation([0,1.505,.022]);
const traeger=figur.createNode('Halsansatz').setTranslation([0,-1.505,-.022]);
drehpunkt.addChild(traeger);szene.addChild(drehpunkt);
const gesteuert=[];
function zielForm(p,name,delta){
  const pos=p.getAttribute('POSITION'), norm=p.getAttribute('NORMAL');
  const dp=new Float32Array(pos.getCount()*3), dn=new Float32Array(dp.length);
  for(let i=0;i<pos.getCount();i++){
    const v=mm(pos,i), d=delta(v,i);
    if(!d)continue;
    for(let j=0;j<3;j++)dp[3*i+j]=d[j]/1000;
    // Inverse transponierte lokale Ableitung erster Ordnung.
    const n=norm.getElement(i,[]);
    const a=v.map((x,j)=>{
      const w=v.slice();w[j]+=.045;
      const e=delta(w,i)??d;
      return n[j]-((e[0]-d[0])*n[0]+(e[1]-d[1])*n[1]+(e[2]-d[2])*n[2])/.045;
    });
    // Beim Lidschluss spannt sich die Haut über den Augapfel. Die lineare
    // Ableitung allein zieht die Glanzkante der Lidfalte bis zur Wimper.
    if(zielkopf&&name.startsWith('Lidschluss')&&p.getMaterial().getName()==='HeadMaterial'){
      const [x,y]=v, dx=x-Math.sign(x)*(neuerBlick?31.86:32.75);
      const gewicht=.86*weich((14-Math.abs(dx))/8)*weich((y-1633)/4)*weich((1646-y)/4);
      const kugel=[dx/15,(y+d[1]-1634)/14,-1];
      for(let j=0;j<3;j++)a[j]=a[j]*(1-gewicht)+kugel[j]*gewicht;
    }
    const l=Math.hypot(...a)||1;
    for(let k=0;k<3;k++)dn[i*3+k]=a[k]/l-n[k];
  }
  const form=figur.createPrimitiveTarget(name).setAttribute('POSITION',attr('VEC3',dp))
    .setAttribute('NORMAL',attr('VEC3',dn));
  p.addTarget(form);
}
for(const n of wurzel.listNodes()){
  const m=n.getMesh();if(!m)continue;
  const p=m.listPrimitives()[0], name=p.getMaterial().getName();
  const haut=name==='HeadMaterial', haar=name==='Ansatz und Brauen', auge=/^(Eye|Sclera)Material/.test(name);
  const lid=name==='DripMaterial', zahn=name==='TeethMaterial', mund=name==='GumsMaterial', z=name==='Zunge';
  if(!(haut||haar||auge||lid||zahn||mund||z||/^(Haar_Long|Unterhaar|Lose Locken|Scheitel|Schlaefen)$/.test(name)))continue;
  n.getParentNode()?.removeChild(n);szene.removeChild(n);traeger.addChild(n);
  const pos=p.getAttribute('POSITION'), punkte=Array.from({length:pos.getCount()},(_,i)=>mm(pos,i));
  // Im Mund nimmt das Umgebungslicht mit der Tiefe ab.
  if(mund||zahn||z){
    const hell=punkte.flatMap(([x,y,t])=>{
      const helligkeit=(zahn?.59:mund?.31:.38)*(.16+.84*weich((-t-51)/30));
      return [helligkeit,helligkeit*.96,helligkeit*.91];
    });
    p.setAttribute('COLOR_0',attr('VEC3',hell));
  }
  const namen=[];
  function form(key,f){namen.push(key);zielForm(p,key,f);}
  if(haut&&mpfb&&pos.getCount()>0&&punkte.some(([,y])=>y<1400)){
    // Kleine Kopfwinkel der Mimik am Brustbein gegenläufig ausgleichen.
    // Erste Ordnung um den Drehpunkt, am Kiefer auf null ausblenden.
    for(const achse of ['neig','dreh','kipp']){
      form('Hals_'+achse,([x,y,t])=>{
        if(y>=1517)return null;
        const f=weich((1517-y)/45)*Math.PI/18;
        const dy=y-1505,dz=t-22;
        if(achse==='neig')return [0,f*dz,-f*dy];
        if(achse==='dreh')return [f*dz,0,-f*x];
        return [f*dy,-f*x,0];
      });
    }
  }
  if(haut||haar||lid){
    for(const [seite,zeichen] of [['L',-1],['R',1]]){
      const feld=(funktion)=>([x,y,t],i)=>{
        if(x*zeichen<0||t>-25||y<1602||y>1705)return;
        const a=Math.abs(x),maske=weich(a/8)*weich((-t-25)/24);
        return funktion(a,y,t,i).map(w=>w*maske);
      };
      // Die Wimpern folgen dem Oberlid bis an den Lidrand.
      const rand=(a,y)=>haar&&y<1641?1:weich((y-1632)/3.2);
      form('Lidschluss'+seite,feld((a,y,t)=>{
        const oben=rand(a,y);
        const mitte=neuerBlick?weich((a-16)/10)*weich((50-a)/8):weich((a-17)/10)*weich((49-a)/10);
        const deckel=mitte*(oben*weich((1646-y)/7)+(1-oben)*weich((y-1620)/8));
        const hub=neuerBlick?3.2-12.65*oben:mpfb?3.12-11.90*oben:zielkopf?2.36-10.95*oben:1.68-8.65*oben;
        const aussen=neuerBlick?g((a-44)/5):0;
        return [0,deckel*(hub+.61*aussen),-deckel*(.45+oben*.55+.65*aussen)];
      }));
      form('AugenWeit'+seite,feld((a,y)=>{
        const o=rand(a,y),f=g((a-32)/11)*g((y-1634)/8);
        return [0,f*(o*4.9-1.6),f*.42];
      }));
      if(!lid){
        form('BraueHoch'+seite,feld((a,y)=>{
          const f=g((a-30)/23)*g((y-1648)/12);
          const falte=g((a-22)/23)*g((y-1668)/10)*Math.sin((y+.0039*a*a)*1.12);
          return [.36*zeichen*f,7.3*f,-.72*f+.32*falte];
        }));
        form('BraueEng'+seite,feld((a,y)=>{
          const f=g((a-17)/18)*g((y-1647)/9);
          const runzel=g((y-1653)/8)*g((a-9)/6)*Math.sin((a-y*.16)*1.15);
          return [-2.7*zeichen*f,-3.9*f,-1.35*f+.45*runzel];
        }));
        form('Wange'+seite,feld((a,y)=>{
          const f=g((a-40)/16)*g((y-1618)/12);
          const k=g((a-34)/13)*g((y-1631)/6);
          const falte=g((a-48)/9)*g((y-1631)/7)*Math.sin((y-.21*a)*1.48);
          return [zeichen*f,4.7*f+1.6*k,-1.9*f+.22*falte];
        }));
      }
    }
  }
  if(haut){
    form('Nase',([x,y,t])=>{
      if(t>-42||y<1580||y>1648)return;
      const a=Math.abs(x), f=g((a-14)/9)*g((y-1597)/13), r=g(x/14)*g((y-1623)/11);
      return [Math.sign(x)*1.8*f,3.8*f+1.6*r,-1.7*f+.48*r*Math.sin(y*1.35+.027*x*x)];
    });
    for(const [seite,zeichen] of [['L',-1],['R',1]])for(const [art,heben] of [['Lachen',1],['Senken',-1]]){
      form(art+seite,([x,y,t])=>{
        if(x*zeichen<0||t>-40)return;
        const a=Math.abs(x), f=weich(a/18)*g((a-23)/13)*g((y-1564)/13)*weich((-t-40)/25);
        const w=weich(a/13)*g((a-30)/13)*g((y-1590)/17);
        return [zeichen*f*(heben>0?5.7:1.75),heben*(7.6*f+2.2*w),f*(heben>0?3.5:-.55)-1.4*w];
      });
    }
  }
  if(haut||mund||zahn||z){
    const breite=mpfb?22:17;
    const teil=haut?gruppen(p,punkte,(x,y,t)=>Math.abs(x)<breite&&y>1550&&y<1578&&t< -68,y=>+(y<1563)):
      zahn?gruppen(p,punkte,()=>true,y=>+(y<1566)):[];
    const unten=(i,x,y,t)=>{
      const weichanteil=weich((1567-y)/8);
      if(!haut)return teil[i]??(z?1:weich((1568-y)/10));
      const trennung=weich((breite-Math.abs(x))/(mpfb?8:7))*weich((1578-y)/5)*weich((y-1550)/5);
      return weichanteil+trennung*((teil[i]??weichanteil)-weichanteil);
    };
    form('Kiefer',([x,y,t],i)=>{
      if(y>1596)return;
      const anteil=unten(i,x,y,t);
      const f=haut?weich((-t+12)/72)*weich((y-1498)/35)*weich((1590-y)/25):1;
      return [0,-15.5*f*anteil,3.8*f*anteil];
    });
    if(haut){
      form('Oberlippe',([x,y,t],i)=>{
        const f=g(x/22)*g((y-1569)/10)*weich((-t-54)/20)*(1-unten(i,x,y,t));
        return [0,5.3*f,-.87*f];
      });
      form('Pressen',([x,y,t],i)=>{
        const f=g(x/21)*g((y-1564)/8)*weich((-t-60)/17);
        return [0,1.8*f*(unten(i,x,y,t)-.5),1.25*f];
      });
      form('Spitzen',([x,y,t])=>{
        const f=g(x/25)*g((y-1564)/12)*weich((-t-60)/15);
        return [-.39*x*f,0,-6*f];
      });
    }
    if(z)form('Zungenspitze',([x,y,t])=>[0,6*weich((-t-38)/34),-3.5*weich((-t-38)/34)]);
  }
  if(auge){
    const seite=Math.sign(punkte[0][0]), cx=seite*(neuerBlick?31.86:32.75), cy=neuerBlick?1635.12:1634, cz=-46;
    for(const [key,dx,dy] of [['BlickLinks',-1,0],['BlickRechts',1,0],['BlickHoch',0,1],['BlickRunter',0,-1]]){
      const winkel=(dx?.195:.106), c=Math.cos(winkel)-1, s=Math.sin(winkel);
      form(key,([x,y,t])=>dx?[c*(x-cx)-dx*s*(t-cz),0,c*(t-cz)+dx*s*(x-cx)]:
        [0,c*(y-cy)-dy*s*(t-cz),c*(t-cz)+dy*s*(y-cy)]);
    }
  }
  if(namen.length){
    m.setWeights(namen.map(()=>0)).setExtras({...m.getExtras(),targetNames:namen});
    gesteuert.push([n,namen]);
  }
}

// Sechs kurze Reaktionen. Anfang und Ende schließen zur ruhigen Haltung.
const fps=24, schritte=48, begriffe=['Wachsam','Misstrauen','Angst','Schmerz','Wut','Erleichterung'];
const posen=[
  {BraueHochL:.17,AugenWeit:.18,Pressen:.14,blick:-.41,hoch:.13,dreh:-2,neig:1},
  {BraueHochR:.80,BraueEngL:.63,LidschlussL:.15,WangeL:.32,SenkenL:.56,Pressen:.5,blick:.50,dreh:3,neig:-2,kipp:-4},
  {BraueHoch:.91,AugenWeit:.79,BraueEng:.30,Kiefer:.59,Senken:.43,Oberlippe:.23,Spitzen:.23,blick:-.2,hoch:.43,neig:3,dreh:-2},
  {BraueEng:.86,BraueHochL:.38,LidschlussL:1,LidschlussR:.83,Wange:.61,Nase:.89,SenkenL:.76,LachenR:.26,Kiefer:.26,Oberlippe:.79,kipp:5,neig:-5,dreh:3},
  {BraueEng:1,Wange:.36,Nase:.74,Senken:.5,Pressen:.24,Oberlippe:.65,Kiefer:.12,blick:-.27,hoch:.32,neig:-4,dreh:-3},
  {BraueHochL:.19,BraueHochR:.11,Wange:.46,LachenL:.72,LachenR:.59,Kiefer:.045,Oberlippe:.08,Zungenspitze:.31,blick:.13,hoch:-.21,neig:2,kipp:-2}
];
const wert=(pose,key)=>pose[key]??pose[key.replace(/[LR]$/,'')]??0;
const impuls=(t,start,ende)=>weich((t-start)/2)*weich((ende-t)/3);
function kurve(i,key){
  const n=Math.min(5,Math.floor(i/schritte)), t=i-schritte*n;
  const bewegt=['neig','dreh','kipp'].includes(key);
  const blick=['blick','hoch'].includes(key);
  const anfang=blick?0:bewegt?5:/Braue|Augen|Lid/.test(key)?2:4;
  const dauer=blick?3:bewegt?14:[14,11,6,6,9,16][n];
  let v=wert(posen[(n+5)%6],key), ziel=wert(posen[n],key);
  if(!n)v=0;
  if(n===5&&key.startsWith('Lidschluss'))ziel=.07;
  let faktor=weich((t-anfang)/dauer);
  let u=(v+(ziel-v)*faktor)*(n===5?weich((48-t)/12):1);
  if(key.startsWith('Lidschluss')){
    u=Math.max(u,impuls(i,30,36),impuls(i,88,94),impuls(i,246,254));
    if(n===3&&t>13)u*=1-.29*weich((t-13)/22);
  }
  if(key==='Kiefer'&&n===5)u+=.18*impuls(t,6,17);
  const atem=weich((t-13)/12)*weich((46-t)/15);
  if(key==='Kiefer')u+=atem*[0,0,-.17,.085,-.055,0][n];
  if(key==='dreh')u+=atem*[-1.3,-1.7,1.8,-1.4,1.05,-1.2][n];
  if(key==='neig')u+=atem*[.4,-1.2,1.3,-1.8,1.4,-2][n];
  if(key==='blick'&&n!==0)u+=[0,-.38,.46,0,.19,-.24][n]*weich((t-21)/3)*weich((46-t)/5);
  if(key.startsWith('BraueHoch'))u+=atem*[.06,-.12,-.14,.11,0,.12][n];
  if(key==='Nase')u+=atem*[0,.08,0,-.23,.19,0][n];
  if(key==='blick'&&n===0)u+=.76*weich((t-24)/3)*weich((45-t)/6);
  if(key==='neig')u+=.55*Math.sin(i*Math.PI/48);
  return u;
}
function gewicht(i,key){
  if(key.startsWith('Blick')){
    const achse=/Links|Rechts/.test(key)?'blick':'hoch';
    return s(kurve(i,achse)*(/Links|Runter/.test(key)?-1:1));
  }
  return s(kurve(i,key));
}
function clip(name,start,ende,einzel=false){
  const animation=figur.createAnimation(name);
  const bilder=Array.from({length:ende-start+1},(_,i)=>start+i);
  const zeit=attr('SCALAR',bilder.map(i=>(i-start)/fps));
  // Einzelclips beginnen und enden neutral. Im Film greifen die Reaktionen ineinander.
  function abtasten(i,key,lesen){
    if(!einzel)return lesen(i,key);
    const t=i-start, wert=lesen(Math.min(ende-6,Math.max(start+15,i)),key);
    const anlauf=key.startsWith('Blick')?4:key==='dreh'||key==='neig'?15:11;
    return wert*weich(t/anlauf)*weich((schritte-t)/10);
  }
  function kanal(n,pfad,typ,daten){
    const sampler=figur.createAnimationSampler().setInput(zeit).setOutput(attr(typ,daten)).setInterpolation('LINEAR');
    animation.addSampler(sampler).addChannel(figur.createAnimationChannel().setSampler(sampler).setTargetNode(n).setTargetPath(pfad));
  }
  for(const [n,namen] of gesteuert)kanal(n,'weights','SCALAR',bilder.flatMap(i=>namen.map(key=>
    key.startsWith('Hals_')?abtasten(i,key.slice(5),kurve)/10:abtasten(i,key,gewicht))));
  const rad=Math.PI/180;
  kanal(drehpunkt,'rotation','VEC4',bilder.flatMap(i=>new Quaternion().setFromEuler(new Euler(
    rad*abtasten(i,'neig',kurve),-rad*abtasten(i,'dreh',kurve),rad*abtasten(i,'kipp',kurve),'YXZ')).toArray()));
}
clip('Mimik',0,schritte*6);
for(const [i,name] of begriffe.entries())clip(name,i*schritte,(i+1)*schritte,true);
await writeFile(ziel,await io.writeBinary(figur),{flag:'wx'});
console.log(gesteuert.map(([n,k])=>[n.getName(),k.length]));
