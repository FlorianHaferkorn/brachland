/** D1721. Standorte in Hausmetern, vom Licht an der freien Traufkante
 * und den feuchten Stellen am Sockel ausgehend. Keine Renderabhängigkeit. */
import type { Hausblatt } from '../data/schema.js';
import type { Hauslage } from './hauslage.js';
import { mulberry } from './wandschaden.js';

/** Meter zur nächsten Außenwand, an den Ecken radial. Der Pfad führt gerade
 * aus der Tür und weicht dann dem Bankende zu, bis er auf den Weg trifft.
 * Biegung als Setzung in m, dieselbe Kurve im Bodenprogramm. */
export function hausabstand(b: Hausblatt,u:number,v:number) {
  return Math.hypot(Math.max(-u,0,u-b.laenge),Math.max(0,Math.abs(v)-b.breite/2));
}

export function pfadabstand(b: Hausblatt,u:number,v:number) {
  const d = v-b.breite/2;
  if (d<0) return Infinity;
  return Math.abs(u-b.tuer.x+.12*d*(1-Math.exp(-d*.5)));
}

/** D1784. Halbe Breite des Trampelpfads in m, `lauf` Meter vor der Hauswand, `seite` -1 oder 1. Beide Ränder laufen
 * unabhängig, die Wellenlängen (1 bis 7 m) sind Setzung. Dieselbe Linie zeichnet das Bodenprogramm. */
export function trampelrand(b:Hausblatt,lauf:number,seite:number) {
  return b.spiel.umfeld.pfadM/2*(.78+.27*Math.sin(lauf*.93+2.1*seite+1.3*Math.sin(lauf*.41))
    +.17*Math.sin(lauf*2.7+1.7*seite+1.9*Math.sin(lauf*1.13)));
}

/** Meter bis zum Rand des Trampelpfads, innen negativ. Hinter `endeM` (gemessen ab der Hauswand) liegt der Weg. */
export function pfadrand(b:Hausblatt,u:number,v:number,endeM:number) {
  const d=v-b.breite/2;
  if(d<0 || d>endeM) return Infinity;
  return pfadabstand(b,u,v)-trampelrand(b,d,u-b.tuer.x+.12*d*(1-Math.exp(-d*.5))<0 ? -1 : 1);
}

export function freierHaussaum(lagen: Hauslage[]) {
  // Das 1-m-Raster der Wiese darf weder auf den Haustritt noch durch den
  // Kies und die festen Einbauten wachsen. Die eigenen Horste stehen genauer.
  return (x: number, z: number) => {
    for (const l of lagen) {
      const { b } = l, { breiteM, abstandM } = b.spiel.saum;
      if (Math.abs(x-l.mx) + Math.abs(z-l.mz) > b.laenge + b.breite) continue;
      const [u,v] = l.lokal(x,z);
      const umfeld = b.spiel.umfeld, d=hausabstand(b,u,v);
      if (d>umfeld.radiusM) continue;
      if (d<(v>b.breite/2 ? kiesbreite(l,u) : breiteM)+.45 || pfadabstand(b,u,v)<umfeld.pfadM/2+.5) return true;
      if (u < -abstandM || u > b.laenge + abstandM || v < -b.breite/2) continue;
      const vor = Math.abs(u-b.tuer.x) <= b.tuer.breite ? b.laube.tiefe : breiteM;
      if (v <= b.breite/2 + abstandM + vor) return true;
    }
    return false;
  };
}

/** An der Bank bleibt zusätzlich der Fußraum vor der Sitzkante frei.
 * Der Kies hat hier und am Hackstock die Breite des Türantritts. */
export function kiesbreite(l:Hauslage,u:number) {
  const {breiteM}=l.b.spiel.saum;
  const bank=l.teile.find(t=>t.art==='Bank');
  return breiteM+(bank && u>=bank.x0 && u<=l.b.tuer.x+l.b.tuer.breite ? l.b.tuer.tritt : 0);
}

function hoehe([klein,gross]:readonly number[], anteil:number) {
  return klein+(gross-klein)*anteil;
}

