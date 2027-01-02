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

// Isoperimetrischer Quotient der zusammenhängenden Felder. Ein Kreis
// hat 1, sein Treppenrand im Pfannenraster näherungsweise 16/π².
// Auch bei geschlossenen Ellipsen mit Achsen 2:1 bleibt er unter 2.
function moosumrisse(maske:boolean[],m:number) {
  const offen=new Set(maske.flatMap((belegt,i)=>belegt?[i]:[]));
  const felder:{flaeche:number; umfang:number}[]=[];
  while(offen.size) {
    const start=offen.values().next().value!;
    const stapel=[start];
    offen.delete(start);
    let flaeche=0,umfang=0;
    while(stapel.length) {
      const i=stapel.pop()!;
      flaeche++;
      for(const j of [i-1,i+1,i-m,i+m]) {
        if(!maske[j] || Math.abs(j-i)===1 && Math.floor(i/m)!==Math.floor(j/m)) umfang++;
        else if(offen.delete(j)) stapel.push(j);
      }
    }
    felder.push({flaeche,umfang});
  }
  return felder.sort((a,b)=>b.flaeche-a.flaeche);
}

/** D1828: dieselben Kacheln mit der Vorgabe, explizit aus und mit dem Versuch. */
async function dachprobe(schalter:string) {
  const spiel = await ladeSpielwelt('oental',schalter);
  const {DACHFEIN_AN}=await import('../src/world/dorfheute.js');
  const {Color,Vector3}=await import('three');
  const {pfannenraster,deckeFeld,zeichneDeckung,dachaufbau,dachkarte}=await import('../src/world/dorfdeckung.js');
  const {pfannensatz}=await import('../src/scenes/Dorfpfannen.js');
  const an=schalter==='dachfein=1';
  assert.equal(DACHFEIN_AN,an);
  const auswahl=[358,1679,1697,1716,1719,1724,1725];
  assert.deepEqual(dorf.dachfein.haeuser,auswahl);
  let felder=0,dreiecke=0,zusatzBeiSchatten=0;
  const patina=new Map<number,number>();
  const haeuser:string[]=[], frei:string[]=[];
  for(const i of [...auswahl,1018,1683,1709,1684]) {
    const gruppen:Dorfgruppe[]=[];
    const geo=spiel.baueHauskachel([i],undefined,{gruppen});
    assert.ok(geo);
    (auswahl.includes(i) ? haeuser : frei).push(hausSumme(geo,gruppen));
    const {raumUv,position,rolle}=geo.attributes;
    dreiecke+=position.count/3;
    const markiert=an && auswahl.includes(i);
    assert.equal(raumUv.array.some((wert,j)=>j%3===2 && wert<-.5 && rolle.getX((j-2)/3)===2),markiert);
    for(const f of gruppen.flatMap(g=>g.deckung??[])) {
      assert.equal(!!f.fein,markiert);
      if(!f.fein) continue;
      felder++;
      const {b,t,m,n,c}=pfannenraster(f);
      assert.ok(Math.abs(b-3/16)<=b/(2*n-1) && Math.abs(t-3/10)<=t/(2*m-1),'Ganze Reihen im Scanmaß');
      const teile=deckeFeld(f);
      const wetter=f.fein.wetter;
      assert.ok(wetter);
      const ton=teile[0].alter!;
      assert.ok(ton>=.5 && ton<=1);
      assert.equal(patina.get(i)??ton,ton,'Alle Flügel altern im Hausfarbton');
      patina.set(i,ton);
      const {data,width}=dachkarte().image;
      assert.ok(data);
      // Spalte und Reihe aus dem Ort zurückrechnen. Im Bruch fehlen
      // Instanzen, der Index im Puffer zählt dort die Lücke nicht mit.
      teile.forEach(p=>{
        const [px,py,pz]=p.ort;
        const x=Math.floor(((px-f.first[0])*f.ux+(pz-f.first[2])*f.uz)/b);
        const y=m-1-Math.floor((f.first[1]-py)*m/f.fall);
        const k:number=4*((wetter.zeile+y)*width+(f.seite>0 ? x : n-1-x));
        assert.equal(p.moos,data[k]/255,'Dasselbe Moosfeld auf Nahpfanne und Fernhaut');
        assert.equal(p.ablauf,data[k+1]/255);
        assert.equal(p.brand===4,data[k+2]===255);
        assert.equal(p.alter,data[k+3]/255);
      });
      if(i===1724) {
        assert.ok(teile.some(p=>p.moos!>0) && teile.some(p=>p.ablauf!>0),'Auch am Bruch altern alle acht Felder');
        assert.ok(teile.every(p=>p.brand!==4),'Keine neue Reparatur am verlassenen Haus');
      }
      if(i===1716 && f.ux*f.seite>0) {
        const belegt=teile.filter(p=>(p.moos??0)>0);
        const unterBaum=deckeFeld({...f,fein:{...f.fein,licht:()=>0}});
        assert.ok(unterBaum.filter(p=>(p.moos??0)>=.35).length>teile.filter(p=>(p.moos??0)>=.35).length,
          'Mehr dichte Polster im Kronenschatten');
        assert.ok(unterBaum.some(p=>p.moos===0),'Keine flächige Begrünung');
        if(n===240) {
          assert.ok(belegt.length>teile.length*.2 && belegt.length<teile.length*.32,'Etwa ein Viertel wie in der Fernvorlage');
          assert.ok(teile.some((p,j)=>p.brand===4 && teile[j+m]?.brand===4),'Geflickte Nachbarpfannen');
          assert.ok(teile.some((p,j)=>(p.ablauf??0)>.5 && (teile[j+1]?.ablauf??0)>.4),'Ablauf in der Falllinie');
          const gezackt=({umfang,flaeche}:{umfang:number;flaeche:number})=>umfang**2/(4*Math.PI*flaeche)>2.25;
          const kreis=Array.from({length:32*32},(_,j)=>Math.hypot(j%32-16,Math.floor(j/32)-16)<=10);
          assert.ok(!gezackt(moosumrisse(kreis,32)[0]),'Kontrollkreis wird erkannt');
          for(const schwelle of [.1,.35,.5]) {
            const gross=moosumrisse(teile.map(p=>(p.moos??0)>=schwelle),m).slice(0,3);
            assert.ok(gross.length===3 && gross.every(gezackt),'Keine drei glatten Inseln, auch im dichten Kern');
          }
        }
      }
      assert.ok(teile.length*16<=deckeFeld({...f,fein:undefined}).length*32,'Dreiecke je gesamter Dachfläche');
      // Auch bei geschlossenem Kronendach bleibt die Zahl der Polster begrenzt.
      const polster=(d:typeof f)=>{
        let zahl=0;
        dachaufbau(d,(_a,_b,_c,_d,farbe)=>{
          if('#'+farbe.getHexString()===dorf.dachfein.moos) zahl+=_d===_a || _d===_c ? 1 : 2;
        },new Color(),()=>{});
        return zahl;
      };
      const frei=polster(f);
      if(frei) {
        for(const z of [-1,-2]) assert.ok(raumUv.array.some((wert,j)=>j%3===2 && wert===z &&
          rolle.getX((j-2)/3)===4),'Saum und Schulter im Hausnetz');
      }
      zusatzBeiSchatten+=polster({...f,fein:{...f.fein,licht:()=>0}})-frei;
      if(i===1716 && f.ux*f.seite<0) assert.ok(frei>0,'Echte Moospolster im Norden');
      if(i===1716 && f.ux*f.seite>0 && n===240) assert.ok(frei>0,'Echte Moospolster in den Südmulden');
      if(f.luecke) {
        assert.equal(i,1724);
        const loch=f.luecke;
        const spalte=Math.floor(loch.von/b);
        const latten=new Set<number>(), kanten=new Set<number>();
        const quer=(p:number[])=>(p[0]-f.first[0])*f.ux+(p[2]-f.first[2])*f.uz;
        const lauf=(p:number[])=>f.seite*((p[2]-f.first[2])*f.ux-(p[0]-f.first[0])*f.uz);
        const imSchnitt=(u:number,v:number)=>u>loch.von && u<loch.bis && v>loch.nah && v<loch.fern;
        // Ganze Pfannen im alten Rechteck müssen im selben Puffer liegen wie die Nachbarn.
        const nah=pfannensatz(m=>m,true), farbprobe=new Color();
        nah.setze([{x:0,z:0,teile:[],deckung:[f]}],new Vector3(...f.first).addScaledVector(
          new Vector3(f.ux,0,f.uz),f.laenge/2));
        assert.equal(nah.netz.count,teile.length);
        let innen=0;
        teile.forEach(({ort,brand,alter,ablauf,moos},j)=>{
          if(!imSchnitt(quer(ort),lauf(ort))) return;
          innen++;
          nah.netz.getColorAt(j,farbprobe);
          const toene=dorf.dachfein.ton;
          const soll=new Color(toene[0]).lerp(new Color(dorf.dachfein.altton),alter!);
          const abweichung=new Color(toene[brand!]), grund=new Color(toene[0]);
          soll.r+=(abweichung.r-grund.r)*.5;
          soll.g+=(abweichung.g-grund.g)*.5;
          soll.b+=(abweichung.b-grund.b)*.5;
          soll.multiplyScalar(1-.17*ablauf!);
          assert.equal(nah.netz.geometry.getAttribute('aDachmoos').getX(j),moos);
          assert.ok(soll.toArray().every((w,k)=>Math.abs(w-farbprobe.toArray()[k])<1e-6));
        });
        assert.equal(innen,204,'Ganze Pfannen bis zur gestaffelten Bruchkante');
        nah.netz.geometry.dispose();nah.netz.material.dispose();nah.netz.dispose();
        let haut=0;
        const start=Math.abs(f.saat)%Math.max(1,n-dorf.dachfein.spalten);
        for(let j=0;j<position.count;j+=3) {
          if(rolle.getX(j)!==2 || raumUv.getZ(j)>=-.5) continue;
          const p=new Vector3();
          for(let k=j;k<j+3;k++) p.add(new Vector3().fromBufferAttribute(position,k));
          const mitte=p.divideScalar(3).toArray();
          if(!imSchnitt(quer(mitte),lauf(mitte))) continue;
          haut++;
          for(let k=j;k<j+3;k++) {
            const ort=new Vector3().fromBufferAttribute(position,k).toArray();
            assert.ok(Math.abs(raumUv.getX(k)-(quer(ort)/b-start))<.002,'Durchgehende Spalten');
            assert.ok(Math.abs(raumUv.getY(k)-(m-lauf(ort)/(c*t)))<.002,'Durchgehende Reihen');
          }
        }
        assert.equal(haut,72,'Derselbe Dachstoff auf beiden Seiten der 18 angeschnittenen Reihen');
        dachaufbau(f,(a,b,c,d,farbe)=>{
          const normal=new Vector3(...b).sub(new Vector3(...a)).cross(new Vector3(...c).sub(new Vector3(...a)));
          assert.ok(normal.lengthSq()>1e-14);
          if(farbe.getHexString()==='6d5b49' && Math.abs(quer(a)-quer(c))<.001)
            kanten.add(Math.round(100*quer(a)));
        },new Color(),(a,b)=>latten.add(Math.round(100*Math.abs(quer(b)-quer(a)))));
        assert.ok(kanten.size>5 && latten.size>5,'Gestaffelte Schalung und freie Lattenenden');
        let anzahl=0;
        zeichneDeckung([f],0,[],[],[],(a,b,c,d)=>{
          const dreieck=(p:number[],q:number[])=>{
            const x=new Vector3(...a);
            const kreuz=new Vector3(...p).sub(x).cross(new Vector3(...q).sub(x));
            assert.ok(kreuz.lengthSq()>1e-14,'Keine entartete Bruchkante oder Firstkappe');
            anzahl++;
          };
          dreieck(b,c);
          if(d!==a && d!==c) dreieck(c,d); // quadNach, terrain.ts
          for(const [x,,z] of [a,b,c,d]) {
            const v=Math.abs((z-f.first[2])*f.ux-(x-f.first[0])*f.uz);
            assert.ok(v<loch.nah || v>loch.fern,'First- und Traufbruch lassen das Dachloch offen');
          }
        },new Color());
        assert.equal(anzahl,42+16*Math.round(f.laenge/.37));
        const satz=pfannensatz(m=>m);
        const bestand={...f,fein:undefined};
        const alt=deckeFeld(bestand);
        const reserviert=satz.setze([{x:0,z:0,teile:[],deckung:[f,bestand]}],
          new Vector3(...f.first).addScaledVector(new Vector3(f.ux,0,f.uz),f.laenge/2),false,false,alt.length+1);
        assert.equal(reserviert,alt.length);
        assert.equal(satz.netz.count,1,'Letzter Platz des Folgedachs bleibt erhalten');
        satz.netz.geometry.dispose();satz.netz.material.dispose();satz.netz.dispose();
        const u=(p:typeof teile[number])=>(p.ort[0]-f.first[0])*f.ux+(p.ort[2]-f.first[2])*f.uz;
        const reihe=teile.filter(p=>Math.floor(u(p)/b)===spalte);
        assert.ok(reihe.every(p=>p.ort[1]<f.first[1]-f.fall/m && p.ort[1]>f.first[1]-f.fall+f.fall/m),
          'Die beiden Bruchstücke bleiben frei von ganzen Pfannen');
      }
    }
    geo.dispose();
  }
  assert.equal(felder,an ? 36 : 0);
  if(an) assert.equal(new Set(patina.values()).size,7);
  const {netz}=pfannensatz(m=>m,an);
  assert.equal(netz.geometry.index!.count/3,an ? 16 : 32);
  if(an) {
    const p=netz.geometry.attributes.position;
    assert.ok(Math.abs(p.getY(5)-p.getY(13)-.054)<1e-6,'WELLE, Mulde 54 mm unter dem Wulst');
    for(let i=0;i<5;i++) assert.ok(Math.abs(p.getY(4*i+1)-p.getY(4*i)-.026)<1e-6,'Nase über der unteren Reihe');
    assert.ok(dorf.dachfein.versatzM*2<dorf.pfanne.uebergriffM,'Überdeckung auch bei Durchhang und losem Ziegel');
    const normals=netz.geometry.attributes.normal;
    assert.ok(normals.getY(1)>.75 && Math.abs(normals.getY(2))<.001,'Getrennte Rücken- und Tropfnasennormalen');
  }
  netz.geometry.dispose(); netz.material.dispose(); netz.dispose();
  return {haeuser,frei,dreiecke,zusatzBeiSchatten};
}

