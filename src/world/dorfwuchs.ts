/** D1621 · Verwilderung am Haus. Alle Längen in m. Richtwerte außer Efeu sind Setzungen.
 * Die Hausgeometrie liefert nur Standorte mit Halt und Tageslicht. */
import dorf from '../../content/dorfheute.json';
import wild from '../../content/wildwuchs.json';
import type { EfeuKarte } from './efeukarten.js';
import { WILDWUCHS_AN } from './wildwuchs.js';
import { dorfmessAus } from './dorfheute.js';
import massstab from '../../content/massstab.json';
import type { Blockhaut, Dorfteil, Giebelwuchs } from './dorfteil.js';
import { wachseEfeu, type Oeffnung, type WuchsKnoten } from './efeuwuchs.js';
import { mulberry } from './wandschaden.js';

type Ort = readonly [number, number, number];
type Vektor = [number, number, number];
const EFEU = massstab.referenzen.find(r => r.id === 'efeublatt')!;
const W = dorf.wuchs;
const mal = (p: Ort, f: number): Vektor => [p[0] * f, p[1] * f, p[2] * f];
const plus = (p: Ort, v: Ort, f = 1): Vektor => [p[0] + f * v[0], p[1] + f * v[1], p[2] + f * v[2]];
const einheit = (v: Ort, laenge: number) => mal(v, laenge / Math.hypot(...v));
const kreuz = (a: Ort, b: Ort): Vektor => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const spanne = ([a, b]: readonly number[], t: number) => a + t * (b - a);

/** Fußpunkt am Ast, Blattspitze bzw. nächster Knoten genau eine Achsenlänge weiter. */
function trieb(teile: Dorfteil[], fuss: Ort, y: Vektor, breite: number, farbe: string, blattNormal?: Ort) {
  // Blattflächen stehen am Mauerwerk zum seitlichen Licht, im Freien eher zum Himmel.
  const norm: Ort = blattNormal ?? [0,1,0];
  const quer = kreuz(y,norm);
  const x = einheit(Math.hypot(...quer) > .001 ? quer : kreuz(y,[0,0,1]), breite);
  teile.push({ form: blattNormal ? 'blatt' : 'rohr', ort: plus(fuss, y, .5), x, y, z: einheit(kreuz(x,y), breite), farbe });
}

interface Rankwand {
  wildkarte?: (k:EfeuKarte)=>void;
  start: readonly [number, number];
  normal: readonly [number, number];
  laenge: number;
  boden: (x: number, z: number) => number;
  oeffnungen: readonly Oeffnung[];
  traufe: number;
  saat: number;
  feuchte: number;
  /** Oberkante der Platte in m. start und laenge beschreiben genau ein Balkonfeld. */
  balkon?: number;
  /** Nur an intakter Traufe. Steigung ist die Höhendifferenz je horizontalem Meter. */
  dach?: { ueber: number; dick: number; neigung: number };
}

export function dorfRanke(teile: Dorfteil[], v: Rankwand): void {
  if (dorfmessAus('ranken') || v.feuchte < W.feuchteMin || v.laenge < 1.5) return;
  if (v.balkon !== undefined) {
    // 18 cm Platte (betonbalkon), 10 cm Blattreserve zusätzlich zum
    // Endabstand des Wuchsmodells. Ein zweiter Stock keimt im Laub darüber.
    rankstock(teile, { ...v, traufe: v.balkon - .28, dach: undefined, balkon: undefined });
    rankstock(teile, { ...v, saat: v.saat ^ 0x3c813a9 });
    return;
  }
  rankstock(teile, v);
}

/** D1701 · Am Holzhaus 506 verlaufen die Wandmeter von rechts nach links.
 * Der breiteste Sockelpfeiler liegt rechts der Tür bzw. zwischen den linken Fenstern.
 * Je zwei Stämme teilen sich den Pfeiler. Die dicht überlappenden alten Blätter
 * sitzen als Polster hinter den vorstehenden, einzeln gewölbten Spreiten. */