/** D272. Die flachen Rosetten belegen nur das untere Drittel ihrer Karte.
 * Hohe Stauden und Samenstände sollen mindestens 80 % ausfüllen (Setzung). */
export function wiesenkarten<T extends {art:string;groesse:number;hoehe?:number}>(kacheln:readonly T[]) {
  const hoch=(k:T)=>(k.hoehe ?? 0)>.8*k.groesse;
  return {
    gruen:kacheln.filter(k=>k.art==='gruen'),
    // Breite, dicht geschlossene D272-Scans für die untere Lage.
    decke:kacheln.filter(k=>k.art==='gruen' && k.hoehe && k.hoehe<.62*k.groesse),
    stauden:kacheln.filter(k=>k.art==='kraut' && hoch(k)),
    aehren:kacheln.filter(k=>(k.art==='halm' || k.art==='gruen') && hoch(k)),
  };
}

export function saumplan(l: Hauslage, art: 'gras'|'farn') {
  const { b, teile } = l, saum = b.spiel.saum, farn = art === 'farn';
  const wurf = mulberry(b.saat + (farn ? 0 : 1));
  const gruppen = farn ? [] : saumplan(l,'farn');
  const wuchs = b.spiel.umfeld.wuchshoeheM;
  const bank = teile.find(t=>t.art==='Bank');
  const orte: { u: number; v: number; mass: number; drehung: number; radius: number }[] = [];
  for (let i=0; i<saum[art]*48 && orte.length<saum[art]; i++) {
    // farn_scan_a.glb, Höhe über der Wurzel und halbe Grundrissdiagonale
    // auf mm aufgerundet. Die untersten 2 cm des Scans sitzen im Boden.
    const mass = farn ? hoehe(wuchs.farn,wurf())/.439 : hoehe(wuchs.sockel,wurf());
    const radius = mass * (farn ? Math.hypot(.442,.491) : .84);
    let u = wurf()*b.laenge;
    if (farn && i<saum.farn && bank) {
      // Zuerst neben der Bank und beim Fass, danach die übrige freie Wand.
      u = i%2 ? bank.x0-radius-wurf()*saum.breiteM : radius+saum.abstandM+wurf()*saum.breiteM;
    } else if (gruppen.length && wurf()<.56) {
      u = gruppen[Math.floor(wurf()*gruppen.length)].u + (wurf()*2-1)*saum.breiteM;
    }
    const v = b.breite/2 + Math.max(radius+b.stein.tiefe,kiesbreite(l,u)+(farn ? 0 : radius)) + saum.abstandM*wurf();
    if (u<0 || u>b.laenge || Math.abs(b.tuer.x-u) < b.tuer.breite+radius ||
        teile.some(t => u>t.x0-radius && u<t.x1+radius && v>t.z0-radius && v<t.z1+radius)) continue;
    if (gruppen.some(a=>Math.hypot(u-a.u,v-a.v)<.6*a.radius) ||
        orte.some(a => Math.hypot(u-a.u,v-a.v) < (radius+a.radius)*(farn ? .62 : .34))) continue;
    orte.push({ u, v, mass, radius, drehung:wurf()*Math.PI*2 });
  }
  return orte;
}

/** D272, niedrige Gräser auf der Böschung und Kräuter im Windschatten.
 * Die Kartendiagonale in der Horizontalen bleibt frei von Wänden und Weg.
 * Der vorhandene Teppich übernimmt außen. Am Haus staffeln sich die Trupps
 * dichter, weil die metergroße Wegmaske dort ganze Zellen herausnimmt. */
