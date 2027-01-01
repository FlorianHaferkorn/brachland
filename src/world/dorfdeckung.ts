/** D1621. Aufmaß in m auf der Oberseite der Schalung. Nur ebene, zusammenhängende Felder. */
import daten from '../../content/dorfheute.json';
import type { Achse, Dorfteil } from './dorfteil.js';
import { mulberry } from './wandschaden.js';
import type { HausQuad } from './hausbauteil.js';
import { DataTexture, Color } from 'three';
import zuschnitt from '../../content/hausblaetter/zuschnitte/siedlung-1018.json';
import scans from '../../public/material/haus-scans.json';

// D1828: 16 × 10 sichtbare Pfannen auf 3 m, Rob Tuytels grey_roof_tiles.
// D284 liest das Maß aus den Scan-Metadaten. Übergriff bleibt der aus D1621.
const kachel = scans.rollen[2].meter;
const vorlage = daten.dachfein;
const deckmass = { breiteM:kachel/vorlage.spalten, schrittM:kachel/vorlage.reihen };

// An Wulst und Sohle ist die Tangente waagerecht. Die Randtangente
// benutzt den linken Nachbarn aus der vorigen Pfanne. Einheit m je Deckbreite.
export function pfannensteigung(j:number) {
  const profil=vorlage.profilM, ende=profil.length-1;
  const links=profil[j===0 ? ende-1 : j-1], rechts=profil[j===ende ? 1 : j+1];
  return j===1 || j===3 ? 0 : (rechts[1]-links[1])/(rechts[0]-links[0]+(j===0||j===ende?1:0));
}

export interface Deckfeld {
  first: Achse;
  laenge: number;
  lauf: number;
  fall: number;
  ux: number;
  uz: number;
  seite: number;
  saat: number;
  ton: string;
  fein?: { stufe:number; licht?:(x:number,z:number)=>number; wetter?:{zeile:number; saat:number; fluegel:Deckfeld[]} };
  luecke?: { von:number; bis:number; nah:number; fern:number };
}

export type Pfanne = Omit<Dorfteil,'form'|'farbe'> & { folge:number; moos?:number; brand?:number; ablauf?:number; alter?:number };

export function pfannenraster(f:Deckfeld) {
  const {breiteM,schrittM} = f.fein ? deckmass : daten.pfanne;
  const l = Math.hypot(f.lauf,f.fall);
  const n = Math.max(1,Math.round(f.laenge/breiteM)), m = Math.max(1,Math.round(l/schrittM));
  return {n,m,b:f.laenge/n,t:l/m,c:f.lauf/l,h:f.fall/l};
}

/** Derselbe Ausschnitt wie im Foto, gezählt in Pfannen ab der Traufe.
 * Die Saat legt ihn längs der Traufe fest, nicht den Anteil der Schäden. */
function feldanfang(f:Deckfeld,n:number) {
  return Math.abs(f.saat)%Math.max(1,n-vorlage.spalten);
}
// D1828. Ein Feld je Dachschräge, je Pfanne vier Bytes für Moos, Ablauf,
// geborgene Ersatzpfanne und Alterston. Kein Kamerazustand im Atlas.
// Im Bestand höchstens 240 Spalten und 210 Reihen je Haus insgesamt.
const seiteAtlas=256;
let atlas:DataTexture|undefined;
export function dachkarte() {
  if(!atlas) {
    const hoehe=seiteAtlas*vorlage.haeuser.length;
    atlas=new DataTexture(new Uint8Array(seiteAtlas*hoehe*4),seiteAtlas,hoehe);
    atlas.needsUpdate=true;
  }
  return atlas;
}

export function dachwetter(felder:Deckfeld[], haus:number, saat:number) {
  let zeile=haus*seiteAtlas;
  for(const f of felder) {
    const {n,m}=pfannenraster(f);
    if(n>seiteAtlas || zeile+m>=(haus+1)*seiteAtlas) throw new Error('Dachfeld größer als das Belegungsraster');
    f.fein!.wetter={zeile,saat,fluegel:felder.filter(g=>g!==f &&
      (g.first[0]!==f.first[0] || g.first[2]!==f.first[2])).map(g=>({...g,fein:undefined}))};
    zeile+=m+1; // Reserve unter der Firstkappe
  }
}

