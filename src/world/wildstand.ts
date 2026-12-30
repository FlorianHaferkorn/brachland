/** D1724. Dieselben Daten für den Spielstart und die Wegprüfung. */
import daten from '../../content/wildwuchs.json';
import { istBaum, scanvorlage } from './wildmodell.js';
import { altgras } from './ortsgehoelz.js';
import { haussaum, hofkanten, type Saumpflanze } from './siedlungssaum.js';
import milbinger from '../../content/milbinger-substanz.json';
import { BEWOHNER, FRAGMENTE, ORTE, REVIERKARTEN, nachMetern, regentOrt } from '../data/inhalte.js';
import type { Region, Wildboden } from '../data/schema.js';
import { ankunft } from '../spiel/region.js';
import { WEG } from '../spiel/lehrstrecke.js';
import { stammabstand, SPIELER_RADIUS } from '../spieler/kollision.js';
import { hofwuchs } from './wirtshof.js';
import { einfahrtwuchs, aufDecke } from './hofzufahrt.js';
import { gesperrt } from './bauwerke.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Weltdaten } from './osm.js';
import type { PropInstanz } from './props.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';
import { MASSSTAB } from './terrain.js';
import type { Vorkommen } from './vorkommen.js';
import { baueWildwechsel, type Wildziele } from './wildwechsel.js';
import { baumRaster, kronenlicht, streuBaeume } from './streukarten.js';
import { istMoorgehoelz, torfsperre } from './torfstadel.js';
import { TORFSTADEL_AN } from './echt.js';
import { baueBrachensaum } from './brachensaum.js';
import { trittflaeche } from './trittflaeche.js';
import { bereiteWildwuchs, fertigstellen, graslicht, strauchsaum, type Wildpflanze } from './wildwuchs.js';

/** Beetmaße und Achse wie in milbingersubstanz.ts. Der halbe Meter
 * Arbeitsraum umfasst auch die auskragenden Rankhilfen. */
function beet(x:number,z:number) {
  const [ax,az,tx,tz]=milbinger.achse;
  const s=(x-ax)*tx+(z-az)*tz, q=(z-az)*tx-(x-ax)*tz;
  if(Math.abs(q)>40) return false;
  return milbinger.gaerten.some(({beet:b})=>Math.abs(s-b.station)<b.breite/2+.5 && Math.abs(q-b.quer)<b.laenge/2+.5);
}

