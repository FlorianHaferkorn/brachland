/** D1621. Die Häuser aus ort-0, einschließlich der Freihaltung aus RegionsSzene. */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { InstancedMesh, ImageLoader, ShaderLib, type WebGLRenderer, BufferGeometry, Data3DTexture, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen, pruefeLaibungen } from '../tools/laibungen.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';

const {blockputz}=await import('../src/scenes/Blockputz.js');
const spiel = await ladeSpielwelt('oental','dorfheute=1&absetzen=696.3,-656.8,0&zeit=.4');
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const feld = baueStrassenwuchsfeld(spiel.welt,spiel.region.strassenkulisse,spiel.bewohnt);
const {hausTest}=await import('../src/world/props.js');
const imHaus=hausTest(spiel.welt,spiel.boden);
const amWeg = (x:number,z:number) => imHaus(x,z) || (feld.probe(x,z,true)?.rand ?? Infinity) < .75;
function haus(i:number) {
  assert.ok(!spiel.ersetzt.has(i));
  const gruppen:Dorfgruppe[] = [], stufen:number[] = [];
  const {geo,oeffnungen} = mitOeffnungen(() => spiel.baueHauskachel([i],undefined,{
    gruppen,amWeg,blockputz:true,zustand:s=>stufen.push(s),
  }));
  assert.ok(geo);
  const netz=gruppen[0]?.block;
  const huelle=netz ? blockputz(netz) : geo;
  const pruefung=pruefeLaibungen(huelle,oeffnungen);
  if(netz) huelle.dispose();
  assert.equal(pruefung.fensterOhne+pruefung.tuerenOhne+pruefung.rueckseitig,0,'Laibungen '+i);
  assert.equal(gruppen.length,1);
  const [g] = gruppen;
  const [x,z]=i===1057 || i===1103 ? [1486,-702] : i===509 ? [1346.55,420.43] : i===1871 ? [362,-485] : [696.3,-656.8];
  assert.ok(Math.hypot(g.x-x,g.z-z)<90);
  return {geo,oeffnungen,teile:g.teile,stufe:stufen[0],g};
}

const halle = haus(1684), block = haus(1709);
const {hofbirke}=await import('../src/world/dorfwuchs.js');
const birke=hofbirke(spiel.boden.oberflaeche!);
assert.ok(!amWeg(birke.x,birke.z),'Birke auf dem freien Wiesenrand');
const stamm=birke.teile[0];
assert.ok(stamm.ort[1]-.5*stamm.y[1]<spiel.boden.oberflaeche!(birke.x,birke.z));
const [tor] = halle.oeffnungen.tueren;
assert.ok(Math.hypot(tor.x-703.156,tor.z+666.378)<.001 && tor.breite===3);
assert.equal(halle.stufe,0);
const vor = ([x,,z]:number[]) => (x-tor.x)*tor.nx+(z-tor.z)*tor.nz;
const module = halle.teile.filter(t=>Math.abs(Math.hypot(...t.z)-1.72)<1e-6);
const fass = halle.teile.find(t=>t.farbe==='#344f65');
console.log('1684 Module, Fass vor Torwand, Beet, 1709 Stufe und Blätter',
  module.length,fass && vor(fass.ort),halle.teile.some(t=>t.farbe==='#423123'),
  block.stufe,block.g.block?.ranken.filter(t=>t.form==='blatt').length);