// Gleiche Mischung für Nahpfanne, Fernhaut und die Schultern des Polsters.
// Direkten und indirekten Anteil getrennt mischen. Sonst erhält am lückigen
// dunklen Saum auch der freiliegende Ton den Streulichtfaktor des Mooses.
export function dachmoosGlsl() {
  const rgb=(hex:string)=>new Color(hex).toArray().map(w=>w.toFixed(7)).join(',');
  return /* glsl */ `
vec3 dachLicht=vec3(${vorlage.streulicht.join(',')});
void dachpolster(inout vec3 ton,float kern,float deckung) {
  if(deckung<=0.) return;
  vec3 rand=vec3(${rgb(vorlage.moosrand)}), mitte=vec3(${rgb(vorlage.moos)});
  vec3 indirekt=mix(rand*vec3(${vorlage.randlicht.join(',')}),mitte*vec3(${vorlage.mooslicht.join(',')}),kern);
  indirekt=mix(ton*dachLicht,indirekt,deckung);
  ton=mix(ton,mix(rand,mitte,kern),deckung);
  dachLicht=indirekt/max(ton,vec3(.0001));
}
`;
}

// Kleinere Kerne des bestehenden Krustenmusters. Nur in den Gruppen
// der Wasserbahnen aus hausausbau.ts und auf freiliegendem Ton.
export const DACHFLECHTEN = /* glsl */ `
  float kruste=ausbauFein(ziegelOrt*6.1+9.,6.1);
  if(kruste>.88) {
    float gruppe=ausbauFein(ziegelOrt*1.7,1.7);
    float flechte=smoothstep(.88,.98,kruste)*smoothstep(.55,.70,gruppe)*.18;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.155,.14),flechte);
  }
  dachpolster(diffuseColor.rgb,smoothstep(.5,1.,dachMoos),smoothstep(0.,.5,dachMoos));
`;

// Trefflinie zweier geneigter Flügel. Auf der sichtbaren Seite bis eine
// Pfannenbreite neben dem Anschluss bleibt Wasser in der Kehle.
function kehle(fluegel:Deckfeld[],x:number,y:number,z:number,b:number) {
  for(const g of fluegel) {
    const dx=x-g.first[0],dz=z-g.first[2];
    const u=dx*g.ux+dz*g.uz,v=g.seite*(dz*g.ux-dx*g.uz);
    if(u<0 || u>g.laenge || v<0 || v>g.lauf) continue;
    const abstand=(y-g.first[1])*g.lauf/g.fall+v;
    if(abstand>=0 && abstand<b) return 1-abstand/b;
  }
  return 0;
}

function kaminspur(f:Deckfeld,x:number,z:number) {
  const [a,b,halb,laenge]=vorlage.wirtskamin;
  const dx=x-a,dz=z-b, tx=f.seite*f.ux, tz=f.seite*f.uz;
  const u=Math.abs(tx*dx+tz*dz), v=tx*dz-tz*dx;
  return v>0 ? Math.max(0,1-(u/(2*halb))**2)*Math.max(0,1-v/laenge) : 0;
}

