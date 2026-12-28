/** D1724 · Brache auf dem gezeichneten Weg und an der Hauswand. */
import assert from 'node:assert/strict';
import { Vector3, type Matrix4 } from 'three';
import { baueBrachensaum, SAUM_MAX } from '../src/world/brachensaum.js';
import { baumRaster, streuMatrizen } from '../src/world/streukarten.js';
import { bodenMatrizen, pflanzenfeld, saumGeometrie, saumkarten } from '../src/world/bodenpflanzen.js';
import { fugenabstand, STRASSENBRACHE_GLSL } from '../src/world/strassenbrache.js';
import dorf from '../content/dorfheute.json';
import wild from '../content/wildwuchs.json';

assert.ok(!STRASSENBRACHE_GLSL.includes('ungepflegt'),'Keine Füllung ohne Schalter');
assert.ok(STRASSENBRACHE_GLSL.includes('.043*fuge'));
const frei = {
  wechsel: (x:number,z:number) => Math.abs(z)<.5,
  hauptweg: (x:number) => Math.abs(x)<wild.freiraum.hauptwegM/2,
  gesperrt: (x:number) => Math.abs(x)<wild.freiraum.hauptwegM/2+.5,
};
const feld = { wasserTiefe:(x:number,z:number)=>z>24?.5:0,
  hausplanum:{wandabstand:(x:number)=>Math.max(0,12-x)} };
const weg = {probe:(x:number,z:number)=>Math.abs(x)<6 ? {rand:Math.abs(x)-4, halbbreite:4, gras:z<-12?0:1} : undefined};
let hoehe = 11;
const ort = baueBrachensaum([[0,-180]],frei,feld,()=>hoehe,weg);
assert.equal(ort.platz(0,1),undefined);
assert.equal(ort.platz(3.9,.2),undefined);
assert.equal(ort.platz(3.8,-19),undefined);
assert.equal(ort.platz(4.2,-90),undefined);
assert.equal(ort.platz(4.2,25),undefined);
assert.equal(ort.platz(14,1),undefined);
assert.equal(ort.platz(11,5)?.keim,false);
assert.ok(ort.platz(9.4,5)?.keim);
assert.equal(ort.platz(7,5),undefined);
assert.ok(ort.platz(7,5,()=>true)?.keim);
let spalten = 0;
for(let z=1;z<=12;z+=.07) {
  const offen = fugenabstand(2.5,z)<=dorf.strasse.fugenbreiteM/2;
  assert.equal(!!ort.platz(2.5,z),offen);
  if(offen) spalten++;
}
assert.ok(spalten>0);
// Auch zwischen altem 3-m-Saum und Plattenrand keimen Jungpflanzen.
const reihen=Array.from({length:5},(_,i)=>Array.from({length:20},(_,j)=>ort.zelle(i+5,j+1)));
assert.ok(reihen.every(reihe=>reihe.filter(p=>p?.keimling).length>=8));

function gleichmaessig(m:Matrix4,original=1) {
  const {x,y,z}=new Vector3().setFromMatrixScale(m);
  assert.ok(Math.max(Math.abs(x-y), Math.abs(y-z))<1e-10);
  assert.ok(x/original>=.8-1e-10 && x/original<=1.25+1e-10);
}
const raster=baumRaster([{x:-6,z:0,nadel:false,krone:5}]);
raster.brache=ort;
raster.dickicht=()=>true;
const lege=saumkarten(raster);
function karten() {
  const lauf=lege(0,0,48);
  let wert=lauf.next();
  while(!wert.done) wert=lauf.next();
  return wert.value;
}
const a=karten();
assert.deepEqual(a,karten());
const aufPlatte = a.keimling.filter(m=>Math.abs(m.elements[12])<4);
assert.ok(a.keimling.some(m=>m.elements[2]<0 && m.elements[0]<0),'Brombeerinseln im Hof');
assert.ok(aufPlatte.some(m=>m.elements[2]>0),'Grashorste auf offenen Fugen');
assert.ok(aufPlatte.some(m=>Math.abs(m.elements[12])<wild.freiraum.hauptwegM/2),'Auch direkt neben der Trittspur');
for (const m of aufPlatte) {
  const [x,,z]=m.elements.slice(12,15);
  assert.ok(fugenabstand(x,z)<=dorf.strasse.fugenbreiteM/2);
  assert.ok(Math.abs(x)>wild.freiraum.wechselM/2+wild.saum3.halmM*1.08/Math.SQRT2 && z>=-12);
  assert.ok(m.elements[2]>0,'Nur niedrige Gräser auf den Platten');
}
// tools/bodenkarten.py, jungbuche: 0,325 m Stamm (Saat 10046), 7 Stufen,
// 45–75 mm Spreiten, an der höchsten Stufe um 30 % × 6/7 verkürzt.
for(const m of a.keimling.filter(m=>m.elements[2]<0 && m.elements[0]>0)) {
  const mass=new Vector3().setFromMatrixScale(m).x/.8;
  assert.ok(.045*(1-.3*6/7)*mass>=.04 && .075*mass<=.09+1e-10);
}
const kreuz=saumGeometrie();
assert.equal(kreuz.getIndex()!.count/3,4);
assert.ok(2*(SAUM_MAX.laub+SAUM_MAX.moos)+4*(SAUM_MAX.keimling+SAUM_MAX.efeu)<=16000);
kreuz.dispose();
hoehe+=.12; // nachgeladene Platte
const b=karten();
for(const art of ['laub','moos','keimling'] as const) {
  assert.ok(a[art].length>0 && a[art].length<=SAUM_MAX[art]);
  a[art].forEach((m,i)=>{
    gleichmaessig(m,art==='keimling'?.8:1);
    const [x,y,z]=m.elements.slice(12,15);
    assert.ok(!frei.wechsel(x,z));
    if(frei.hauptweg(x)) {
      assert.ok(Math.abs(x)>wild.freiraum.wechselM/2);
      assert.ok(fugenabstand(x,z)<=dorf.strasse.fugenbreiteM/2);
    }
    assert.ok(y>=11-.02 && y<=11+.018);
    assert.ok(Math.abs(b[art][i].elements[13]-y-.12)<1e-10);
  });
}
for(const m of streuMatrizen(0,0,9,()=>0,()=>'wald',raster).flat()) gleichmaessig(m);
const boden=bodenMatrizen(0,0,9,()=>0,()=>'wald',raster);
const scheiben=pflanzenfeld(0,0,9,()=>0,()=>'wald',raster);
let stand=scheiben.next(), schritte=0;
while(!stand.done) { schritte++; stand=scheiben.next(); }
assert.ok(schritte>=Math.floor(19**2/16));
assert.deepEqual(stand.value,boden);
for(const m of boden.flach.flat()) gleichmaessig(m);
for(const m of boden.busch.flat()) gleichmaessig(m,.8);

console.log('D1724 · Fugen, Auflage nach Kachelwechsel, Freiräume und Maßstab geprüft.');
