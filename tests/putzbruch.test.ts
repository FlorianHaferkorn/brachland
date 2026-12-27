/** D1635. Geometrie, Volumen und Wandanschlüsse ohne Renderer. */
import assert from 'node:assert/strict';
import { aufbau, ausbruch, schollenkarte, schutt, KANTE, LAGE, type Feld, type Ort } from '../src/world/putzbruch.js';
import { mulberry } from '../src/world/wandschaden.js';

const zufall=mulberry(1635);
const boden=(x:number,z:number)=>.21*x-.12*z+.025*Math.sin(10*x);
const grundflaeche=(a:Ort,b:Ort,c:Ort,x:number,y:number)=>
  .5*((b[x]-a[x])*(c[y]-a[y])-(b[y]-a[y])*(c[x]-a[x]));
for(let i=0;i<80;i++) {
  const feld:Feld=[-.2,.1+zufall(),.6,1+zufall()];
  const tief=i%2===0;
  const teil=ausbruch(feld,i,tief,20+i);
  assert.deepEqual(teil,ausbruch(feld,i,tief,20+i));
  const untergrund=teil.haut.filter(f=>f.lage===LAGE.sand || f.lage===LAGE.moertel);
  const tiefe=Math.min(...untergrund.flatMap(({a,b,c})=>[a[2],b[2],c[2]]));
  assert.equal(tiefe,tief?-.019:-.006);
  if(tief) {
    assert.ok(teil.fugen.length>0);
    for(const f of teil.haut.filter(f=>f.lage===LAGE.ziegel))
      for(const q of [f.a,f.b,f.c]) assert.equal(q[2],-.016);
  }
  const schnitt=teil.haut.filter(f=>f.lage!==LAGE.ziegel).reduce((f,{a,b,c})=>f+grundflaeche(a,b,c,0,1),0)
    +teil.ruecksprung.reduce((f,{a,b,c})=>f+grundflaeche(a,b,c,0,1),0);
  const flaeche=teil.rand.reduce((f,a,k)=>f+grundflaeche([0,0,0],a,teil.rand[(k+1)%teil.rand.length],0,1),0);
  assert.ok(Math.abs(schnitt-flaeche)<1e-9,'Geschlossener Schnitt inklusive Unterschnitt');
  assert.ok(teil.ruecksprung.every(({a,b,c})=>grundflaeche(a,b,c,0,1)<0));
  const haftung=new Set(teil.haut.flatMap(f=>[f.a,f.b,f.c]));
  assert.ok(teil.schollen.length>=2);
  for(const stueck of teil.schollen) {
    const punkte=new Set(stueck.flatMap(f=>[f.a,f.b,f.c]));
    assert.equal([...punkte].filter(p=>haftung.has(p)).length,2,'Beide Enden der Haftkante sitzen am Ausbruch');
    const hub=Math.max(...[...punkte].map(p=>p[2]));
    assert.ok(hub>=.003 && hub<=.015);
    const kanten=new Map<string,number>();
    for(const {a,b,c} of stueck) for(const [p,q] of [[a,b],[b,c],[c,a]]) {
      const key=[p.join(),q.join()].sort().join('/');
      kanten.set(key,(kanten.get(key)??0)+1);
    }
    assert.ok([...kanten.values()].every(n=>n===2),'Keine offene Plattenkante');
  }
  let volumen=0;
  for(const stueck of schutt(feld,teil.fehltM3,i,boden)) {
    const {a,b,c}=stueck[1];
    for(const [x,y,z] of [a,b,c]) assert.ok(Math.abs(boden(x,z)-y-.0006)<1e-9);
    volumen+=grundflaeche(a,b,c,0,2)*(stueck[0].a[1]-a[1]);
  }
  assert.ok(Math.abs(volumen-teil.fehltM3*aufbau.restanteil)<1e-10);
  const mittel=teil.fehltM3/teil.fehltM2;
  assert.ok(tief ? mittel>.006 && mittel<.019 : mittel>.005 && mittel<.006,
    'Haftende Stücke fehlen in der Schuttmenge');
}
const karte=schollenkarte(123);
assert.equal(karte.length,KANTE*KANTE*4);
assert.ok(karte.some((n,i)=>i%4===1 && n===255));
assert.ok(karte.some((n,i)=>i%4===1 && n>0 && n<255));
console.log('80 Schnitte, Haftkanten, 3 Auflager je Stück, Volumenbilanz und Rissdeckung geprüft.');