// Der Ausschnitt der Vorlage läuft entlang einer Mulde weiter. Die
// 32-Pfannen-Abschnitte beginnen in verschiedenen Reihen des Befunds.
// Nach unten geht Restwasser über den Übergriff an die nächste Pfanne.
const belagCache=new WeakMap<Deckfeld,Uint8Array>();
function dachbelag(f:Deckfeld) {
  const wetter=f.fein?.wetter;
  if(!wetter) return;
  const alt=belagCache.get(f);
  if(alt) return alt;
  const {n,m,b,t,c,h}=pfannenraster(f), {ux,uz,seite:s,first}=f;
  const {saat,fluegel}=wetter;
  const daten=new Uint8Array(n*m*4);
  const nord=Math.max(0,-ux*s);
  const start=feldanfang(f,n);
  const muster=vorlage.bewuchs;
  const weg=vorlage.wirtskamin[3];
  const alter=saat/2147483647; // Schadenssaat des ganzen Hauses aus terrain.ts
  for(let i=0;i<n;i++) {
    const u=(i+.5)*b, spalte=(s>0?i:n-1-i)-start;
    const block=Math.floor(spalte/32), x0=spalte-32*block;
    const ansatz=Math.abs(saat+block*7)%muster.length;
    let rest=0;
    for(let j=0;j<m;j++) {
      const r=m-1-j, v=(j+.5)*t;
      const x=first[0]+u*ux-s*uz*v*c, y=first[1]-v*h, z=first[2]+u*uz+s*ux*v*c;
      const schatten=1-(f.fein?.licht?.(x,z)??1);
      const kamin=s*ux>0 ? kaminspur(f,x,z) : 0;
      const winkel=kehle(fluegel,x,y,z,b);
      const traufe=Math.max(0,1-r*t/weg), firstsaum=Math.max(0,1-j/muster.length);
      const feucht=Math.max(nord,schatten,kamin,winkel,traufe,firstsaum);
      // Trockenere Bahnen reißen nach einer Vorlagenhöhe ab. In feuchten
      // Abschnitten bleiben längere Streifen wie auf der alten Fernaufnahme.
      const band=Math.floor((j+ansatz)*t/weg);
      const phase=Math.abs(saat+block*7+band*13);
      const a=((phase%2 ? 31-x0 : x0)+phase)%32;
      const zeile=(Math.floor(j/(1+phase%4))+Math.floor(phase/32)+block+muster.length)%muster.length;
      const spur=muster[zeile][a];
      const saumnass=spur==='#' ? 1 : spur==='+' ? .5 : 0;
      const zulauf=Math.max(kamin,winkel,saumnass*Math.max(schatten,nord,firstsaum,traufe));
      rest=Math.max(zulauf,rest-t/weg);
      const nass=Math.max(feucht,rest);
      const seite=muster[zeile][(a+1)%32];
      const polster=Math.max(saumnass*(.35+.65*nass),seite==='#' ? .5*feucht : 0,
        seite!=='.' ? Math.max(winkel,kamin) : 0);
      // Zwei bis drei benachbarte hellere Pfannen. Kein Ausbessern unter Moos.
      const flicken=(x0+Math.floor(saat/32)+7*band)%32;
      const ersatz=f.fein!.stufe<2 && flicken<3 && (j+phase)%muster.length===0 && !polster && rest===0;
      const k=4*(r*n+(s>0?i:n-1-i));
      daten[k]=Math.round(255*polster);
      daten[k+1]=Math.round(255*rest);
      daten[k+2]=ersatz ? 255 : 0;
      daten[k+3]=Math.round(255*(.5+.5*alter));
    }
  }
  belagCache.set(f,daten);
  return daten;
}

// Feldkoordinaten wie in hausmaterial.ts, einschließlich des geschnittenen
// Anfangs am Ortgang. Schattige Mulden werden zuerst dunkel.
function pfannenlage(spalte:number, reihe:number) {
  const x = spalte - 32*Math.floor(spalte/32);
  const k = (x*(13+2*(reihe%5))+7*reihe)%32;
  const brand = k===0 ? 0 : k===1 ? 3 : k<6 ? 2 : k<14 ? 1 : 0;
  // D1635, versetzte Tropfnasen. Mit 26 + 26 mm bleibt selbst an der
  // größten Senke der Übergriff von 62 mm erhalten. Kein Hub vom Auflager.
  const durchhang = vorlage.versatzM * Math.sin(Math.PI*(x+.5)/32)**2;
  return {brand, durchhang, lose:k===1};
}

/** 1724. Der obere Durchbruch im Siedlungszuschnitt (Zeilen 5–9 ab
 * Traufe) liefert eine Kontur für Nahpfannen, Fernhaut und Bruchholz.
 * Von beiden Seiten bleibt je eine angebrochene Pfanne im Hausnetz. */
