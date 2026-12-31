/** D1635. Echte Puffer und Modellnetze von 1684, ohne WebGL und ohne Laufzeitmessung. */
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { statSync } from 'node:fs';
import { getroffenerTeil, bildpfade, karten, werkstattDatei, begrenzeArbeitslicht } from '../src/scenes/Musterbau.js';
import { NEIGUNG_START } from '../src/spieler/blickneigung.js';
import { musterprobe } from '../tools/musterprobe.js';

const {haus,teile,b,tor,geo,oeffnungen,spiel,stufen}=await musterprobe();
assert.ok(geo);
// D1758: Drehanteile, die rechnerisch null sind, tragen je Prozessor andere Reste um 1e-19. Nur sie zählen als genau 0 (auch −0).
const ohneRest=(a:ArrayLike<number>)=>Float32Array.from(a,v=>Math.abs(v)<1e-12?0:v);
function hausSumme() {
  const hausHash=createHash('sha256');
  haus.traverse(o=>{
    if(!(o instanceof T.Mesh)) return;
    hausHash.update(o.name).update(JSON.stringify(o.matrixWorld.elements));
    const g:T.BufferGeometry=o.geometry;
    for(const [k,a] of Object.entries(g.attributes)) hausHash.update(k).update(a.array);
    if(g.index) hausHash.update(g.index.array);
    if(o instanceof T.InstancedMesh) {
      hausHash.update(ohneRest(o.instanceMatrix.array));
      if(o.instanceColor) hausHash.update(o.instanceColor.array);
    }
  });
  return hausHash.digest('hex');
}
const HALLE='383c07f997a1410f0ac32fd340859277fad0ed99590078be1320c9b5dacf3385';
assert.equal(hausSumme(),HALLE,'Alle Hallenpuffer R16');
// Gegenprobe: ein Kiesel um 0,1 mm verschoben fällt auf, ein Rest von 1e-19 nicht.
let kies:T.InstancedMesh|undefined;
haus.traverse(o=>{if(o instanceof T.InstancedMesh&&o.name==='Kies') kies=o;});
assert.ok(kies);
const kiesel=kies.instanceMatrix.array, lage=kiesel[12], dreh=kiesel[9];
kiesel[12]=lage+1e-4; assert.notEqual(hausSumme(),HALLE,'0,1 mm verschoben');
kiesel[12]=lage; kiesel[9]=-1e-19; assert.equal(hausSumme(),HALLE,'Rundungsrest');
kiesel[9]=dreh;
assert.ok(statSync('public'+werkstattDatei).size<=8_000_000);
assert.ok(karten('unterputz').every(p=>!bildpfade.includes(p)));
assert.equal(bildpfade.filter(p=>p.startsWith('/material/dorf11/')).length,7);
const fotos=bildpfade.filter(p=>p.startsWith('/material/dorf-1684-')).concat(karten('unterputz'));
assert.equal(new Set(fotos).size,18);
assert.ok(fotos.reduce((n,p)=>n+statSync('public'+p).size,0)<=12_000_000);
assert.equal(oeffnungen.fenster.length,10);
assert.ok(Math.hypot(tor.x-703.156,tor.z+666.378)<.001);
assert.equal(tor.breite,3);
assert.ok(Math.abs(tor.oben-tor.unten-2.77)<1e-6);
const lokal=haus.matrixWorld.clone().invert();
const bauteile=teile.map(t=>({name:t.name,geo:t.geo,matrix:t.matrix}));
// Schwerpunkt UND Eckpunkte aus dem gebundenen Index und der Instanzmatrix.
// Ein verzogener Balken kann trotz gleichem Schwerpunkt in den Himmel ragen.
// 0,1-mm-Raster mit Nachbarzelle für Float32-Rundung.
const gezeichnet=new Map<number,number>();
const eckenImPuffer=new Map<number,number>();
function pruefePunkt(p:T.Vector3,puffer:Map<number,number>,abgleich?:string) {
  const x=Math.round(p.x*10000),y=Math.round(p.y*10000),z=Math.round(p.z*10000);
  let id=x*4e10+y*2e5+z;
  if(!abgleich) {
    puffer.set(id,(puffer.get(id)??0)+1);
    return;
  }
  if(!puffer.has(id)) {
    suche: for(const a of [-1,0,1]) for(const b of [-1,0,1]) for(const c of [-1,0,1]) {
      const nachbar=id+a*4e10+b*2e5+c;
      if(puffer.has(nachbar)) { id=nachbar; break suche; }
    }
  }
  const n=puffer.get(id);
  assert.ok(n,abgleich+' fehlt im Zeichenpuffer');
  if(n===1) puffer.delete(id); else puffer.set(id,n-1);
}
function pruefePuffer(g:T.BufferGeometry,m:T.Matrix4,abgleich?:string) {
  const pos=g.attributes.position, wert=new T.Vector3(), mitte=new T.Vector3();
  const anzahl=g.index?.count??pos.count;
  for(let i=0;i<anzahl;i+=3) {
    mitte.set(0,0,0);
    for(let k=i;k<i+3;k++) {
      wert.fromBufferAttribute(pos,g.index?.getX(k)??k).applyMatrix4(m);
      mitte.add(wert);
      pruefePunkt(wert,eckenImPuffer,abgleich);
    }
    pruefePunkt(mitte.divideScalar(3),gezeichnet,abgleich);
  }
}
let dreiecke=0,netze=0,instanzen=0,schatten=0;
haus.traverse(o=>{
  assert.ok(o.visible,o.name+' ausgeblendet');
  if(!(o instanceof T.Mesh)) return;
  assert.ok(o.material.visible && o.material.colorWrite && o.material.opacity>0 && o.layers.isEnabled(0),o.name);
  const anzahl=o instanceof T.InstancedMesh?o.count:1;
  const ecken=o.geometry.index?.count??o.geometry.attributes.position.count;
  assert.ok(anzahl>0 && ecken>0 && o.geometry.drawRange.start===0 && o.geometry.drawRange.count>=ecken,o.name);
  dreiecke+=anzahl*ecken/3;
  instanzen+=anzahl;
  netze++;
  if(o.castShadow) schatten++;
  const matrix=lokal.clone().multiply(o.matrixWorld);
  const lage=new T.Matrix4();
  for(let i=0;i<anzahl;i++){
    if(o instanceof T.InstancedMesh) o.getMatrixAt(i,lage);
    pruefePuffer(o.geometry,matrix.clone().multiply(lage));
  }
  if(o.parent!==haus) {
    let gruppe:T.Object3D=o;
    while(gruppe.parent!==haus && gruppe.parent) gruppe=gruppe.parent;
    bauteile.push({name:gruppe.name,geo:o.geometry,matrix});
  }
});
console.log('1684',dreiecke,'Dreiecke,',netze,'Netze,',instanzen,'Einträge,',bauteile.length,'Bauteile');
assert.ok(dreiecke<=250000);
// Nur das Modell, ohne Sichtprüfung oder Mehrfachpässe der Engine.
// 20 von 120 als Reserve für die übrige Szene (Setzung).
assert.ok(netze+schatten<=100);
console.log('Davon',schatten,'Schattenwerfer');
// Runde 7 reserviert weitere 25 Netze bzw. Schattenwerfer für das Umfeld.
assert.ok(netze+schatten<=75);
const pfannen=haus.children.filter(o=>o.name==='Dachpfanne');
assert.equal(pfannen.length,3);
const atlas=new Set<string>();
let anzahlPfannen=0;
for(const mesh of pfannen) {
  assert.ok(mesh instanceof T.InstancedMesh && !mesh.castShadow && mesh.receiveShadow);
  const kachel=mesh.geometry.getAttribute('kachel');
  assert.ok(kachel instanceof T.InstancedBufferAttribute && kachel.count===mesh.count);
  const {uv}=mesh.geometry.attributes;
  for(let i=0;i<mesh.count;i++) {
    const u:number=kachel.getX(i),v:number=kachel.getY(i);
    atlas.add(u+','+v);
    for(let j=0;j<uv.count;j++) {
      const x:number=u+uv.getX(j),y:number=v+uv.getY(j);
      assert.ok(x>=0 && x<=1 && y>=0 && y<=1,'Pfanne außerhalb der Fotokarte');
    }
  }
  anzahlPfannen+=mesh.count;
  const shader={...T.ShaderLib.standard};
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  for(const name of ['Map','NormalMap','AoMap','RoughnessMap','MetalnessMap'])
    assert.ok(shader.vertexShader.includes('v'+name+'Uv += kachel;'),name+' ohne Versatz');
}
assert.equal(atlas.size,16);
assert.equal(anzahlPfannen,teile.filter(t=>t.name==='Dachpfanne').length);
// Gegen den früheren einseitigen Wuchs und eine flache Blattschicht.
const triebe=teile.filter(t=>t.name==='Seitentrieb');
for(const s of [-1,1]) assert.ok(triebe.filter(t=>s*t.matrix.elements[4]>.01).length>100);
assert.ok(teile.filter(t=>t.name==='Rankenblatt' && t.matrix.elements[14]>.15).length>120);