export function hauswiese(l:Hauslage, weg?: (x:number,z:number)=>number) {
  const {b,teile}=l, umfeld=b.spiel.umfeld, {breiteM}=b.spiel.saum;
  const w=b.breite/2, r=umfeld.radiusM, wurf=mulberry(b.saat+31);
  const wuchs=umfeld.wuchshoeheM, farne=saumplan(l,'farn'), saum=saumplan(l,'gras');
  // Setzung: 12 cm Mindestabstand verteilt die gleichen Horste auf
  // mehr Lücken. Am schmalen Pfadsaum 9 cm, in Staudengruppen 6 cm.
  const raster=.12, belegt=new Map<number, number[]>();
  const plan:{u:number;v:number;mass:number;drehung:number;kraut:boolean}[]=[];
  function streue(zahl:number,kraut:boolean) {
    for(let i=0,n=0;i<zahl*32 && n<zahl;i++) {
      // Der Pfad unterbricht die Weltwiese zellenweise. Zwei zusätzliche
      // Säume folgen seiner Biegung bis zum Weg. Setzung für beide 1 m.
      const ort=wurf(), pfad=!kraut && ort<.16, vorne=kraut || ort<.63;
      const v=vorne ? w+breiteM+(kraut ? wurf()**2*b.laube.tiefe : wurf()**1.5*r) : (wurf()*2-1)*(w+r);
      const u=pfad ? b.tuer.x-pfadabstand(b,b.tuer.x,v)+(wurf()<.5 ? -1 : 1)*(umfeld.pfadM/2+wurf())
        : vorne ? wurf()*b.laenge : (b.laenge+2*r)*wurf()-r;
      const d=hausabstand(b,u,v);
      if (d>r || d<breiteM) continue;
      const abstand=kraut ? .06 : pfadabstand(b,u,v)<umfeld.pfadM/2+1 ? .09 : raster;
      // Auf den letzten drei Metern übernimmt die bestehende Wiese.
      // Die Wuchshöhe bleibt erhalten, nur die Wurzeldichte läuft aus.
      const randanteil=Math.max(0,(d/r-.625)/.375);
      if (randanteil>0 && wurf()<randanteil**2*(3-2*randanteil)) continue;
      // Am Traufsaum mehr Feuchte, am Tritt niedriger. Ausläufer einer
      // Gruppe teilen sich den Standortvorteil, die Einzelhöhen streuen.
      const trupp=.5+.5*Math.sin(3*u+Math.sin(4*v))*Math.cos(3*v);
      const anteil=.72*wurf()+.28*trupp;
      const schutz=Math.min(1,Math.max(0,2-d/b.laube.tiefe),Math.max(0,pfadabstand(b,u,v)-umfeld.pfadM/2));
      const mass=kraut ? hoehe(wuchs.staude,anteil)
        : hoehe(wuchs.aussen,anteil)*(1-schutz)+hoehe(wuchs.sockel,anteil)*schutz;
      const rand=mass*(kraut ? .5 : .84);
      if (d+rand>r || d<(v>w ? kiesbreite(l,u) : breiteM)+rand ||
          pfadabstand(b,u,v)<umfeld.pfadM/2+rand ||
          teile.some(t=>u>t.x0-rand && u<t.x1+rand && v>t.z0-rand && v<t.z1+rand) ||
          (weg && weg(...l.welt(u,v))<=rand)) continue;
      if (v>w && (farne.some(a=>Math.hypot(a.u-u,a.v-v)<.65*a.radius+(kraut ? rand : 0)) ||
          saum.some(a=>Math.hypot(a.u-u,a.v-v)<abstand))) continue;
      const feld=Math.floor(u/raster)*4096+Math.floor(v/raster);
      let frei=true;
      for(let j=-1;j<=1 && frei;j++) for(let k=-1;k<=1;k++) {
        const liste=belegt.get(feld+4096*j+k);
        if (liste?.some(a=>(plan[a].u-u)**2+(plan[a].v-v)**2<abstand*abstand)) frei=false;
      }
      if (!frei) continue;
      const liste=belegt.get(feld);
      if (liste) liste.push(plan.length); else belegt.set(feld,[plan.length]);
      plan.push({u,v,mass,drehung:wurf()*Math.PI*2,kraut});
      n++;
    }
  }
  streue(umfeld.stauden,true);
  streue(umfeld.horste,false);
  return plan;
}

