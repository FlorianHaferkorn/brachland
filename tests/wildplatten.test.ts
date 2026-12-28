/** D1724 · Aufgegebene 4-m-Zufahrt mit Fußwegquerung und konstanter Steigung. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ImageLoader, ShaderLib, type Material, type WebGLRenderer } from 'three';
import plan from '../content/wildwuchs.json';
import dorf from '../content/dorfheute.json';
import type { Weltdaten } from '../src/world/osm.js';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?wildwuchs=1')});
const {baueStrassenwuchsfeld}=await import('../src/world/strassenwuchs.js');
const {baueWildwechsel}=await import('../src/world/wildwechsel.js');
const {baueBrachensaum,SAUM_MAX}=await import('../src/world/brachensaum.js');
const {fugenabstand,STRASSENBRACHE_GLSL}=await import('../src/world/strassenbrache.js');
const {saumkarten}=await import('../src/world/bodenpflanzen.js');
const {baumRaster,streuDeckung,naechsteKrone}=await import('../src/world/streukarten.js');
const {wildstreuMaterial}=await import('../src/world/wildfarbe.js');
const {fertigstellen}=await import('../src/world/wildwuchs.js');

const punkt=(x:number,z:number):[number,number]=>[-z/111320,x/111320];
const welt:Weltdaten={
  bbox:[-.001,-.001,.001,.001],aufloesung:2,hoehen:[[0,0],[0,0]],hoeheMin:0,hoeheMax:0,
  biome:[['wiese','wiese'],['wiese','wiese']],flaechen:[],linien:[],gebaeude:[],marker:[],attribution:'',
  wege:[
    {art:'service',breite:4,punkte:[punkt(-65,0),punkt(65,0)]},
    {art:'footway',breite:1.4,punkte:[punkt(0,-8),punkt(0,8)]},
  ],
};
const frei=baueWildwechsel(welt,{orte:[],funde:[],vorkommen:[],reviere:[],kampf:[]});
const weg=baueStrassenwuchsfeld(welt);
const feld={wasserTiefe:(x:number)=>x>24 ? .5 : 0};
const hoehe=(x:number,z:number)=>10+x*.02-z*.035;
const saum=baueBrachensaum([],frei,feld,hoehe,weg);

test('Nur flache Fugenhorste im Korridor, Tritt und Querung frei, Schichten auf dem Lot',()=>{
  const raster=baumRaster([]);
  raster.brache=saum;
  const lege=saumkarten(raster);
  const a=fertigstellen(lege(0,0,48));
  assert.deepEqual(a,fertigstellen(lege(0,0,48)));
  const gepflegt=baueBrachensaum([[0,0]],frei,feld,hoehe,weg);
  for (const art of ['laub','moos','keimling'] as const) {
    assert(a[art].length<=SAUM_MAX[art]);
    const platten=a[art].filter(m=>Math.abs(m.elements[14])<=2);
    assert(platten.some(m=>Math.abs(m.elements[14])<plan.freiraum.hauptwegM/2));
    assert(platten.some(m=>Math.abs(m.elements[14])>1.75));
    for (const m of platten) {
      const [x,y,z]=m.elements.slice(12,15);
      assert(Math.abs(z)>plan.freiraum.wechselM/2 && Math.abs(x)>=1.3 && x<=24);
      assert(fugenabstand(x,z)<=dorf.strasse.fugenbreiteM/2);
      assert.equal(gepflegt.platz(x,z),undefined);
      if(art==='keimling') assert(m.elements[2]>0,'Nur der Grasquadrant');
      const auflage=art==='keimling'?-.02:art==='moos'?.008:.018;
      assert(Math.abs(y-hoehe(x,z)-auflage)<1e-8);
    }
  }
  assert.match(STRASSENBRACHE_GLSL,/ungepflegt \* smoothstep\(tritt,tritt\+\.35,achsabstand\)/);
});

test('Feinboden bis in den Tritt, Resttiefe kleiner als die Auflage des Mooses',()=>{
  const tiefe=plan.brachensaum.restfugeM;
  assert(tiefe>0 && tiefe<.008);
  assert(STRASSENBRACHE_GLSL.includes('nasseErde = mix(nasseErde, bodensatz, ungepflegt)'));
  assert(STRASSENBRACHE_GLSL.includes('mix(.043, '+tiefe.toFixed(5)+'*(1.-2.*moos), ungepflegt)'));
  assert(STRASSENBRACHE_GLSL.includes('kante *= 1.-ungepflegt'));
  assert(STRASSENBRACHE_GLSL.includes('relief += (.009*kante - fugentiefe*fuge)'));
});

test('Überlagerung am Kronenrand läuft durch beide Hälften des Übergangs',()=>{
  const raster=baumRaster([{x:0,z:0,nadel:false,krone:5}]);
  raster.brache=saum;
  assert(naechsteKrone(raster,6,0,true));
  const halb=plan.streu4.uebergangM/2;
  assert.equal(streuDeckung(-halb,0,0,saum),1);
  assert.equal(streuDeckung(halb,0,0,saum),0);
  assert(streuDeckung(-1,4,0,saum)<1);
  assert(streuDeckung(1,6,0,saum)>0);
});

test('Streumaterial nutzt die lineare Laubpalette vor der Beleuchtung und spart Kies aus',t=>{
  t.mock.method(ImageLoader.prototype,'load',()=>({}));
  const m=wildstreuMaterial(), shader={...ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader as Parameters<Material['onBeforeCompile']>[0],{} as WebGLRenderer);
  const text=shader.fragmentShader;
  const {braun,ocker,rauheit}=plan.streu4;
  assert(text.includes('vMapUv.y > .5 || vMapUv.x > .5'));
  for(const ton of [braun,ocker]) assert(text.includes('vec3('+ton.map(k=>k.toFixed(4)).join(',')+')'));
  assert(text.includes('roughnessFactor = '+rauheit.toFixed(3)));
  assert(text.indexOf('float laubwert')<text.indexOf('#include <lights_physical_fragment>'));
  m.dispose();
});

test('Auch die Achsen der Siedlung bei 1330/−215 tragen Fugenwuchs',async()=>{
  const {readFileSync}=await import('node:fs');
  const {entpackeWelt}=await import('../src/world/osm.js');
  const daten=entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
  const feld=baueStrassenwuchsfeld(daten);
  const wechsel=baueWildwechsel(daten,{orte:[],funde:[],vorkommen:[],reviere:[],kampf:[]});
  const raster=baumRaster([]);
  raster.brache=baueBrachensaum([],wechsel,{wasserTiefe:()=>0},hoehe,feld);
  const a=fertigstellen(saumkarten(raster)(1330,-215,48));
  for (const art of ['laub','moos','keimling'] as const) {
    assert(a[art].some(m=>{
      const [x,,z]=m.elements.slice(12,15);
      const weg=feld.probe(x,z);
      return weg && weg.rand<0 && Math.hypot(x-1330,z+215)<15 && wechsel.hauptweg(x,z);
    }),art);
  }
});
