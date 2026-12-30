/** D1721 · Pflanzen und Schatten am Försterhaus unter derselben Sonne. */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
const { bildzeitAn, BILDZEIT_AN, meldePflanzenblick, sichteGehoelz } = await import('../src/world/pflanzensicht.js');
const { begrenzeSonnenwerfer, dreheSchattenmuster } = await import('../src/scenes/sonnenschatten.js');
const { SPIEGELBILD, SPIEGELSICHT } = await import('../src/world/spiegelbild.js');
const { BAUM_UEBERBLEND } = await import('../src/world/impostor.js');

function sicht(k: T.Camera, f=new T.Frustum()) {
  k.updateMatrixWorld();
  return f.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(k.projectionMatrix,k.matrixWorldInverse));
}
// WebGLRenderer.projectObject und WebGLShadowMap.renderObject gehen auch
// bei verworfenem Elternnetz zu den Kindern. Genau ein Auftrag je Gruppe.
function auswahl(g: T.InstancedMesh, f: T.Frustum, schatten=false) {
  const netze: T.InstancedMesh[] = [];
  g.updateMatrixWorld();
  g.traverseVisible(o => {
    if (o instanceof T.InstancedMesh && (!schatten || o.castShadow) &&
      (!o.frustumCulled || o.intersectsFrustum(f))) netze.push(o);
  });
  assert(netze.length <= 1);
  return netze[0];
}
function nummern(n: T.InstancedMesh) {
  return Array.from({length:n.count},(_,i) => n.instanceColor!.getX(i));
}
test('Lücken, Fernwerfer, Spiegel, Windsaum, Rückbau und Teilwechsel ohne einen Bildschritt',()=>{
  assert.equal(BILDZEIT_AN, false);
  assert(bildzeitAn(new URLSearchParams("bildzeit=1")));
  for (const s of ['', 'wildwuchs=1', 'bildzeit=0', 'bildzeit=true']) assert(!bildzeitAn(new URLSearchParams(s)));
  const kamera = new T.PerspectiveCamera(90,1,.1,200);
  const sonne = new T.DirectionalLight();
  const k = sonne.shadow.camera;
  k.left = k.bottom = -150; k.right = k.top = 150; k.updateProjectionMatrix();
  sonne.position.set(0,200,0); sonne.updateMatrixWorld();
  sonne.shadow.updateMatrices(sonne);
  const sf = sonne.shadow.getFrustum();
  const ab = meldePflanzenblick(kamera,sonne);
  const geo = new T.BoxGeometry(.1,.1,.1);
  geo.setAttribute('aWind',new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1),1));
  const orte = [[0,12],[0,-110],[10.45,-10],[0,20],[0,-5],[180,10]];
  const n = new T.InstancedMesh(geo,undefined,orte.length);
  n.castShadow = n.receiveShadow = true;
  n.customDepthMaterial = new T.MeshDepthMaterial();
  orte.forEach(([x,z],i)=>{
    n.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,z));
    n.setColorAt(i,new T.Color(i,1,1));
  });
  const matrix = n.instanceMatrix.array.slice(), vor = n.intersectsFrustum;
  const ende = new T.Vector2(50,24);
  const loese = sichteGehoelz(n,ende);
  const f = sicht(kamera), farbe = auswahl(n,f);
  assert.deepEqual(nummern(farbe),[2,4]);
  const stand = farbe.instanceMatrix.version;
  farbe.instanceMatrix.clearUpdateRanges();
  farbe.instanceColor!.clearUpdateRanges();
  n.setMatrixAt(5,new T.Matrix4().makeTranslation(240,0,10));
  n.instanceMatrix.needsUpdate = true;
  assert.equal(auswahl(n,f).instanceMatrix.version,stand,'Unsichtbarer Platz braucht keinen Upload');
  n.setMatrixAt(5,new T.Matrix4().makeTranslation(180,0,10));
  n.instanceMatrix.needsUpdate = true;
  n.setColorAt(4,new T.Color(4,.25,.5));
  n.instanceColor!.needsUpdate=true;
  assert.equal(auswahl(n,f).instanceColor!.getY(1),.25);
  assert.deepEqual(farbe.instanceColor!.updateRanges,[{start:3,count:3}]);
  assert.deepEqual(farbe.instanceMatrix.updateRanges,[]);
  const werfer = auswahl(n,sf,true);
  assert.deepEqual(nummern(werfer),[0,1,2,3,4]);
  assert.equal(werfer.customDepthMaterial,n.customDepthMaterial);
  assert.equal(werfer.geometry,farbe.geometry);
  assert.equal(farbe.material,n.material);
  assert.notEqual(farbe.instanceMatrix,werfer.instanceMatrix);
  const spiegel = kamera.clone();
  spiegel.rotation.y = Math.PI;
  assert.equal(auswahl(n,sicht(spiegel,f)),n);
  assert.deepEqual(nummern(farbe),[2,4]);
  assert.equal(auswahl(n,sicht(kamera,f)),farbe);
  assert.equal(farbe.instanceMatrix.version,stand);
  const sonnenstand = werfer.instanceMatrix.version;
  kamera.rotation.y = Math.PI;
  assert.deepEqual(nummern(auswahl(n,sicht(kamera,f))),[0,3]);
  assert.deepEqual(nummern(werfer),[0,1,2,3,4]);
  assert.equal(werfer.instanceMatrix.version,sonnenstand);
  assert.deepEqual(n.instanceMatrix.array,matrix);
  kamera.rotation.y = 0;
  ende.x = 130;
  assert.deepEqual(nummern(auswahl(n,sicht(kamera,f))),[1,2,4]);
  n.setMatrixAt(3,new T.Matrix4().makeTranslation(0,0,-10));
  n.instanceMatrix.needsUpdate = true;
  assert.deepEqual(nummern(auswahl(n,f)),[1,2,3,4]);
  n.position.z = 150;
  assert.equal(auswahl(n,f),undefined);
  n.position.z = 0;
  n.frustumCulled = false;
  assert.equal(auswahl(n,f),n);
  n.frustumCulled = true;
  ab();
  assert.equal(auswahl(n,sf,true),n);
  loese();
  assert.equal(n.intersectsFrustum,vor);
  assert.equal(n.children.length,0);
  assert.equal(n.count,orte.length);
});

