/** D1722–1724. Sukzession in Weltmetern. Derselbe Bestand speist Bild, Licht und Kollision. */
import daten from '../../content/wildwuchs.json';
import { Wildwuchsplan, type Wildboden } from '../data/schema.js';
import type { PropInstanz } from './props.js';
import type { HoehenFeld } from './lod.js';
import type { baueWildwechsel } from './wildwechsel.js';
import { baumvorlage, holzauflage, istGebuesch, scanvorlage, type Modell, type Scan } from './wildmodell.js';
import { ortsbaum, ortshorst } from './ortsgehoelz.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { WINDRICHTUNG } from '../engine/windphysik.js';

const w = Wildwuchsplan.parse(daten);
const e = w.ereignisse, bewuchs = w.bewuchs;
type Gesellschaft = keyof typeof w.gesellschaften;
type Baum = typeof w.gesellschaften.hang.baeume[number];
type Kraut = keyof typeof w.unterwuchsM;
type Punkt = readonly [number, number];
export type Stamm = [x:number, z:number, radius:number];
export interface Wildpflanze {
  art: Baum | Kraut | 'hasel' | 'faulbaum' | 'duerr' | 'totholz' | 'wurf' | 'nessel' | 'keimling' | 'aeste';
  form: Modell; faktor: number;
  rolle?: number; versatz?: number;
  /** Anteil des Freilandlichts am Standort, für die Durchleuchtung der Schattenblätter. */
  licht?: number;
  x: number; y: number; z: number;
  /** Ab Wurzel, bei Bruchholz Schaftlänge. Radius am Stamm, sonst halbe Breite. */
  hoehe: number; radius: number; drehung: number; neigung: number;
}
export interface Wildgrund {
  feld: Pick<HoehenFeld,'breiteMeter'|'tiefeMeter'|'biom'|'hoehe'|'wasserTiefe'|'nass'|'hausplanum'|'trittweg'>;
  boden: (x:number,z:number) => number;
  seehoehe: (y:number) => number;
  bewohnt: readonly Punkt[];
  frei: ReturnType<typeof baueWildwechsel>;
  schutz: (x:number,z:number) => boolean;
  strasse: (x:number,z:number) => number;
  /** Aufgebrochener Rand einer aufgegebenen Zufahrt, außerhalb des freien Querschnitts. */
  einfahrt?: (x:number,z:number) => boolean;
  altradius: (p:PropInstanz) => number;
}

export const wildwuchsAn = (suche: URLSearchParams) => suche.get('wildwuchs') === '1';
export const WILDWUCHS_AN = typeof location !== 'undefined' && wildwuchsAn(new URLSearchParams(location.search));
const einheit = (x:number) => Math.min(1,Math.max(0,x));
const mische = ([a,b]:readonly number[],t:number) => a+(b-a)*t;
const weich = (t:number) => einheit(t)**2*(3-2*einheit(t));
const saat = (i:number,j:number) => Math.imul(i,374761393) ^ Math.imul(j,668265263) ^ w.saat;
const winkel = 2*Math.PI;
const windwinkel = Math.atan2(-WINDRICHTUNG[1],WINDRICHTUNG[0]);
export function pflegemass(d:number) {
  const rand = weich((d-w.saumM)/(w.pflegeM-w.saumM));
  const alter = einheit((d-w.pflegeM)/(w.waldM-w.pflegeM));
  return {zone:d<w.pflegeM ? 0 : d<w.waldM ? 1 : 2, rand, alter,
    dickicht:rand*(bewuchs.saum+(1-bewuchs.saum)*weich(alter)), wald:weich(alter)};
}

/** Anteil des diffusen Freilandlichts. Durchlässigkeiten übereinanderliegender
 * Kronen multiplizieren sich. Senkrechte Projektion, kein gerichteter Schatten. */
export function restlicht(kronen:readonly {x:number; z:number; krone:number}[],x:number,z:number) {
  let licht=1;
  for (const k of kronen) {
    const d2=(x-k.x)**2+(z-k.z)**2;
    if (d2 >= (k.krone+w.kronenrandM/2)**2) continue;
    const deckung=weich(.5+(k.krone-Math.sqrt(d2))/w.kronenrandM);
    licht*=1-(1-w.durchlass)*deckung;
  }
  return licht;
}
export function graslicht(licht:number) {
  return licht<w.lichtgrenze ? 0 : weich((licht-w.lichtgrenze)/(1-w.lichtgrenze));
}

/** Höhere Pionierbäume nur an den vom Hausbau nachgewiesenen Dachöffnungen. */
export function dachkrone(frei:number,abstand:number,anteil:number) {
  return abstand>=w.waldM && frei>0 ? Math.max(0,mische(w.dachM,anteil)-frei) : 0;
}

