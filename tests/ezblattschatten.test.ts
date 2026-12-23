/** D300: Die Schattenvorbereitung darf die Nadel-Deckung nicht auf 0,5 abschneiden. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { anteilFuer, baueLaubkarten, uebertrageKronenAlpha } from '../src/world/laubkarten.js';
import { setzeAlphaMips } from '../src/world/alphamips.js';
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

// Der Farbpass faltet die Instanzmatrix einmal in die Hüllnormale. Die
// Einzelkarten, Deckung und Lage aller vier Projektionspunkte bleiben erhalten.
THREE.TextureLoader.prototype.load = () => textur;
try {
  const neu = baueLaubkarten(huelle, 'laub', 17, 0.01, 100, true);
  const normalmatrix = new THREE.Matrix3(), normal = new THREE.Vector3(), feldnormal = new THREE.Vector3();
  let fehler = 0;
  for (let i = 0; i < neu.mesh.children.length; i++) {
    const aktuell = neu.mesh.children[i] as THREE.InstancedMesh;
    const alt = karten.mesh.children[i] as THREE.InstancedMesh;
    assert.deepEqual(aktuell.geometry.getAttribute('position').array, alt.geometry.getAttribute('position').array);
    assert.deepEqual(aktuell.geometry.index?.array, alt.geometry.index?.array);
    assert.deepEqual(aktuell.instanceMatrix.array, alt.instanceMatrix.array);
    assert.deepEqual(aktuell.instanceColor?.array, alt.instanceColor?.array);
    for (let j = 0; j < alt.instanceMatrix.count; j++) {
      alt.getMatrixAt(j, m);
      normalmatrix.getNormalMatrix(m);
      normal.fromBufferAttribute(alt.geometry.getAttribute('aHuelle'), j).applyNormalMatrix(normalmatrix);
      feldnormal.fromBufferAttribute(aktuell.geometry.getAttribute('aHuelle'), j).normalize();
      fehler = Math.max(fehler, normal.distanceTo(feldnormal));

    }
  }
  assert.ok(fehler < 2e-7, `Abweichung der Einheitsnormalen: ${fehler}`);
  console.log(`Kronenfarbe: ${geprueft * 4} gleiche Ecken; maximale Normalenabweichung ${fehler}.`);
  neu.dispose();
} finally {
  THREE.TextureLoader.prototype.load = laden;
}
karten.dispose(); huelle.dispose(); tiefe.dispose(); textur.dispose();

// Jede Stufe behält ihren ursprünglichen Alpha-Testwert. Die Farbkanäle
// variieren unabhängig, damit versehentlich kopiertes Rot ebenfalls auffällt.
const farbatlas = new THREE.DataTexture();
farbatlas.mipmaps = [
  { width: 2, height: 2, data: Uint8Array.from([7,1,9,0, 8,1,9,114, 9,1,9,128, 10,1,9,255]) },
  { width: 1, height: 1, data: Uint8Array.from([18,5,19,131]) },
];
farbatlas.flipY = false;
farbatlas.wrapT = THREE.RepeatWrapping;
farbatlas.minFilter = THREE.LinearMipmapLinearFilter;
farbatlas.magFilter = THREE.LinearFilter;
farbatlas.anisotropy = 4;
const schattenatlas = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
uebertrageKronenAlpha(farbatlas, schattenatlas);
const mips = schattenatlas.mipmaps as { width: number; height: number; data: Uint8Array }[];
assert.deepEqual(mips.map(s => [s.width, s.height, ...s.data]), [[2,2,0,114,128,255], [1,1,131]]);
assert.equal(schattenatlas.image, mips[0]);
assert.equal(schattenatlas.anisotropy, farbatlas.anisotropy);
assert.equal(schattenatlas.wrapT, farbatlas.wrapT);
assert.equal(schattenatlas.minFilter, farbatlas.minFilter);
assert.equal(schattenatlas.magFilter, farbatlas.magFilter);
assert.equal(schattenatlas.generateMipmaps, false);
assert.equal(schattenatlas.colorSpace, THREE.NoColorSpace);
farbatlas.dispose(); schattenatlas.dispose();
console.log('Kronenschatten: Alpha und Filter auf beiden Mipstufen geprüft.');

// Bei globaler Skalierung verschwindet hier der lichte Zweig vollständig.
// Die Nachbarkachel mit dichterem Laub hat in jeder Gruppe ein höheres Alpha-Mittel.
const roheKacheln = [
  [[255, 30, 30, 30], [220, 24, 24, 24], [200, 20, 20, 20], [180, 16, 16, 16]],
  [[210, 210, 210, 10], [198, 198, 198, 6], [176, 176, 176, 0], [134, 134, 134, 0]],
];
const roh = new Uint8Array(8 * 4 * 4);
for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
  const kachel = roheKacheln[Math.floor(x / 4)];
  roh[(y * 8 + x) * 4 + 3] = kachel[Math.floor(y / 2) * 2 + Math.floor(x % 4 / 2)][y % 2 * 2 + x % 2];
}
const deckungJeKachel = (atlas?: [number, number]) => {
  const t = new THREE.DataTexture();
  setzeAlphaMips(t, roh, 8, 4, { schwelle: 0.45, stufen: 2, atlas });
  const mip = t.mipmaps[1] as { data: Uint8Array };
  const anzahl = [0, 0];
  for (let i = 0; i < 8; i++) if (mip.data[4 * i + 3] >= 115) anzahl[Math.floor(i % 4 / 2)]++;
  t.dispose();
  return anzahl;
};
assert.deepEqual(deckungJeKachel(), [0, 3]);
assert.deepEqual(deckungJeKachel([2, 1]), [1, 3]);
console.log('Kronenatlas: Lichter Zweig und dichtes Laub behalten ihre eigene Deckung.');
