/** D1724 · Hafttriebe in Wandkoordinaten (m). Ein Kartenplatz steht für
 * den verzweigten Trieb samt Blättern aus tools/efeukarten.py. */
import wild from '../../content/wildwuchs.json';
import type { EfeuKarte } from './efeukarten.js';
import type { Oeffnung } from './efeuwuchs.js';
import { mulberry } from './wandschaden.js';

type Ort = readonly [number,number,number];
export interface Efeuwand {
  start:readonly [number,number]; normal:readonly [number,number];
  laenge:number; traufe:number; boden:(x:number,z:number)=>number;
  oeffnungen:readonly Oeffnung[]; saat:number;
  /** Eine Altersprobe für alle Wände desselben Hauses. */
  hausprobe:number; brandwand?:boolean;
  dach?:{normal?:readonly [number,number]; ueber:number; dick:number; neigung:number; laufM:number};
}

const plan=wild.efeu4;
const spanne=([a,b]:number[],t:number)=>a+(b-a)*t;

/** Keine vollständige Pflanze ohne Fußpunkt. Die Wurzel ist auch die
 * kleinste Einheit der Entfernungsauswahl im Kartenpuffer. */
export function wilderEfeu(v:Efeuwand, melde:(k:EfeuKarte)=>void) {
  for(const _ of efeureihen(v,melde)) { /* Direkter Hausbau in der Kartenprobe. */ }
}

