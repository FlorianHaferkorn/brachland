import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import lehrweg from '../content/strecken/weg-nach-brannburg.json';
import wild from '../content/wildwuchs.json';
import type { Auftrag, Fragment, Regent } from '../src/data/schema.js';
import { FUND_AB } from '../src/spiel/fundstelle.js';
import { imPolygon } from '../src/world/osm.js';
import { baueWildwechsel, type Wildziele } from '../src/world/wildwechsel.js';
import type { wildprobe } from './wildprobe.js';

const leer: Wildziele = { orte: [], funde: [], vorkommen: [], kampf: [], reviere: [] };

test('D1724 · Breite bis zur Stammrinde, Lot und runde Enden, ein Anschluss auch über Zellgrenzen', () => {
  const feld = baueWildwechsel({
    bbox: [-.001,-.001,.001,.001], gebaeude: [],
    wege: [{ art: 'track', breite: 3.5, punkte: [[0,-.0005],[0,.0005]] }],
  }, { ...leer, funde: [[16.1,42]], kampf: [[-37,48]], vorkommen: [[85,68]] });
  const r = .25;
  assert(feld.hauptweg(20,1.499,r) && !feld.hauptweg(20,1.501,r));
  assert(feld.hauptweg(56.7,.7,r) && !feld.hauptweg(57,.95,r));
  for (let z=0; z<=42; z+=.2) {
    assert(feld.wechsel(15.36,z,r));
    assert(!feld.wechsel(15.34,z,r));
  }
  assert(feld.gesperrt(-37+wild.freiraum.kampfM+.2,48,r));
  assert(!feld.gesperrt(-37+wild.freiraum.kampfM+.3,48,r));
  // D1727. Streuner: Holz hält den Begegnungsabstand, Kraut beginnt am Lager.
  const {begegnungM,lagerM}=wild.freiraum;
  assert(feld.gesperrt(85,68+begegnungM+r-.001,r) && !feld.gesperrt(85,68+begegnungM+r+.001,r));
  assert(feld.amSockelGesperrt(85,68+lagerM+r-.001,r) && !feld.amSockelGesperrt(85,68+lagerM+r+.001,r));
});

test('D1724 · Türantritt, Wand und Grundriss, auch bei umgekehrtem Umlauf', () => {
  const punkt = (x: number,z: number): [number,number] => [-z/111320,x/111320];
  const ring = [punkt(-6,10),punkt(6,10),punkt(6,22),punkt(-6,22),punkt(-6,10)];
  for (const punkte of [ring,[...ring].reverse()]) {
    const feld = baueWildwechsel({
      bbox: [-.001,-.001,.001,.001], gebaeude: [{ art:'house', ebenen:2, punkte }],
      wege: [{ art:'residential', breite:5, punkte:[punkt(-30,0),punkt(30,0)] }],
    },leer);
    for (let z=0; z<10; z+=.1) assert(feld.gesperrt(0,z), 'Antritt oder Verbindung fehlt');
    assert(feld.durchblick(0,7.5));
    assert(!feld.durchblick(4,7.5));
    assert(feld.gesperrt(0,16,.3));
    assert(!feld.gesperrt(0,16,.3,true));
    assert(feld.gesperrt(5.8,16,.3,true));
    assert(feld.gesperrt(7.49,16,.3));
    assert(!feld.gesperrt(7.51,16,.3));
  }
});

test('D1727 · Am Haus der Hausspur gilt weiter der volle Kampfkreis, daneben nur der Begegnungskreis', () => {
  const [lat,lon]=wild.hausspur.punkt, k=111320*Math.cos(lat*Math.PI/180);
  const punkt=(x:number,z:number):[number,number]=>[lat-z/111320,lon+x/k];
  const bau=(x:number)=>baueWildwechsel({
    bbox:[lat-.001,lon-.001,lat+.001,lon+.001], wege:[],
    gebaeude:[{art:'house',ebenen:2,punkte:[punkt(x-5,-5),punkt(x+5,-5),punkt(x+5,5),punkt(x-5,5),punkt(x-5,-5)]}],
  },{...leer,vorkommen:[[x,18]]});
  // 4 m vor der Wand und 9 m vom Tier.
  assert(bau(0).gesperrt(0,9) && bau(0).amSockelGesperrt(0,9,0));
  assert(!bau(40).gesperrt(40,9) && !bau(40).amSockelGesperrt(40,9,0));
});

