/** In eigenem Prozess. Belegte LOD0-Geometrie der Welt vor dem Talwandel. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BufferGeometry, Float32BufferAttribute } from 'three';
Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?weltlook=1'),configurable:true});
const {baueWasserlot}=await import('../src/world/trittflaeche.js');
const {entpackeWelt}=await import('../src/world/osm.js');
const {baueHoehenfeld,baueKachelraster,hoeheAufFlaeche}=await import('../src/world/lod.js');
const {zerlegeBaender,baueWasserKachel}=await import('../src/world/baender.js');
const {Region}=await import('../src/data/schema.js');

// Die Diagonale eines indizierten Netzes, ein Loch in der Abdeckung und eine Brücke.
const g=new BufferGeometry();
g.setAttribute('position',new Float32BufferAttribute([0,2,0, 0,2,1, 1,1,0, 1,1,1, 0,10,0],3));
g.setIndex([0,1,2,2,1,3]);
const schnitt=baueWasserlot([g],()=>1.5);
assert.equal(schnitt(1.001,0),undefined);
assert.equal(schnitt(.5,.5)?.uferHoehe,0);
assert.equal(schnitt(.75,.2)?.tiefe,0);
assert.equal(schnitt(.25,.2)?.tiefe,.25);
assert.equal(schnitt(.25,.2,2)?.watTiefe,0);
assert.equal(schnitt(.25,.2,2)?.tiefe,.25);
assert.equal(baueWasserlot([],()=>1)(0,0),undefined);
assert.equal(baueWasserlot([g],()=>NaN)(0,0),undefined);
g.dispose();

const lies=(pfad:string)=>JSON.parse(readFileSync(pfad,'utf8'));
const welt=entpackeWelt(lies('public/world/oental.json').welt);
const region=Region.parse(lies('content/regions/oental.json'));
const feld=baueHoehenfeld(welt,undefined,undefined,region.nahhoehen);
assert(feld.wehrbett);
const satz=zerlegeBaender(welt,feld);
const netze:BufferGeometry[]=[];
for(const k of baueKachelraster(feld)){
  if(Math.abs(k.mitte[0]-1150)>48||Math.abs(k.mitte[1]-844)>48)continue;
  const g=baueWasserKachel(feld,satz,k,0);
  if(g)netze.push(g);
}
const lot=baueWasserlot(netze,(x,z)=>hoeheAufFlaeche(feld,x,z));
let ufer=0;
for(const x of [1148,1150,1153]){
  let innen=false, schnitte=0;
  for(let i=0;i<=320;i++){
    const z=836+i*.05,p=lot(x,z);
    if(p&&p.tiefe>0){
      const modell: { gewicht: number; pegel: number } | undefined = feld.wehrbett.profil(x,z);
      assert(modell&&modell.gewicht===1);
      assert(Math.abs(p.pegelY-modell.pegel)<.001);
      assert(Math.abs(p.bodenY+p.tiefe-p.pegelY)<1e-8);
    }
    const nass=(p?.tiefe??0)>0;
    if(nass!==innen){
      let a=z-.05,b=z;
      for(let j=0;j<20;j++){
        const m=(a+b)/2,q=lot(x,m);
        assert(q,'Offene Bandkante statt Schnitt mit dem Boden');
        if((q.uferHoehe<0)===innen)a=m;else b=m;
      }
      assert(Math.abs(lot(x,b)!.uferHoehe)<.00001);
      schnitte++;
    }
    innen=nass;
  }
  assert.equal(schnitte,4);
  ufer+=schnitte;
}
for(const g of netze)g.dispose();
console.log('Wasserlot am Wehr, bestätigte Uferschnitte',ufer);