export function* efeureihen(v:Efeuwand, melde:(k:EfeuKarte)=>void) {
  if(v.brandwand) return;
  const alt=v.hausprobe<plan.alt, jung=v.hausprobe>=1-plan.jung;
  const [nx,nz]=v.normal, zufall=mulberry(v.saat);
  const ort=(u:number,y:number,d=0):Ort=>[v.start[0]-u*nz+nx*d,y,v.start[1]+u*nx+nz*d];
  const boden=(u:number)=>v.boden(v.start[0]-u*nz,v.start[1]+u*nx);
  // Alte Stöcke schließen die Lücken zwischen benachbarten Fächern,
  // einzelne jüngere besetzen nur einen Teil der Wand.
  const zahl=alt ? Math.max(1,Math.round(v.laenge/plan.stockM)) : 1;
  const feld=v.laenge/zahl, schritt=alt?plan.dichtM:plan.schrittM;
  if(feld<1.5) return;
  const winkel=()=>Math.tan(spanne(plan.neigungGrad,zufall())*Math.PI/180);
  for(let i=0;i<zahl;i++) {
    yield;
    const links=feld*i, rechts=links+feld;
    const mitte=links+feld*(.29+.42*zufall());
    // Türflügel und Durchgang frei halten. An Fenstern haftet die Achse
    // auf dem Putz, nur die äußeren Spreiten ragen vor die Laibung.
    const frei=(u:number,y:number,ab=u,von=y)=>!v.oeffnungen.some(o=>{
      const r=o.y1-o.y0>1.9 ? .58 : .065;
      return Math.max(u,ab)>o.u0-r && Math.min(u,ab)<o.u1+r &&
        Math.max(y,von)>o.y0-r && Math.min(y,von)<o.y1+r;
    });
    let fuss=mitte;
    for(let j=0;j<8;j++) {
      if(frei(fuss,boden(fuss)+.32)) break;
      fuss=links+.45+(feld-.90)*zufall();
    }
    const grund=boden(fuss), wurzel=ort(fuss,grund-.02);
    const hoch=v.traufe-grund;
    if(hoch<.85 || !frei(fuss,grund+.32)) continue;
    const ziel=jung ? spanne(plan.fussM,zufall()) : alt ? hoch : hoch*(.43+.5*zufall());
    const stufen=Math.max(1,Math.round(ziel/schritt));
    const a=winkel(), b=winkel(), drift=(zufall()-.5)*.49;
    // Ein eigener Farbton je Stock, unabhängig davon, welche seiner
    // Triebe die Öffnungen erreichen. Der Zufallsstrom bleibt räumlich.
    const streue=mulberry(v.saat ^ Math.imul(i+1,16777619));
    const ton=(2*streue()-1)*plan.tonstreuung;
    const linksPhase=streue()*2*Math.PI, rechtsPhase=streue()*2*Math.PI;
    // Einbuchtungen auf mehreren Höhen, je Seite unabhängig. Die
    // Leitachse behält ihren Halt auch auf schmalen Pfeilern.
    const einzug=(h:number,phase:number)=>plan.randM*(.42+.37*Math.sin(2.4*h+phase)+.21*streue());
    const saum=alt ? 0 : .34;
    const linksAb=Math.ceil((links+saum-fuss)/schritt), rechtsBis=Math.floor((rechts-saum-fuss)/schritt);
    const spitzen:number[]=[];
    for(let j=linksAb;j<=rechtsBis;j++) {
      // Benachbarte Zungen laufen unterschiedlich hoch aus, dazwischen
      // erreichen einzelne Leittriebe den Dachrand.
      spitzen.push(alt ? .93+.07*zufall() : .69+.31*zufall());
    }
    let nummer=0, krone:number|undefined, kopf=0;
    function blattlage(ort:Ort,groesse:number,winkel:number,normal=v.normal,flaeche?:Ort) {
      melde({ort,wurzel,normal,flaeche,vorstand:.04,groesse,ton,winkel,
        saat:v.saat+Math.imul(i+1,16777619)+Math.imul(++nummer,73856093)});
    }
    // Am Boden noch ohne Neigung ansetzen. Je Wandstreifen genügt
    // eine Geländeprobe, die Achse wächst von dort nur nach oben.
    const sockel:number[]=[];
    type Knoten={u:number;y:number};
    let vorher=new Map<number,Knoten>([[0,{u:fuss,y:grund}]]);
    // Je Seite ein schmaler Ausläufer, solange die Sehne auf dem
    // Mauerwerk bleibt. Höchstens 0,50 m Abstand pro Schritt (Setzung).
    function auslaeufer(p:Knoten,seite:number) {
      for(let j=0;j<3;j++) {
        const u=p.u+seite*(.27+.11*streue()), y=p.y+.14+.18*streue();
        if(u<.36 || u>v.laenge-.36 || y>v.traufe-.35 ||
           y<boden(u)+.09 || !frei(u,y,p.u,p.y)) break;
        // Je Blattlage 2 cm vor der vorherigen (Setzung), damit
        // überlappende Blätter nicht in derselben Ebene liegen.
        blattlage(ort(u,y,.025+.02*j),.86-.03*j,Math.atan2(u-p.u,y-p.y));
        p={u,y};
      }
    }
    const linksBei=Math.floor(stufen*(.29+.26*streue())), rechtsBei=Math.floor(stufen*(.55+.28*streue()));
    for(let r=0;r<stufen && vorher.size;r++) {
      if(r%2===0) yield;
      const t=(r+.5)/stufen, h=t*ziel, reihe=new Map<number,Knoten>();
      const rand=alt ? .18 : 1;
      const von=links+rand*einzug(h,linksPhase), bis=rechts-rand*einzug(h,rechtsPhase);
      const reichweite=Math.min(Math.max(-linksAb,rechtsBis),Math.ceil(h*Math.max(a,b)/schritt));
      // Von der Achse nach außen, auch seitlich am Sturz entlang.
      for(let k=0;k<=2*reichweite;k++) {
        const j=k%2 ? -(k+1)/2 : k/2, du=j*schritt;
        if(j<linksAb || j>rechtsBis || Math.abs(du)>h*(j<0?a:b)+.18) continue;
        if(r && t>spitzen[j-linksAb] && !(j===0 && alt)) continue;
        if(!r && j!==0 && !reihe.has(j-Math.sign(j))) continue;
        const u=fuss+du+(zufall()-.5)*.12+(r ? Math.sin(4*t)*drift : 0);
        const y=grund+h+(zufall()-.5)*.09;
        if(u<.27 || u>v.laenge-.27 || (j<0 && u<von) || (j>0 && u>bis)) continue;
        // Auch die Sehne zwischen zwei Haftstellen braucht Putz.
        // 80 cm ist die kleinste Kartenkante in diesem Bestand.
        const halt=(p?:Knoten)=>p && (p.u-u)**2+(p.y-y)**2<.8**2 && frei(u,y,p.u,p.y);
        if(!halt(vorher.get(j)) && !halt(reihe.get(j-Math.sign(j))) &&
           !halt(vorher.get(j-1)) && !halt(vorher.get(j+1))) continue;
        const stand=sockel[j-linksAb] ??= boden(u);
        if(y<stand+.09) continue;
        reihe.set(j,{u,y});
        // Kleinere, frischere Spreiten im diesjährigen Austrieb an
        // der Spitze und am freien Rand. Setzung 0,80–1,08 m je Karte.
        const frisch=jung || u-von<.32 || bis-u<.32 ? .76 : 0;
        const anteil=Math.max(frisch,.78*t)+.21*zufall();
        blattlage(ort(u,y,.018+.058*zufall()),1.08-.28*anteil,Math.atan2(du,h));
        if(r===stufen-1 && alt && (krone===undefined || zufall()<.24)) { krone=u; kopf=y; }
      }
      if(!jung && reihe.size && (r===linksBei || r===rechtsBei)) {
        const seite=r===linksBei?-1:1;
        const j=seite<0?Math.min(...reihe.keys()):Math.max(...reihe.keys());
        auslaeufer(reihe.get(j)!,seite);
      }
      vorher=reihe;
    }
    // Eigene Saat je Traufe. Die Entscheidung bleibt bei geänderter
    // Fensterzahl und nach dem Laden des Feinbodens dieselbe.
    if(krone===undefined || !v.dach || mulberry(v.saat ^ wild.saat)()>=plan.dachAnteil) continue;
    const {dick,neigung,laufM,normal=v.normal}=v.dach;
    const [dx,dz]=normal, norm=Math.hypot(neigung,1);
    const ueber=v.dach.ueber-krone*(nx*dz-nz*dx);
    // Keine Brücke quer über einen Rücksprung zum nächsten Gebäudeteil.
    if(ueber<=0 || ueber>=laufM || ueber>2) continue;
    const flaeche:Ort=[dx*neigung/norm,1/norm,dz*neigung/norm];
    const [x,,z]=ort(krone,kopf);
    function amDach(d:number,y:number,groesse:number,seite?:Ort,quer=0) {
      // Ab der Untersicht gilt das Koordinatensystem des Dachkörpers.
      blattlage([x+dx*d-dz*quer,y,z+dz*d+dx*quer],groesse,0,normal,seite);
    }
    // Von der Mauer zur Untersicht, außen um den Rinnenhalter
    // (D1621, 75+81 mm), auf der intakten Dachhaut in Richtung First.
    const rand=v.traufe;
    // Hinter dem Überstand ist die Wand bis zum Dachanschluss
    // höher als die Traufkante (siehe wandprofil in terrain.ts).
    const rest=rand+ueber*neigung-kopf;
    for(let j=1;j<Math.ceil(rest/schritt);j++) {
      blattlage(ort(krone,kopf+j*rest/Math.ceil(rest/schritt),.04),.84,0);
    }
    const n=Math.max(1,Math.ceil(ueber*norm/schritt));
    for(let j=0;j<n;j++) {
      const d=(j+.5)*ueber/n;
      amDach(d,rand+(ueber-d)*neigung,.84,[-flaeche[0],-flaeche[1],-flaeche[2]]);
    }
    amDach(ueber+.16,rand+dick*.5,.90);
    const laenge=Math.min(laufM-.4,(.85+1.35*zufall())/norm);
    for(let s=.17;s<laenge;s+=schritt/norm) {
      // 6 cm Reliefreserve für die Pfannen plus Kartenabstand.
      amDach(ueber-s,rand+dick+s*neigung+.06*norm,.94-.12*s/laenge,flaeche,.13*Math.sin(3*s));
    }
  }
}