type Punkt = readonly [number, number];
type Probe = Awaited<ReturnType<typeof wildprobe>>;

/** Unabhängig vom Aussaatfilter. Die ganze Strecke des 1-m-Schritts muss
 * frei sein. Beim kürzesten Abstand in seinem Inneren liegt der nähere
 * Endpunkt höchstens 0,5 m längs des Schritts entfernt (Pythagoras).
 * Die Probe prüft den Grundriss, Schwimmen und Klettern bleiben möglich. */
function erreichbar({ spiel, staemme, anreise }: Probe) {
  const halbX = Math.floor(spiel.feld.breiteMeter/2-1.5), halbZ = Math.floor(spiel.feld.tiefeMeter/2-1.5);
  const breite = 2*halbX+3, tiefe = 2*halbZ+3;
  const ort = (x: number,z: number) => x+halbX+1 + (z+halbZ+1)*breite;
  const karte = new Uint8Array(breite*tiefe);
  const schulter = .35; // SPIELER_RADIUS in spieler/kollision.ts
  for (const [x,z,r] of staemme) {
    const d2 = (r+schulter)**2+.25, d = Math.sqrt(d2);
    for (let a=Math.max(-halbX,Math.ceil(x-d)); a<=Math.min(halbX,x+d); a++)
      for (let b=Math.max(-halbZ,Math.ceil(z-d)); b<=Math.min(halbZ,z+d); b++)
        if ((x-a)**2+(z-b)**2 <= d2) karte[ort(a,b)] = 1;
  }
  for (let i=0; i<spiel.welt.gebaeude.length; i++) for (const ring of spiel.umrisse(i)) {
    const xs = ring.map(p=>p[0]), zs = ring.map(p=>p[1]);
    const links = Math.max(-halbX,Math.floor(Math.min(...xs))), rechts = Math.min(halbX,Math.ceil(Math.max(...xs)));
    const oben = Math.max(-halbZ,Math.floor(Math.min(...zs))), unten = Math.min(halbZ,Math.ceil(Math.max(...zs)));
    for (let x=links; x<=rechts; x++) for (let z=oben; z<=unten; z++) {
      const k = ort(x,z);
      if (imPolygon([x,z],ring)) { karte[k] = 1; continue; }
      for (let a=0, b=ring.length-1; a<ring.length; b=a++) {
        const dx = ring[a][0]-ring[b][0], dz = ring[a][1]-ring[b][1];
        const u = x-ring[b][0], v = z-ring[b][1];
        const t = Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz || 1)));
        if ((u-dx*t)**2+(v-dz*t)**2 <= schulter**2+.25) { karte[k] = 1; break; }
      }
    }
  }

  // Geschlossener Kartenrand wie in Spieler. Zwei Wellen statt einer
  // Warteschlange für alle 16 Millionen Felder.
  karte.fill(1,0,breite);
  karte.fill(1,-breite);
  for (let i=0; i<karte.length; i+=breite) karte[i] = karte[i+breite-1] = 1;
  const [x,z] = anreise ?? spiel.nachWelt([lehrweg.start.ort[0],lehrweg.start.ort[1]]);
  const start = ort(Math.round(x),Math.round(z));
  assert.equal(karte[start],0,spiel.id+' am Start blockiert');
  let jetzt = [start], danach: number[] = [];
  karte[start] = 2;
  const besuche = (k: number) => { if (!karte[k]) { karte[k] = 2; danach.push(k); } };
  while (jetzt.length) {
    for (const k of jetzt) { besuche(k-1); besuche(k+1); besuche(k-breite); besuche(k+breite); }
    jetzt.length = 0;
    [jetzt,danach] = [danach,jetzt];
  }
  return ([x,z]: Punkt,r: number) => {
    for (let a=Math.max(-halbX,Math.ceil(x-r)); a<=Math.min(halbX,x+r); a++)
      for (let b=Math.max(-halbZ,Math.ceil(z-r)); b<=Math.min(halbZ,z+r); b++)
        if ((x-a)**2+(z-b)**2 < r*r && karte[ort(a,b)] === 2) return true;
    return false;
  };
}