assert.ok(teile.filter(t=>t.name==='Rankenblatt').length>=650);
for(const t of teile.filter(t=>t.name==='Rankenblatt')) {
  const mass=new T.Vector3().setFromMatrixScale(t.matrix);
  assert.ok(mass.y>=.04 && mass.y<=.12 && mass.x*1.09<=.07);
}
for(const t of bauteile) pruefePuffer(t.geo,t.matrix,t.name);
assert.equal(gezeichnet.size,0);
assert.equal(eckenImPuffer.size,0);
for(const name of ['Oberputz','Bruchkante','Spritzwasser','Sturzriss','Sturz','Torlaibung','Glasdichtung',
  'Blendrahmen','Flügel','Tropfkante','Glasscheibe','Fenstergriff','Topfblatt','Nagelbrett','Nagel',
  'Dachpfanne','Ortgang','Firstpfanne','Sparrenkopf','Traufbohle','Rinneneisen','Dachrinne','Fallrohrbogen',
  'Flickblech','Blechschraube','Modulkabel','Kabeldurchführung','Torlamellen','Schwelle','Arbeitsplatte',
  'modular_metal_gutter_section','modular_metal_gutter_outlet','modular_metal_gutter_bracing',
  'rollershutter_door','wooden_crate_01','plastic_crate_02','metal_toolbox','handsaw_wood','adjustable_wrench',
  'cross_pein_hammer','industrial_wall_lamp','Shelf_01','Barrel_02','Regenwasser','Scheitrinde','Schutzdach',
  'Gemüse','Spanndraht','Sockelgras','Falllaub','Torspur']) {
  assert.ok(bauteile.some(t=>t.name===name),'Fehlt: '+name);
}
assert.equal(bauteile.filter(t=>t.name==='Solarglas').length,2);
assert.equal(bauteile.filter(t=>t.name==='Glasscheibe').length,18);
assert.equal(bauteile.filter(t=>t.name==='Nagelbrett').length,6);
assert.ok(haus.getObjectByName('Arbeitslicht')?.visible);

assert.equal(dreiecke,bauteile.reduce((n,t)=>n+(t.geo.index?.count??t.geo.attributes.position.count)/3,0));

