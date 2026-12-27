/** D1635 · CPU-Probe der Halle. Tatsächliche WebP-Kanäle, keine GPU- oder Bildmessung. */
import { KALK_M, ALT_M, mischung, kalkUV } from '../src/world/putzbruch.js';
import { POM } from '../src/world/hauspom.js';
import { kalkTon, kalkWert, unterputzTon, putzrelief, putzSuche } from '../src/scenes/Putzrelief.js';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import * as T from 'three';
import { agxMitLook } from '../src/scenes/tonwert.js';
import dorf from '../content/dorfheute.json';
import { musterprobe } from '../tools/musterprobe.js';

const {teile,haus,b}=await musterprobe();
const material=(name:string)=>teile.find(t=>t.name===name)!.mat;
const linear=Array.from({length:256},(_,i)=>new T.Color(i/255,0,0).convertSRGBToLinear().r);
const hell=(a:number[])=>.2126*a[0]+.7152*a[1]+.0722*a[2];
const runde=(v:number[])=>v.map(x=>+x.toFixed(4));
const bilder=new Map<T.Texture,Uint8Array>();
async function karte(t:T.Texture) {
  if(!bilder.has(t)) {
    const {daten}=t.image as {daten:Uint8Array};
    bilder.set(t,await sharp(daten).removeAlpha().resize(512,512).raw().toBuffer());
  }
  return bilder.get(t)!;
}

