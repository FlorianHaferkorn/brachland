/** D1721. Eckwuchs, Kontakt und Kosten der getrennt schaltbaren Nahpflanzen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import blatt from '../content/hausblaetter/foersterhaus.json';
import randblatt from '../content/hausblaetter/zuschnitte/hausrand-1683.json';
import { Hausblatt, Hausrand } from '../src/data/schema.js';
import { halmorte } from '../src/world/reihengarten.js';
import { hauslage } from '../src/world/hauslage.js';
import { freierHaussaum, hausfarne, haussaum, wiesenausschnitt } from '../src/world/haussaum.js';
import { krautMaterial } from '../src/scenes/Hofkraut.js';
import { BLATTHANG } from '../src/world/grasfluss.js';
import { BIOM_FARBE } from '../src/world/terrain.js';
import { baueBodenMaterial } from '../src/world/bodenmaterial.js';
import { hausboden } from '../src/world/hausboden.js';
import { hausabstand, hauswiese, kiesbreite, pfadabstand, pfadrand, ranken, saumplan, trampelrand, wiesenkarten } from '../src/world/haussaumplan.js';
import { FELDWEG_TEILE, hoeheAufFlaeche, LOD_STUFEN, type HoehenFeld } from '../src/world/lod.js';

const b = Hausblatt.parse({...blatt,spiel:{...blatt.spiel,runde:2}}), w = b.breite/2;
const {bankachse,bank}=blatt.vorplatz, umfeld=b.spiel.umfeld;
const l = hauslage(b,[4,3],.61,[0,20],2,[
  {art:'Bank',x0:bankachse-bank[0]/2,x1:bankachse+bank[0]/2,z0:w,z1:w+bank[1],hoehe:bank[2]},
]);
// Die geneigte Prüfebene deckt feste Höhen und vertauschte Hausachsen auf.
const feld = { hoehe:(x:number,z:number)=>2+.029*x-.12*z, breiteMeter:64, tiefeMeter:64,
  bodenfarbe:(_x,_z,ton)=>ton.set(BIOM_FARBE.wiese) } as HoehenFeld;

test('Ein Wurzelstock mit angeschlossenen Seitentrieben am Giebel und über dem ganzen Fenster',()=>{
  const holz = ranken(b).filter(a=>!a.wein), wurzeln = b.vorplatz.efeu.wurzeln;
  assert.deepEqual(ranken(b),ranken(b));
  const erreicht = new Set<typeof holz[number]['von']>();
  const achse = Math.min(...b.raster), f = b.fenster;
  for (const {von,bis,radius} of holz) {
    assert(erreicht.has(von) || (von.y===0 && wurzeln.includes(von.u)));
    assert(von.u*bis.u>=0,'Keine Abkürzung durch die Hausecke');
    assert(radius>0 && radius<=b.vorplatz.efeu.trieb);
    for (let i=0;i<=10;i++) {
      const u = von.u+(bis.u-von.u)*i/10, y = von.y+(bis.y-von.y)*i/10;
      assert(y>=0 && y<b.geschoss-b.laube.balken);
      assert(Math.abs(u-achse)>f.breite || y<f.bruestung || y>f.bruestung+f.hoehe);
    }
    erreicht.add(bis);
  }
  assert(holz.some(({bis})=>bis.u<0));
  assert(holz.some(({bis})=>bis.u>achse+f.breite/2 && bis.y>f.bruestung+f.hoehe));
});

test('Saum schützt Tritt und Einbauten, Farn und Horste bleiben vor der Wand',()=>{
  const frei = freierHaussaum([l]);
  assert(frei(...l.welt(b.tuer.x,w+b.tuer.tritt)));
  assert(frei(...l.welt(1,w+b.spiel.saum.breiteM)));
  assert(frei(...l.welt(b.tuer.x,w+b.laube.tiefe+1)));
  for (const art of ['farn','gras'] as const) {
    const plan = saumplan(l,art);
    assert.deepEqual(plan,saumplan(l,art));
    assert.equal(plan.length,b.spiel.saum[art]);
    for (const {u,v,radius} of plan) {
      assert(Math.abs(u-b.tuer.x)>=b.tuer.breite+radius);
      assert(v>w+radius);
      assert(l.teile.every(t=>u<=t.x0-radius || u>=t.x1+radius || v>=t.z1+radius));
    }
  }
  const farne = hausfarne(l,feld);
  assert.equal(farne.length,b.spiel.saum.farn);
  const glb=readFileSync('public/props/farn_scan_a.glb');
  const daten=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  const scan=daten.accessors[daten.meshes[0].primitives[0].attributes.POSITION];
  const [klein,gross]=umfeld.wuchshoeheM.farn;
  for (const {art,variante,position:[x,y,z],skalierung} of farne) {
    assert(art==='farn' && variante===1);
    assert.equal(y,hoeheAufFlaeche(feld,x,z));
    assert(skalierung*scan.max[1]>=klein-.001 && skalierung*scan.max[1]<=gross);
    assert(scan.min[1]<0,'Wurzeln unter der Erde');
  }
  assert(farne.filter(p=>l.lokal(p.position[0],p.position[2])[0]<l.teile[0].x0).length>=2,
    'Mindestens zwei Farne neben der Bank');
});

test('Kies in Weltmetern, Grasfüße auf dem Boden, Schalter und Dreieckkosten',t=>{
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({width:1024,height:1024}));
  });
  const auflage = (x:number,y:number,z:number)=>assert(Math.abs(y-hoeheAufFlaeche(feld,x,z))<1e-5);
  for (const [pflanzen,gras,zahl] of [[true,true,4],[true,false,3],[false,false,1]] as const) {
    const s = haussaum(l,feld,{value:0},new THREE.Vector2(0,1),()=>{},m=>m.clone(),gras,pflanzen);
    t.after(()=>s.entsorge());
    const netze = s.gruppe.children as THREE.Mesh[];
    assert.equal(netze.length,zahl);
    for(const netz of netze) {
      const m = netz.material as THREE.MeshStandardMaterial;
      const sh={...THREE.ShaderLib.standard,uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms)};
      m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
      assert.equal(sh.uniforms.uHausRand.value.z,8);
      assert(sh.fragmentShader.includes('smoothstep(uHausRand.z-1.,uHausRand.z,abstandHaus)'));
    }
    const kies = netze[0].geometry, p = kies.getAttribute('position'), uv = kies.getAttribute('uv');
    for (let i=0;i<p.count;i++) {
      const x = p.getX(i), z = p.getZ(i), [u,v] = l.lokal(x,z);
      auflage(x,p.getY(i),z);
      assert(Math.abs(u-uv.getX(i)*2)<1e-5 && Math.abs(v-w+uv.getY(i)*2)<1e-5);
      assert(kies.getAttribute('normal').getY(i)>.98);
      const schritt=LOD_STUFEN[0].schritt/FELDWEG_TEILE;
      assert.equal((x+feld.breiteMeter/2)%schritt,0);
      assert.equal((z+feld.tiefeMeter/2)%schritt,0);
      const breite=v-w+kies.getAttribute('kiesrand').getX(i);
      assert(breite>=kiesbreite(l,u)-1e-5);
      if (Math.abs(u-bankachse)<bank[0]/2) assert(breite>=bank[1]+b.tuer.tritt);
    }
    if (gras) {
      const horste = netze[3] as THREE.InstancedMesh, m = new THREE.Matrix4();
      assert.equal(horste.count,2*(b.spiel.saum.gras+umfeld.horste+umfeld.stauden));
      for (let i=0;i<horste.count;i++) {
        horste.getMatrixAt(i,m);
        auflage(m.elements[12],m.elements[13],m.elements[14]);
      }
    }
    const kosten = netze.reduce((n,m)=>n+m.geometry.index!.count/3*(m instanceof THREE.InstancedMesh ? m.count : 1),0);
    // D1721 Runde 3 ohne 6 × 784 D229-Weltdreiecke plus das
    // Nahbudget für zusätzliche Horste und die Anpassung des Kieses.
    assert(kosten<=19_972+13_000);
  }
});

test('Hochwuchs belegt die Karte und der Trittpfad hat beidseitig dichte Säume',()=>{
  const atlas=JSON.parse(readFileSync('public/material/gras-horste.json','utf8'));
  const {stauden,aehren}=wiesenkarten(atlas.kacheln);
  assert(stauden.length>=2 && aehren.length>=3);
  assert([...stauden,...aehren].every(k=>k.hoehe!>.8*k.groesse));
  const wiese=hauswiese(l).filter(a=>!a.kraut);
  const mittel=(liste:typeof wiese)=>liste.reduce((s,a)=>s+a.mass,0)/liste.length;
  const innen=wiese.filter(a=>hausabstand(b,a.u,a.v)<b.laube.tiefe);
  const aussen=wiese.filter(a=>hausabstand(b,a.u,a.v)>umfeld.radiusM/2);
  assert(mittel(innen)>mittel(aussen)+.10,'Über 10 cm Höhenunterschied, Setzung');
  // Summe der Standflächen je Quadratmeter beiderseits des Pfads.
  // Die Kreisflächen müssen sich überlagern. Lücken im Alpha des
  // jeweiligen Fotos sind erst in der Spielansicht prüfbar.
  for (const x of [1,2,3,4,5,10,11,12,13,14]) for (const d of [2,3,4]) {
    const flaeche=wiese.filter(a=>a.u>=x && a.u<x+1 && a.v>=w+d && a.v<w+d+1)
      .reduce((summe,a)=>summe+Math.PI*(a.mass*.84)**2,0);
    assert(flaeche>1.5,'Überlappende Horste vor der Fassade bei '+x+' / '+d+' m');
  }
  for(const seite of [-1,1]) for(let d=2;d<6;d++) {
    const horste=wiese.filter(a=>a.v-w>=d && a.v-w<d+1 &&
      (a.u-b.tuer.x+pfadabstand(b,b.tuer.x,a.v))*seite>0 &&
      pfadabstand(b,a.u,a.v)<umfeld.pfadM/2+1);
    assert(horste.length>=30,'Mindestens 30 Horste je m² am Pfad, Setzung');
  }
});

test('D272 nutzt die Scan-Höhe bis zur Spitze, die Wurzeln bleiben in derselben Atlaszeile',()=>{
  const atlas=JSON.parse(readFileSync('public/material/gras-horste.json','utf8'));
  const {decke}=wiesenkarten(atlas.kacheln);
  assert(decke.length>=3);
  for (const k of atlas.kacheln) {
    const [x,y,w,h]=wiesenausschnitt(k);
    const [u,v,du,dv]=k.rect;
    assert(Math.abs((1-v-y)*atlas.hoehe-4)<1e-8);
    assert(x>u && x+w<u+du && y+h>1-v-dv);
    assert(Math.abs(-h/dv*k.groesse-k.hoehe)<.002,'2 mm Rundungsspielraum der Atlasmaße');
  }
});

test('Der Vorplatz hat acht Meter Radius und der Trittpfad bleibt bis zum Weg frei',()=>{
  const frei=freierHaussaum([l]);
  const weg=(x:number,z:number)=>Math.max(0,7+w-l.lokal(x,z)[1]);
  const stellen=hauswiese(l,weg);
  assert.deepEqual(stellen,hauswiese(l,weg));
  assert.equal(stellen.filter(a=>a.kraut).length,umfeld.stauden);
  assert.equal(stellen.filter(a=>!a.kraut).length,umfeld.horste);
  assert.equal(umfeld.radiusM,8);
  for (const {u,v,mass,kraut} of stellen) {
    const d=hausabstand(b,u,v), rand=mass*(kraut ? .5 : .84);
    assert(d>rand && d+rand<=8);
    if(v>w && u>=0 && u<=b.laenge) assert(d>=kiesbreite(l,u)+rand);
    assert(pfadabstand(b,u,v)>=umfeld.pfadM/2+rand);
    assert(weg(...l.welt(u,v))>=rand);
    assert(l.teile.every(t=>u<=t.x0-rand || u>=t.x1+rand || v<=t.z0-rand || v>=t.z1+rand));
  }
  for(let d=0;d<7;d+=.1) assert(frei(...l.welt(b.tuer.x-.12*d*(1-Math.exp(-d/2)),w+d)));
  assert(!frei(...l.welt(b.tuer.x,w+9)));
  for(const an of [false,true]) {
    const m=baueBodenMaterial();
    if (an) hausboden([l])(m);
    const sh={...THREE.ShaderLib.standard,uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms)};
    m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    assert.equal(sh.fragmentShader.includes('uHausort0'),an);
    assert.equal(sh.fragmentShader.includes('vec3 streuHaus'),an);
    if(an) {
      assert(sh.fragmentShader.includes('smoothstep(uGrundriss0.z-1.,uGrundriss0.z,abstand)'));
      assert(sh.fragmentShader.includes('1.-smoothstep(uGrundriss0.z,uGrundriss0.z+1.,abstand)'));
      assert(sh.fragmentShader.includes('if (abstand < uGrundriss0.z+1.)'));
      assert(sh.fragmentShader.includes('mix(diffuseColor.rgb,decke,anteil)'));
      assert(sh.fragmentShader.includes('textureGrad(uWieseNormal'));
      assert(sh.fragmentShader.includes('step(uGrundriss0.y,ort.y)'));
      const o=sh.uniforms.uHausort0.value, [x,z]=l.welt(2,w+1);
      assert(Math.abs((x-o.x)*o.z+(z-o.y)*o.w+b.laenge/2-2)<1e-8);
      assert(Math.abs((z-o.y)*o.z-(x-o.x)*o.w-w-1)<1e-8);
      assert.equal(sh.uniforms.uGrundriss0.value.z,8);
      assert.equal(sh.uniforms.uPfad0.value.y*2,umfeld.pfadM);
    }
    m.dispose();
  }
});

test('Wein am Giebel wächst aus dem Boden und bleibt an der untersten Laube',()=>{
  const erreicht=new Set(), zweige=ranken(b).filter(a=>a.wein);
  const grenze=b.geschoss-b.laube.balken;
  for (const {von,bis} of zweige) {
    assert(erreicht.has(von) || (von.y===0 && umfeld.wein.includes(von.u)));
    assert(von.u*bis.u>=0 && bis.y>0 && bis.y<grenze);
    assert(bis.u<b.raster[0]-b.fenster.breite || bis.y<b.fenster.bruestung ||
      bis.y>b.fenster.bruestung+b.fenster.hoehe);
    erreicht.add(bis);
  }
  assert(zweige.some(a=>a.bis.u<-.5));
  assert(zweige.some(a=>a.bis.y>grenze-b.vorplatz.efeu.blatt));
});

test('Beide Enden jeder Windkarte schließen auf geneigten Geländedreiecken an',t=>{
  t.mock.method(THREE.ImageLoader.prototype,'load',()=>({}));
  const s=haussaum(l,feld,{value:0},new THREE.Vector2(0,1),()=>{},krautMaterial,true,true);
  t.after(()=>s.entsorge());
  const gras=s.gruppe.children[3] as THREE.InstancedMesh;
  assert(!gras.castShadow && gras.receiveShadow);
  const material=gras.material as THREE.MeshStandardMaterial;
  const sh={...THREE.ShaderLib.standard,uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms)};
  material.onBeforeCompile(sh as Parameters<typeof material.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
  assert.equal(material.side,THREE.DoubleSide);
  assert(sh.vertexShader.includes('vec2 hang = fusskante.zw + flanke'));
  assert(sh.fragmentShader.indexOf('normal = normalize(vNormal)')>sh.fragmentShader.indexOf('#include <normal_fragment_maps>'));
  assert(sh.fragmentShader.indexOf('normal = normalize(vNormal)')<sh.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  const fuss=gras.geometry.getAttribute('fusskante'), m=new THREE.Matrix4(), p=new THREE.Vector3();
  assert.equal(gras.count,2*(b.spiel.saum.gras+umfeld.horste+umfeld.stauden));
  for (let i=0;i<gras.count;i++) {
    gras.getMatrixAt(i,m);
    // Exakter Gradient der Prüfebene, unabhängig von der Kartendrehung.
    assert(Math.abs(fuss.getZ(i)+.029*BLATTHANG)<1e-5);
    assert(Math.abs(fuss.getW(i)-.12*BLATTHANG)<1e-5);
    for(const seite of [-1,1]) {
      p.set(seite/2,seite<0 ? fuss.getX(i) : fuss.getY(i),0).applyMatrix4(m);
      assert(Math.abs(p.y-hoeheAufFlaeche(feld,p.x,p.z))<.00001);
    }
  }
});

test('D1784: Trampelpfad mit eigener Randlinie, Trittmitte frei, Gras vom Rand herein, Ende am Weg',()=>{
  const wiese=Hausrand.parse(randblatt).wiese!, ende=wiese.pfadEndeM, breiten:number[]=[];
  for(let d=0;d<ende;d+=.1) for(const seite of [-1,1]) {
    const rand=trampelrand(b,d,seite);
    assert(rand>.15 && rand<umfeld.pfadM*.65);
    breiten.push(rand);
    const mitte=b.tuer.x-.12*d*(1-Math.exp(-d*.5));
    assert(Math.abs(pfadrand(b,mitte+seite*rand,w+d,ende))<1e-9);
  }
  assert(Math.max(...breiten)-Math.min(...breiten)>.25,'Unregelmäßige Breite, Setzung');
  assert.equal(pfadrand(b,b.tuer.x,w+ende+.01,ende),Infinity);
  const {orte,kachel}=halmorte(wiese,b);
  const vorn=orte.filter(([,v])=>v>w+2 && v<w+ende);
  assert(vorn.every(([u,v])=>pfadabstand(b,u,v)>=.16));
  // Je Horst gegen das Maß seiner Kachel: am Rand kurz, einen Meter weiter in voller Höhe.
  const mass=(von:number,bis:number)=>{
    const a=vorn.filter(ort=>kachel.get(ort)!.art==='gruen' && pfadrand(b,ort[0],ort[1],ende)>=von && pfadrand(b,ort[0],ort[1],ende)<bis);
    assert(a.length>20);
    return a.reduce((s,ort)=>s+ort[4]/kachel.get(ort)!.groesse,0)/a.length;
  };
  assert(mass(-.2,.15)<.6*mass(1,2));
  // Dieselbe Linie im Bodenprogramm.
  const m=baueBodenMaterial();
  hausboden([l],()=>wiese)(m);
  const sh={...THREE.ShaderLib.standard,uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms)};
  m.onBeforeCompile(sh as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
  assert(sh.fragmentShader.includes('uPfad0.y*(.78+.27*sin(vorn*.93+2.1*seite+1.3*sin(vorn*.41))'));
  assert(sh.fragmentShader.includes('+.17*sin(vorn*2.7+1.7*seite+1.9*sin(vorn*1.13)))'));
  assert.deepEqual(sh.uniforms.uWieseMulde0.value.toArray(),[wiese.boden.muldeM,ende]);
  assert(!/uWieseMulde(?!0)/.test(sh.fragmentShader));
  m.dispose();
});
