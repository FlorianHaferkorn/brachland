/** D1720/21 · nur lokale CC0-Quellen. Aufruf im Projektordner mit Node und sharp. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

sharp.cache(false);
sharp.concurrency(1);
const basis = '.cache/hausscans/';
const quellen = JSON.parse(readFileSync(basis+'quellen.json','utf8'));
const ziel = 'public/material/haus6/';
const ausgabe = new Map();

function quelle(name,art) {
  const q = quellen.find(q=>q.datei.startsWith(name+'/'+name+'_'+art+'_'));
  if (!q) throw Error('Scan fehlt: '+name+' '+art);
  const bytes = readFileSync(basis+q.datei);
  if (bytes.length!==q.bytes || createHash('sha256').update(bytes).digest('hex')!==q.sha256)
    throw Error('Prüfsumme falsch: '+q.datei);
  return sharp(bytes,{ignoreIcc:art!=='Diffuse'});
}

async function schreibe(name,width,height,farbe,normale,werte,kanal) {
  // Alpha ist linear und in WebP verlustfrei. 64 Höhenstufen bzw. 32 Rauheitsstufen.
  // Kein Null-Alpha, damit der Decoder die zugehörigen Normalen behält.
  const daten = Buffer.alloc(width*height*4);
  for(let i=0;i<width*height;i++){
    for(let k=0;k<3;k++) daten[4*i+k]=normale[3*i+k];
    const wert=werte[3*i+kanal];
    daten[4*i+3]=kanal ? 4+8*(wert>>3) : 2+4*(wert>>2);
  }
  for(const [art,bytes,channels,quality] of [['farbe',farbe,3,86],['relief',daten,4,91]]) {
    const webp=await sharp(bytes,{raw:{width,height,channels}})
      .webp({quality,effort:5,smartSubsample:true}).toBuffer();
    ausgabe.set(name+'-'+art+'.webp',webp);
    console.log(name,art,width,height,webp.length);
  }
}

for(const [name,kurz,kante] of [['damaged_plaster','bruch',1850],['worn_mossy_plasterwall','kalk',1800]]) {
  const lese=art=>quelle(name,art).resize(kante,kante).removeAlpha().raw().toBuffer();
  const farbe=await lese('Diffuse'), normale=await lese('nor_gl'), hoehe=await lese('Displacement');
  // Vergleichbare relative Höhen um 0,5. Nullpunkte aus den Medianen beider Aufnahmen.
  for(let i=0;i<hoehe.length;i+=3)
    hoehe[i]=Math.max(0,Math.min(255,128+5*(hoehe[i]-(kurz==='bruch'?209:129))));
  await schreibe(kurz,kante,kante,farbe,normale,hoehe,0);
}

// Fugenlagen aus Flos 640er Übersicht. Je zwei ganze Längsstreifen,
// innen beschnitten, 256 px breit. Drehung im Uhrzeigersinn im Bild
// entspricht (nx,ny) -> (ny,-nx) in OpenGL. V läuft immer längs.
const streifen=[
  ['wood_planks_grey',false,[[134,248],[391,503]]],
  ['weathered_brown_planks',true,[[127,168],[423,462]]],
  ['green_rough_planks',true,[[218,337],[352,469]]],
];
async function holz(art) {
  const atlas=Buffer.alloc(1536*1800*3);
  let spalte=0;
  for(const [name,drehen,bereiche] of streifen) {
    const scan=quelle(name,art), {width}=await scan.metadata();
    for(const [a,b] of bereiche) {
      const anfang=Math.round(a*width/640), ende=Math.round(b*width/640);
      const bild=scan.clone().extract(drehen ?
        {left:0,top:anfang,width,height:ende-anfang} :
        {left:anfang,top:0,width:ende-anfang,height:width});
      // Vor der Drehung skalieren. Getrennte Schritte halten den Ausschnitt im Quellbild.
      const roh=await bild.resize(drehen?1800:256,drehen?256:1800,{fit:'fill'}).removeAlpha().raw().toBuffer();
      for(let y=0;y<1800;y++) for(let x=0;x<256;x++) {
        const i=3*(drehen?(255-x)*1800+y:y*256+x), j=3*(y*1536+256*spalte+x);
        const n=drehen && art==='nor_gl';
        atlas[j]=roh[i+(n?1:0)];
        atlas[j+1]=n?255-roh[i]:roh[i+1];
        atlas[j+2]=roh[i+2];
      }
      spalte++;
    }
  }
  return atlas;
}
await schreibe('holz',1536,1800,await holz('Diffuse'),await holz('nor_gl'),await holz('arm'),1);

// Nur die untere Hälfte von D298 bleibt für Dach und Stein. Der große Atlas
// wird vom Musterhaus nicht mehr geladen. Höhe aus D365.
async function rest(kanal) {
  const bild=sharp('public/material/hof-scans'+kanal+'.webp',{ignoreIcc:true});
  const {width}=await bild.metadata();
  return bild.extract({left:0,top:width/2,width,height:width/2}).resize(896,448).removeAlpha().raw().toBuffer();
}
await schreibe('rest',896,448,await rest(''),await rest('-nor'),await rest('-hoehe'),0);
if([...ausgabe.values()].reduce((s,b)=>s+b.length,0)>11_000_000) throw Error('Zu wenig Platz für die drei GLB');
mkdirSync(ziel,{recursive:true});
for(const [name,daten] of ausgabe) writeFileSync(ziel+name,daten);
