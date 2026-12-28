/** D1700. Eingereichte Hausdreiecke im Farbdurchgang, ohne Browser.
 * Ausschnitt um ort-2, freie Standardkamera ohne Ausweichbewegung. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import dorf from '../content/dorfheute.json';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';
import type { Kachelsammlung } from '../src/world/kachelgruppen.js';

function zaehler() { return {dreiecke:0,aufrufe:0}; }
function zaehle(summe:ReturnType<typeof zaehler>,g:T.BufferGeometry,instanzen=1) {
  const ecken=Math.min(g.drawRange.count,(g.index??g.attributes.position).count-g.drawRange.start);
  assert.equal(ecken%3,0);
  if(ecken && instanzen) { summe.dreiecke+=ecken/3*instanzen; summe.aufrufe++; }
}
async function probe(an:boolean) {
  const spiel=await ladeSpielwelt('oental','absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0'+(an?'&dorftempo=1':''));
  const {DORF_STUFEN,dorfversuch}=await import('../src/world/dorfheute.js');
  const {trenneFeinteile}=await import('../src/world/hausindex.js');
  const {sammleKachel,aktualisiereKachelpuffer,geometrienAusKachelpuffern,FEINTEILE,nutzeKachelbereiche}=
    await import('../src/world/kachelgruppen.js');
  const {dorfsatz}=await import('../src/scenes/Dorfteile.js');
  const {schnitte}=await import('../src/scenes/Dorfputz.js');
  const {NEIGUNG_START:n}=await import('../src/spieler/blickneigung.js');
  const {GROESSE}=await import('../src/world/terrain.js');
  const {hausTest}=await import('../src/world/props.js');
  const {baueStrassenwuchsfeld}=await import('../src/world/strassenwuchs.js');
  const {NEUAUFBAU_AB}=await import('../src/scenes/sichtweiten.js');
  const feld=baueStrassenwuchsfeld(spiel.welt,spiel.region.strassenkulisse,spiel.bewohnt);
  const haus=hausTest(spiel.welt,spiel.boden);
  const amWeg=(x:number,z:number)=>haus(x,z) || (feld.probe(x,z,true)?.rand??Infinity)<.75;
  assert.equal(DORF_STUFEN,an);
  const gruppen=['sicht','stufen','tiefe','schatten','graslast','laub','pfannen','puffer','nachlauf','efeu','putzmuster'] as const;
  const alle='dorftempo=1&dorfefeu=1&dorfputz=1';
  for(const name of gruppen) {
    assert.equal(dorfversuch(name,new URLSearchParams()),false);
    assert.equal(dorfversuch(name,new URLSearchParams(alle+'&dorfheute=0')),false);
    for(const aus of gruppen)
      assert.equal(dorfversuch(name,new URLSearchParams(alle+'&dorfmess='+aus)),name!==aus);
  }

  const x=1346.55,z=420.43,w=-65.6*Math.PI/180;
  const brust=new T.Vector3(x,spiel.boden.oberflaeche!(x,z)+GROESSE.kameraBlickHoehe,z);
  const kamera=new T.PerspectiveCamera(55,1536/864,.2,12000);
  kamera.position.copy(brust).addScaledVector(new T.Vector3(Math.sin(w)*Math.cos(n),Math.sin(n),
    Math.cos(w)*Math.cos(n)),GROESSE.kameraAbstand);
  kamera.lookAt(brust);
  kamera.updateMatrixWorld();
  const sicht=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse));
  const quelle={stand:1,je:new Map<string,Dorfgruppe[]>()}, sammlung:Kachelsammlung=new Map();
  const satz=spiel.baender(), bis=dorf.tempo.feinteileM[1];
  let werfer=0,gesamt=0,haeuser=0;
  const ort=new Set<number>();
  for(const k of spiel.kacheln()) {
    // Gleicher Ausschnitt in beiden Läufen. Alle Quellkacheln bis 180 m
    // zum Rand, also innerhalb der bisherigen 220 m für die Feinteile.
    if(Math.hypot(k.mitte[0]-x,k.mitte[1]-z)-k.radius>180) continue;
    const id=k.ix+':'+k.iz, indizes=satz.gebaeude.get(id)?.filter(i=>!spiel.ersetzt.has(i));
    if(!indizes?.length) continue;
    const teile:Dorfgruppe[]=[];
    const roh=spiel.baueHauskachel(indizes,undefined,{gruppen:teile,amWeg,blockputz:true});
    if(!roh) continue;
    for(const i of indizes) ort.add(i);
    quelle.je.set(id,teile);
    haeuser+=indizes.length;
    const {koerper,fein}=trenneFeinteile(roh);
    gesamt+=roh.attributes.position.count/3;
    werfer+=koerper.attributes.position.count/3;
    sammleKachel(sammlung,k,koerper,'haus',4);
    if(fein) {
      fein.computeBoundingBox();
      if(!an || fein.boundingBox!.distanceToPoint(brust)<=bis+2*NEUAUFBAU_AB+12) sammleKachel(sammlung,k,fein,FEINTEILE,2);
    }
  }
  assert.ok(ort.has(506) && ort.has(508));
  const puffer=aktualisiereKachelpuffer(new Map(),sammlung,an);
  const huelle=zaehler(),details=zaehler(),zubehoer=zaehler(),dach=zaehler();
  const material=new T.MeshStandardMaterial();
  for(const g of geometrienAusKachelpuffern(puffer)) {
    const netz=new T.Mesh(g,material);
    if(!sicht.intersectsObject(netz)) continue;
    if(an) nutzeKachelbereiche(netz,g.userData.ohneSchatten ? bis : Infinity);
    netz.onBeforeRender(null!,null!,kamera,g,material,null!);
    zaehle(g.userData.ohneSchatten ? details : huelle,g);
    netz.onAfterRender(null!,null!,kamera,g,material,null!);
    assert.equal(g.drawRange.count,Infinity);
  }
  // Die Kamera steht an der nächsten Kante einer 40 m tiefen
  // Einzelkachel. Ihr Mittelpunkt wäre hier das falsche Maß.
  if(an) {
    const k=spiel.kacheln()[0], quelle=new T.BoxGeometry(1,1,40);
    quelle.computeBoundingBox();
    const stufe:Kachelsammlung=new Map();
    sammleKachel(stufe,k,quelle,FEINTEILE,2);
    const [g]=geometrienAusKachelpuffern(aktualisiereKachelpuffer(new Map(),stufe,true));
    const netz=new T.Mesh(g,material), blick=new T.PerspectiveCamera(55,1,.2,200);
    nutzeKachelbereiche(netz,bis);
    for(const d of [5,bis-.01,bis+.01,bis-.01,5]) {
      blick.position.z=20+d;
      blick.updateMatrixWorld();
      netz.onBeforeRender(null!,null!,blick,g,material,null!);
      assert.equal(g.drawRange.count,d<=bis ? Infinity : 0);
      netz.onAfterRender(null!,null!,blick,g,material,null!);
      assert.equal(g.drawRange.count,Infinity);
    }
    g.dispose();
    quelle.dispose();
  }
  const s=dorfsatz(m=>m);
  s.aktualisiere(quelle,kamera,0);
  for(const netz of s.alle) if(netz.visible && sicht.intersectsObject(netz))
    zaehle(netz===s.alle.at(-1) ? dach : zubehoer,netz.geometry,netz.count);
  // Ein Schwenk ohne Schritt muss wieder den identischen Bestand liefern.
  const bestand=()=>s.alle.map(n=>n.instanceMatrix.array.slice(0,n.count*16));
  const vorher=bestand();
  kamera.rotateY(Math.PI);
  s.aktualisiere(quelle,kamera,.02);
  kamera.lookAt(brust);
  s.aktualisiere(quelle,kamera,.04);
  assert.deepEqual(bestand(),vorher);
  material.userData.kalkNah={value:0};
  const putz=schnitte(material);
  putz.aktualisiere(quelle,kamera);
  const stellen=putz.netz.geometry.attributes.position as T.BufferAttribute;
  assert.ok(stellen.version>0);
  const stand=stellen.version;
  quelle.stand++;
  putz.aktualisiere(quelle,kamera);
  if(an) assert.equal(stellen.version,stand,'Kein erneuter Upload unveränderter Schnitte');
  putz.freigeben();
  s.freigeben();
  material.dispose();
  const summe=zaehler();
  for(const teil of [huelle,details,zubehoer,dach]) {
    summe.dreiecke+=teil.dreiecke;
    summe.aufrufe+=teil.aufrufe;
  }
  return {haeuser,gesamt,werfer,huelle,details,zubehoer,dach,summe};
}

if(process.argv[2]) console.log(JSON.stringify(await probe(process.argv[2]==='an')));
else {
  const lauf=(schalter:string):Awaited<ReturnType<typeof probe>>=>JSON.parse(execFileSync(process.execPath,
    ['--import','tsx',fileURLToPath(import.meta.url),schalter],{encoding:'utf8'}).trim().split('\n').at(-1)!);
  const alt=lauf('aus'),neu=lauf('an');
  console.log('Hauskacheln um 506/508, Instanzen und Pfannen ohne Garten, Gelände oder Schattenpass',alt,neu);
  assert.equal(neu.gesamt,alt.gesamt,'Vollständiger Nahbestand');
  assert.equal(neu.haeuser,alt.haeuser);
  assert.ok(neu.werfer<alt.werfer && neu.details.aufrufe<alt.details.aufrufe);
  assert.ok(neu.dach.dreiecke<alt.dach.dreiecke && neu.zubehoer.dreiecke<=alt.zubehoer.dreiecke);
  assert.ok(neu.summe.dreiecke<alt.summe.dreiecke && neu.summe.aufrufe<alt.summe.aufrufe);
}
