/** D569. Distanzwechsel am Wehr im Vorwärtsgang, auf dem Rückweg und bei Kamerasprüngen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { InstancedMesh } from 'three';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?ziel=stauwehr'),configurable:true});
const {entpackeWelt} = await import('../src/world/osm.js');
const {baueHoehenfeld} = await import('../src/world/lod.js');
const {zerlegeBaender} = await import('../src/world/baender.js');
const {baueWehrsaum} = await import('../src/world/wehrsaum.js');
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
const feld = baueHoehenfeld(welt);
const {baeche} = zerlegeBaender(welt,feld);
let hauptpass = false;
const saum = baueWehrsaum(feld,baeche,true,()=>hauptpass);
const alt = baueWehrsaum(feld,baeche,false);
const teile = saum.gruppe.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh);
assert.equal(teile.length,2);
const [nah,fern] = teile;
const alle = alt.netz;
assert(alle.count>500);
assert.deepEqual(alle.instanceMatrix.array,saum.netz.instanceMatrix.array);
assert.deepEqual(alle.instanceColor!.array,saum.netz.instanceColor!.array);
const voll = nah.geometry, einfach = fern.geometry;
assert.equal(voll.index!.count,17*9);
assert.equal(einfach.index!.count,17*3);

// Nach dem Strecken bleiben je Halm ein Dreieck und zwei entartete Dreiecke.
// Farbe und Normale dürfen beim Ausschalten der Knickpunkte nicht springen.
for (const [name,ziel] of [['position','aFernOrt'],['normal','aFernNormale'],['color','aFernTon']]) {
  const b = voll.getAttribute(ziel).array, f = einfach.getAttribute(name).array;
  for (let h=0;h<17;h++) for (let j=0;j<9;j++) {
    const i = voll.index!.getX(h*9+j);
    const k = einfach.index!.getX(h*3+[0,1,2,2,1,2,2,2,2][j]);
    for (let c=0;c<3;c++) assert.equal(b[i*3+c],f[k*3+c]);
  }
}
const orte = new Map<number,number>();
const basis = alle.instanceMatrix.array;
for (let i=0;i<alle.count;i++) orte.set(basis[i*16+12]*2048+basis[i*16+14],i);
assert.equal(orte.size,alle.count);
const sichtbar = new Set<number>();
function pruefe(x:number,z:number) {
  saum.aktualisiere(x,z);
  sichtbar.clear();
  for (const teil of teile) {
    const m = teil.instanceMatrix.array;
    for (let i=0;i<teil.count;i++) {
      const px=m[i*16+12], pz=m[i*16+14];
      const id = orte.get(px*2048+pz);
      assert(id!==undefined && !sichtbar.has(id));
      sichtbar.add(id);
      for (let k=0;k<16;k++) assert.equal(m[i*16+k],basis[id*16+k]);
      for (let k=0;k<3;k++) assert.equal(teil.instanceColor!.array[i*3+k],alle.instanceColor!.array[id*3+k]);
      if (teil===fern) assert(Math.hypot(px-x,pz-z)>=30);
    }
  }
  for (let i=0;i<alle.count;i++) {
    if (!sichtbar.has(i)) assert(Math.hypot(basis[i*16+12]-x,basis[i*16+14]-z)>=90);
  }
  return nah.count*51+fern.count*17;
}
const vorher = alle.count*51;
// Der Südarm reicht jetzt bis unter den Spielstart. Für den leeren
// Vorlauf weitere 50 m stromauf beginnen, dann beide alten Blicke prüfen.
pruefe(990,888);
// Die noch leere Nahstufe einmal im Farbpass vorbereiten. Ein vorgezogener
// Tiefenpass darf den Vorlauf nicht fälschlich als erledigt markieren.
assert.equal(nah.count,0);
assert(nah.visible && !nah.frustumCulled);
Reflect.apply(nah.onAfterRender,nah,[null,{overrideMaterial:null}]);
assert(nah.visible && !nah.frustumCulled);
hauptpass = true;
Reflect.apply(nah.onAfterRender,nah,[null,{overrideMaterial:{}}]);
assert(nah.visible && !nah.frustumCulled);
Reflect.apply(nah.onAfterRender,nah,[null,{overrideMaterial:null}]);
assert(!nah.visible && nah.frustumCulled);
const spiel = pruefe(1040,888);
assert(nah.count>0 && nah.visible && nah.frustumCulled);
const wehr = pruefe(1068,867);
assert(nah.count>0 && nah.visible && nah.frustumCulled);
assert(wehr<vorher*.55 && spiel<vorher*.5);
for (let x=1000;x<1220;x+=.5) pruefe(x,852);
for (let x=1220;x>1000;x-=.75) pruefe(x,851);
console.log('Seggendreiecke je Durchgang vorher',vorher,'Wehrkamera',wehr,'Spielstart',spiel);
saum.entsorge();
alt.entsorge();

// D571. Enger Spiegelblick, Gegenseite, leere Sicht und dann wieder die
// ganze Reihe. Kein Teilbestand darf den nächsten Kamerapass ersetzen.
const {uferauswahl} = await import('../src/world/ufersicht.js');
const {BoxGeometry, Frustum, OrthographicCamera, Matrix4, Color} = await import('three');
const gruppe = new InstancedMesh(new BoxGeometry(),undefined,27);
const ort = new Matrix4(), farbe = new Color();
for (let i=0;i<27;i++) {
  gruppe.setMatrixAt(i,ort.makeTranslation(10*Math.floor(i/12),0,-5));
  gruppe.setColorAt(i,farbe.setRGB(i,0,0));
}
const ordne = uferauswahl(gruppe,1.4,.11);
ordne();
function zeige(x:number,b:number) {
  const k = new OrthographicCamera(x-b,x+b,2,-2,.1,10);
  if (!gruppe.intersectsFrustum(new Frustum().setFromProjectionMatrix(k.projectionMatrix))) return [];
  return Array.from({length:gruppe.count},(_,i)=>{
    gruppe.getColorAt(i,farbe);
    gruppe.getMatrixAt(i,ort);
    assert.equal(ort.elements[12],10*Math.floor(farbe.r/12));
    return farbe.r;
  });
}
const reihe=Array.from({length:27},(_,i)=>i);
assert.deepEqual(zeige(10,1),reihe.slice(12,24));
assert.deepEqual(zeige(20,1),reihe.slice(12));
const stand=gruppe.instanceMatrix.version;
assert.deepEqual(zeige(10,1),reihe.slice(12));
assert.deepEqual(zeige(20,1),reihe.slice(12));
assert.equal(gruppe.instanceMatrix.version,stand,'Kein erneuter Upload für das gleiche Kamerapaar');
assert.deepEqual(zeige(30,1),[]);
assert.deepEqual(zeige(10,20),reihe);
assert.deepEqual(zeige(0,1),reihe);
assert.deepEqual(zeige(0,1),reihe.slice(0,12));
gruppe.count=3;
ordne();
assert.deepEqual(zeige(10,20),reihe.slice(0,3));
gruppe.dispose();
gruppe.geometry.dispose();