export function giebelefeu(teile: Dorfteil[], wuchs: Giebelwuchs, v: Rankwand, schwelle: number, rinneAmEnde: boolean) {
  if (dorfmessAus('ranken') || v.feuchte < W.feuchteMin) return;
  const m = W.giebelefeu, zufall = mulberry(v.saat), [nx,nz] = v.normal;
  const licht: Ort = [nx,.55,nz], aussen: Ort = [nx,0,nz], quer: Ort = [-nz,0,nx];
  const ort = (u: number,y: number,d: number): Vektor =>
    [v.start[0]-nz*u+nx*d,y,v.start[1]+nx*u+nz*d];
  const bodenBei=(u:number,d:number)=>{
    const [x,,z]=ort(u,0,d);
    return v.boden(x,z);
  };
  const unten=v.oeffnungen.filter(o=>o.y0<schwelle).sort((a,b)=>a.u0-b.u0);
  const pfeiler=[0,...unten.map(o=>o.u1)].map((u,i)=>({u,breite:(unten[i]?.u0??v.laenge)-u}))
    .sort((a,b)=>b.breite-a.breite)[0];
  const breite=Math.min(m.sockelBreiteM[1],pfeiler.breite);
  if(breite<m.sockelBreiteM[0]) return;
  wuchs.waende.push({start:v.start,normal:v.normal,laenge:v.laenge});
  const links=pfeiler.u+breite, rechts=pfeiler.u;
  // Auch das 35 cm überstehende Vordach aus terrain.ts frei halten.
  const tuer=unten.find(o=>o.y1-o.y0>2);
  const sperren=tuer ? [...v.oeffnungen,
    {u0:tuer.u0-.35,u1:tuer.u1+.35,y0:tuer.y1+.5,y1:tuer.y1+.74}] : v.oeffnungen;
  // Reserve für die gewölbte Spreite um die ganze Sehne.
  const frei = (u: number,y: number,s: number,h: number) =>
    Math.min(u,s) >= .13 && Math.max(u,s) <= v.laenge-.13 && Math.max(y,h) < v.traufe-.13 &&
    !sperren.some(o=>o.u0<Math.max(u,s)+.13 && o.u1>Math.min(u,s)-.13 &&
      o.y0<Math.max(y,h)+.13 && o.y1>Math.min(y,h)-.13);
  const ab=teile.length, mitte=(links+rechts)/2, grund=bodenBei(mitte,.07);
  function polster(u:number,y:number,kante:number,quer:[number,number]=[0,0]) {
    const r=kante/2;
    let u0=Math.max(0,u-r),u1=Math.min(v.laenge,u+r),y0=Math.max(bodenBei(u,.04)-.02,y-r),y1=Math.min(v.traufe,y+r);
    // Seitlich an der Laibung stutzen, über dem Sturz darf der Rand hängen.
    for(const o of sperren) {
      if(y0>=o.y1 || y1<=o.y0 || u0>=o.u1 || u1<=o.u0) continue;
      if(u<o.u0) u1=o.u0-.012;
      else if(u>o.u1) u0=o.u1+.012;
      else if(y>=o.y1) y0=o.y1+.012;
      else if(y<=o.y0) y1=o.y0-.012;
      else return;
    }
    if(u1-u0<.12 || y1-y0<.12) return;
    // Das 7 cm starke Band unter der Schalung bleibt hinter dem Laub.
    const d=spanne(m.polsterM,zufall())+(y0<schwelle+.09 && y1>schwelle-.10 ? .07 : 0);
    const s=(u0+u1)/2,h=(y0+y1)/2;
    // Der Grünkanal im Atlas unterscheidet die Spreiten (tools/efeukarten.py).
    // Ab der halben Wuchshöhe bleiben zunehmend die hellen, jungen Blätter.
    const lichtung=(quer[0] || quer[1]) ? .113+.029*Math.max(0,(h-grund-2.8)/2.8) : 0;
    wuchs.karten.push({ort:ort(s,h,d),normal:v.normal,quer,lichtung,breite:u1-u0,hoehe:y1-y0,kante,
      versatz:[u-s,h-y],winkel:(zufall()-.5)*.98,kachel:Math.floor(4*zufall())});
  }
  // Wechselständige Blätter auf einem kurzen Abschnitt statt gleichmäßiger
  // Einzelpunkte. Ältere Spreiten überdecken den Ansatz der nächsten Reihe.
  function belaube(a: Ort,b: Ort,alter: number) {
    const weg=plus(b,a,-1), n=Math.max(1,Math.round(Math.hypot(...weg)/spanne(m.bueschelabstandM,1-alter)));
    for(let i=0;i<n;i++) {
      const zahl=alter>.85 ? 4 : 1, vorzeichen=zufall()<.5 ? -1 : 1;
      const mitte=(i+.38+.24*zufall())/n;
      for(let j=0;j<zahl;j++) {
        const fuss=plus(a,weg,mitte+.17*(j-(zahl-1)/2)/n);
        const lang=EFEU.min+(EFEU.max-EFEU.min)*(.49+.24*alter+.26*zufall());
        const breit=Math.min(.07,Math.max(.04,.79*lang));
        const seite=(j%2 ? -1 : 1)*vorzeichen*(.44+.55*zufall());
        const achse=plus(mal(quer,seite),aussen,.24+.26*zufall());
        achse[1]=-.28-.6*j/zahl;
        const ton=m.laub[alter<.32 ? 2 : zufall()<.5 ? 0 : 1];
        trieb(teile,fuss,einheit(achse,lang),breit,ton,licht);
      }
    }
  }
  // Setzungen in m. Die Hafttriebe umwachsen das 7 cm starke Geschossband.
  // Auf beiden Seiten steht eine Stützstelle vor dem Balken.
  const knoten=(u:number,y:number,d=Math.abs(y-schwelle)<.16 ? .07+m.triebM[0] : spanne(m.triebM,zufall())) =>
    ({u,y,p:ort(u,y,d)});
  type Knoten=ReturnType<typeof knoten>;
  function heftung({u,y,p}:Knoten) {
    if(Math.abs(y-schwelle)>.22) trieb(teile,p,plus(ort(u,y-.014,-.002),p,-1),m.haftwurzelM,'#432f21');
  }
  const triebe:Knoten[]=[];
  function wachse(a:Knoten,b:Knoten,dicke:number,breite:number,alter:number) {
    triebe.push(b);
    trieb(teile,a.p,plus(b.p,a.p,-1),dicke,'#52432d');
    if(a.y>grund) belaube(a.p,b.p,alter);
    // Querschnitt senkrecht zur örtlichen Triebachse. In Wandmetern
    // läuft die Karten-X-Achse entgegen u, die Y-Achse nach oben.
    const du=b.u-a.u, dy=b.y-a.y, weg=Math.hypot(du,dy);
    const n=Math.ceil(weg/m.reihenabstandM);
    for(let i=0;i<n;i++) {
      const t=(i+.5)/n, y=a.y+dy*t;
      if(y<grund+1.23) continue;
      const r=Math.max(m.zungeM[0],breite*(.68+.32*zufall()))/2;
      polster(a.u+du*t,y,spanne(m.kartenkanteM,zufall()),[dy/(weg*r),du/(weg*r)]);
    }
  }
  function haenge(a:Knoten,seite:number) {
    // Nach Verlust des Halts biegt die freie Spitze unter Eigengewicht ab.
    const lang=spanne(m.hangM,zufall()), seit=seite*.32*lang;
    const b=knoten(a.u+seit,a.y-.23*lang,.112);
    const rest=lang-Math.hypot(...plus(a.p,b.p,-1));
    if(rest<=Math.hypot(seit*.22,.01)) return;
    const c=knoten(b.u+seit*.22,b.y-Math.sqrt(rest**2-(seit*.22)**2-.01**2),.122);
    if(!frei(a.u,a.y,c.u,c.y) || (a.y>schwelle-.16 && c.y<schwelle+.16)) return;
    trieb(teile,a.p,plus(b.p,a.p,-1),.008,'#57482e');
    trieb(teile,b.p,plus(c.p,b.p,-1),.005,'#657037');
    belaube(b.p,c.p,.12);
  }

  // Am Stock teilen sich die alten Triebe in breite, überlappende Fächer.
  // Der Atlas fasst deren kleine Seitenäste zusammen. Oberhalb des Sockels
  // wird jede Zunge von einem eigenen verholzten Trieb getragen.
  for(let y=grund+.10;y<grund+1.28;y+=m.reihenabstandM*.93) {
    for(let i=0;i<4;i++) polster(rechts+breite*(i+.5)/4,y+.08*(zufall()-.5),m.kartenkanteM[1]);
  }
  for(const seite of [-1,1]) {
    const u0=mitte+seite*.245*breite, vor=spanne(m.triebM,zufall());
    let a=knoten(u0,bodenBei(u0,vor)-m.bodenEinstandM,vor);
    const haupt=rinneAmEnde ? seite>0 : seite<0;
    const kopf=v.traufe-(haupt ? .15 : .37+.63*zufall());
    const achse:Knoten[]=[];
    // Blick zum offenen Himmel zwischen den oberen Fenstern. Auf der
    // Türseite führt der freie Zwischenraum über dem Vordach zur Fensterecke.
    const fenster=v.oeffnungen.find(o=>o.y0>schwelle && u0>=o.u0 && u0<=o.u1);
    const ziel=fenster ? fenster.u1+.53 : u0;
    const stufen=[grund+.28,grund+.68,grund+1.13,grund+1.58,schwelle-.46,
      schwelle-.15,schwelle+.15,schwelle+.56,schwelle+.78,schwelle+1.18,schwelle+1.42,schwelle+1.92,schwelle+2.38,kopf];
    for(const y of stufen) {
      if(y<=a.y || y>kopf) continue;
      const versatz=.27*(zufall()-.5);
      let s=u0+versatz;
      if(fenster && tuer) {
        const rand=tuer.u0-.51;
        if(y<schwelle+.56) s=Math.min(s,rand);
        else if(y===schwelle+.56) s=rand;
        else if(y===schwelle+.78) s=fenster.u1+.17;
        else s=ziel+versatz;
      }
      const b=knoten(s,y);
      if(!frei(a.u,a.y,b.u,y)) break;
      const alter=Math.max(.22,1-.8*(y-grund)/(kopf-grund));
      wachse(a,b,m.stammM*alter,spanne(m.zungeM,alter),y<grund+m.sockelzoneM ? 1 : alter);
      if(achse.length%2===0 && achse.length>0) heftung(b);
      achse.push(b);
      a=b;
    }

    // Seitenknospen konkurrieren um die hellen Lücken. Die Richtung der
    // Mutterachse wirkt nach, mit jedem Schritt zieht es stärker aufwärts.
    for(const [i,ansatz] of achse.entries()) {
      if(i===achse.length-1) { haenge(ansatz,seite); break; }
      // Am Balken und den kurzen Zwischenstücken am Fenster trägt
      // der Haupttrieb keine weitere Gabel. Am Sockel jede zweite Knospe.
      if(Math.abs(ansatz.y-schwelle)<.2 || i===1 ||
          (ansatz.y>schwelle && ansatz.y-achse[i-1].y<.25)) continue;
      const tief=ansatz.y<grund+1.2;
      const richtung=i%3===1 && !tuer ? -seite : seite;
      let neigung=richtung*(.67+zufall()), ast=ansatz;
      const schritte=tief ? 2 : 2+Math.floor(zufall()*3);
      for(let j=0;j<schritte;j++) {
        const y=ast.y+(tief ? .31 : .26+.22*zufall());
        if(ast.y<schwelle+.16 && y>schwelle-.16) break;
        // Freie Wand vorziehen. Bei fehlendem Halt endet der Ast,
        // statt rechtwinklig am Fenster weiterzulaufen.
        const du=neigung*(y-ast.y);
        // Lichtsuche als Näherung über unbesetzte Wand. Schatten der
        // Nachbartriebe in einem Radius von 25 cm, leichter Vorrang für die
        // bisherige Richtung. Am alten Stammfuß schließt sich die Decke.
        const freiesLicht=(u:number)=>triebe.reduce((wert,k)=>wert-Math.max(0,
          1-Math.hypot(u-k.u,y-k.y)/m.lichtsucheM),0);
        const wege=[du,.63*du,-.35*du].map(d=>ast.u+d).filter(u=>frei(ast.u,ast.y,u,y));
        if(!wege.length) break;
        const s=tief ? wege[0] : wege.reduce((best,u)=>freiesLicht(u)>freiesLicht(best)+.25 ? u : best);
        const b=knoten(s,y);
        const alter=tief ? .91 : .48-.30*j/schritte;
        wachse(ast,b,.012-.006*j/schritte,spanne(m.zungeM,(1-j/schritte)*(.46+.54*zufall())),alter);
        ast=b;
        neigung=.56*neigung+.69*(zufall()-.5);
      }
      if(ast!==ansatz && !tief) { heftung(ast); haenge(ast,richtung); }
      if(!tuer && ansatz.y===schwelle-.46) {
        // Vom Pfeiler über den äußeren Sturz, mit freien Enden am Rahmen.
        let arm=ansatz;
        for(let j=0;j<3;j++) {
          const b=knoten(arm.u+seite*(.38+.16*zufall()),j===0 ? schwelle-.23 : arm.y-.275);
          if(!frei(arm.u,arm.y,b.u,b.y)) break;
          wachse(arm,b,.011,.32-.06*j,.4);
          if(j!==1) heftung(b);
          haenge(b,seite);
          arm=b;
        }
      }
    }
    // Ein letzter Fächer über dem Sturz des oberen Fensters.
    const oben=achse.at(-1);
    if(oben && oben.y>schwelle+2.5) {
      let arm=oben;
      for(let j=0;j<2;j++) {
        const b=knoten(arm.u+seite*.48,arm.y-.16);
        if(!frei(arm.u,arm.y,b.u,b.y)) break;
        wachse(arm,b,.009,.21,.23);
        heftung(b);
        haenge(b,seite);
        arm=b;
      }
    }
  }
  for(let i=ab;i<teile.length;i++) if(teile[i].form==='blatt') wuchs.nah.add(teile[i]);
}

