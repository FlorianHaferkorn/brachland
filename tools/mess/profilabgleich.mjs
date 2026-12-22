// G-150. Nur die sichtbare Außenkante im Seitenprofil, in Pixeln des Modellblatts.
import sharp from 'sharp';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
const [blatt,vor,neu,ziel]=process.argv.slice(2);
const ref=await sharp(blatt).extract({left:337,top:600,width:302,height:424}).removeAlpha().raw().toBuffer();
// Die bisherige Messstrecke beginnt unterhalb der oberen Stirn.
// Das zusätzliche Stück bis zum Haaransatz separat auswerten.
const zeilen=Array.from({length:175},(_,i)=>i+72);
const beginn=zeilen.indexOf(96);
const soll=zeilen.map(y=>{
  const zeile=y*302*3;
  for(let x=298;x>=200;x--){
    if([0,1,2].some(k=>Math.abs(ref[zeile+x*3+k]-ref[zeile+299*3+k])>=13))return x+.5;
  }
  throw Error('Modellblatt prüfen, Zeile '+y);
});
const erzeugen=(width,height)=>sharp({create:{width,height,channels:3,background:'#131e20'}});
const profil=[],schraeg=[];
function titel(name){
  return {input:Buffer.from(`<svg width="1364" height="76" font-family="Helvetica" font-size="29" fill="#eee7d9">
    <text x="20" y="46">Bisher</text><text x="710" y="46">Neu</text>${name}</svg>`),left:0,top:0};
}
profil.push(titel('<text x="920" y="46" fill="#ffce68">– – Zielbild</text><text x="1120" y="46" fill="#65f6ed">━ 3D-Modell</text>'));
schraeg.push(titel('<text x="1342" y="46" text-anchor="end" fill="#e1b987">BRACHLAND · Three.js</text>'));
const messung=[];
for(const [nr,ord] of [vor,neu].entries()){
  const bild=sharp(join(ord,'Engine-Profil.png'));
  const {data,info}=await bild.clone().raw().toBuffer({resolveWithObject:true});
  if(info.width!==604||info.height!==848||info.channels!==4)throw Error('Kamera aus kiefer.json verwenden');
  const ist=zeilen.map(y=>{
    for(let x=603;x>=400;x--)if(data[4*(y*2*604+x)+3]>=128)return (x+1)/2;
    throw Error('Außenkante fehlt in Zeile '+y);
  });
  const abstand=zeilen.map((_,i)=>Math.abs(soll[i]-ist[i]));
  const mittel=liste=>liste.reduce((a,b)=>a+b)/liste.length;
  messung.push({gesamt:mittel(abstand.slice(beginn)),
    stirnNasenwurzel:mittel(abstand.slice(beginn,beginn+55)),
    obereStirn:mittel(abstand.slice(0,beginn)),ist});
  const linie=werte=>werte.map((x,i)=>[(x-134)*4,(zeilen[i]-72)*4].join(',')).join(' ');
  const left=nr*684+4,top=76;
  profil.push({input:await bild.extract({left:268,top:144,width:336,height:400}).flatten({background:'#847a72'}).resize(672).png().toBuffer(),top,left});
  profil.push({input:Buffer.from(`<svg width="672" height="800">
    <polyline points="${linie(ist)}" stroke="#65f6ed" fill="none" stroke-width="3"/>
    <polyline points="${linie(soll)}" stroke="#ffce68" fill="none" stroke-width="3" stroke-dasharray="8 5"/></svg>`),top,left});
  schraeg.push({input:await sharp(join(ord,'Engine-Schraeg.png')).flatten({background:'#847a72'}).png().toBuffer(),top,left});
}
for(const [datei,h,teile] of [['Profil',884,profil],['Dreiviertel',932,schraeg]]){
  await writeFile(join(ziel,datei+'.jpg'),await erzeugen(1364,h).composite(teile).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toBuffer(),{flag:'wx'});
}
await writeFile(join(ziel,'Profil.json'),JSON.stringify({zeilen,soll,messung}),{flag:'wx'});
console.log(messung.map(({gesamt,stirnNasenwurzel,obereStirn})=>({gesamt,stirnNasenwurzel,obereStirn})));
