// G-150. Horizontale Abstände im Raster des Modellblatts. Keine 3D-Scanmessung.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';

const [alt,neu,bilder,ausgabe]=process.argv.slice(2);
const {ansichten}=JSON.parse(await readFile(new URL('kiefer.json',import.meta.url)));
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
// Manuell abgelesene Zeilen ab (0,600) und (337,600) in der eigenen Studie.
// Unter dem Kinn läuft die Profilkante horizontal. Dort keine Verbindung
// zwischen den letzten Kinn- und den ersten Halspunkten interpolieren.
const frontal=[
  [205,102,251],[215,103,250],[225,104,250],[230,105,249],[235,106,247],
  [240,108,245],[245,111,243],[250,114,239],[255,119,235],[260,124,230],
  [265,130,224],[270,139,215],[275,151,204],[278,163,190]
];
const profil=[[208,270],[212,271],[216,271],[220,268],[225,266],[230,267],
  [235,268],[240,267],[245,264],[248,260],[255,207],[260,205],[265,203],[270,200]];

async function messe(datei){
  const root=(await io.read(datei)).getRoot();
  const kopf=root.listMeshes().flatMap(m=>m.listPrimitives()).find(p=>p.getMaterial().getName()==='HeadMaterial');
  const pos=kopf.getAttribute('POSITION'), ids=kopf.getIndices().getArray();
  function projiziere(name,reihe){
    const [[mx,my,mz],[rx,,rz],hoehe,w,h]=ansichten[name], front=name==='Frontal';
    const abstand=Math.hypot(rx,rz);
    const punkte=Array.from({length:pos.getCount()},(_,i)=>{
      const [x,y,z]=pos.getElement(i,[]);
      const mass=h/(2*hoehe)*abstand/(front?z-mz-rz:mx+rx-x);
      return [w/4+(front?mx-x:mz-z)*mass,h/4+(my-y)*mass,z*1000];
    });
    return reihe.map(([zeile,...soll])=>{
      // Hinter der Kinnkante den Hals ausblenden, ebenso die Ohren.
      const grenze=8-Math.max(0,zeile-239)*1.53;
      const treffer=[];
      for(let i=0;i<ids.length;i+=3)for(let k=0;k<3;k++){
        const a=punkte[ids[i+k]], b=punkte[ids[i+(k+1)%3]];
        if(a[1]>zeile||b[1]<=zeile)continue;
        const t=(zeile-a[1])/(b[1]-a[1]);
        if(front&&a[2]+t*(b[2]-a[2])>grenze)continue;
        treffer.push(a[0]+t*(b[0]-a[0]));
      }
      if(!treffer.length)throw Error('Kein Schnitt bei '+zeile);
      const ist=front?[Math.min(...treffer),Math.max(...treffer)]:[Math.max(...treffer)];
      return {zeile,soll,ist};
    });
  }
  return [projiziere('Frontal',frontal),projiziere('Profil',profil)];
}
const messungen=await Promise.all([alt,neu].map(messe));
const fehler=messungen.map(satz=>satz.map(werte=>{
  const delta=werte.flatMap(v=>v.ist.map((x,i)=>Math.abs(x-v.soll[i])));
  return delta.reduce((a,b)=>a+b)/delta.length;
}));
const teile=[];
for(const [spalte,reihe] of messungen.entries())for(const [zeile,daten] of reihe.entries()){
  const name=zeile?'Profil':'Frontal', ordner=spalte?'neu':'vor';
  const links=zeile?108:65,oben=zeile?141:144;
  const bild=await sharp(join(bilder,ordner,'Engine-'+name+'.png'))
    .extract({left:links*2,top:oben*2,width:zeile?388:440,height:326})
    .flatten({background:'#887d74'}).resize({height:489}).png().toBuffer();
  const left=12+spalte*672+(zeile?39:0),top=94+zeile*503;
  teile.push({input:bild,left,top});
  const linien=[];
  for(const key of ['ist','soll'])for(const [von,bis,j] of zeile?[[0,10,0],[10,14,0]]:[[0,14,0],[0,14,1]]){
    const pfad=daten.slice(von,bis).map(v=>[(v[key][j]-links)*3,(v.zeile-oben)*3].join(',')).join(' ');
    linien.push(`<polyline points="${pfad}" fill="none" stroke="${key==='ist'?'#65f6ed':'#ffce68'}" stroke-width="3" ${key==='soll'?'stroke-dasharray="7 5"':''}/>`);
  }
  teile.push({input:Buffer.from(`<svg width="${zeile?582:660}" height="489">${linien.join('')}</svg>`),left,top});
}
const kopf=Buffer.from(`<svg width="1356" height="90" font-family="Helvetica" font-size="29" fill="#eee7d9">
<text x="24" y="52">Bisher</text><text x="698" y="52">Neu</text>
<text x="906" y="52" fill="#ffce68">– –  Zielbild</text><text x="1112" y="52" fill="#65f6ed">━━  3D-Modell</text></svg>`);
teile.push({input:kopf,top:0,left:0});
await writeFile(join(ausgabe,'Kontur.png'),await sharp({create:{width:1356,height:1098,channels:3,background:'#131e20'}})
  .composite(teile).png().toBuffer(),{flag:'wx'});
await writeFile(join(ausgabe,'Messung.json'),JSON.stringify({fehler,messungen},null,2),{flag:'wx'});
console.log(fehler);
