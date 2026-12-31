/** D1721. Unskalierte sRGB-Bildproben, Rechtecke [links, oben, Breite, Höhe]. */
import sharp from 'sharp';
import { strict as assert } from 'node:assert';

const felder = ['Putz hell','Putz beschattet','Holz','Öffnung','Efeu','Boden'];
const reihe = [[216,347,90,52],[325,203,75,13],[267,426,12,76],[259,262,44,43],[140,215,48,55],[297,546,92,32]];
const bilder = [
  [1200,1406,[
    ['1018 Spiel 421',reihe],['1018 Spiel 436',reihe.map(([x,...rest])=>[x+600,...rest])],
    ['1018 Ziel',[[567,1000,77,76],[650,839,79,15],[568,1135,58,100],[568,906,61,62],[416,859,52,68],[654,1287,96,46]]],
  ]],
  [2866,600,[
    ['Förster links',[[263,245,48,142],[336,107,81,39],[686,265,30,102],[431,208,29,33],[78,79,21,12],[295,518,86,40]]],
    ['Förster Mitte',[[1009,231,65,161],[1231,93,78,40],[1596,258,23,106],[1235,199,50,31],null,[1045,527,82,39]]],
    ['Förster Ziel',[[2394,163,120,132],[2291,111,105,33],[2597,240,64,218],[2098,208,48,67],[1833,138,63,64],[2228,553,99,36]]],
  ]],
  [1536,1024,[
    ['Siedlung Ziel',[[1233,491,60,25],[1281,357,65,17],[1264,578,45,71],[1273,405,36,51],[1133,381,44,71],[1240,754,112,54]]],
  ]],
];
const linear = Array.from({length:256},(_,i)=>i/255<=.04045 ? i/255/12.92 : ((i/255+.055)/1.055)**2.4);
for (const [i,[breite,hoehe,gruppen]] of bilder.entries()) {
  const {data,info} = await sharp(process.argv[i+2]).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[breite,hoehe,3]);
  for (const [name,proben] of gruppen) {
    console.log(name,felder.map((feld,k)=>{
      if (!proben[k]) return '–';
      const [x,y,w,h]=proben[k];
      const werte=[];
      for(let j=y;j<y+h;j++) for(let u=x;u<x+w;u++) {
        const a=3*(j*breite+u);
        werte.push(.2126*linear[data[a]]+.7152*linear[data[a+1]]+.0722*linear[data[a+2]]);
      }
      werte.sort((a,b)=>a-b);
      return ((werte[Math.floor((werte.length-1)/2)]+werte[Math.floor(werte.length/2)])/2).toFixed(4);
    }).join(' | '));
  }
}
