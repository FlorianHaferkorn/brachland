/** D1721. Derselbe Hang, dieselben Auflager und Wege wie im Œntal. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import blatt from '../content/hausblaetter/foersterhaus.json';
import ort from '../content/orte/dorf-foerster.json';
import { Hausblatt } from '../src/data/schema.js';
import { STEIGUNG_MAX, TAST_WEITE } from '../src/spieler/klettern.js';
import { baueWegKachel, zerlegeBaender, WEG_UEBER_GRUND } from '../src/world/baender.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { hausanschluss } from '../src/world/hausanschluss.js';
import { hausabstand, hauswiese, pfadabstand } from '../src/world/haussaumplan.js';
import { hauslage, type Einbau } from '../src/world/hauslage.js';
import { baueHoehenfeld, baueKachelGeometrie, baueKachelraster, hoeheAufFlaeche } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { orientierteHuelle } from '../src/world/terrain.js';
import { indiziere, trittflaeche } from '../src/world/trittflaeche.js';

test('Platten vor der Stube und am OSM-Knick haben durchgehend Vorrang vor dem Hang',()=>{
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
  const feld = baueHoehenfeld(welt);
  feld.feldwegrelief = baueFeldwegrelief(welt,feld);
  const b = Hausblatt.parse({...blatt,spiel:{...blatt.spiel,runde:2}});
  const teile: Einbau[] = JSON.parse(execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,'tools/hausbau')
import haus,spiel
b = json.loads(haus.BLATT.read_text(encoding="utf8"))
b['spiel']['runde'] = 2
print(json.dumps(spiel.hindernisse(haus.baue(b,0))))
`],{encoding:'utf8'}));
  const [s,w,n,o] = welt.bbox;
  const meter = ([lat,lon]: number[]): [number,number] => [
    ((lon-w)/(o-w)-.5)*feld.breiteMeter, ((n-lat)/(n-s)-.5)*feld.tiefeMeter,
  ];
  const g = welt.gebaeude[b.spiel.gebaeude], h = orientierteHuelle(g.punkte.map(meter));
  const mitte = h.welt((h.minU+h.maxU)/2,(h.minV+h.maxV)/2);
  const y = feld.hausplanum!.platz(g.punkte)!.y;
  const l = hauslage(b,mitte,h.achse,meter(ort.ort),y,teile);
  const boden = hausanschluss(welt,feld,[l]);
  for (const {ring} of l.koerper) for (const [x,z] of ring)
    assert(Math.abs(hoeheAufFlaeche(boden,x,z)-y)<.001,'Auflager');
  const wegabstand=feld.hausplanum!.wegabstand!, umfeld=b.spiel.umfeld;
  const wiese=hauswiese(l,wegabstand);
  assert.equal(wiese.length,umfeld.horste+umfeld.stauden);
  for(const {u,v,mass,kraut} of wiese) {
    const radius=mass*(kraut ? .5 : .84);
    assert(wegabstand(...l.welt(u,v))>=radius);
    assert(pfadabstand(b,u,v)>=umfeld.pfadM/2+radius);
  }
  assert.equal(hausanschluss(welt,feld,[]),feld);
  const satz = zerlegeBaender(welt,boden,undefined,undefined,false,true);
  const abschnitte = [...satz.wege.values()].flat().filter(st=>st.vorplatz);
  const knick = abschnitte.find(st=>st.endQuer && st.osmWeg===108813724);
  assert(knick && knick.endQuer);
  assert(abschnitte.some(st=>st.osmWeg===1161781702 && st.anfangsQuer===knick.endQuer));
  // Der auslaufende Abschnitt trifft den Nachbarn in der nächsten Kachel.
  const kacheln = baueKachelraster(boden).filter(k=>satz.wege.get(k.ix+':'+k.iz)?.some(st=>
    abschnitte.some(a=>a.bx===st.ax && a.bz===st.az || st.bx===a.ax && st.bz===a.az)));
  const strassen = kacheln.map(k=>baueWegKachel(boden,satz,k,0,true,()=>0)!);
  const grund = kacheln.map(k=>baueKachelGeometrie(boden,k,0,undefined,true));
  // Grobe Gegenprobe derselben Kacheln. Je 0,5 m auf den Querprofilen
  // von der Fahrbahnkante bis 3 m in den Hang die Neigungswechsel prüfen.
  const grob = {...boden,feldwegrelief:undefined};
  const wechsel = (f:typeof boden)=>{
    let summe=0, spitze=0;
    for (const st of abschnitte.filter(st=>st.vorplatz?.every(Boolean))) {
      const {ax,az,bx,bz,nx,nz}=st;
      const seite = l.lokal(ax+nx,az+nz)[1]>l.lokal(ax,az)[1] ? -1 : 1;
      for (let i=0;i<16;i++) {
        const x=ax+i*(bx-ax)/16, z=az+i*(bz-az)/16;
        const h = (j:number)=>hoeheAufFlaeche(f,x+nx*seite*j/4,z+nz*seite*j/4);
        for (let j=4;j<10;j++) {
          const v = Math.abs(h(j-1)-2*h(j)+h(j+1));
          summe+=v; spitze=Math.max(spitze,v);
        }
      }
    }
    return {summe,spitze};
  };
  const vorher = wechsel(grob), nachher = wechsel(boden);
  assert(nachher.summe<vorher.summe && nachher.spitze<vorher.spitze,'Weniger und kleinere Knicke am Weg');
  // Runde 3 erreichte im selben Profil 0,5203 m zweite Differenz
  // unter der Tonne, am Fahrbahnrand selbst rund 0,49 m. Regression
  // über alle Querprofile einschließlich der Plattenkante.
  assert(nachher.spitze<.38 && nachher.summe<35.82,'Böschung unter der Tonne bleibt gerundet');
  const kosten = (g:typeof grund[number])=>(g.index?.count ?? g.getAttribute('position').count)/3;
  let bodenzuwachs=0, wegzuwachs=0;
  kacheln.forEach((k,i)=>{
    const alt = baueKachelGeometrie(grob,k,0,undefined,true);
    const band = baueWegKachel(grob,satz,k,0,true,()=>0)!;
    bodenzuwachs+=kosten(grund[i])-kosten(alt);
    wegzuwachs+=kosten(strassen[i])-kosten(band);
    alt.dispose(); band.dispose();
  });
  console.log({bodenzuwachs,wegzuwachs});
  for (const g of grund) {
    const p=g.getAttribute('position');
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), z=p.getZ(i);
      const hub: number = boden.feldwegrelief!.versatz(x,z)-feld.feldwegrelief!.versatz(x,z);
      if (!hub) continue;
      assert(hausabstand(b,...l.lokal(x,z))<umfeld.radiusM,'Hub nur im Hausumfeld');
      assert(Math.abs(hub)<=wegabstand(x,z)*b.spiel.hang.wegGrenze+.0001,'Fahrbahnschutz in m');
    }
  }
  // Unveränderter Teilrahmen von 5.600 Dreiecken für Grund und Weg.
  assert(bodenzuwachs>0 && wegzuwachs>0 && bodenzuwachs+wegzuwachs<=5600);
  let korrigiert=0;
  for (const g of strassen) {
    const ort=g.getAttribute('position'), hub=g.getAttribute('aFeldwegHub');
    for (let i=0;i<ort.count;i++) {
      const x=ort.getX(i), z=ort.getZ(i);
      if (!boden.hausweg?.(x,z)) continue;
      const delta = hoeheAufFlaeche(boden,x,z)-hoeheAufFlaeche(grob,x,z);
      // Das Attribut des Fernübergangs ist auf ganze Millimeter gerundet.
      assert(Math.abs(hub.getX(i)*.001-delta)<.001,'Platte und Boden blenden gemeinsam aus');
      if (hub.getX(i)) korrigiert++;
    }
  }
  assert(korrigiert>0);
  const weg = strassen.map(g=>indiziere(g)), hang = grund.map(g=>indiziere(g)), tritt = trittflaeche(boden);
  const abmelden = tritt.anmelden(strassen);
  for (const st of abschnitte) {
    const [nx,nz] = st.anfangsQuer ?? [st.nx,st.nz], [mx,mz] = st.endQuer ?? [st.nx,st.nz];
    for (let i=0;i<=40;i++) for (let j=-19;j<=19;j++) {
      const t = i/40, q = j/20;
      const x = (1-t)*(st.ax+q*nx)+t*(st.bx+q*mx);
      const z = (1-t)*(st.az+q*nz)+t*(st.bz+q*mz);
      const platte = Math.max(...weg.map(lot=>lot(x,z,-Infinity)));
      const untergrund = Math.max(...hang.map(lot=>lot(x,z,-Infinity)));
      assert(Number.isFinite(untergrund));
      assert(platte>untergrund, 'Platte verdeckt oder Spalt bei '+[x,z,platte,untergrund,i,j,st.vorplatz]);
      assert(Math.abs(platte-tritt.hoehe(x,z))<.001,'Tritt auf der Plattenoberseite');
      if (st.vorplatz?.every(Boolean)) assert(platte-untergrund<=WEG_UEBER_GRUND+.001,'Platte hebt ab');
    }
  }
  const sohle = (v:number)=>tritt.hoehe(...l.welt(b.tuer.x,b.breite/2+v));
  for (let v=b.tuer.tritt; v<10; v+=.1)
    assert(Math.abs(sohle(v+TAST_WEITE)-sohle(v))<=STEIGUNG_MAX*TAST_WEITE,'Weg zur Tür begehbar');
  let anschluss=false;
  for(let d=b.tuer.tritt;d<=umfeld.radiusM;d+=.05) {
    const u=b.tuer.x-.12*d*(1-Math.exp(-d/2)), v=b.breite/2+d;
    const [x,z]=l.welt(u,v);
    assert(Math.abs(pfadabstand(b,u,v))<.00001);
    if (weg.some(lot=>Number.isFinite(lot(x,z,-Infinity)))) { anschluss=true; break; }
    assert(boden.hausweg?.(x,z));
  }
  assert(anschluss,'Der Pfad erreicht die tatsächlichen Wegplatten');
  abmelden();
  for(const g of [...grund,...strassen]) g.dispose();
});