function bruchreihen(f:Deckfeld) {
  const {luecke}=f;
  if(!f.fein || !luecke) return;
  const {b,t,c}=pfannenraster(f);
  const reihen=zuschnitt.steildach.reihen.slice(5,10);
  const links=Math.floor(luecke.von/b), rechts=Math.ceil(luecke.bis/b);
  const kopf=Math.floor(luecke.nah/(c*t)), fuss=Math.ceil(luecke.fern/(c*t));
  const breite=rechts-links, hoch=fuss-kopf;
  const sprung=(r:number,seite:number)=>{
    const zeile=reihen[r], nachbar=reihen[Math.min(reihen.length-1,r+1)];
    const kante=(z:string)=>seite<0 ? z.indexOf('x')-7 : z.lastIndexOf('x')-6;
    return [kante(zeile),kante(nachbar)];
  };
  const grenzen=new Map<number,{links:number; rechts:number; von:number; bis:number; offen:boolean; durchgehend:boolean}>();
  for(let j=kopf;j<fuss;j++) {
    const zeile=(fuss-j-.5)*reihen.length/hoch, r=Math.floor(zeile);
    const kante=(seite:number)=>{
      const [a,d]=sprung(r,seite);
      return links+Math.round(breite*(a+(d-a)*(zeile-r)+1)/10);
    };
    const a=kante(-1), d=kante(1);
    const offen=j>kopf && j<fuss-1;
    const von=offen?a:links+Math.round(breite/2);
    const bis=offen?d:von;
    grenzen.set(j,{links,rechts,von,bis,offen,durchgehend:!offen || (j-kopf)%5===2});
  }
  return grenzen;
}

/** Eine Reihe greift mit der unteren Nase über den flachen Kopf der nächsten.
 * x quer, y Dachnormale, z abwärts. Die Unterseite liegt am Kopf auf der Schalung. */
export function deckeFeld(f:Deckfeld): Pfanne[] {
  const {ux,uz,seite:s,first} = f;
  const {uebergriffM} = daten.pfanne;
  const {n,m,b,t,c,h} = pfannenraster(f);
  const zufall = mulberry(f.saat), teile:Pfanne[] = [];
  const start = f.fein ? feldanfang(f,n) : 0;
  const belag=f.fein && dachbelag(f);
  const bruch = f.fein && bruchreihen(f);
  const schadspalte = f.fein && f.luecke ? Math.floor(f.luecke.von/b) : -2;
  for (let i=0;i<n;i++) {
    const u = (i+.5)*b;
    for (let j=0;j<m;j++) {
      // D1635 Musterdach: 26 mm zur Rinne, kleiner als der Übergriff.
      // An der Bruchachse fehlt der Halt zuerst am freien unteren Rand.
      if (i===schadspalte && (j===0 || j===m-1)) continue; // Bruchstücke im Hausnetz
      const spalte=(s>0 ? i : n-1-i)-start, reihe=m-1-j;
      const lage=f.fein ? pfannenlage(spalte,reihe) : undefined;
      const locker=i===schadspalte+1 && (j===0 || j===m-1) || lage?.lose && j>0;
      const rutsch=(lage?.durchhang??0)+(locker ? vorlage.versatzM : 0);
      const anfang = Math.max(.045,j*t-.015)+rutsch, ende = (j+1)*t+uebergriffM-.015+zufall()*.009+rutsch;
      const v = (anfang+ende)/2, d = ende-anfang;
      const luecke=f.luecke;
      if(bruch) {
        const rand=bruch.get(j);
        if(rand?.offen && i>=rand.von-1 && i<=rand.bis) continue;
      } else if(luecke && u+b/2>luecke.von && u-b/2<luecke.bis && anfang*c<luecke.fern && ende*c>luecke.nah) continue;
      teile.push({ ort:[first[0]+u*ux-s*uz*v*c,first[1]-v*h,first[2]+u*uz+s*ux*v*c],
        x:[s*ux*(b-.002),0,s*uz*(b-.002)], y:[-s*uz*h,c,s*ux*h],
        z:[-s*uz*c*d,-h*d,s*ux*c*d], folge:zufall() });
      if (belag && lage) {
        const pfanne=teile[teile.length-1];
        const k=4*(reihe*n+spalte+start);
        pfanne.moos=belag[k]/255;
        pfanne.ablauf=belag[k+1]/255;
        pfanne.alter=belag[k+3]/255;
        pfanne.brand=belag[k+2] ? 4 : lage.brand;
      }
    }
  }
  return teile;
}

