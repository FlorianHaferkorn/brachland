/** D1635. Geometrie im Spielpfad, mit der optionalen Gründung am Hang. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen, pruefeLaibungen } from '../tools/laibungen.js';
import { pruefeZugaenge } from '../tools/hauszugang.js';
import type { Oeffnung } from '../src/world/hausaufnahme.js';
import dorf from '../content/dorfheute.json';

const spiel=await ladeSpielwelt('oental','dorfheute=1&hauszugang=1');
const { balkonfugen }=await import('../src/world/dorfheute.js');
const { freieTuerwand }=await import('../src/world/haustuerstandort.js');
const { nimmOeffnungen }=await import('../src/world/hausaufnahme.js');

test('Am Stadel 820 gilt für die Rastmarke die Haustür vor den beiden Tennentoren',()=>{
  const {geo,oeffnungen}=mitOeffnungen(()=>spiel.baueHaus(820));
  geo?.dispose();
  assert.deepEqual(oeffnungen.tueren.map(t=>t.breite),[1,3.6,3.6]);
  const mass=nimmOeffnungen(()=>spiel.baueHaus(820),false);
  assert.deepEqual(mass.tuer,oeffnungen.tueren[0]);
});

test('An der Brandwand ausweichen, die freie Tür behalten',()=>{
  const ring=[[0,0],[6,0],[6,3],[0,3],[0,0]] as const;
  const wahl=(k:number)=>freieTuerwand(ring,k,1,0,()=>0,()=>false,(x,z)=>z<0 || x>6);
  assert.equal(wahl(0),2);
  assert.equal(wahl(3),3);
});

test('Plattenfuge, Wange und Fensterbank haben selbst bei gleicher Achse Platz',()=>{
  const achsen=[.1,.3,.5,.7,.9];
  const fugen=balkonfugen(1.6,14.4,4,achsen,16);
  assert.equal(fugen.length,5);
  for (const [i,u] of fugen.entries()) {
    if (i) assert.ok(u>fugen[i-1]+1.5);
    for (const t of achsen) assert.ok(Math.abs(t*16-u)>=1.10/2+.09+.05+.072);
  }
});

test('Sichtbare Laibung am Haus, im Fernmodell und am Antritt dieselbe Tür',()=>{
  const stoff=new MeshBasicMaterial();
  let fenster=0, tueren=0, stufen=0;
  assert.deepEqual(dorf.wohnhaus,{fensterBreiteM:1.10,fensterHoeheM:1.35,bankM:.90,tuerBreiteM:1,tuerHoeheM:2.10,laibungM:.18});
  for (const i of [7,24,114,509,1057,1103,1709,1871]) {
    const antritte: Oeffnung[]=[];
    const {geo,oeffnungen,zugaenge}=mitOeffnungen(()=>spiel.baueHauskachel([i],undefined,{
      gruppen:[],eingang:t=>antritte.push(t),
    }));
    assert.ok(geo);
    assert.deepEqual(antritte,oeffnungen.tueren);
    const fern=nimmOeffnungen(()=>spiel.baueHaus(i),false);
    assert.deepEqual(fern.fenster,oeffnungen.fenster);
    assert.deepEqual(fern.tuer,oeffnungen.tueren.find(t=>t.breite===1));
    const pruefung=pruefeLaibungen(geo,oeffnungen);
    assert.equal(pruefung.fensterOhne+pruefung.tuerenOhne+pruefung.rueckseitig,0,'Laibung '+i);
    const zugang=pruefeZugaenge(geo,oeffnungen.tueren,zugaenge,spiel.boden.oberflaeche!);
    assert.deepEqual(zugang,{verwaist:0,ohneBoden:0,ohneStein:0,zuBreit:0,ohnePodest:0},'Antritt '+i);
    stufen+=zugaenge.length;
    const netz=new Mesh(geo,stoff);
    for(const f of oeffnungen.fenster) {
      // Vom Innern der Öffnung 17 cm hinter der Fassade bis in beide Laibungen.
      const ort=new Vector3(f.x-.17*f.nx,(f.oben+f.unten)/2,f.z-.17*f.nz);
      for(const s of [-1,1]) {
        const strahl=new Raycaster(ort,new Vector3(-s*f.nz,0,s*f.nx),0,.56);
        assert.ok(strahl.intersectObject(netz).some(x=>Math.abs(x.distance-.55)<.001),'Laibungstiefe '+i);
      }
      fenster++;
    }
    tueren+=antritte.length;
    geo.dispose();
  }
  stoff.dispose();
  assert.ok(fenster>50 && tueren>=8 && stufen>0);
});
