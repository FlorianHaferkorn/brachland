/** OSM liefert Lage und Wandlinien. Holzaufbau, Dach und Schäden sind Spielgestaltung. */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import daten from '../../content/hochrunsthuette.json';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import { mulberry } from './props.js';

type Ort = [number, number];
type Punkt = [number, number, number];
const { traufe, first, tuerBreite, tuerHoehe } = daten.entwurf;
export const hochrunstTraufe = traufe;
const bretter = ['#746b5c', '#777367', '#716a60', '#827864', '#82796c'].map(ton => new Color(ton));
const deckung = ['#625f50', '#706c5d', '#67675a', '#787066', '#57574d'].map(ton => new Color(ton));
const kern = new Color('#5c5346'), dunkel = new Color('#34372e'), stein = new Color('#68675c');
const rost = new Color('#57493c'), glas = new Color('#56665b'), papier = new Color('#c0b59b'), tinte = new Color('#514c40');
export const HOCHRUNST_MATERIAL: readonly [Color, number][] = [
  ...[...bretter, kern, dunkel].map(f => [f, 1] as [Color,number]),
  ...deckung.map(f => [f, 2] as [Color,number]), [stein, 3], [rost, 4], [glas, 5], [papier, 4], [tinte, 4],
];

export function istHochrunst(art: string, punkte: readonly Ort[]): boolean {
  return art === 'cabin' && punkte.length === 5 && punkte.some(([lat,lon]) => lat === daten.osmEcke[0] && lon === daten.osmEcke[1]);
}

function huettenRing(ring: readonly Ort[]): Ort[] {
  const ecken = ring.slice(0,-1);
  const flaeche = ecken.reduce((summe,a,i) => {
    const b = ecken[(i+1)%ecken.length]; return summe+a[0]*b[1]-b[0]*a[1];
  },0);
  if (flaeche<0) ecken.reverse();
  const anfang = ecken.reduce((best,p,i) =>
    p[1]+ecken[(i+1)%4][1] < ecken[best][1]+ecken[(best+1)%4][1] ? i : best, 0);
  return Array.from({length:4}, (_,i) => ecken[(anfang+i)%4]);
}

function eingangsMasse(a:Ort,b:Ort) {
  const breite=Math.hypot(b[0]-a[0],b[1]-a[1]), mitte=breite*.56;
  const links=mitte-tuerBreite/2, rechts=mitte+tuerBreite/2;
  const t:Ort=[(b[0]-a[0])/breite,(b[1]-a[1])/breite], n:Ort=[t[1],-t[0]];
  const ort=(u:number,v:number):Ort=>[a[0]+t[0]*u+n[0]*v,a[1]+t[1]*u+n[1]*v];
  const winkel=140*Math.PI/180, cos=Math.cos(winkel), sin=Math.sin(winkel);
  const dt:Ort=[cos*t[0]+sin*n[0],cos*t[1]+sin*n[1]], dn:Ort=[sin*t[0]-cos*n[0],sin*t[1]-cos*n[1]];
  return { ort, links, rechts, dt, dn, band:ort(links,.065) };
}

/** Grundriss einer Wand zwischen zwei Punkten, mit ihrer Dicke. */
function wand(a:Ort,b:Ort):Ort[] {
  const l=Math.hypot(b[0]-a[0],b[1]-a[1]), nx=(b[1]-a[1])/l,nz=(a[0]-b[0])/l;
  const k=(p:Ort,v:number):Ort=>[p[0]+v*nx,p[1]+v*nz];
  return [k(a,-.045),k(b,-.045),k(b,.035),k(a,.035)];
}

/** D789: Über der Türöffnung steht die Wand weiter — ihr Grundriss und die lichte Höhe darunter. */
export function hochrunstSturz(ring: readonly Ort[]): { ring: Ort[]; hoehe: number } {
  const [a,b]=huettenRing(ring), {ort,links,rechts}=eingangsMasse(a,b);
  return { ring: wand(ort(links,0),ort(rechts,0)), hoehe: tuerHoehe };
}