/** Gefälle und Ursprung vom Deckfeld übernehmen. Die drei freien Raum-UV
 * der Dachhaut tragen Pfannenzahl ab Ortgang und Traufe sowie die
 * Startadresse im Belag, auch am Bruch.
 * Geteilte Flächen um eine Öffnung behalten denselben Ursprung. */
export function zeichneDeckung(felder: Deckfeld[], von:number, position:number[], uv:number[],
  rollen:number[], quad:HausQuad, ton:Color) {
  const bis=position.length;
  for(const f of felder) {
    const {ux,uz,seite:s,first,laenge}=f, {n,m,b,t,c,h}=pfannenraster(f);
    const wetter=f.fein?.wetter, belag=dachbelag(f);
    if(!wetter || !belag) continue;
    const karte=dachkarte(), ziel=karte.image.data;
    if(!ziel) throw new Error('Dachkarte ohne Pfannenspeicher');
    const adresse=seiteAtlas*(wetter.zeile+1)+feldanfang(f,n);
    for(let r=0;r<m;r++) ziel.set(belag.subarray(4*n*r,4*n*(r+1)),4*seiteAtlas*(wetter.zeile+r));
    ziel.set(belag.subarray(4*n*(m-1)),4*seiteAtlas*(wetter.zeile+m));
    karte.needsUpdate=true;
    for(let i=von;i<bis;i+=9) {
      if(rollen[i/3]!==2 || uv[i+2]<0) continue;
      let j=i;
      for(;j<i+9;j+=3) {
        const x=position[j]-first[0], z=position[j+2]-first[2];
        const u=x*ux+z*uz, v=s*(z*ux-x*uz)/c;
        if(u<-.001 || u>laenge+.001 || v<-.001 || v>m*t+.001 || Math.abs(position[j+1]-first[1]+v*h)>.001) break;
      }
      if(j!==i+9) continue;
      for(j=i;j<i+9;j+=3) {
        const x=position[j]-first[0],z=position[j+2]-first[2];
        uv[j]=(s>0 ? (x*ux+z*uz)/b : n-(x*ux+z*uz)/b)-feldanfang(f,n);
        uv[j+1]=m-s*(z*ux-x*uz)/(c*t);
        uv[j+2]=-adresse;
      }
    }
    ton.set(vorlage.ton[0]);
    const P=(u:number,v:number,y:number):Achse=>[first[0]+u*ux-s*uz*v,first[1]+y,first[2]+u*uz+s*ux*v];
    if(s>0) {
      // An Winkelflügeln fehlte die Kappe. Wie am Satteldach 37 cm Schritt
      // und 14,5 cm Halbbogen. Bogen nach teile.py:firstziegel.
      const anzahl=Math.round(laenge/.37);
      for(let i=0;i<anzahl;i++) {
        const profil=(a:number,hub:number)=>[[-1,0],[-.69,.67],[0,1],[.69,.67],[1,0]]
          .map(([q,y])=>P(a,.145*q,.145*(y-Math.abs(q)*h/c)+hub));
        const links=profil(laenge*i/anzahl,0), rechts=profil(laenge*(i+1)/anzahl,.018);
        const lippe=profil(laenge*(i+1)/anzahl,0);
        for(let k=0;k<4;k++) {
          quad(links[k],rechts[k],rechts[k+1],links[k+1],ton,[0,1,0]);
          quad(rechts[k],lippe[k],lippe[k+1],rechts[k+1],ton,[ux,0,uz]);
        }
      }
    }
    if(!f.luecke) continue;
    // Bruchkante nach siedlung.py:bruchpfanne, Ausschnitt roof_tiles_14
    // (Rob Tuytel, CC0). Nur auf der Flucht des vorhandenen Dachbruchs.
    const u0=Math.floor(f.luecke.von/b)*b;
    for(const j of [0,m-1]) {
      const punkt=(u:number,v:number,oben:boolean)=>{
        const lauf=(j+1-v)*t+(1-v)*(daten.pfanne.uebergriffM-.015)+v*(j===0?.045:0);
        return P(u0+b*u,lauf*c,-lauf*h+(oben ? .039*(1-v):0));
      };
      const rand=[[458,815],[466,807],[473,790],[493,771],[502,766],[507,754]]
        .map(([x,y])=>[.38+.46*(x-458)/49,(815-y)/61]);
      const a=punkt(0,0,false), b0=punkt(.38,0,false);
      quad(a,b0,punkt(.38,0,true),punkt(0,0,true),ton,[-s*uz,0,s*ux]);
      for(let i=1;i<rand.length;i++) {
        const [u,v]=rand[i-1],[x,y]=rand[i];
        const p=punkt(u,v,true),q=punkt(x,y,true);
        quad(punkt(0,v,true),p,q,punkt(0,y,true),ton,[0,1,0]);
        quad(punkt(u,v,false),p,q,y===1?q:punkt(x,y,false),ton,[ux,0,uz]);
      }
    }
  }
}

