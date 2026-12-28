import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import plan from '../content/wildwuchs.json';
import { Wildboden, Wildwuchsplan } from '../src/data/schema.js';
import type { Wildgrund } from '../src/world/wildwuchs.js';
import { wildprobe } from './wildprobe.js';
import { pruefeWege } from './wildwechsel.test.js';

test('D1722–1724 · Spielkarte, Pflanzenfüße, Licht, freie Wege und Rechenbudget',async()=>{
  const id=process.argv[2]??'oental';
  const probe=await wildprobe(id);
  const { wild,staemme,freiraum,feld,spiel }=probe;
  const { WILDWUCHS_AN,wildwuchsAn,graslicht,restlicht,pflegemass,dachkrone,pflanzeWildwuchs,wildboden,bereiteWildwuchs,fertigstellen }=await import('../src/world/wildwuchs.js');
  const { wildwuchsKosten,wildwuchsBudget }=await import('../src/scenes/Wildwuchs.js');
  const { kronenlicht }=await import('../src/world/streukarten.js');
  const { baueKollision,SPIELER_RADIUS }=await import('../src/spieler/kollision.js');
  const { hoeheAufFlaeche }=await import('../src/world/lod.js');
  assert(WILDWUCHS_AN);
  const { baueWildwechsel }=await import('../src/world/wildwechsel.js');
  const grund:Wildgrund={
    feld:{breiteMeter:120,tiefeMeter:120,biom:()=>'siedlung',hoehe:()=>0,nass:()=>0,wasserTiefe:()=>0},
    frei:baueWildwechsel({bbox:[-.001,-.001,.001,.001],gebaeude:[],wege:[]},
      {orte:[],funde:[],vorkommen:[],reviere:[],kampf:[]}),
    bewohnt:[],boden:()=>0,seehoehe:y=>y,strasse:()=>Infinity,schutz:()=>false,altradius:()=>0,
  };
  const karte=Wildboden.parse(JSON.parse(readFileSync('content/wildboden-'+id+'.json','utf8')));
  assert.deepEqual(wildboden(wild),karte,'Standortkarte veraltet, tools/wildboden.ts ausführen');
  const saat=pflanzeWildwuchs(grund,[]);
  const vorlauf=bereiteWildwuchs(grund,[],wildboden(saat));
  assert.deepEqual(fertigstellen(vorlauf.sae(0,0,96)).pflanzen,saat.pflanzen);
  assert.equal(fertigstellen(vorlauf.sae(8,0,96)).pflanzen.length,0);
  assert(saat.staemme.length>0);
  assert.deepEqual(saat.pflanzen,pflanzeWildwuchs(grund,[]).pflanzen);
  for(const parameter of ['', 'wildwuchs=0','wildwuchs=true']) assert(!wildwuchsAn(new URLSearchParams(parameter)));
  Wildwuchsplan.parse(plan);
  assert(!Wildwuchsplan.safeParse({...plan, waldM:100}).success);
  assert(!Wildwuchsplan.safeParse({...plan, freiraum:{...plan.freiraum,hauptwegM:2.4}}).success);
  assert.equal(pflegemass(100).rand,0);
  assert.equal(pflegemass(125).rand,.5);
  assert.equal(pflegemass(150).zone,1);
  assert.equal(pflegemass(400).zone,2);
  assert.equal(dachkrone(8,390,.5),0);
  assert.equal(dachkrone(0,480,.5),0);
  assert.equal(dachkrone(8,480,.5)+8,14);
  const k={x:0,z:0,krone:4};
  assert(Math.abs(restlicht([k,k],0,0)-plan.durchlass**2)<1e-12);
  assert.equal(graslicht(restlicht([k],0,0)),0);
  assert.equal(graslicht(restlicht([k],5,0)),1);
  assert.equal(graslicht(.099),0);
  const summe=(a:number[])=>a.reduce((s,n)=>s+n,0);
  const gesamt=summe(Object.values(wild.flaeche).map(summe));
  assert(Math.abs(summe(wild.flaeche.lichtung)/gesamt-plan.lichtung)<=plan.rasterM**2/gesamt);
  if(id==='oental') for(const z of Object.values(wild.flaeche)) assert(z.every(n=>n>0));
  for(const [x,z,r] of staemme) assert(!freiraum.gesperrt(x,z,r),'Stamm im Freiraum');
  const kollision=baueKollision([],undefined,0,0,[]);
  kollision.ergaenze(wild.staemme);
  const [x0,z0,radius]=wild.staemme[0];
  const [x1,z1]=kollision.schiebeRaus(x0+radius/2,z0);
  assert(Math.abs(Math.hypot(x1-x0,z1-z0)-SPIELER_RADIUS-radius)<1e-6);
  const arten=new Set<string>();
  let riesen=0;
  for(const p of wild.pflanzen) {
    arten.add(p.art);
    assert(p.faktor>=.8 && p.faktor<=1.25);
    if(p.form==='nessel') assert(p.hoehe>=.8 && p.hoehe<=1.5);
    if(p.form==='brombeere') assert(p.hoehe>=.8 && p.hoehe<=1.5);
    else if(p.form==='hasel'||p.form==='holunder') assert(p.hoehe>=2 && p.hoehe<=4);
    else if(p.art==='brombeere'||p.art==='holunder') assert(p.hoehe>=1 && p.hoehe<=3);
    if(p.form==='strauch1'||p.form==='strauch4'||p.form==='tanne') {
      assert(!freiraum.gesperrt(p.x,p.z,p.radius));
      assert(wild.raster.dickicht?.(p.x,p.z));
    }
    if(p.art==='gras'||p.art==='schilf'||p.art==='goldrute')
      assert(kronenlicht(wild.raster,p.x,p.z)>=plan.lichtgrenze);
    assert.equal(p.y,hoeheAufFlaeche(feld,p.x,p.z));
    assert(feld.wasserTiefe(p.x,p.z)<=plan.wasserM);
    if(p.art==='totholz'||p.art==='wurf') {
      const l=p.hoehe*Math.cos(p.neigung);
      const ende=hoeheAufFlaeche(feld,p.x+l*Math.cos(p.drehung),p.z-l*Math.sin(p.drehung));
      assert(Math.abs(ende-p.y-p.hoehe*Math.sin(p.neigung))<1e-6);
    } else if(p.art in plan.kronenbreite) {
      assert(!freiraum.durchblick(p.x,p.z,p.radius));
      const d=Math.min(...spiel.bewohnt.map(([x,z])=>Math.hypot(p.x-x,p.z-z)));
      if(p.hoehe>20) { assert(d>=400 && p.hoehe>=23); riesen++; }
      else if(d<150) assert(p.art==='obst' && p.hoehe<=8);
      else if(d<400) assert(p.hoehe>=4 && p.hoehe<=12);
      else if(p.form.startsWith('jung')) {
        // Ortsmischung D1724 hat auch nach 400 m einzelne Jungbäume.
        const ix=Math.floor(p.x/plan.rasterM+wild.nx/2), iz=Math.floor(p.z/plan.rasterM+wild.nz/2);
        assert(wild.ortsnah[ix+iz*wild.nx] && p.hoehe>=4 && p.hoehe<=12);
      } else assert(p.hoehe>=12);
    }
  }
  assert(riesen>0);
  if(id==='oental') for(const art of [...Object.keys(plan.kronenbreite),...Object.keys(plan.unterwuchsM),'wurf','totholz']) assert(arten.has(art),art);
  assert(wildwuchsBudget.dreiecke<=900000 && wildwuchsBudget.aufrufe<=45);
  console.log(id,'· m² je Zone',wild.flaeche,'Bäume vorher, erhalten, neu, gesamt',wild.zuvor,wild.alt.length,wild.staemme.length,staemme.length);
  if(id==='oental') for(const [x,z] of [[1330,-215],[688,-680],[1346.55,420.43],[1486,-702]]) {
    const kosten=wildwuchsKosten(wild.pflanzen,x,z,wild.saum);
    assert.equal(kosten.mitSaum,x===1330);
    console.log('Zusatznetze inkl. Sonnenpass',x,z,kosten);
    assert.equal(kosten.ausgelassen,0);
    assert(kosten.mitReserve.dreiecke<=900000 && kosten.mitReserve.aufrufe<=45);
    assert(kosten.dreiecke>0 && kosten.dreiecke<=wildwuchsBudget.dreiecke && kosten.aufrufe<=wildwuchsBudget.aufrufe);
  }
  if(id==='oental') {
    const lauf=probe.start(karte);
    const nah=fertigstellen(lauf.erweitere(1330,-215,132,80));
    const fern=fertigstellen(lauf.erweitere(1330,-215,234,120));
    const nachzug=nah.pflanzen.concat(fern.pflanzen);
    const innerhalb=(liste:typeof nachzug)=>liste.filter(p=>
      (p.x-1330)**2+(p.z+215)**2<(p.art in plan.kronenbreite?170:65)**2)
      .map(p=>[p.x,p.z,p.form].join()).sort();
    const erwartet=innerhalb(wild.pflanzen), erreicht=innerhalb(nachzug);
    assert.equal(erreicht.length,erwartet.length);
    assert.deepEqual(erreicht,erwartet);
    assert.deepEqual(lauf.saum,wild.saum);
    const kosten=wildwuchsKosten(nachzug,1330,-215,lauf.saum);
    console.log('Gestaffelt am Startpunkt',kosten);
    assert.equal(kosten.ausgelassen,0);
    assert(kosten.mitReserve.dreiecke<=900000 && kosten.mitReserve.aufrufe<=45);
    assert.equal(fertigstellen(lauf.erweitere(1330,-215,234,120)).pflanzen.length,0);
  }
  pruefeWege(probe);
});
