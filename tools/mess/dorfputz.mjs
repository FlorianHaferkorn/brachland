/** D1635. Auswertung fertiger ort-0-Bilder durch die Leitung. Keine Verbindung zum Spiel.
 * Fünf gleich große Paare auf dem Putz, ohne Öffnungen, Pflanzen und Sockel.
 * Pro Zeile links oben im Ziel und in der Spielaufnahme, dann Breite und Höhe in px.
 * Die Perspektiven sind ähnlich, die Öffnungen liegen aber versetzt. */
import sharp from 'sharp';

const felder = [
  [902,300, 939,313, 20,76], // zwischen Fallrohr und Topffenster
  [946,267, 969,274, 52,18], // über dem Topffenster
  [1046,269, 1085,278, 64,26], // über den Brettern
  [1225,268, 1252,279, 104,26], // über dem Tor samt freigelegtem Unterputz
  [1074,407, 1114,420, 32,21], // unter den Brettern
];
const linear = Array.from({length:256},(_,i)=>{
  const c=i/255;
  return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
});
async function putz(pfad,versatz) {
  const {data,info}=await sharp(pfad).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.width!==1536 || info.height!==1024 || info.channels!==3)
    throw Error('Erwartet wird ort-0 in 1536 × 1024 px, erhalten '+pfad);
  let n=0, summe=0;
  const rgb=[0,0,0];
  for(const feld of felder) {
    const x=feld[versatz],y=feld[versatz+1];
    for(let i=x;i<x+feld[4];i++) for(let j=y;j<y+feld[5];j++) {
      const k=3*(i+j*info.width);
      for(let kanal=0;kanal<3;kanal++) rgb[kanal]+=data[k+kanal];
      summe+=.2126*linear[data[k]]+.7152*linear[data[k+1]]+.0722*linear[data[k+2]];
      n++;
    }
  }
  return {pfad,pixel:n,sRGB:rgb.map(v=>+(v/n).toFixed(2)).join(' / '),Y:summe/n};
}
const bilder=process.argv.slice(2);
if(!bilder.length) throw Error('Bitte mindestens eine Aufnahme ort-0.png angeben.');
const ziel=await putz('docs/bilder/zielbild/d1621-dorf.png',0);
const reihe=[ziel];
for(const pfad of bilder) reihe.push(await putz(pfad,2));
console.table(reihe.map(p=>({...p,Y:+p.Y.toFixed(5),Differenz:+(p.Y-ziel.Y).toFixed(5)})));
