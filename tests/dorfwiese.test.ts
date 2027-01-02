/** D1635. Der Bergwiesenbestand der Werkstatt im Gelände von ort-0. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import dorf from '../content/dorfheute.json';

// Die Wiese liegt dort, wo seit D1834 der Wirtshof steht; geprüft wird der Stand ohne ihn.
// D1420: Der Messplatz an der Milbinger Straße liegt auf der neuen Hofzufahrt. Gemessen wird der Rasen, der ohne sie dort steht.
const welt = await ladeSpielwelt('oental', 'dorfheute=1&wirtshof=0&milbingerhof=0');
const { feld, boden } = welt;
const { DORFWIESE, blockpflanzen, blockanteil, WIESENNETZE, dorfwiesenAnteil, dorfhalm, dorfsaum } = await import('../src/world/dorfwiese.js');
const { hofnarbe, narbenstreu, NARBENARTEN, torwegrand, scanwiese, rasenwuchs, SCANARTEN, KRAEUTER } = await import('../src/world/dorfwiese.js');
const { sammleWiese, WINDRICHTUNG } = await import('../src/world/bergwiese.js');
const { wiesennetz } = await import('../src/world/bergwiesenbau.js');
const { baueGrasteppich } = await import('../src/world/grasteppich.js');
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const { wegTest } = await import('../src/world/props.js');
const { gesperrt } = await import('../src/world/bauwerke.js');
const { istLoserFeldweg } = await import('../src/world/feldwegrelief.js');
const saum = baueStrassenwuchsfeld(welt.welt, welt.region.strassenkulisse, welt.bewohnt);
const ausgebaut = new Set(welt.region.strassenkulisse?.flatMap(s => s.wege.map(w => w.osmWeg)));
const weg = wegTest(welt.welt, feld, undefined, undefined, (x,z) => (saum.probe(x,z)?.gras ?? 0) > 0, true,
  undefined, w => istLoserFeldweg(w, ausgebaut));
const ort = {
  hoehe: boden.hoeheAn, biom: feld.biom,
  aufgabe: (x: number,z: number) => saum.aufgabeFuer(undefined,x,z),
  wandabstand: (x: number,z: number) => feld.hausplanum?.wandabstand(x,z) ?? Infinity,
  belegt: (x: number,z: number) => weg(x,z) || feld.wasserTiefe(x,z) > .02 || gesperrt(x,z,'streu'),
};
assert.ok(DORFWIESE);
assert.equal(ort.biom(696,-657),'siedlung');
assert.equal(ort.aufgabe(696,-657),0);
const grund = feld.bodenfarbe(696,-657,new T.Color());
assert.ok(grund.r / grund.g < .80,'Grünland für die Streuschicht von D1461');
for (const [x,z] of dorf.muster.wiese.torweg) assert.equal(dorfwiesenAnteil(x,z),0);
for (const [x,z] of [[698,-726],[1486,-702],[1346,420],[362,-485]]) assert.equal(dorfwiesenAnteil(x,z),0);
assert.equal(dorfwiesenAnteil(684,-705),1,'Wiese im Rücksprung des Blocks');
const { lagergras } = DORFWIESE;
const lager = (x:number,z:number) => lagergras(x,z,dorfwiesenAnteil(x,z));
assert.equal(lager(684,-705),0,'Kein Lagergras vor dem Block');
for (const [x,z] of dorf.muster.wiese.torweg) assert.equal(lager(x,z),0);
// Unterschied bei 1 m Versatz entlang und quer zum vorherrschenden Wind.
const [u,v] = WINDRICHTUNG;
let laengs=0, quer=0;
for (let x=692.5;x<=700.5;x+=.25) for (let z=-662.5;z<=-656;z+=.25) {
  const a = lager(x,z);
  assert.ok(a>=0 && a<=1);
  laengs += Math.abs(lager(x+u,z+v)-a);
  quer += Math.abs(lager(x-v,z+u)-a);
}
assert.ok(quer > 2 * laengs,'Lange Züge in Windrichtung');
const hoch=blockpflanzen(ort,weg.zurWegkante!);
assert.deepEqual(hoch,blockpflanzen(ort,weg.zurWegkante!));
assert.ok(hoch.some(p=>p.art===2 && ort.wandabstand(p.x,p.z)<.5));
for(const art of [0,1]) assert.ok(hoch.some(p=>p.art===art && ort.wandabstand(p.x,p.z)<1.2));
for(const p of hoch) {
  assert.ok(blockanteil(p.x,p.z)>0 && !ort.belegt(p.x,p.z) && weg.zurWegkante!(p.x,p.z)>=.65);
  const wand=ort.wandabstand(p.x,p.z);
  assert.ok(wand>=.22 && p.y===ort.hoehe(p.x,p.z));
  if(p.art<2) assert.ok(wand<dorf.muster.blocksaum.nesselBisM && p.hoehe>=.6 && p.hoehe<=1.2);
}
assert.deepEqual(sammleWiese(684,-701,ort,new Map(),true,DORFWIESE).filter(p=>!p.nurBild),
  sammleWiese(684,-701,ort,new Map(),true),'Auch vor dem Block bleibt die Spieldeckung gleich');
for (const zug of [0,.5,1]) {
  assert.equal(dorfsaum(0,zug),0);
  assert.equal(dorfsaum(1.8,zug),1);
}
assert.ok(dorfsaum(.8,0) < dorfsaum(.8,1),'Lückige Tropflinie');
const sammlung = () => sammleWiese(696,-657,ort,new Map(),true,DORFWIESE).filter(p => p.nurBild);
const blatt = sammlung();
const dolden = blatt.filter(p => WIESENNETZE[p.art] === 'wildeMoehre' && p.z < -657 && p.z > -664);
assert.ok(dolden.some(p => dolden.some(q => q !== p && Math.hypot(p.x-q.x,p.z-q.z) < 1.5)),
  'Dolden in Gruppen zwischen Torweg und Spieler');
assert.deepEqual(blatt,sammlung());
assert.deepEqual(sammleWiese(696,-657,ort,new Map(),true,DORFWIESE).filter(p => !p.nurBild),
  sammleWiese(696,-657,ort,new Map(),true),'Spielwirksame Halme unverändert');
for (const p of blatt) {
  assert.ok(dorfwiesenAnteil(p.x,p.z) > 0 && !ort.belegt(p.x,p.z));
  assert.ok(ort.wandabstand(p.x,p.z) >= 1.35);
  assert.equal(p.y,boden.hoeheAn(p.x,p.z));
}
const hof = blatt.filter(p=>!blockanteil(p.x,p.z));
let nahzahl=0, fernzahl=0;
for (const art of ['rispe','wildeMoehre','klee'] as const) {
  const i = WIESENNETZE.indexOf(art);
  assert.ok(blatt.some(p => p.art === i), art);
  const nah = wiesennetz(art,1461 + i,false), fern = wiesennetz(art,1461 + i,true);
  const zahl = hof.filter(p=>p.art===i).length;
  assert.ok(zahl>0);
  nahzahl += zahl * nah.index!.count/3;
  fernzahl += zahl * fern.index!.count/3;
  assert.ok(fern.index!.count < nah.index!.count);
  if (art === 'klee') {
    for(const netz of [nah,fern]) {
      const {position:p,color:c}=netz.attributes;
      const rosa = Array.from({length:p.count},(_,j)=>j).filter(j=>c.getZ(j)>c.getY(j));
      assert.ok(rosa.length>0);
      // Sechs Köpfe je Stock, drei Blattkränze zu je drei bzw. sieben Blättern.
      const schritt=rosa.length/6;
      for(let j=0;j<rosa.length;j+=schritt) {
        let d=0;
        for(let a=j;a<j+schritt;a++) for(let b=j;b<a;b++)
          d=Math.max(d,Math.hypot(p.getX(rosa[a])-p.getX(rosa[b]),p.getZ(rosa[a])-p.getZ(rosa[b])));
        for(const klee of blatt.filter(p=>p.art===i)) assert.ok(d*klee.mass>=.01 && d*klee.mass<=.02);
      }
    }
  }
  if (art === 'wildeMoehre') {
    nah.computeBoundingBox();
    assert.equal(nah.boundingBox!.min.y,0);
    assert.ok(nah.boundingBox!.max.y > .55 && nah.boundingBox!.max.y < .7);
    // Außenkanten der elfenbeinfarbenen Blütenblätter, beide Netzstufen
    // und alle Wachstumsmaße vor dem entfernungsgesteuerten Auslauf.
    for (const netz of [nah,fern]) {
      const {position:p,color:c}=netz.attributes;
      let d=0;
      for (let a=0;a<p.count;a++) if (c.getZ(a)>.3)
        for (let b=0;b<a;b++) if (c.getZ(b)>.3)
          d=Math.max(d,Math.hypot(p.getX(a)-p.getX(b),p.getZ(a)-p.getZ(b)));
      for (const dolde of blatt.filter(p=>p.art===i))
        assert.ok(d*dolde.mass>=.06 && d*dolde.mass<=.10,'Doldendurchmesser in m');
    }
  }
  nah.dispose(); fern.dispose();
}
// Runde 8 im Ortsbestand, vor Sichtauswahl, jede Fassung für sich.
assert.ok(hof.length<=81 && nahzahl<=28898 && fernzahl<=7876);

const narbe=hofnarbe(ort);
assert.deepEqual(narbe,hofnarbe(ort));
const gruen=narbe.filter(p=>p.art!=='kies' && p.art!=='falllaub');
let dreiecke=0;
for (const [i,art] of NARBENARTEN.entries()) {
  const netz=wiesennetz(art,1635+i,false), gruppe=narbe.filter(p=>p.art===art);
  assert.ok(gruppe.length>0,art);
  const streu=narbenstreu(narbe,art);
  dreiecke+=streu.length*netz.index!.count/3;
  const kies=streu.slice(gruppe.length);
  if(art==='kies') assert.ok(kies.length>0);
  else assert.equal(kies.length,0);
  for(const p of kies) {
    assert.ok(rasenwuchs(p.x,p.z).dichte<.15 && torwegrand(p.x,p.z)>dorf.muster.wiese.saumbreiteM);
    assert.ok(!ort.belegt(p.x,p.z) && p.y===ort.hoehe(p.x,p.z) && p.mass<=.65);
  }
  for (const {x,y,z} of gruppe) {
    assert.ok(!ort.belegt(x,z) && ort.wandabstand(x,z)>.15 && torwegrand(x,z)>0);
    assert.equal(y,ort.hoehe(x,z));
    if (art==='kies'||art==='falllaub') assert.ok(torwegrand(x,z)<dorf.muster.wiese.saumbreiteM);
  }
  const p=netz.attributes.position;
  assert.ok(Array.from({length:p.count},(_,j)=>j)
    .some(j=>p.getX(j)===0 && p.getY(j)===0 && p.getZ(j)===0),art+' hat Bodenkontakt');
  netz.dispose();
}
const kurz=gruen.filter(p=>p.art==='kurzgras').length, lang=gruen.filter(p=>p.art==='hochgras').length;
for (const [i,n] of [kurz,gruen.length-kurz-lang,lang].entries())
  assert.ok(Math.abs(n/gruen.length-dorf.muster.wiese.anteile[i])<.03,'Mischung nach bewachsenen Zellen');
console.log({dreiecke,kurz,kraut:gruen.length-kurz-lang,lang,streu:narbe.length-gruen.length});
const pflanzen=scanwiese(ort,narbe);
assert.deepEqual(pflanzen,scanwiese(ort));
const {wechselM,auslaufM}=dorf.muster.wiese.scan;
assert.ok(wechselM[0]<wechselM[1] && wechselM[1]<=auslaufM[0] && auslaufM[0]<auslaufM[1]);
assert.equal(auslaufM[1],14,'Die gescannten Begleitpflanzen enden bei 14 m');
const {baueScanwiese}=await import('../src/scenes/Dorfgras.js');
const glb=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/material/dorf11/wiese.glb')).buffer,'');
const wiese=baueScanwiese(pflanzen,glb.scene,[new T.Texture(),new T.Texture(),new T.Texture()],{value:0});
let leicht=0;
for(const p of pflanzen) {
  assert.ok(!ort.belegt(p.x,p.z) && ort.wandabstand(p.x,p.z)>.15 && torwegrand(p.x,p.z)>0);
  assert.equal(p.y,ort.hoehe(p.x,p.z));
  assert.ok(p.mass>=.7 && p.mass<=1.3);
}
assert.equal(wiese.gruppe.getObjectByName('bermuda'),undefined,'Keine flachen Bermuda-Netze in der kurzen Narbe');
for (const art of SCANARTEN.filter(a=>a!=='bermuda')) {
  const zellen=pflanzen.filter(p=>p.art===art).sort((a,b)=>Math.floor(a.x)-Math.floor(b.x) || a.z-b.z);
  assert.ok(zellen.length>0);
  let voll=0;
  for (const fern of [false,true]) {
    const n=wiese.gruppe.getObjectByName(art+(fern?'Fern':'')) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
    assert.equal(n.count,zellen.length);
    assert.ok(n.receiveShadow && !n.castShadow && !n.material.transparent);
    assert.ok(n.material instanceof T.MeshStandardMaterial && n.material.alphaTest>0 && n.material.alphaToCoverage);
    assert.equal(!!n.material.roughnessMap,!fern);
    assert.equal(n.material.aoMap,null,'Keine zweite ARM-Probe');
    assert.equal(!!n.material.normalMap,!fern);
    const stufe=n.count*n.geometry.index!.count/3;
    if(fern) { assert.ok(stufe<voll); leicht+=stufe; } else { voll=stufe; dreiecke+=voll; }
    const p=n.geometry.attributes.position;
    assert.ok(Array.from({length:p.count},(_,j)=>j)
      .some(j=>p.getX(j)===0 && p.getY(j)===0 && p.getZ(j)===0),art+' hat Bodenkontakt');
    const m=new T.Matrix4(),v=new T.Vector3();
    for (const [j,zelle] of zellen.entries()) {
      n.getMatrixAt(j,m);
      const wurzel=v.setFromMatrixPosition(m);
      const grund=ort.hoehe(wurzel.x,wurzel.z);
      assert.ok(wurzel.y<=grund && grund-wurzel.y<.003);
      let h=0;
      for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(m);
        h=Math.max(h,v.y-grund);
      }
      const [ab,bis]=zelle.hoch?[.16,.30]:[.02,.13];
      assert.ok(h>=ab && h<=bis,art+' '+h);
    }
    const shader={...T.ShaderLib.standard,uniforms:{}};
    n.material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
    assert.ok(shader.vertexShader.includes('wind') && shader.fragmentShader.includes('fernanteil'));
    assert.ok(shader.vertexShader.includes('vWeite >= '+(fern?auslaufM[1]:wechselM[1]).toFixed(3)));
    assert.equal(shader.fragmentShader.includes('texelRoughness.r'),!fern);
    assert.ok(shader.fragmentShader.includes('normal *= faceDirection') && shader.fragmentShader.includes('min(0.,dot(normal,oben))'));
    // Nach der Hüllenkorrektur bekommen beide Seiten Licht vom Himmel.
    // Auch nach der Skalierung darf keine Normale abwärts zeigen.
    const normale=n.geometry.attributes.normal;
    const achse=new T.Matrix3();
    for (const j of [0,zellen.length-1]) {
      n.getMatrixAt(j,m);
      achse.getNormalMatrix(m);
      for(let i=0;i<normale.count;i++) for(const seite of [1,-1]) {
        v.fromBufferAttribute(normale,i).applyNormalMatrix(achse).multiplyScalar(seite);
        v.y+=.46 - 2*Math.min(0,v.y);
        assert.ok(v.normalize().y>.4);
      }
    }
  }
}
const kraeuter=pflanzen.filter(p=>!p.hoch).length;
const flaeche=gruen.length*dorf.muster.wiese.narbenrasterM**2;
const beikraut=hof.filter(p=>['klee','wildeMoehre'].includes(WIESENNETZE[p.art])).length;
console.log({kraeuter,beikraut,flaeche,krautJeM2:(kraeuter+beikraut)/flaeche});
assert.ok((kraeuter+beikraut)/flaeche<=.5 && (kraeuter+beikraut)/flaeche>=.45);
for(const art of KRAEUTER) {
  const gruppe=pflanzen.filter(p=>p.art===art);
  assert.ok(gruppe.length>=10);
  assert.ok(gruppe.filter(p=>gruppe.some(q=>q!==p && (p.x-q.x)**2+(p.z-q.z)**2<.6**2)).length>.6*gruppe.length);
}
console.log('Scans einschließlich Streu',dreiecke,'vereinfacht ohne Streu',leicht,'Standorte',pflanzen.length);
assert.ok(dreiecke<=100_000,'Zusatznetze vor Sichtauswahl');
const kamera=new T.PerspectiveCamera(54,1.5,.1,150);
kamera.position.set(696,63,-652);
kamera.lookAt(696,59,-662);
kamera.updateMatrixWorld();
wiese.sichte(kamera);
const stand=()=>wiese.gruppe.children.map(o=>(o as T.InstancedMesh).instanceMatrix.version);
const versionen=stand();
wiese.sichte(kamera);
assert.deepEqual(stand(),versionen,'Kein neuer Upload im Stand');
kamera.position.z+=15;
kamera.updateMatrixWorld();
wiese.sichte(kamera);
assert.ok(wiese.gruppe.visible && wiese.gruppe.children.every(o=>!o.visible));
// Der Testort bei +23 m liegt jenseits der gesamten Gruppe.
kamera.position.z+=8;
kamera.updateMatrixWorld();
wiese.sichte(kamera);
assert.ok(!wiese.gruppe.visible);
kamera.position.z+=60;
wiese.sichte(kamera);
assert.ok(!wiese.gruppe.visible);
wiese.entsorge();

// Die Dichte und die Regelhöhe müssen im tatsächlichen Feld für die Graskarten ankommen.
const ring = baueGrasteppich(feld,weg,1,12,undefined,0,1,undefined,undefined,false,false,saum,true);
ring.ziehNach(696,-657);
const netz = ring.mesh.children[0];
assert.ok(netz instanceof T.Mesh && netz.material instanceof T.MeshStandardMaterial);
const shader = { ...T.ShaderLib.standard, uniforms: {} as Record<string, T.IUniform> };
netz.material.onBeforeCompile(shader as never, {} as T.WebGLRenderer);
const ursprung = shader.uniforms.uFeldUrsprung.value;
const { width, data } = shader.uniforms.uFeld.value.image;
const stelle = (x: number,z: number) => 4 * (Math.floor(x - ursprung.x) + width * Math.floor(z - ursprung.y));
assert.equal(data[stelle(697.5,-665.5)+1],0,'Kern der Trittspur ohne Graskarten');
assert.ok(data[stelle(697.5,-663.5)+1]>.75,'Offene Wiese hinter dem 1,25 m breiten Saum');
// Quer über den Saum links im Ausgangsbild. Unter dem Haus bleibt die
// Dichte null. Erst außerhalb des Überstands setzt hoher Wuchs ein.
assert.equal(data[stelle(691.5,-657.5)+1],0);
const kante = stelle(692.5,-657.5), tropfe = stelle(693.5,-657.5);
assert.ok(ort.wandabstand(692.5,-657.5) > 0 && data[kante+1] > 0);
assert.ok(data[kante+2] > .07 && data[kante+2] < data[tropfe+2] && data[tropfe+2] > .2);
assert.ok(shader.uniforms.uTon.value.image.data[kante+3] > .5, 'Trockenes Altgras am Haus');
assert.equal(netz.material.aoMap,null);
assert.ok(netz.receiveShadow && !netz.castShadow);
assert.ok(shader.fragmentShader.includes('textureGrad(uHofkarte') && shader.vertexShader.includes('vTrieb = vec3'));
assert.ok(shader.vertexShader.includes('dot(hofOrt, hofOrt)') && shader.vertexShader.includes('lichterHof'));
assert.ok(shader.fragmentShader.includes('reflectedLight.indirectDiffuse *= mix(.92, 1., vDorfwiese)'));
assert.ok(shader.fragmentShader.includes("streiflicht * vDorfwiese"));
assert.ok(shader.vertexShader.includes('lager = werkstatt * smoothstep'));
assert.ok(shader.vertexShader.includes('k == 3. && h5 < werkstatt') && shader.vertexShader.includes('narbeHof'));
assert.ok(shader.vertexShader.includes('smoothstep(34.00,40.00, hofDistanz)') &&
  shader.vertexShader.includes('if (frei <= 0.) { gl_Position'),'Keine zweite Grasschicht im Nahbereich');
assert.ok(shader.fragmentShader.includes('reflectedLight.directDiffuse *= 1. + vec3(.45, .29, .08) * streiflicht * vHofstroh'));
let kniehoch = 0, niedrig = 0, stroh = 0, frisch = 0;
for (let x = 690.5; x < 701; x++) for (let z = -663.5; z < -656; z++) {
  // Das Bankett dünnt bis 4,5 m Entfernung aus.
  if (dorfwiesenAnteil(x,z) < 1 || ort.wandabstand(x,z) < 2.2 || ort.belegt(x,z) || (saum.probe(x,z)?.rand ?? Infinity) < 4.5) continue;
  const k = stelle(x,z);
  const trocken = shader.uniforms.uTon.value.image.data[k+3];
  if (lager(x,z)>.8 && trocken>.75 && data[k+2]<.4) stroh++;
  if (lager(x,z)<.2 && trocken<.3 && data[k+2]>.45) frisch++;
  assert.ok(data[k + 1] > .75);
  assert.ok(data[k + 2] >= dorfhalm(0) - 1e-6 && data[k + 2] <= dorfhalm(1) + 1e-6);
  if (data[k + 2] > .45) kniehoch++;
  if (data[k + 2] < .35) niedrig++;
}
assert.ok(kniehoch && niedrig,'Lange und kurze Wuchszüge');
assert.ok(stroh && frisch,'Kurzes trockenes Lagergras neben hohen frischen Horsten im Meterfeld');
ring.dispose();

// Runde 14. Alle Wurzeln und beide Fußkanten der drei Stufen auf dem
// echten Gelände, einschließlich der schwächer besetzten Wegsäume.
const {rasenfeld,halmstreifen,EINSTAND}=await import('../src/world/dorfrasen.js');
const {baueRasen}=await import('../src/scenes/Rasenstufen.js');
const rasen=rasenfeld(ort);
assert.deepEqual(rasen,rasenfeld(ort));
const {stuecke,daten}=rasen;
// Vor dem Übertrag aus Runde 16, dieselbe Welt einschließlich Wetter und Bach.
assert.equal(createHash('sha256').update(JSON.stringify([narbe,stuecke])).update(daten).digest('hex'),
  '7e8830e353b2625fda0b755b77253f47dc560fcda71a1f52a24129ee85616f64','Hofbestand und Wurzelkarte bytegleich');
const {halme,wechselM:wechsel}=dorf.muster.wiese.rasen;
const profile=halme.map((_,i)=>halmstreifen(i));
const besatz=[0,0,0];
let nah=0,weit=0,maxAbstand=-Infinity;
const triebe:{x:number;z:number;h:number;r:number;n:number;k:number}[]=[];
for(const [i,p] of stuecke.entries()) {
  for(let k=0;k<halme[0];k++) {
    const n=(halme[0]*i+k)*8;
    if(!daten[n+3]) continue;
    const x=p.x+daten[n],z=p.z+daten[n+2],h=daten[n+3]-EINSTAND;
    assert.ok(ort.biom(x,z)==='siedlung' && !ort.belegt(x,z) && torwegrand(x,z)>0 && ort.wandabstand(x,z)>.15);
    assert.ok(Math.abs(p.y+daten[n+1]-ort.hoehe(x,z)+EINSTAND)<1e-5);
    assert.ok(h>=.06-1e-6 && h<=.24+1e-6);
    for(const [stufe,profil] of profile.entries()) {
      if(k>=halme[stufe]) continue;
      for(const [b] of profil.slice(0,2)) {
        const a=-daten[n+5]*b, c=daten[n+4]*b;
        const fuss=p.y+daten[n+1]+a*p.dx+c*p.dz;
        maxAbstand=Math.max(maxAbstand,fuss-ort.hoehe(x+a,z+c));
      }
      // Gemeinsame, vollständig nutzbare 5 x 6 m am Hang, Lücken zählen mit.
      if(x>=694 && x<699 && z>=-663 && z< -657) besatz[stufe]++;
    }
    const a=rasenwuchs(x,z);
    assert.ok(a.dichte>0 && a.dichte<=1);
    nah+=Math.abs(a.hoehe-rasenwuchs(x+.1,z).hoehe);
    weit+=Math.abs(a.hoehe-rasenwuchs(x+1.5,z).hoehe);
    triebe.push({x,z,h,r:daten[n+6],n,k});
  }
}
const dichten=besatz.map(n=>n/30);
console.log({stuecke:stuecke.length,halme:triebe.length,dichten,maxAbstand});
assert.ok(maxAbstand<=.01,'Keine schwebende Fußkante');
assert.ok(weit>3*nah,'Benachbarte Büschel teilen den Wuchszug');
assert.ok(triebe.some(p=>p.h>.175) && triebe.some(p=>p.h<.08));
// Dichte und Höhe am Bild gegen das Zielbild eingestellt (Leitung, 27.12.2026). Vorher 400/120/25 je m² und 18 cm.
for(const [i,ziel] of [800,267,67].entries()) assert.ok(Math.abs(dichten[i]/ziel-1)<.15);
for(const [x,z] of [[696.3,-656.8],[696,-662],[693,-663],[699,-661]]) {
  const umkreis=triebe.filter(p=>(p.x-x)**2+(p.z-z)**2<.55**2);
  assert.ok(umkreis.length>250 && umkreis.some(p=>p.h>.10),'Besatz in 55 cm Umkreis bei '+[x,z]);
}
const schuh=triebe.filter(p=>(p.x-696.3)**2+(p.z+656.8)**2<.20**2);
const hoehe=schuh.reduce((s,p)=>s+p.h,0)/schuh.length;
let offen=0;
for(let i=0;i<100;i++) for(let j=0;j<120;j++)
  if(rasenwuchs(694+i*.05,-663+j*.05).dichte<.5) offen++;
const frei=gruen.filter(p=>rasenwuchs(p.x,p.z).dichte<.5).length/gruen.length;
console.log({schuh:schuh.length,hoehe,offen:offen/12000,frei});
assert.ok(frei>.07 && frei<.13,'Lücken über den ganzen Hof');
assert.ok(schuh.length>25 && hoehe>=.05 && hoehe<=.13);
assert.ok(offen/12000>.06 && offen/12000<.14);
// Wuchshüllen der einzelnen Halme im Kern überlappen auch über Stückgrenzen.
const kern=triebe.filter(p=>p.x>=694 && p.x<699 && p.z>=-663 && p.z< -657);
const nachX=kern.slice().sort((a,b)=>a.x-b.x);
const kontakt=nachX.filter((p,i)=>{
  for(let j=i+1;j<nachX.length && nachX[j].x-p.x<.27;j++) {
    const q=nachX[j];
    if((p.x-q.x)**2+(p.z-q.z)**2<(p.r+q.r)**2) return true;
  }
  for(let j=i-1;j>=0 && p.x-nachX[j].x<.27;j--) {
    const q=nachX[j];
    if((p.x-q.x)**2+(p.z-q.z)**2<(p.r+q.r)**2) return true;
  }
  return false;
});
assert.ok(kern.length>10000 && kontakt.length>.95*kern.length);

const bau=baueRasen(rasen,{value:0});
const stufen=bau.gruppe.children as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>[];
assert.equal(stufen.length,3);
for(const [i,n] of stufen.entries()) {
  assert.ok(n.receiveShadow && !n.castShadow && !n.material.transparent);
  assert.ok(n.material instanceof T.MeshLambertMaterial && !n.material.map && !n.material.alphaTest);
  assert.equal(n.geometry.index!.count/3,halme[i]*[5,3,1][i]);
  const {color,position,blatt}=n.geometry.attributes;
  const profil=profile[i];
  for(let j=0;j<position.count;j++) {
    const [b,h,a]=profil[j%profil.length];
    assert.equal(blatt.getX(j),Math.floor(j/profil.length));
    assert.deepEqual([position.getX(j),position.getY(j),position.getZ(j)],[b,h,a].map(Math.fround));
    assert.ok(h===0 || h===1 || a<h,'Gebogener Halm');
    if(h>0) assert.ok(color.getY(j)>color.getY(j-j%profil.length));
    if(h===1) assert.ok(color.getY(j)>color.getX(j) && color.getX(j)>color.getZ(j));
  }
  const shader={...T.ShaderLib.lambert,uniforms:{} as Record<string,T.IUniform>};
  n.material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  assert.equal(shader.uniforms.uWurzeln.value.image.data,daten);
  assert.ok(shader.vertexShader.includes('wind') && shader.vertexShader.includes('position.y * anteil'));
  assert.ok(shader.vertexShader.includes('vec3(-hang.x,1.,-hang.y)'));
  assert.ok(shader.fragmentShader.includes('normal *= faceDirection') && shader.fragmentShader.includes('gegen*gegen*vSpitze'));
  const pruefeBand=(a:number,b:number)=>assert.ok(shader.vertexShader.includes('smoothstep('+a.toFixed(2)+','+b.toFixed(2)+',abstand)'));
  const [a,b]=wechsel[i];
  pruefeBand(a,b);
  if(i<2) pruefeBand((a+b)/2,b);
  if(i>0) {
    const [von,bis]=wechsel[i-1];
    pruefeBand(von,(von+bis)/2);
  }
}
kamera.position.set(696,63,-652);
kamera.updateMatrixWorld();
bau.sichte(kamera);
const zaehle=()=>stufen.map(n=>n.count*n.geometry.index!.count/3);
const dreieckeRasen=zaehle();
console.log('Rasen vor Rasterung für Testkamera',dreieckeRasen);
assert.ok(dreieckeRasen.every(n=>n>0) && dreieckeRasen.reduce((a,b)=>a+b)<400000);
const standRasen=()=>stufen.map(n=>[n.instanceMatrix.version,n.instanceColor!.version]);
const ruhe=standRasen();
bau.sichte(kamera);
assert.deepEqual(standRasen(),ruhe);
kamera.position.z+=22;
kamera.updateMatrixWorld();
bau.sichte(kamera);
assert.ok(!stufen[0].visible && !stufen[1].visible && stufen[2].visible);
kamera.position.z+=40;
kamera.updateMatrixWorld();
bau.sichte(kamera);
assert.ok(!bau.gruppe.visible);

// Perspektivische Deckung auf einer ebenen Probe mit den realen Wurzeln,
// Höhen und Neigungen aus der Hofmitte, bei Windstille. Die Bildfläche
// des 3 x 1 m großen Bodenfensters ist ein Trapez. Überlappung zählt nur
// einmal. Auch Halme vor dem Fenster können einen Strahl verdecken.
function projektion(d:number,stufe:number) {
  const auge=1.7,tiefe=Math.hypot(d,auge),breite=1600,hoehe=400;
  const bild=new Uint8Array(breite*hoehe);
  const yNah=-.5*auge/(tiefe*tiefe-.5*d),yFern=.5*auge/(tiefe*tiefe+.5*d);
  const faktor=(tiefe*tiefe-.5*d)/(3*tiefe)*breite;
  function punkt(x:number,y:number,z:number) {
    const nenner=tiefe*tiefe+d*z-auge*y;
    return {x:breite/2+x*tiefe/nenner*faktor,y:((auge*z+d*y)/nenner-yNah)*hoehe/(yFern-yNah)};
  }
  type P=ReturnType<typeof punkt>;
  function dreieck(a:P,b:P,c:P) {
    const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(breite,Math.ceil(Math.max(a.x,b.x,c.x)));
    const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(hoehe,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++) {
      const x=i+.5,y=j+.5;
      const u=(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
      const v=(c.x-b.x)*(y-b.y)-(c.y-b.y)*(x-b.x);
      const w=(a.x-c.x)*(y-c.y)-(a.y-c.y)*(x-c.x);
      if((u>=0 && v>=0 && w>=0) || (u<=0 && v<=0 && w<=0)) bild[j*breite+i]=1;
    }
  }
  const index=stufen[stufe].geometry.index!;
  const profil=profile[stufe];
  for(const p of kern) {
    if(p.k>=halme[stufe]) continue;
    const x=p.x-696.5,z=-660.5-p.z;
    if(z>.75 || z< -2 || Math.abs(x)>2) continue;
    const u=daten[p.n+4],v=daten[p.n+5];
    const punkte=profil.map(([b,h,a])=>punkt(x+p.r*a*u-b*v,Math.max(0,(p.h+EINSTAND)*h-EINSTAND),z-p.r*a*v-b*u));
    for(let i=0;i<3*(profil.length-2);i+=3)
      dreieck(punkte[index.getX(i)],punkte[index.getX(i+1)],punkte[index.getX(i+2)]);
  }
  let bedeckt=0,gesamt=0;
  const rand=punkt(-1.5,0,.5).x;
  for(let j=0;j<hoehe;j++) {
    const links=Math.round(rand*(j+.5)/hoehe);
    for(let i=links;i<breite-links;i++) {
      bedeckt+=bild[j*breite+i]; gesamt++;
    }
  }
  return bedeckt/gesamt;
}
const deckung=[projektion(2,0),projektion(5,0),projektion(10,1)];
console.log('Projizierte Deckung bei 2, 5 und 10 m',deckung);
assert.ok(deckung[0]>.15 && deckung[1]>.3 && deckung[2]>.3);
bau.entsorge();

// Runde 17. Rasen zwischen Straße und Block und an allen drei weiteren
// Absetzpunkten auf dem gezeichneten Dreiecksnetz, auch am steilen Hang.
const {rasenplatz,rasenvorlagen,rasenzugaenge,RASENRASTER:r}=await import('../src/world/dorfrasen.js');
const {hoeheAufFlaeche}=await import('../src/world/lod.js');
const {hofwuchs}=await import('../src/world/wirtshof.js');
const {einfahrtwuchs,aufDecke}=await import('../src/world/hofzufahrt.js');
const {baueDorfrasen}=await import('../src/scenes/Rasenstufen.js');
const {RASENWECHSEL}=await import('../src/world/dorfwiese.js');
const rasenort={
  ...ort, hoehe:(x:number,z:number)=>hoeheAufFlaeche(feld,x,z), zugaenge:rasenzugaenge(),
  wegkante:weg.zurWegkante!, tritt:feld.trittweg?.deckung,
  sonderhof:(x:number,z:number)=>!!hofwuchs(x,z)||!!einfahrtwuchs(x,z)||aufDecke(x,z),
};
const muster=rasenvorlagen();
assert.deepEqual(muster,rasenvorlagen());
const zaehlung:number[][]=[];
for(const [x,z] of [[684,-693],[1486,-702],[1346,420],[362,-485]]) {
  const dichte=[0,0,0];
  let zellen=0;
  for(let i=Math.floor((x-5)/r);i<Math.floor((x+5)/r);i++)
    for(let j=Math.floor((z-5)/r);j<Math.floor((z+5)/r);j++) {
      zellen++;
      const p=rasenplatz(rasenort,i,j);
      if(!p) continue;
      assert.deepEqual(p,rasenplatz(rasenort,i,j));
      assert.ok(!ort.belegt(p.x,p.z) && rasenort.wegkante(p.x,p.z)>r/Math.SQRT2);
      for(let blatt=0;blatt<halme[0];blatt++) {
        const k:number=(p.form*halme[0]+blatt)*8;
        if(muster[k+1]>=p.dichte) continue;
        for(let l=0;l<3;l++) if(blatt<halme[l]) {
          dichte[l]++;
          for(const [b] of profile[l].slice(0,2)) {
            const a:number=muster[k]-muster[k+5]*b,u:number=muster[k+2]+muster[k+4]*b;
            const y:number=p.y+p.dx*a+p.dz*u-EINSTAND;
            assert.ok(y-rasenort.hoehe(p.x+a,p.z+u)<=.01,'Fußkante auf dem gezeichneten Netz');
          }
        }
      }
    }
  zaehlung.push(dichte);
  assert.ok(dichte[0]>35_000 && dichte[2]>2_500);
  if(x===684) for(const [l,ziel] of [800,267,67].entries())
    assert.ok(Math.abs(dichte[l]/(zellen*r*r*ziel)-1)<.15,'Vor dem Block inklusive Lücken');
}
console.log('Halme vor 1709 und an ort-1 bis 3 in je 729 Rasterzellen',zaehlung);
for(const p of stuecke) assert.equal(rasenplatz(rasenort,Math.floor(p.x/r),Math.floor(p.z/r)),undefined,'Hof bleibt frei');
const gleich={...rasenort,biom:()=> 'siedlung' as const,belegt:()=>false,wandabstand:()=>Infinity};
for(const sperre of [{wegkante:()=>.1},{tritt:()=>.5},{sonderhof:()=>true}])
  assert.equal(rasenplatz({...gleich,...sperre},0,0),undefined);

const dorfgras=baueDorfrasen(rasenort,{value:0});
kamera.position.set(688,60.8,-680);
kamera.lookAt(684,61.5,-705);
kamera.updateMatrixWorld();
const teile=dorfgras.gruppe.children as T.InstancedMesh<T.BufferGeometry,T.MeshPhongMaterial>[];
assert.equal(teile.length,3);
for(let schritt=0;schritt<110;schritt++) dorfgras.sichte(kamera);
assert.ok(teile[0].count>0 && teile[1].count>0);
const {setzeRegenmaterial}=await import('../src/world/regenmaterial.js');
const {Regenschutz}=await import('../src/world/regenschutz.js');
const {wetterBei,WETTERWERTE}=await import('../src/engine/wetter.js');
const {TAG_SEKUNDEN}=await import('../src/bewohner/uhr.js');
const schutz=new Regenschutz();
assert.ok(setzeRegenmaterial(wetterBei(WETTERWERTE.saat,.4*TAG_SEKUNDEN,welt.welt.hoeheMin),schutz,1));
for(const [i,n] of teile.entries()) {
  const shader={...T.ShaderLib.phong,uniforms:{} as Record<string,T.IUniform>};
  n.material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  assert.equal(n.geometry.index!.count/3,halme[i]*[5,3,1][i]);
  assert.ok(shader.vertexShader.includes('wind') && shader.vertexShader.includes('knick ='));
  assert.ok(shader.fragmentShader.includes('wasserfilm') && shader.fragmentShader.includes('gegen*gegen'));
  assert.ok(n.receiveShadow && !n.castShadow);
}
setzeRegenmaterial(undefined,schutz,1);
schutz.dispose();
// Ein später gebauter Eingang muss auch schon vorbereitete Zellen räumen.
const platz=new T.Matrix4(),punkt=new T.Vector3(),vorher=teile[0].count;
teile[0].getMatrixAt(0,platz); punkt.setFromMatrixPosition(platz);
rasenort.zugaenge.eingang({x:punkt.x,z:punkt.z,nx:1,nz:0,breite:1,unten:punkt.y,oben:punkt.y+2.10});
dorfgras.sichte(kamera);
assert.ok(teile[0].count<vorher);
for(const n of teile) for(let j=0;j<n.count;j++) {
  n.getMatrixAt(j,platz); punkt.setFromMatrixPosition(platz);
  assert.ok(!rasenort.zugaenge.belegt(Math.floor(punkt.x/r),Math.floor(punkt.z/r)));
}
kamera.position.set(1346,rasenort.hoehe(1346,420)+1.7,420);
kamera.lookAt(1350,kamera.position.y-1,418); kamera.updateMatrixWorld();
for(let j=0;j<90;j++) dorfgras.sichte(kamera);
assert.ok(teile[0].count>0 && teile[1].count>0);
dorfgras.entsorge();
assert.equal(RASENWECHSEL.value,null);