// Alle zehn Bänke sitzen an den vorher gemeldeten Öffnungen. Die lokale
// Z-Achse der Bank zeigt nach draußen und fällt ab, die Laibung bleibt frei.
for(const f of oeffnungen.fenster) {
  const tiefe=(p:T.Vector3)=>(p.x-f.x)*f.nx+(p.z-f.z)*f.nz;
  const bauteil=(name:string)=>teile.filter(t=>{
    if(t.name!==name) return false;
    const p=new T.Vector3().setFromMatrixPosition(t.matrix).applyMatrix4(haus.matrixWorld);
    return Math.hypot(p.x-f.x,p.z-f.z)<.75 && Math.abs(tiefe(p))<.32;
  });
  const bank=bauteil('Fensterbank');
  assert.equal(bank.length,1);
  const aussen=new T.Vector3(0,0,1).transformDirection(bank[0].matrix).transformDirection(haus.matrixWorld);
  assert.ok(aussen.y<0 && aussen.x*f.nx+aussen.z*f.nz>.98);
  const glas=bauteil('Glasscheibe');
  assert.equal(glas.length,bauteil('Nagelbrett').length ? 0 : 2);
  for(const t of glas) {
    const p=new T.Vector3().setFromMatrixPosition(t.matrix).applyMatrix4(haus.matrixWorld);
    assert.ok(tiefe(p)<-.20 && p.y>f.unten && p.y<f.oben);
  }
}

// Anschlüsse als durchgehende Kette von Dreieckskontakten bis zum echten Gelände.
// Toleranz 1 mm für die Aufstellung der Scans. Ein Schnitt der Hüllboxen genügt nicht.
const tol=.001, identitaet=new T.Matrix4();
const objekte=bauteile.map(t=>{
  const g=t.geo.clone().applyMatrix4(t.matrix);
  const position=g.attributes.position;
  let unten=Infinity;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    assert.ok(Number.isFinite(x+y+z) && x>-8.3 && x<7.1 && y<6.5 && y>-.75 && z>-11 && z<6,t.name+' außerhalb der Halle');
    if(y<.3) unten=Math.min(unten,y-b.boden(x,z));
  }
  g.computeBoundingBox();
  g.boundsTree=new MeshBVH(g);
  return {name:t.name,g,box:g.boundingBox!.clone().expandByScalar(tol),steht:unten<=tol};
});
// Der tiefste Punkt des Bogens entwässert nach unten in die offene Wasserfläche.
const wasser=objekte.find(t=>t.name==='Regenwasser')!.box;
const auslauf=objekte.find(t=>t.name==='modular_metal_gutter_outlet')!.g.attributes.position;
const mund=new T.Vector3(0,Infinity,0);
for(let i=0;i<auslauf.count;i++) if(auslauf.getY(i)<mund.y) mund.fromBufferAttribute(auslauf,i);
const mitte=wasser.getCenter(new T.Vector3());
assert.ok(mund.y>wasser.max.y && Math.hypot(mund.x-mitte.x,mund.z-mitte.z)<wasser.max.x-mitte.x-tol);
// Auch das eingesteckte Endstück muss vollständig in die lichte Öffnung
// (Radius 169 mm am Scan) führen, oberhalb des ruhenden Wasserspiegels.
const rohr=objekte.find(t=>t.name==='Ausguss')!.g.attributes.position;
let tief=Infinity;
for(let i=0;i<rohr.count;i++){
  const p=new T.Vector3().fromBufferAttribute(rohr,i);
  tief=Math.min(tief,p.y);
  if(p.y<mitte.y+.44) assert.ok(Math.hypot(p.x-mitte.x,p.z-mitte.z)<.169);
}
assert.ok(tief>wasser.max.y && tief<wasser.max.y+.086);
type Bauteil=(typeof objekte)[number];
function beruehrt(a:Bauteil,e:Bauteil) {
  if(!a.box.intersectsBox(e.box)) return false;
  const baum=a.g.boundsTree!;
  if(baum.intersectsGeometry(e.g,identitaet)) return true;
  const treffer=baum.closestPointToGeometry(e.g,identitaet,undefined,undefined,tol,tol);
  return !!treffer && treffer.distance<=tol;
}
const kette=objekte.filter(t=>t.steht);
const frei=new Set(objekte.filter(t=>!t.steht));
for(const a of kette) for(const e of frei) {
  if(!beruehrt(a,e)) continue;
  kette.push(e); frei.delete(e);
}
if(frei.size) {
  const fehler=new Map<string,number>();
  for(const t of frei) {
    if(!fehler.has(t.name)) console.log(t.name,t.box.getCenter(new T.Vector3()).toArray());
    fehler.set(t.name,(fehler.get(t.name)??0)+1);
  }
  console.log(fehler);
}
assert.equal(frei.size,0,'Bauteile ohne Verbindung zum Boden');

// Eine Kontaktkette allein reicht nicht. Eine lose Platte kann z. B. über
// den darauf stehenden Werkzeugkasten mit dem Nachbarbrett verbunden sein.
function alle(name:string) {
  const auswahl=objekte.filter(t=>t.name===name);
  assert.ok(auswahl.length,'Fehlt: '+name);
  return auswahl;
}
function anschluss(name:string,...traeger:string[]) {
  const lager=traeger.flatMap(alle);
  for(const teil of alle(name)) assert.ok(lager.some(t=>beruehrt(teil,t)),
    name+' bei '+teil.box.getCenter(new T.Vector3()).toArray()+' ohne Anschluss an '+traeger.join(' oder '));
}
anschluss('Dachpfanne','Schalung');
anschluss('Sparrenkopf','Schalung');
anschluss('Fugenmoos','Dachpfanne');
anschluss('Firstpfanne','Firstklammer');
anschluss('Blechschraube','Tragleiste');
anschluss('Blechschraube','Flickblech');
anschluss('Solarglas','Modulrahmen');
anschluss('Modulrahmen','Montageschiene');
anschluss('Dachhaken','Schalung');
anschluss('Modulkabel','Kabeldurchführung');
anschluss('Modulkabel','Modulrahmen');
anschluss('Rinneneisen','Traufbohle');
anschluss('Dachrinne','Halterhaken');
anschluss('modular_metal_gutter_bracing','Oberputz');
anschluss('modular_metal_gutter_section','Schellenband');
anschluss('modular_metal_gutter_outlet','Ausguss');
anschluss('Fensterbank','Laibung');
anschluss('Tropfkante','Fensterbank');
anschluss('Glasscheibe','Glasdichtung');
anschluss('Tontopf','Innenbank');
anschluss('Wandbord','Fensternische');
anschluss('Bordkonsole','Wandbord');
anschluss('Vorratsdose','Wandbord');
anschluss('Dosendeckel','Vorratsdose');
anschluss('Nagel','Anschlagholz');
anschluss('Nagel','Nagelbrett');
anschluss('Nagelbrett','Nagel');
anschluss('Torlamellen','rollershutter_door');
anschluss('Schiene','Torwinkel');
anschluss('Arbeitsplatte','Querriegel');
anschluss('Querriegel','Bankbein');
for(const name of ['metal_toolbox','handsaw_wood','cross_pein_hammer','adjustable_wrench']) anschluss(name,'Arbeitsplatte');
anschluss('Shelf_01','Werkstattboden');
anschluss('plastic_crate_02','Shelf_01');
anschluss('wooden_crate_01','Werkstattboden','Shelf_01');
assert.ok(alle('industrial_wall_lamp').some(t=>beruehrt(t,alle('Lampenkonsole')[0])),'Leuchte ohne Wandhalter');
anschluss('Schutzdach','Lagerpfette');
anschluss('Lagerpfette','Holzstütze');
anschluss('Haftwurzel','Oberputz','Bruchkante','Spritzwasser');
anschluss('Regenwasser','Barrel_02');
for(const name of ['Barrel_02','Lagerholz','Pflock','Erdrand','Torspur','Kies','Falllaub','Sockelgras','Wegerich','Lagergras'])
  assert.ok(alle(name).every(t=>t.steht),name+' ohne Bodenkontakt');
