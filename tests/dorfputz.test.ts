/** D1700/D1702. Rechen- und Quellprobe an den tatsächlich eingesetzten
 * Shadern, ohne Grafikkarte. Alle Bildabrufe bleiben lokal. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import * as T from 'three';
import { POM, PUTZ_PIXEL, pomSchritte } from '../src/world/hauspom.js';

// Der vorhandene Prüfstand stutzt die Lader und baut den ganzen Shader.
const basis='?weltlook=1&mips=0&laub=0&waldwuchs=0';
function haus(zusatz:string):string {
  const daten=execFileSync(process.execPath,['--import','tsx','tests/hausspar.test.ts',
    'shaderkind',basis+zusatz],{encoding:'utf8'});
  return JSON.parse(daten).fragment;
}
const davor=haus(''), nachher=haus('&dorftempo=1');
assert.equal(haus('&dorftempo=1&dorfmess=tiefe'),davor);
assert.equal(haus('&dorfputz=1&dorfmess=putzmuster'),davor);
assert.ok(davor.includes('if (sicht > 0.0)'));
assert.ok(nachher.includes('if (sicht > 0.0 && !dorfPutz)'));
assert.ok(nachher.includes('if (!dorfPutz) { vec3 scanFarbe'));
assert.ok(nachher.includes('if (scanR < 3.5 && !dorfPutz)'));
assert.ok(!nachher.includes('uKalkHub'));
const strahl=haus('&dorftempo=1&pom=1');
assert.ok(strahl.includes('dorfPutz ? length(vViewPosition) : 0.'));
assert.ok(strahl.includes('if (putzAbstand > 5.0000)'));
assert.ok(strahl.includes('clamp(pixel*4.0000, 3.0000, schritte)'));

// Perspektive in Bildmitte. Der Tangentialweg h tan(α) wird auf der
// Leinwand durch cos(α) verkürzt, also h sin(α) * Brennweite / Abstand.
// Die inverse Ableitung muss das bei jeder Kamerarollung wiedergeben.
const s=PUTZ_PIXEL;
function probe(m:number,kos:number,brennweite:number,rollen:number) {
  const sin=Math.sqrt(1-kos*kos);
  const a=m/brennweite, b=a/kos, c=Math.cos(rollen), d=Math.sin(rollen);
  const dx=[c*b,d*a],dy=[-d*b,c*a];
  const glatt=T.MathUtils.smoothstep;
  const w=(1-glatt(m,5,8))*glatt(kos,POM.flachAus,POM.flachVoll);
  const weg=POM.tiefe[0]*w*sin/kos;
  const pixel=Math.hypot(weg*dy[1],weg*dx[1])/Math.abs(dx[0]*dy[1]-dx[1]*dy[0]);
  assert.ok(Math.abs(pixel-POM.tiefe[0]*w*sin*brennweite/m)<1e-10);
  const wechsel=glatt(m,s.abM,s.bisM), alt=pomSchritte(kos);
  const gewicht=w*(1-wechsel*(1-glatt(pixel,s.aus,s.voll)));
  const lagen=alt+wechsel*(Math.min(alt,Math.max(s.lagen,pixel*s.jePixel))-alt);
  return {gewicht,lagen};
}
for(const rolle of [0,.5,1.3,2.1]) {
  const nah=probe(5,.8,800,rolle);
  assert.deepEqual(nah,{gewicht:1,lagen:pomSchritte(.8)});
  assert.equal(probe(6,.8,400,rolle).gewicht,0);
  assert.ok(probe(6,.8,800,rolle).gewicht>0);
  assert.ok(probe(6,.8,800,rolle).lagen<nah.lagen);
  assert.ok(probe(6,.8,3200,rolle).lagen>probe(6,.8,800,rolle).lagen);
  assert.equal(probe(8,.8,3200,rolle).gewicht,0);
}

Object.defineProperty(globalThis,'location',{value:{search:basis+'&dorfputz=1&dorftempo=1'}});
Object.defineProperty(globalThis,'document',{value:{}});
T.TextureLoader.prototype.load=()=>new T.Texture();
// Den Ladeweg bis zu den Material-Uniforms prüfen. Der Zahlenvergleich
// mit den echten Karten steht in kalkmuster.test.ts.
const original=new Map<string,HTMLImageElement>();
T.ImageLoader.prototype.load=(url,fertig)=>{
  const bild={src:url} as HTMLImageElement;
  original.set(url,bild);
  if(url.includes('/dorf11/')) queueMicrotask(()=>fertig?.(bild));
  return bild;
};
let geschlossen=0;
Object.assign(globalThis,{
  createImageBitmap:async (bild:HTMLImageElement)=>bild,
  Worker:class {
    onmessage?:(e:{data:unknown})=>void;
    constructor(url:URL) { assert.ok(url.pathname.endsWith('/kalkarbeiter.ts')); }
    postMessage({bild,alt}:{bild:HTMLImageElement;alt:boolean}) {
      this.onmessage?.({data:{pfad:bild.src,alt}});
    }
    terminate() { geschlossen++; }
  },
});
const abrufe:string[]=[];
globalThis.fetch=async url=>{
  abrufe.push(String(url));
  return new Response(new Uint8Array(readFileSync('public/material/dorf11/putz.bin')));
};
const {baueHausMaterial}=await import('../src/world/hausmaterial.js');
const {putzrelief,ladePutzhoehen}=await import('../src/scenes/Putzrelief.js');
const {KALK_FARBE,KALK_PARS}=await import('../src/scenes/Dorfputz.js');
const material=baueHausMaterial();
const shader=()=>({...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]);
const sh=shader();
material.onBeforeCompile(sh,{} as T.WebGLRenderer);
await ladePutzhoehen();
await setImmediate();
assert.deepEqual(abrufe,['/material/dorf11/putz.bin']);
assert.equal(sh.uniforms.uHubBereit.value,true);
assert.equal(sh.uniforms.uKalkBereit.value,true);
assert.equal(geschlossen,2);
for(const [name,alt] of [['uKalk',false],['uAltKalk',true]] as const) {
  const pfad='/material/dorf11/'+(alt?'worn_plaster_wall':'damaged_plaster')+'-diff.webp';
  assert.deepEqual(sh.uniforms[name].value.image,{pfad,alt});
  const {ladeBild}=await import('../src/world/bildspeicher.js');
  assert.equal(ladeBild(pfad).image,original.get(pfad),'Gemeinsame Quelle bleibt unverändert');
}
const karte:T.DataTexture=sh.uniforms.uKalkHub.value;
assert.equal(karte.format,T.RGFormat);
assert.equal(karte.image.data?.length,2*256*256);
assert.ok(karte.flipY && karte.generateMipmaps);
let frei=false;
karte.addEventListener('dispose',()=>{frei=true;});
material.dispose();
assert.ok(frei);
assert.ok(KALK_PARS.endsWith('\n') && sh.fragmentShader.includes(KALK_FARBE));
for(const lage of ['haus*vec3(1.29,1.25,1.07)','anstrich,0.1)','vColor.rgb,0.5)','smoothstep(0.6,1.15,w)'])
  assert.ok(KALK_FARBE.includes(lage) && davor.includes(lage));
assert.ok(KALK_FARBE.includes('altKorn.xy=altKorn.xy*drehen'));
assert.ok(!KALK_FARBE.includes('sin(1.13*p.x') && !KALK_FARBE.includes('wolke=sin('));
for(const lage of ['flicken=verfallRauschen(p/vec2(', 'w=1.42*flicken-.21', 'wolke=1.9*(flicken-.5)',
  'lauf=verfallFein(p/vec2(', 'nass*(.065*lauf+.087*fuss*fleck)-.016'])
  assert.ok(KALK_FARBE.includes(lage),lage);
assert.ok(KALK_FARBE.includes('smoothstep(.0,.13,min(feldRand.x,feldRand.y))'));
assert.ok(KALK_FARBE.includes('1.-smoothstep(5.,12.,length(vViewPosition))'));
const fern=KALK_FARBE.replace(/if\(uHubBereit && hub>0\. && w>0\.\) \{[^}]+\}/,'');
assert.equal(fern.match(/textureGrad\(/g)?.length,4);
assert.ok(!fern.includes('uKalkHub'));
// Höhenunterschied in [-1,1]. An der Kachelgrenze muss auch ein
// maximal herausstehendes Korn verschwinden und die Mischung stetig sein.
assert.ok(KALK_FARBE.includes('w+=w*(1.-w)*hub*(oben-unten)'));
for(const versatz of [-1,-.3,0,.7,1]) {
  let davor=0;
  for(let i=0;i<=100;i++) {
    const w=i/100,anteil=w+w*(1-w)*versatz;
    assert.ok(anteil>=davor && anteil<=1);
    if(i===0 || i===100) assert.equal(anteil,w);
    davor=anteil;
  }
}
for(const block of [false,true]) {
  const sonderbau=shader();
  putzrelief(sonderbau,[],block,true,true);
  assert.ok(sonderbau.fragmentShader.includes('if (putzAbstand > 5.0000)'));
  assert.ok(sonderbau.fragmentShader.includes('gewicht,altAnteil,abstandPutz)'));
}
