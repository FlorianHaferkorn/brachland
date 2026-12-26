/** D300: Die Schattenvorbereitung darf die Nadel-Deckung nicht auf 0,5 abschneiden. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { anteilFuer, baueLaubkarten, uebertrageKronenAlpha, zeichneKronensicht, kronenschatten } from '../src/world/laubkarten.js';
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
  farbkamera.userData.flutlaub = true;
  farbpass();
  assert.equal(f.count, Math.max(1, Math.round(.25 * lod)), 'Ferne Karten im Flutspiegel');
  farbende();
  delete farbkamera.userData.flutlaub;
  assert.equal(f.count, lod, 'Das Hauptbild behält die volle Entfernungsstufe');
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
  // D572: Paket ohne Rundung. Identische Eingabedaten und identische
  // sichtbare Instanzzahl auch nach einem Wechsel von Farbe zu Schatten.
  const ort = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const mitPaket = (licht: boolean) => {
    const search = '?kronenpaket=1&kronenlicht=' + Number(licht);
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { search } });
    try { return baueLaubkarten(huelle, 'laub', 17, 0.01, 100, true); }
    finally {
      if (ort) Object.defineProperty(globalThis, 'location', ort);
      else Reflect.deleteProperty(globalThis, 'location');
    }
  };
  const paket = mitPaket(false);
  assert.equal(paket.anzahl, neu.anzahl);
  assert.equal(paket.mesh.children.length, neu.mesh.children.length);
  const auge = new THREE.PerspectiveCamera(60, 1, .1, 500);
  for (let i = 0; i < neu.mesh.children.length; i++) {
    const alt = neu.mesh.children[i] as THREE.InstancedMesh;
    const f = paket.mesh.children[i];
    assert(f instanceof THREE.Mesh && f.geometry instanceof THREE.InstancedBufferGeometry);
    const geo = f.geometry, spalten = geo.getAttribute('aKarte');
    assert.equal(spalten.itemSize, 9);
    assert.equal(spalten.count, alt.count);
    assert.deepEqual(geo.boundingSphere, alt.boundingSphere);
    assert.deepEqual(geo.boundingBox, alt.boundingBox);
    assert.deepEqual(geo.getAttribute('color').array, alt.instanceColor?.array);
    assert.deepEqual(geo.getAttribute('normal').array, alt.geometry.getAttribute('normal').array);
    for (const name of ['position','uv','aHuelle','aKachel']) {
      assert.deepEqual(geo.getAttribute(name)?.array, alt.geometry.getAttribute(name)?.array);
    }
    for (let j = 0; j < alt.count; j++) {
      alt.getMatrixAt(j,m);
      const e = m.elements;
      assert.deepEqual(Array.from(spalten.array.slice(j*9,j*9+9)), [e[0],e[1],e[2],e[4],e[5],e[6],e[12],e[13],e[14]]);
    }
    assert(f.customDepthMaterial);
    assert.match(shader(f.material).vertexShader, /aKarte \* vec3/);
    assert.match(shader(f.customDepthMaterial).vertexShader, /aKarte \* vec3/);
    assert.equal(shader(f.material).fragmentShader, shader(alt.material as THREE.Material).fragmentShader);
    for (const z of [1, 110, -5, 50]) {
      auge.position.z = z;
      auge.updateMatrixWorld();
      for (const o of [alt, f]) o.onBeforeRender(zeichner, szene, auge, o.geometry, o.material as THREE.Material, gruppe);
      assert.equal(geo.instanceCount, alt.count);
      for (const o of [alt, f]) o.onAfterRender(zeichner, szene, auge, o.geometry, o.material as THREE.Material, gruppe);
      for (const o of [alt, f]) o.onBeforeShadow(zeichner, szene, kamera, auge, o.geometry, tiefe, gruppe);
      assert.equal(geo.instanceCount, alt.count);
      for (const o of [alt, f]) o.onAfterShadow(zeichner, szene, kamera, auge, o.geometry, tiefe, gruppe);
      assert.equal(geo.instanceCount, alt.count);
    }
  }
  console.log(`Kronenpaket: ${paket.anzahl} identische Kartentransformationen, Farben und Passwechsel.`);
  // D573. Bei abgewandter Hüllnormale entfällt nur die direkte Sonne. Der
  // Alpha-Test, die PBR-Beleuchtung und der Schattenpass bleiben identisch.
  const licht = mitPaket(true);
  const alt = paket.mesh.children[0], aktuell = licht.mesh.children[0];
  assert(alt instanceof THREE.Mesh && aktuell instanceof THREE.Mesh);
  assert(alt.material instanceof THREE.MeshStandardMaterial && aktuell.material instanceof THREE.MeshStandardMaterial);
  assert(alt.customDepthMaterial && aktuell.customDepthMaterial);
  for (const name of ['aHuelle','color']) {
    const attribut: THREE.BufferAttribute | THREE.InterleavedBufferAttribute = aktuell.geometry.getAttribute(name);
    assert(attribut instanceof THREE.InstancedBufferAttribute);
    assert.equal(attribut.meshPerAttribute, 1);
    assert.deepEqual(attribut.array, alt.geometry.getAttribute(name).array);
  }
  const standard = (material: THREE.Material) => {
    const quelle = { ...THREE.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(quelle as Parameters<THREE.Material['onBeforeCompile']>[0], zeichner);
    return quelle;
  };
  const a = standard(alt.material), b = standard(aktuell.material);
  assert.notEqual(alt.material.customProgramCacheKey(), aktuell.material.customProgramCacheKey());
  assert.equal(alt.material.roughness, aktuell.material.roughness);
  assert.equal(alt.material.alphaTest, aktuell.material.alphaTest);
  assert.equal(alt.material.alphaToCoverage, aktuell.material.alphaToCoverage);
  assert.equal(shader(alt.customDepthMaterial).vertexShader, shader(aktuell.customDepthMaterial).vertexShader);
  assert.equal(shader(alt.customDepthMaterial).fragmentShader, shader(aktuell.customDepthMaterial).fragmentShader);
  assert.match(a.fragmentShader, /normal = normalize\(vNormal\)/);
  assert.equal(a.vertexShader, b.vertexShader);
  const anfang = 'if (dot(geometryNormal, directionalLight.direction) > 0.0) {';
  const ab = b.fragmentShader.indexOf(anfang);
  const schatten = b.fragmentShader.indexOf('getShadow( directionalShadowMap', ab);
  const direkt = b.fragmentShader.indexOf('RE_Direct( directLight', schatten);
  assert.ok(ab > 0 && schatten > ab && direkt > schatten);
  const ende = b.fragmentShader.indexOf('\n}', direkt);
  // Bis auf die Abfrage muss der komplette Shader des alten Pfads erhalten sein.
  assert.equal(b.fragmentShader.slice(0,ab) + b.fragmentShader.slice(ab+anfang.length+1,ende)
    + b.fragmentShader.slice(ende+2), a.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin));
  assert.ok(b.fragmentShader.indexOf('uDurchlass * rueck') > ende);
  assert.match(THREE.ShaderChunk.lights_physical_pars_fragment, /irradiance = dotNL \* directLight.color/);
  console.log('Kronenlicht: direkte Sonne bedingt, PBR-Lichtsumme, Durchlicht und Schattenprogramme erhalten.');
  licht.dispose();
  paket.dispose();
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

// D567. Jede Teilgruppe muss dieselben Karten wie der bisherige Zufallspräfix
// zeichnen. Prüfe wirklich eine Aufteilung, bei Tageslicht und nach LOD-Wechseln.
function kronenprobe(teilen: boolean, frueh = true, buendel = false) {
  THREE.TextureLoader.prototype.load = () => textur;
  const alt = Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:{search:'?laubteile='+Number(teilen)+'&laubfrueh='+Number(frueh)+'&laubbuendel='+Number(buendel)}});
  try { return baueLaubkarten(huelle, 'laub', 91, .35, 100); }
  finally {
    THREE.TextureLoader.prototype.load = laden;
    if (alt) Object.defineProperty(globalThis,'location',alt);
    else Reflect.deleteProperty(globalThis,'location');
  }
}
const ganz = kronenprobe(false), geteilt = kronenprobe(true);
assert(geteilt.mesh.children.length > ganz.mesh.children.length);
function auswahl(k: typeof ganz, abstand: number) {
  k.mesh.scale.setScalar(100);
  k.mesh.updateMatrixWorld(true);
  const blick = new THREE.PerspectiveCamera(135,1,.1,600);
  blick.position.set(0,abstand,0);
  blick.lookAt(0,0,0);
  blick.updateMatrixWorld();
  const ids = [];
  for (const f of k.mesh.children) {
    assert(f instanceof THREE.InstancedMesh);
    f.onBeforeRender(zeichner, szene, blick, f.geometry, f.material, gruppe);
    for(let i=0;i<f.count;i++) {
      f.getMatrixAt(i,m);
      ids.push(m.elements[12]+','+m.elements[14]);
    }
    f.onAfterRender(zeichner, szene, blick, f.geometry, f.material, gruppe);
  }
  return ids.sort();
}
const kompakt = kronenprobe(true,true,true);
assert(kompakt.mesh.children.length < geteilt.mesh.children.length);
for (const d of [32,48,93,185,42]) {
  const erwartet = auswahl(ganz,d);
  assert.deepEqual(auswahl(geteilt,d),erwartet);
  assert.deepEqual(auswahl(kompakt,d),erwartet);
}
console.log(`Kronenbündel: ${geteilt.mesh.children.length} → ${kompakt.mesh.children.length} Felder, identische Karten bei fünf Abständen.`);
ganz.dispose(); geteilt.dispose();

// D568. Erst der Spiegel, dann der Sonnenwurf, zuletzt die Hauptkamera.
// Im Spiegel verworfene Felder müssen die Schatten-LOD trotzdem übernehmen.
const spaet = kronenprobe(true, false), frueh = kronenprobe(true);
const spiegel = new THREE.PerspectiveCamera(26, 1, .2, 400);
const haupt = new THREE.PerspectiveCamera(42, 16/9, .2, 400);
const sonne = new THREE.OrthographicCamera(-36, 36, 30, -30, .1, 400);
const fenster = spiegel.clone();
fenster.setViewOffset(720,720,200,200,320,320);
const ansicht = (k: THREE.Camera) => {
  k.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(m.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse));
};
const kosten = new Map([[spaet,[0,0,0]], [frueh,[0,0,0]], [kompakt,[0,0,0]]]);
const ort = new THREE.Vector3();
function durchgang(k: typeof ganz, auge: THREE.Camera, pass: number, karten?: string[]) {
  const sicht = ansicht(auge);
  const fenster: THREE.Frustum = auge.userData.laubSpiegelsicht ?? sicht;
  return k.mesh.children.map(f => {
    assert(f instanceof THREE.InstancedMesh);
    if (!f.intersectsFrustum(sicht)) return 0;
    kosten.get(k)![pass]++;
    if (auge === sonne) f.onBeforeShadow(zeichner, szene, haupt, sonne, f.geometry, tiefe, gruppe);
    else f.onBeforeRender(zeichner, szene, auge, f.geometry, f.material, gruppe);
    const n = f.count;
    // Ein Bündel darf außen zusätzliche Karten einreichen. Innerhalb des
    // tatsächlichen Bildfensters müssen die Saatpunkte übereinstimmen.
    if (karten) for (let i=0; i<n; i++) {
      f.getMatrixAt(i,m);
      ort.setFromMatrixPosition(m).applyMatrix4(f.matrixWorld);
      if (fenster.containsPoint(ort)) karten.push(m.elements[12]+','+m.elements[14]);
    }
    if (auge === sonne) f.onAfterShadow(zeichner, szene, haupt, sonne, f.geometry, tiefe, gruppe);
    else f.onAfterRender(zeichner, szene, auge, f.geometry, f.material, gruppe);
    return n;
  });
}
for (let schritt = 0; schritt < 16; schritt++) {
  for (const k of [spaet,frueh,kompakt]) {
    k.mesh.scale.setScalar(100);
    k.mesh.rotation.y = Math.floor(schritt / 4) * .32;
    k.mesh.position.x = Math.floor(schritt / 5) * 7;
    k.mesh.updateMatrixWorld(true);
  }
  const x = schritt * 6 - 50;
  spiegel.position.set(x,-(schritt % 4) * 35 - 30,0);
  spiegel.lookAt(x,0,0);
  fenster.position.copy(spiegel.position);
  fenster.quaternion.copy(spiegel.quaternion);
  spiegel.userData.laubSpiegelsicht = ansicht(fenster);
  haupt.position.set(-x,22,10);
  haupt.lookAt(-x,0,0);
  sonne.position.set(-x,150,0);
  sonne.lookAt(-x,0,0);
  for (const [i,auge] of [spiegel,sonne,haupt].entries()) {
    const alt: string[] = [], neu: string[] = [];
    assert.deepEqual(durchgang(frueh,auge,i,alt), durchgang(spaet,auge,i));
    durchgang(kompakt,auge,i,neu);
    assert.deepEqual(neu.sort(),alt.sort());
  }
}
const vorherAnzahl = kosten.get(spaet)!, nachherAnzahl = kosten.get(frueh)!;
assert.ok(nachherAnzahl.every((n,i) => n > 0 && n < vorherAnzahl[i]));
console.log(`Kronenfelder Spiegel/Schatten/Hauptbild: ${vorherAnzahl} → ${nachherAnzahl}, identische Karten je Teilfeld.`);
const buendelAnzahl = kosten.get(kompakt)!;
assert.ok(buendelAnzahl.every((n,i) => n > 0 && n < nachherAnzahl[i]));
console.log(`Kronenbündel Spiegel/Schatten/Hauptbild: ${nachherAnzahl} → ${buendelAnzahl}, identische sichtbare Mittelpunkte.`);
spaet.dispose(); frueh.dispose(); kompakt.dispose();

// D574. Three prüft die Hauptkamera zuerst, zeichnet die Sonne aber vor
// der Farbliste. Ein leerer Spiegel darf die nächste Schatten-LOD nicht ändern.
{
  const ladenVorher = THREE.TextureLoader.prototype.load;
  const ort = Object.getOwnPropertyDescriptor(globalThis,'location');
  function probe(verbund = false) {
    Object.defineProperty(globalThis,'location',{configurable:true,value:{search:'?kronenpaket=1&laubteile=1&laubbuendel=1&laubpuffer='+Number(verbund)}});
    THREE.TextureLoader.prototype.load = () => textur;
    try { return baueLaubkarten(huelle,'laub',91,.35,100,true); }
    finally {
      THREE.TextureLoader.prototype.load=ladenVorher;
      if (ort) Object.defineProperty(globalThis,'location',ort);
      else Reflect.deleteProperty(globalThis,'location');
    }
  }
  const ohne=probe(), mit=probe(), gepackt=probe(true);
  assert.equal(gepackt.mesh.children.length,mit.mesh.children.length);
  for (const [i,feld] of gepackt.mesh.children.entries()) {
    const vorher = mit.mesh.children[i];
    assert(feld instanceof THREE.Mesh && vorher instanceof THREE.Mesh);
    const karte = feld.geometry.getAttribute('aKarte');
    assert(karte instanceof THREE.InterleavedBufferAttribute && karte.data instanceof THREE.InstancedInterleavedBuffer);
    assert.equal(karte.data.stride,16);
    for (const name of ['aKarte','aHuelle','color','aKachel']) {
      const alt: THREE.BufferAttribute | undefined = vorher.geometry.getAttribute(name);
      const neu: THREE.InterleavedBufferAttribute | undefined = feld.geometry.getAttribute(name);
      if (!alt) { assert.equal(neu,undefined); continue; }
      assert(neu instanceof THREE.InterleavedBufferAttribute && neu.data === karte.data);
      assert.equal(neu.count,alt.count);
      assert.equal(neu.itemSize,alt.itemSize);
      for (let j=0; j<neu.count; j++) for (let k=0; k<neu.itemSize; k++)
        assert.equal(neu.array[j*16+neu.offset+k],alt.array[j*alt.itemSize+k]);
    }
  }
  let eingespart=0;
  function zeichne(k: typeof mit, schnell: boolean) {
    const mengen: number[][] = [];
    const gl = { render(_s: THREE.Scene, auge: THREE.Camera) {
      const sicht=ansicht(auge);
      const farbe=k.mesh.children.map(f=>f.intersectsFrustum(sicht));
      function reihe(wurf: boolean) {
        const licht=ansicht(sonne);
        if (schnell && wurf) kronenschatten.add(licht);
        sonne.userData.werfersicht=licht;
        const anzahl=k.mesh.children.map((f,i)=>{
          assert(f instanceof THREE.Mesh && f.geometry instanceof THREE.InstancedBufferGeometry);
          if (!(wurf ? f.intersectsFrustum(licht) : farbe[i])) return 0;
          if (k !== gepackt) eingespart+=schnell?-1:1;
          if (wurf) f.onBeforeShadow(zeichner,szene,haupt,sonne,f.geometry,tiefe,gruppe);
          else f.onBeforeRender(zeichner,szene,auge,f.geometry,f.material,gruppe);
          const n=f.geometry.instanceCount;
          if (wurf) f.onAfterShadow(zeichner,szene,haupt,sonne,f.geometry,tiefe,gruppe);
          else f.onAfterRender(zeichner,szene,auge,f.geometry,f.material,gruppe);
          return n;
        });
        kronenschatten.delete(licht);
        mengen.push(anzahl);
      }
      if (auge===haupt) reihe(true);
      reihe(false);
    }};
    for (const kamera of [spiegel,haupt]) {
      if (schnell) zeichneKronensicht(gl as unknown as THREE.WebGLRenderer,szene,kamera);
      else gl.render(szene,kamera);
    }
    return mengen;
  }
  for (let i=0;i<24;i++) {
    for (const k of [ohne,mit,gepackt]) {
      k.mesh.scale.setScalar(100);
      k.mesh.rotation.y=i*.16;
      k.mesh.updateMatrixWorld(true);
    }
    spiegel.position.set(6*i-60,-25-(i%3)*31,0);
    spiegel.lookAt(6*i-60,0,0);
    fenster.position.copy(spiegel.position); fenster.quaternion.copy(spiegel.quaternion);
    spiegel.userData.laubSpiegelsicht=ansicht(fenster);
    haupt.position.set(60-6*i,25,10);
    haupt.lookAt(60-6*i,0,0);
    sonne.position.set(60-6*i,120,0);
    sonne.lookAt(60-6*i,0,0);
    const erwartet=zeichne(ohne,false);
    assert.deepEqual(zeichne(mit,true),erwartet);
    assert.deepEqual(zeichne(gepackt,true),erwartet);
  }
  assert.ok(eingespart>0);
  ohne.dispose(); mit.dispose(); gepackt.dispose();
  console.log('Identische Blattzahl je Feld und Durchgang, eingesparte Aufrufe:',eingespart);
}