assert.equal(module.length,2);
assert.ok(fass && Math.abs(vor(fass.ort)-.4)<.02);
assert.ok(halle.teile.some(t=>t.farbe==='#423123'));
const { deckeFeld } = await import('../src/world/dorfdeckung.js');
assert.equal(halle.g.deckung?.length,2);
const front=halle.g.deckung!.find(f=>f.seite*(-f.uz*tor.nx+f.ux*tor.nz)>.95)!;
const pfannen=deckeFeld(front);
assert.ok(pfannen.length>600);
const flicken=front.luecke;
assert.ok(flicken && flicken.fern>front.lauf,'Ersatzblech an der Torseite bis zur Rinne');
for(const t of pfannen) {
  const x:number=t.ort[0]-front.first[0], z:number=t.ort[2]-front.first[2];
  const u:number=x*front.ux+z*front.uz, v:number=z*front.ux-x*front.uz;
  assert.ok(u<flicken.von || u>flicken.bis || v<flicken.nah,'Keine Pfannen in den Tragleisten');
}
const [a,b]=pfannen;
const schritt=Math.hypot(...a.ort.map((x,i)=>x-b.ort[i]));
assert.ok(Math.hypot(...a.z)>schritt && Math.hypot(...b.z)>schritt,'Überdeckung längs des Gefälles');
for (const m of module) {
  const d=m.ort.map((v,i)=>v-front.first[i]);
  const abstand=d.reduce((sum,v,i)=>sum+v*a.y[i],0);
  assert.ok(abstand>.13 && abstand<.16 && m.y[2]>0,'Rahmen oberhalb der Pfannenköpfe auf der Südseite');
}
const {position,rolle,raumUv}=halle.geo.attributes;
assert.equal(raumUv.count,position.count);
for(const wert of [4.11,4.22,4.33,4.44,3.72]) assert.ok(rolle.array.some(r=>Math.abs(r-wert)<.001),'Werkstattrolle '+wert);
const frontglas:number[]=[];
let muendung=false, rost=0;
for(let i=0;i<position.count;i++) {
  const ort=[position.getX(i),position.getY(i),position.getZ(i)];
  if(Math.abs(rolle.getX(i)-4.44)<.001) {
    const x=ort[0]-front.first[0], z=ort[2]-front.first[2], v=z*front.ux-x*front.uz;
    assert.ok(v>0 && ort[1]-front.first[1]+v*front.fall/front.lauf>.070,'Rostblech oberhalb der Torseite');
    rost++;
  }
  if(rolle.getX(i)===5 && Math.abs(vor(ort))<.4) frontglas.push(vor(ort));
  const [x,y,z]=fass.ort;
  if(Math.hypot(ort[0]-x,ort[2]-z)<.18 && ort[1]-y>.35 && ort[1]-y<.45) muendung=true;
}
assert.ok(rost>36);
assert.ok(raumUv.array.some((v,i)=>i%3===2 && v===4),'Ablaufspur');
assert.ok(frontglas.length>=6 && frontglas.every(v=>v<-.20));
assert.ok(muendung,'Rohrende innerhalb des oberen Fassrandes');
assert.equal(halle.teile.filter(t=>t.form==='rohr' && Math.abs(t.y[1])<.001 && Math.hypot(...t.y)>.42).length,57);
console.log('1684 · Auflage, Überdeckung, Rohrmündung, Holzstoß, Werkraum und Glastiefe geprüft.');
assert.ok(block.g.block?.ranken.some(t=>t.form==='blatt'));
assert.equal(block.stufe,2);
assert.ok(block.teile.some(t=>t.farbe==='#35291c'),'Humus auf der Balkonplatte');
const offen=block.g.deckung?.find(d=>d.luecke);
assert.ok(offen?.luecke,'Geöffneter Dachflügel');
const loch=offen.luecke;
for(const t of deckeFeld(offen)) {
  const x:number=t.ort[0]-offen.first[0], z=t.ort[2]-offen.first[2];
  const a:number=x*offen.ux+z*offen.uz, q=Math.abs(x*offen.uz-z*offen.ux);
  assert.ok(a<loch.von || a>loch.bis || q<loch.nah || q>loch.fern,'Keine Pfanne über dem Dachbruch');
}
// Die Mittelfassung enthält keine Instanzpfannen. Die geschlossenen Wandfelder
// müssen nach dem Auslagern mitsamt sämtlichen Öffnungen erhalten bleiben.
const haut=block.g.block;
assert.ok(haut && !halle.g.block);
const fallback=spiel.baueHauskachel([1709]);
assert.ok(fallback);
assert.equal(block.geo.attributes.position.count+(haut.position.length+haut.laibungen!.position.length)/3,fallback.attributes.position.count);
fallback.dispose();
assert.equal(haut.nass.length*3,haut.position.length);
assert.equal(haut.uv.length,2*haut.nass.length);
assert.ok(haut.nass.some(n=>n>.7) && haut.nass.some(n=>n<.2));
// Glas darf ausschließlich als kleine, teils eingedrehte Reste im Falz bleiben.
const glas=block.geo.attributes;
let gerade=0,schief=0;
for(let i=0;i<glas.rolle.count;i+=3) {
  if(glas.rolle.getX(i)!==5) continue;
  const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(glas.position,i+j));
  assert.ok(Math.max(a.y,b.y,c.y)-Math.min(a.y,b.y,c.y)<.32);
  assert.ok(b.sub(a).cross(c.sub(a)).length()/2<.10,'Keine ganze Scheibe');
  const n=new Vector3().fromBufferAttribute(glas.normal,i);
  const cos=n.x*glas.laibung.getX(i)+n.z*glas.laibung.getY(i);
  if(cos>.99) gerade++;
  else {
    assert.ok(cos>.4 && cos<.93,'Scherbe im geöffneten Flügel');
    schief++;
  }
}
assert.ok(gerade && schief && gerade+schief<=2*block.oeffnungen.fenster.length);
const putz=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(haut.position,3));
// Dasselbe Netz trägt jetzt den Dachbelag. Auf dem Dach entsprechen
// UV-Abstände den echten Schräglängen, auch beidseits der Einbrüche.
putz.computeVertexNormals();
let dachflaechen=0;
for(let i=0;i<haut.nass.length;i+=3) {
  const normal=putz.attributes.normal.getY(i);
  if(Math.abs(normal)<.01) continue;
  assert.ok(normal>.65,'Pfannen weisen nach oben und sind im Shader als Dach erkennbar');
  dachflaechen++;
  for(let j=1;j<=2;j++) {
    const strecke=Math.hypot(...[0,1,2].map(k=>haut.position[i*3+k]-haut.position[(i+j)*3+k]));
    const uv=Math.hypot(...[0,1].map(k=>haut.uv[i*2+k]-haut.uv[(i+j)*2+k]));
    assert.ok(Math.abs(strecke-uv)<1e-6,'Deckmaß in Metern ohne Stauchung');
  }
}
assert.ok(dachflaechen>=2*4*2,'Vier Felder um jedes der beiden Dachlöcher');
const m=new MeshBasicMaterial();
const wand=new Mesh(putz,m), rohbau=new Mesh(block.geo,m);
for(const o of block.oeffnungen.fenster) {
  const blick=new Raycaster(new Vector3(o.x+o.nx*.06,(o.unten+o.oben)/2,o.z+o.nz*.06),new Vector3(-o.nx,0,-o.nz),0,1.3);
  assert.equal(blick.intersectObject(wand).length,0,'Kein Putz in der Öffnung');
  const [innen]=blick.intersectObject(rohbau);
  assert.ok(innen && innen.distance>.4 && innen.face && glas.color.getX(innen.face.a)>.02,'Rückwand in der Fensterhöhle');
  blick.ray.origin.addScaledVector(blick.ray.direction,.4);
  blick.ray.direction.set(0,1,0);
  blick.far=3;
  const [decke]=blick.intersectObject(rohbau);
  assert.ok(decke?.face && decke.face.normal.y<-.999 && decke.point.y>o.oben,'Zimmerdecke über Sturz');
}
const loecher=block.g.deckung!.filter(f=>f.luecke);
assert.equal(loecher.length,2);
for(const f of loecher) {
  const l=f.luecke!;
  const probe=(t:number)=>{
    const u=l.von+t*(l.bis-l.von), v=l.nah+.18*(l.fern-l.nah);
    const [x,y,z]=f.first;
    const oben=new Vector3(x+u*f.ux-v*f.uz*f.seite,y-v*f.fall/f.lauf+.5,z+u*f.uz+v*f.ux*f.seite);
    const strahl=new Raycaster(oben,new Vector3(0,-1,0),0,1.1);
    assert.equal(strahl.intersectObject(wand).length,0,'Auch im Putznetz bleibt der Bruch offen');
    return strahl.intersectObject(rohbau);
  };
  assert.equal(probe(.0625).length,0,'Dachhaut und Schalung müssen gemeinsam offen sein');
  assert.ok(probe(.125).length,'Sparren im offenen Feld');
}
const wurzeln=new Set<string>();
for(const {ort:[x,y,z]} of haut.straeucher) {
  wurzeln.add([x,z].map(w=>w.toFixed(3)).join(','));
  assert.ok(!amWeg(x,z) && Math.abs(y-spiel.boden.oberflaeche!(x,z)+.06)<1e-5,'Bodenschluss vor der Tropflinie');
}
assert.ok(wurzeln.size>=12,'Sträucher in Gruppen vor den Balkonfeldern');
const blaetter=haut.ranken.filter(t=>t.form==='blatt');
const rot=blaetter.filter(t=>['#90442a','#a05936'].includes(t.farbe)).length;
assert.ok(rot>0 && rot<blaetter.length*.2,'Überwiegend grüne Blätter');
const dachlaub=haut.ranken.filter(p=>p.dachNormal);
assert.ok(dachlaub.length>0);
for(const p of dachlaub) {
  const strahl=new Raycaster(new Vector3(...p.ort),new Vector3(0,-1,0),0,.22);
  const [treffer]=strahl.intersectObject(wand);
  assert.ok(treffer && treffer.face && treffer.face.normal.dot(new Vector3(...p.dachNormal!).normalize())>.99,
    'Die Deckung trägt das Dachlaub und gibt die Neigung vor');
}
const kosten={rohr:24,blatt:2,quader:12,kugel:20,fass:864};
const rohbaukosten=block.geo.attributes.position.count/3+haut.position.length/9+
  block.teile.reduce((summe,t)=>summe+kosten[t.form],0);
