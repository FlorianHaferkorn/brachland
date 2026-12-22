// Zwei unabhängige Renderfolgen, keine Zwischenbildberechnung.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import sharp from 'sharp';

const [bilder,ziel,vorher,studio=new URL('mimik.json',import.meta.url)] = process.argv.slice(2);
const {film:{fps,bilder:anzahl},ansichten:{Kopf:[,,,w,h]}}=JSON.parse(await readFile(studio));
const namen=['Wachsam','Misstrauen','Angst','Schmerz','Wut','Erleichterung'];
const breite=w*2+8, hoehe=h+128;
const pfad=(r,i)=>join(bilder,r+'-'+String(i).padStart(4,'0')+'.png');
await mkdir(ziel,{recursive:true});
const grund=Buffer.from(`<svg width="${w}" height="${h}"><defs><radialGradient id="l" cx="47%" cy="37%" r="80%"><stop stop-color="#898882"/><stop offset="1" stop-color="#373e3d"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#l)"/></svg>`);
const render=['Blender','Engine'];
async function paare(i){
  return Promise.all(render.map(async r=>{
    const f=vorher&&r==='Blender'?join(vorher,'Engine-'+String(i).padStart(4,'0')+'.png'):pfad(r,i);
    const info=await sharp(f).metadata();
    if(info.width!==w||info.height!==h||!info.hasAlpha)throw Error('Bildformat prüfen '+f);
    return f;
  }));
}
const beschriftung=i=>Buffer.from(`<svg width="${breite}" height="${hoehe}" font-family="Helvetica" fill="#efe9dd">
  <text x="24" y="39" font-size="24" font-weight="bold">${vorher?'Bisher · Three.js':'Blender Cycles'}</text>
  <text x="${w+32}" y="39" font-size="24" font-weight="bold">${vorher?'Neu':'BRACHLAND'} · Three.js</text>
  <text x="24" y="${h+104}" font-size="24" fill="#deb982" font-weight="bold">0${Math.floor(i*6/anzahl)+1}   /   ${namen[Math.floor(i*6/anzahl)]}</text>
  <text x="${breite-24}" y="${h+103}" text-anchor="end" font-size="18" letter-spacing="3">BRACHGÄNGERIN</text>
  <rect x="0" y="${hoehe-4}" width="${breite*(i+1)/anzahl}" height="4" fill="#deb982"/>
</svg>`);
const video=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s',breite+'x'+hoehe,
  '-r',String(fps),'-i','pipe:0','-an','-vcodec','libx264','-threads','3','-preset','veryfast','-crf','15','-pix_fmt','yuv420p',
  '-movflags','+faststart',join(ziel,'Mimik.mp4')],{stdio:['pipe','ignore','inherit']});
const ende=once(video,'close');
const felder=[];
const neu=(width,height)=>sharp({create:{width,height,channels:3,background:'#131e20'}});
try{
  for(let i=0;i<anzahl;i++){
    const [links,rechts]=await paare(i);
    const frame=await neu(breite,hoehe).composite([
      {input:grund,left:0,top:60},{input:grund,left:w+8,top:60},
      {input:links,left:0,top:60},{input:rechts,left:w+8,top:60},{input:beschriftung(i)}
    ]).removeAlpha().raw().toBuffer();
    if(frame.length!==breite*hoehe*3)throw Error('Falsche Kanalzahl');
    if(!video.stdin.write(frame))await once(video.stdin,'drain');
    if(i%48===19){
      const nr=Math.floor(i/48), left=(nr%2)*770,top=Math.floor(nr/2)*445;
      const titel=Buffer.from(`<svg width="760" height="55" font-family="Helvetica" font-size="21"><text x="18" y="36" fill="#f3eadd">${vorher?'Bisher':'Blender'}</text><text x="380" text-anchor="middle" y="36" fill="#deb982" font-weight="bold">${namen[nr]}</text><text x="742" text-anchor="end" y="36" fill="#f3eadd">${vorher?'Neu':'Three.js'}</text></svg>`);
      felder.push({input:titel,top,left});
      for(const j of [0,1]){
        const bild=sharp(frame,{raw:{width:breite,height:hoehe,channels:3}});
        felder.push({top:top+55,left:left+382*j,input:await bild.extract({left:63+j*(w+8),top:154,width:378,height:390}).png().toBuffer()});
      }
    }
  }
}finally{video.stdin.end();}
if((await ende)[0]!==0)throw Error('Videokodierung fehlgeschlagen');
await writeFile(join(ziel,'Sechs-Ausdruecke.jpg'),await neu(1530,1335).composite(felder).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toBuffer(),{flag:'wx'});
