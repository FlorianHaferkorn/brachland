/** D1724 · Statische Karten- und Modellprüfung ohne Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Mesh, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import daten from '../content/wildwuchs.json';
import { Wildboden, Wildwuchsplan } from '../src/data/schema.js';
import { altgras, ortsbaum, ortshorst } from '../src/world/ortsgehoelz.js';
import { wildlader, duerrstaender } from '../src/scenes/wildlader.js';
import { baumdatei, istBaum } from '../src/world/wildmodell.js';
import type { Efeuwand } from '../src/world/wildefeu.js';
import type { Wildpflanze } from '../src/world/wildwuchs.js';
import { heckenform } from '../src/scenes/Heckenform.js';
import { wildbasis } from './wildprobe.js';

const plan=Wildwuchsplan.parse(daten).ort4;
const probe=await wildbasis('oental','wildwuchs=1');
const {WILDWUCHS_AN,wildwuchsAn,fertigstellen}=await import('../src/world/wildwuchs.js');
const {wildwuchsKosten,stufen,dreieckeJeNetz,wildsicht}=await import('../src/world/wildsicht.js');
const {scanmatrix,baumgruppe}=await import('../src/scenes/Wildwuchs.js');
const {landschaftsStrauchGeometrie}=await import('../src/world/hofstrauch.js');
const {STRAUCH_BEGINN,strauchHoehe}=await import('../src/world/straucharten.js');

test('Nur der eigene Schalter wählt den Wildwuchs und lädt dabei den Bestand',()=>{
  assert(WILDWUCHS_AN);
  for(const adr of ['','wildwuchs4=1','wildwuchs=0','wildwuchs=true'])
    assert(!wildwuchsAn(new URLSearchParams(adr)));
  assert(wildwuchsAn(new URLSearchParams('wildwuchs=1')));
  assert(!wildwuchsAn(new URLSearchParams('')));
});

test('Vollständiger Horst, genormte Bestandsform und Wurzeln auf dem Hang',()=>{
  const boden=(x:number,z:number)=>.12*x-.04*z;
  const horst=(saat=778)=>{
    const gruppe:Wildpflanze[]=[];
    fertigstellen(ortshorst(2,-4,saat,plan,()=>true,boden,gruppe));
    return gruppe;
  };
  const gruppe=[...horst(),...horst(779),...horst(780),...horst(781)];
  assert.deepEqual(gruppe,[...horst(),...horst(779),...horst(780),...horst(781)]);
  assert.deepEqual(new Set(gruppe.map(p=>p.art)),new Set(['hasel','brombeere','holunder','nessel']));
  for(const p of gruppe) {
    const [min,max]=p.form==='nessel'?daten.dickicht.nesselM:p.form==='brombeere'?plan.brombeereM:p.form==='hasel'?plan.haselM:plan.holunderM;
    assert(p.hoehe>=min && p.hoehe<=max);
    assert.equal(p.y,boden(p.x,p.z));
    assert(Math.hypot(p.x-2,p.z+4)<=plan.horstM[1]+plan.heckenschrittM);
  }
  const hasel=gruppe.find(p=>p.form==='hasel')!, variante=STRAUCH_BEGINN+1;
  assert.equal(strauchHoehe(variante),plan.haselVorlageM);
  const m=scanmatrix(new Object3D(),hasel);
  for(const stufe of stufen) {
    const g=landschaftsStrauchGeometrie(variante,stufe);
    assert.equal(g.index!.count/3,dreieckeJeNetz('hasel',stufe));
    const a=g.attributes.position;
    let hoch=0, tief=Infinity;
    for(let i=0;i<a.count;i++) {
      const p=new Vector3().fromBufferAttribute(a,i).applyMatrix4(m);
      assert(Math.hypot(p.x-hasel.x,p.z-hasel.z)<=hasel.radius);
      hoch=Math.max(hoch,p.y); tief=Math.min(tief,p.y);
    }
    assert(Math.abs(tief-hasel.y)<1e-6 && Math.abs(hoch-hasel.y-hasel.hoehe)<1e-6);
  }
});

test('Beide Heckenformen haben räumliche Triebe, Blätter an jedem Stock und Bodenkontakt',()=>{
  for(const form of ['brombeere','holunder'] as const) {
    const g=heckenform(form), {position,blatt,aWind}=g.attributes;
    assert.equal(g,heckenform(form));
    assert.equal(g.index!.count/3,dreieckeJeNetz(form,'mittel'));
    let basis=0,laub=0;
    const schichten=new Set<number>();
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
      assert(Math.hypot(x,z)<=plan[form==='brombeere'?'brombeereRadius':'holunderRadius']);
      assert(y>=0 && y<=1.000001);
      if(!y) { basis++; assert.equal(aWind.getX(i),0); }
      if(blatt.getX(i)) { laub++; schichten.add(Math.floor(y*4)); }
    }
    assert(basis>=12 && laub>=4*40 && schichten.size>=4);
    assert(Math.abs(g.boundingBox!.max.y-1)<1e-6);
  }
  const wiese=Array.from({length:50},(_,x)=>altgras(x,0,1));
  assert(Math.min(...wiese)>=plan.wieseM[0] && Math.max(...wiese)<=plan.wieseM[1]);
  assert(Math.max(...wiese)-Math.min(...wiese)>.12);
  assert.equal(altgras(1,2,0),0);
  assert.equal(altgras(1,2,.25),altgras(1,2,1)/2);
});

test('Dasselbe Laub in der Fernstufe, die eingesparten Rutenflanken bezahlen das Lagergras',async()=>{
  const nah=heckenform('brombeere'), fern=heckenform('brombeere',true);
  assert.equal(fern.index!.count/3,dreieckeJeNetz('brombeere','fern'));
  assert.deepEqual(fern.attributes,nah.attributes);
  const laub=(netz:typeof nah)=>Array.from(netz.index!.array).filter(i=>netz.attributes.blatt.getX(i));
  assert.deepEqual(laub(fern),laub(nah));
  const {wiesennetz}=await import('../src/world/bergwiesenbau.js');
  const gras=wiesennetz('altgras',daten.saat,true,plan);
  const {position, color}=gras.attributes;
  assert.equal(gras.index!.count/3,dreieckeJeNetz('altgras','mittel'));
  const punkt=(i:number)=>new Vector3().fromBufferAttribute(position,i);
  let stroh=0,lager=0;
  for(let i=0;i<position.count;i+=8) {
    assert.equal(punkt(i).length(),0);
    const d=punkt(i+2).length();
    assert(d*3>=plan.wieseM[0]-1e-6 && d*3<=plan.wieseM[1]+1e-6);
    for(let k=i+2;k<=i+6;k+=2) {
      assert(Math.abs(punkt(k).distanceTo(punkt(k-2))-d)<1e-6);
      assert(punkt(k).y>0 && punkt(k).length()<=plan.altgrasRadiusM);
    }
    if(color.getX(i+6)>color.getY(i+6)) stroh++;
    if(punkt(i+6).y<punkt(i+4).y) lager++;
  }
  assert.equal(stroh,Math.round(position.count/8*plan.stroh));
  assert.equal(lager,Math.round(position.count/8*plan.lager));
  gras.computeBoundingBox();
  assert(Math.abs(gras.boundingBox!.max.y-plan.wieseM[1])<1e-6);
  gras.dispose();
});

test('Holzmaske und Drehachse im geladenen Netz, Hüllkreis bis Kopfhöhe',async()=>{
  const lader=new GLTFLoader();
  wildlader(lader);
  const datei=baumdatei('duerr','fern').datei;
  const {scene}=await lader.parseAsync(new Uint8Array(readFileSync('public/props/'+datei+'.glb')).buffer,'');
  scene.updateMatrixWorld(true);
  const m=scene.children[0];
  assert(m instanceof Mesh);
  const quelle=m.geometry.clone().applyMatrix4(m.matrixWorld);
  const holz=duerrstaender(quelle);
  assert(holz.index!.count<quelle.index.count);
  assert.equal(holz.index!.count/3,dreieckeJeNetz('duerr','fern'));
  for(const i of holz.index!.array) assert(holz.attributes.color.getW(i)<.5);
  for(let i=1;i<=128;i++) {
    const b=ortsbaum(plan,i,16);
    const p={...b,x:1,y:3,z:-2};
    for(const stufe of stufen) {
      const instanz=baumgruppe({form:p.form,stufe,schatten:false,pflanzen:[p]}).instanzen[0];
      const objekt=new Object3D();
      objekt.rotation.set(0,instanz.drehung,instanz.bodenwinkel![0],'YXZ');
      const spitze=new Vector3(0,plan.kopfM/Math.cos(b.neigung),0).applyEuler(objekt.rotation);
      const r=baumdatei(p.form,stufe).bhd!*b.faktor/2;
      assert(Math.abs(spitze.y-plan.kopfM)<1e-9);
      assert(Math.abs(Math.hypot(spitze.x,spitze.z)+r/Math.cos(b.neigung)-b.radius)<1e-9);
    }
  }
});

test('An der Zufahrt wurzeln Hecken nur im Bankett oder im Aufbruch',async()=>{
  const {baueWildwechsel}=await import('../src/world/wildwechsel.js');
  const {pflanzeWildwuchs}=await import('../src/world/wildwuchs.js');
  const frei=baueWildwechsel({
    bbox:[-.001,-.001,.001,.001],gebaeude:[],
    wege:[{art:'service',breite:6,punkte:[[0,-.0005],[0,.0005]]}],
  },{orte:[],funde:[],vorkommen:[],reviere:[],kampf:[]});
  const feld={breiteMeter:120,tiefeMeter:120,biom:()=>'siedlung' as const,hoehe:()=>0,nass:()=>0,wasserTiefe:()=>0};
  const hecke=(aufbruch:boolean)=>pflanzeWildwuchs({
    feld,frei,bewohnt:[],boden:()=>0,seehoehe:y=>y,strasse:(_,z)=>Math.abs(z)-3,
    schutz:()=>false,altradius:()=>0,einfahrt:()=>aufbruch,
  },[]).pflanzen.filter(p=>p.form==='brombeere' && Math.abs(p.x)<50);
  const zu=hecke(false), offen=hecke(true);
  assert(zu.length && zu.every(p=>Math.abs(p.z)>=3));
  assert(offen.some(p=>Math.abs(p.z)<3));
  for(const p of offen) assert(Math.abs(p.z)-p.radius>daten.freiraum.hauptwegM/2);
});

test('Standortkarte der Siedlung, Durchgänge, Arten und vollständige Kosten mit Reserve',async()=>{
  const karte=Wildboden.parse(JSON.parse(readFileSync('content/wildboden-oental.json','utf8')));
  const start=probe.start(karte);
  const nah=fertigstellen(start.erweitere(1330,-215,132,80));
  const fern=fertigstellen(start.erweitere(1330,-215,234,120));
  const pflanzen=nah.pflanzen.concat(fern.pflanzen);
  const hier=wildsicht(pflanzen,start.saum)(1330,-215);
  const bestand=wildsicht(pflanzen)(1330,-215);
  assert(hier.mitSaum && !bestand.mitSaum);
  assert.deepEqual(hier.gruppen,bestand.gruppen,'Der Saum darf keine Stufe oder Instanz verdrängen');
  assert.equal(hier.aufrufe,bestand.aufrufe+1);
  const ort=hier.gruppen.flatMap(g=>g.pflanzen).filter(p=>Math.hypot(p.x-1330,p.z+215)<35);
  const {kronenlicht}=await import('../src/world/streukarten.js');
  const hecken=ort.filter(p=>p.form==='brombeere');
  const horste=ort.filter(p=>p.form==='altgras');
  const {hoeheAufFlaeche}=await import('../src/world/lod.js');
  assert(horste.length>50);
  for(const p of horste) {
    assert(start.hauswiese(p.x,p.z) && !start.frei.amSockelGesperrt(p.x,p.z,p.radius));
    assert(kronenlicht(start.raster,p.x,p.z)>=plan.altgrasLicht);
    assert.equal(p.y,hoeheAufFlaeche(probe.feld,p.x,p.z));
    assert(p.hoehe>=.5 && p.hoehe<=plan.wieseM[1]);
  }
  assert(horste.some(p=>ort.some(q=>q.art==='nessel' && Math.hypot(p.x-q.x,p.z-q.z)<1.2)));
  const dicht=hecken.filter(p=>hecken.some(q=>q!==p && Math.hypot(p.x-q.x,p.z-q.z)<p.radius+q.radius));
  console.log('Brombeere, mit Nachbar, Ruten, Farn, Sockel',hecken.length,dicht.length,
    ort.filter(p=>p.form==='strauch1'||p.form==='strauch4').length,ort.filter(p=>p.art==='farn').length,
    ort.filter(p=>p.art==='nessel' && start.frei.gesperrt(p.x,p.z)).length);
  assert(ort.filter(p=>p.form==='strauch1'||p.form==='strauch4').length<hecken.length*.05);
  assert(hecken.length>10 && dicht.length>.7*hecken.length);
  assert(ort.some(p=>p.art==='farn' && kronenlicht(start.raster,p.x,p.z)<plan.farnLicht));
  assert(ort.some(p=>p.art==='nessel' && start.frei.gesperrt(p.x,p.z)));
  assert(ort.some(p=>p.form==='holunder' && start.frei.durchblick(p.x,p.z,p.radius)));
  // Senkrechte Projektion der Pflanzorte auf echte Öffnungen im Erdgeschoss.
  // Nur Lage und Höhe, keine Aussage über den Deckungsgrad der Blattpixel.
  const {setzeEfeuSammler}=await import('../src/world/efeukarten.js');
  const waende:Efeuwand[]=[];
  const haeuser=probe.spiel.welt.gebaeude.flatMap((g,i)=>{
    const [x,z]=probe.spiel.nachWelt(g.punkte[0]);
    return Math.hypot(x-1330,z+215)<42?[i]:[];
  });
  setzeEfeuSammler(null,waende);
  try { probe.spiel.baueHauskachel(haeuser,undefined,{gruppen:[]})?.dispose(); }
  finally { setzeEfeuSammler(null); }
  const schichten=new Set<string|number>(start.saum.map(p=>p.form));
  for(const form of ['strauch1','strauch4','nessel','farn',...daten.haussaum.horste.keys()]) assert(schichten.has(form),String(form));
  const sockel=start.saum.filter(p=>start.frei.gesperrt(p.x,p.z,p.radius));
  assert(sockel.some(p=>typeof p.form==='number') && sockel.some(p=>p.form==='farn') && sockel.some(p=>p.form==='nessel'));
  const tier=start.ziele.vorkommen.find(([x,z])=>Math.hypot(x-1329.06,z+242.93)<.01);
  assert(tier && waende.length);
  // Von der Zufahrt aus sichtbare Wände. D1727: Nur am Haus der Hausspur
  // bleibt der alte Kampfkreis, dort darf kein neuer Bewuchs stehen.
  const fronten=waende.filter(w=>w.start[0]<1340 && w.start[1]<-230 && w.normal[0]<-.8 && w.laenge>4);
  assert.equal(fronten.length,4);
  const spurhaus=probe.spiel.nachWelt(daten.hausspur.punkt as [number,number]);
  const spurwand=waende.filter(w=>{
    const [nx,nz]=w.normal,x=w.start[0]-nz*w.laenge/2,z=w.start[1]+nx*w.laenge/2;
    return Math.hypot(x-spurhaus[0],z-spurhaus[1])<7;
  });
  assert(spurwand.length>=2);
  for(const w of spurwand) for(let u=0;u<=w.laenge;u+=.5) for(const q of [.3,2,5]) {
    const [nx,nz]=w.normal,x=w.start[0]-nz*u+nx*q,z=w.start[1]+nx*u+nz*q;
    if(Math.hypot(x-tier[0],z-tier[1])<daten.freiraum.kampfM) assert(start.frei.amSockelGesperrt(x,z,0));
  }
  for(const p of start.saum) {
    assert.equal(p.y,hoeheAufFlaeche(probe.feld,p.x,p.z));
    assert(!start.frei.amSockelGesperrt(p.x,p.z,p.radius));
    if(p.form==='strauch1'||p.form==='strauch4') assert(!start.frei.gesperrt(p.x,p.z,p.radius));
    assert(!start.frei.wechsel(p.x,p.z,p.radius) && !start.frei.hauptweg(p.x,p.z,p.radius));
    assert(Math.hypot(p.x-tier[0],p.z-tier[1])>daten.freiraum.lagerM+p.radius);
    for(const [x,z] of probe.spiel.bewohnt) assert(Math.hypot(p.x-x,p.z-z)>=daten.pflegeM+p.radius);
    const h=typeof p.form==='number'?Number(daten.haussaum.horste[p.form][1]):daten.scan[p.form][0];
    for(const w of waende) {
      const [nx,nz]=w.normal,dx=p.x-w.start[0],dz=p.z-w.start[1];
      const lot=dx*nx+dz*nz,u=dz*nx-dx*nz;
      if(lot<=0 || lot>plan.wandM[1]+p.radius) continue;
      for(const o of w.oeffnungen) assert(u+p.radius<=o.u0 || u-p.radius>=o.u1 ||
        p.y+h<=o.y0 || p.y>=o.y1,'Neue Pflanze vor Tür oder Fenster '+JSON.stringify(p));
    }
  }
  console.log('Haussaum gesamt, Sockel, Zusatzdreiecke',start.saum.length,sockel.length,hier.dreiecke-bestand.dreiecke);
  const vorBau=new Set<string>();
  for(const w of waende) for(const o of w.oeffnungen) {
    const [nx,nz]=w.normal;
    for(const p of ort) {
      if(p.form!=='holunder' && p.form!=='hasel' && p.form!=='brombeere' && p.art!=='nessel') continue;
      const dx=p.x-w.start[0],dz=p.z-w.start[1],lot=dx*nx+dz*nz,u=dz*nx-dx*nz;
      if(u<o.u0 || u>o.u1 || lot<=0 || lot>plan.wandM[1] || p.y+p.hoehe<=o.y0+.15) continue;
      if(o.y0-p.y<1.6 && o.y1>p.y) vorBau.add(o.y1-o.y0>1.9?'Türe':'Fenster');
    }
  }
  assert.deepEqual(vorBau,new Set(['Türe','Fenster']));
  assert(ort.some(p=>istBaum(p.form) && p.form.startsWith('jung')));
  for(const art of ['hasel','brombeere','holunder','nessel','duerr','totholz'])
    assert(ort.some(p=>p.art===art),art);
  assert(new Set(ort.filter(p=>istBaum(p.form)).map(p=>p.form)).size>=3);
  assert(ort.some(p=>istBaum(p.form) && p.neigung!==0));
  for(const p of ort) {
    assert(!start.frei.amSockelGesperrt(p.x,p.z,p.radius));
    if(istBaum(p.form)) assert(!start.frei.gesperrt(p.x,p.z,p.radius));
    if(p.form==='hasel') {
      assert(start.raster.dickicht?.(p.x,p.z));
      assert(ort.some(q=>q.form==='brombeere' && Math.hypot(p.x-q.x,p.z-q.z)<1.8));
    }
  }
  for(const [x,z] of [[1330,-215],[688,-680],[1346.55,420.43],[1486,-702]]) {
    const lauf=x===1330?start:probe.start(karte);
    const alle=x===1330?pflanzen:fertigstellen(lauf.erweitere(x,z,234,120)).pflanzen;
    const kosten=wildwuchsKosten(alle,x,z,lauf.saum);
    assert.equal(kosten.mitSaum,x===1330);
    const gruppen=wildsicht(alle,lauf.saum)(x,z).gruppen;
    const erspart=gruppen.filter(g=>g.form==='brombeere' && g.stufe==='fern').reduce((s,g)=>s+g.pflanzen.length,0)
      *(dreieckeJeNetz('brombeere','mittel')-dreieckeJeNetz('brombeere','fern'));
    const zahl=gruppen.find(g=>g.form==='altgras')?.pflanzen.length??0;
    assert(erspart>=zahl*dreieckeJeNetz('altgras','mittel'));
    assert(kosten.mitReserve.dreiecke<=(x===1330?846049:898831),'Vergleich Runde 5, D1724');
    console.log(x,kosten);
    assert.equal(kosten.ausgelassen,0);
    assert(kosten.mitReserve.dreiecke<=900000 && kosten.mitReserve.aufrufe<=45);
  }
});