putz.dispose(); m.dispose();

// Dieselben fünf Netze wie in der Szene. Nur die Bildauslieferung
// ersetzen, damit auch der Zustand während des Nachladens prüfbar ist.
const {baueBlockhaut}=await import('../src/scenes/Dorfblock.js');
const original=ImageLoader.prototype.load;
const abholen=new Map<string,()=>void>();
ImageLoader.prototype.load=function(pfad,fertig){
  const bild={} as HTMLImageElement;
  abholen.set(pfad,()=>fertig?.(bild));
  return bild;
};
try {
  const ansicht=baueBlockhaut(haut,m=>m,readFileSync('public/material/dorf11/putz.bin'));
  assert.equal(ansicht.gruppe.children.length,5);
  const [wand,laub]=ansicht.gruppe.children;
  assert.ok(wand instanceof Mesh && laub instanceof Mesh);
  const huelle=wand.getObjectByName('Schatten 1709');
  assert.ok(huelle instanceof Mesh && !wand.castShadow && huelle.castShadow);
  assert.ok(!huelle.layers.isEnabled(0) && huelle.layers.isEnabled(1));
  assert.equal(huelle.geometry.attributes.position.count*3,haut.position.length+haut.laibungen!.position.length,
    'Sonnenpass ohne Schollen und Schutt');
  assert.ok(laub instanceof InstancedMesh && laub.count===blaetter.length);
  const lage=new Matrix4(), punkt=new Vector3();
  let bueschel=0;
  for(const [i,t] of blaetter.entries()){
    laub.getMatrixAt(i,lage);
    const gruppe:boolean=laub.geometry.getAttribute('bueschel').getX(i)===1;
    assert.equal(gruppe,!!t.bueschel);
    if(gruppe) bueschel++;
    // Wand- und Dachkoordinaten als Float32 in rund 700 m Entfernung.
    const ansatz=new Vector3(...t.ort).addScaledVector(new Vector3(...t.y),-.5);
    assert.ok(punkt.set(0,-.5,0).applyMatrix4(lage).distanceTo(ansatz)<.0001,'Blattansatz auf der Ranke');
    const laenge=punkt.set(0,.5,0).applyMatrix4(lage).distanceTo(ansatz);
    assert.ok(Math.abs(laenge-Math.hypot(...t.y)*(gruppe ? 2.4 : 1))<.0001);
  }
  assert.ok(bueschel>laub.count*.4 && bueschel<laub.count*.8,'Büschel mit einzelnen Ausläufern');
  ansicht.abstand(110);
  assert.ok(!laub.visible && wand.visible);
  ansicht.abstand(20);
  assert.ok(laub.visible);
  const blattshader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
  laub.material.onBeforeCompile(blattshader,{} as WebGLRenderer);
  assert.ok(blattshader.fragmentShader.includes('quer>rand') && blattshader.fragmentShader.includes('smoothstep(78.,100.'));
  // Budget und Öffnungen am tatsächlich gezeichneten, ausgeschnittenen Netz.
  const g=wand.geometry, lagen=g.attributes.putz;
  const pruefung=pruefeLaibungen(g,block.oeffnungen);
  assert.equal(pruefung.fensterOhne+pruefung.tuerenOhne+pruefung.rueckseitig,0);
  assert.ok(haut.laibungen!.position.length>0);
  for(let i=lagen.count-haut.laibungen!.position.length/3;i<lagen.count;i++) {
    assert.equal(lagen.getZ(i),0,'Oberputz bis in die Laibung');
  }
  assert.ok(lagen && lagen.count===g.attributes.position.count);
  const anzahl=new Map<number,number>();
  for(let i=0;i<lagen.count;i+=3) {
    const rolle=lagen.getZ(i);
    anzahl.set(rolle,(anzahl.get(rolle)??0)+1);
    assert.ok(new Vector3().fromBufferAttribute(g.attributes.normal,i).lengthSq()>.99);
    if(rolle===5 || rolle===6) {
      // Jeder Sektor hat eine Oberseite, ein Auflager und zwei Seitenflächen.
      if((anzahl.get(rolle)!-1)%4===1) for(let j=i;j<i+3;j++) {
        const {x,y,z}=new Vector3().fromBufferAttribute(g.attributes.position,j);
        const tiefe=spiel.boden.oberflaeche!(x,z)-y;
        const halb=(g.attributes.position.getY(i-3+[0,2,1][j-i])-y)*.5;
        assert.ok(tiefe>0 && halb<=.00901 && Math.abs(halb-tiefe)<.0001,'Schutt am Block halb eingesunken');
      }
    }
  }
  for(const rolle of [-1,0,1,2,3,4,5,6]) assert.ok(anzahl.has(rolle),'Schicht '+rolle);
  for(const o of block.oeffnungen.fenster) {
    const blick=new Raycaster(new Vector3(o.x+o.nx*.06,(o.unten+o.oben)/2,o.z+o.nz*.06),new Vector3(-o.nx,0,-o.nz),0,1.3);
    assert.equal(blick.intersectObject(wand).length,0,'Auch im Detail bleibt die Öffnung frei');
  }
  let dreiecke=rohbaukosten+(g.attributes.position.count-haut.position.length/3)/3;
  for(const netz of ansicht.gruppe.children.slice(1)) {
    assert.ok(netz instanceof InstancedMesh && netz.count>0);
    dreiecke+=netz.count*(netz.geometry.index?.count??netz.geometry.attributes.position.count)/3;
  }
  assert.ok(dreiecke<=53023,'Budget von Runde 8');
  console.log('1709 · Mittelfassung',dreiecke,'Dreiecke, Blattkarten / Büschel / rot / Sträucher',blaetter.length,bueschel,rot,wurzeln.size);
  const shader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
  wand.material.onBeforeCompile(shader,{} as WebGLRenderer);
  const feld=shader.uniforms.uLaub.value;
  assert.ok(feld instanceof Data3DTexture && shader.fragmentShader.includes('texture(uLaub,vLaub)'));
  const daten=feld.image.data as Uint8Array;
  assert.ok(daten.some(n=>n>127) && daten.some(n=>n===0),'Lokale Laubverdeckung');
  assert.ok(shader.fragmentShader.includes('uPutzBereit') && shader.vertexShader.includes('vNass=nass'));
  assert.equal(shader.uniforms.uPutzBereit.value,false);
  for(const [pfad,fertig] of abholen) if(pfad.includes('dorf-1684-') && !pfad.includes('roof_tiles')) fertig();
  assert.equal(shader.uniforms.uPutzBereit.value,false);
  for(const [pfad,fertig] of abholen) if(pfad.includes('/dorf11/')) fertig();
  assert.equal(shader.uniforms.uPutzBereit.value,true);
  assert.equal(shader.uniforms.uDachBereit.value,false);
  for(const [pfad,fertig] of abholen) if(pfad.includes('roof_tiles')) fertig();
  assert.equal(shader.uniforms.uDachBereit.value,true);
  assert.ok(shader.fragmentShader.includes('uWulst') && shader.fragmentShader.includes('uPfanne'));
  assert.ok(wand.material.normalScale.x>0);
  ansicht.freigeben();
} finally {
  ImageLoader.prototype.load=original;
}
const rankhaus=haus(1057), tuer=rankhaus.oeffnungen.tueren[0];
assert.ok(rankhaus.teile.some(t=>t.form==='blatt' && Math.abs((t.ort[0]-tuer.x)*tuer.nx+(t.ort[2]-tuer.z)*tuer.nz)<.3),
  'Bewuchs an der Türwand von ort-1');