interface Windwurf { x:number; z:number; dx:number; dz:number }
function ereignisse(breite:number,tiefe:number) {
  const gaenge=new Map<number,Windwurf[]>(), orte:{x:number;z:number;art:'wurf'|'riese'|'gruppe'|'hof';richtung:number}[]=[];
  const id=(x:number,z:number)=>Math.floor(x/e.rasterM)*65536+Math.floor(z/e.rasterM);
  for (let i=-Math.ceil(breite/2/e.rasterM); i<breite/2/e.rasterM; i++)
    for (let j=-Math.ceil(tiefe/2/e.rasterM); j<tiefe/2/e.rasterM; j++) {
      const r=mulberry(saat(i,j)+1), x=(i+r())*e.rasterM, z=(j+r())*e.rasterM;
      const richtung=winkel*r(), anteil=r();
      if (anteil>=e.wurf+e.riese+e.gruppe) continue;
      const art=anteil<e.wurf?'wurf':anteil<e.wurf+e.riese?'riese':'gruppe';
      orte.push({x,z,art,richtung});
      if (art!=='wurf') continue;
      const g={x,z,dx:Math.cos(richtung),dz:-Math.sin(richtung)};
      for(let u=i-1;u<=i+1;u++) for(let v=j-1;v<=j+1;v++) {
        const k=u*65536+v, liste=gaenge.get(k);
        if(liste) liste.push(g); else gaenge.set(k,[g]);
      }
    }
  function gasse(x:number,z:number) {
    return gaenge.get(id(x,z))?.some(g=>Math.abs((x-g.x)*g.dx+(z-g.z)*g.dz)<e.wurflaengeM/2
      && Math.abs((x-g.x)*g.dz-(z-g.z)*g.dx)<e.wurfbreiteM/2) ?? false;
  }
  return {orte,gasse};
}

