/** D1621–D1635: gleicher Straßenkörper und gleiche Gehölze trotz neuer Pflege. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import datenOrt from '../content/dorfheute.json' with { type: 'json' };
import type { Weltdaten } from '../src/world/osm.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1&dorfheute=1') });
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const { baueHoehenfeld, baueKachelraster, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWegKachel, wegoberflaeche } = await import('../src/world/baender.js');
const { verformeWagenwrack, baueKombi, baueRestkacheln } = await import('../src/world/restmodelle.js');
const { baueDorfrand } = await import('../src/world/strassenbewuchs.js');
const { baueWegMaterial } = await import('../src/world/bandmaterial.js');
const { fugenabstand, schwellerauflage, KOMBI_SCHRAEGE, offeneHoffuge } = await import('../src/world/strassenbrache.js');
const { NEIGUNG_START } = await import('../src/spieler/blickneigung.js');
const hang = (x: number) => 12 + .1*x;
assert.ok(Math.abs(schwellerauflage(0,0,0,0,Math.atan(.1),hang) - 12) < 1e-8);
assert.ok(Math.abs(schwellerauflage(0,0,Math.PI/2,-Math.atan(.1),0,hang) - 12) < 1e-8);
assert.equal(schwellerauflage(0,0,0,0,0,(x,z) => x*z > 0 ? 1 : .9),1,'Die höhere Diagonale trägt die Last');
const ort = (x: number, z: number): [number, number] => [-z / 111320, x / 111320];
const welt: Weltdaten = {
  bbox: [-.002,-.002,.002,.002], aufloesung: 2, hoehen: [[0,0],[0,0]], hoeheMin: 0, hoeheMax: 0,
  biome: [['wiese','wiese'],['wiese','wiese']], flaechen: [], linien: [], gebaeude: [], marker: [], attribution: '',
  wege: [{ art: 'residential', breite: 6, punkte: [ort(-200,0),ort(200,0)], quelle: { osmId: 7, oberflaeche: 'asphalt' } },
    { art: 'footway', breite: 1.4, punkte: [ort(180,-10),ort(180,10)], quelle: { osmId: 8, oberflaeche: 'asphalt' } }],
};
const feld = baueStrassenwuchsfeld(welt, [], [[0,0]]);
assert.equal(feld.aufgabeFuer(7,150,0,true),0);
assert.equal(feld.aufgabeFuer(7,170,0,true),1);
assert.equal(feld.aufgabeFuer(7,100,0),1,'Die begehbaren Schichten behalten ihre alte Geometrie');
let kern = 0, rand = 0;
for (let i=0; i<500; i++) {
  const x = 170+i*.05;
  assert.equal(feld.probe(i*.25,1.35)!.gras,0);
  assert.equal(feld.probe(180,i*.01-2.5)!.gras,0,'Asphaltierter Fußweg bleibt frei');
  if (feld.probe(i*.25,2.1)!.gras > .1) rand++;
  const ort = feld.probe(x,0)!;
  assert.equal(ort.jungbaum + ort.strauch,0);
  if (ort.gras > .1) {
    kern++;
    assert.ok(fugenabstand(x,0) < .08,'Wurzeln im Fahrbahnkern nur an den Fugen');
  }
}
assert.ok(kern > 0 && kern < rand && rand < 500);
const grund = baueHoehenfeld(welt), satz = zerlegeBaender(welt, grund);
let anders = false;
for (const kachel of baueKachelraster(grund)) {
  const alt = baueWegKachel(grund,satz,kachel,0,true,(id,x,z) => feld.aufgabeFuer(id,x,z));
  const neu = baueWegKachel(grund,satz,kachel,0,true,feld.aufgabeFuer);
  if (!alt || !neu) { assert.equal(neu,alt); continue; }
  for (const name of ['position','bruchschicht','uv']) {
    assert.deepEqual(neu.getAttribute(name).array,alt.getAttribute(name).array);
  }
  assert.ok(neu.getAttribute('hofweg').array.every(n=>n===0),'Keine fremde Straße erhält den Hofbelag');
  anders ||= neu.getAttribute('aufgabe').array.some((a,i) => a !== alt.getAttribute('aufgabe').getX(i));
  alt.dispose(); neu.dispose();
}
assert.ok(anders);

// ort-0: Dorfstraße und die Querzufahrt vor dem Wohnblock 1709.
const { entpackeWelt } = await import('../src/world/osm.js');
const { wegTest } = await import('../src/world/props.js');
const tal = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const dorf = baueStrassenwuchsfeld(tal, [], [[696.3,-656.8],[665.38,-692.87]]);
const talboden = baueHoehenfeld(tal);
const gesperrt = wegTest(tal, talboden, undefined, undefined, (x,z) => (dorf.probe(x,z)?.gras ?? 0) > 0);
for (const [id,x,z] of [[33288843,689.52,-671.4],[1421212162,686.1,-682.47]]) {
  const punkt = dorf.probe(x,z)!;
  assert.equal(punkt.osmWeg,id);
  const weg = tal.wege[punkt.wegIndex];
  if (id === 1421212162) {
    assert.ok(wegoberflaeche(weg).alteZufahrt);
    assert.ok(!wegoberflaeche({...weg,quelle:{osmId:id,oberflaeche:'gravel'}}).alteZufahrt);
  }
  for (const seite of [-1,1]) for (const t of [.4,.9,1.12]) {
    const u = x + seite * t * punkt.halbbreite * punkt.nx, v = z + seite * t * punkt.halbbreite * punkt.nz;
    const probe = dorf.probe(u,v)!;
    assert.equal(probe.osmWeg,id);
    assert.equal(gesperrt(u,v),t < .46,'Wegtest der Grasverteilung bei ' + id);
    if (t < .46) assert.equal(probe.gras,0);
    else assert.ok(probe.gras > .5,'Bewuchs an der gebrochenen Kante und auf dem Bankett');
    assert.equal(probe.strauch + probe.jungbaum,0);
  }
  const abschnitt = zerlegeBaender({...tal,wege:[weg],gebaeude:[],linien:[]},talboden);
  let decke = false;
  for (const kachel of baueKachelraster(talboden)) {
    const netz = baueWegKachel(talboden,abschnitt,kachel,0,true,dorf.aufgabeFuer);
    if (!netz) continue;
    const {position,bruchschicht,belag} = netz.attributes;
    for (let i=0; i<position.count; i++) {
      if (Math.hypot(position.getX(i)-x,position.getZ(i)-z) > 6) continue;
      assert.equal(bruchschicht.getX(i),0);
      assert.equal(netz.attributes.hofweg.getX(i),1);
      assert.ok(belag.getY(i) < .3);
      decke = true;
    }
    netz.dispose();
  }
  assert.ok(decke,'Beide Straßen erreichen das Schollenmaterial');
}

// Die Halme und das Laub nutzen den wirklichen Belag der beiden OSM-Wege.
const { strassen, wrack:[x0,z0], strassenRadiusM, pfuetze } = datenOrt.muster;
const zufahrt = dorf.probe(x0,z0)!;
assert.equal(zufahrt.osmWeg,strassen[1]);
const gier=Math.atan2(-zufahrt.nx,-zufahrt.nz)+KOMBI_SCHRAEGE;
const s=Math.sin(gier), c=Math.cos(gier);
const wege = tal.wege.filter(w => strassen.includes(w.quelle?.osmId ?? 0));
const ortsband = zerlegeBaender({...tal,wege,gebaeude:[],linien:[]},talboden);
const randnetz = baueDorfrand(talboden,ortsband,dorf);
assert.ok(randnetz.sichtbar(696.3,-656.8) && !randnetz.sichtbar(x0+100,z0));
assert.equal(randnetz.gruppe.children.length,2);
const bodenmat = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const boden = baueKachelraster(talboden).flatMap(k=>{
  const g=baueWegKachel(talboden,ortsband,k,0,true,dorf.aufgabeFuer);
  return g ? [new THREE.Mesh(g,bodenmat)] : [];
});
const pruefe = new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
function deckeBei(x:number,z:number) {
  pruefe.ray.origin.set(x,100,z);
  return pruefe.intersectObjects(boden)[0]?.point.y;
}
const [halme,blaetter]=randnetz.gruppe.children;
assert.ok(halme instanceof THREE.InstancedMesh && blaetter instanceof THREE.InstancedMesh);
const m = new THREE.Matrix4(), ort3 = new THREE.Vector3();
let lager=0, imWagen=0, aufDecke=0, zwischenSchollen=0;
for (const netz of [halme,blaetter]) for (let i=0;i<netz.count;i++) {
  netz.getMatrixAt(i,m);
  const {x,y,z}=ort3.setFromMatrixPosition(m);
  const d=Math.hypot(x-x0,z-z0);
  assert.ok(d<strassenRadiusM);
  if (d<2.6) {
    const u=Math.abs(c*(x-x0)-s*(z-z0)), v=s*(x-x0)+c*(z-z0);
    if(u<.919) {
      assert.ok(u>.56 && u<.71 && (v>-.85 && v<-.37 || v>-.06 && v<.75),'Wurzeln nur im offenen Boden');
      assert.ok(y<hoeheAufFlaeche(talboden,x,z));
      imWagen++;
    }
    lager++; continue;
  }
  const ort=dorf.probe(x,z)!;
  assert.ok(ort.gras>0 && ort.rand<=0 && strassen.includes(ort.osmWeg));
  const decke=deckeBei(x,z);
  assert.ok(decke!==undefined);
  if (netz===halme) {
    assert.ok(y<decke);
    const quer=1+ort.rand/ort.halbbreite;
    if (quer<.80) {
      assert.ok(fugenabstand(x,z)<.032);
      assert.ok(offeneHoffuge(x,z,quer)>.4,'Nur offene Fugen tragen Wurzeln');
      zwischenSchollen++;
    }
    aufDecke++;
  } else assert.ok(Math.abs(y-decke-.001)<.0001,'Blatt liegt mit dem Mittelnerv auf dem Asphalt '+[x,z,y-decke,ort.osmWeg]);
}
assert.ok(aufDecke>100 && lager-imWagen>80 && blaetter.count>40 && imWagen>30);
assert.ok(zwischenSchollen>10,'Auch zwischen den Fahrbahnresten, nicht nur am Rand');
const yMitte=deckeBei(pfuetze[0],pfuetze[1])!;
assert.ok(Number.isFinite(yMitte));
for(let i=0;i<32;i++) {
  // Das Kantenrauschen kann den Radius höchstens um den Faktor √1,18 vergrößern.
  const x=1.09*.82*Math.cos(i*Math.PI/16), z=1.09*.36*Math.sin(i*Math.PI/16);
  const y=deckeBei(pfuetze[0]+.8*x-.6*z,pfuetze[1]+.6*x+.8*z)!;
  assert.ok(y>yMitte-.030,'Pfützenrand oberhalb des Wasserstands');
}
for(const hof of [false,true]) {
  const material=baueWegMaterial(false,false,false,hof);
  const shader={...THREE.ShaderLib.standard};
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
  assert.equal(shader.fragmentShader.includes('float wasserfilm'),hof);
  assert.equal(shader.fragmentShader.includes('wasserfilm*(.02037'),hof);
  assert.equal(shader.vertexShader.includes('vHofweg = hofweg'),hof);
  assert.equal(shader.fragmentShader.includes('float hofweg = vHofweg*'),hof);
  material.dispose();
}
for(const netz of boden) netz.geometry.dispose();
bodenmat.dispose();
randnetz.entsorge();

// Wie in siedlungsreste.test.mjs nur Bildverweise aus der Testkopie lösen.
const glb = readFileSync('public/bauten/milbinger-kleinwagen.glb');
const ende = 20 + glb.readUInt32LE(12);
const daten = JSON.parse(glb.subarray(20,ende).toString());
for (const m of daten.materials) { delete m.occlusionTexture; delete m.normalTexture; }
glb.fill(32,20,ende);
glb.write(JSON.stringify(daten),20);
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(Uint8Array.from(glb).buffer,'');
const wrack = verformeWagenwrack(scene);
wrack.computeBoundingBox();
const box = wrack.boundingBox!;
assert.ok(Math.abs(box.max.z-box.min.z - 4.1) < .001 && Math.abs(box.min.y) < .001,'Länge und Bodenauflage am Schweller in m');
// Nach dem Ausschlachten bleibt ein zusammenhängendes Netz. Die
// Dreiecke können an scharfen Kanten verschiedene Normalen haben.
const kombi=baueKombi(), huelle=kombi.boundingBox!;
assert.ok(Math.abs(huelle.max.z-huelle.min.z-4.5)<.001 && huelle.max.z<2.45 && huelle.min.z> -2.45);
assert.ok(Math.abs(huelle.min.y)<.001);
const alt=wrack.getAttribute('position'), neu=kombi.getAttribute('position');
const probe=new THREE.Mesh(kombi,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
function schnitt(ort:THREE.Vector3, richtung:THREE.Vector3) {
  return new THREE.Raycaster(ort,richtung).intersectObject(probe);
}
const quer=(z:number,y:number)=>schnitt(new THREE.Vector3(-3,y,z),new THREE.Vector3(1,0,0));
const senkrecht=(x:number,z:number)=>schnitt(new THREE.Vector3(x,3,z),new THREE.Vector3(0,-1,0));
for(const z of [-1.56,-.63,.19]) assert.equal(quer(z,1).length,0,'Freier Blick durch die Fenster');
for(const z of [-2,-1.09,-.21,.702]) assert.ok(quer(z,1).length>=2,'D-, C-, B- und A-Säule '+z);
assert.ok(senkrecht(0,-1.96)[0]?.point.y>1.2 && senkrecht(0,.35)[0]?.point.y>1.2,'Dach bis zum Laderaum');
assert.ok(senkrecht(.36,1.7)[0]?.point.y>.62,'Motorhaube');
for(const z of [-1.4,1.35]) {
  assert.ok(Math.abs(quer(z,.385)[0]?.point.x+.844)<.001,'Felgenhorn');
  assert.ok(quer(z,.46)[0]?.point.x>-.61,'Freiraum über der Felge');
  assert.ok(quer(z,.58)[0]?.point.x<-.84,'Radlauf');
}
for(const z of [-.61,.39]) for(const x of [-.63,.63]) {
  const treffer=schnitt(new THREE.Vector3(x,0,z),new THREE.Vector3(0,1,0));
  assert.ok(treffer[0].point.y>1.2,'Licht im ausgebauten Boden zwischen den Achsen');
}
probe.material.dispose();
// In ort-0 stand die Birke vor Teilen des Wagens. Den ganzen Dachholm
// in x/z gegen alle Äste und Blätter prüfen, jeweils mit einer Hüllkugel.
// Der gemeinsame Aussortierungsradius enthält auch leeren Raum.
const {hofbirke}=await import('../src/world/dorfwuchs.js');
const birke=hofbirke((x,z)=>hoeheAufFlaeche(talboden,x,z));
const ortshoehe=(u:number,v:number)=>hoeheAufFlaeche(talboden,x0+c*u+s*v,z0-s*u+c*v);
const nick=-Math.atan((ortshoehe(0,2.45)-ortshoehe(0,-2.45))/4.9);
const roll=Math.atan((ortshoehe(1.08,0)-ortshoehe(-1.08,0))/2.16);
const lage=new THREE.Euler(nick,gier,roll,'YXZ');
const schweller=schwellerauflage(x0,z0,gier,nick,roll,(x,z)=>hoeheAufFlaeche(talboden,x,z));
const kacheln=baueRestkacheln([{art:'wagen',x:x0,y:ortshoehe(0,0),z:z0,winkel:gier,nick,roll,
  variante:0,ausgeschlachtet:true,kombi:true,schweller}]);
const auto=kacheln.kacheln[0].gruppe.children[0];
assert.ok(auto instanceof THREE.InstancedMesh);
auto.getMatrixAt(0,m);
for(const x of [-.844,.844]) for(const z of [-1.4,1.35]) {
  const punkt=ort3.set(x,0,z).applyMatrix4(m);
  const tiefe=hoeheAufFlaeche(talboden,punkt.x,punkt.z)-punkt.y;
  assert.ok(tiefe>=0 && tiefe<.05,'Alle vier Felgen tragen im Erdreich, Tiefe in m '+tiefe);
}
kacheln.freigeben();
for (const arm of [4,5,6]) {
  const kameraZ=-656.8+arm*Math.cos(NEIGUNG_START);
  const kronenrand=Math.max(...birke.teile.map(t=>{
    const dx=t.ort[0]-696.3, dz=kameraZ-t.ort[2];
    const radius=.5*Math.hypot(...t.x,...t.y,...t.z);
    return Math.atan2(dx,dz)+Math.asin(radius/Math.hypot(dx,dz));
  }));
  for(let i=0;i<neu.count;i++) {
    if(neu.getY(i)<1.07) continue;
    const p=ort3.fromBufferAttribute(neu,i).applyEuler(lage);
    assert.ok(Math.atan2(x0+p.x-696.3,kameraZ-z0-p.z)>kronenrand,'Dach hinter der Birke bei '+arm+' m Kameraarm');
  }
}
for (const p of [alt,neu]) {
  const nachbarn = new Map<string, Set<string>>();
  for (let i = 0; i<p.count; i+=3) {
    const e = [i,i+1,i+2].map(j => [p.getX(j),p.getY(j),p.getZ(j)].join(','));
    for (const k of e) {
      if (!nachbarn.has(k)) nachbarn.set(k,new Set());
      for (const v of e) nachbarn.get(k)!.add(v);
    }
  }
  const verbunden = new Set([nachbarn.keys().next().value!]);
  for (const k of verbunden) for (const v of nachbarn.get(k)!) verbunden.add(v);
  assert.equal(verbunden.size,nachbarn.size,'Kein abgetrenntes Blech schwebt');
}
kombi.dispose();
wrack.dispose();
console.log('Dorfstraße mit freier Spur, Pfützenrand, zusammenhängendem Kombi, %d Horsten am Wagen, %d Horsten und %d Blättern am Asphalt geprüft.',lager,aufDecke,blaetter.count);
