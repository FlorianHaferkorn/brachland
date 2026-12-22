// G-150. Materialprobe für die UV-Belegung von Antipovs „Female Head Textured“.
// Aufruf mit Standpose, originaler GLB mit SpecularGlossiness und eigener Zieldatei.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const [stand, quelle, ziel] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const figur = await io.read(stand), original = await io.read(quelle);
const wurzel = figur.getRoot();
const material = (d, name) => d.getRoot().listMaterials().find(m => m.getName() === name);
const haut = material(figur, 'HeadMaterial');
const vorlage = material(original, 'HeadMaterial').getExtension('KHR_materials_pbrSpecularGlossiness');
if (!vorlage || !Buffer.from(haut.getBaseColorTexture().getImage()).equals(Buffer.from(vorlage.getDiffuseTexture().getImage()))) {
  throw Error('Gesichtsatlas und Quelle passen nicht zusammen.');
}
const breite = 2048;
async function lesen(t) {
  return sharp(t.getImage()).resize(breite, breite).ensureAlpha().raw().toBuffer();
}
async function textur(name, daten, channels) {
  const bild = await sharp(daten, {raw: {width: breite, height: breite, channels}}).png().toBuffer();
  return figur.createTexture(name).setMimeType('image/png').setImage(bild);
}
const farbe = await lesen(haut.getBaseColorTexture());
const glanz = await lesen(vorlage.getSpecularGlossinessTexture());
const anzahl = breite*breite;
const rauheit = Buffer.alloc(anzahl*4), normale = Buffer.alloc(anzahl*3);
const profil = new Float32Array(anzahl);
const grenze = (x, unten=0, oben=1) => Math.min(oben, Math.max(unten,x));
const byte = x => Math.round(grenze(x,0,255));
const weich = x => { const t = grenze(x); return t*t*(3-2*t); };
let zufall = 31071;
function los() { zufall = (Math.imul(zufall,1664525)+1013904223)>>>0; return zufall/4294967296; }
const korn = Float32Array.from({length:65536}, () => los()-.5);
// Einzelne Pigmentpunkte mit weichen Rändern, unabhängig vom Raster der Poren.
const sommersprossen = new Float32Array(anzahl);
for(let n=0;n<1050;n++){
  const cx=700+los()*648, cy=932+los()*237;
  const radius=.7+los()**2*2.35, gewicht=.16+.72*los();
  for(let y=Math.floor(cy)-7;y<=cy+7;y++) for(let x=Math.floor(cx)-7;x<=cx+7;x++){
    const i=y*breite+x;
    sommersprossen[i]=Math.max(sommersprossen[i],gewicht*Math.exp(-((x-cx)**2+(y-cy)**2)/(radius*radius)));
  }
}
function rauschen(x,y) {
  const a = Math.floor(x), b = Math.floor(y), u = weich(x-a), v = weich(y-b);
  const zeile = z => korn[(a+z*256)&65535]*(1-u) + korn[(a+1+z*256)&65535]*u;
  return zeile(b)*(1-v)+zeile(b+1)*v;
}
// Maßangaben im ursprünglichen UV-Atlas. Die Stirn liegt im Bild unterhalb der Augen.
for (let y=0;y<breite;y++) for (let x=0;x<breite;x++) {
  const i = y*breite+x, j = 4*i, u = Math.abs(x/2-512), v = y/2;
  const gesicht = weich((242-u)/56)*weich((v-329)/61)*weich((815-v)/85);
  const fleck = (a,b,r,h) => Math.exp(-(((u-a)/r)**2+((v-b)/h)**2));
  const lippe = fleck(0,449,41,11), nase = fleck(0,513,31,42);
  const wange = fleck(91,524,53,35), lid = fleck(61,576,31,17);
  const zone = grenze(nase+wange+.48*fleck(0,651,95,52));
  const feines = rauschen((x*.8+y*.6)/2.35,(y*.8-x*.6)/2.35);
  const mittel = rauschen((x*.6-y*.8)/8,(y*.6+x*.8)/8), gross = rauschen(x/32,y/32);
  const poren = Math.pow(grenze((feines+.43)*1.17),4);
  const sprosse = sommersprossen[i]*grenze(wange*1.25+nase*.68);
  const pigment = gesicht*(.075*mittel+.12*gross+.045*feines-.18*sprosse-.058*poren);
  const rot = gesicht*(.071*wange+.054*nase+.025*lid);
  farbe[j] = byte(farbe[j]*(1+pigment+rot));
  farbe[j+1] = byte(farbe[j+1]*(1+pigment-rot*.65-.10*sprosse));
  farbe[j+2] = byte(farbe[j+2]*(1+pigment-rot*.44-.12*sprosse));
  // Originale Reflexionsstärke (RGB) und Glätte (Alpha) auf Haut kalibrieren.
  const spiegel = glanz[j]/255, glatt = glanz[j+3]/255;
  const rau = grenze(.685-.52*glatt-.155*spiegel-.06*zone-.13*lippe-.08*lid+.065*mittel,.29,.71);
  rauheit[j] = 255;
  rauheit[j+1] = byte(255*rau);
  rauheit[j+2] = 0;
  rauheit[j+3] = byte(255*grenze(.31+.89*spiegel+.17*lippe+.08*lid));
  profil[i] = (.43+.57*gesicht)*(1-.72*lippe-.62*lid)*
    (.106*mittel+.14*gross-.155*poren+.076*(los()-.5)+.19*spiegel);
}
for (let i=0;i<anzahl;i++) {
  const dx = (profil[i-1] - profil[i+1])*.5 || 0;
  const dy = (profil[i+breite] - profil[i-breite])*.5 || 0;
  const f = 127.5/Math.hypot(dx,dy,1);
  normale[3*i] = byte(127.5+f*dx);
  normale[3*i+1] = byte(127.5+f*dy);
  normale[3*i+2] = byte(127.5+f);
}
const karte = await textur('Haut · Rauheit und Reflexion',rauheit,4);
const spiegelung = figur.createExtension(KHRMaterialsSpecular);
haut.setBaseColorTexture(await textur('Haut · Pigment',farbe,4))
  .setNormalTexture(await textur('Haut · Poren',normale,3))
  .setMetallicRoughnessTexture(karte).setRoughnessFactor(1)
  .setExtension('KHR_materials_specular',spiegelung.createSpecular().setSpecularTexture(karte))
  .setExtras({...haut.getExtras(), hautstreuung:true});