test('Sonnenstrahl aus dem Rücken, Spiegel allein und wanderndes Licht',()=>{
  const kamera = new T.PerspectiveCamera(50,1,.1,100), sonne = new T.DirectionalLight();
  const ab = meldePflanzenblick(kamera,sonne), ende = begrenzeSonnenwerfer(sonne);
  const k = sonne.shadow.camera;
  k.left=k.bottom=-100; k.right=k.top=100; k.updateProjectionMatrix();
  const n = new T.InstancedMesh(new T.BoxGeometry(1,1,1),undefined,3);
  n.castShadow = true;
  for (const [i,z] of [15,-15,30].entries()) {
    n.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z));
    n.setColorAt(i,new T.Color(i,0,0));
  }
  const loese = sichteGehoelz(n,BAUM_UEBERBLEND.value);
  const spiegel = kamera.clone(); spiegel.rotation.y=Math.PI;
  sicht(spiegel,SPIEGELSICHT);
  function wurf(z:number) {
    sonne.position.set(0,1,z); sonne.updateMatrixWorld();
    (sonne.shadow.updateMatrices as (l:T.DirectionalLight,k:T.Camera)=>void)(sonne,kamera);
    return nummern(auswahl(n,sonne.shadow.getFrustum(),true));
  }
  assert.deepEqual(wurf(100),[0,1,2]);
  assert.deepEqual(wurf(-100),[1]);
  SPIEGELBILD.an.value=1;
  assert.deepEqual(wurf(-100),[0,1,2]);
  SPIEGELBILD.an.value=0;
  loese(); ende(); ab();
});