/** Ein Hafttrieb kann seitlich am Sturz weiterlaufen, aber keine Öffnung
 * überspringen. Ein Platz gilt als bewachsenes Wandstück von Schritt² m².
 * Das ist die Fläche des Fächers, keine gemessene Deckung der Blattpixel. */
function efeufaecher(v:Rankwand, wurzel:Ort, ansatz:number, zufall:()=>number) {
  const [nx,nz]=v.normal, schritt=wild.brachensaum.rankabstandM;
  const {faecherGrad,zieldeckung}=wild.saum3;
  const hoehe=v.traufe-wurzel[1];
  const ziel=Math.ceil(v.laenge*hoehe*spanne(zieldeckung,zufall())/(schritt*schritt));
  const neigung=()=>Math.tan(spanne(faecherGrad,zufall())*Math.PI/180);
  const links=neigung(), rechts=neigung();
  const fuss=Math.min(v.laenge-.59,Math.max(.59,ansatz));
  const sockel=new Map<number,number>();
  let vorher=new Set([0]), zahl=0;
  for(let h=schritt;h<hoehe && vorher.size && zahl<ziel;h+=schritt) {
    const reihe=new Set<number>();
    const reichweite=Math.min(v.laenge,h*Math.max(links,rechts))/schritt;
    for(let i=0;i<=reichweite && zahl<ziel;i++) for(const j of i ? [-i,i] : [0]) {
      if(zahl>=ziel || i*schritt>h*(j<0?links:rechts)) continue;
      const nachbar=j-Math.sign(j);
      if(!vorher.has(j) && !vorher.has(j-1) && !vorher.has(j+1) && !reihe.has(nachbar)) continue;
      // Einzelne Enden bleiben zurück. Ein benachbarter Trieb kann die
      // Lücke im nächsten Jahr schließen, auch oberhalb eines Sturzes.
      if(h>hoehe*.6 && zufall()<.17) continue;
      const u0=fuss+j*schritt, u=u0+(zufall()-.5)*.09, y=wurzel[1]+h+(zufall()-.5)*.09;
      const groesse=1-.12*h/hoehe-.06*zufall(), r=.59*groesse;
      if(u<r || u>v.laenge-r || y+r>v.traufe ||
        v.oeffnungen.some(o=>u+r>o.u0 && u-r<o.u1 && y+r>o.y0 && y-r<o.y1)) continue;
      const x=v.start[0]-u*nz,z=v.start[1]+u*nx;
      if(!sockel.has(j)) sockel.set(j,v.boden(v.start[0]-u0*nz,v.start[1]+u0*nx));
      if(y<sockel.get(j)!+.26) continue;
      reihe.add(j);
      v.wildkarte!({ort:[x,y,z],normal:v.normal,wurzel,vorstand:.04,groesse,
        winkel:0,saat:v.saat+Math.imul(++zahl,73856093)});
    }
    vorher=reihe;
  }
}