for(const name of ['wooden_crate_01','plastic_crate_02','modular_metal_gutter_bracing']) assert.equal(alle(name).length,2,name);
// Falllaub am Tor. Mittelnerv über dem Rand, Stiel am Gelände.
const streu=teile.filter(t=>t.name==='Falllaub');
assert.equal(streu.length,470);
for(const {geo,matrix} of streu) {
  const {position,normal}=geo.attributes;
  assert.equal(geo.index!.count,24);
  for(let i=1;i<position.count;i++) {
    assert.ok(position.getY(i)<position.getY(0));
    assert.ok(normal.getY(i)>0);
  }
  const stiel=new T.Vector3().fromBufferAttribute(position,1).applyMatrix4(matrix);
  assert.ok(Math.abs(stiel.y-b.boden(stiel.x,stiel.z)+.001)<.0001);
}
const inhalt=alle('Regenwasser')[0];
for(const name of ['Sockelgras','Lagergras','Wegerich']) assert.ok(alle(name).every(t=>!beruehrt(t,inhalt)),
  name+' wächst durch den Fassboden');

// Runde 5. Direktkontakt unabhängig von anderen Teilen im Zeichenpuffer.
anschluss('Rinnenstoß','Dachrinne');
anschluss('Rost am Stoß','Rinnenstoß');
anschluss('Staubrand','Solarglas');
anschluss('Rost am Schraubloch','Flickblech');
anschluss('Dachhaken','Sparrenkopf');
anschluss('Montageschiene','Dachhaken');
anschluss('Rankenblatt','Seitentrieb','Ranke');
anschluss('Gemüse','Gartenerde');
const gemuese=teile.filter(t=>t.name==='Gemüse');
assert.equal(new Set(gemuese.map(t=>t.matrix.elements.slice(12,15).join(','))).size,17,
  'Zehn Pflanzen in den Außenreihen und sieben Zwischenpflanzen');
anschluss('Beetkraut','Gartenerde');
anschluss('Stirnholz','Scheitrinde');
// Das Gewicht geht über das Lagerholz oder zwei tiefer liegende
// Nachbarn in den Boden. Kontakt nur mit der seitlichen Stütze reicht nicht.
const scheite=alle('Scheitrinde'), lagerholz=alle('Lagerholz')[0];
for(const scheit of scheite) {
  if(beruehrt(scheit,lagerholz)) continue;
  const mitte=scheit.box.getCenter(new T.Vector3());
  for(const s of [-1,1]) assert.ok(scheite.some(nachbar=>{
    const p=nachbar.box.getCenter(new T.Vector3());
    return p.y<mitte.y && (p.x-mitte.x)*s>0 && beruehrt(scheit,nachbar);
  }),'Scheit ohne beidseitige Auflage bei '+mitte.toArray());
}
anschluss('Anlauf','Schwelle');
anschluss('Endniet','Torlamellen');
anschluss('Panzer innen','rollershutter_door');
anschluss('Nagelrost','Nagelbrett');
anschluss('Putzscholle','Bruchkante');
for(const t of alle('Putzschutt')) {
  const pos=t.g.attributes.position;
  for(let k=0;k<pos.count;k+=12) for(let j=0;j<3;j++) {
    const i=k+3+j, oben=k+[0,2,1][j];
    const tiefe=b.boden(pos.getX(i),pos.getZ(i))-pos.getY(i);
    const halb=(pos.getY(oben)-pos.getY(i))*.5;
    assert.ok(tiefe>0 && halb<=.00901 && Math.abs(halb-tiefe)<.0001,'Jeder Schuttsektor halb im Gelände');
  }
}
{
  const stoff=teile.find(t=>t.name==='Oberputz')!.mat;
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
  stoff.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.ok(shader.uniforms.uSchollen.value.generateMipmaps);
  assert.ok(shader.fragmentShader.indexOf('vec2 verschiebung=')<shader.fragmentShader.indexOf('vec3 relief=hvr('));
  assert.ok(shader.fragmentShader.includes('fwidth(vPutz.w)') && shader.fragmentShader.includes('textureGrad(uSchollen'));
  assert.ok(shader.fragmentShader.includes('directionalLights[0].direction*tbn'));
  const haupt=teile.find(t=>t.name==='Sturzriss')!.geo.attributes.putz;
  const punkte=Array.from({length:haupt.count},(_,i)=>i);
  const anfang=punkte.find(i=>Math.abs(haupt.getX(i)-1.482)<1e-5 && Math.abs(haupt.getY(i)-2.68)<1e-5);
  assert.ok(anfang!==undefined);
  // Ein fortlaufender Streifen aus 38 Paaren, Beginn an der Torecke.
  for(let i=anfang;i<anfang+38*6;i+=6) {
    for(let j=i;j<i+6;j++) {
      const w=2*(haupt.getZ(j)-7);
      assert.ok(w>=.002999 && w<=.008001,'Hauptriss 3–8 mm');
    }
    const weiter=i+6;
    if(weiter<anfang+38*6) {
      assert.equal(haupt.getX(i+5),haupt.getX(weiter));
      assert.equal(haupt.getY(i+5),haupt.getY(weiter));
    } else assert.ok(Math.abs(haupt.getY(i+5)-4.134)<1e-5);
  }
  for(const t of teile.filter(t=>t.name==='Sturzriss')) {
    const p=t.geo.attributes.putz;
    for(let i=0;i<p.count;i++) {
      const w=2*(p.getZ(i)-7);
      assert.ok(w>=.000999 && w<=.008001,'Rissbreite 1–8 mm');
    }
  }
}
anschluss('Glasleiste','Flügel');
anschluss('Fensterband','Flügel');
anschluss('Wetterschenkel','Flügelriegel');
anschluss('Bankabschluss','Fensterbank');
anschluss('Lampenkonsole','Rückwand');
anschluss('Lampenleitung','Anschluss');
anschluss('Anschluss','Lampenkonsole');
assert.ok(alle('Anlauf')[0].steht);
for(const t of [...alle('Rankenblatt'),...alle('Gemüse'),...alle('Beetkraut')]) {
  for(const name of ['Oberputz','Spritzwasser','Beetwand','Nagelbrett','Fensterbank','Spanndraht','Pflock'])
    assert.ok(!alle(name).some(e=>beruehrt(t,e)),t.name+' durchstößt '+name);
}

