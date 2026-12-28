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
// Die 16-Bit-UV enthalten 1024 Schritte je Meter. Keine zweite Rundung,
// auch nicht bei den vier bereits auf ein Byte gepackten Maskenkanälen.
await haus.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,
  quantizeTexcoord:16,quantizeColor:8,quantizeGeneric:8}));
process.stdout.write(await io.writeBinary(haus));