/** D1828. Polster und Bruch bleiben im Hausnetz bis in die Ferne.
 * P misst von der Firstkante längs der Dachschräge, der Hub steht normal dazu. */
export function dachaufbau(f:Deckfeld, quad:HausQuad, ton:Color,
  latte:(a:Achse,b:Achse,saat:number)=>void, puffer?:{positionen:number[]; raumUv:number[]}) {
  const {ux,uz,seite:s,first,luecke}=f;
  const {n,m,b,t,c,h}=pfannenraster(f), start=feldanfang(f,n);
  const P=(u:number,v:number,hub:number):Achse=>[
    first[0]+u*ux-s*uz*(v*c+hub*h),first[1]-v*h+hub*c,first[2]+u*uz+s*ux*(v*c+hub*h)];
  const oben:Achse=[-s*uz*h,c,s*ux*h];
  // reihendach.py:polster. 2–5 cm hohe Kissen in der Mulde hinter der
  // Tropfnase. Der Saum läuft bis auf die Schalung der Fernstufe herunter.
  const gruen=ton.clone().set(vorlage.moos);
  const rand=[[.10,.08],[.36,.01],[.77,.04],[.94,.18],[.69,.32],[.27,.28]];
  const belag=dachbelag(f);
  if(!belag) return;
  const bruch=bruchreihen(f);
  // Dieselben acht Dreiecke pro Polster. Bei dichtem Bewuchs nur einen
  // Teil der belegten Mulden aufbauen, die übrigen bleiben im Farbauftrag.
  let kandidaten=0, anteil=0;
  for(let k=0;k<belag.length;k+=4) if(belag[k]>=128) kandidaten++;
  const schritt=Math.min(1,Math.floor(n*m/32)/Math.max(1,kandidaten));
  for(let i=0;i<n;i++) for(let r=0;r<m;r++) {
    const spalte=(s>0?i:n-1-i)-start;
    const nass=belag[4*(r*n+spalte+start)]/255;
    if(nass<.5) continue;
    const kante=bruch?.get(m-1-r);
    if(kante?.offen && i>=kante.von-1 && i<=kante.bis) continue;
    if(luecke && i===Math.floor(luecke.von/b) && (r===0 || r===m-1)) continue;
    anteil+=schritt;
    if(anteil<1) continue;
    anteil--;
    const lage=pfannenlage(spalte,r);
    const v=(m-r)*t+.047+lage.durchhang+(lage.lose && r<m-1 ? vorlage.versatzM : 0);
    const punkt=(u:number,q:number,y:number)=>P((i+.5+s*(u-.5))*b,v-q*t,y);
    // Zwei erhöhte Schultern statt einer Spitze. Der innere Ring der
    // Vorlage reicht bis 55 % des äußeren, die Seiten schneiden die Pfanne.
    const hub=.004+vorlage.naseM+.02+.03*nass;
    const links=punkt(.32,.14,hub), rechts=punkt(.74,.18,hub);
    const beginn=puffer?.positionen.length??0;
    const ecken=rand.map(([a,q])=>punkt(a,q,0));
    for(let k=0;k<rand.length;k++) {
      const a=ecken[k], b=ecken[(k+1)%rand.length];
      const innen=k>=2 && k<=4 ? rechts : links;
      quad(innen,a,b,k===1 ? rechts : k===4 ? links : innen,gruen,oben);
    }
    // Die vorhandene Raumkoordinate trägt bei Rolle 4 den Abstand
    // zur Schalung. Dunkler Saum bei −1, braungrüne Schulter bei −2.
    if(puffer) {
      const {positionen:p,raumUv}=puffer;
      for(let j=beginn;j<p.length;j+=3) {
        const hoehe=(p[j]-first[0])*oben[0]+(p[j+1]-first[1])*oben[1]+(p[j+2]-first[2])*oben[2];
        raumUv[j+2]=hoehe>hub/2 ? -2 : -1;
      }
    }
  }
  if(!luecke || !bruch) return;
  const grund=ton.clone().set(vorlage.ton[0]);
  // Nur die freiliegenden Scherben sind nass. Wie in der Laufspur
  // gehen dort 17 % der diffusen Farbe verloren.
  const scherben=vorlage.ton.map(farbe=>ton.clone().set(farbe).lerp(grund,1-vorlage.streuung).multiplyScalar(.83));
  const holz=ton.clone().set('#6d5b49');
  for(const [j,{links,rechts,von,bis,offen,durchgehend}] of bruch) {
    // Querlatten 52 × 32 mm greifen bis hinter das letzte Stück der Reihe.
    const v=j*t, laenge=t+daten.pfanne.uebergriffM;
    const lattenpunkt=(u:number)=>P(u,v+.04,-.016);
    if(durchgehend) latte(lattenpunkt(links*b-b),lattenpunkt(rechts*b+b),j);
    else {
      latte(lattenpunkt(links*b-b),lattenpunkt((von+1)*b),2*j);
      latte(lattenpunkt(rechts*b+b),lattenpunkt((bis-1)*b),2*j+1);
    }
    for(const [l,u,seite] of [[links,von,-1],[bis,rechts,1]]) {
      // Die 35-mm-Schalung läuft unter den Pfannen bis zur Bruchkante.
      const brett=(i:number,q:number,y:number)=>P(i*b,v+q*t,y);
      quad(brett(l,0,-.032),brett(u,0,-.032),brett(u,1,-.032),brett(l,1,-.032),holz,oben);
      const ende=seite<0?u:l;
      quad(brett(ende,0,-.032),brett(ende,1,-.032),brett(ende,1,-.067),brett(ende,0,-.067),holz,[-seite*ux,0,-seite*uz]);
      // Die alte rechteckige Aussparung nur innerhalb ihrer Grenzen
      // ergänzen. Das Original-Farbobjekt trägt Rolle 2 und erhält dieselben
      // UV wie die übrige Deckung. Die ganzen Pfannen zeichnet deckeFeld.
      const innen=offen ? 1 : 0;
      const x0=Math.max(luecke.von,(l+(seite>0?innen:0))*b);
      const x1=Math.min(luecke.bis,(u-(seite<0?innen:0))*b);
      const y0=Math.max(luecke.nah/c,v), y1=Math.min(luecke.fern/c,v+t);
      if(x1>x0 && y1>y0) quad(P(x0,y0,0),P(x1,y0,0),P(x1,y1,0),P(x0,y1,0),ton,oben);
      if(offen) {
        const i=seite<0?u-1:l;
        const lage=pfannenlage(i-start,m-1-j);
        const scherbe=scherben[lage.brand];
        const rutsch=lage.durchhang+(lage.lose ? vorlage.versatzM : 0);
        // Teilung an der Mulde. Die Scharte folgt wie die Traufe dem
        // Ausschnitt roof_tiles_14. Die dicke Kante ist von oben sichtbar.
        const punkt=(k:number,q:number,hub=0)=>{
          const [x,y]=vorlage.profilM[k];
          const quer=k===3 ? (seite<0 ? .38+.46*(1-q) : .84-.46*(1-q)) : x;
          return P((i+quer)*b,v-.015+q*laenge+rutsch,y+q*vorlage.naseM+hub);
        };
        const anfang=seite>0 ? 3 : 0, ende=seite<0 ? 3 : 4;
        for(let k=anfang;k<ende;k++) {
          const A=punkt(k,1),B=punkt(k+1,1);
          quad(punkt(k,0),A,B,punkt(k+1,0),scherbe,oben);
          quad(A,B,punkt(k+1,1,-.023),punkt(k,1,-.023),scherbe,[-s*uz,0,s*ux]);
        }
        quad(punkt(3,0),punkt(3,1),punkt(3,1,-.023),punkt(3,0,-.023),scherbe,[-seite*ux,0,-seite*uz]);
      }
    }
  }
}