function rankstock(teile: Dorfteil[], v: Rankwand, nurHolz=false) {
  const zufall = mulberry(v.saat), [nx,nz] = v.normal;
  const faecher=!!v.wildkarte && v.balkon===undefined && !nurHolz;
  if(faecher && zufall()>=wild.saum3.efeuAnteil) return;
  const rand = v.balkon === undefined ? 0 : .21;
  const laenge = Math.min(2.4, v.laenge - 2*rand), links = zufall() < .5;
  const ab = faecher ? (v.laenge-laenge)*(.16+.68*zufall()) : links ? rand : v.laenge - laenge - rand;
  const ort = (u: number, y: number, d = .017): Vektor =>
    [v.start[0] - (ab + u) * nz + d * nx, y, v.start[1] + (ab + u) * nx + d * nz];
  const bodenBei = (u: number) => {
    if (v.balkon !== undefined) return v.balkon + .06;
    const [x,,z] = ort(u,0);
    return v.boden(x,z);
  };
  // Abstand auch für die größte Spreite und die Sehne zwischen zwei Knoten.
  const frei = v.oeffnungen.map(o => ({ u0: o.u0 - ab - .21, u1: o.u1 - ab + .21, y0: o.y0 - .21, y1: o.y1 + .21 }));
  const ecke = v.balkon === undefined ? undefined : { seite: (links ? -1 : 1) as -1|1, stock: v.traufe - v.balkon };
  const { strecken } = wachseEfeu({ laenge, bodenBei, traufe: v.traufe, oeffnungen: frei, ecke,
    staerke: Math.min(1, .62 + .5 * v.feuchte), ueberwaechst: false, zufall });

  // Den höchsten zusammenhängenden Haupttrieb wählen. Seitenzweige des Bestands teilen
  // dessen Ansatzpunkt. Beim Zusammenfassen von Strecken diesen Knoten erhalten.
  const haupt: WuchsKnoten[][] = [], zweige: WuchsKnoten[][] = [];
  const ketten = new Map<WuchsKnoten, WuchsKnoten[]>();
  for (const {a,b} of strecken) {
    if (a.ordnung > 1) continue;
    let kette = ketten.get(a);
    if (!kette) {
      kette = [a];
      (a.ordnung === 0 ? haupt : zweige).push(kette);
    }
    kette.push(b);
    ketten.set(b,kette);
  }
  const stamm = haupt.sort((a,b) => b.at(-1)!.y - a.at(-1)!.y)[0];
  if (!stamm || stamm.length < 5) return;
  if (faecher) efeufaecher(v,ort(stamm[0].u,stamm[0].y,0),ab+stamm[0].u,zufall);
  if (v.balkon !== undefined) {
    // Ein Polster verrotteten Laubs in der Fuge trägt den Stammfuß.
    teile.push({ form:'kugel', ort:ort(stamm[0].u, v.balkon + .04, .08), farbe:'#3e3222',
      x:[nz*.46,0,-nx*.46], y:[0,.105,0], z:[nx*.16,0,nz*.16] });
  }
  const aeste = zweige.filter(z => z.length >= 4 && stamm.some(k => k.u === z[0].u && k.y === z[0].y))
    .sort((a,b) => b.length - a.length).slice(0,3);
  // Europäische Wildrebe: braucht Rankhilfe. Nur an besonnten Efeustämmen (Süden = +z).
  const wein = nz > -.25 && zufall() < .68;
  const bewachsen = (a: Ort, b: Ort, dicke: number, dach = false, dunkel = false) => {
    const dy = plus(b,a,-1);
    trieb(teile, a, dy, dicke, '#52432d');
    if (nurHolz) return;
    if (wein) trieb(teile, plus(a, [nx,0,nz], .012), dy, .013, '#70503b');
    if (dunkel) return;
    const n = Math.ceil(Math.hypot(...dy) * (dach ? 28 : v.balkon === undefined ? 14 : 20));
    for (let i = 0; i < n; i++) {
      const rebe = wein && i % 2 === 1;
      const fuss = plus(plus(a,dy,(i + zufall()) / n), [nx,0,nz], rebe ? .012 : 0);
      if (v.balkon !== undefined && fuss[1] < v.balkon + .17) continue;
      const l = rebe ? spanne(W.weinblatt,zufall()) : EFEU.min + (EFEU.max - EFEU.min) * zufall() ** 1.6;
      const quer = (zufall() < .5 ? -1 : 1) * (.35 + zufall());
      const seitlich = dach ? zufall() - .5 : .25 + zufall() * .52;
      const auf = dach ? .4 - seitlich * v.dach!.neigung : zufall() - .68;
      const richtung = plus([-nz * quer, auf, nx * quer], [nx,0,nz], seitlich);
      const farbe = rebe ? (zufall() < .48 ? '#973f29' : '#858139') : (zufall() < .5 ? '#60753a' : '#7b9045');
      trieb(teile, fuss, einheit(richtung,l), rebe ? .92*l : Math.min(.07,.82*l), farbe, dach ? [0,1,0] : [nx,.28,nz]);
    }
  };
  for (const triebverlauf of [stamm,...aeste]) {
    let a = triebverlauf[0];
    for (let i = 1; i < triebverlauf.length; i++) {
      const b = triebverlauf[i];
      if (i % 3 && i + 1 < triebverlauf.length && !aeste.some(([k]) => k.u === b.u && k.y === b.y)) continue;
      bewachsen(ort(a.u,a.y),ort(b.u,b.y),a.ordnung ? .014 : .032);
      a = b;
    }
  }
  // Unter dem Überstand bis zur Regenrinne, dann um die Kante auf die Pfannen.
  const {u,y} = stamm.at(-1)!;
  if (!v.dach || v.traufe - y > .24) return;
  const { ueber, dick, neigung } = v.dach;
  const unten = (d: number) => v.traufe + (ueber - d) * neigung - .017*Math.hypot(1,neigung);
  // Rinnenachse 75 mm vor der Stirn, Außenradius mit Haltern 81 mm.
  // Der Trieb wächst unter der Stirn vorbei und legt sich über den Wulst.
  const aussen = ueber + .18, oben = v.traufe + dick + .08*Math.hypot(1,neigung);
  const knick = ort(u,unten(.017)), rinne = ort(u,v.traufe - .15,aussen);
  bewachsen(ort(u,y), knick,.032,false,true);
  bewachsen(knick,ort(u,unten(ueber-.13),ueber-.13),.032,false,true);
  bewachsen(ort(u,unten(ueber-.13),ueber-.13),rinne,.032,false,true);
  bewachsen(rinne,ort(u,oben,aussen),.03);
  let spitze = ort(u,oben,aussen);
  for (let i = 0; i <= 4; i++) {
    const b = ort(u + .10*Math.sin(i), oben + i*.21*neigung - (nurHolz && i>0 ? .07*Math.hypot(1,neigung) : 0), ueber - i*.21);
    bewachsen(spitze,b,.028 - .003*i,true);
    spitze = b;
  }
}

