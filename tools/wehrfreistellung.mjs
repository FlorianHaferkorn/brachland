/** D503: historische, zusammengefasste Ufernetze beim Schieberhaus freistellen.
 * node tools/wehrfreistellung.mjs; npx tsx tools/staemme.ts; node tools/stauwehrfelder.mjs; npx tsx tools/himmelboden.ts stauwehr
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const daten=JSON.parse(readFileSync('content/schieberhaus.json'));
const welt=JSON.parse(readFileSync('public/world/oental.json')).welt;
const dach=JSON.parse(readFileSync('public/world/oental-lod2.json'))[daten.gebaeudeIndex].koerper[0];
const [s,w,n,o]=welt.bbox;
const ring=dach.grundriss.map(([lat,lon])=>[(lon-(o+w)/2)*111320*Math.cos((s+n)*Math.PI/360),((s+n)/2-lat)*111320]);
const [a,b]=[ring[2],ring[3]],laenge=Math.hypot(b[0]-a[0],b[1]-a[1]);
const tx=(b[0]-a[0])/laenge,tz=(b[1]-a[1])/laenge;
function frei(x,z){
  let innen=false;
  for(let i=1;i<ring.length;i++){
    const [ax,az]=ring[i-1],[bx,bz]=ring[i];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) innen=!innen;
  }
  const u=(x-a[0])*tx+(z-a[1])*tz-laenge*.47,v=(x-a[0])*tz-(z-a[1])*tx;
  return innen || Math.abs(u)<2 && v>=0 && v<5;
}
const ordner=process.argv[2] ?? 'public/bauten';
const registerText=readFileSync(join(ordner,'register.json'),'utf8');
const register=JSON.parse(registerText);
const wehr=register.bauwerke.find(b=>b.name==='stauwehr');
for(const teil of ['bauten','gruen']){
  const pfad=join(ordner,'stauwehr-'+teil+'.glb'),d=await io.read(pfad);
  let entfernt=0;
  for(const node of d.getRoot().listNodes()){
    const name=node.getName();
    // Die Weide trägt drei Kollisionskreise (Stamm und dicke Äste), der Farn steht im selben Innenraum.
    if(['Weide0_Holz','Weide0_Krone','Farn36'].includes(name)){
      const mesh=node.getMesh();
      node.dispose();mesh?.dispose();

      entfernt++;continue;
    }
    if(!['WaldHolz','WaldNadeln','WaldLaub','Schilf'].includes(name))continue;
    const m=node.getWorldMatrix();
    for(const p of node.getMesh().listPrimitives()){
      const index=p.getIndices(),alt=index.getArray(),neu=[],pos=p.getAttribute('POSITION');
      const treffer=new Uint8Array(pos.getCount()),xyz=[];
      for(let i=0;i<pos.getCount();i++){
        const [lx,ly,lz]=pos.getElement(i,xyz);
        const x=wehr.ursprung.x+m[0]*lx+m[4]*ly+m[8]*lz+m[12];
        const z=wehr.ursprung.z+m[2]*lx+m[6]*ly+m[10]*lz+m[14];
        // Isolierte alte Fichte, Stamm bei 1101/853, gesamte Nadelkrone <4 m Radius.
        // Der Laubbaum ist vom nächsten erhaltenen Stamm 15,3 m entfernt.
        const fichte=name!=='WaldLaub' && (x-1101)**2+(z-853)**2<(name==='WaldHolz'?1:4.9)**2;
        const laub=name!=='WaldNadeln' && (x-1089)**2+(z-843)**2<8.4**2;
        treffer[i]=Number(name==='Schilf'?frei(x,z):fichte||laub);
      }
      for(let j=0;j<alt.length;j+=3){
        const [a,b,c]=[alt[j],alt[j+1],alt[j+2]];
        if(treffer[a]||treffer[b]||treffer[c])entfernt++;
        else neu.push(a,b,c);
      }
      if(neu.length!==alt.length){
        index.setArray(new alt.constructor(neu));
        compactPrimitive(p);
      }
    }
  }
  if(entfernt){
    await d.transform(prune({keepLeaves:true,keepAttributes:true}));
    d.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
    await io.write(pfad,d);
  }
  console.log(teil,entfernt);
}
writeFileSync(join(ordner,'register.json'),registerText.replace(/^\s*"(?:Weide0_Holz|Weide0_Krone|Farn36)",\n/gm,''));
