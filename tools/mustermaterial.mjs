/** D1635. Lokale CC0-Sätze. ARM bleibt linear, Grün ist Rauheit. */
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const { muster } = JSON.parse(readFileSync('content/dorfheute.json','utf8'));
// Halle 1684. Abgetönter Kalk, grauer Unterputz, ausgekreideter Lack.
// Faktoren je linearem RGB-Kanal aus der Materialprobe in tests/musterlicht.test.ts.
// Die Fotostruktur bleibt erhalten. Helle Körner laufen weich gegen Weiß aus.
const abgleich = {
  putz: [1.50, 1.55, 1.63],
  unterputz: [1.01, 1.22, 1.68],
  beton: [1.09, 1.17, 1.53],
  pfanne: [1.86, 2.01, 2.50],
  tor: [1.63, 2.15, 3.03],
  blech: [2.41, 2.32, 2.47],
};
async function farbkarte(bild, faktoren) {
  const kurven=faktoren.map(f=>Uint8Array.from({length:256},(_,i)=>{
    const s=i/255;
    const x=f*(s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4);
    const y=x<.78 ? x : 1-.22*Math.exp(-((x-.78)/.22));
    return Math.round(255*(y<=.0031308 ? 12.92*y : 1.055*y**(1/2.4)-.055));
  }));
  const {data,info}=await bild.removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.channels!==3) throw Error('RGB-Karte erwartet');
  for(let i=0;i<data.length;i++) data[i]=kurven[i%3][data[i]];
  return sharp(data,{raw:info});
}
let bytes = 0;
for (const [belag,name] of Object.entries(muster.fotos)) {
  for (const art of ['Diffuse','nor_gl','arm']) {
    const quelle = id => sharp(`.cache/material-polyhaven/${id}_${art}.jpg`);
    let bild = quelle(name);
    if(name === muster.fotos.putz) {
      // Der helle Bestand hat großflächige Ausbrüche. Ihre Zeichnung darf auf
      // tragfähigen Feldern nur schwach durch den zweiten Auftrag schlagen.
      const basis = await quelle('plaster_grey_04').raw().toBuffer({ resolveWithObject: true });
      const rest = await bild.raw().toBuffer();
      const {width,height,channels} = basis.info;
      const faktor = art==='Diffuse' ? 1.15 : 1;
      for(let i=0;i<rest.length;i++) rest[i] = Math.min(255,Math.round((.90*basis.data[i]+.10*rest[i])*faktor));
      bild=sharp(rest,{raw:{width,height,channels}});
    }
    if(art==='Diffuse') bild=await farbkarte(bild,abgleich[belag]);
    const ziel = `public/material/dorf-1684-${name}-${art}.webp`;
    const {size} = await bild.resize(art === 'arm' ? 768 : 1280).webp({quality:art === 'nor_gl' ? 89 : 84}).toFile(ziel);
    bytes += size;
  }
}
console.log(bytes, 'Bytes Fotomaterial');
if (bytes > 12_000_000) throw Error('Fotobudget überschritten');