// Offene Ränder oder umgeklappte Dreiecke am Ausbruch fallen beim
// Kontakt des Gesamtbauteils nicht auf. Die Flanken zeigen nach außen.
for(const name of ['Bruchkante','Oberputz','Spritzwasser']) {
  for(const [seite,t] of teile.filter(t=>t.name===name).entries()) {
    const {normal}=t.geo.attributes;
    for(let i=0;i<normal.count;i+=3) {
      const n=new T.Vector3().fromBufferAttribute(normal,i);
      assert.ok(n.lengthSq()>.99,name+' ohne Fläche');
      if(name!=='Spritzwasser') assert.ok(n.getComponent(seite%2?0:2)*(seite<2?1:-1)>0,
        name+' nach innen geklappt');
    }
  }
}

// Strahlen von den Aufnahmepunkten aus .cache/dorfbild.mjs in den
// montierten Zeichenpuffer. Nur die Halle, ohne Geländemaske und Nachbarn.
type Ort=[number,number,number];
const amTor:Ort=[699.4,60.9,-662.3], amFenster:Ort=[698.4,60.9,-666], amDach:Ort=[697.7,63.4,-660.5];
function sichtbar(kamera:Ort,ziel:Ort,erwartet:string) {
  const von=new T.Vector3(...kamera);
  const richtung=new T.Vector3(...ziel).applyMatrix4(haus.matrixWorld).sub(von).normalize();
  const treffer=new T.Raycaster(von,richtung).intersectObject(haus,true)[0];
  assert.equal(treffer && getroffenerTeil(treffer),erwartet,'Verdeckt bei '+ziel.join(', '));
  return treffer.point.applyMatrix4(lokal);
}
assert.ok(sichtbar(amTor,[0,2.01,-.115],'Torlamellen').z<-.095,'Delle fehlt');
assert.ok(Math.abs(sichtbar(amTor,[-.5,3.2,-.006],'Bruchkante').z+.006)<1e-5);
sichtbar(amTor,[-.61,.14,-1],'wooden_crate_01_Teil');
sichtbar(amTor,[.89,.48,-1.47],'plastic_crate_02_Teil');
sichtbar(amTor,[0,-.096,.23],'Anlauf');
sichtbar(amFenster,[-4.51,1.63,-.23],'Glasscheibe');
sichtbar(amFenster,[-4.27,1.18,.086],'Fensterbank');
sichtbar(amFenster,[-2.51,2.13,.04],'Nagelbrett');
sichtbar(amFenster,[-3.90,1.27,-.17],'Wetterschenkel');
sichtbar(amDach,[0,4.7,-1.55],'Dachpfanne');
sichtbar(amDach,[-3.22,4.37,-.5],'Flickblech');
for(const x of [-.72,.35]) sichtbar(amDach,[x,5.4,-3.45],'Solarglas');

// Ort-0 bei 1536 × 1024, freie und durch einen Rückraum bis auf 4 m
// verkürzte Kamerafahrt (Setzung). Keine Aussage über die Sicht durch Bäume.
const kamera=new T.PerspectiveCamera(55,1536/1024,.2,1200);
const brust=new T.Vector3(696.3,spiel.boden.oberflaeche!(696.3,-656.8)+1.5,-656.8);
for(const arm of [4,5,6]) {
  kamera.position.copy(brust).addScaledVector(new T.Vector3(0,Math.sin(NEIGUNG_START),Math.cos(NEIGUNG_START)),arm);
  kamera.lookAt(brust);
  kamera.updateMatrixWorld(true);
  for(const t of teile.filter(t=>t.name==='Modulrahmen')) {
    const pos=t.geo.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(t.matrix).applyMatrix4(haus.matrixWorld).project(kamera);
      assert.ok(Math.abs(p.x)<.96 && Math.abs(p.y)<.96 && Math.abs(p.z)<1,'Modulrahmen am Bildrand');
    }
  }
  for(const x of [-.72,.35]) sichtbar(kamera.position.toArray(),[x,5.4,-3.45],'Solarglas');
  // Auch alle vier Randbereiche je Modul, nicht nur der alte Mittelpunkt.
  for(const t of teile.filter(t=>t.name==='Solarglas')) for(const x of [-.47,.47]) for(const z of [-.79,.79]){
    const p=new T.Vector3(x,.003,z).applyMatrix4(t.matrix);
    sichtbar(kamera.position.toArray(),p.toArray(),'Solarglas');
  }
  sichtbar(kamera.position.toArray(),[-7.5,.57,.07],'Stirnholz');
  sichtbar(kamera.position.toArray(),[-7.21,.68,.07],'Stirnholz');
  sichtbar(kamera.position.toArray(),[-5.58,.41,.4],'Barrel_02_Teil');
}

