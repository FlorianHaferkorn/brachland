/** D1724. Die Kartenprobe und der Renderer verwenden dieselbe Auswahl.
 * Keine Sichtkegelannahme: Der ganze Ring einschließlich Sonnenpass zählt. */
import daten from '../../content/wildwuchs.json';
import type { Saumpflanze } from './siedlungssaum.js';
import { baumdatei, istBaum, istGebuesch, istScan, type Modell, type Scan } from './wildmodell.js';
import { fertigstellen, type Wildpflanze } from './wildwuchs.js';

export const stufen=['nah','mittel','fern'] as const;
export type Stufe=typeof stufen[number];
export interface Wildgruppe {
  form:Modell; stufe:Stufe; schatten:boolean; pflanzen:Wildpflanze[];
}

// Indexzahlen des GLB, durch wildmodell.test.ts gegen die Datei geprüft.
const nah:Record<Scan,number>={
  strauch1:1300, strauch4:1137, nessel:799, farn:640, keimling:300, tanne:403, aeste:429, stamm:1476,
};
const hasel={nah:408,mittel:328,fern:248}, faulbaum={nah:462,mittel:390,fern:318};
export const dreieckeJeNetz=(form:Modell, stufe:Stufe)=>istScan(form)
  ? stufe==='nah'?nah[form]:stufe==='mittel'?12:6
  : form==='hasel'?hasel[stufe]
  : form==='faulbaum'?faulbaum[stufe]
  : form==='altgras'?20*3*2
  : form==='brombeere'?4*(3*(stufe==='fern'?2:6)+10*2)
  : form==='holunder'?6*(3*6+16*2)
  : form==='duerr'?1107:baumdatei(form,stufe).dreiecke;

// 16.000 für Efeu, Moos, Keimlinge und Streu am Saum, zusätzlich der volle
// Kronenring D366 (45 m Radius, 0,45 m Raster, 2 Dreiecke pro Karte).
const reserve={dreiecke:86000,aufrufe:5};
const grenzen={dreiecke:814000,aufrufe:40};
export const wildwuchsBudget={dreiecke:grenzen.dreiecke+reserve.dreiecke,aufrufe:grenzen.aufrufe+reserve.aufrufe};
// Selbst bei vollständigem Tausch 4.300 × (16+3) Float32, dazu
// höchstens 512 Karten × 16 Float32. 359.568 Byte vor dem Grundspiel.
export const WILDPLAETZE=4300, KARTEN_JE_BILD=512;
const sicht=daten.sichtM, schritt=2, feld=32;
function reichweite(form:Modell) {
  if(form==='altgras') return daten.ort4.altgrasFernM;
  if(form==='duerr') return sicht.holz;
  if(form==='strauch1'||form==='strauch4'||form==='brombeere') return daten.ort4.rutenFernM;
  if(istBaum(form)) return sicht.baumFern;
  if(form==='stamm'||form==='aeste') return sicht.holz;
  return istGebuesch(form)||form==='tanne'?sicht.strauchFern:sicht.kraut;
}

// Unterholz bleibt bis zum Rand als geschichtete Ansicht erhalten.
// Keimlinge, Unterholz und totes Holz teilen sich so je Form eine
// Grundstufe. Die freie Aufrufreserve gehört den verschiedenen Baumarten.
const letzteStufe=(f:Modell)=>f==='brombeere'?2:(f==='duerr'||!istBaum(f))?1:2;
const grundkosten=(f:Modell)=>dreieckeJeNetz(f,stufen[letzteStufe(f)]);

