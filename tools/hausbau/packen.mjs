/** D1721. Ein Hausnetz auf stdin, quantisiertes Meshopt-GLB auf stdout.
 * Die Verdeckung entsteht vor der Quantisierung in lokalen Metern. */
import { readFileSync } from 'node:fs';
import { NodeIO, Logger } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({'meshopt.encoder': MeshoptEncoder});
await MeshoptEncoder.ready;
const haus = await io.readBinary(readFileSync(0));
haus.setLogger(new Logger(Logger.Verbosity.SILENT));
const teile = haus.getRoot().listMeshes()[0].listPrimitives();
const netze = teile.map(teil => new BufferGeometry()
  .setAttribute('position', new BufferAttribute(teil.getAttribute('POSITION').getArray(),3))
  .setIndex(new BufferAttribute(teil.getIndices().getArray(),1)));

// Nur feste Teile verdecken den Himmel. Eine gemeinsame Suche, damit z.B.
// auch der Laden vor dem Putz und der Balken vor der Schalung zählen.
const wand = [];
for (const [i,netz] of netze.entries()) {
  if (teile[i].getExtras().scheibe) continue;
  const ort = netz.attributes.position;
  for (const j of netz.index.array) wand.push(ort.getX(j),ort.getY(j),ort.getZ(j));
}
const baum = new MeshBVH(new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(wand),3)));
const strahl = new Ray(), n = new Vector3(), u = new Vector3(), v = new Vector3();
// Setzung: 16 kosinusgewichtete Richtungen im äußeren Halbraum, 2 mm
// Eigenabstand. In Laubentiefe plus Balkenstärke klingt der Einfluss aus.
// Das ersetzt nur die lokale Verdeckung des diffusen Himmels, kein Sonnenlicht.
const {laube} = haus.getRoot().listScenes()[0].getExtras().blatt;
const weite = laube.tiefe + laube.balken;
const richtungen = Array.from({length:16}, (_,i)=>{
  const r = Math.sqrt((i+.5)/16), winkel = i*Math.PI*(3-Math.sqrt(5));
  return [r*Math.cos(winkel), r*Math.sin(winkel), Math.sqrt(1-r*r)];
});
for (const [i,netz] of netze.entries()) {
  netz.computeVertexNormals();
  const {position,normal} = netz.attributes;
  const licht = new Uint8Array(position.count);
  for (let j=0;j<position.count;j++) {
    n.fromBufferAttribute(normal,j);
    if (!n.lengthSq()) { licht[j]=255; continue; }
    u.set(0,1,0);
    if (Math.abs(n.y)>.95) u.set(1,0,0);
    u.cross(n).normalize();
    v.crossVectors(n,u);
    strahl.origin.fromBufferAttribute(position,j).addScaledVector(n,.002);
    let verdeckt = 0;
    for (const [x,y,z] of richtungen) {
      strahl.direction.copy(n).multiplyScalar(z).addScaledVector(u,x).addScaledVector(v,y);
      const treffer = baum.raycastFirst(strahl,DoubleSide,0,weite);
      if (treffer) verdeckt += 1-treffer.distance/weite;
    }
    licht[j]=Math.round(255*(1-verdeckt/richtungen.length));
  }
  teile[i].setAttribute('_HIMMEL',haus.createAccessor().setType('SCALAR').setNormalized(true)
    .setArray(licht).setBuffer(haus.getRoot().listBuffers()[0]));
}
// Orthogonale Abwicklung der vier Außenhäute. RG = Tangentennormale
// aus den Tiefendifferenzen, B = Sicht zum Himmel, A = sichtbare Schicht.
// Die Auflösung folgt dem Nahnetz mit rund 30 mm je Probe am Musterhaus.
function abdruck(breite,hoehe) {
  const b=haus.getRoot().listScenes()[0].getExtras().blatt;
  const l=b.laenge, w=b.breite/2, umfang=2*l+4*w;
  const dx=umfang/breite, dy=b.geschoss/hoehe;
  const tiefen=new Float32Array(breite*hoehe).fill(NaN);
  const bild=Buffer.alloc(4*tiefen.length);
  for (const teil of teile) {
    if (teil.getExtras().gruppe!=='kalk') continue;
    const farbe=teil.getAttribute('COLOR_0').getArray(), ort=teil.getAttribute('POSITION').getArray();
    const sicht=teil.getAttribute('_HIMMEL').getArray(), index=teil.getIndices().getArray();
    for(let i=0;i<index.length;i+=3) {
      const k=4*index[i], seite=farbe[k+2];
      if (!seite) continue;
      function punkt(j) {
        const x=ort[3*j], y=ort[3*j+1], z=ort[3*j+2];
        const [u,t]=seite===1 ? [x,w-z] : seite===2 ? [l+w+z,x] :
          seite===3 ? [2*l+2*w-x,w+z] : [2*l+3*w-z,l-x];
        return [u/dx-.5,y/dy-.5,t,sicht[j]];
      }
      const a=punkt(index[i]), c=punkt(index[i+1]), d=punkt(index[i+2]);
      const det=(c[0]-a[0])*(d[1]-a[1])-(d[0]-a[0])*(c[1]-a[1]);
      if (det<=0) continue;
      const rechts=Math.min(breite-1,Math.max(a[0],c[0],d[0]));
      const oben=Math.min(hoehe-1,Math.max(a[1],c[1],d[1]));
      for(let y=Math.max(0,Math.ceil(Math.min(a[1],c[1],d[1])));y<=oben;y++) {
        for(let x=Math.max(0,Math.ceil(Math.min(a[0],c[0],d[0])));x<=rechts;x++) {
          const v=((x-a[0])*(d[1]-a[1])-(y-a[1])*(d[0]-a[0]))/det;
          const r=((y-a[1])*(c[0]-a[0])-(x-a[0])*(c[1]-a[1]))/det;
          const u=1-v-r;
          if (Math.min(u,v,r)<-1e-6) continue;
          const m=y*breite+x;
          tiefen[m]=u*a[2]+v*c[2]+r*d[2];
          bild[4*m+2]=Math.round(u*a[3]+v*c[3]+r*d[3]);
          bild[4*m+3]=farbe[k]===0 ? 0 : farbe[k]===2 ? 85 : farbe[k]===29 ? 170 : 255;
        }
      }
    }
  }
  for(let m=0;m<tiefen.length;m++) {
    const tiefe=i=>Number.isFinite(tiefen[i]) ? tiefen[i] : tiefen[m];
    const x=(tiefe(m+1)-tiefe(m-1))/(2*dx), y=(tiefe(m+breite)-tiefe(m-breite))/(2*dy);
    const k=127/Math.hypot(x,y,1);
    bild[4*m]=128+Math.round(x*k || 0);
    bild[4*m+1]=128+Math.round(y*k || 0);
  }
  return bild;
}

const abzug = process.argv.length===4 ? abdruck(Number(process.argv[2]),Number(process.argv[3])) : null;
// Die 16-Bit-UV enthalten 1024 Schritte je Meter. Keine zweite Rundung,
// auch nicht bei den vier bereits auf ein Byte gepackten Maskenkanälen.
await haus.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,
  quantizeTexcoord:16,quantizeColor:8,quantizeGeneric:8}));
process.stdout.write(await io.writeBinary(haus));
if (abzug) process.stdout.write(abzug);