export function wildstart(region:Region, welt:Weltdaten, feld:HoehenFeld, bestand:PropInstanz[],
  vorkommen:readonly Vorkommen[], strassen?:Strassenwuchsfeld, schutz?: (x:number,z:number)=>boolean,
  lager:readonly {x:number;z:number}[]=[], karte?:Wildboden) {
  const meter=(p:readonly [number,number])=>nachMetern(p,welt.bbox);
  const orte=[...ORTE.values()].filter(o=>o.region===region.id);
  const kampf=(region.verborgeneOrte??[]).map(o=>meter(o.ort));
  const regent=regentOrt(region.regent,welt.bbox);
  if(regent) kampf.push(regent);
  for(const l of lager) kampf.push([l.x,l.z]);
  if(WEG.region===region.id) for(const s of WEG.stationen) if(s.gegner?.length) kampf.push(meter(s.ort));
  const gaenge:[number,number][][]=[];
  for(const o of orte) if(o.gang) {
    const [x,z]=meter(o.ort), blick=(o.blick??0)*Math.PI/180;
    gaenge.push([[x,z],[x-o.gang*Math.sin(blick),z-o.gang*Math.cos(blick)]]);
  }
  for(const b of BEWOHNER.values()) if(orte.some(o=>o.id===b.ort)) for(const weg of b.wege)
    gaenge.push([b.plaetze[weg.von].ort,...weg.punkte,b.plaetze[weg.nach].ort].map(meter));
  const ziele:Wildziele={orte,kampf,gaenge,
    reviere:REVIERKARTEN.find(k=>k.region===region.id)?.reviere??[],
    funde:[...FRAGMENTE.values()].filter(f=>f.region===region.id).map(f=>meter(f.ort))
      .concat(region.nachbarn.map(n=>ankunft(region,n.region,feld.breiteMeter,feld.tiefeMeter)))
      .concat(WEG.region===region.id?[meter(WEG.start.ort)]:[]),
    vorkommen:vorkommen.map(v=>[v.position[0],v.position[2]]),
  };
  const frei=baueWildwechsel(welt,ziele);
  const wild=bereiteWildwuchs({feld,frei,bewohnt:orte.map(o=>meter(o.ort)),
    boden:(x,z)=>hoeheAufFlaeche(feld,x,z),
    seehoehe:y=>welt.hoeheMin+y*MASSSTAB.stauchung/MASSSTAB.ueberhoehung,
    strasse:(x,z)=>strassen?.probe(x,z)?.rand??Infinity,
    einfahrt:(x,z)=>{
      const rand=strassen?.probe(x,z);
      // Die Wurzel sitzt im Boden unter der gebrochenen Decke.
      return !!rand && welt.wege[rand.wegIndex].art==='service' && rand.strauch>0 && rand.gras>0;
    },
    schutz:(x,z)=>gesperrt(x,z,'props') || !!schutz?.(x,z) || (region.id==='oental'
      && (beet(x,z) || !!hofwuchs(x,z) || !!einfahrtwuchs(x,z) || aufDecke(x,z))) || !!torfsperre(x,z),
    altradius:p=>stammabstand(p.art==='laubbaum'?'laubbaum':'nadelbaum',p.skalierung)-SPIELER_RADIUS,
  },bestand,karte);
  const baeume=streuBaeume(TORFSTADEL_AN && region.id==='fahlmoos'
    ? wild.bestand.filter(p=>!istMoorgehoelz(p)) : wild.bestand);
  const raster=baumRaster(baeume);
  const kanten=region.id==='oental'?hofkanten(welt,meter):undefined;
  const saum:Saumpflanze[]=[];
  let angelegt=false;
  raster.wechsel=frei.wechsel;
  raster.hauswiese=wild.hauswiese;
  const straeucher=new Map<number,Wildpflanze[]>();
  raster.dickicht=strauchsaum([],straeucher);
  raster.saatBereit=false;
  raster.brache=baueBrachensaum(orte.map(o=>meter(o.ort)),frei,feld,trittflaeche(feld).hoehe,strassen);
  function* erweitere(x?:number,z?:number,radius?:number,unterholz?:number) {
    const neu=yield* wild.sae(x,z,radius,unterholz);
    for(let i=0;i<neu.kronen.length;i+=16) {
      baumRaster(neu.kronen.slice(i,i+16),raster);
      yield;
    }
    const pflanzen:Wildpflanze[]=[];
    for(let i=0;i<neu.pflanzen.length;i+=32) {
      const teil=neu.pflanzen.slice(i,i+32), von=pflanzen.length;
      strauchsaum(teil,straeucher);
      for(const p of teil) {
        if(p.art==='gras'||p.art==='goldrute'||p.art==='schilf') {
          const licht=kronenlicht(raster,p.x,p.z);
          if(p.form==='altgras' && licht<daten.ort4.altgrasLicht) {
            // D1727. Wo den Halmen das Licht fehlt, schließt Farn den Boden. Die
            // zufällige Drehung des Horsts entscheidet, daher ohne neuen Zufallszug.
            const los=(p.drehung*7.31%1+1)%1;
            if(los>=daten.ort4.farnAnteil) continue;
            const f=scanvorlage('farn',daten.scan.farn[0]*(.8+.45*los/daten.ort4.farnAnteil));
            if(!frei.amSockelGesperrt(p.x,p.z,f.radius)) pflanzen.push({...p,...f,art:'farn',drehung:los*97});
            continue;
          }
          if(!graslicht(licht)) continue;
          if(p.form==='altgras') {
            p.faktor=Math.max(.8,altgras(p.x,p.z,licht)/p.hoehe);
            p.hoehe*=p.faktor;
            p.radius*=p.faktor;
          }
        }
        // Unter dem Kronenschirm wechseln die Staudenhorste zu Farn.
        // Der größere Wedelkreis muss noch vollständig neben den Wegen liegen.
        if(p.art==='nessel' && kronenlicht(raster,p.x,p.z)<daten.ort4.farnLicht) {
          const f=scanvorlage('farn',daten.scan.farn[0]*p.faktor);
          if(!frei.amSockelGesperrt(p.x,p.z,f.radius)) {
            pflanzen.push({...p,...f,art:'farn'});
            continue;
          }
        }
        pflanzen.push(p);
      }
      for(let k=von;k<pflanzen.length;k++) {
        const p=pflanzen[k];
        if(!istBaum(p.form)) p.licht=kronenlicht(raster,p.x,p.z);
      }
      yield;
    }
    if(kanten && !angelegt && (x===undefined || z===undefined ||
      Math.hypot(x-kanten.a[0],z-kanten.a[1])<=(unterholz??radius??Infinity))) {
      const gruppe=yield* haussaum(kanten,wild.saumplan,wild.saumfrei,
        (u,v)=>hoeheAufFlaeche(feld,u,v),(u,v)=>kronenlicht(raster,u,v));
      saum.push(...gruppe);
      angelegt=true;
    }
    raster.saatBereit=true;
    return {...neu,pflanzen};
  }
  return {...wild,raster,ziele,erweitere,saum};
}

/** Die Kartenprobe wertet alle Scheiben ohne Bildfrist aus. */
export function wildstand(...args:Parameters<typeof wildstart>) {
  const basis=wildstart(...args);
  return {...basis,...fertigstellen(basis.erweitere())};
}
