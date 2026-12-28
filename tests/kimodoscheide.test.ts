/** D1338 · Die Lenker-Klinge muss sich längs durch die Öffnung ziehen lassen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptDecoder } from 'meshoptimizer';
import { FIGUR } from '../src/figur/werte.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { baueScheide } from '../src/spieler/kimodoscheide.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(() => ({ name:'OhneTextur', loadMaterial:async()=>new T.MeshStandardMaterial() }));
for (let stufe=0; stufe<=3; ++stufe) {
  const daten = readFileSync('public'+feinePfad('klinge',stufe));
  const klinge = (await lader.parseAsync(Uint8Array.from(daten).buffer,'')).scene;
  klinge.updateMatrixWorld(true);
  const scheide = baueScheide(stufe);
  const {geometry, material} = scheide;
  const zahl=geometry.attributes.position.count/3;
  assert.ok(zahl<=1500 && !geometry.groups.length && !Array.isArray(material));
  const spitze = new T.Box3().setFromObject(klinge,true).min.y;
  const zugabe = spitze-new T.Box3().setFromObject(scheide,true).min.y;
  assert.ok(zugabe>.006 && zugabe<.01);
  // Den Hohlraum von der Mündung bis zum geschlossenen Grund prüfen,
  // dazu beide Wände an einer ebenen Stelle ohne Riemen und Naht.
  material.side=T.DoubleSide;
  for (const [von,richtung] of [
    [[-.001,-.327,0],[0,0,1]], [[-.001,-.327,0],[0,0,-1]], [[.011,0,0],[0,-1,0]],
  ]) {
    const strahl = new T.Raycaster(new T.Vector3(...von),new T.Vector3(...richtung));
    const treffer=strahl.intersectObject(scheide);
    assert.equal(treffer.length,2);
    const dicke = treffer[1].distance-treffer[0].distance;
    assert.ok(Math.abs(dicke-FIGUR.kimodo.scheide.leder)<1e-6);
    if (richtung[1]) assert.ok(treffer[0].distance > -spitze);
  }
  // Zwei offene Schlaufen für einen 4 mm dicken Gurt (Setzung).
  for (const x of [-.022,.022]) {
    const quer = new T.Raycaster(new T.Vector3(x,-.055,0),new T.Vector3(0,0,1));
    const seiten = quer.intersectObject(scheide);
    assert.equal(seiten.length,4);
    assert.ok(seiten[2].distance-seiten[1].distance>=.004);
  }
  const gurt = new T.Raycaster(new T.Vector3(-.05,-.055,.020),new T.Vector3(1,0,0));
  assert.equal(gurt.intersectObject(scheide).length,0);
  const baum = new MeshBVH(geometry);
  let teile=0;
  klinge.traverse(n=>{
    if (!(n instanceof T.Mesh)) return;
    ++teile;
    // Positionen der quantisierten GLB erst mit Knotenmatrix in den
    // Griffraum umrechnen. Beide Endlagen und Zwischenlagen alle 5 mm.
    const blatt = n.geometry.clone();
    blatt.boundsTree = new MeshBVH(blatt);
    for (let mm=0; mm<=-1000*spitze; mm+=5) {
      const stelle=new T.Matrix4().makeTranslation(0,mm/1000,0).multiply(n.matrixWorld);
      assert.ok(!baum.intersectsGeometry(blatt,stelle),`Stufe ${stufe}, ${n.name} stößt nach ${mm} mm an`);
    }
  });
  assert.ok(teile>=2);
  console.log(`Lenker ${stufe} · Scheide ${zahl} Dreiecke, ${(zugabe*1000).toFixed(2)} mm über die Spitze`);
}