/** Halbrundes Profil mit Endkappen und gekrümmten Bandeisen am Stirnbrett.
 * Die Leitungsachse liegt 75 mm vor der Kante. */
export function halbrinne(quad:HausQuad, punkt:(u:number,y:number,v:number)=>Achse,
  von:number,bis:number,v:number,oben:number,s:number,blech:Color,halter:Color) {
  const mitte = v+s*.075;
  const profil = (a:number,b:number,r:number,ton:Color) => {
    const P = (u:number,w:number) => punkt(u,oben-r*Math.sin(w),mitte+s*r*Math.cos(w));
    for (let i=0;i<6;i++) {
      const w=i*Math.PI/6, e=(i+1)*Math.PI/6;
      const p=P(a,w), q=P(b,w), t=P(b,e), l=P(a,e);
      const m=punkt(a,oben,mitte);
      const n:Achse=[p[0]+l[0]-2*m[0],p[1]+l[1]-2*oben,p[2]+l[2]-2*m[2]];
      quad(p,q,t,l,ton,n);
      if (ton===blech) quad(p,q,t,l,ton,[-n[0],-n[1],-n[2]]);
    }
  };
  profil(von,bis,.075,blech);
  const anzahl=Math.ceil((bis-von)/.84);
  for(let i=0;i<anzahl;i++) {
    const u=von+(i+.5)*(bis-von)/anzahl;
    profil(u-.018,u+.018,.081,halter);
  }
  for(const u of [von,bis]) {
    const m=punkt(u,oben,mitte), n=punkt(u===von?-1:1,0,0);
    for(let i=0;i<6;i++) {
      const p=(j:number)=>punkt(u,oben-.075*Math.sin(j*Math.PI/6),mitte+s*.075*Math.cos(j*Math.PI/6));
      quad(m,p(i),p(i+1),m,blech,n);
    }
  }
}

/** In der Dachfläche eines freien Flügels. a am First entlang, q quer dazu. */
export interface Dachloch { a:number; b:number; von:number; bis:number; rand:number }
export function offeneDeckung(loch:Dachloch, links:number, rechts:number, mitte:number,
  P:(a:number,q:number)=>Achse, quad:HausQuad, ton:Color, richtung:number) {
  const feld=(a:number,b:number,q:number,r:number)=>
    quad(P(a,q),P(b,q),P(b,r),P(a,r),ton,[0,richtung,0]);
  feld(links,loch.a,loch.rand,mitte);
  feld(loch.b,rechts,loch.rand,mitte);
  feld(loch.a,loch.b,loch.rand,loch.von);
  feld(loch.a,loch.b,loch.bis,mitte);
}