export function bereiteWildwuchs(grund:Wildgrund, vorher:readonly PropInstanz[], karte?:Wildboden) {
  const {feld,boden,bewohnt,frei,schutz,strasse}=grund;
  const {breiteMeter:breite,tiefeMeter:tiefe,hoehe,biom,nass}=feld;
  const innen=(x:number,z:number)=>Math.abs(x)<breite/2 && Math.abs(z)<tiefe/2;
  const abstand=(x:number,z:number)=>{
    let q=Infinity;
    for(const [a,b] of bewohnt) q=Math.min(q,(x-a)**2+(z-b)**2);
    return Math.sqrt(q);
  };
  const hang=Math.tan(w.hangGrad*Math.PI/180);
  const trocken=(x:number,z:number)=>innen(x,z) && !schutz(x,z) && (feld.trittweg?.deckung(x,z)??0)<=.25
    && feld.wasserTiefe(x,z)<=w.wasserM && biom(x,z)!=='wasser';
  const halt=(x:number,z:number)=>Math.hypot(hoehe(x+.5,z)-hoehe(x-.5,z),hoehe(x,z+.5)-hoehe(x,z-.5))<=hang;
  const {orte,gasse}=ereignisse(breite,tiefe);
  const m=w.rasterM, nx=Math.floor(breite/m), nz=Math.floor(tiefe/m);
  const basis=(i:number,j:number)=>i+j*nx;
  const start=(i:number,n:number)=>(i-n/2)*m;
  const zelle=(x:number,z:number)=>{
    const i=Math.floor(x/m+nx/2), j=Math.floor(z/m+nz/2);
    return i<0 || j<0 || i>=nx || j>=nz ? -1 : basis(i,j);
  };
  const arten:(Gesellschaft|undefined)[]=new Array(nx*nz);
  const ortsnah=new Uint8Array(nx*nz);
  if(karte) {
    if(karte.saat!==w.saat || karte.rasterM!==m || karte.nx!==nx || karte.nz!==nz)
      throw Error('Wildboden passt nicht zur Region');
    const codes=atob(karte.folge);
    for(let i=0;i<arten.length;i++) {
      const code=codes.charCodeAt(i>>1)>>((i&1)*4);
      arten[i]=klassen[(code&7)-1];
      ortsnah[i]=(code>>3)&1;
    }
  } else {
    const wert=new Float32Array(nx*nz), offen:number[]=[];
    // Die Rangfolge bevorzugt trockene Kuppen und vormals freie Flur. Auf
    // Waldlagen und an Häusern bleibt der Nutzungswechsel erkennbar.
    let land=0;
    for(let i=0;i<nx;i++) for(let j=0;j<nz;j++) {
      const k=basis(i,j), x=start(i,nx)+m/2, z=start(j,nz)+m/2, b=biom(x,z);
      if(b==='fels'||b==='wasser'||b==='moor'||!trocken(x,z)||!halt(x,z)) continue;
      const y=hoehe(x,z), a=w.uferM, nord=hoehe(x,z-a), sued=hoehe(x,z+a);
      const mulde=(nord+sued+hoehe(x-a,z)+hoehe(x+a,z))/4-y;
      const feucht=nass(x,z)>0 || nass(x-a,z)>0 || nass(x+a,z)>0 || nass(x,z-a)>0 || nass(x,z+a)>0
        || (mulde>w.senkeM && Math.abs(nord-sued)<a*.35);
      const wand=feld.hausplanum?.wandabstand(x,z)??Infinity, weg=strasse(x,z);
      const dorf=b==='siedlung'||b==='industrie'||b==='ruine'||wand<2*m;
      const lage=wertrauschen(x/w.bestandM,z/w.bestandM,w.saat);
      const saum=wertrauschen(x/w.gruppeM,z/w.gruppeM,w.saat+1);
      const sonne=nord>sued || (feld.hausplanum?.wandabstand(x,z-m)??Infinity)<wand;
      arten[k]=feucht?'aue':weg<m*.5 || b==='industrie'?'schotter':
        b==='ruine'||(dorf && sonne && saum>.44)?'schutt':dorf?'garten':
        grund.seehoehe(y)>w.hochlageM || (b==='wald' && lage>.4) || (biom(x+m,z)==='wald' && saum>.55)?'anflug':'hang';
      ortsnah[k]=dorf?1:0;
      land++;
      if(!feucht && !dorf && weg>0) {
        wert[k]=lage+.25*saum-.18*einheit(mulde/w.senkeM)+(b==='wiese'||b==='acker' ? .27 : 0)
          +(frei.wechsel(x,z,m/2) ? .12 : 0);
        offen.push(k);
      }
    }
    offen.sort((a,b)=>wert[b]-wert[a]);
    for(let i=0;i<Math.min(offen.length,Math.round(land*w.lichtung));i++) arten[offen[i]]='lichtung';

  }

  const alt:Stamm[]=[];
  const umkreis=new Map<number,Stamm[]>(), ab=w.stammabstandM;
  const fach=(x:number,z:number)=>Math.floor(x/ab)*65536+Math.floor(z/ab);
  function merke(p:Stamm) {
    const k=fach(p[0],p[1]), liste=umkreis.get(k);
    if(liste) liste.push(p); else umkreis.set(k,[p]);
  }
  function nachbar(x:number,z:number,suche=ab,mitRadius=false) {
    const k=fach(x,z);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const liste=umkreis.get(k+i*65536+j);
      if(liste) for(const p of liste) if((p[0]-x)**2+(p[1]-z)**2<(mitRadius?(suche+p[2])**2:suche*suche)) return p;
    }
  }
  let zuvor=0;
  const bestand=vorher.filter(p=>{
    const [x,,z]=p.position;
    if(p.art!=='laubbaum' && p.art!=='nadelbaum') return p.art!=='busch'||!frei.gesperrt(x,z,p.skalierung);
    zuvor++;
    const r=grund.altradius(p);
    if(frei.gesperrt(x,z,r)||arten[zelle(x,z)]==='lichtung'||gasse(x,z)) return false;
    const stamm:Stamm=[x,z,r];
    alt.push(stamm); merke(stamm);
    return true;
  });
  // Jede Saatzelle nur einmal. Die Frist darf eine Zufallsfolge unterbrechen,
  // aber weder neu beginnen noch bereits stehende Stämme verschieben.
  const besucht=new Uint8Array(nx*nz), fertig=new Set<object>();
  // Bei Saat in umgekehrter Richtung bleibt die Konkurrenz am Zellrand
  // gleich entschieden. Nur verworfene Würfe aus anderen Zellen merken.
  const konkurrenz=new Set(karte?.konkurrenz);
  const neu=new WeakSet<Stamm>();
  function* sae(mx=0,mz=0,radius=Infinity,unterholz=radius) {
    const erreicht=(x:number,z:number,rand=0)=>Math.max(Math.abs(x-mx),Math.abs(z-mz))<=unterholz+rand;
    let schritte=0;
    const pflanzen:Wildpflanze[]=[], staemme:Stamm[]=[];
    const kronen:{x:number;z:number;krone:number;nadel:boolean}[]=[];
    function baum(art:Baum,x:number,z:number,h:number,drehung:number,wurf?:number) {
      if(wurf!==undefined && konkurrenz.has(wurf)) return;
      const nebenan=nachbar(x,z);
      if(nebenan) {
        if(wurf!==undefined && neu.has(nebenan) && zelle(nebenan[0],nebenan[1])!==zelle(x,z))
          konkurrenz.add(wurf);
        return;
      }
      const mischung=wurf!==undefined && ortsnah[zelle(x,z)] && abstand(x,z)>=w.pflegeM
        ? ortsbaum(w.ort4,wurf^w.saat,h):undefined;
      const vorlage=mischung??baumvorlage(art,h,drehung/winkel), r=vorlage.radius;
      if(mischung) { art=mischung.art; drehung=mischung.drehung; }
      if(gasse(x,z)||frei.durchblick(x,z,r)||frei.gesperrt(x,z,r)||!trocken(x,z)||!halt(x,z)) return;
      const stamm:Stamm=[x,z,r], nadel=art==='fichte';
      merke(stamm); neu.add(stamm);
      if(mischung?.form==='jungmoorbirke') {
        // D1727. Stangenholz bis Mannshöhe über dem Kopf: Faulbaum aus D543 mit
        // echten Zweigblättern statt der groben Kronenkarten der Jungbirke.
        // Biegsame Ruten ohne Stammkollision, wie Hasel und Holunder.
        const hoehe=mische(w.ort4.faulbaumM,einheit((mischung.hoehe-w.jungM[0])/(w.jungM[1]-w.jungM[0])));
        const radius=hoehe*w.ort4.faulbaumRadius;
        if(!frei.gesperrt(x,z,radius)) pflanzen.push({art:'faulbaum',form:'faulbaum',x,y:boden(x,z),z,
          hoehe,radius,drehung,neigung:0,faktor:hoehe/w.ort4.faulbaumVorlageM});
        return;
      }
      staemme.push(stamm);
      const breite=vorlage.form.includes('birke')?daten.kronenbreite.birke:1;
      const neigung=mischung?.neigung??0, duerr=vorlage.form==='duerr';
      // Mittelpunkt der Blattmasse bei 2/3 der Achslänge (Setzung).
      const seitlich=vorlage.hoehe*(2/3)*Math.sin(neigung);
      if(!duerr) kronen.push({x:seitlich?x-seitlich*Math.cos(drehung):x,z:seitlich?z+seitlich*Math.sin(drehung):z,
        nadel,krone:vorlage.hoehe*breite*(nadel?w.nadelRadius:w.laubRadius)});
      pflanzen.push({...vorlage,art:duerr?'duerr':art,x,y:boden(x,z),z,drehung,neigung});
    }

    const flaeche=Object.fromEntries(Object.keys(w.gesellschaften).map(a=>[a,[0,0,0]])) as Record<Gesellschaft,number[]>;
    const wuerfe=(n:number,r:()=>number)=>Math.floor(n+r());
    for(const ort of orte) {
      if(++schritte%64===0) yield;
      if(ort.art!=='riese' || fertig.has(ort)) continue;
      fertig.add(ort);
      yield;
      const {x,z,richtung}=ort;
      if(!innen(x,z)||abstand(x,z)<w.waldM) continue;
      const art=arten[zelle(x,z)];
      if(art && art!=='lichtung') baum(art==='anflug'?'fichte':'ahorn',x,z,mische(w.rieseM,richtung/winkel),richtung);
    }
    const von=(x:number,n:number)=>Math.max(0,Math.floor((x-radius)/m+n/2));
    const bis=(x:number,n:number)=>Math.min(n,Math.ceil((x+radius)/m+n/2));
    for(let i=von(mx,nx);i<bis(mx,nx);i++) for(let j=von(mz,nz);j<bis(mz,nz);j++) {
      const k=basis(i,j), art=arten[k];
      if(++schritte%64===0) yield;
      if(!art || besucht[k]===2) continue;
      const x0=start(i,nx), z0=start(j,nz), x=x0+m/2,z=z0+m/2;
      const mitKraut=Math.max(Math.abs(x-mx),Math.abs(z-mz))<=unterholz+m/2;
      const nurKraut=besucht[k]===1;
      if(nurKraut && !mitKraut) continue;
      besucht[k]=mitKraut?2:1;
      yield;
      const r=mulberry(saat(i,j)), d=abstand(x,z), p=pflegemass(d), g=w.gesellschaften[art];
      flaeche[art][p.zone]+=m*m;
      const gruppe=wertrauschen(x/w.gruppeM,z/w.gruppeM,w.saat+2);
      const alter=mische(g.alter,gruppe);
      const wahl=wertrauschen(x/w.gruppeM,z/w.gruppeM,w.saat+3);
      const hektar=m*m/10000;
      // In bereits bestockten Wäldern Lücken ergänzen. Dichtester Nachwuchs in Höfen.
      const anteil=ortsnah[k] ? 1 : (art==='aue'||art==='schotter') ? bewuchs.waldrand
        : biom(x,z)==='wald' ? bewuchs.forst : bewuchs.flur;
      const dichte=mische([bewuchs.jung,1],p.wald);
      const n=wuerfe(hektar*(p.zone===0?w.obstJeHa:g.staemme*anteil*dichte),r);
      // Am später erreichten Krautring dieselbe Zufallsfolge bis zu
      // den Horsten durchlaufen, aber keine Bäume zweimal eintragen.
      for(let t=0;t<n;t++) {
        const u=x0+r()*m,v=z0+r()*m, dist=abstand(u,v), a=pflegemass(dist);
        if(!a.zone) {
          if(p.zone===0 && (art==='garten'||biom(u,v)==='wiese') && strasse(u,v)>0) {
            const h=mische(w.obstM,r()), winkelY=r()*winkel;
            if(!nurKraut) baum('obst',u,v,h,winkelY,t*nx*nz+k);
          }
          continue;
        }
        if(!g.baeume.length || (a.zone<2 && strasse(u,v)<0)) continue;
        const sorte=g.baeume[Math.floor((wahl*.72+r()*.28)*g.baeume.length)];
        const reife=einheit(alter+.21*(r()-.5));
        // Die Kohorte erreicht am Übergang von beiden Seiten 12 m.
        const h=a.zone===1?mische(w.jungM,a.alter+(.5-reife)*a.alter*(a.alter-1)*2)
          :mische(w.hochM,reife*weich((dist-w.waldM)/w.bestandM));
        const winkelY=r()*winkel;
        if(!nurKraut) baum(sorte,u,v,h,winkelY,t*nx*nz+k);
      }
      if(!mitKraut) continue;
      // D1724. Eigener Zufallsstrom und gemeinsame Flecken mit der
      // niedrigen Narbe. Horste in kleinen Gruppen, dazwischen Stauden.
      // Nur außerhalb von Pflegezone, Wandstreifen, Wegen und Spielzielen.
      if(ortsnah[k] && d+m>=w.pflegeM) {
        const ort=w.ort4, los=mulberry(saat(i,j)+1724);
        const gruppen=wuerfe(hektar*ort.altgrasJeHa/ort.triebe,los);
        for(let l=0;l<gruppen;l++) {
          yield;
          const a=x0+los()*m,b=z0+los()*m;
          for(let t=0;t<ort.triebe;t++) {
            const u=a+(los()-.5)*ort.horstM[1]*2,v=b+(los()-.5)*ort.horstM[1]*2;
            const staude=los()<ort.staudenAnteil;
            const vorlage=staude?scanvorlage('nessel',mische(w.dickicht.nesselM,los()))
              :{form:'altgras' as const,faktor:1,hoehe:ort.wieseM[1],radius:ort.altgrasRadiusM};
            const drehung=staude?winkel*los():windwinkel+(los()-.5)*Math.PI/2;
            // D1727. Weiches Kraut reicht bis an den Sockel, nur Tritt, Wege und Lager bleiben frei.
            if(!hauswiese(u,v)||frei.amSockelGesperrt(u,v,vorlage.radius)||strasse(u,v)<vorlage.radius
              || !trocken(u,v)||!halt(u,v)) continue;
            pflanzen.push({...vorlage,art:staude?'nessel':'gras',x:u,y:boden(u,v),z:v,drehung,neigung:0});
          }
        }
      }
      const horste=wuerfe(hektar*g.horste*p.dickicht*(ortsnah[k]?1:art==='aue'?bewuchs.aue:bewuchs.kraut),r);
      for(let t=0;t<horste;t++) {
        yield;
        const u=x0+r()*m,v=z0+r()*m;
        const sorte=g.boden[Math.floor((wahl*.61+r()*.39)*g.boden.length)];
        const hecke=sorte==='thuja'||sorte==='hainbuche';
        const laenge=hecke?bewuchs.heckenlaenge:1, drehung=hecke?Math.round(wahl*2)*Math.PI/2:r()*winkel;
        const h=mische(w.unterwuchsM[sorte]!,einheit(gruppe*.74+.26*r()));
        for(let l=0;l<laenge;l++) {
          const a=u+l*bewuchs.heckenschrittM*Math.cos(drehung), z1=v-l*bewuchs.heckenschrittM*Math.sin(drehung);
          const rand=pflegemass(abstand(a,z1));
          if(!rand.rand || (rand.zone<2 && strasse(a,z1)<0) || !trocken(a,z1)) continue;
          const verbiss=art==='lichtung' && frei.wechsel(a,z1,m*.25);
          const ziel=h*(.55+.45*rand.rand)*(verbiss?bewuchs.verbiss:1);
          // Standortnamen bleiben erhalten. Nur vorhandene Vorlagen zeichnen,
          // auch wenn diese eine andere Art der Gesellschaft vertreten.
          // D1727. Im Ort überwächst Hasel die alten Thujahecken (Zielbild siedlung-1).
          const form:Scan=sorte==='thuja'?ortsnah[k]?'strauch1':'tanne'
            :sorte==='farn'||sorte==='pestwurz'?'farn'
            :sorte==='schilf'||sorte==='goldrute'||sorte==='gras'?verbiss?'keimling':'nessel'
            :sorte==='brombeere'||sorte==='rose'?'strauch4':'strauch1';
          const vorlage=scanvorlage(form,ziel);
          if(frei.gesperrt(a,z1,vorlage.radius)||!halt(a,z1)) continue;
          if(vorlage.hoehe>w.lichtfenster.abHoeheM && frei.durchblick(a,z1,vorlage.radius)) continue;
          pflanzen.push({art:sorte,x:a,y:boden(a,z1),z:z1,...vorlage,drehung,neigung:0});
        }
      }
    }
    // Die Waldrebe braucht einen Träger. Aus den ausgewählten Schuttstellen
    // erreichen nur Pflanzen im Wurzelraum eines Gehölzes die Höhe der Sträucher.
    let anzahl=0;
    for(const p of pflanzen) {
      if(anzahl%64===0) yield;
      if(p.art==='waldrebe') {
        const ast=nachbar(p.x,p.z,p.radius);
        if(!ast) continue;
        const [x,z,r]=ast;
        p.x=x+(r+.05)*Math.cos(p.drehung);
        p.z=z-(r+.05)*Math.sin(p.drehung);
        if(!trocken(p.x,p.z)||frei.gesperrt(p.x,p.z,p.radius)||frei.durchblick(p.x,p.z,p.radius)) continue;
        p.y=boden(p.x,p.z);
      }
      pflanzen[anzahl++]=p;
    }
    pflanzen.length=anzahl;
    // Eigene Saat für den Wandsaum und die Begleiter. Kein zusätzlicher
    // Zufallszug in der Abfolge von Baumplätzen und Gesellschaften.
    const d=w.dickicht, ort=w.ort4;
    const horstfrei=(x:number,z:number,r:number,h:number)=>!frei.amSockelGesperrt(x,z,r) &&
      abstand(x,z)>=w.pflegeM && (strasse(x,z)>=0 || !!grund.einfahrt?.(x,z)) &&
      trocken(x,z) && halt(x,z) && !nachbar(x,z,h*w.stammRadius,true);
    const bruch:typeof orte=[];
    const vorHorsten=pflanzen.length;
    const ersetzt=new Set<Wildpflanze>();
    for(let i=0;i<vorHorsten;i++) {
      if(i%32===0) yield;
      const p=pflanzen[i];
      if((p.form!=='strauch1' && p.form!=='strauch4') || p.art==='waldrebe' || !ortsnah[zelle(p.x,p.z)] || abstand(p.x,p.z)<w.pflegeM) continue;
      // Im Ort sind die schmalen Einzelruten nur Saatpunkte für ganze Bestände.
      ersetzt.add(p);
      const n=saat(Math.round(p.x*100),Math.round(p.z*100));
      if(mulberry(n)()<ort.gruppenanteil)
        yield* ortshorst(p.x,p.z,n+1,ort,horstfrei,boden,pflanzen);
    }
    // Am Rand ehemaliger Einfahrten wächst die Hecke längs der Decke.
    // Auf schmalen Zufahrten bleibt die Wurzel auf dem Bankett. Auf dem
    // Belag braucht sie zusätzlich einen bestätigten Aufbruch.
    for(const weg of frei.zufahrten) {
      if(++schritte%64===0) yield;
      const {x,z,dx,dz,laenge,halb}=weg;
      if(fertig.has(weg) || !erreicht(x,z,laenge)) continue;
      fertig.add(weg);
      const r=mulberry(saat(Math.round(x*100),Math.round(z*100)));
      for(let u=r()*ort.zufahrtSchrittM;u<laenge;u+=ort.zufahrtSchrittM) {
        yield;
        const quer=(r()<.5?-1:1)*Math.max(halb-.12,w.freiraum.hauptwegM/2+ort.brombeereM[1]*ort.brombeereRadius);
        const a=x+dx*u+dz*quer,b=z+dz*u-dx*quer;
        if(!ortsnah[zelle(a,b)] || abstand(a,b)<w.pflegeM) continue;
        yield* ortshorst(a,b,saat(Math.round(a*100),Math.round(b*100)),ort,horstfrei,boden,pflanzen,Math.atan2(-dz,dx));
      }
    }
    for(const wand of frei.wandseiten) {
      if(++schritte%64===0) yield;
      const {x,z,dx,dz,laenge,umlauf}=wand;
      if(fertig.has(wand) || !erreicht(x,z,laenge)) continue;
      fertig.add(wand);
      yield;
      if(abstand(x,z)+laenge<w.pflegeM) continue;
      const n=saat(Math.round(x*100),Math.round(z*100)), r=mulberry(n);
      // Den Heckenverlauf an der Wand ausrichten. Versetzte Zentren und
      // Lücken zwischen alten Stöcken brechen den gleichmäßigen Abstand.
      const richtung=Math.atan2(-dz,dx);
      for(let u=r()*ort.saumSchrittM;u<laenge;u+=ort.saumSchrittM*(.67+.66*r())) {
        yield;
        if(r()>=d.wandAnteil) continue;
        const quer=umlauf*mische(ort.wandM,r()), a=x+dx*u, b=z+dz*u;
        const saatpunkt=saat(Math.round(a*100),Math.round(b*100));
        yield* ortshorst(a+dz*quer,b-dx*quer,saatpunkt,ort,horstfrei,boden,pflanzen,richtung);
        // Brennnesseln in kleinen Trupps bis an den Sockel. Am eigentlichen
        // Durchgang bleiben auch die Blätter außerhalb der Trittspur.
        for(let j=0;j<ort.nesseln;j++) {
          if(j%3===0) yield;
          const s=(r()-.5)*1.25,t=umlauf*mische(ort.sockelM,r());
          const px=a+dx*s+dz*t,pz=b+dz*s-dx*t;
          const p=scanvorlage('nessel',mische(d.nesselM,r()));
          if(frei.amSockelGesperrt(px,pz,p.radius)||abstand(px,pz)<w.pflegeM ||
             !trocken(px,pz)||!halt(px,pz)||strasse(px,pz)<0) continue;
          pflanzen.push({...p,art:'nessel',x:px,y:boden(px,pz),z:pz,drehung:r()*winkel,neigung:0});
        }
      }
      const aussen=umlauf*(w.freiraum.wandM+ort.haselRadius*ort.haselVorlageM+.05);
      if(laenge>w.scan.stamm[0] && mulberry(n+1)()<ort.bruch)
        bruch.push({x:x+dz*aussen,z:z-dx*aussen,richtung,art:'hof'});
    }
    for(let i=0;i<vorHorsten;i++) {
      const p=pflanzen[i];
      if(p.form!=='strauch1' && p.form!=='strauch4' && p.form!=='tanne') continue;
      if(ersetzt.has(p)) continue;
      const r=mulberry(saat(Math.round(p.x*100),Math.round(p.z*100)));
      const begleiter=ortsnah[zelle(p.x,p.z)]?d.begleiter/2:d.begleiter;
      for(let j=0;j<begleiter;j++) {
        yield;
        const t=r()*winkel, ab=mische(d.versatzM,r());
        const x=p.x+ab*Math.cos(t), z=p.z-ab*Math.sin(t);
        const art=j===0 && r()<d.astAnteil?'aeste':j===1?'keimling':r()<d.wurfLaub?'farn':'nessel';
        const ziel=art==='nessel'?mische(d.nesselM,r()):w.scan[art][0]*(.8+.45*r());
        const vorlage=scanvorlage(art,ziel);
        if(!trocken(x,z)||!halt(x,z)||frei.gesperrt(x,z,vorlage.radius)||strasse(x,z)<0 || abstand(x,z)<w.saumM) continue;
        const y=boden(x,z), drehung=r()*winkel;
        if(art!=='aeste') {
          pflanzen.push({art,x,y,z,...vorlage,drehung,neigung:0});
          continue;
        }
        const dx=Math.cos(drehung), dz=-Math.sin(drehung), l=vorlage.hoehe;
        const dy=boden(x+l*dx,z+l*dz)-y;
        const neigung=Math.atan2(dy,l);
        const auflage=holzauflage('aeste',boden,x,z,drehung,neigung,vorlage.faktor);
        if(!auflage || Math.abs(neigung)>w.hangGrad*Math.PI/180) continue;
        if([.25,.5,.75,1].every(f=>trocken(x+f*l*dx,z+f*l*dz)
          && !frei.gesperrt(x+f*l*dx,z+f*l*dz,vorlage.radius))) {
          pflanzen.push({art,x,y,z,...vorlage,drehung,neigung,...auflage});
        }
      }
    }
    // Bruchstücke liegen an beiden Enden auf. Buckel und Hohlstellen entlang
    // des Schaftes begrenzen die zulässige Länge, auch quer über eine Böschung.
    for(const ort of bruch.length?orte.concat(bruch):orte) {
      if(++schritte%64===0) yield;
      const {x,z,richtung,art}=ort;
      const imHof=art==='hof';
      const grenze=imHof?w.pflegeM:w.waldM;
      if(!imHof) {
        if(fertig.has(ort) || !erreicht(x,z)) continue;
        fertig.add(ort);
      }
      if(art==='riese'||!innen(x,z)||abstand(x,z)<grenze||!arten[zelle(x,z)]) continue;
      const r=mulberry(saat(Math.floor(x),Math.floor(z))), wurf=art==='wurf';
      for(let t=0;t<(wurf?9:4);t++) {
        yield;
        const versatz=imHof?0:(r()-.5)*(wurf?e.wurflaengeM:e.wurfbreiteM), quer=imHof?0:(r()-.5)*e.wurfbreiteM;
        const a=x+versatz*Math.cos(richtung)+quer*Math.sin(richtung), b=z-versatz*Math.sin(richtung)+quer*Math.cos(richtung);
        const drehung=wurf||imHof?richtung+.3*(r()-.5):r()*winkel, ziel=mische(e.holzM,r());
        r(); // früherer Radiuswurf. Der Scan gibt die Breite jetzt vor.
        const laenge=Math.max(w.scan.stamm[0]*.8,Math.min(w.scan.stamm[0]*1.25,ziel));
        const radius=w.scan.stamm[1]*laenge/w.scan.stamm[0];
        const dx=laenge*Math.cos(drehung),dz=-laenge*Math.sin(drehung);
        if(!innen(a,b)||!innen(a+dx,b+dz)||abstand(a,b)<grenze) continue;
        const y=boden(a,b), dy=boden(a+dx,b+dz)-y;
        let passt=Math.abs(dy)<laenge*hang;
        const teile=Math.ceil(laenge/(2*e.radiusM[0]));
        for(let l=0;l<=teile && passt;l++) {
          if(l%4===0) yield;
          const f=l/teile,u=a+dx*f,v=b+dz*f;
          passt=trocken(u,v) && !nachbar(u,v,radius*2+.45) && !frei.gesperrt(u,v,radius*(wurf && !l?5:1.5))
            && Math.abs(boden(u,v)-y-dy*f)<=e.auflageM;
        }
        const neigung=Math.atan2(dy,laenge), mass=Math.hypot(laenge,dy);
        if(!passt || mass>w.scan.stamm[0]*1.25) continue;
        const vorlage=scanvorlage('stamm',mass);
        const auflage=holzauflage('stamm',boden,a,b,drehung,neigung,vorlage.faktor);
        if(auflage) {
          pflanzen.push({art:wurf?'wurf':'totholz',x:a,y,z:b,...vorlage,...auflage,drehung,neigung});
          if(imHof) break;
        }
      }
    }
    if(ersetzt.size) {
      let n=0;
      for(let i=0;i<pflanzen.length;i++) {
        if(i%128===0) yield;
        if(i>=vorHorsten || !ersetzt.has(pflanzen[i])) pflanzen[n++]=pflanzen[i];
      }
      pflanzen.length=n;
    }
    return {pflanzen,staemme,kronen,flaeche};
  }
  const hauswiese=(x:number,z:number)=>!!ortsnah[zelle(x,z)] && abstand(x,z)>=w.pflegeM && !frei.hauptweg(x,z);
  const saumfrei=(x:number,z:number,r:number,holz:boolean)=>abstand(x,z)>=w.pflegeM+r &&
    !(holz?frei.gesperrt:frei.amSockelGesperrt)(x,z,r) && strasse(x,z)>=r &&
    trocken(x,z) && halt(x,z) && !nachbar(x,z,r,true);
  return {bestand,alt,zuvor,frei,arten,ortsnah,nx,nz,sae,konkurrenz,hauswiese,saumfrei,saumplan:w.haussaum};
}