// Der Spielpfad setzt den Schrott erst nach den massiven Straßenresten.
const {baueKollision}=await import('../src/spieler/kollision.js');
const {verteileSiedlungsreste,restHindernisse}=await import('../src/world/siedlungsreste.js');
const {propsWieSzene}=await import('../src/world/szenenprops.js');
const {baueTerrain}=await import('../src/world/terrain.js');
const props=propsWieSzene(spiel.welt,baueTerrain(spiel.welt),spiel.feld,undefined,undefined,[],feld);
const kollision=baueKollision(props,spiel.welt,spiel.feld.breiteMeter,spiel.feld.tiefeMeter);
const reste=verteileSiedlungsreste('oental',spiel.welt,spiel.feld,kollision);
const wrack=reste.find(o=>o.ausgeschlachtet && o.art==='wagen' && Math.hypot(o.x-680,o.z+678)<5);
assert.ok(wrack && wrack.schweller!==undefined && Math.abs(wrack.schweller-wrack.y)<.05);
assert.deepEqual(reste.filter(o=>o.kombi),[wrack],'Nur der Teileträger am Hof wird zum Kombi');
// Auch ein ausgeschlachteter Wagen ist Blech, durch das niemand läuft.
assert.ok(restHindernisse([wrack]).length>3,'Wrack ohne Kollision');
for(const u of [-1,0,1]) for(const v of [-2,0,2]) {
  const x:number=wrack.x+Math.cos(wrack.winkel)*u+Math.sin(wrack.winkel)*v;
  const z:number=wrack.z-Math.sin(wrack.winkel)*u+Math.cos(wrack.winkel)*v;
  assert.ok(!amWeg(x,z),'Fahrbahn und Bankett frei');
}