/** Vom gemeinsamen Kartentest aufgerufen, damit die Welt nur einmal im Speicher liegt. */
export function pruefeWege(probe: Probe) {
  const { spiel, ziele, freiraum } = probe, erreichbarMitWald = erreichbar(probe);
  const pruefe = (p:Punkt,r:number,id:string) => assert(erreichbarMitWald(p,r),id+' vom Start aus nicht erreichbar '+p);
  // Ein Tier kann bereits ohne Vegetation außerhalb des begehbaren Kartenrands
  // oder im geschlossenen Werksgelände stehen. Jeder zusätzliche Ausfall ist ein Fehler.
  const tiere=new Map<string,number>(), gesperrt:string[]=[];
  let ohneWald:ReturnType<typeof erreichbar>|undefined;
  for(const [i,p] of ziele.vorkommen.entries()) {
    const v=probe.heim[i];
    if(erreichbarMitWald(p,4.5)) tiere.set(v.kreatur,(tiere.get(v.kreatur)??0)+1);
    else {
      ohneWald??=erreichbar({...probe,staemme:[]});
      assert(!ohneWald(p,4.5),v.id+' durch Stämme abgeschnitten '+p);
      gesperrt.push(v.id);
    }
  }
  console.log(ziele.vorkommen.length,'Vorkommen, schon ohne Stämme unerreichbar',gesperrt);
  // Die exakten Achsen und Zielanschlüsse auch da prüfen, wo die Saat
  // zufällig schon ohne Sperre keinen Baum gesetzt hätte.
  for (const weg of spiel.welt.wege) for (let i=1; i<weg.punkte.length; i++) {
    const [x,z] = spiel.nachWelt(weg.punkte[i-1]), [u,v] = spiel.nachWelt(weg.punkte[i]);
    const l = Math.hypot(u-x,v-z);
    if (!l) continue;
    for (const r of [-1.249,1.249])
      assert(freiraum.hauptweg((x+u)/2+r*(v-z)/l,(z+v)/2-r*(u-x)/l));
  }
  for (const [x,z] of [...ziele.funde,...ziele.vorkommen,...ziele.kampf]) assert(freiraum.wechsel(x,z));
  for (const [x,z] of [...ziele.kampf,...ziele.reviere.map(r=>r.kern)]) {
    for (let i=0; i<8; i++) {
      const r = wild.freiraum.kampfM-.001;
      assert(freiraum.gesperrt(x+r*Math.cos(i*Math.PI/4),z+r*Math.sin(i*Math.PI/4)));
    }
  }
  const lies = <T>(datei: string): T => JSON.parse(readFileSync('content/'+datei,'utf8'));
  const auftraege = readdirSync('content/auftraege').filter(f=>f.endsWith('.json'))
    .map(f=>lies<Auftrag>('auftraege/'+f)).filter(a=>a.region===spiel.id);
  assert(auftraege.length && ziele.vorkommen.length);
  for (const { id,geber,ziel } of auftraege) {
    const ort = ziele.orte.find(o=>o.id===geber);
    assert(ort,geber);
    pruefe(spiel.nachWelt(ort.ort),7,id+' · '+geber); // ORT_AB
    if (ziel.art==='finde') {
      const f = lies<Fragment>('fragmente/'+ziel.fragment+'.json');
      pruefe(spiel.nachWelt(f.ort),f.leseabstandAmBauwerk ?? FUND_AB,id);
    } else if (ziel.art==='regent' || ziel.art==='heile') {
      const r = lies<Regent>('regenten/'+ziel.regent+'.json');
      pruefe(spiel.nachWelt(r.ort),18,id); // REGENT_AB
    } else if(ziel.art==='reinige'||ziel.art==='besiege') {
      assert((tiere.get(ziel.kreatur)??0)>=ziel.anzahl,id+' ohne genügend erreichbare Tiere');
    }
  }
  console.log(auftraege.length,'Aufträge geprüft');
  for (const o of ziele.orte) if (o.aufwachen) {
    const [x,z] = spiel.nachWelt(o.ort);
    pruefe([x+o.aufwachen[0],z+o.aufwachen[1]],1,o.id);
  }
}