interface Keimplatz {
  wurzel: Ort;
  saat: number;
  feuchte: number;
  balkon?: boolean;
  /** Balkon: lichte Höhe. Sonst Höhe bis zur Oberkante der Öffnung, 0 bei fehlendem Dach. */
  frei: number;
}

export function dorfGehoelz(teile: Dorfteil[], v: Keimplatz): void {
  // Für enge Dachöffnungen und Balkonfugen fehlt ein passender Baum im Bestand.
  if (WILDWUCHS_AN) return;
  if (v.feuchte < W.feuchteMin || v.frei < 0 || (v.balkon && v.frei < W.balkonHoehe[0] + .2)) return;
  const zufall = mulberry(v.saat);
  const k = zufall();
  const art = k < .33 && (v.balkon || v.frei < 2) ? 'holunder' : k < .65 ? 'birke' : 'esche';
  const rinde = art === 'birke' ? '#bcb59e' : art === 'esche' ? '#655543' : '#554638';
  const laub = art === 'birke' ? '#87983f' : art === 'esche' ? '#667e38' : '#556a30';
  const anteil=zufall();
  const h = v.balkon ? Math.min(v.frei-.2, spanne(W.balkonHoehe,anteil)) : spanne(W.dachHoehe,anteil);
  const fuss = v.wurzel;
  if (v.balkon) {
    // Humus und Laub in der Fuge auf der Betonplatte. Nur Jungwuchs.
    teile.push({ form: 'kugel', ort: plus(fuss,[0,.025,0]), x: [.4,0,0], y: [0,.12,0], z: [0,0,.4], farbe: '#35291c' });
  }
  const schaft = v.balkon ? 0 : v.frei;
  const basis = plus(fuss,[0,schaft,0]);
  const d = .014 * (h + schaft);
  if (schaft > 0) trieb(teile,fuss,[0,schaft,0],d,rinde);
  // Der schlanke Stamm bleibt bis ins Freie senkrecht. Erst über der Dachkante fächert sich die Krone auf.
  const achse: Vektor = [(zufall()-.5)*.12*h,h,(zufall()-.5)*.12*h];
  trieb(teile,basis,achse,d*.72,rinde);
  const drehung = zufall()*Math.PI*2;
  for (let i = 0; i < 10; i++) {
    const gegenstaendig = art !== 'birke';
    const anteil = (gegenstaendig ? i-i%2 : i) / 10;
    const winkel = drehung + (gegenstaendig ? Math.floor(i/2)*Math.PI/2 + i%2*Math.PI : i * 2.4);
    const richtung: Vektor = [Math.cos(winkel),0,Math.sin(winkel)];
    const p = plus(basis,achse,art === 'holunder' ? anteil*.24 : .13 + .75 * anteil);
    const breite = Math.min(v.balkon ? .19 : .74,h * (.21 + .21*zufall())) * (1 - .55 * anteil);
    const ast = plus(mal(richtung,breite),[0,h * (art === 'holunder' ? .61 : .14),0]);
    trieb(teile,p,ast,.009*h,'#524133');
    for (let a = 0; a < 2; a++) {
      const zweig = plus(p,ast,.66 + a*.34);
      const fieder = plus(mal(richtung,.09),[Math.sin(winkel),0,-Math.cos(winkel)],a ? .11 : -.11);
      fieder[1] = (art === 'birke' ? -.095 : .086) + .05*zufall();
      trieb(teile,zweig,fieder,.005,'#686039');
      for (let j = 0; j < 7; j++) {
        const ort = plus(zweig,fieder,gegenstaendig ? Math.floor(j/2)/3 : j/6);
        const laenge = (art === 'birke' ? .045 : .066) + .026*zufall();
        const richt = j === 6 ? fieder : plus(mal(fieder,.32),[fieder[2],.04,-fieder[0]], j % 2 ? .7 : -.7);
        trieb(teile,ort,einheit(richt,laenge), laenge * (gegenstaendig ? .43 : .81), zufall() < .24 ? '#778538' : laub, [0,1,0]);
      }
    }
  }
}