export function wildindex() {
  const wald=new Map<number,Wildpflanze[]>(), boden=new Map<number,Wildpflanze[]>();
  const bereiche=[[wald,sicht.baumFern],[boden,Math.max(sicht.strauchFern,sicht.holz,sicht.kraut)]] as const;
  const ringe=Array.from({length:Math.ceil(Math.max(...bereiche.map(b=>b[1]))/schritt)},():Wildpflanze[]=>[]);
  function ergaenze(p:Wildpflanze) {
    const flaeche=istBaum(p.form)?wald:boden;
    const k=Math.floor(p.x/feld)*65536+Math.floor(p.z/feld);
    const liste=flaeche.get(k);
    if(liste) liste.push(p); else flaeche.set(k,[p]);
  }

  function* waehle(x:number,z:number,saum:readonly Saumpflanze[]=[]) {
    let anzahl=0;
    const rest=new Map<Modell,number>();
    let mindestkosten=0, zahl=0;
    for(const ring of ringe) ring.length=0;
    for(const [felder,r] of bereiche) for(let i=Math.floor((x-r)/feld);i<=Math.floor((x+r)/feld);i++) {
      for(let j=Math.floor((z-r)/feld);j<=Math.floor((z+r)/feld);j++) {
        const liste=felder.get(i*65536+j);
        if(!liste) continue;
        for(const p of liste) {
          if(++anzahl%32===0) yield;
          const d2=(p.x-x)**2+(p.z-z)**2;
          if(d2>=reichweite(p.form)**2) continue;
          ringe[Math.floor(Math.sqrt(d2)/schritt)].push(p);
          zahl++;
          rest.set(p.form,(rest.get(p.form)??0)+1);
          mindestkosten+=grundkosten(p.form);
        }
      }
    }
    // Nur bei Überfüllung zuerst das entfernteste niedrige Kraut
    // ausdünnen. Die Altbäume gehören nie zu diesem Kontingent.
    let ausgelassen=Math.max(0,zahl-WILDPLAETZE);
    for(const kraut of [true,false]) for(let i=ringe.length-1;i>=0 && zahl>WILDPLAETZE;i--) {
      const ring=ringe[i];
      let n=0;
      for(const p of ring) {
        if(++anzahl%32===0) yield;
        if(zahl<=WILDPLAETZE || istBaum(p.form)===kraut) { ring[n++]=p; continue; }
        zahl--;
        const uebrig=rest.get(p.form)!-1;
        if(uebrig) rest.set(p.form,uebrig); else rest.delete(p.form);
        mindestkosten-=grundkosten(p.form);
      }
      ring.length=n;
    }
    // Zuerst jedem Exemplar einen Fernplatz sichern, dann von innen nach
    // außen aufwerten. Nur bereits benutzte Stufen kosten einen Aufruf.
    // Nur die neuen Strauchformen erhalten die zusätzliche Reserve.
    // Offene Flur und Wald behalten die Stufenwahl der vierten Runde.
    const hecke=(rest.get('brombeere')??0)*dreieckeJeNetz('brombeere','mittel')+(rest.get('holunder')??0)*grundkosten('holunder');
    // Die Stufenauswahl rundet auf ganze Netze. 2.000 Dreiecke Puffer
    // (Setzung) verhindern, dass sie den Gewinn sofort wieder auffüllt.
    const dreieckLimit=Math.min(grenzen.dreiecke,614000+hecke)-(rest.has('altgras')?2000:0);
    const aufrufLimit=Math.min(grenzen.aufrufe,35+2*Number(rest.has('brombeere'))+Number(rest.has('holunder'))+Number(rest.has('altgras')));
    const gruppen=new Map<string,Wildgruppe>();
    let aufrufe=0, dreiecke=0, offen=rest.size;
    for(let i=0;i<ringe.length;i++) for(const p of ringe[i]) {
      if(++anzahl%32===0) yield;
      const f=p.form, d=i*schritt, baum=istBaum(f), letzte=letzteStufe(f), weit=f+stufen[letzte];
      const n=rest.get(f)!-1;
      rest.set(f,n);
      if(!n && !gruppen.has(weit)) offen--;
      mindestkosten-=grundkosten(f);
      // Eine gescannte Rute hat bis zu 1.300 Dreiecke. Im dichten Horst
      // zeitiger auf dieselben sechs gebackenen Schnitte wechseln.
      const nahBis=baum?sicht.baumNah:daten.ort4.scanNahM;
      let gesetzt=false;
      const einfach=(f==='duerr'||istGebuesch(f)||f==='altgras'||f==='aeste'||f==='keimling'||f==='farn'||f==='tanne');
      const erste=f==='brombeere' && d<daten.ort4.rutenMittelM?1:einfach?letzte:d<nahBis?0:d<sicht.baumMittel?1:letzte;
      for(let k=erste;k<=letzte;k++) {
        const stufe=stufen[k], schatten=baum && k===0, paesse=schatten?2:1;
        const id=f+stufe;
        let gruppe=gruppen.get(id);
        const kosten=dreieckeJeNetz(f,stufe)*paesse;
        const neu=gruppe?0:paesse;
        const ersetzt=k===letzte && !gruppe && n>0?1:0;
        if(aufrufe+neu+offen-ersetzt>aufrufLimit) continue;
        if(dreiecke+kosten+(k===letzte?0:mindestkosten)>dreieckLimit) continue;
        if(!gruppe) gruppen.set(id,gruppe={form:f,stufe,schatten,pflanzen:[]});
        gruppe.pflanzen.push(p);
        offen-=ersetzt;
        dreiecke+=kosten; aufrufe+=neu;
        gesetzt=true;
        break;
      }
      if(!gesetzt) ausgelassen++;
    }
    // Ein ortsfestes Netz. Erst nach der unveränderten Bestandswahl buchen,
    // nie einen Baum, einen Schatten oder eine Nahstufe dafür verdrängen.
    let mitSaum=false;
    if(saum.some(p=>(p.x-x)**2+(p.z-z)**2<daten.ort4.rutenFernM**2)) {
      const kosten=saum.reduce((s,p)=>s+(typeof p.form==='number'?8:dreieckeJeNetz(p.form,'mittel')),0);
      if(aufrufe<grenzen.aufrufe && dreiecke+kosten<=grenzen.dreiecke) {
        mitSaum=true;
        aufrufe++;
        dreiecke+=kosten;
      } else ausgelassen+=saum.length;
    }
    return {gruppen:[...gruppen.values()],dreiecke,aufrufe,ausgelassen,mitSaum};
  }
  return {waehle,ergaenze};
}

export function wildsicht(pflanzen:readonly Wildpflanze[],saum?:readonly Saumpflanze[]) {
  const index=wildindex();
  for(const p of pflanzen) index.ergaenze(p);
  return (x:number,z:number)=>fertigstellen(index.waehle(x,z,saum));
}

export function wildwuchsKosten(pflanzen:readonly Wildpflanze[],x:number,z:number,saum?:readonly Saumpflanze[]) {
  const {gruppen,...kosten}=wildsicht(pflanzen,saum)(x,z);
  const anzahl=stufen.map(stufe=>gruppen.reduce((s,g)=>s+(g.stufe===stufe?g.pflanzen.length:0),0));
  return {...kosten,anzahl,mitReserve:{dreiecke:kosten.dreiecke+reserve.dreiecke,aufrufe:kosten.aufrufe+reserve.aufrufe}};
}
