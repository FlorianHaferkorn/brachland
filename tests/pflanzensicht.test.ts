/** D1724 · Aufträge an three r187 vor dem Zeichnen, ohne Browser und GPU. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { wildbasis } from './wildprobe.js';
import { Wildboden } from '../src/data/schema.js';
import { wildlader, wildlaub, duerrstaender } from '../src/scenes/wildlader.js';
import { baumdatei, istBaum, istGebuesch } from '../src/world/wildmodell.js';
import { begrenzeBaumgruppe } from '../src/world/baum.js';
import { heckenform } from '../src/scenes/Heckenform.js';

const probe = await wildbasis('oental','wildwuchs=1&bildzeit=1');
const { bildzeitAn, BILDZEIT_AN, meldePflanzenblick, sichteGehoelz } = await import('../src/world/pflanzensicht.js');
const { begrenzeSonnenwerfer, dreheSchattenmuster } = await import('../src/scenes/sonnenschatten.js');
const { SPIEGELBILD, SPIEGELSICHT } = await import('../src/world/spiegelbild.js');
const { fertigstellen } = await import('../src/world/wildwuchs.js');
const { wildsicht } = await import('../src/world/wildsicht.js');
const { scanmatrix } = await import('../src/scenes/Wildwuchs.js');
const { sichteWildpflanzen } = await import('../src/scenes/wildpuffer.js');
const { landschaftsStrauchGeometrie } = await import('../src/world/hofstrauch.js');
const { STRAUCH_BEGINN } = await import('../src/world/straucharten.js');
const { MILBINGER_TAGESLICHT } = await import('../src/world/milbingerlicht.js');
const { windAusHoehe } = await import('../src/world/windmaterial.js');
const { hoeheAufFlaeche } = await import('../src/world/lod.js');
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
  assert(BILDZEIT_AN);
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

test('Bewegte Kamera, geneigter Bestand und Einzelbaum im selben Bild',()=>{
  const kamera = new T.PerspectiveCamera(52,1.5,.1,120);
  const ende = meldePflanzenblick(kamera,new T.DirectionalLight());
  const geo = new T.BoxGeometry(.4,4,.4);
  const n = new T.InstancedMesh(geo,undefined,48);
  const m = new T.Matrix4(), viele = new T.Frustum(), rand = new T.Vector2(110,24);
  for (let i=0;i<n.count;i++) {
    const a=2*Math.PI*i/n.count;
    n.setMatrixAt(i,m.makeRotationZ(a/10).scale(new T.Vector3(1,2,.8)).setPosition(18*Math.cos(a),0,18*Math.sin(a)));
    n.setColorAt(i,new T.Color(i,1,1));
  }
  const loese = sichteGehoelz(n,rand);
  const einzeln = new T.InstancedMesh(geo,undefined,1);
  einzeln.setMatrixAt(0,m.makeTranslation(0,0,-12));
  const weg = sichteGehoelz(einzeln,rand);
  const box = new T.Box3();
  for (let grad=0;grad<360;grad++) {
    const a=grad*Math.PI/180;
    kamera.rotation.y=a;
    kamera.position.set(Math.sin(a),1,Math.cos(a));
    sicht(kamera,viele);
    n.rotation.y=-a/3;
    const da=nummern(auswahl(n,viele));
    assert(da.length>0 && da.length<n.count);
    assert.deepEqual(da,[...new Set(da)].sort((a,b)=>a-b));
    for (let i=0;i<n.count;i++) {
      n.getMatrixAt(i,m);
      box.copy(geo.boundingBox!).applyMatrix4(m.premultiply(n.matrixWorld));
      if (viele.intersectsBox(box)) assert(da.includes(i));
    }
    const einzelbild=auswahl(einzeln,viele);
    if (grad===0) assert.equal(einzelbild,einzeln);
    if (grad===180) assert.equal(einzelbild,undefined);
  }
  assert.equal(einzeln.children.length,0);
  assert(n.intersectsFrustum(new T.FrustumArray()));
  assert(n.children.every(kind=>!kind.intersectsFrustum(viele)));
  weg(); loese(); ende();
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

test('Kartenprobe mit ausgelieferten Netzen, Dreiecke gegen die alte Auswahl',async()=>{
  const karte=Wildboden.parse(JSON.parse(readFileSync('content/wildboden-oental.json','utf8')));
  const lader = new GLTFLoader();
  wildlader(lader);
  const netze = new Map<string,T.BufferGeometry>();
  // w8-neu/werte.json, start. Licht, Sichtgrenzen und Randblick sind Prüfsetzungen.
  const kamera = new T.PerspectiveCamera(55,2304/1536,.1,500);
  kamera.quaternion.set(-.1593182066142457,0,0,.987227283375627);
  const sonne = new T.DirectionalLight(), k = sonne.shadow.camera;
  k.left = k.bottom = -250; k.right = k.top = 250; k.far=700; k.updateProjectionMatrix();
  sonne.shadow.mapSize.set(4096,4096);
  const ab = meldePflanzenblick(kamera,sonne), ende = begrenzeSonnenwerfer(sonne);
  for (const [x,z] of [[1330,-215],[688,-680],[1346.55,420.43],[1486,-702]]) {
    const lauf = probe.start(karte);
    const pflanzen = fertigstellen(lauf.erweitere(x,z,132,80)).pflanzen.concat(fertigstellen(lauf.erweitere(x,z,234,120)).pflanzen);
    const {gruppen} = wildsicht(pflanzen,lauf.saum)(x,z);
    kamera.position.set(x,x===1330 ? 39.58243960522157 : hoeheAufFlaeche(probe.feld,x,z)+3,z+3.15472458478337);
    const f=sicht(kamera);
    sonne.target.position.set(x,kamera.position.y-3,z);
    sonne.position.copy(sonne.target.position).add(MILBINGER_TAGESLICHT.sonnenstand);
    sonne.target.updateMatrixWorld(); sonne.updateMatrixWorld();
    (sonne.shadow.updateMatrices as (l:T.DirectionalLight,k:T.Camera)=>void)(sonne,kamera);
    const sf=sonne.shadow.getFrustum();
    let farbe=0, altFarbe=0, tiefe=0, altTiefe=0;
    for (const g of gruppen) {
      let geo: T.BufferGeometry;
      if (istBaum(g.form) && g.stufe!=='fern') {
        const b=baumdatei(g.form,g.stufe);
        if (!netze.has(b.datei)) {
          const {scene}=await lader.parseAsync(new Uint8Array(readFileSync('public/props/'+b.datei+'.glb')).buffer,'');
          scene.updateMatrixWorld(true);
          const m=scene.getObjectByProperty('isMesh',true);
          assert(m instanceof T.Mesh);
          const netz:T.BufferGeometry=m.geometry.clone().applyMatrix4(m.matrixWorld);
          if (netz.hasAttribute('_wind')) netz.setAttribute('aWind',netz.getAttribute('_wind'));
          else windAusHoehe(netz,netz.boundingBox?.max.y??20);
          netze.set(b.datei,netz);
        }
        geo=netze.get(b.datei)!;
        if (g.form==='duerr') geo=duerrstaender(geo);
        else if (b.art==='buche') geo=wildlaub(geo,b.variante);
      } else if (istGebuesch(g.form)) {
        geo=g.form==='hasel'||g.form==='faulbaum' ? landschaftsStrauchGeometrie(STRAUCH_BEGINN+(g.form==='hasel'?1:8),g.stufe) : heckenform(g.form,g.stufe==='fern');
      } else continue;
      const n = new T.InstancedMesh(geo,undefined,g.pflanzen.length);
      n.castShadow=g.schatten;
      const ort=new T.Object3D();
      g.pflanzen.forEach((p,i)=>{
        if (istBaum(p.form)) {
          ort.position.set(p.x,p.y,p.z);
          ort.rotation.set(0,p.drehung,p.neigung??0,'YXZ');
          ort.scale.setScalar(p.faktor);
          ort.updateMatrix();
        } else scanmatrix(ort,p);
        n.setMatrixAt(i,ort.matrix);
        n.setColorAt(i,new T.Color(i,1,1));
      });
      const baum=istBaum(g.form), kosten=geo.index!.count/3;
      n.frustumCulled=baum;
      const vorher=baum ? begrenzeBaumgruppe(n,BAUM_UEBERBLEND.value) : sichteWildpflanzen(n);
      if (auswahl(n,f)) {
        (n.onBeforeRender as (...a:unknown[])=>void)(null,null,kamera);
        altFarbe+=n.count*kosten;
        (n.onAfterRender as ()=>void)();
      }
      if (g.schatten && auswahl(n,sf,true)) {
        (n.onBeforeShadow as (...a:unknown[])=>void)(null,null,kamera,k);
        altTiefe+=n.count*kosten;
        (n.onAfterShadow as ()=>void)();
      }
      vorher?.();
      const loese=sichteGehoelz(n,baum ? BAUM_UEBERBLEND.value : undefined);
      const bild=auswahl(n,f), schatten=g.schatten ? auswahl(n,sf,true) : undefined;
      farbe+=(bild?.count??0)*kosten;
      tiefe+=(schatten?.count??0)*kosten;
      for (const [pass,volumen] of [[bild,f],[schatten,sf]] as const) {
        if (volumen===sf && !g.schatten) continue;
        const da=new Map(pass ? nummern(pass).map((nr,j)=>[nr,j] as const) : []);
        const p=geo.attributes.position, v=new T.Vector3(), m=new T.Matrix4(), dreieck=new T.Box3();
        const wind=geo.attributes.aWind;
        const schutz=new T.Vector3();
        for (let i=0;i<n.count;i++) {
          n.getMatrixAt(i,m);
          if (da.has(i)) {
            const j=da.get(i)!;
            assert.deepEqual(pass!.instanceMatrix.array.slice(16*j,16*j+16),n.instanceMatrix.array.slice(16*i,16*i+16));
            continue;
          }
          if (baum && volumen===f && v.setFromMatrixPosition(m).distanceTo(kamera.position)>=BAUM_UEBERBLEND.value.x) continue;
          // Unabhängige Gegenprobe für jedes ausgelassene Dreieck in Weltmetern.
          // Auch ein Dreieck ohne einzige Ecke im Bild kann den Blick schneiden.
          const e=m.elements;
          for (let j=0;j<geo.index!.count;j+=3) {
            dreieck.makeEmpty();
            for (let k=j;k<j+3;k++) {
              const nr=geo.index!.getX(k);
              v.fromBufferAttribute(p,nr).applyMatrix4(m);
              const a=(baum ? .55 : .12)*Math.abs(wind.getX(nr));
              schutz.set(Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8]),
                Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]),
                Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10])).multiplyScalar(a);
              if (baum) schutz.addScalar(.035);
              dreieck.expandByPoint(v.sub(schutz));
              dreieck.expandByPoint(v.addScaledVector(schutz,2));
            }
            assert(!volumen.intersectsBox(dreieck),'Dreieck mit Windreserve fehlt: '+g.form);
          }
        }
      }
      loese(); n.dispose();
    }
    console.log({x,z,altFarbe,farbe,altTiefe,tiefe});
    if (x===688) assert.deepEqual([altFarbe,farbe,altTiefe,tiefe],[0,0,0,0]);
    else {
      assert(farbe < altFarbe && tiefe < altTiefe);
      // D1727. Beim Schatten zählt, was gezeichnet wird. Die Ersparnis sinkt schon,
      // wenn weniger Werfer dastehen. 48.244 ist der Wert von 0e676f2e.
      if (x===1330) assert(altFarbe-farbe>=300000 && tiefe<=48244);
    }
  }
  ende(); ab();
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
