/** D1724 · Synthetische Uhr und die echten three-Attribute, keine GPU-Messung. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Color, Frustum, InstancedMesh, Matrix4, Vector3 } from 'three';
import { SPIELPAUSE } from '../src/scenes/spielbild.js';
import { bildvorrat, ordne, schreibeKarten, schreibePflanzen, sichteWildpflanzen } from '../src/scenes/wildpuffer.js';
import { KARTEN_JE_BILD, WILDPLAETZE, wildsicht } from '../src/world/wildsicht.js';
import { fertigstellen, type Wildpflanze } from '../src/world/wildwuchs.js';
import { efeuvorrat, type EfeuKarte } from '../src/world/efeukarten.js';

test('Gemeinsame Frist auch bei mehreren Aufrufern im selben Spielbild',()=>{
  let t=0;
  const v=bildvorrat(()=>t);
  function* arbeit() { for(let i=0;i<20;i++) { t+=.125; yield; } return true; }
  const a=arbeit();
  v.schritt(a,.5);
  assert.equal(t,.5);
  v.schritt(a);
  assert(t>=1.3 && t<=1.5);
  const ende=t;
  v.schritt(a);
  assert.equal(t,ende);
  SPIELPAUSE.bild++;
  assert.equal(v.schritt(a)?.value,true);
});

test('Platzwechsel und Auszug ändern nur die betroffenen Matrizen und Farben',()=>{
  const netz=new InstancedMesh(undefined,undefined,4);
  const setze=(x:number,i:number)=>{
    netz.setMatrixAt(i,new Matrix4().makeTranslation(x,0,0));
    netz.setColorAt(i,new Color(x,1,1));
  };
  const vorher=[1,2,3,4];
  schreibePflanzen(netz,vorher,setze);
  const stand=netz.instanceMatrix.version;
  schreibePflanzen(netz,fertigstellen(ordne(vorher,[2,4,3,1])),setze);
  assert.equal(netz.instanceMatrix.version,stand);
  const neu=fertigstellen(ordne(vorher,[4,3,1]));
  assert.deepEqual(neu,[1,4,3]);
  schreibePflanzen(netz,neu,setze);
  assert.equal(netz.count,3);
  assert.deepEqual(netz.instanceMatrix.updateRanges,[{start:16,count:16}]);
  assert.deepEqual(netz.instanceColor!.updateRanges,[{start:3,count:3}]);
});

test('Wildwuchs · Sichtwechsel und Teilupdate behalten Windrand, Reihenfolge und Farben',()=>{
  const mesh=new InstancedMesh(new BoxGeometry(.1,.1,.1),undefined,256);
  const liste=Array.from({length:128},(_,i)=>i===127?1.5:20+i);
  const setze=(x:number,i:number)=>{
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(x,0,0));
    mesh.setColorAt(i,new Color(x,1,1));
  };
  schreibePflanzen(mesh,liste,setze);
  mesh.castShadow=true;
  assert.equal(sichteWildpflanzen(mesh),undefined);
  mesh.castShadow=false;
  const loese=sichteWildpflanzen(mesh)!;
  const f=new Frustum().setFromProjectionMatrix(new Matrix4());
  assert(mesh.intersectsFrustum(f));
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceColor!.getX(0),1.5);
  const stand=mesh.instanceMatrix.version;
  assert(mesh.intersectsFrustum(f));
  assert.equal(mesh.instanceMatrix.version,stand);
  loese();
  const neu=liste.slice();
  neu[3]=11;
  schreibePflanzen(mesh,neu,setze);
  for(const a of [mesh.instanceMatrix,mesh.instanceColor!]) {
    assert(a.updateRanges.some(r=>r.start===0 && r.count===a.itemSize*liste.length));
    for(let i=0;i<neu.length;i++) assert.equal(a.array[a.itemSize*i+(a.itemSize===16?12:0)],neu[i]);
  }
  mesh.geometry.dispose();
});

test('Mehrere Kartenlagen teilen sich 512 Änderungen, ein gedrehter Platz kostet 64 Byte',()=>{
  const v=bildvorrat(()=>0);
  const karten=Array.from({length:300},(_,i)=>new Matrix4().makeTranslation(i,0,0));
  const netze=[0,1].map(()=>new InstancedMesh(undefined,undefined,300));
  for(const netz of netze) netz.count=0;
  const [a,b]=netze.map(netz=>schreibeKarten(netz,[],karten,v));
  assert(v.schritt(a));
  assert(!v.schritt(b));
  assert.equal(netze[0].count+netze[1].count,KARTEN_JE_BILD);
  SPIELPAUSE.bild++;
  assert(v.schritt(b));
  const m=netze[1].instanceMatrix;
  m.clearUpdateRanges();
  const neu=karten.map(k=>k.clone());
  neu[17].scale(new Vector3(1,2,1));
  assert(v.schritt(schreibeKarten(netze[1],karten,neu.reverse(),v)));
  assert.deepEqual(m.updateRanges,[{start:17*16,count:16}]);
  assert.equal(v.nehmeKarten(512),512-88-1);
  assert(WILDPLAETZE*76+KARTEN_JE_BILD*64<=360000);
});

test('Bei Platzmangel zuerst ferne Bodenscans ausdünnen, Baum bleibt',()=>{
  const baum:Wildpflanze={form:'buche',art:'ahorn',faktor:1,x:140,y:0,z:0,hoehe:13,radius:.2,drehung:0,neigung:0};
  const feld=Array.from({length:WILDPLAETZE+10},(_,i):Wildpflanze=>({...baum,art:'farn',form:'farn',x:i%29}));
  const wahl=wildsicht([...feld,baum])(0,0);
  assert.equal(wahl.ausgelassen,11);
  assert(wahl.gruppen.some(g=>g.pflanzen.includes(baum)));
  assert.equal(wahl.gruppen.reduce((s,g)=>s+g.pflanzen.length,0),WILDPLAETZE);
});

test('Efeu wechselt wurzelweise und verwendet fertige Matrizen weiter',()=>{
  function faecher(x:number) {
    const wurzel=[x,0,0] as const;
    return [1,2,3].map((y):EfeuKarte=>({wurzel,ort:[x,y,0],normal:[0,1],groesse:1,vorstand:.1,saat:y}));
  }
  const quelle=new Map([['Wand',[...faecher(20),...faecher(0)]]]);
  const waehle=efeuvorrat(5);
  const karten=(x:number)=>fertigstellen(waehle(quelle,x,0)).flat();
  const nah=karten(0);
  assert.equal(nah.length,3);
  assert(nah.every(m=>m.elements[12]===0));
  assert(karten(20).every(m=>m.elements[12]===20));
  assert.equal(karten(0)[0],nah[0]);
});

test('Beim Nachladen bleibt der alte Fernbestand bis zur vollständigen Platzvergabe erhalten',()=>{
  const alt=Array.from({length:4000},(_,i)=>({i}));
  const neu=[{i:4000},...alt.slice(1).reverse()];
  const vorgang=ordne(alt,neu);
  let t=0;
  const v=bildvorrat(()=>t+=.125);
  let schritt=v.schritt(vorgang);
  assert(!schritt);
  while(!schritt) {
    assert(alt.every((p,i)=>p.i===i));
    SPIELPAUSE.bild++;
    schritt=v.schritt(vorgang);
  }
  assert.equal(schritt.value[0],neu[0]);
  assert(schritt.value.slice(1).every((p,i)=>p===alt[i+1]));
});
