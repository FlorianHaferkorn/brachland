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
  const alt = hausanschluss(welt,feld,[hauslage(Hausblatt.parse(blatt),mitte,h.achse,meter(ort.ort),y,teile)]);
  assert(!alt.hausweg);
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
  abmelden();
  for(const g of [...grund,...strassen]) g.dispose();
});