if (process.argv.includes('--dachprobe')) {
  console.log(JSON.stringify(await dachprobe(process.argv.at(-1)!)));
} else if (process.argv.includes('--vorher')) {
  console.log(JSON.stringify(await festGerechnet(() => bestand(false))));
} else {
  const dach=(wert:string):Awaited<ReturnType<typeof dachprobe>>=>JSON.parse(execFileSync(process.execPath,
    ['--import','tsx',fileURLToPath(import.meta.url),'--dachprobe',wert],{ encoding:'utf8' }).trim().split('\n').at(-1)!);
  const vorgabe=dach(''), fein=dach('dachfein=1');
  assert.deepEqual(vorgabe,dach('dachfein=0'));
  assert.deepEqual(vorgabe.frei,fein.frei,'Freigegebene Häuser, Halle und Block bleiben gleich');
  assert.ok(fein.haeuser.every((summe,i)=>summe!==vorgabe.haeuser[i]));
  assert.ok(fein.dreiecke>vorgabe.dreiecke && fein.dreiecke-vorgabe.dreiecke<60000);
  assert.ok(fein.dreiecke-vorgabe.dreiecke+fein.zusatzBeiSchatten<60000);
  // 86 084 Dreiecke im identischen Kachelsatz der dritten Tafel ohne Kronen.
  assert.ok(fein.dreiecke+fein.zusatzBeiSchatten<=86084+20000);
  // 98 852 Dreiecke im Kachelsatz der vierten Runde ohne Kronen.
  assert.ok(fein.dreiecke+fein.zusatzBeiSchatten<=98852+6000);
  console.log('Dachfelder 36, zusätzliche Dreiecke im Hausnetz',fein.dreiecke-vorgabe.dreiecke);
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
  // werden acht an ihrer ursprünglichen Stelle frei. Haus 507 ist seit D1420
  // das eigens gebaute Putzhaus ohne Teilkörper, seine Regeltür weicht aus.
  const amTeilbau=[410,410,413,506,506,506,509,513];
  assert.ok(verlegt.includes(507));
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