interface Knoten { u: number; y: number }
export interface Trieb { von: Knoten; bis: Knoten; radius: number; wein: boolean }

/** Abgewickelte Wand wie teile.py:efeu. u < 0 liegt am Giebel. Junge
 * Seitentriebe laufen unter der Bank und im Lichtspalt über dem Sturz
 * nach rechts. Längen, Abstände und Streuung nach dem Zielbild gesetzt. */
export function ranken(b: Hausblatt): Trieb[] {
  const { blatt, trieb, wurzeln } = b.vorplatz.efeu, f = b.fenster;
  const wurf = mulberry(b.saat+2), holz: Trieb[] = [];
  const achse = Math.min(...b.raster), frei = achse-f.breite-3*blatt;
  const grenze = b.geschoss-b.laube.balken-1.6*blatt;
  const oben = f.bruestung+f.hoehe+2*blatt, unten = f.bruestung-2*blatt;
  if (frei <= 0 || oben >= grenze || unten <= 0) return holz;

  let wein=false;
  function wachse(von: Knoten, u: number, y: number, r: number) {
    const n = Math.ceil(Math.hypot(u-von.u,y-von.y)/(3*blatt));
    let a = von;
    const knoten = [a];
    for (let i=1;i<=n;i++) {
      const t = i/n, streu = i===n ? 0 : blatt;
      const bis = { u:von.u+(u-von.u)*t+(wurf()-.5)*streu, y:von.y+(y-von.y)*t+(wurf()-.5)*streu };
      holz.push({ von:a, bis, wein, radius:r*(1-.66*t) });
      knoten.push(bis);
      a = bis;
    }
    return knoten;
  }
  for (const u of wurzeln) {
    const stamm = wachse({u,y:0},frei*.37,grenze,trieb);
    const ast = (t: number) => stamm[Math.round(t*(stamm.length-1))];
    wachse(ast(.08),achse*.74,unten,trieb*.62);
    wachse(ast(.2),frei*.94,oben*.68,trieb*.48);
    wachse(ast(.35),frei*.05,oben*.84,trieb*.55);
    // Ein eigener Eckknoten verhindert die Abkürzung durch das Mauerwerk.
    for (const t of [.5,.74]) {
      const ecke = wachse(ast(t),0,grenze*(t+.1),trieb*.52).at(-1)!;
      wachse(ecke,-f.breite*(t+.15),grenze*(t+.24),trieb*.42);
    }
    const kopf = wachse(ast(.65),frei*.81,oben,trieb*.51).at(-1)!;
    wachse(kopf,achse+f.breite*.65,grenze-.4*blatt,trieb*.38);
    wachse(ast(.95),achse*.55,grenze-.7*blatt,trieb*.33);
  }
  // Zwei ältere Reben. Kurze Seitenzweige gehen in wechselnder Richtung
  // von den verholzten Hauptachsen ab. Der Wein erreicht die Unterkante
  // der Laube und folgt am Giebel der Mauer, ohne die Ecke zu schneiden.
  for(const u of b.spiel.umfeld.wein) {
    wein=true;
    const kopf=b.geschoss-b.laube.balken-blatt*.5;
    const stamm=wachse({u,y:0},frei*(.28+.57*wurf()),kopf,trieb*1.6);
    for(let j=1;j<stamm.length-1;j++) {
      const a=stamm[j], hoehe=Math.min(kopf-blatt,a.y+.15+.33*wurf());
      if (j%3===1) {
        const ecke=wachse(a,0,(a.y+hoehe)*.5,trieb*.77).at(-1)!;
        const rebe=wachse(ecke,-(.42+wurf()*.67),hoehe,trieb*.53);
        for (const k of rebe.slice(1,-1))
          wachse(k,k.u-.12,Math.min(kopf-blatt,k.y+.31),trieb*.29);
      } else {
        const ende=hoehe<unten ? achse*.63 : hoehe>oben && a.y>oben ? achse*.81 : frei;
        wachse(a,ende*(.63+.37*wurf()),hoehe,trieb*.61);
      }
    }
  }
  return holz;
}
