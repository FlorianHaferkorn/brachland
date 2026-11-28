/** D300: Die Schattenvorbereitung darf die Nadel-Deckung nicht auf 0,5 abschneiden. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { anteilFuer, baueLaubkarten } from '../src/world/laubkarten.js';
import { begrenzeSonnenwerfer } from '../src/scenes/sonnenschatten.js';
import { bewahreEzBlattschatten, ergaenzeEzLaublicht, ergaenzeEzRinde } from '../src/world/ezlaubmaterial.js';

const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera();
const zeichner = {} as THREE.WebGLRenderer;
let pruefungen = 0;
for (const schwelle of [0.3, 0.5]) {
  const material = new THREE.MeshPhongMaterial({ alphaTest: schwelle, alphaToCoverage: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  const originalTiefe = new THREE.MeshDepthMaterial({ alphaTest: schwelle });
  mesh.customDepthMaterial = originalTiefe;
  bewahreEzBlattschatten(mesh);
  // WebGLShadowMap kann eine eigene Tiefenmaterial-Variante verwenden.
  const gezeichneteTiefe = originalTiefe.clone();
  // three.js setzt bei Alpha-to-Coverage unmittelbar vor onBeforeShadow stets 0,5.
  gezeichneteTiefe.alphaTest = 0.5;
  mesh.onBeforeShadow(zeichner, szene, kamera, kamera, mesh.geometry, gezeichneteTiefe, new THREE.Group());
  assert.equal(gezeichneteTiefe.alphaTest, schwelle, 'Gezeichnete Schattendeckung folgt der Quellschwelle'); pruefungen++;
  assert.equal(gezeichneteTiefe.alphaToCoverage, false, 'Schattenziel hat keine Multisamples'); pruefungen++;
  assert.equal(material.alphaTest, schwelle, 'Farbmaterial behält seine Schwelle'); pruefungen++;
  assert.equal(originalTiefe.alphaTest, schwelle, 'Ungezeichnete Tiefenquelle bleibt erhalten'); pruefungen++;
  mesh.geometry.dispose(); material.dispose(); originalTiefe.dispose(); gezeichneteTiefe.dispose();
}
const blatt = new THREE.MeshPhongMaterial(), altesBlatt = new THREE.MeshPhongMaterial(), rinde = new THREE.MeshPhongMaterial();
ergaenzeEzLaublicht(blatt, true, undefined, true);
ergaenzeEzLaublicht(altesBlatt, true);
ergaenzeEzRinde(rinde);
const shader = (material: THREE.Material) => {
  const quelle = { ...THREE.ShaderLib.phong, uniforms: {} };
  material.onBeforeCompile(quelle as Parameters<THREE.Material['onBeforeCompile']>[0], zeichner);
  return quelle;
};
const kronentiefe = shader(blatt), vorher = shader(altesBlatt), relief = shader(rinde);
assert.match(kronentiefe.vertexShader, /vEzKronentiefe = aEzKronentiefe/); pruefungen++;
assert.match(kronentiefe.fragmentShader, /\* vEzKronentiefe/); pruefungen++;
assert.doesNotMatch(vorher.vertexShader, /aEzKronentiefe/); pruefungen++;
assert.notEqual(blatt.customProgramCacheKey(), altesBlatt.customProgramCacheKey()); pruefungen++;
assert.match(relief.fragmentShader, /texture2D\(map, vMapUv\)\.a/); pruefungen++;
assert.doesNotMatch(relief.fragmentShader, /uniform sampler2D uEzRinde/); pruefungen++;
for (const m of [blatt, altesBlatt, rinde]) m.dispose();
console.log(`${pruefungen} EZ-Blattschattenprüfungen bestanden.`);

// Ein Baum hinter der Spielkamera kann die Fassade davor beschatten. Alle
// Werfer entlang solcher Lichtstrahlen bleiben erhalten, auch nach dem Schwenk.
const licht = new THREE.DirectionalLight();
licht.position.set(-50, 70, 30);
licht.updateMatrixWorld();
licht.shadow.camera.left = licht.shadow.camera.bottom = -120;
licht.shadow.camera.right = licht.shadow.camera.top = 120;
licht.shadow.camera.updateProjectionMatrix();
const blick = new THREE.PerspectiveCamera(55, 16 / 9, 0.2, 150);
blick.position.set(0, 3, 6);
const abbauen = begrenzeSonnenwerfer(licht);
const aktualisiere = licht.shadow.updateMatrices as (quelle: THREE.DirectionalLight, kamera: THREE.Camera) => void;
const sonnenrichtung = licht.position.clone().normalize();
for (const winkel of [0, 1, 2, 3]) {
  blick.rotation.y = winkel;
  blick.updateMatrixWorld();
  aktualisiere.call(licht.shadow, licht, blick);
  const sicht = licht.shadow.getFrustum(), unbeschnitten = sicht.clone();
  let ausserSicht = 0, verworfen = 0;
  const bild = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(blick.projectionMatrix, blick.matrixWorldInverse));
  for (const uv of [-0.99, 0, 0.99]) for (const tiefe of [0.9, 0.99]) {
    const empfaenger = new THREE.Vector3(uv, -uv, tiefe).unproject(blick);
    for (let weg = 0; weg < 80; weg += 4) {
      const h = new THREE.Sphere(empfaenger.clone().addScaledVector(sonnenrichtung, weg), 0.5);
      if (!unbeschnitten.intersectsSphere(h)) continue;
      assert.ok(sicht.intersectsSphere(h));
      assert.ok(sicht.intersectsBox(h.getBoundingBox(new THREE.Box3())));
      if (!bild.intersectsSphere(h)) ausserSicht++;
    }
  }
  for (let x = -75; x <= 75; x += 5) for (let z = -75; z <= 75; z += 5) {
    const h = new THREE.Sphere(new THREE.Vector3(x, 3, z), 1);
    if (unbeschnitten.intersectsSphere(h) && !sicht.intersectsSphere(h)) verworfen++;
  }
  assert.ok(ausserSicht > 0 && verworfen > 0);
}
abbauen();

// Eine normierte Hülle wie im Stauwehr-GLB. Nur das Bildladen braucht im
// CPU-Test einen Ersatz; Kartengröße, Instanzmatrizen und Passwechsel sind echt.
const huelle = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const laden = THREE.TextureLoader.prototype.load;
const textur = new THREE.Texture<HTMLImageElement>();
THREE.TextureLoader.prototype.load = () => textur;
const karten = (() => {
  try { return baueLaubkarten(huelle, 'laub', 17, 0.01, 100); }
  finally { THREE.TextureLoader.prototype.load = laden; }
})();
karten.mesh.scale.setScalar(100);
karten.mesh.position.set(1110, 46, 871);
karten.mesh.rotation.y = 0.3;
karten.mesh.updateMatrixWorld(true);
const m = new THREE.Matrix4(), ecke = new THREE.Vector3(), gruppe = new THREE.Group();
const tiefe = new THREE.MeshDepthMaterial();
let geprueft = 0;
for (const f of karten.mesh.children) {
  assert(f instanceof THREE.InstancedMesh && f.count > 0 && f.boundingBox);
  const voll = f.count;
  for (let i = 0; i < voll; i++) {
    f.getMatrixAt(i, m);
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) {
      assert(f.boundingBox.containsPoint(ecke.set(x, y, 0).applyMatrix4(m)), 'jede Kartenecke in der Feldbox');
    }
  }
  const box = f.boundingBox.clone().applyMatrix4(f.matrixWorld), mitte = box.getCenter(new THREE.Vector3());
  const farbkamera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  farbkamera.position.copy(mitte).add(new THREE.Vector3(0, 10, 90));
  farbkamera.lookAt(mitte); farbkamera.updateMatrixWorld();
  const farbpass = () => f.onBeforeRender(zeichner, szene, farbkamera, f.geometry, f.material, gruppe);
  const farbende = () => f.onAfterRender(zeichner, szene, farbkamera, f.geometry, f.material, gruppe);
  farbpass();
  const lod = Math.max(1, Math.round(voll * anteilFuer(
    f.boundingSphere!.center.clone().applyMatrix4(f.matrixWorld).distanceTo(farbkamera.position))));
  assert.equal(f.count, lod);
  farbende();
  // Blick weg von der linken Boxseite. Die alte Kugel schneidet den Blick
  // weiterhin; deshalb ruft der Renderer vor diesem Schattenwurf den Hook auf.
  const sonne = new THREE.OrthographicCamera(-150, 150, 150, -150, 0.01, 500);
  sonne.position.set(box.min.x - 1, mitte.y, mitte.z);
  sonne.lookAt(sonne.position.clone().add(new THREE.Vector3(-1, 0, 0))); sonne.updateMatrixWorld();
  const schattensicht = new THREE.Frustum().setFromProjectionMatrix(m.multiplyMatrices(sonne.projectionMatrix, sonne.matrixWorldInverse));
  assert(schattensicht.intersectsObject(f) && !schattensicht.intersectsBox(box));
  f.onBeforeShadow(zeichner, szene, farbkamera, sonne, f.geometry, tiefe, gruppe);
  assert.equal(f.count, 0);
  f.onAfterShadow(zeichner, szene, farbkamera, sonne, f.geometry, tiefe, gruppe);
  assert.equal(f.count, lod, 'Schattenpass stellt den LOD-Bestand wieder her');
  sonne.lookAt(mitte); sonne.updateMatrixWorld();
  f.onBeforeShadow(zeichner, szene, farbkamera, sonne, f.geometry, tiefe, gruppe);
  assert.equal(f.count, lod, 'nach Kameradrehung sind die Karten im Schattenbild');
  f.onAfterShadow(zeichner, szene, farbkamera, sonne, f.geometry, tiefe, gruppe);
  farbpass(); assert.equal(f.count, lod); farbende();
  geprueft += voll;
}
assert.equal(geprueft, karten.anzahl);
assert(geprueft > 0);
console.log(`${geprueft} Blattkarten: Eckgrenzen, Farb- und Schattenpass geprüft.`);
karten.dispose(); huelle.dispose(); tiefe.dispose(); textur.dispose();