// Nur die drei Putzkörper im linken Hintergrund erhalten die lokale Abtönung.
for(const i of [88,1719,1655,1731]) {
  const geo=spiel.baueHaus(i)!;
  const {rolle,color}=geo.attributes;
  const putz=[];
  for(let j=0;j<rolle.count;j++) if(rolle.getX(j)===0) putz.push(color.getY(j));
  assert.ok(putz.length);
  const mittel=putz.reduce((a,b)=>a+b,0)/putz.length;
  assert.ok(i===1731 ? mittel>.39 : mittel<.37,'Putzton an '+i);
  geo.dispose();
}
// Material vor Beleuchtung und der Fensterraum im normalen Weltstart.
for(const i of [1057,1103,509,1871]) {
  const {geo}=haus(i);
  const {rolle,color,raumUv}=geo.attributes;
  assert.equal(raumUv.count,rolle.count);
  assert.ok(rolle.array.some(r=>Math.abs(r-4.05)<.001),'Türblatt '+i);
  for(let j=0;j<rolle.count;j++) {
    if(rolle.getX(j)!==0) continue;
    const r=color.getX(j),g=color.getY(j),b=color.getZ(j);
    assert.ok(b<=r*1.12 && r<=g*1.35 && b<=g*1.2,'Putz '+i);
  }
  geo.dispose();
}