/** Wanddicke, lichte Öffnung und beide Blattflächen im selben System wie die Zarge. */
export function hochrunstWandteile(ring: readonly Ort[]): Ort[][] {
  const [a,b,c,d]=huettenRing(ring), {ort,links,rechts,band,dt,dn}=eingangsMasse(a,b);
  const bP=(u:number,v:number):Ort=>[band[0]+dt[0]*u+dn[0]*v,band[1]+dt[1]*u+dn[1]*v];
  return [wand(a,ort(links,0)),wand(ort(rechts,0),b),wand(b,c),wand(c,d),wand(d,a),
    [bP(0,-.043),bP(tuerBreite,-.043),bP(tuerBreite,0),bP(0,0)]];
}

type Grundhoehe = (x:number,z:number)=>number;
function dielenHoehe(front: readonly Ort[], hoehe: Grundhoehe): number {
  const [a,b,c,d]=front;
  let max=-Infinity;
  for(let i=0;i<=6;i++) for(let j=0;j<=9;j++){
    const u=i/6, v=j/9;
    const x=(a[0]+(b[0]-a[0])*u)*(1-v)+(d[0]+(c[0]-d[0])*u)*v;
    const z=(a[1]+(b[1]-a[1])*u)*(1-v)+(d[1]+(c[1]-d[1])*u)*v;
    max=Math.max(max,hoehe(x,z));
  }
  return max+.045;
}

/** Dieselben vier Tritt-Dreiecke wie die Oberseiten von Dielen und Steinschwelle. */
export function hochrunstTrittboden(ring: readonly Ort[], hoehe: Grundhoehe): BufferGeometry {
  const [a,b,c,d]=huettenRing(ring), y=dielenHoehe([a,b,c,d],hoehe);
  const {ort,links,rechts}=eingangsMasse(a,b);
  const punkte:number[]=[];
  const feld=(a:Ort,b:Ort,c:Ort,d:Ort,h:number)=>{
    for(const [x,z] of [a,b,c,a,c,d]) punkte.push(x,h,z);
  };
  feld(a,b,c,d,y);
  feld(ort(links-.07,-.12),ort(rechts+.07,-.12),ort(rechts+.07,.11),ort(links-.07,.11),y+.01);
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(punkte,3));
}