/** 1709. Die Hafttriebe stammen aus demselben Wuchsmodell wie im Tal.
 * Seitliche Ausläufer tragen Blattbüschel, ihre Enden einzelne Blätter. */
export function blockgruen(haut:Blockhaut, teile:Dorfteil[], v:Rankwand,
  frei:(x:number,z:number)=>boolean) {
  if(v.feuchte<W.feuchteMin || v.laenge<1.5 || v.balkon===undefined) return;
  const {balkon}=v, [nx,nz]=v.normal, zufall=mulberry(v.saat^0x6a8cd4);
  const quer:Vektor=[-nz,0,nx], aussen:Vektor=[nx,0,nz], auf:Vektor=[0,1,0];
  const ort=(u:number,y:number,d:number):Vektor=>[v.start[0]-nz*u+d*nx,y,v.start[1]+nx*u+d*nz];
  const abstand=(p:Ort)=>(p[0]-v.start[0])*nx+(p[2]-v.start[1])*nz;
  const laengs=(p:Ort)=>(p[2]-v.start[1])*nx-(p[0]-v.start[0])*nz;
  const {ranken}=haut;
  // Jedes Blatt setzt am Holz an. Efeu nach massstab.json, die breiteren
  // Weinblätter nach dorfheute.json. Nur besonnte Endtriebe verfärben sich.
  const belaube=(fuss:Vektor,weg:Vektor,norm:Vektor,wein:boolean,rot:boolean,hang=false)=>{
    const n=Math.ceil(Math.hypot(...weg)*(hang ? 22 : 28));
    const entlang=Math.abs(weg[1])<.45*Math.hypot(...weg);
    const seite=entlang ? einheit(kreuz(norm,quer),1) : quer;
    for(let i=0;i<n;i++) {
      const t=(i+zufall())/n, p=plus(fuss,weg,t);
      const l=wein ? spanne(W.weinblatt,.32+.68*zufall()) : EFEU.ziel+(EFEU.max-EFEU.ziel)*zufall();
      if(abstand(p)<1.08 && p[1]<balkon && p[1]+l>balkon-.18) continue;
      if(p[1]>=balkon && p[1]-l<balkon) continue;
      const offen=plus(mal(seite,(i%2 ? 1 : -1)*(.62+.70*zufall())),norm,.21+.38*zufall());
      const richtung=plus(offen,auf,hang ? -.34-.78*t : zufall()-.62);
      // Auf den Pfannen darf keine Spitze nach innen zeigen. Die
      // Querachse liegt schon parallel zum Dach (Kreuzprodukt in trieb).
      if(norm[1]===1) richtung[1]=Math.max(richtung[1],.04-richtung[0]*norm[0]-richtung[2]*norm[2]);
      const farbe=wein ? rot && zufall()<.76 ? (zufall()<.6 ? '#90442a' : '#a05936')
        : (zufall()<.32 ? '#958142' : '#718640') : (zufall()<.5 ? '#60753a' : '#7b9045');
      // Gleiche Zufallsfolge bis zu den Sträuchern am Boden. Jeder dritte
      // Ansatz entfällt. Das seitliche Laub bleibt parallel zur Haltfläche,
      // der neue Trieb steht etwas von ihr ab. Den Plattenrand frei halten.
      if(i%3===2) continue;
      const bueschel=i%4!==3 && (!hang || t<.76) &&
        (abstand(p)>1.08 || p[1]>balkon+3*l || p[1]<balkon-.18-3*l);
      trieb(ranken,p,einheit(richtung,l),wein ? .97*l : Math.min(.07,.82*l),farbe,norm);
      if(bueschel) ranken[ranken.length-1].bueschel=true;
    }
  };
  const ast=(fuss:Vektor,weg:Vektor,dicke:number,norm:Vektor,wein:boolean,rot=false,hang=false)=>{
    trieb(ranken,fuss,weg,dicke,'#52432d');
    if(norm[1]===1) ranken[ranken.length-1].dachNormal=norm;
    belaube(fuss,weg,norm,wein,rot,hang);
    return plus(fuss,weg);
  };
  // Hinter der Brüstung oder an der Traufe fest, danach freier Fall.
  // Kleine Seitenäste verkürzen sich zum Ende der hängenden Ranke.
  const vorhang=(kopf:Vektor,fall:number,wein:boolean,rot:boolean)=>{
    const versatz=mal(quer,(zufall()-.5)*.24);
    const mitte=ast(kopf,plus(versatz,[0,-fall*.4,0]),.014,aussen,wein,rot,true);
    ast(mitte,plus(mal(versatz,-.35),[0,-fall*.6,0]),.009,aussen,wein,rot,true);
    if(fall>.66) ast(mitte,plus(mal(quer,(zufall()<.5 ? -1 : 1)*.19),[0,-fall*.36,0]),.008,aussen,wein,false,true);
  };
  const holz:Dorfteil[]=[];
  rankstock(holz,{...v, traufe:balkon-.28, dach:undefined, balkon:undefined},true);
  rankstock(holz,{...v, saat:v.saat^0x3c813a9},true);
  let ansatz:Vektor|undefined;
  const dach=v.dach, wein=zufall()<.71;
  for(const t of holz) {
    if(t.form==='kugel') { teile.push(t); continue; }
    ranken.push(t);
    const d=abstand(t.ort), y=t.ort[1];
    const oben=dach && d<dach.ueber && y>=v.traufe+dach.dick+(dach.ueber-d)*dach.neigung;
    if(oben && d<dach.ueber-.20 && !ansatz) ansatz=t.ort;
    if(!oben && d>.2) continue;
    const norm:Vektor=oben ? [nx*dach.neigung,1,nz*dach.neigung] : aussen;
    if(oben) ranken[ranken.length-1].dachNormal=norm;
    belaube(plus(t.ort,t.y,-.5),t.y,norm,wein && y>balkon,false);
    // Seitentriebe laufen versetzt um die Öffnungen hoch. Die letzte
    // Blattlänge bleibt als Abstand zur Fensterlaibung und Platte frei.
    if(d>.15 || zufall()>.51) continue;
    const u=laengs(t.ort), s=zufall()<.5 ? -1 : 1, l=.21+.44*zufall();
    const ziel=u+s*l, dy=.12+.34*zufall(), grenze=y>balkon ? v.traufe : balkon-.18;
    if(ziel<.18 || ziel>v.laenge-.18 || y+dy+.16>grenze ||
      v.oeffnungen.some(o=>o.u0<Math.max(u,ziel)+.16 && o.u1>Math.min(u,ziel)-.16 &&
        o.y0<y+dy+.16 && o.y1>y-.16)) continue;
    ast(t.ort,plus(mal(quer,s*l),[0,dy,0]),.012,aussen,wein);
  }
  if(ansatz && dach) {
    const {ueber,neigung}=dach, norm:Vektor=[nx*neigung,1,nz*neigung];
    const u=laengs(ansatz);
    for(const s of [-1,1]) {
      const breite=Math.min(s<0 ? u : v.laenge-u,1.3+2.6*zufall());
      if(breite<.28) continue;
      const arm=mal(quer,s*breite), rot=wein && zufall()<.32;
      ast(ansatz,arm,.021,norm,wein,rot);
      for(let j=.13;j<breite;j+=.31+.46*zufall()) {
        const ort=plus(ansatz,quer,s*j), d=abstand(ort);
        // Nur im äußeren, intakten Streifen der Deckung. Die erste
        // Pfannenreihe folgt der Steigung auch bei schiefem Grundriss.
        const lauf=.23+.38*zufall();
        ast(ort,plus(mal(aussen,-lauf),[0,neigung*lauf,0]),.012,norm,wein,rot);
        if(zufall()<.46) {
          const rand=plus(ort,aussen,ueber+.18-d);
          rand[1]+= .08-neigung*(ueber-d);
          trieb(ranken,ort,plus(rand,ort,-1),.012,'#52432d');
          vorhang(rand,.28+zufall()*1.22,wein,rot);
        }
      }
    }
  }
  // 1,08 m tiefe Betonplatte, Zwischenholm bei 65,4 cm. Das Holz
  // durchwächst die Lücke über dem Sockel und liegt auf dem Holm.
  if(zufall()<.88) {
    const u=.42+zufall()*(v.laenge-.84), fuss=ort(u,balkon+.05,.88);
    teile.push({form:'kugel',ort:fuss,x:[nz*.48,0,-nx*.48],y:[0,.16,0],z:[nx*.18,0,nz*.18],farbe:'#35291c'});
    const ecke=ast(fuss,[0,.615,0],.024,aussen,false);
    const rand=ast(ecke,mal(aussen,.19),.022,aussen,wein);
    for(const s of [-1,1]) {
      const breite=Math.min(s<0 ? u-.12 : v.laenge-u-.12,.49+zufall()*1.9);
      const rot=wein && zufall()<.19;
      ast(rand,mal(quer,s*breite),.022,aussen,wein,rot);
      for(let j=.12;j<breite;j+=.24+.52*zufall()) {
        const zweig=plus(rand,quer,s*j), kopf=plus(zweig,aussen,.09);
        trieb(ranken,zweig,plus(kopf,zweig,-1),.014,'#52432d');
        vorhang(kopf,.26+1.94*zufall()**2,wein,rot);
      }
    }
  }
  // Regionale Hasel und Hartriegel aus dem bestehenden Pflanzensatz.
  // Vor der Tropflinie bleibt um jeden Wurzelstock Platz für die Krone.
  for(let j=0;j<2;j++) {
    const u=(j+.21+.58*zufall())*v.laenge/2, vor=1.86+zufall()*1.85;
    const [x,,z]=ort(u,0,vor);
    if(!frei(x,z)||![[-1,0],[1,0],[0,1],[0,-1]].every(([a,b])=>frei(x+a,z+b))) continue;
    if(haut.straeucher.some(p=>Math.hypot(x-p.ort[0],z-p.ort[2])<.95)) continue;
    const art=zufall()<.58 ? 'hasel' : 'hartriegel';
    const hoehe=art==='hasel' ? .72+.34*zufall() : 1.21+.53*zufall();
    haut.straeucher.push({ort:[x,v.boden(x,z)-.06,z],winkel:2*Math.PI*zufall(),hoehe,art});
  }
}

