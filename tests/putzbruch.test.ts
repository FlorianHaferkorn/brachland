/** D1635. Geometrie, Volumen und Wandanschlüsse ohne Renderer. */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { aufbau, ausbruch, putzhoehe, schutt, schuttUV, KANTE, LAGE, type Feld, type Flaeche, type Ort } from '../src/world/putzbruch.js';
import { mulberry } from '../src/world/wandschaden.js';

const daten=readFileSync('public/material/dorf11/putz.bin');
const zufall=mulberry(1635);
const boden=(x:number,z:number)=>.21*x-.12*z+.025*Math.sin(10*x);
const grundflaeche=(a:Ort,b:Ort,c:Ort,x:number,y:number)=>
  .5*((b[x]-a[x])*(c[y]-a[y])-(b[y]-a[y])*(c[x]-a[x]));
function geschlossen(stueck:Flaeche[]) {
  const kanten=new Map<string,number>();
  for(const {a,b,c} of stueck) for(const [p,q] of [[a,b],[b,c],[c,a]]) {
    const key=[p.join(),q.join()].sort().join('/');
    kanten.set(key,(kanten.get(key)??0)+1);
  }
  assert.ok([...kanten.values()].every(n=>n===2),'Keine offene Plattenkante');
}
for(let i=0;i<80;i++) {
  const feld:Feld=[-.2,.1+zufall(),.6,1+zufall()];
  const tief=i%2===0;
  const teil=ausbruch(feld,i,tief,20+i,daten);
  assert.deepEqual(teil,ausbruch(feld,i,tief,20+i,daten));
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
    geschlossen(stueck);
  }
  let volumen=0;
  for(const stueck of schutt(feld,teil.fehltM3,i,boden)) {
    assert.ok(stueck.length>=16 && stueck.length%4===0,'Mindestens vier Bruchseiten');
    geschlossen(stueck);
    for(let k=0;k<stueck.length;k+=4) {
      const {a,b,c}=stueck[k+1], oben=stueck[k];
      for(const [p,q] of [[a,oben.a],[b,oben.c],[c,oben.b]]) {
        assert.ok(Math.abs(boden(p[0],p[2])-(p[1]+q[1])/2)<1e-9 && p[1]<q[1],'Halb eingesunken');
      }
    }
    for(const f of stueck) {
      const {a,b,c}=f;
      volumen-=grundflaeche(a,b,c,0,2)*(a[1]+b[1]+c[1])/3;
      const uv=schuttUV(f)!;
      const [x,y]=uv(a),[u,v]=uv(b),[s,t]=uv(c);
      assert.ok(Math.abs((u-x)*(t-y)-(v-y)*(s-x))>1e-10,'Tangentenraum am Schutt');
    }
  }
  assert.ok(Math.abs(volumen-teil.fehltM3*aufbau.restanteil)<1e-10);
  const mittel=teil.fehltM3/teil.fehltM2;
  assert.ok(tief ? mittel>.006 && mittel<.019 : mittel>.005 && mittel<.006,
    'Haftende Stücke fehlen in der Schuttmenge');
}
assert.equal(daten.length,KANTE*KANTE*2);
const feld:Feld=[-1.44,.44,2.453,4.128];
const tor=ausbruch(feld,22,false,80,daten);
const rand=tor.rand;
assert.equal(tor.schollen.length,2);
for(const ring of [rand,ausbruch(feld,22,false,85,daten).rand]) {
  const ecken=ring.filter(([x,y],i)=>{
    const [u,v]=ring[(i+ring.length-1)%ring.length],[s,t]=ring[(i+1)%ring.length];
    return (x-u)*(s-x)+(y-v)*(t-y)<Math.SQRT1_2*Math.hypot(x-u,y-v)*Math.hypot(s-x,t-y);
  });
  assert.ok(ecken.length<=3,'Höchstens drei Richtungswechsel über 45° am großen Leck');
}
for(let i=0;i<rand.length;i++) {
  const [x,y]=rand[i], [u,v]=tor.haut[5*i+2].c;
  assert.ok(Math.hypot(u-rand[(i+1)%rand.length][0],v-rand[(i+1)%rand.length][1])<=.0111,
    'Bruchsaum einschließlich Schatten höchstens 11 mm');
  assert.ok(x>feld[0] && x<feld[1] && y>feld[2] && y<feld[3]);
}
assert.ok(Math.max(...rand.map(p=>p[1]))>4.06);
assert.ok(Math.min(...rand.map(([x,y])=>Math.hypot(x+1.3,y-2.45)))<.2);
const rest=schutt(feld,tor.fehltM3,22,boden,.34).map(t=>t[0].a);
const spanne=(k:number)=>Math.max(...rest.map(p=>p[k]))-Math.min(...rest.map(p=>p[k]));
assert.ok(spanne(0)<.8 && spanne(2)>.12 && rest.every(p=>p[2]>.34),'Kompakter Haufen vor der Rampe');
const mitte:Ort=[-.5,(feld[2]+feld[3])/2,0];
let stufen=0;
for(const [x,y] of rand){
  const faktor=.016/Math.hypot(x-mitte[0],y-mitte[1]);
  const h=(t:number)=>putzhoehe(daten,x+t*faktor*(x-mitte[0]),y+t*faktor*(y-mitte[1]));
  stufen+=h(1)-h(-1);
}
assert.ok(stufen/rand.length>.03,'Bruch folgt im Mittel einer positiven Höhenstufe');
assert.notDeepEqual(rand,ausbruch(feld,22,false,80,daten.map(x=>255-x)).rand);
console.log('80 Schnitte, Haftkanten, halb eingesenkte Bruchkörper, Volumenbilanz und Scanrand geprüft.');