export function baueHochrunst(ring: readonly Ort[], fuss: number,
  hoeheAn: Grundhoehe, quad: HausQuad): void {
  const [a,b,c,d] = huettenRing(ring);
  const boden = dielenHoehe([a,b,c,d],hoeheAn)-.11;
  const eingang=eingangsMasse(a,b);
  const breite = Math.hypot(b[0]-a[0], b[1]-a[1]);
  const laenge = (Math.hypot(d[0]-a[0], d[1]-a[1])+Math.hypot(c[0]-b[0], c[1]-b[1]))/2;
  const zufall = mulberry(daten.saat);
  const lokal = (u:number, v:number, y:number):Punkt => {
    const s = u/breite, t = v/laenge;
    return [
      (a[0]+s*(b[0]-a[0]))*(1-t)+(d[0]+s*(c[0]-d[0]))*t, boden+y,
      (a[1]+s*(b[1]-a[1]))*(1-t)+(d[1]+s*(c[1]-d[1]))*t,
    ];
  };
  const oberkante = (u:number) => first - (first-traufe)*Math.abs(u*2/breite-1);
  const front = [a,b,c,d];
  for (let seite=0; seite<4; seite++) {
    const start=front[seite], ende=front[(seite+1)%4];
    const l=Math.hypot(ende[0]-start[0],ende[1]-start[1]);
    const t:Ort=[(ende[0]-start[0])/l,(ende[1]-start[1])/l], n:Ort=[t[1],-t[0]];
    const P=(u:number,y:number,v:number):Punkt => [start[0]+t[0]*u+n[0]*v,boden+y,start[1]+t[1]*u+n[1]*v];
    const normal:Punkt=[n[0],0,n[1]], innen:Punkt=[-n[0],0,-n[1]];
    const kasten=fassadenKasten(quad,start,t,n);
    const tuer=seite===0, fenster=seite===3, offen=tuer||fenster;
    const mitte=tuer ? (eingang.links+eingang.rechts)/2 : l*.41, halb=tuer?tuerBreite/2:.37;
    const unten=tuer?.12:1.04, oben=tuer?unten+tuerHoehe:1.77;
    const links=mitte-halb, rechts=mitte+halb;
    // Eine geschlossene innere Bohlenwand liegt hinter den Brettern. Der
    // Einschnitt an der Schwelle bleibt tief genug, um die Türlaibung zu lesen.
    const schnitte = [0, ...(offen?[links,rechts]:[]), l/2, l].sort((x,y)=>x-y);
    for(let i=1;i<schnitte.length;i++){
      const l0=schnitte[i-1], l1=schnitte[i], loch=offen && l0>=links && l1<=rechts;
      const anzahl=Math.ceil((l1-l0)/.174);
      for(let j=0;j<anzahl;j++){
        const u0=l0+(l1-l0)*j/anzahl, u1=l0+(l1-l0)*(j+1)/anzahl;
        const h0=seite%2 ? traufe : oberkante(u0/l*breite);
        const h1=seite%2 ? traufe : oberkante(u1/l*breite);
        const material=bretter[Math.floor(zufall()*bretter.length)], v=.019+.011*zufall();
        const faul=seite===3 && u0>l*.55 && u0<l*.9 ? .04+.32*zufall() : .012+.022*zufall();
        const flaeche=(y0:number,y1:number,hL:number,hR:number)=>{
          if (y0>=hL || y1>=hR) return;
          quad(P(u0,y0,-.045),P(u1,y1,-.045),P(u1,hR,-.045),P(u0,hL,-.045),dunkel,innen);
          quad(P(u0,y0,-.044),P(u1,y1,-.044),P(u1,hR,-.044),P(u0,hL,-.044),dunkel,normal);
          // Geschüsselte Kanten und ausgefranste Brettfüße statt einer ebenen Schraffur.
          const um=u0+(u1-u0)*.68, hm=hL+.68*(hR-hL);
          const fL=y0===.16?faul:.002, fR=y1===.16?faul*.33:.002;
          quad(P(u0+.002,y0+fL,v),P(um,y0+.004,v+.007),P(um,hm,v+.007),P(u0+.002,hL,v),material,normal);
          quad(P(um,y0+.004,v+.007),P(u1-.003,y1+fR,v-.004),P(u1-.003,hR,v-.004),P(um,hm,v+.007),material,normal);
        };
        if (loch) {
          if (!tuer) flaeche(.16,.16,unten,unten);
          flaeche(oben,oben,h0,h1);
        } else flaeche(.16,.16,h0,h1);
      }
    }
    const unterbau=(u:number,v:number)=>{const [x,,z]=P(u,0,v); return Math.min(fuss-.035,hoeheAn(x,z)-.06)-boden;};
    const sockel=(u0:number,u1:number,h:number)=>quad(P(u0,unterbau(u0,0),0),P(u1,unterbau(u1,0),0),
      P(u1,h,0),P(u0,h,0),stein,normal);
    if(tuer) { sockel(0,links,.16); sockel(links,rechts,.105); sockel(rechts,l,.16); }
    else sockel(0,l,.16);
    if(!offen) continue;
    kasten(links-.082,links,boden+unten,boden+oben+.075,-.12,.069,kern);
    kasten(rechts,rechts+.082,boden+unten,boden+oben+.075,-.12,.069,kern);
    kasten(links,rechts,boden+oben,boden+oben+.075,-.12,.075,kern);
    if(fenster){
      kasten(links-.075,rechts+.075,boden+unten-.068,boden+unten,-.115,.118,kern);
      kasten(links,rechts,boden+unten,boden+oben,-.111,-.103,glas);
      kasten(mitte-.019,mitte+.019,boden+unten,boden+oben,-.10,-.071,kern);
      continue;
    }
    kasten(links-.07,rechts+.07,boden+.03,boden+unten,-.12,.11,stein);
    // Aufgeschlagener, noch an beiden Bändern hängender Flügel. Die
    // Innenseite mit dem Aushang ist vom Weg vor dem Haus aus lesbar.
    const tuerbrett=fassadenKasten(quad,eingang.band,eingang.dt,eingang.dn);
    const y=boden+unten+.025;
    for(let j=0;j<6;j++) tuerbrett(j*tuerBreite/6,(j+1)*tuerBreite/6-.003,y,y+tuerHoehe-.04,-.043,0,bretter[(j+1)%bretter.length]);
    for(const z of [.32,1.63]) tuerbrett(.015,.44,y+z,y+z+.045,0,.012,rost);
    // Metallrahmen, Papier und dunkle Zeilengruppen sitzen als matte,
    // geschlossene Fläche unter einem Glasrand. Kein transparenter zweiter Pass.
    const mitteX=.49, mitteY=y+1.31;
    tuerbrett(mitteX-.193,mitteX+.193,mitteY-.245,mitteY+.245,.004,.025,rost);
    tuerbrett(mitteX-.178,mitteX+.178,mitteY-.228,mitteY+.228,.024,.030,glas);
    tuerbrett(mitteX-.158,mitteX+.158,mitteY-.207,mitteY+.207,.0295,.032,papier);
    for(let k=0;k<6;k++) tuerbrett(mitteX-.117,mitteX+(k===5?.025:.115),mitteY+.129-k*.042,mitteY+.139-k*.042,.0315,.033,tinte);
  }
  // Innenboden hinter der offenen Tür. Schwarze Leerräume entstehen nur dort,
  // wo tatsächlich eine Dachschindel oder ein Ende der Schalung fehlt.
  quad(lokal(0,0,.11),lokal(breite,0,.11),lokal(breite,laenge,.11),lokal(0,laenge,.11),kern,[0,1,0]);
  const dach=(u:number,v:number,versatz:number)=>lokal(u,v,oberkante(u)+versatz);
  for(const seite of [-1,1]){
    const firstU=breite/2, traufU=seite<0?-.24:breite+.24;
    const anfangV=-.57, endeV=laenge+.26;
    const ausladung = lokal(traufU,0,0), firstpunkt = lokal(firstU,0,0);
    const traufnormal:Punkt = [ausladung[0]-firstpunkt[0],0,ausladung[2]-firstpunkt[2]];
    // Tragende Sparren bleiben an der unten offenen Traufe sichtbar.
    for(let i=0;i<8;i++){
      const v=anfangV+(endeV-anfangV-.09)*i/7;
      const p=dach(firstU,v,-.09), q=dach(traufU,v,-.09);
      quad(p,q,dach(traufU,v,-.21),dach(firstU,v,-.21),kern,[a[0]-d[0],0,a[1]-d[1]]);
      quad(dach(firstU,v,-.21),dach(traufU,v,-.21),dach(traufU,v+.09,-.21),dach(firstU,v+.09,-.21),kern,[0,-1,0]);
      quad(q,dach(traufU,v+.09,-.09),dach(traufU,v+.09,-.21),dach(traufU,v,-.21),kern,traufnormal);
    }
    // Darunter verlaufen längs der Firstachse Latten, dazwischen bleibt beim
    // abgedeckten Windwurf ein echter Blick in das schattige Dach.
    // Die Firstlatte gehört beiden Seiten und wird nur einmal gebaut (D1082).
    for(let r=seite<0?0:1;r<=7;r++){
      const u=firstU+(traufU-firstU)*r/7;
      quad(dach(u-.036,anfangV,-.085),dach(u+.036,anfangV,-.085),dach(u+.036,endeV,-.085),dach(u-.036,endeV,-.085),kern,[0,1,0]);
    }
    for(let reihe=0;reihe<7;reihe++){
      const u0=firstU+(traufU-firstU)*reihe/7, u1=firstU+(traufU-firstU)*(reihe+1)/7;
      for(let v0=anfangV;v0<endeV-.015;){
        const breiteBrett=Math.min(endeV-v0,.23+zufall()*.135);
        const v1=v0+breiteBrett, schaden=seite===-1 && v0>-.38 && v0<.89 && reihe>=4;
        if(!schaden || reihe===4 || ((v0>.27 || reihe===5) && zufall()>.51)){
          const lippe=schaden ? -.065+.06*zufall() : .013+.009*zufall();
          const f=deckung[Math.floor(zufall()*deckung.length)];
          const p=dach(u0,v0,.018), q=dach(u0,v1,.018), r=dach(u1,v1-.002,lippe+.026), s=dach(u1,v0+.001,lippe+.036);
          quad(p,q,r,s,f,[0,1,0]); quad(p,q,r,s,dunkel,[0,-1,0]);
          quad(r,s,dach(u1,v0+.001,lippe+.012),dach(u1,v1-.002,lippe+.002),kern,traufnormal);
        }
        v0=v1;
      }
    }
  }
}