// Leichte Abdunklung direkt am ruhenden Oberlid, für die Standpose in Modellkoordinaten.
for (const mesh of wurzel.listMeshes()) for (const p of mesh.listPrimitives()) {
  const m = p.getMaterial(), name = m.getName();
  if (name==='ScleraMaterial'||name==='DripMaterial') {
    m.setBaseColorFactor([.08,.06,.05,.18]).setRoughnessFactor(name==='DripMaterial'?.19:.224)
      .setDoubleSided(false).setExtras({...m.getExtras(), feuchtfilm:true});
    if (name==='ScleraMaterial') {
      // Die vordere Hornhaut ist stärker gewölbt als der restliche Augapfel.
      const pos=p.getAttribute('POSITION'), normal=p.getAttribute('NORMAL');
      for (let i=0;i<pos.getCount();i++) {
        const [x,y,z]=pos.getElement(i,[]);
        if(z>-.058) continue;
        const dx=(Math.abs(x)*1000-32.75)*Math.sign(x), dy=y*1000-1634;
        const anteil=weich((8-Math.hypot(dx,dy))/3);
        const neu=[dx,dy,-7.8];
        const v=normal.getElement(i,[]).map((a,k)=>a*(1-anteil)+anteil*neu[k]/Math.hypot(...neu));
        normal.setElement(i,v.map(a=>a/Math.hypot(...v)));
      }
    }
  }
  if (name!=='EyeMaterial') continue;
  m.setBaseColorFactor([.435,.391,.36,1]).setRoughnessFactor(.38);
  const pos = p.getAttribute('POSITION'), werte = new Float32Array(pos.getCount()*3);
  for (let i=0;i<pos.getCount();i++) {
    const [x,y] = pos.getElement(i,[]);
    const seitlich = (Math.abs(x)*1000-31.7)/13;
    const abstand = 1639.1-4.9*seitlich*seitlich-y*1000;
    const schatten = .43+.57*weich(abstand/5.5);
    werte.set([schatten,schatten,schatten],3*i);
  }
  p.setAttribute('COLOR_0',figur.createAccessor().setBuffer(wurzel.listBuffers()[0]).setType('VEC3').setArray(werte));
}
await writeFile(ziel,await io.writeBinary(figur),{flag:'wx'});