// Hofkamera. Der gemeinsame Puffer läuft quer durch den Ort. Auch bei
// Drehung ohne Schritt darf keine Pfanne im Sichtkegel verloren gehen.
{
  const {pfannensatz}=await import('../src/scenes/Dorfpfannen.js');
  const {PerspectiveCamera,Frustum,Sphere}=await import('three');
  const {NEIGUNG_START}=await import('../src/spieler/blickneigung.js');
  const kamera=new PerspectiveCamera(55,1536/864,.2,1200);
  const brust=new Vector3(696.3,spiel.boden.oberflaeche!(696.3,-656.8)+1.5,-656.8);
  kamera.position.copy(brust).addScaledVector(new Vector3(0,Math.sin(NEIGUNG_START),Math.cos(NEIGUNG_START)),6);
  const gruppen:Dorfgruppe[]=[];
  for(const [i,g] of spiel.welt.gebaeude.entries()) {
    if(i===1684 || spiel.ersetzt.has(i) || !g.punkte.some(p=>{
      const [x,z]=spiel.nachWelt(p);
      return Math.hypot(x-kamera.position.x,z-kamera.position.z)<110;
    })) continue;
    spiel.baueHauskachel([i],undefined,{gruppen,amWeg,blockputz:true})?.dispose();
  }
  const d=(g:Dorfgruppe)=>Math.max(0,Math.hypot(g.x-kamera.position.x,g.z-kamera.position.z)-(g.radius??0));
  const auswahl=gruppen.filter(g=>!g.block && d(g)<=90).sort((a,b)=>d(a)-d(b)||a.x-b.x||a.z-b.z);
  const satz=pfannensatz(m=>m), n=satz.netz;
  satz.setze(auswahl,kamera.position,true);
  const vorher=n.count;
  assert.ok(vorher>1000 && !n.castShadow);
  const quelle=n.instanceMatrix.array.slice(0,16*vorher);
  const ton=n.instanceColor!.array.slice(0,3*vorher);
  const m=new Matrix4(),aktuell=new Matrix4(),sicht=new Frustum(),kugel=new Sphere();
  n.geometry.computeBoundingSphere();
  for(const winkel of [0,Math.PI,.5*Math.PI,-.5*Math.PI,0]) {
    kamera.lookAt(brust.clone().sub(kamera.position).applyAxisAngle(new Vector3(0,1,0),winkel).add(kamera.position));
    satz.sichte(kamera);
    sicht.setFromProjectionMatrix(m.multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse));
    if(!winkel) {
      console.log('Pfannenpuffer am Hof, vor und nach Sichtprüfung',vorher,n.count);
      assert.ok(n.count<vorher*.25);
    }
    let j=0;
    for(let i=0;i<vorher;i++) {
      m.fromArray(quelle,i*16);
      if(j<n.count && m.equals(aktuell.fromArray(n.instanceMatrix.array,16*j))) {
        for(let k=0;k<3;k++) assert.equal(n.instanceColor!.array[3*j+k],ton[3*i+k]);
        j++;
      } else {
        kugel.copy(n.geometry.boundingSphere!).applyMatrix4(m);
        assert.ok(!sicht.intersectsSphere(kugel) || kugel.distanceToPoint(kamera.position)>34,
          'Pfanne in Sichtweite übersprungen');
      }
    }
    assert.equal(j,n.count);
  }
  satz.setze(auswahl,kamera.position);
  satz.sichte(kamera);
  assert.equal(n.count,vorher);
  assert.deepEqual(n.instanceMatrix.array.slice(0,16*vorher),quelle);
  n.geometry.dispose(); n.material.dispose(); n.dispose();
}

