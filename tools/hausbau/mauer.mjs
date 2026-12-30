/** D1721 r8. Mittlerer Quadratmeter von old_stone_wall, ohne Streckung.
 * Höhe bilinear an den Farbtexelmitten, weiß ist außen. */
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const pfad='public/material/';
const meta=name=>JSON.parse(readFileSync(pfad+name+'.json','utf8'));
const atlas=meta('haus-scans'), hoehe=meta('hoehe');
const quelle=atlas.rollen[3];
if (atlas.kachel!==512 || quelle.quelle!=='old_stone_wall' || quelle.meter!==2 ||
    hoehe.weiss!=='oben' || hoehe.saetze['haus-scans-hoehe.webp'][3].quelle!==quelle.quelle)
  throw Error('Zuordnung des Mauerwerks prüfen');

async function lese(kanal,k) {
  const bild=sharp(pfad+'haus-scans'+kanal+'.webp');
  const {width,height}=await bild.metadata();
  if (width!==2*k || height!==2*k) throw Error('Unerwartetes Scanmaß');
  return bild.extract({left:k,top:k,width:k,height:k}).raw().toBuffer();
}
const h=await lese('-hoehe',256), n=await lese('-nor',512), f=await lese('',512);

// Ausgleich über beide Achsen getrennt. Neigung der OpenGL-Normale
// über die jeweilige Strecke mitteln. Bildzeilen laufen nach unten.
for (const d of [1,2,4,8]) for (const achse of [0,1]) {
  let gg=0, gs=0, ss=0;
  for (let y=d;y<256-d;y++) for (let x=d;x<256-d;x++) {
    const i=3*(256*y+x), e=achse?768*d:3*d;
    const g=(h[i+e]-h[i-e])/255/(2*d*2/256);
    let s=0;
    for (let j=1-d*2;j<=2*d;j++) for (let k=0;k<2;k++) {
      const z=3*((2*y+(achse?j:k))*512+2*x+(achse?k:j));
      s+=(n[z+achse]-127.5)/(n[z+2]-127.5)*(achse?1:-1)/(8*d);
    }
    gg+=g*g; gs+=g*s; ss+=s*s;
  }
  console.log(achse?'V':'U',2*d,'Texel',1000*gs/gg,'mm, Korrelation',gs/Math.sqrt(gg*ss));
}

const farbe=Buffer.alloc(256*256*3), relief=Buffer.alloc(256*256*4);
for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
  const i=256*y+x, j=3*((128+y)*512+128+x);
  f.copy(farbe,3*i,j,j+3);
  n.copy(relief,4*i,j,j+3);
  const a=3*((64+(y>>1))*256+64+(x>>1)), u=x%2?3:-3, v=y%2?768:-768;
  // WebP darf RGB bei Alpha 0 verwerfen. Ein LSB erhält auch dort die Normale.
  relief[4*i+3]=Math.max(1,Math.round((9*h[a]+3*h[a+u]+3*h[a+v]+h[a+u+v])/16));
}
if (!process.argv.includes('--pruefen')) mkdirSync(pfad+'haus8',{recursive:true});
for (const [art,daten,channels] of [['farbe',farbe,3],['relief',relief,4]]) {
  const datei=pfad+'haus8/mauer-'+art+'.webp';
  const webp=await sharp(daten,{raw:{width:256,height:256,channels}}).webp({lossless:true}).toBuffer();
  if (!daten.equals(await sharp(webp).raw().toBuffer())) throw Error('Kartenverlust '+art);
  if (process.argv.includes('--pruefen')) {
    if (!webp.equals(readFileSync(datei))) throw Error('Abweichender Zuschnitt '+art);
  } else writeFileSync(datei,webp);
}
