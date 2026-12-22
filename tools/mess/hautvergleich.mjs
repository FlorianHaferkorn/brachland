// Gleiche Kamera und Tonwerte, pro Licht zwei Materialstände in beiden Renderern.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const [vorher, nachher, ordner, modus] = process.argv.slice(2);
const lesen = async name => JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const {belichtung,ansichten:{Kopf}} = await lesen('figur-licht.json');
const szenen = await lesen('hautlicht.json');
const [, , , w, h] = Kopf;
const ausgabe = join(ordner,'Vergleich');
await mkdir(ausgabe,{recursive:true});
const rechnen = (programm,args) => execFileSync(programm,args,{stdio:'inherit'});
const bericht = [];
for (const [licht,werte] of Object.entries(szenen)) {
  const konfig = join(ordner,licht+'.json');
  const studio = { ...werte,belichtung,ansichten:{Kopf} };
  if (modus !== '--tafeln') {
    await writeFile(konfig, JSON.stringify(studio), {flag:'wx'});
    for (const [stand, datei] of [['alt', vorher],['nachher', nachher]]) {
      const daten = [datei,konfig,join(ordner,stand,licht)];
      rechnen(process.execPath,['tools/mess/figur-engine.mjs',...daten]);
      rechnen('blender',['-b','-t','5','--factory-startup','-Y','--python-exit-code','1',
        '-P','tools/mess/figur-cycles.py','--',...daten,'32']);
    }
  } else {
    const eingabe = JSON.parse(await readFile(konfig,'utf8'));
    if(JSON.stringify(eingabe)!==JSON.stringify(studio)) throw Error('Lichtdaten abweichend');
  }
  const bilder = [], kopfzeile = 84, abstand = 8;
  const grund = Buffer.from(`<svg width="${w}" height="${h}"><defs><radialGradient id="l" cx="48%" cy="37%" r="74%"><stop stop-color="#898882"/><stop offset="1" stop-color="#393e3d"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#l)"/></svg>`);
  for (const [reihe, renderer] of ['Blender','Engine'].entries()) {
    const roh=[];
    for (const [spalte, stand] of ['alt','nachher'].entries()) {
      const left = spalte*(w+abstand), top = reihe*(h+kopfzeile);
      const bild = join(ordner,stand,licht,renderer+'-Kopf.png');
      const {data,info} = await sharp(bild).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      if(info.width!==w||info.height!==h||info.channels!==4) throw Error(bild);
      roh.push(data);
      const titel = renderer==='Blender'?'Blender Cycles':'BRACHLAND · Three.js';
      const text = Buffer.from(`<svg width="${w}" height="${kopfzeile}" font-family="Helvetica" font-size="29"><text x="30" y="52" fill="#f1dfbf">${titel}  /  ${licht}</text><text x="${w-30}" y="52" text-anchor="end" font-weight="bold" fill="#f7f6f1">${spalte?'NACHHER':'VORHER'}</text></svg>`);
      bilder.push({input:text,left,top},{input:grund,left,top:top+kopfzeile},{input:bild,left,top:top+kopfzeile});
    }
    // Nur sichtbare Modellpixel, vor Beschriftung und Hintergrund.
    let summe=0,pixel=0,umriss=0;
    const [a,b]=roh;
    for(let i=0;i<a.length;i+=4) {
      if((a[i+3]>=128)!==(b[i+3]>=128)) umriss++;
      if(a[i+3]<128||b[i+3]<128) continue;
      pixel++;
      summe+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    }
    if(!pixel||!summe||umriss>pixel*.001) throw Error('Bildpaar prüfen '+licht+' '+renderer);
    bericht.push({licht,renderer,pixel,umriss,mittlereKanalabweichung:+(summe/(3*pixel)).toFixed(3)});
  }
  await sharp({create:{width:w*2+abstand,height:(h+kopfzeile)*2,channels:3,background:'#131e20'}})
    .composite(bilder).png().toFile(join(ausgabe,licht+'.png'));
}
await writeFile(join(ausgabe,'Messwerte.json'),JSON.stringify(bericht,null,2));
