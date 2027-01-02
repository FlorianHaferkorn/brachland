/** D1338 · Die Lenker-Klinge muss sich längs durch die Öffnung ziehen lassen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptDecoder } from 'meshoptimizer';
import { FIGUR } from '../src/figur/werte.js';
import { bereiteFein, feinePfad, klingeInScheide } from '../src/kampf/waffenfein.js';
import { baueScheide } from '../src/spieler/kimodoscheide.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Die gepackte Rauheitskarte ohne Browser lesen. Für Farbe und Relief
// reicht die Zuordnung der Karten zu den Materialien aus der GLB.
lader.register(parser => ({ name:'EXT_texture_webp', loadTexture:async i=>{
  const bild=parser.json.images[parser.json.textures[i].extensions.EXT_texture_webp.source];
  if (!bild.name.endsWith('-orm')) return new T.Texture();
  const daten=await parser.getDependency('bufferView',bild.bufferView);
  const {data,info}=await sharp(daten).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return new T.DataTexture(data,info.width,info.height);
} }));

// Je Dreiecksmitte über dem Scheidenmund bei −83 mm den nächsten
// Texel prüfen. Das ist eine Stichprobe vor Filterung und Verkleinerung.
function griffrauheit(o:T.Mesh) {
  const g:T.BufferGeometry=o.geometry, {position,uv}=g.attributes;
  assert.ok(o.material instanceof T.MeshStandardMaterial);
  const karte=o.material.roughnessMap;
  assert.ok(karte instanceof T.DataTexture);
  const {data,width,height}=karte.image;
  assert.ok(data && data.length===4*width*height);
  const p=new T.Vector3(), mitte=new T.Vector3();
  let rau=Infinity;
  for (let i=0;i<g.index!.count;i+=3) {
    let u=0,v=0;
    mitte.setScalar(0);
    for (let j=i;j<i+3;j++) {
      const k=g.index!.getX(j);
      mitte.add(p.fromBufferAttribute(position,k));
      u+=uv.getX(k); v+=uv.getY(k);
    }
    if (mitte.divideScalar(3).applyMatrix4(o.matrixWorld).y<-.083) continue;
    const ort=Math.floor(u*width/3)+width*Math.floor(v*height/3);
    rau=Math.min(rau,data[4*ort+1]/255);
  }
  assert.ok(Number.isFinite(rau));
  return rau;
}

function pruefeNetz(o:T.Mesh, gepackt=false) {
  const g:T.BufferGeometry=o.geometry, {position, normal, tangent}=g.attributes;
  const a=new T.Vector3(), b=a.clone(), c=a.clone();
  let fehler=0, flaeche=Infinity;
  assert.equal(normal.count,position.count);
  if (g.attributes.uv && !gepackt) assert.equal(tangent.count,position.count);
  for (const attribut of Object.values(g.attributes)) {
    for (const x of attribut.array) assert.ok(Number.isFinite(x),o.name);
  }
  // Auch eine ungleichmäßige Skalierung wie am Speerblatt aus baueSpeer.
  for (const m of [o.matrixWorld, new T.Matrix4().makeScale(.75,3.2,.22).multiply(o.matrixWorld)]) {
    const nm=new T.Matrix3().getNormalMatrix(m);
    for (let i=0;i<normal.count;i++) {
      a.fromBufferAttribute(normal,i);
      fehler=Math.max(fehler,Math.abs(a.length()-1));
      a.applyNormalMatrix(nm);
      assert.ok(Math.abs(a.length()-1)<1e-6,o.name);
      if (!tangent) continue;
      b.fromBufferAttribute(tangent,i);
      assert.ok(Math.abs(b.length()-1)<1e-6 && Math.abs(tangent.getW(i))===1,o.name);
      b.transformDirection(m);
      assert.ok(Math.abs(b.length()-1)<1e-6 && Math.abs(a.dot(b))<1e-6,o.name);
    }
    const punkt=(p:T.Vector3,i:number)=>p.fromBufferAttribute(position,g.index?.getX(i)??i).applyMatrix4(m);
    for (let i=0;i<(g.index?.count??position.count);i+=3) {
      punkt(a,i);
      const mm2=punkt(b,i+1).sub(a).cross(punkt(c,i+2).sub(a)).length()*5e5;
      assert.ok(Number.isFinite(mm2) && mm2>0,o.name);
      if (m===o.matrixWorld) flaeche=Math.min(flaeche,mm2);
    }
  }
  assert.ok(fehler < (gepackt ? .002 : 1e-6),o.name);
  return {fehler,flaeche};
}

for (let stufe=0; stufe<=3; ++stufe) {
  const daten = readFileSync('public'+feinePfad('klinge',stufe));
  const original = bereiteFein((await lader.parseAsync(Uint8Array.from(daten).buffer,'')).scene);
  original.updateMatrixWorld(true);
  const klinge = original.clone();
  const loese = klingeInScheide(klinge);
  klinge.updateMatrixWorld(true);
  const scheide = baueScheide(stufe);
  const {geometry, material} = scheide;
  const leder=pruefeNetz(scheide);
  assert.ok(material.roughness>=.79 && material.metalness===0);
  let vorher=0, nachher=0, minimum=Infinity, rau=Infinity;
  original.traverse(o=>{
    if (!(o instanceof T.Mesh)) return;
    vorher=Math.max(vorher,pruefeNetz(o,true).fehler);
    rau=Math.min(rau,griffrauheit(o));
    if (/Steel/.test(o.material.name)) assert.equal(o.material.anisotropy,.6);
  });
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
    const {fehler,flaeche}=pruefeNetz(n);
    nachher=Math.max(nachher,fehler);
    minimum=Math.min(minimum,flaeche);
    const stoff:T.MeshStandardMaterial=n.material;
    assert.ok(stoff.roughnessMap && stoff.metalnessMap && stoff.normalMap && stoff.normalScale.y===1);
    const stahl=stoff instanceof T.MeshPhysicalMaterial;
    if (stahl) assert.equal(stoff.anisotropy,0);
    const shader={fragmentShader:T.ShaderLib[stahl?'physical':'standard'].fragmentShader};
    stoff.onBeforeCompile(shader as Parameters<typeof stoff.onBeforeCompile>[0],null as never);
    const nachKarten=shader.fragmentShader.split('#include <metalnessmap_fragment>')[1];
    assert.match(nachKarten,/roughnessFactor = max\(roughnessFactor, 0\.45\);/);
    assert.match(nachKarten,/metalnessFactor = min\(metalnessFactor, 0\.6\);/);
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
  loese();
  console.log(`Kleinste Rauheit am Griff (Stichprobe) ${rau.toFixed(3)} → ${Math.max(rau,.45).toFixed(3)}`);
  console.log(`Normalenfehler ${vorher.toExponential(3)} → ${nachher.toExponential(3)}, kleinste Fläche Klinge/Scheide ${minimum.toFixed(5)}/${leder.flaeche.toFixed(5)} mm²`);
  console.log(`Lenker ${stufe} · Scheide ${zahl} Dreiecke, ${(zugabe*1000).toFixed(2)} mm über die Spitze`);
}