// Wandfeld zwischen Topffenster und Brettern. Gleiche Punkte in Metern
// unabhängig von der Kamera, vor Tonwertkurve und unter rein diffusem Licht.
async function wandprobe() {
  const {geo,mat}=teile.find(t=>t.name==='Oberputz')!;
  assert.ok(mat.vertexColors && mat.emissive.getHex()===0);
  assert.equal(mat.map!.colorSpace,T.SRGBColorSpace);
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  const {uSchollen,uAlt,uAltHvr}=shader.uniforms;
  for(const t of [uSchollen.value,uAltHvr.value]) assert.equal(t.colorSpace,T.NoColorSpace);
  assert.equal(mat.metalness,0);
  assert.ok(shader.fragmentShader.includes('roughnessFactor=relief.b') && shader.fragmentShader.includes('mix(1.,relief.g'));
  assert.ok(shader.fragmentShader.includes('anstrich*vec3('+kalkTon.join(',')+')'));
  assert.ok(shader.fragmentShader.includes('smoothstep(.0,.15,vPutz.w)'));
  assert.ok(shader.fragmentShader.includes('smoothstep(5.,8.,abstandPutz)'));
  assert.ok(shader.fragmentShader.includes('smoothstep(3.5,5.,abstandPutz)'));
  const ohne={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  putzrelief(ohne,[mat.map!,mat.normalMap!,uSchollen.value,uAlt.value,shader.uniforms.uAltNormal.value,uAltHvr.value,shader.uniforms.uZiegel.value],false,false);
  assert.ok(!ohne.fragmentShader.includes('schnitt(') && !ohne.fragmentShader.includes('sonne='));
  assert.ok(ohne.fragmentShader.includes('textureGrad(uAltNormal'));
  const [bild,alt,hvr,hvrAlt]=await Promise.all([mat.map!,uAlt.value,uSchollen.value,uAltHvr.value].map(karte));
  const flaeche=new T.Mesh(geo,mat);
  const strahl=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
  const albedo=[0,0,0], diffus=[0,0,0];
  let n=0;
  for(let i=0;i<32;i++) for(let j=0;j<40;j++) {
    strahl.ray.origin.set(-3.53+i*.011,1.35+j*.025,1);
    const punkt=strahl.intersectObject(flaeche)[0];
    assert.ok(punkt?.face && punkt.uv && punkt.barycoord);
    const {a,b,c}=punkt.face;
    const {x,y,z}=punkt.barycoord;
    const pixel=(v:number)=>Math.floor(512*(v-Math.floor(v)));
    const {x:u,y:v}=punkt.point;
    const [s,t]=kalkUV(u,v);
    const k=3*(pixel(s)+512*pixel(1-t));
    const l=3*(pixel(u/ALT_M+.37)+512*pixel(1-v/ALT_M-.61));
    const f=mischung(u,v);
    const ao=1+dorf.muster.verdeckung.putz*(((1-f)*hvr[k+1]+f*hvrAlt[l+1])/255-1);
    for(let kanal=0;kanal<3;kanal++){
      const wert=(i:number)=>geo.attributes.color.getComponent(i,kanal);
      const farbe=kalkTon[kanal]*mat.color.toArray()[kanal]*((1-f)*kalkWert*linear[bild[k+kanal]]+f*linear[alt[l+kanal]])*(x*wert(a)+y*wert(b)+z*wert(c));
      albedo[kanal]+=farbe;
      diffus[kanal]+=farbe*ao;
    }
    n++;
  }
  return {albedo:albedo.map(x=>x/n),diffus:diffus.map(x=>x/n)};
}

// Gleichbleibende Orientierung der Meterprojektion, auch an dünnen
// Dreiecken der Ausbrüche. Auf der Front zusätzlich den Flächenmaßstab prüfen.
for(const [seite,{geo}] of teile.filter(t=>t.name==='Oberputz').entries()) {
  const {uv,position}=geo.attributes;
  for(let i=0;i<uv.count;i+=3) {
    const flaeche=(p:typeof uv)=>(p.getX(i+1)-p.getX(i))*(p.getY(i+2)-p.getY(i))
      -(p.getY(i+1)-p.getY(i))*(p.getX(i+2)-p.getX(i));
    const projektion=flaeche(uv);
    assert.ok(projektion>=-1e-10,'Gespiegelter Putz an Wand '+seite);
    if(seite===0 && flaeche(position)>2e-8){
      const faktor=projektion*3.2**2/flaeche(position);
      assert.ok(faktor>=.25 && faktor<=2,'Verzerrte Putzkarte an der Torwand');
    }
  }
}

// Der Eingriff bleibt auf den Himmelsanteil an der äußeren Torwand begrenzt.
// Auch nach der Zusammenführung müssen genau beide Putzmaterialien den Zusatz erhalten.
const hofputz:string[]=[];
haus.traverse(o=>{
  if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
  if(o.material.customProgramCacheKey()!=='hofhimmel-1684') return;
  const sh={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
  o.material.onBeforeCompile(sh as never,{} as T.WebGLRenderer);
  assert.equal(sh.uniforms.uHofhimmel.value,dorf.muster.himmelsanteil);
  assert.match(sh.vertexShader,/step\(-.04,position.z\) \* step\(.5,normal.z\)/);
  assert.ok(sh.fragmentShader.includes('getHemisphereLightIrradiance') &&
    sh.fragmentShader.includes('irradiance += himmel') && sh.fragmentShader.includes('#include <aomap_fragment>'));
  assert.ok(o.receiveShadow && o.material.emissive.getHex()===0);
  // Auch wenn Ausbruch und Riss nach Wegfall der getrennten
  // Schattenpässe denselben Unterputzpuffer belegen.
  const namen=new Set<string>(o.userData.bereiche.map((b:{name:string})=>b.name));
  hofputz.push(...namen);
});
// Seit Runde 10 gehören Schollen, Schutt, Sockelspritzer und Unterschnitt derselben Wand dazu.
assert.deepEqual(hofputz.sort(),['Bruchkante','Laibung','Oberputz','Putzscholle','Putzschutt','Spritzwasser','Sturzflanke','Sturzriss','Unterschnitt']);
// Ziel ist der Farbanteil bei gleicher Leuchtdichte. Prüfen an den
// gemittelten sRGB-Proben der Leitung aus ort-0, vor der Tonwertkurve.
const dekodiere=(werte:number[])=>werte.map(v=>new T.Color(v/255,0,0).convertSRGBToLinear().r);
const grau=dekodiere([121,122,123.5]), ziel=dekodiere([123.5,109,92]);
const warm=grau.map((v,i)=>v*kalkTon[i]);
assert.ok(Math.abs(hell(warm)-hell(grau))<1e-6);
for(let i=0;i<3;i++) assert.ok(Math.abs(warm[i]/hell(warm)-ziel[i]/hell(ziel))<1e-5);
assert.deepEqual(unterputzTon,[.567,.401,.242]);
// Rechnerischer Vergleich mit den Stichproben der Leitung aus Runde 12.
// Rundungstoleranz von 1 % im linearen Raum, keine Bildvorhersage.
const sandAlt=dekodiere([85,86,89]), sandZiel=dekodiere([85,75,63]);
const sandFaktor=unterputzTon.map((f,k)=>f/[.568,.526,.49][k]);
const sandAbgleich=sandAlt.map((v,k)=>v*sandFaktor[k]/sandZiel[k]);
assert.ok(sandAbgleich.every(q=>Math.abs(q-1)<.01));
// Weder Oberputz noch sandige Unterlage enthalten die Ziegelflecken
// außerhalb des intakten Scanfensters. Negative Wandmeter mitprüfen.
for(let x=-32;x<32;x+=.083) for(let y=-.35;y<7;y+=.17) {
  const [u,v]=kalkUV(x,y);
  assert.ok(1024*u>=64 && 1024*u<=672 && 1024*(1-v)>=216 && 1024*(1-v)<=384);
}
for(const kachel of [-3,-1,0,2]) {
  const anteil=(spalte:number)=>mischung((kachel+spalte/1024-.37)*ALT_M,1.3);
  for(let spalte=645;spalte<=775;spalte++) assert.equal(anteil(spalte),0);
  assert.ok(anteil(400)>.15 && anteil(900)>.15);
}
// Obergrenze für das verbleibende Suchintervall, wenn der erste
// Schnitt gefunden wurde. Kein Nachweis der Sichtbarkeit bei Streiflicht.
const fehler=POM.tiefe[0]/(POM.flachAus*putzSuche.schritteMin*2**putzSuche.verfeinerung);
assert.ok(fehler<KALK_M/1024);
assert.ok(1+putzSuche.schritteMax+putzSuche.verfeinerung<=20);
const {albedo,diffus}=await wandprobe();
console.log('Putz linear',runde(albedo),'Y',hell(albedo).toFixed(4),'diffus mit ARM',runde(diffus));
assert.ok(hell(albedo)>=.5 && hell(albedo)<=.7,'Kalkputz außerhalb der Vorgabe');
assert.ok(hell(diffus)>.77*hell(albedo) && hell(diffus)<hell(albedo),'Verdeckung am Putz prüfen');

// Vergleichswert aus demselben Raster in Runde 3. Unter der Annahme gleich
// bleibender Bestrahlung die gemittelten Spielwerte der Leitung zurückrechnen.
// AgX ist nicht linear. Diese Näherung ersetzt kein gerendertes Bild.
type RGB=[number,number,number];
const vorher=[.2076,.1797,.1280];
const kurve=(rgb:RGB)=>new T.Color(...agxMitLook(rgb,1)).convertLinearToSRGB().toArray();
function prognose(mittel:RGB) {
  const licht:RGB=[.02,.02,.02];
  for(let i=0;i<24;i++) {
    const farbe=kurve(licht);
    for(let k=0;k<3;k++) licht[k]*=mittel[k]/(255*farbe[k]);
  }
  kurve(licht).forEach((v,k)=>assert.ok(Math.abs(255*v-mittel[k])<.1));
  for(let k=0;k<3;k++) licht[k]*=diffus[k]/vorher[k];
  return kurve(licht).map(x=>Math.round(x*255));
}
console.log('AgX-Näherung ort-0',prognose([35,29,19]),'Nahbild',prognose([54,47,35]));
// Untergrenzen als Setzung gegen die nahezu schwarzen Karten der Runde 3.
for(const [name,minimum] of Object.entries({Torlamellen:.32,Spritzwasser:.2,Bruchkante:.22,
  Dachpfanne:.13,Nagelbrett:.16,Flickblech:.16})){
  const m=material(name),bild=await karte(m.map!);
  const mittel=[0,0,0],ton=m.color.toArray();
  for(let i=0;i<bild.length;i++) mittel[i%3]+=linear[bild[i]]*ton[i%3]*3/bild.length;
  console.log(name,'Karte × Farbton',runde(mittel));
  if(name==='Nagelbrett') {
    const {deckkraft}=m.userData;
    const anstrich=mittel.map((v,k)=>T.MathUtils.lerp(v,[.68,.65,.59][k]*ton[k],deckkraft));
    console.log('Nagelbrett mit Anstrich',runde(anstrich));
    assert.ok(hell(anstrich)>.21 && m.bumpMap===m.map && m.bumpScale>0);
    const lack={...T.ShaderLib.standard};
    m.onBeforeCompile(lack as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
    assert.ok(lack.fragmentShader.includes('mix(holz, vec3(.68,.65,.59), '+deckkraft.toFixed(3)+')'));
  }
  assert.ok(hell(mittel)>minimum && m.emissive.getHex()===0,name);
  const grenze=({Torlamellen:1.17,Bruchkante:1.17} as Record<string,number>)[name];
  if(grenze) assert.ok(Math.max(...mittel)<grenze*Math.min(...mittel),name);
  if(name==='Bruchkante') {
    // Nach der Grauumwandlung legen nur der Unterputzton und die
    // Eckfarben den Farbstich der freigelegten Sandschicht fest.
    const sh={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(sh,{} as T.WebGLRenderer);
    assert.ok(sh.fragmentShader.includes('vec3('+unterputzTon.join(',')+')*grau'));
    for(const teil of teile.filter(t=>t.name===name)) {
      const {putz,color}=teil.geo.attributes;
      for(let j=0;j<putz.count;j++) if(putz.getZ(j)===2) {
        // Auch mit dem Ecklicht maximal 17 % Restfarbstich
        // bezogen auf das wärmere Ziel der Leitung.
        const rgb=sandAbgleich.map((f,k)=>f*color.getComponent(j,k));
        assert.ok(Math.max(...rgb)<grenze*Math.min(...rgb),'Farbstich am Unterputz');
      }
    }
  }
}

// Oberes lackiertes Feld ohne Rost und mit ebener Sicke. Der
// gleiche Lackfaktor muss alle drei Korrekturen multiplizieren.
const blech=teile.find(t=>t.name==='Torlamellen')!.geo.attributes;
const torAlt=dekodiere([73,77,82]), torZiel=dekodiere([80,74,66]);
const torFaktor=[1.209,.926,.646];
assert.ok(torAlt.every((v,k)=>Math.abs(v*torFaktor[k]/torZiel[k]-1)<.01));
let rein=0;
for(let i=0;i<blech.position.count;i++) {
  if(Math.abs(blech.position.getX(i))>1 || blech.position.getY(i)<dorf.muster.torwand.torHoeheM-dorf.muster.torwand.absenkungM-.08) continue;
  const lack=torFaktor.map((k,j)=>blech.color.getComponent(i,j)/k);
  assert.ok(Math.min(...lack)>.96 && Math.max(...lack)-Math.min(...lack)<1e-6);
  rein++;
}
assert.ok(rein>0);
for(const name of ['Blendrahmen','Querprofil','Flügel','Flügelriegel','Kämpfer','Glasleiste']) {
  const m=material(name);
  const lack={...T.ShaderLib.standard};
  m.onBeforeCompile(lack as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
  assert.ok(lack.fragmentShader.includes('mix(holz, vec3(.94,.92,.87), 0.910)'));
  assert.ok(m.color.r>m.color.g && m.color.g>m.color.b && m.color.b>.6 && m.emissive.getHex()===0);
}
// Die Wetterseite hat unten geringere Rückstrahlung als am trockenen Absatz.
const sockel=teile.find(t=>t.name==='Spritzwasser')!.geo.attributes;
const band=(y:number)=>{
  let summe=0,anzahl=0;
  for(let i=0;i<sockel.position.count;i++) if(Math.abs(sockel.position.getY(i)-y)<.001){
    summe+=sockel.color.getY(i);
    anzahl++;
  }
  return summe/anzahl;
};
assert.ok(band(.521)>.75 && band(.05)<band(.521));
for(let i=0;i<sockel.position.count;i++) {
  const p=sockel.position;
  const hoehe=p.getY(i)-b.boden(p.getX(i),p.getZ(i));
  assert.ok(Math.abs(sockel.putz.getW(i)-hoehe)<1e-5);
  assert.equal(sockel.color.getX(i),sockel.color.getY(i));
  assert.equal(sockel.color.getY(i),sockel.color.getZ(i));
}
const glas=material('Glasscheibe');
assert.ok(glas.alphaMap && glas.transparent && !glas.depthWrite && glas.emissive.getHex()===0);
const shader={...T.ShaderLib.standard};
glas.onBeforeCompile(shader as Parameters<typeof glas.onBeforeCompile>[0],{} as T.WebGLRenderer);
assert.match(shader.fragmentShader,/reflect\(-geometryViewDir/);
assert.match(shader.fragmentShader,/texture2D\(alphaMap,uvKrone\)/);
assert.ok(!shader.fragmentShader.includes('#include <alphamap_fragment>'));
assert.match(shader.fragmentShader,/vAlphaMapUv.y/);

// Direkt unter der Leuchte auf der Platte, unverschattet und senkrecht.
// Three.js lights_pars_begin.glsl.js, getDistanceAttenuation. Die Modell-
// Lichtstärke in cd liefert mit Abstand in m die angenäherte Beleuchtung in lx.
const lampe=haus.getObjectByName('Arbeitslicht');
assert.ok(lampe instanceof T.PointLight && lampe.decay===2);
const platte=teile.find(t=>t.name==='Arbeitsplatte')!;
const hoehe=new T.Box3().setFromBufferAttribute(platte.geo.getAttribute('position') as T.BufferAttribute)
  .applyMatrix4(platte.matrix).max.y;
const lux=(cd:number,y:number,grenze:number)=>{
  const d=y-hoehe;
  assert.ok(d>.1 && d<grenze);
  return cd/d**2*(1-(d/grenze)**4)**2;
};
const alt=lux(4.8,1.033,1.62),neu=lux(lampe.intensity,lampe.position.y,lampe.distance);
console.log('Werkbank direkt unter der Lichtquelle, lx',runde([alt,neu]));
assert.ok(neu>9 && neu<alt*.16,'Licht auf der Platte außerhalb der gesetzten Spanne');
