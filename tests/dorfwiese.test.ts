/** D1635. Der Bergwiesenbestand der Werkstatt im Gelände von ort-0. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import dorf from '../content/dorfheute.json';

const welt = await ladeSpielwelt('oental', 'dorfheute=1');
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
assert.equal(auslaufM[1],14,'Ab 14 m tragen die vorhandenen Wiesenringe den Bestand');
const {baueScanwiese}=await import('../src/scenes/Dorfgras.js');
const glb=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/material/dorf11/wiese.glb')).buffer,'');
const wiese=baueScanwiese(pflanzen,glb.scene,[new T.Texture(),new T.Texture(),new T.Texture()],{value:0});
let leicht=0;
const halme:{x:number;z:number;r:number}[]=[];
for(const p of pflanzen) {
  assert.ok(!ort.belegt(p.x,p.z) && ort.wandabstand(p.x,p.z)>.15 && torwegrand(p.x,p.z)>0);
  assert.equal(p.y,ort.hoehe(p.x,p.z));
  assert.ok(p.mass>=.7 && p.mass<=1.3);
}
assert.equal(wiese.gruppe.getObjectByName('bermuda'),undefined,'Keine flachen Bermuda-Netze in der kurzen Narbe');
for (const art of ['halm',...SCANARTEN.filter(a=>a!=='bermuda')] as const) {
  const rasen=art==='halm';
  const zellen=pflanzen.filter(p=>p.art===art).sort((a,b)=>Math.floor(a.x)-Math.floor(b.x) || a.z-b.z);
  assert.ok(zellen.length>0);
  let voll=0;
  for (const fern of [false,true]) {
    const n=wiese.gruppe.getObjectByName(art+(fern?'Fern':'')) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial|T.MeshLambertMaterial>;
    assert.equal(n.count,zellen.length);
    assert.ok(n.receiveShadow && !n.castShadow && !n.material.transparent);
    if(rasen) {
      assert.ok(n.material instanceof T.MeshLambertMaterial);
      assert.equal(n.material.map,null);
      assert.equal(n.material.alphaTest,0);
      assert.equal(n.geometry.index!.count/3,fern ? 6 : 10);
    } else {
      assert.ok(n.material instanceof T.MeshStandardMaterial && n.material.alphaTest>0 && n.material.alphaToCoverage);
      assert.equal(!!n.material.roughnessMap,!fern);
    }
    assert.equal(n.material.aoMap,null,'Keine zweite ARM-Probe');
    assert.equal(!!n.material.normalMap,!fern && !rasen);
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
      let h=0,r=0;
      for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(m);
        h=Math.max(h,v.y-grund);
        r=Math.max(r,Math.hypot(v.x-zelle.x,v.z-zelle.z));
      }
      if(rasen) {
        if(!fern) halme.push({x:zelle.x,z:zelle.z,r});
        for(let i=0;i<p.count;i+=4) {
          const fuss=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m);
          assert.ok(fuss.y<=grund && grund-fuss.y<.003);
          const spitze=v.fromBufferAttribute(p,i+3).applyMatrix4(m);
          assert.ok(spitze.y-grund>=.06 && spitze.y-grund<=.15001,'Höhe jeder Blattspitze in m');
          const a=new T.Vector3().fromBufferAttribute(p,i+1).applyMatrix4(m);
          const b=new T.Vector3().fromBufferAttribute(p,i+2).applyMatrix4(m);
          const breite=a.distanceTo(b);
          assert.ok(breite>=(fern?.011:.007) && breite<(fern?.015:.009));
          const mitte=a.lerp(b,.5);
          assert.ok(mitte.y>fuss.y && mitte.y<spitze.y);
          assert.ok(Math.hypot(mitte.x-fuss.x,mitte.z-fuss.z)<.3*Math.hypot(spitze.x-fuss.x,spitze.z-fuss.z));
        }
      } else {
        const [ab,bis]=zelle.hoch?[.16,.30]:[.02,.13];
        assert.ok(h>=ab && h<=bis,art+' '+h);
      }
    }
    const shader={...(rasen?T.ShaderLib.lambert:T.ShaderLib.standard),uniforms:{}};
    n.material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
    assert.ok(shader.vertexShader.includes('wind') && shader.fragmentShader.includes('fernanteil'));
    assert.ok(shader.vertexShader.includes('vWeite >= '+(fern?auslaufM[1]:wechselM[1]).toFixed(3)));
    assert.equal(shader.fragmentShader.includes('texelRoughness.r'),!fern && !rasen);
    if(rasen) {
      assert.ok(shader.fragmentShader.includes('normal *= faceDirection') && shader.fragmentShader.includes('gegen*gegen*vSpitze'));
      const {color,normal}=n.geometry.attributes;
      for(let i=0;i<p.count;i+=4) {
        assert.ok(color.getY(i)<color.getY(i+1) && color.getY(i+1)<color.getY(i+3));
        assert.ok(color.getY(i+3)>color.getX(i+3) && color.getX(i+3)>color.getZ(i+3));
        for(let j=i;j<i+4;j++) assert.ok(normal.getY(j)>0);
      }
      continue;
    }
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
// Trittspur und Haus bleiben frei. Am Hang und direkt um die Füße
// müssen auch hohe, stehende Blätter über dem Blattfilz liegen.
const rasen=pflanzen.filter(p=>p.art==='halm');
for(const [x,z] of [[696.3,-656.8],[696,-662],[693,-663],[699,-661]]) {
  const umkreis=rasen.filter(p=>(p.x-x)**2+(p.z-z)**2<.55**2);
  assert.ok(umkreis.length>10 && umkreis.some(p=>p.hoehe>.10),'Besatz in 55 cm Umkreis bei '+[x,z]);
}
assert.ok(rasen.some(p=>p.hoehe>.145) && rasen.some(p=>p.hoehe<.08));
let nah=0,weit=0;
for(const {x,z} of rasen) {
  const a=rasenwuchs(x,z);
  assert.ok(a.dichte>0 && a.dichte<=1);
  nah+=Math.abs(a.hoehe-rasenwuchs(x+.1,z).hoehe);
  weit+=Math.abs(a.hoehe-rasenwuchs(x+1.5,z).hoehe);
}
assert.ok(weit>3*nah,'Benachbarte Büschel teilen den Wuchszug');
// Überlappung der Wuchshüllen, ohne die zusätzlichen Grüngräser der beiden Kartenringe.
const kern=halme.filter(p=>dorfwiesenAnteil(p.x,p.z)===1 && ort.wandabstand(p.x,p.z)>2);
const kontakt=kern.filter(p=>halme.some(q=>q!==p && (p.x-q.x)**2+(p.z-q.z)**2 < (p.r+q.r)**2));
console.log('Überlappende Wuchshüllen',kontakt.length,'von',kern.length);
assert.ok(kern.length>1000 && kontakt.length>.95*kern.length);
assert.ok(halme.length>5717 && gruen.length-kurz-lang<830,'Mehr kurze Gräser und weniger Kräuter als in Runde 11');
for(const art of KRAEUTER) {
  const gruppe=pflanzen.filter(p=>p.art===art);
  assert.ok(gruppe.length>=10);
  assert.ok(gruppe.filter(p=>gruppe.some(q=>q!==p && (p.x-q.x)**2+(p.z-q.z)**2<.6**2)).length>.6*gruppe.length);
}
console.log('Halme und Scans einschließlich Streu',dreiecke,'vereinfacht ohne Streu',leicht,'Standorte',pflanzen.length);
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
assert.ok(shader.vertexShader.includes('smoothstep(11.00,14.00, hofDistanz)') &&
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
