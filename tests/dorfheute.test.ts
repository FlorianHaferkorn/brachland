/** D1621. Beide Adressen in getrennten Prozessen wie D1500, ohne Browser. */
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { festGerechnet } from '../tools/festrechnen.js';
import type { BufferGeometry } from 'three';
import type { Dorfgruppe } from '../src/world/dorfteil.js';
import type { Oeffnung } from '../src/world/hausaufnahme.js';
import { Dorfheute } from '../src/data/schema.js';
import dorf from '../content/dorfheute.json';

const ORIGINAL = (['sin','cos','tan','atan','atan2','asin','acos','exp','log','pow','hypot','tanh','cbrt'] as const).map(n => [n,Math[n]] as const);

/** Prüfsumme eines Hauses: Puffer, Öffnungen und Zubehör. */
function hausSumme(geo: BufferGeometry, rest: unknown) {
  const h=createHash('sha256');
  for(const [name,a] of Object.entries(geo.attributes)) h.update(name).update(a.array);
  if(geo.index) h.update(geo.index.array);
  return h.update(JSON.stringify(rest)).digest('hex');
}

// D1759: `Math.sin` und Verwandte runden je Prozessor anders, terrain.ts vergrößert das im Zufallswert. Der ganze Bestand
// samt Weltaufbau rechnet deshalb hier mit festen Funktionen. Module erst darin laden, einige rechnen schon beim Laden.
async function bestand(an: boolean) {
  const { mitOeffnungen } = await import('../tools/laibungen.js');
  const spiel = await ladeSpielwelt('oental','dorfheute='+Number(an)+(an ? '' : '&reihendach=0'));
  const { DORFHEUTE_AN } = await import('../src/world/dorfheute.js');
  assert.equal(DORFHEUTE_AN, an);
  const {baueKollision}=await import('../src/spieler/kollision.js');
  const {HAUSSITZPROBE,baueTerrain}=await import('../src/world/terrain.js');
  const {baueStrassenwuchsfeld}=await import('../src/world/strassenwuchs.js');
  const {propsWieSzene}=await import('../src/world/szenenprops.js');
  const {verteileSiedlungsreste,restHindernisse}=await import('../src/world/siedlungsreste.js');
  const feld=baueStrassenwuchsfeld(spiel.welt,spiel.region.strassenkulisse,spiel.bewohnt);
  const props=an ? propsWieSzene(spiel.welt,baueTerrain(spiel.welt),spiel.feld,undefined,undefined,[],feld) : [];
  const k=baueKollision(props,spiel.welt,spiel.feld.breiteMeter,spiel.feld.tiefeMeter);
  if(an) k.ergaenze(restHindernisse(verteileSiedlungsreste('oental',spiel.welt,spiel.feld,k)));
  const anzahl = [0,0,0,0], tueren: Record<number,string> = {};
  const gesperrt: number[] = [];
  let fenster = 0, haustueren = 0, niedrig = 0;
  const formen = new Set<string>();
  const bestandHash=createHash('sha256');
  let kalk=0,stark=0;
  let putzhaeuser = 0;
  for (let i=0; i<spiel.welt.gebaeude.length; i++) {
    if (spiel.ersetzt.has(i)) continue;
    const gruppen: Dorfgruppe[] = [];
    if (an) HAUSSITZPROBE.liste=[];
    const { geo, oeffnungen } = mitOeffnungen(() => spiel.baueHauskachel([i],undefined,{
      gruppen, kalk: schwer=>{ kalk++; if(schwer) stark++; }, zustand: s => anzahl[s]++,
    }));
    const sitze=HAUSSITZPROBE.liste?.filter(p=>p.art==='haus');
    HAUSSITZPROBE.liste=null;
    if (!geo) continue;
    if (!an || i===dorf.muster.haus) {
      const hash=hausSumme(geo,[oeffnungen,gruppen]);
      if(i===dorf.muster.haus) {
        const hoehen=geo.attributes.position.array, alt=hoehen[1];
        hoehen[1]=alt+1e-4;
        assert.notEqual(hausSumme(geo,[oeffnungen,gruppen]),hash,'Eine Ecke um 0,1 mm verschoben');
        hoehen[1]=alt;
      }
      if(an) assert.equal(hash,'330181554e8c1a875e77b5d013923c90dbe4010729a06cafc8c010021c9affa2','Halle im Hausnetz R16');
      bestandHash.update(i+hash);
    }
    if (oeffnungen.tueren.length) tueren[i] = JSON.stringify(oeffnungen.tueren);
    if (an) {
      const { wohnhaus:m } = dorf;
      const alle = [...oeffnungen.fenster,...oeffnungen.tueren];
      for (const [j,f] of oeffnungen.fenster.entries()) {
        // Bestehende Profilhäuser und die Halle haben eigene Aufmaße.
        if (![506,569,581,1684,1818].includes(i)) {
          assert.equal(f.breite,m.fensterBreiteM,'Fensterbreite '+i);
          assert.ok(Math.abs(f.oben-f.unten-m.fensterHoeheM)<1e-6,'Fensterhöhe '+i);
          assert.ok(sitze?.some(s=>{
            const ebene=(f.unten-s.y-m.bankM)/s.geschoss!;
            return Math.abs(ebene-Math.round(ebene))<1e-6 && f.oben<=s.y+s.traufe!-.25+1e-6;
          }),'Brüstung und Sturz '+i);
          fenster++;
        }
        for (let k=j+1;k<alle.length;k++) {
          const b=alle[k];
          if (f.oben<=b.unten || b.oben<=f.unten || Math.abs(f.nx*b.nz-f.nz*b.nx)>.001) continue;
          if (Math.abs((f.x-b.x)*f.nx+(f.z-b.z)*f.nz)>.001) continue;
          assert.ok(Math.hypot(f.x-b.x,f.z-b.z)>=(f.breite+b.breite)/2+.16, 'Mauerpfeiler '+i);
        }
      }
    }
    for (const t of oeffnungen.tueren) {
      if (t.breite > 1.05) continue;
      if (an && ![312,506,569,581,1812,1818].includes(i)) {
        assert.equal(t.breite,dorf.wohnhaus.tuerBreiteM,'Türbreite '+i);
        const h=t.oben-t.unten;
        if (Math.abs(h-dorf.wohnhaus.tuerHoeheM)>1e-6) {
          assert.ok(h>=2.02-1e-6 && h<2.10 && sitze?.some(s=>Math.abs(s.y+s.traufe!-.16-t.oben)<1e-6),'Niedrige Traufe '+i);
          niedrig++;
        }
        haustueren++;
      }
      if ([.42,.72,1.02].some(v => {
        const x=t.x+v*t.nx, z=t.z+v*t.nz;
        const [u,w]=k.schiebeRaus(x,z);
        return Math.hypot(u-x,w-z)>.001;
      })) gesperrt.push(i);
    }
    if (i===dorf.muster.haus) {
      const [tor]=oeffnungen.tueren;
      assert.equal(tor.breite,an ? 3 : 2.6);
      assert.ok(Math.abs(tor.oben-tor.unten-(an ? 2.77 : 2.28))<1e-6);
      const front=oeffnungen.fenster.filter(o=>Math.abs(o.nx-tor.nx)<.001);
      assert.ok(front.length>0 && front.every(o=>an ? o.breite===1.30 || o.breite===1.04 : o.breite===.9));
      const grund=spiel.boden.oberflaeche!(tor.x,tor.z);
      assert.ok(Math.abs(tor.unten-grund-(an ? .01 : .10))<1e-5);
      const ort=(u:number,v:number):[number,number]=>[tor.x+u*tor.nz+v*tor.nx,tor.z-u*tor.nx+v*tor.nz];
      const frei=(u:number,v:number,ducken:boolean)=>{
        const [x,z]=ort(u,v), [a,b]=k.schiebeRaus(x,z,grund,ducken);
        return Math.hypot(x-a,z-b)<1e-6;
      };
      assert.equal(k.sturzHoehe!(...ort(0,-.09)),an ? 1.57 : null);
      for(const u of [-1.08,0,1.08]) {
        assert.ok(!frei(u,.20,false),'Aufrecht gegen den Panzer');
        for(let j=-12;j<=12;j++) assert.equal(frei(u,j*.05,true),an || j>=7,'Durchlass mit Schulterabstand');
        assert.ok(!frei(u,-.76,true),'Werkbank und Regal');
      }
      for(const u of [-1.12,1.12]) assert.ok(!frei(u,-.08,true),'Schienen');
      const [x,z]=ort(0,-.09);
      assert.equal(k.trifftKugel(x,grund+1.50,z,.05,grund),!an);
      assert.ok(k.trifftKugel(x,grund+1.53,z,.05,grund));
      if(an) assert.ok(frei(0,-.56,false),'Hinter dem Tor wieder aufrichten');
    }
    for (const { teile } of gruppen) for (const t of teile) {
      formen.add(t.form);
      assert.ok([...t.ort,...t.x,...t.y,...t.z].every(Number.isFinite), 'Instanz Haus '+i);
    }
    if (an && gruppen.length) {
      // Grobe Farbausreißer vor dem Shader. Schwellen in linearem RGB
      // sind Setzungen für die gemeldeten Blau-, Rosa- und Grünfehler.
      const {rolle, color, zustand} = geo.attributes;
      let putz=false, blattOderTor=false;
      for(let j=0;j<rolle.count;j++) {
        const art=rolle.getX(j);
        if(Math.abs(art-4.05)<.001 || Math.abs(art-3.72)<.001) blattOderTor=true;
        if(Math.abs(zustand.getX(j)%1-.5)>.001 || art>3) continue;
        const r=color.getX(j), g=color.getY(j), b=color.getZ(j);
        if(art===0) {
          putz=true;
          if(b>r*1.12 && b>g*1.10) assert.fail('Blauer Putz an Haus '+i);
          if(r>g*1.35 && b>g*1.1) assert.fail('Rosa Putz an Haus '+i);
        }
        if(Number.isInteger(art) && g>.15 && g>r*1.22 && g>b*1.2) assert.fail('Grünes Band an Haus '+i);
      }
      if(putz) putzhaeuser++;
      if(oeffnungen.tueren.length) assert.ok(blattOderTor,'Türblatt oder Tor fehlt an Haus '+i);
    }
    if (an) assert.ok(geo.getAttribute('position').array.every(Number.isFinite),'Haus '+i);
    geo.dispose();
  }
  assert.deepEqual(formen,new Set(an ? ['blatt','quader','rohr','kugel','fass'] : []));
  if (an) assert.ok(putzhaeuser>1800);
  if(!an) assert.equal(bestandHash.digest('hex'),'a999fd00ce9527f2e6f6373423e8333d030fe6aece8744eb6a89501447220556','Hauspuffer, Öffnungen und Zubehör ohne Dorfmodus R16');
  if(an) {
    assert.ok(kalk>1800 && stark>0 && 4*(stark+anzahl[3])<=kalk,'Starke Schäden einschließlich Ruinen');
    console.log('Kalkhäuser, schwere Putzschäden, Ruinen',kalk,stark,anzahl[3]);
  }
  return { anzahl,tueren,putzhaeuser,gesperrt,fenster,haustueren,niedrig };
}

