// Zielbild und gerenderte Kopfstudien im selben Maßstab nebeneinander.
import sharp from 'sharp';
import { join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

const [vorlage,bisher,neu,ziel]=process.argv.slice(2);
await mkdir(ziel,{recursive:true});
const w=546, h=678, r=12, t=86, width=w*3+r*4, height=t+h*2+2*r;
const text=['Zielbild  ·  G-150','Bisher','Neu'];
for(const art of ['Engine','Blender']){
  const inhalt=[];
  const kopf=Buffer.from(`<svg width="${width}" height="${t}" font-family="Helvetica" fill="#efe9dd">
    ${text.map((n,i)=>`<text x="${28+i*(w+r)}" y="55" font-size="32" font-weight="bold">${n}</text>`).join('')}
    <text x="${width-30}" y="54" text-anchor="end" fill="#e1b987" font-size="24">${art==='Blender'?'Blender Cycles':'BRACHLAND · Three.js'}</text></svg>`);
  inhalt.push({input:kopf,top:0,left:0});
  for(const [i,name] of ['Frontal','Profil'].entries()){
    for(const [j,ordner] of [null,bisher,neu].entries()){
      const bild=ordner===null
        ? sharp(vorlage).extract({left:i?337:0,top:601,width:i?302:334,height:423})
        : sharp(join(ordner,art+'-'+name+'.png'));
      const input=await bild.resize(w,h,{fit:'contain',background:'#847a72'})
        .flatten({background:'#847a72'}).png().toBuffer();
      inhalt.push({input,top:t+(h+r)*i,left:r+(w+r)*j});
    }
  }
  const tafel=await sharp({create:{width,height,channels:3,background:'#131e20'}})
    .composite(inhalt).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toBuffer();
  await writeFile(join(ziel,art+'.jpg'),tafel,{flag:'wx'});
}