/** Eine junge Hänge-Birke am Wiesenrand. Zwei Stämmlinge aus demselben
 * Stock, wechselständige Äste und zum Ende hin hängende Kurztriebe.
 * Maße in m, Setzung für den lichten Saum an der Zufahrt. */
export function hofbirke(boden:(x:number,z:number)=>number) {
  const [x,z]=dorf.muster.birke, y=boden(x,z);
  const teile:Dorfteil[]=[], zufall=mulberry(dorf.muster.saat+91);
  for(const s of [-1,1]) {
    const achse:Vektor=[s*.33+.075, s<0?2.96:2.47,.24*s];
    const fuss:Vektor=[x,y-.05,z];
    for(let i=0;i<5;i++){
      const p=plus(fuss,achse,i/5);
      trieb(teile,p,mal(achse,.2),.102-.020*i,i===0?'#c2b9a3':i<4?'#f3eddd':'#b0a182');
      // Am jungen Ende ist die Borke noch glatt. Die eingesparten
      // dunklen Rindenringe stehen als Dreiecke für das Laub zur Verfügung.
      for(let j=0;j<(i===4 ? 0 : i===0 ? 1 : 2);j++) {
        const d=plus(p,achse,.01+.17*zufall());
        trieb(teile,d,mal(achse,.0035),.104-.020*i,'#594e41');
      }
    }
    for(let i=0;i<14;i++){
      const a=i*2.4+s+.26*zufall(), t=.32+i*.049;
      const p=plus(fuss,achse,t);
      const radial:Vektor=[Math.sin(a),0,Math.cos(a)];
      // Asymmetrischer Wuchs zum offenen Wiesenrand. Auf der Hofseite
      // bis zu 25 % kürzer, damit der Dachholm des Kombis frei bleibt.
      const lang=(1.11-t)*(.76+.40*zufall())*(1-.25*Math.max(0,radial[0]));
      const ast=plus(mal(radial,lang),[0,.21+.17*zufall(),0]);
      trieb(teile,p,ast,.016-.0007*i,'#775b38');
      for(let j=0;j<5;j++){
        const ansatz=plus(p,ast,.22+j*.195);
        const quer:Vektor=[radial[2],0,-radial[0]];
        const reis=plus(plus(mal(radial,.16),quer,(j%2?1:-1)*.18),[0,.11-.12*j,0]);
        trieb(teile,ansatz,reis,.004,'#654929');
        for(let l=0;l<11;l++){
          const k=plus(ansatz,reis,l/10);
          const f=plus(plus(reis,quer,(l%2?1:-1)*.34),[0,zufall()*.32-.09,0]);
          const laenge=.052+.020*zufall();
          trieb(teile,k,einheit(f,laenge),.78*laenge,
            zufall()<.30?'#b6b561':i<6?'#74813c':'#929c52',[0,1,0]);
        }
      }
    }
  }
  return {x,z,teile,radius:1.45};
}