export function fertigstellen<T>(lauf:Generator<void,T>) {
  for(;;) {
    const teil=lauf.next();
    if(teil.done) return teil.value;
  }
}

export function pflanzeWildwuchs(grund:Wildgrund, vorher:readonly PropInstanz[]) {
  const basis=bereiteWildwuchs(grund,vorher);
  return {...basis,...fertigstellen(basis.sae())};
}

/** Falllaub und Keimlinge bleiben auch unter Gebüsch liegen. Das Raster
 * enthält nur Sträucher und alle Zellen, die ihre Traufe berührt. */
export function strauchsaum(pflanzen:readonly Wildpflanze[],raster=new Map<number,Wildpflanze[]>()) {
  const fach=(x:number)=>Math.floor(x/4);
  for(const p of pflanzen) {
    if(p.form!=='strauch1' && p.form!=='strauch4' && p.form!=='tanne' && !istGebuesch(p.form)) continue;
    const r=p.radius+w.dickicht.streurandM;
    for(let i=fach(p.x-r);i<=fach(p.x+r);i++) for(let j=fach(p.z-r);j<=fach(p.z+r);j++) {
      const k=i*65536+j, liste=raster.get(k);
      if(liste) liste.push(p); else raster.set(k,[p]);
    }
  }
  return (x:number,z:number)=>raster.get(fach(x)*65536+fach(z))?.some(
    p=>(p.x-x)**2+(p.z-z)**2<=(p.radius+w.dickicht.streurandM)**2)??false;
}

// Feste Reihenfolge im Halbbyte. Bit 3 kennzeichnet die Ortsnähe.
const klassen:Gesellschaft[]=['schotter','hang','aue','garten','schutt','anflug','lichtung'];
export function wildboden({arten,ortsnah,nx,nz,konkurrenz}:{
  arten:(Gesellschaft|undefined)[]; ortsnah:Uint8Array; nx:number; nz:number; konkurrenz:Set<number>;
}) {
  const feld=new Uint8Array(Math.ceil(nx*nz/2));
  for(let i=0;i<arten.length;i++) {
    const art=arten[i];
    if(art) feld[i>>1]|=(klassen.indexOf(art)+1+ortsnah[i]*8)<<((i&1)*4);
  }
  let folge='';
  for(let i=0;i<feld.length;i+=4096) folge+=String.fromCharCode(...feld.subarray(i,i+4096));
  return {nx,nz,rasterM:w.rasterM,saat:w.saat,folge:btoa(folge),konkurrenz:[...konkurrenz]};
}
