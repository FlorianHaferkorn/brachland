/** D1621. Beide Adressen in getrennten Prozessen wie D1500, ohne Browser. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen } from '../tools/laibungen.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';
import { Dorfheute } from '../src/data/schema.js';
import dorf from '../content/dorfheute.json';

async function bestand(an: boolean) {
  const spiel = await ladeSpielwelt('oental',an ? 'dorfheute=1' : '');
  const { DORFHEUTE_AN } = await import('../src/world/dorfheute.js');
  assert.equal(DORFHEUTE_AN, an);
  const anzahl = [0,0,0,0], tueren: Record<number,string> = {};
  const formen = new Set<string>();
  let putzhaeuser = 0;
  for (let i=0; i<spiel.welt.gebaeude.length; i++) {
    if (spiel.ersetzt.has(i)) continue;
    const gruppen: Dorfgruppe[] = [];
    const { geo, oeffnungen } = mitOeffnungen(() => spiel.baueHauskachel([i],undefined,{
      gruppen, zustand: s => anzahl[s]++,
    }));
    if (!geo) continue;
    if (oeffnungen.tueren.length) tueren[i] = JSON.stringify(oeffnungen.tueren);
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
  return { anzahl,tueren,putzhaeuser };
}

if (process.argv.includes('--vorher')) {
  console.log(JSON.stringify(await bestand(false)));
} else {
  const vorher: Awaited<ReturnType<typeof bestand>> = JSON.parse(execFileSync(process.execPath,
    ['--import','tsx',fileURLToPath(import.meta.url),'--vorher'],{ encoding:'utf8' }).trim().split('\n').at(-1)!);
  const nachher = await bestand(true);
  console.log('Œntal, Hauptkörper nach Stufe 0 bis 3', vorher.anzahl, nachher.anzahl);
  console.log('Putzfarben vor Beleuchtung, Häuser', nachher.putzhaeuser);
  const summe = (zahlen: number[]) => zahlen.reduce((a,b) => a+b,0);
  assert.equal(summe(vorher.anzahl),summe(nachher.anzahl));
  assert.ok(summe(vorher.anzahl)>1900 && nachher.anzahl[0]>vorher.anzahl[0] && nachher.anzahl[2]>vorher.anzahl[2]);
  const geaendert = Object.keys(vorher.tueren).map(Number).filter(i=>vorher.tueren[i] !== nachher.tueren[i]);
  assert.deepEqual(geaendert,[],'Jede bestehende Tür samt Schwelle und Tor bleibt an Ort und Stelle');
  const { bauzeit,dorfstufe,dorfmessAus } = await import('../src/world/dorfheute.js');
  const gruppen=['gras','putzpom','ranken','dach','block','halle','kleinteile'] as const;
  for(const name of gruppen) for(const aus of [...gruppen,'','unbekannt']) {
    assert.equal(dorfmessAus(name,new URLSearchParams('dorfmess='+aus)),false);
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
