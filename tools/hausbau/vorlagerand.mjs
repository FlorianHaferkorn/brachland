/** D1721. Einen Horst aus siedlung.schafgarbe verlustarm für alle Orte packen. */
import { readFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization])
  .registerDependencies({'meshopt.encoder':MeshoptEncoder});
await MeshoptEncoder.ready;
const datei=new Document(), szene=datei.createScene(), puffer=datei.createBuffer();
for(const [name,ecken] of Object.entries(JSON.parse(readFileSync(0,'utf8')))) {
  const feld=datei.createAccessor().setType('VEC3').setArray(new Float32Array(ecken)).setBuffer(puffer);
  const netz=datei.createMesh().addPrimitive(datei.createPrimitive().setAttribute('POSITION',feld));
  szene.addChild(datei.createNode(name).setMesh(netz));
}
await datei.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16}));
await io.write(process.argv[2],datei);