test('PCF-Drehung erhält alle fünf Schattenproben und lässt unbekannte Fassungen unberührt', () => {
  const alt = T.ShaderChunk.shadowmap_pars_fragment, neu = dreheSchattenmuster(alt);
  assert.notEqual(neu, alt);
  assert.equal(dreheSchattenmuster(neu), neu);
  const fremd = alt.replace('vogelDiskSample( 3, 5, phi )', 'andereProbe()');
  assert.equal(dreheSchattenmuster(fremd), fremd);
  for (let i=0; i<5; i++) {
    assert(neu.includes(`(scheibe * vogelDiskSample( ${i}, 5, 0.0 )) * radius`));
    const a = i * 2.399963229728653, r = Math.sqrt((i+.5)/5);
    for (let j=0; j<256; j++) {
      const t = j*Math.PI/128, c = Math.cos(t), s = Math.sin(t);
      const x = r*Math.cos(a), y = r*Math.sin(a);
      assert(Math.abs(c*x-s*y-r*Math.cos(a+t)) < 1e-12);
      assert(Math.abs(s*x+c*y-r*Math.sin(a+t)) < 1e-12);
    }
  }
});

test('Schattenlauf behält Weltkugeln und Werfer bei Schwenk, Lichtwechsel und Umbau exakt bei', () => {
  function probe(suche: string) {
    const kamera = new T.PerspectiveCamera(50,1,.1,100), sonne = new T.DirectionalLight();
    const k = sonne.shadow.camera;
    k.left = k.bottom = -100; k.right = k.top = 100; k.updateProjectionMatrix();
    const f = sonne.shadow.getFrustum(), vorher = f.intersectsObject;
    const loese = begrenzeSonnenwerfer(sonne,undefined,suche);
    const geo = new T.BoxGeometry(1,1,1);
    geo.computeBoundingSphere();
    const einzel = new T.Mesh(geo), feld = new T.InstancedMesh(geo,undefined,2);
    einzel.position.z = -15;
    feld.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,15));
    feld.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,30));
    feld.computeBoundingSphere();
    const kugeln: T.Sphere[] = [], ausgabe: boolean[][] = [], zahlen: number[] = [];
    const pruefe = f.intersectsSphere;
    f.intersectsSphere = function (h) { kugeln.push(h.clone()); return pruefe.call(this,h); };
    const anwenden = T.Sphere.prototype.applyMatrix4;
    function bild(z: number) {
      kamera.updateMatrixWorld();
      sonne.position.set(0,1,z); sonne.updateMatrixWorld();
      (sonne.shadow.updateMatrices as (l:T.DirectionalLight,k:T.Camera)=>void)(sonne,kamera);
      let zahl = 0;
      T.Sphere.prototype.applyMatrix4 = function (m) { zahl++; return anwenden.call(this,m); };
      try {
        ausgabe.push([einzel,feld].map(n => { n.updateMatrixWorld(); return n.intersectsFrustum(f); }));
      } finally { T.Sphere.prototype.applyMatrix4 = anwenden; }
      zahlen.push(zahl);
    }
    bild(100); bild(100); bild(-100);
    kamera.rotation.y = Math.PI;
    bild(-100);
    einzel.scale.set(2,3,1); einzel.rotation.y = .3;
    bild(-100);
    feld.setMatrixAt(1,new T.Matrix4().makeTranslation(4,0,10));
    feld.computeBoundingSphere();
    bild(-100);
    feld.boundingSphere = null;
    bild(-100);
    loese();
    assert.equal(f.intersectsObject,vorher);
    return {zahlen, daten:{kugeln,ausgabe}};
  }
  const alt = probe(''), neu = probe('?schattenlauf=1');
  assert.deepEqual(alt.zahlen,[2,2,2,2,2,2,4]);
  assert.deepEqual(neu.zahlen,[2,0,0,0,1,1,3]);
  assert.deepEqual(neu.daten,alt.daten);
  assert.notDeepEqual(alt.daten.ausgabe[1],alt.daten.ausgabe[2]);
  assert.notDeepEqual(alt.daten.ausgabe[2],alt.daten.ausgabe[3]);
});