// Boden, Seiten und Rückwand schließen die Werkstatt hinter der gesamten
// Durchlassbreite. Auch bei schräger Sicht kein Strahl bis zur Hallenrückseite.
for(const x of [-1.4,-.92,0,.92,1.4]) for(const y of [.04,.74,1.42]) for(const dx of [-.6,0,.6]) {
  const start=new T.Vector3(x,y,-.15).applyMatrix4(haus.matrixWorld);
  const richtung=new T.Vector3(dx,0,-1).transformDirection(haus.matrixWorld);
  assert.ok(new T.Raycaster(start,richtung,0,2).intersectObject(haus,true).length,'Offener Werkraum');
}

// Runde 9. Der einzige Schattenwerfer folgt dem Hausumriss und lässt
// genau dort Licht hinein, wo die Nahfassung echte Öffnungen hat.
const {detailstufe}=await import('../src/scenes/Musterstufen.js');
assert.equal(schatten,0);
const huelle=stufen.schatten;
assert.ok(huelle.castShadow && !huelle.material.colorWrite && !huelle.material.depthWrite);
assert.ok(!huelle.layers.isEnabled(0) && huelle.layers.isEnabled(1),'Hülle nur für die Sonnenkamera');
const schattenzahl=huelle.geometry.attributes.position.count/3;
assert.ok(schattenzahl<1100);
const probe=new T.Mesh(huelle.geometry,huelle.material);
const lichtweg=(x:number,y:number)=>new T.Raycaster(
  new T.Vector3(x,y,1),new T.Vector3(0,0,-1),0,1.8).intersectObject(probe).length;