// D1635. Zwei Sichtfelder und ein Kachelwechsel am Horizont. Nach einer
// Drehung muss der sichtbare Anfang des gemeinsamen Puffers erhalten bleiben.
{
  const {dorfsatz}=await import('../src/scenes/Dorfteile.js');
  const {PerspectiveCamera}=await import('three');
  const kamera=new PerspectiveCamera(55,1536/864,.2,1200);
  kamera.position.set(696.3,60,-656.8);
  const bauteile=(x:number,z:number):Dorfgruppe=>({x,z,teile:Array.from({length:16},(_,i)=>({
    ort:[x,60+i*.01,z], x:[.2,0,0],y:[0,.3,0],z:[0,0,.4],form:'quader',farbe:'#a07750',
  }))});
  const vorne=bauteile(696.3,-670),rechts=bauteile(708,-670),hinten=bauteile(696.3,-630);
  const q={stand:0,je:new Map<string,Dorfgruppe[]>([['hofbirke',[vorne,rechts,hinten]]])};
  const s=dorfsatz(m=>m);
  assert.equal(new Set(s.alle.slice(0,5).map(n=>n.material)).size,2,'Massiv und Blatt');
  const ohne=dorfsatz(m=>m,true);
  ohne.aktualisiere(q,kamera,0);
  assert.ok(ohne.alle.slice(0,5).every(n=>!n.visible && n.count===0));
  ohne.freigeben();
  const netz=s.alle.find(n=>n.geometry.type==='BoxGeometry')!;
  s.aktualisiere(q,kamera,0);
  const m=netz.instanceMatrix, farbe=netz.instanceColor!;
  assert.equal(netz.count,32,'Hinter der Kamera aussortieren');
  assert.ok(!netz.castShadow);
  const anfang=m.array.slice(0,32*16);
  const versionen=()=>s.alle.flatMap(n=>[n.instanceMatrix.version,n.instanceColor?.version]);
  const stand=versionen();
  q.je.set('fern',[bauteile(1200,-660)]);
  q.stand++;
  kamera.position.y+=.01;
  s.aktualisiere(q,kamera,.25);
  assert.deepEqual(versionen(),stand,'Ferne Kachel darf keinen Upload des Nahbestands auslösen');
  kamera.rotation.y=.6;
  s.aktualisiere(q,kamera,.26);
  assert.equal(netz.count,16,'Drehung auch innerhalb des 5-Hz-Takts');
  assert.deepEqual(versionen(),stand,'Nur kürzen benötigt keinen Upload');
  m.clearUpdateRanges(); farbe.clearUpdateRanges();
  kamera.rotation.y=0;
  s.aktualisiere(q,kamera,.27);
  assert.equal(netz.count,32);
  assert.deepEqual(m.array.slice(0,32*16),anfang);
  for(const p of [m,farbe]) assert.deepEqual(p.updateRanges,[{start:16*p.itemSize,count:16*p.itemSize}]);
  kamera.rotation.y=Math.PI;
  s.aktualisiere(q,kamera,.28);
  assert.equal(netz.count,16);
  assert.equal(m.array[14],hinten.z);
  assert.equal(m.updateRanges[0].start,0,'Offene Uploads berücksichtigen');
  q.je.set('hofbirke',[vorne,rechts]);
  q.stand++;
  s.aktualisiere(q,kamera,.5);
  assert.equal(netz.visible,false,'Geänderte Nahkachel übernehmen');
  q.je.set('nah',[vorne,rechts,hinten]);
  q.je.delete('hofbirke');
  q.stand++;
  s.aktualisiere(q,kamera,.75);
  assert.equal(netz.count,48,'Außerhalb des Hofs vollständigen Bestand wiederherstellen');
  s.freigeben();
}