if (process.argv.includes('--vorher')) {
  console.log(JSON.stringify(await festGerechnet(() => bestand(false))));
} else {
  const vorher: Awaited<ReturnType<typeof bestand>> = JSON.parse(execFileSync(process.execPath,
    ['--import','tsx',fileURLToPath(import.meta.url),'--vorher'],{ encoding:'utf8' }).trim().split('\n').at(-1)!);
  const nachher = await festGerechnet(() => bestand(true));
  assert.ok(ORIGINAL.every(([n,f]) => Math[n]===f),'Ursprüngliche Funktionen wieder da');
  await assert.rejects(festGerechnet(() => { assert.notEqual(Math.sin,ORIGINAL[0][1]); throw new Error('Absicht'); }),/Absicht/);
  assert.ok(ORIGINAL.every(([n,f]) => Math[n]===f),'auch nach einem Fehler');
  console.log('Œntal, Hauptkörper nach Stufe 0 bis 3', vorher.anzahl, nachher.anzahl);
  console.log('Putzfarben vor Beleuchtung, Häuser', nachher.putzhaeuser);
  console.log('Regelfenster, Haustüren, davon niedrig',nachher.fenster,nachher.haustueren,nachher.niedrig);
  assert.ok(nachher.fenster>10000);
  assert.equal(nachher.haustueren,1690);
  assert.equal(nachher.niedrig,41);
  const summe = (zahlen: number[]) => zahlen.reduce((a,b) => a+b,0);
  assert.equal(summe(vorher.anzahl),summe(nachher.anzahl));
  assert.ok(summe(vorher.anzahl)>1900 && nachher.anzahl[0]>vorher.anzahl[0] && nachher.anzahl[2]>vorher.anzahl[2]);
  const geaendert = Object.keys(vorher.tueren).map(Number).filter(i=>vorher.tueren[i] !== nachher.tueren[i]);
  // Schon in Runde 14 liefert der Dorfmodus zehn zusätzliche Eingänge.
  const hinzu=Object.keys(nachher.tueren).map(Number).filter(i=>!(i in vorher.tueren));
  assert.deepEqual(hinzu,[358,372,381,399,812,821,1699,1714,1823,1860]);
  // Neue Haustüren nur an freien Zugängen. An einer Brandwand darf die
  // Tür ausweichen. Bestehende Zufahrten und übrige Türlagen bleiben erhalten.
  const verlegt: number[] = [];
  for (const i of geaendert) {
    if (i===dorf.muster.haus) continue;
    const alt: Oeffnung[]=JSON.parse(vorher.tueren[i]);
    const neu: Oeffnung[]=JSON.parse(nachher.tueren[i]);
    assert.equal(neu.length,alt.length,'Türzahl '+i);
    const hausTueren=neu.filter(q=>q.breite===dorf.wohnhaus.tuerBreiteM);
    for (const t of alt) {
      if (t.breite!==1.05) {
        assert.ok(neu.some(q=>JSON.stringify(q)===JSON.stringify(t)), 'Unveränderte Tore '+i);
        continue;
      }
      const eingang=hausTueren.shift();
      assert.ok(eingang,'Haustür '+i);
      if (t.x!==eingang.x || t.z!==eingang.z || t.nx!==eingang.nx || t.nz!==eingang.nz) {
        verlegt.push(i);
      }
    }
  }
  console.log('Türwände geändert',verlegt.length,'gesperrte Antritte vorher/nachher',vorher.gesperrt.length,nachher.gesperrt);
  // Der OSM-Umriss blockierte neun Antritte. Mit den gebauten Teilkörpern
  // werden sie an ihrer ursprünglichen Stelle frei.
  const amTeilbau=[410,410,413,506,506,506,507,509,513];
  assert.deepEqual([...verlegt,...amTeilbau].sort((a,b)=>a-b),vorher.gesperrt);
  assert.deepEqual(nachher.gesperrt,[],'Alle Haustüren haben einen freien Antritt');
  const [alt]=JSON.parse(vorher.tueren[dorf.muster.haus]), [neu]=JSON.parse(nachher.tueren[dorf.muster.haus]);
  for (const k of ['x','z','nx','nz']) assert.equal(neu[k],alt[k]);
  const { bauzeit,dorfstufe,dorfmessAus } = await import('../src/world/dorfheute.js');
  const gruppen=['gras','putzpom','ranken','dach','block','halle','kleinteile'] as const;
  for(const name of gruppen) for(const aus of [...gruppen,'','unbekannt']) {
    assert.equal(dorfmessAus(name,new URLSearchParams('dorfmess='+aus)),name===aus,'Dorf ist Vorgabe');
    assert.equal(dorfmessAus(name,new URLSearchParams('dorfheute=0&dorfmess='+aus)),false);
    assert.equal(dorfmessAus(name,new URLSearchParams('dorfheute=1&dorfmess='+aus)),name===aus);
  }
  const g = { art:'yes', flaeche:165, breite:15, tiefe:11, traufe:5.7, first:10, dach:3100 };
  assert.equal(bauzeit(g,.5),'nachkrieg');
  assert.equal(bauzeit({...g,art:'farm'},.9),'hof');
  assert.equal(bauzeit({...g,dach:1000,first:5.7},.9),'neu');
  assert.equal(bauzeit({...g,art:'apartments'},.4),'siebziger');
  assert.equal(dorfstufe(0,0,.8),0);
  assert.equal(dorfstufe(114,0,.8),0);
  assert.equal(dorfstufe(150,.5,.8),0);
  assert.equal(dorfstufe(150,0,.8),2);
  assert.equal(dorfstufe(150.01,.5,.1),1);
  assert.equal(dorfstufe(149,.8,.2,3),3);
  assert.equal(dorfstufe(500,0,.8,0),0);
  Dorfheute.parse(dorf);
  assert.ok(!Dorfheute.safeParse({...dorf,randAbM:151}).success);
}