assert.equal(lichtweg(0,.84),0,'Tor unten offen');
assert.equal(lichtweg(0,1.46),0);
assert.ok(lichtweg(0,1.48)>0,'Endleiste in der Schattenhülle');
assert.ok(lichtweg(0,1.7)>0,'Tor oben lichtdicht');
assert.equal(lichtweg(-4.05,1.6),0,'Fensteröffnung');
assert.ok(lichtweg(-3.36,1.6)>0,'Pfeiler');
for(const x of [-5,0,5]) for(const z of [-8,-1]) {
  const dach=new T.Raycaster(new T.Vector3(x,7,z),new T.Vector3(0,-1,0),0,3.2);
  assert.ok(dach.intersectObject(probe).length>0,'Beide Dachflächen werfen Schatten');
}
const stufe=(ort:Ort,alt:number)=>{
  const {x,z}=new T.Vector3(...ort).applyMatrix4(lokal);
  return detailstufe(x,z,alt);
};
for(const ort of [amTor,amFenster,amDach]) assert.equal(stufe(ort,2),0);
assert.equal(detailstufe(0,-14,2),0,'An der Rückseite ebenso nah');
assert.equal(stufe(kamera.position.toArray(),0),1,'Ort-0');
assert.equal(detailstufe(0,11.6,0),0);
assert.equal(detailstufe(0,11.6,1),1);
assert.equal(detailstufe(0,28,1),2);
assert.equal(detailstufe(0,24.6,2),2);
assert.equal(detailstufe(0,24.6,1),1);
stufen.buendle();
haus.add(stufen.mittel,stufen.weit,huelle);
begrenzeArbeitslicht(haus);
const lampe=haus.getObjectByName('Arbeitslicht');
assert.ok(lampe instanceof T.PointLight && lampe.layers.mask===0,'Kein globales Punktlicht');
const regal=haus.getObjectByName('Shelf_01_Teil'), fassnetz=haus.getObjectByName('Barrel_02_Teil');
assert.ok(regal instanceof T.Mesh && fassnetz instanceof T.Mesh);
const shLicht={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
regal.material.onBeforeCompile(shLicht,{} as T.WebGLRenderer);
assert.equal(shLicht.uniforms.uWerkRadius.value,lampe.distance);
assert.ok(shLicht.uniforms.uWerkOrt.value.equals(lampe.getWorldPosition(new T.Vector3())));
assert.ok(shLicht.uniforms.uWerkCd.value.equals(lampe.color.clone().multiplyScalar(lampe.intensity)));
assert.match(shLicht.fragmentShader,/getDistanceAttenuation\(wegM,uWerkRadius,2\.\)/);
assert.ok(!fassnetz.material.customProgramCacheKey().includes('werklicht'));
for(const i of [0,1,2,1,0]) {
  stufen.waehle(i);
  let summe=0,netze=0,pfannen=0,licht=0,werfer=0;
  haus.traverseVisible(o=>{
    if(o instanceof T.PointLight) licht++;
    if(!(o instanceof T.Mesh)) return;
    if(o.castShadow) werfer++;
    const anzahl=o instanceof T.InstancedMesh?o.count:1;
    const dreiecke=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    summe+=dreiecke*anzahl;
    netze++;
    if(o.name==='Rankenblatt') {
      const sh={...T.ShaderLib.standard,uniforms:{}};
      o.material.onBeforeCompile(sh,{} as T.WebGLRenderer);
      assert.ok(sh.fragmentShader.includes('irradiance+=.30*(hinten-vorn)'));
      assert.equal(o.material.emissive.getHex(),0);
    }
    if(o.name==='Dachpfanne') {
      assert.equal(dreiecke,[36,12,4][i]);
      assert.equal(o.geometry.attributes.kachel.count,anzahl);
      pfannen+=anzahl;
    }
  });
  assert.equal(werfer,1);
  assert.equal(licht,1);
  assert.equal(pfannen,anzahlPfannen);
  if(i===0) assert.equal(summe,dreiecke+schattenzahl,'Alle Scanflächen nach dem Bündeln');
  assert.ok(summe<=[248337,147270,119274][i] && netze<=[49,30,27][i],'Kosten der Runde 14');
  assert.ok(netze<=[50,31,28][i],'Gebündelte Kleinteile je Stufe');
  assert.ok(summe<=[248779,150000,125000][i] && netze<=[60,34,31][i]);
  console.log('1684 Stufe',i,'inkl. Schattenhülle',summe,'Dreiecke',netze,'Netze');
}
anschluss('Strauchblatt','Gartenzweig');
anschluss('Gartenzweig','Hartriegel');
anschluss('Lattennagel','Beetende');
anschluss('Lattennagel','Zaunlatte');
anschluss('Zaunlatte','Beetende');
anschluss('Spanndraht','Pflock');
anschluss('Draht','Spanndraht');
assert.equal(alle('Zaunlatte').length,10);
assert.ok(alle('Hartriegel').filter(t=>t.steht).length>=9);
for(const t of [...alle('Strauchblatt'),...alle('Gartenzweig'),...alle('Gemüse')]) {
  for(const name of ['Beetende','Zaunlatte','Draht','Glasscheibe','Laibung'])
    assert.ok(!alle(name).some(e=>beruehrt(t,e)),t.name+' durchstößt '+name);
}
const ranken=teile.filter(t=>t.name==='Rankenblatt');
assert.ok(ranken.every(t=>new T.Vector3().setFromMatrixScale(t.matrix).y<.086));
assert.ok(ranken.filter(t=>t.matrix.elements[13]<.75).length >
  2*ranken.filter(t=>t.matrix.elements[13]>1.5).length);

// Auch die Ersatzprofile müssen am verdeckten Kopf die Schalung treffen.
// Ein schief liegender Stein stützt sich auf der tieferen Seite ab.
const platten=alle('Schalung');
for(const stufe of [stufen.mittel,stufen.weit]) {
  const netz=stufe.getObjectByName('Dachpfanne');
  assert.ok(netz instanceof T.InstancedMesh);
  const lage=new T.Matrix4();
  for(let i=0;i<netz.count;i++) {
    netz.getMatrixAt(i,lage);
    const g=netz.geometry.clone().applyMatrix4(lage);
    g.computeBoundingBox();
    assert.ok(platten.some(t=>beruehrt(t,{name:'Fernpfanne',g,box:g.boundingBox!.clone().expandByScalar(tol),steht:false})),
      'Fernpfanne ohne Auflager '+i);
  }
}

// Runde 10. Das Stirnholz ist auf beiden Seiten ausgebrochen. Jede
// Rostfahne beginnt an einem Metallstift, auch am schiefen Brett.
const stifte=teile.filter(t=>t.name==='Nagel').map(t=>new T.Vector2(t.matrix.elements[12],t.matrix.elements[13]));
const roststellen:T.Vector2[]=[];
for(const {geo} of teile.filter(t=>t.name==='Nagelbrett')) {
  const {position,nagel0,nagel1}=geo.attributes;
  for(const s of [-1,1]) {
    const ende=new Set<number>();
    for(let i=0;i<position.count;i++) {
      if(position.getZ(i)>.018 && s*position.getX(i)>0) ende.add(Math.round(position.getX(i)*1000));
    }
    assert.ok(ende.size>=4,'Stirnholz mit mehreren Faserlängen');
  }
  for(const n of [nagel0,nagel1]) {
    roststellen.push(new T.Vector2(n.getX(0),n.getY(0)),new T.Vector2(n.getZ(0),n.getW(0)));
  }
}
for(const p of stifte) assert.ok(roststellen.some(q=>q.distanceTo(p)<1e-5));
for(const p of roststellen) assert.ok(stifte.some(q=>q.distanceTo(p)<1e-5));

// Der Stoß verformt auch die Rückseite. 1,5 mm Abstand entlang der
// Torachse, gleiche Durchbiegung oberhalb und unterhalb jeder Profilfuge.
const aussenblech=alle('Torlamellen')[0].g.attributes.position;
const innenblech=alle('Panzer innen')[0].g.attributes.position;
const fuge=new Map<string,number>();
for(let i=0;i<aussenblech.count;i++) {
  const z=aussenblech.getZ(i);
  assert.ok(Math.abs(z-innenblech.getZ(i)-.0015)<1e-6);
  const lage=[aussenblech.getX(i),aussenblech.getY(i)].join();
  if(fuge.has(lage)) assert.equal(z,fuge.get(lage));
  fuge.set(lage,z);
}
assert.ok(Math.min(...fuge.values())<-.120,'Eindrückung am Stoß');

// Runde 15. Gleiche Kamera wie im Spiel, einschließlich des Hauses im
// Rücken. Die früheren drei Armlängen bleiben zusätzliche Sichtproben.
{
  const {freieLaenge,kameraVersperrt}=await import('../src/kampf/sichtlinie.js');
  const {baueKollision}=await import('../src/spieler/kollision.js');
  const {GROESSE}=await import('../src/world/terrain.js');
  const {feld,welt,boden}=spiel;
  const k=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter);
  const richtung=new T.Vector3(0,Math.sin(NEIGUNG_START),Math.cos(NEIGUNG_START));
  const wunsch=brust.clone().addScaledVector(richtung,GROESSE.kameraAbstand);
  const arm=freieLaenge(brust.toArray(),wunsch.toArray(),kameraVersperrt(k,boden.oberflaeche!),.35);
  assert.ok(Math.abs(arm-4.23036)<.001);
  kamera.position.copy(brust).addScaledVector(richtung,arm);
  kamera.lookAt(brust);
  kamera.updateMatrixWorld(true);
  function bild(x:number,y:number,z=0) {
    const p=new T.Vector3(x,y,z).applyMatrix4(haus.matrixWorld).project(kamera);
    return new T.Vector2((1+p.x)*768,(1-p.y)*512);
  }
  // Traufe über derselben Bildspalte, entlang der Mitte der Rinnenoberkante.
  const rinne=teile.find(t=>t.name==='Dachrinne' && t.matrix.elements[14]>0 && t.matrix.elements[12]>0)!;
  const rand=(x:number)=>bild(...new T.Vector3(x,0,0).applyMatrix4(rinne.matrix).toArray());
  const a=rand(-.5),b=rand(.5);
  const abstand=(p:T.Vector2)=>p.y-a.y-(p.x-a.x)*(b.y-a.y)/(b.x-a.x);
  const mass=(name:string)=>{
    const rechteck=new T.Box2();
    for(const t of alle(name)) {
      const p=t.g.attributes.position;
      for(let i=0;i<p.count;i++) rechteck.expandByPoint(bild(p.getX(i),p.getY(i),p.getZ(i)));
    }
    return rechteck.getSize(new T.Vector2());
  };
  const unten=tor.unten-haus.position.y, oben=tor.oben-haus.position.y, halb=tor.breite/2;
  const links=bild(-halb,oben), hoehe=bild(-halb,unten).y-links.y;
  const d=alle('Tordichtung')[0].box.min.y+tol;
  const front=oeffnungen.fenster.filter(o=>Math.abs(o.nx-tor.nx)<.001)
    .map(o=>({x:(o.x-tor.x)*tor.nz-(o.z-tor.z)*tor.nx,y:o.unten-haus.position.y,
      h:o.oben-o.unten,w:o.breite})).sort((a,b)=>a.x-b.x);
  assert.equal(front.length,3);
  assert.ok(front.every((f,i)=>f.w===(i===1 ? 1.04 : 1.30) && Math.abs(f.h-(i===1 ? 1.34 : 1.67))<1e-6));
  assert.ok(front.every(f=>Math.abs(f.y+f.h-front[0].y-front[0].h)<1e-6),'Stürze auf einer Höhe');
  const [f,brett,rechts]=front, x=f.x-f.w/2;
  assert.ok(Math.abs(f.x+rechts.x)<1e-6);
  const ecke=bild(x,f.y+f.h);
  for(const t of alle('Nagelbrett')) {
    // Außen aufgenagelt: Jedes Brett deckt die ganze Laibung und steht beidseits ein Stück auf dem Putz.
    const licht=brett.w/2;
    for(const v of [brett.x-licht-t.box.min.x-tol,t.box.max.x-tol-brett.x-licht])
      assert.ok(v>=.02 && v<=.13,'Überstand auf der Wand '+v);
  }
  const holz=mass('Nagelbrett'), fass=mass('Barrel_02');
  const werte=[
    bild(halb,oben).x-links.x,abstand(links),hoehe,100*(bild(-halb,d).y-links.y)/hoehe,
    bild(x+f.w,f.y+f.h).x-ecke.x,bild(x,f.y).y-ecke.y,holz.x,holz.y,abstand(ecke),
    ecke.x-bild(-6.07648344,f.y+f.h).x,
  ];
  console.log('ort-0, Tor B/Abstand/H/% · Fenster B/H · Bretter B/H · Abstand Traufe/Ecke · Fass B/H',
    [...werte,fass.x,fass.y].map(v=>+v.toFixed(2)));
  for(const [i,ziel] of [235,80,185,45,72,98,83,90,55,60].entries())
    assert.ok(Math.abs(werte[i]/ziel-1)<=.05,'Projektion '+i+' gegen '+ziel);
  // Am weiter entfernten Fallrohr ist das reale Nennmaß verbindlich.
  const tonne=alle('Barrel_02')[0].box.getSize(new T.Vector3()).addScalar(-2*tol);
  assert.ok(tonne.distanceTo(new T.Vector3(.58,.88,.58))<.0001);
  assert.ok(Math.abs(fass.x-33.8)<.2 && Math.abs(fass.y-54.2)<.2);
  // Volumen des geschlossenen Wassernetzes aus orientierten Tetraedern,
  // darüber 86 mm Freibord mit dem kleinsten Innenradius am Rand.
  const g=inhalt.g, pos=g.attributes.position;
  const punkt=(i:number)=>new T.Vector3().fromBufferAttribute(pos,g.index!.getX(i));
  let volumen=0;
  for(let i=0;i<g.index!.count;i+=3) volumen+=punkt(i).dot(punkt(i+1).cross(punkt(i+2)))/6;
  const liter=1000*(Math.abs(volumen)+.086*Math.PI*(.19*.58/.48818)**2);
  assert.ok(Math.abs(liter-200)<5,'Nennvolumen der Regentonne');
  assert.ok(Math.abs(d-unten-1.56)<1e-5);
  assert.equal(alle('Torlamellen')[0].g.index!.count,5*6*28*6);
  assert.ok(!objekte.some(t=>t.name==='Schwellenprofil'));
  for(const name of ['Sturz','Torlaibung']) {
    assert.ok(teile.filter(t=>t.name===name).every(t=>!t.mat.userData.aussenputz));
    assert.ok(alle(name).every(t=>t.box.max.z<=.0051));
  }
  for(const name of ['Schwelle','Werkstattboden','Arbeitsplatte']) {
    const y=unten+(name==='Arbeitsplatte'?.88:0);
    assert.ok(alle(name).every(t=>Math.abs(t.box.max.y-tol-y)<1e-5));
  }
  anschluss('Werkstattboden','Schwelle');
  anschluss('Sturzträger','Werkstattdecke');
  const bruch=alle('Bruchkante')[0].g.attributes.position;
  let naechster=Infinity;
  for(let i=0;i<bruch.count;i++) if(bruch.getY(i)>oben)
    naechster=Math.min(naechster,Math.hypot(bruch.getX(i)+halb,bruch.getY(i)-oben));
  assert.ok(naechster<.20,'Ausbruch an der neuen Sturzecke');
  anschluss('Regalwange','Werkstattboden');
  anschluss('Fachboden','Regalwange');
  const fern=spiel.baueHaus(1684)!;
  assert.ok(fern.attributes.position.count<=6876 && geo.attributes.position.count<=7002);
  fern.dispose();
}
